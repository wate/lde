#!/usr/bin/env node

import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  dropLeadingCd,
  getLeadingCdTarget,
  isGuardedPath,
  parseCommand,
  stripLeadingEnv,
} from '../lib/command-parser.mjs';
import { getToolCalls, runTerminalCommandHook } from '../lib/hook-io.mjs';
import { normalizeStringArray } from '../lib/config.mjs';

// カンマを含まない1つの引数。文字列と、2段までの括弧は中身を問わない
const ARGUMENT = String.raw`(?:[^(),'"]|'[^'\n]*'|"[^"\n]*"|\((?:[^()]|\([^()]*\))*\))*`;
const READ_MODE = String.raw`['"](?:r[bt]?|[bt]r)['"]`;
const OPEN_OPTIONS = String.raw`(?:,\s*(?:encoding|errors|newline|buffering)\s*=${ARGUMENT})*\s*,?\s*\)`;

const DEFAULT_INLINE_CODE_DENY_PATTERNS = Object.freeze([
  // プロセス実行・動的コード評価
  String.raw`child_process|\b(?:exec|execSync|execFile|spawn|spawnSync|fork)\s*\(`,
  String.raw`\bsubprocess\b|\bos\.(?:system|popen|exec\w*|spawn\w*)\b|\bpopen\b`,
  String.raw`\b(?:shell_exec|passthru|proc_open|pcntl_\w+|system)\s*\(`,
  String.raw`\beval\s*\(|\bnew\s+Function\b|\bvm\.|\bcompile\s*\(`,
  // 動的なモジュール読み込み
  String.raw`\brequire\s*\(\s*[^'"\s]|\bimport\s*\(|__import__|\bimportlib\b`,
  // ファイルの書き込み・削除・権限変更
  String.raw`\b(?:writeFile|appendFile|createWriteStream|unlink|rm|rmSync|rmdir|rename|copyFile|mkdir|chmod|chown|symlink|truncate)(?:Sync)?\b\s*\(`,
  String.raw`\bfs\.promises\.(?:write|rm|unlink|rename)|\bshutil\b|\bos\.(?:remove|unlink|rename|rmdir|makedirs|chmod)\b`,
  String.raw`\.(?:write_text|write_bytes|unlink|rmdir|touch|extractall)\s*\(|\bos\.(?:replace|removedirs|link)\b`,
  // Pythonのopen: 読み込みだと読み取れる形だけを通し、モードが変数の場合などは止める
  String.raw`\bopen\s*\((?!(?!\s*\*)${ARGUMENT}(?:,\s*(?:mode\s*=\s*)?${READ_MODE}\s*)?${OPEN_OPTIONS})`,
  // pathlibのopen: 最初の引数がモードになる
  String.raw`(?<!\b(?:io|gzip|bz2|lzma|codecs|Image))\.open\s*\((?!\s*(?:(?:mode\s*=\s*)?${READ_MODE}\s*)?(?:(?:encoding|errors|newline|buffering)\s*=${ARGUMENT})?${OPEN_OPTIONS})`,
  String.raw`\bfile_put_contents\b|\bfopen\s*\([^)]*['"][wax+]|\bunlink\s*\(`,
  // ネットワーク通信
  String.raw`\bfetch\s*\(|\bhttps?\b|\bnet\.|\bdgram\b|\bWebSocket\b|\bXMLHttpRequest\b`,
  String.raw`\brequests\.|\burllib\b|\bsocket\b|\bcurl_\w+|\bfsockopen\b|\bftp\b`,
]);
const DEFAULT_CONFIG = Object.freeze({
  allowedCommandPatterns: [],
  projectRootCommandPatterns: [],
  scannedScriptDirectories: [],
  inlineInterpreters: Object.freeze({}),
  inlineCodeDenyPatterns: DEFAULT_INLINE_CODE_DENY_PATTERNS,
  commandArgumentDenyPatterns: Object.freeze({}),
  wrapperCommands: Object.freeze({}),
});
// コードの検査結果に影響しない、インタプリタのオプション
const HARMLESS_INTERPRETER_OPTION = /^(?:-[uBIEsSq]+|--input-type=\w+|--no-warnings)$/;
const MAX_SCANNED_SCRIPT_BYTES = 256 * 1024;
const HEREDOC_COMMAND = /^([^\n]*?)\s*<<-?\s*(['"])([A-Za-z_][A-Za-z0-9_]*)\2[ \t]*\n([\s\S]*?)\n\3[ \t]*\n?$/;

/**
 * インラインコード実行を許可するインタプリタ設定を正規化します。
 *
 * @param {unknown} value 設定値(インタプリタ名からフラグ配列へのマップ)
 * @returns {Record<string, string[]>} 正規化した設定
 */
function normalizeInlineInterpreters(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, flags]) => Array.isArray(flags))
      .map(([name, flags]) => [name, normalizeStringArray(flags, [])])
      .filter(([, flags]) => flags.length > 0),
  );
}

