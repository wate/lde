/**
 * @fileoverview スクリプト実行コマンドの解析
 *
 * 「信頼済みスクリプトを実行するコマンド」を自動承認するフックが共通で使う。
 * スクリプト本体のパスを取り出し、付随する後処理が安全な範囲に限られることを確認する。
 */

import path from 'node:path';
import process from 'node:process';
import { dropLeadingCd, getLeadingCdTarget, parseCommand, stripLeadingEnv } from './command-parser.mjs';

const INTERPRETERS = new Set(['node', 'zx', 'bash', 'sh', 'python', 'python3', 'php', 'ruby']);
const SAFE_POST_PIPE_COMMANDS = new Set(['tail', 'head', 'grep', 'wc', 'jq']);

/**
 * スクリプト実行コマンドから、スクリプトのパスを取り出します。
 *
 * 先頭に`cd <dir>`がある場合は、移動先を基準にしたパスを返します。
 *
 * 次の場合は空文字を返します。
 * - コマンドの解析に失敗した場合(危険な記法、ファイルへのリダイレクトを含むなど)
 * - 後処理が、`tail`、`head`、`grep`、`wc`、`jq`のいずれか1つへのパイプ以外の場合
 *
 * @param {string} command 実行コマンド
 * @returns {string} スクリプトのパス。取り出せない場合は空文字
 */
export function extractScriptPath(command) {
  const parsed = parseCommand(command, { allowFileRedirects: false });

  if (!parsed.ok) {
    return '';
  }

  const [first, ...rest] = dropLeadingCd(parsed.segments);
  const invocation = stripLeadingEnv(first);

  if (!invocation || rest.length > 1) {
    return '';
  }

  if (rest.length === 1) {
    const post = stripLeadingEnv(rest[0]);
    const postCommand = post?.words[0]?.split('/').pop() ?? '';

    if (first.next !== '|' || !SAFE_POST_PIPE_COMMANDS.has(postCommand)) {
      return '';
    }
  }

  const { words } = invocation;
  const scriptIndex = words[0] === 'npx' && words[1] === 'zx' ? 2 : Number(INTERPRETERS.has(words[0]));

  const script = words[scriptIndex] ?? '';
  const directory = getLeadingCdTarget(parsed.segments);

  if (!script || directory === undefined || path.isAbsolute(script) || script.startsWith('~/')) {
    return script;
  }

  return path.join(directory, script);
}

/**
 * スクリプトのパスを絶対パスへ解決します。
 *
 * @param {string} candidate コマンドに記述されたパス
 * @param {string} [cwd] 作業ディレクトリ
 * @returns {string} 正規化した絶対パス。解決できない場合は空文字
 */
export function resolvePath(candidate, cwd) {
  const baseDir = cwd && typeof cwd === 'string' ? cwd : process.cwd();

  if (!candidate) {
    return '';
  }

  if (candidate.startsWith('~/')) {
    return path.normalize(path.join(process.env.HOME ?? '', candidate.slice(2)));
  }

  if (path.isAbsolute(candidate)) {
    return path.normalize(candidate);
  }

  return path.normalize(path.resolve(baseDir, candidate));
}

/**
 * 絶対パスをワークスペース相対パスへ変換します。
 *
 * @param {string} resolvedPath 絶対パス
 * @param {string} [cwd] 作業ディレクトリ
 * @returns {string} ワークスペース相対パス。ワークスペース外の場合は空文字
 */
export function toWorkspaceRelativePath(resolvedPath, cwd) {
  const baseDir = cwd && typeof cwd === 'string' ? path.resolve(cwd) : process.cwd();
  const relativePath = path.relative(baseDir, resolvedPath).replace(/\\/g, '/');

  if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    return '';
  }

  return relativePath;
}