/**
 * コマンド別の引数拒否パターン設定を正規化します。
 *
 * @param {unknown} value 設定値(コマンド名から正規表現配列へのマップ)
 * @returns {Record<string, string[]>} 正規化した設定
 */
function normalizeArgumentDenyPatterns(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, patterns]) => Array.isArray(patterns))
      .map(([name, patterns]) => [name, normalizeStringArray(patterns, [])])
      .filter(([, patterns]) => patterns.length > 0),
  );
}

/**
 * ラッパーコマンド設定を正規化します。
 *
 * @param {unknown} value 設定値(コマンド名から `{ subcommand, options }` へのマップ)
 * @returns {Record<string, {subcommand: string, options: string[]}>} 正規化した設定
 */
function normalizeWrapperCommands(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, definition]) => definition && typeof definition === 'object' && !Array.isArray(definition))
      .map(([name, definition]) => [
        name,
        {
          subcommand: typeof definition.subcommand === 'string' ? definition.subcommand : '',
          options: normalizeStringArray(definition.options, []),
        },
      ]),
  );
}

/**
 * 許可コマンドパターン設定を読み込みます。
 *
 * @returns {{ allowedCommandPatterns: string[], projectRootCommandPatterns: string[], scannedScriptDirectories: string[], inlineInterpreters: Record<string, string[]>, inlineCodeDenyPatterns: string[], commandArgumentDenyPatterns: Record<string, string[]>, wrapperCommands: Record<string, {subcommand: string, options: string[]}> }} 正規化済み設定
 */
function loadConfig() {
  const configUrl = new URL('./config.jsonc', import.meta.url);

  try {
    const parsed = JSON.parse(readFileSync(configUrl, 'utf8'));

    return {
      allowedCommandPatterns: normalizeStringArray(
        parsed.allowedCommandPatterns,
        DEFAULT_CONFIG.allowedCommandPatterns,
      ),
      projectRootCommandPatterns: normalizeStringArray(
        parsed.projectRootCommandPatterns,
        DEFAULT_CONFIG.projectRootCommandPatterns,
      ),
      scannedScriptDirectories: normalizeStringArray(
        parsed.scannedScriptDirectories,
        DEFAULT_CONFIG.scannedScriptDirectories,
      ),
      inlineInterpreters: normalizeInlineInterpreters(parsed.inlineInterpreters),
      inlineCodeDenyPatterns: normalizeStringArray(
        parsed.inlineCodeDenyPatterns,
        DEFAULT_CONFIG.inlineCodeDenyPatterns,
      ),
      commandArgumentDenyPatterns: normalizeArgumentDenyPatterns(parsed.commandArgumentDenyPatterns),
      wrapperCommands: normalizeWrapperCommands(parsed.wrapperCommands),
    };
  } catch {
    return {
      allowedCommandPatterns: [...DEFAULT_CONFIG.allowedCommandPatterns],
      projectRootCommandPatterns: [...DEFAULT_CONFIG.projectRootCommandPatterns],
      scannedScriptDirectories: [],
      inlineInterpreters: {},
      inlineCodeDenyPatterns: [...DEFAULT_CONFIG.inlineCodeDenyPatterns],
      commandArgumentDenyPatterns: {},
      wrapperCommands: {},
    };
  }
}

/**
 * 末尾が引用符付き区切り文字のヒアドキュメントの場合、本体とそれ以外に分離します。
 *
 * @param {string} command 実行コマンド
 * @returns {{head: string, body: string|undefined}} ヒアドキュメント本体を除いたコマンドと本体
 */
function splitHeredoc(command) {
  const matched = HEREDOC_COMMAND.exec(command);

  return matched ? { head: matched[1], body: matched[4] } : { head: command, body: undefined };
}

/**
 * インラインコードに危険な記述が含まれていないか検査します。
 *
 * @param {string} code 検査対象のコード
 * @param {{ inlineCodeDenyPatterns: string[], commandArgumentDenyPatterns: Record<string, string[]>, wrapperCommands: Record<string, {subcommand: string, options: string[]}> }} config 設定
 * @returns {boolean} 危険な記述が無い場合はtrue
 */
function isSafeInlineCode(code, config) {
  return !config.inlineCodeDenyPatterns.some((pattern) => {
    try {
      return new RegExp(pattern, 'i').test(code);
    } catch {
      return false;
    }
  });
}

/**
 * コマンドに直接書かれたコードを取り出します。
 *
 * スクリプトのファイルや、別のコードを読み込むオプションが混ざる場合は、
 * 検査していないコードも動くため、取り出しません。
 *
 * @param {string[]} words コマンドの単語
 * @param {string[]} flags コードを渡すオプション
 * @param {string|undefined} stdinBody ヒアドキュメント本体
 * @returns {string|undefined} コード。直接書かれたコードだけを実行する形でない場合はundefined
 */
function extractInlineCode(words, flags, stdinBody) {
  const args = words.slice(1);

  while (args.length > 0 && HARMLESS_INTERPRETER_OPTION.test(args[0])) {
    args.shift();
  }

  if (flags.includes(args[0])) {
    const [, code, ...rest] = args;
    const options = rest.includes('--') ? rest.slice(0, rest.indexOf('--')) : rest;

    // nodeは、コードの後ろに書いたオプションも読み取る
    return options.some((word) => word.startsWith('-')) ? undefined : code;
  }

  return args.length === 0 || args[0] === '-' ? stdinBody : undefined;
}

/**
 * スクリプトが、同じ場所に置かれた別のファイルを読み込むか判定します。
 *
 * @param {string} code スクリプトの内容
 * @param {string} directory スクリプトのあるディレクトリ
 * @param {string} binary インタプリタ名
 * @returns {boolean} 検査していないファイルを読み込む可能性がある場合はtrue
 */
function loadsLocalFile(code, directory, binary) {
  if (binary === 'php') {
    return /\b(?:include|require)(?:_once)?\b/i.test(code);
  }

  if (/(?:\bfrom|\bimport|\brequire\s*\()\s*['"](?:\.{1,2}\/|\/|file:)|\bfrom\s+\./.test(code)) {
    return true;
  }

  return Array.from(code.matchAll(/\b(?:from|import)\s+([^\n;]+)/g))
    .flatMap(([, names]) => names.match(/[A-Za-z_]\w*/g) ?? [])
    .some(
      (name) => existsSync(path.join(directory, `${name}.py`)) || existsSync(path.join(directory, name, '__init__.py')),
    );
}

/**
 * 検査の対象にするディレクトリのスクリプトを読み、危険な記述がないか判定します。
 *
 * @param {string[]} words コマンドの単語
 * @param {string} binary インタプリタ名
 * @param {string} directory コマンドを実行するディレクトリ
 * @param {{ scannedScriptDirectories: string[], inlineCodeDenyPatterns: string[] }} config 設定
 * @returns {boolean} 検査に通った場合はtrue。対象外の場合や読めない場合はfalse
 */
function isSafeScannedScript(words, binary, directory, config) {
  if (!words[1] || words[1].startsWith('-')) {
    return false;
  }

  try {
    const script = realpathSync(path.resolve(directory, words[1]));
    const isTarget = config.scannedScriptDirectories.some((target) =>
      script.startsWith(`${realpathSync(target)}${path.sep}`),
    );
    const stat = statSync(script);

    if (!isTarget || !stat.isFile() || stat.size > MAX_SCANNED_SCRIPT_BYTES) {
      return false;
    }

    const code = readFileSync(script, 'utf8');

    return isSafeInlineCode(code, config) && !loadsLocalFile(code, path.dirname(script), binary);
  } catch {
    return false;
  }
}

/**
 * 正規表現の特殊文字をエスケープします。
 *
 * @param {string} value 文字列
 * @returns {string} エスケープ後の文字列
 */
function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 1つのセグメントが自動承認対象か判定します。
 *
 * `inlineInterpreters` に登録したインタプリタの `-e` などによるインラインコードは、
 * コード内容の検査結果のみで判定します。
 * `commandArgumentDenyPatterns` に一致するコマンドは、許可パターンに一致しても自動承認しません。
 * `wrapperCommands` に登録したラッパー(例: `<wrapper> <subcommand> [options] <cmd>`)は、`<cmd>` 部分を判定対象とします。
 * `subcommand` を省略したラッパーは、`<wrapper> [options] <cmd>` の形式として扱います。
 * `scannedScriptDirectories` のスクリプトは、`scanDirectory` を渡した場合だけ、内容を検査して判定します。
 *
 * @param {{raw: string, words: string[]}} segment 解析済みセグメント
 * @param {string|undefined} stdinBody ヒアドキュメント本体
 * @param {{ allowedCommandPatterns: string[], projectRootCommandPatterns: string[], scannedScriptDirectories: string[], inlineInterpreters: Record<string, string[]>, inlineCodeDenyPatterns: string[], commandArgumentDenyPatterns: Record<string, string[]>, wrapperCommands: Record<string, {subcommand: string, options: string[]}> }} config 設定
 * @param {string|undefined} scanDirectory スクリプトの内容を検査する場合の、コマンドを実行するディレクトリ
 * @returns {{ok: boolean, reason: string}} 判定結果
 */
function judgeSegment(segment, stdinBody, config, scanDirectory) {
  const stripped = stripLeadingEnv(segment);

  if (!stripped || stripped.words.length === 0) {
    return { ok: false, reason: '' };
  }

  const binary = stripped.words[0].split('/').pop();

  const wrapper = Object.hasOwn(config.wrapperCommands, binary) ? config.wrapperCommands[binary] : undefined;

  if (wrapper && (wrapper.subcommand === '' || stripped.words[1] === wrapper.subcommand)) {
    let consumed = wrapper.subcommand === '' ? 1 : 2;

    while (wrapper.options.includes(stripped.words[consumed])) {
      consumed += 1;
    }

    const inner = stripped.words.slice(consumed);
    const prefix = new RegExp(`^${stripped.words.slice(0, consumed).map(escapeRegExp).join('\\s+')}\\s*`);

    return inner.length === 0
      ? { ok: false, reason: '' }
      : judgeSegment(
          { raw: stripped.raw.replace(prefix, ''), words: inner },
          stdinBody,
          config,
          // サブコマンドを持つラッパーは別の環境で実行するため、手元のファイルを検査しても意味がない
          wrapper.subcommand === '' ? scanDirectory : undefined,
        );
  }

  const flags = Object.hasOwn(config.inlineInterpreters, binary) ? config.inlineInterpreters[binary] : undefined;

  if (flags) {
    const code = extractInlineCode(stripped.words, flags, stdinBody);

    if (code !== undefined) {
      const ok = isSafeInlineCode(code, config);

      return { ok, reason: ok ? `Inline code of ${binary} passed the safety scan` : '' };
    }
    if (scanDirectory !== undefined && isSafeScannedScript(stripped.words, binary, scanDirectory, config)) {
      return { ok: true, reason: `Script of ${binary} passed the safety scan` };
    }
  }

  if (Object.hasOwn(config.commandArgumentDenyPatterns, binary)) {
    const target = stdinBody === undefined ? stripped.raw : `${stripped.raw}\n${stdinBody}`;
    const denied = config.commandArgumentDenyPatterns[binary].some((pattern) => {
      try {
        return new RegExp(pattern, 'i').test(target);
      } catch {
        return false;
      }
    });

    if (denied) {
      return { ok: false, reason: '' };
    }
  }

  for (const pattern of config.allowedCommandPatterns) {
    try {
      if (new RegExp(pattern).test(stripped.raw)) {
        return { ok: true, reason: `Trusted command pattern matched: ${pattern}` };
      }
    } catch {
      continue;
    }
  }

  return { ok: false, reason: '' };
}

/**
 * 実行コマンドが自動承認対象か判定します。
 *
 * コマンドを `&&` `||` `;` `|` で分割し、全セグメントが許可対象の場合のみ承認します。
 * 先頭の `cd <dir> &&` は取り除き、残りを移動先で実行するコマンドとして判定します。
 * `projectRootCommandPatterns` は、プロジェクトルートで実行する場合だけ使います。
 * 危険な記法の判定はクォート外のみで行うため、SQL文字列中の `;` や `||` は許可されます。
 *
 * @param {string} command 実行コマンド
 * @param {string} cwd ワークスペースパス
 * @param {{ allowedCommandPatterns: string[], projectRootCommandPatterns: string[], scannedScriptDirectories: string[], inlineInterpreters: Record<string, string[]>, inlineCodeDenyPatterns: string[], commandArgumentDenyPatterns: Record<string, string[]>, wrapperCommands: Record<string, {subcommand: string, options: string[]}> }} config 設定
 * @param {{canScan: boolean}} options `canScan`が`false`の場合、スクリプトの内容の検査では承認しません
 * @returns {{ok: boolean, reason: string}} 判定結果
 */
function isAllowedCommand(command, cwd, config, { canScan }) {
  if (!command || typeof command !== 'string') {
    return { ok: false, reason: '' };
  }

  const { head, body } = splitHeredoc(command);
  const cdTarget = getLeadingCdTarget(parseCommand(head).segments);
  // プロジェクトルートからの相対パス。ルートの場合は空文字
  const baseDir = cdTarget === undefined ? '' : path.relative(cwd, path.resolve(cwd, cdTarget)).replace(/\\/g, '/');
  const parsed = parseCommand(head, { baseDir });

  if (!parsed.ok) {
    return { ok: false, reason: '' };
  }

  const segments = dropLeadingCd(parsed.segments);

  // 移動先を基準にした`cp`は、引数だけでは書き込み先が分からない
  if (isGuardedPath(baseDir) && segments.some(({ words }) => words.includes('cp'))) {
    return { ok: false, reason: '' };
  }

  const patterns =
    baseDir === ''
      ? [...config.allowedCommandPatterns, ...config.projectRootCommandPatterns]
      : config.allowedCommandPatterns;
  const effectiveConfig = { ...config, allowedCommandPatterns: patterns };
  const reasons = [];

  for (const [index, segment] of segments.entries()) {
    const isLast = index === segments.length - 1;
    // 前のコマンドがスクリプトを書き換えると、検査した内容と実行する内容が変わるため、先頭だけを検査する
    const scanDirectory = canScan && index === 0 ? path.resolve(cwd, baseDir) : undefined;
    const result = judgeSegment(segment, isLast ? body : undefined, effectiveConfig, scanDirectory);

    if (!result.ok) {
      return { ok: false, reason: '' };
    }
    reasons.push(result.reason);
  }

  return { ok: true, reason: reasons.join(' / ') };
}

await runTerminalCommandHook('command-approval', (command, payload) => {
  const cwd = typeof payload.cwd === 'string' && payload.cwd ? payload.cwd : process.cwd();
  // 同時に実行するほかのコマンドも、検査した後のスクリプトを書き換えられる
  const result = isAllowedCommand(command, cwd, loadConfig(), { canScan: getToolCalls(payload).length === 1 });

  return result.ok ? { decision: 'allow', reason: result.reason } : undefined;
});
