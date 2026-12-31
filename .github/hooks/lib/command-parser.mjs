/**
 * @fileoverview シェルコマンド文字列の解析
 *
 * クォートを考慮してコマンドをセグメントに分割し、危険な記法を含む場合は解析失敗とする。
 * 承認系フックが、コマンドの全セグメントを検査するために使う。
 */

import path from 'node:path';

const ENV_ASSIGNMENT_PREFIX = /^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|\S+)\s+)*/;
// 実行するプログラムや読み込む設定を変えられる変数
const UNSAFE_ENV_NAME =
  /^(?:LD_|DYLD_|GIT_|PYTHON|(?:PATH|NODE_OPTIONS|BASH_ENV|ENV|PAGER|PHPRC|PHP_INI_SCAN_DIR|RIPGREP_CONFIG_PATH)$)/;

// ドットで始まる設定やAIへの指示の置き場所
const GUARDED_DIRECTORY = /^\.(?!\.)[^/]+(?:\/|$)/;

/**
 * 確認なしの書き込みを許可しない場所か判定します。
 *
 * @param {string} relativePath プロジェクトルートからの相対パス
 * @returns {boolean} ドットで始まる場所とその配下の場合はtrue
 */
export function isGuardedPath(relativePath) {
  return GUARDED_DIRECTORY.test(path.posix.normalize(relativePath));
}

/**
 * リダイレクト先が安全か判定します。
 *
 * `/dev/null` と、プロジェクト内の通常ファイル(相対パスで、`isGuardedPath`の場所を除く)のみ許可します。
 *
 * @param {string} target リダイレクト先
 * @param {string} baseDir コマンドを実行する場所。プロジェクトルートからの相対パス
 * @returns {boolean} 安全な場合はtrue
 */
function isSafeRedirectTarget(target, baseDir) {
  if (target === '/dev/null') {
    return true;
  }

  const file = target.replace(/^\.\//, '');

  if (file === '' || /^[/~.]/.test(file) || file.includes('..') || /[$*?[\]{}]/.test(file)) {
    return false;
  }

  return !isGuardedPath(path.posix.join(baseDir, file));
}

/**
 * コマンド文字列をクォートを考慮して解析し、`&&` `||` `;` `|` でセグメントに分割します。
 *
 * クォート外の単独の `&` `<` `` ` `` `$(` `(` 改行と、許可外のリダイレクトを含む場合は解析失敗とします。
 * シングルクォート内は全てリテラルとして扱い、ダブルクォート内は `` ` `` と `$(` のみ危険とみなします。
 *
 * 各セグメントの`next`は、そのセグメントの直後の区切り(`|` `&&` `||` `;`)。最後のセグメントは空文字です。
 *
 * @param {string} command 実行コマンド
 * @param {{allowFileRedirects?: boolean, baseDir?: string}} [options] 解析の設定。
 *   `allowFileRedirects`が`false`の場合、ファイルへのリダイレクトを全て解析失敗とします(既定は`true`)。
 *   `baseDir`は、コマンドを実行する場所のプロジェクトルートからの相対パスです(既定はルート)
 * @returns {{ok: boolean, segments: Array<{raw: string, words: string[], next: string}>}} 解析結果
 */
export function parseCommand(command, { allowFileRedirects = true, baseDir = '' } = {}) {
  const failure = { ok: false, segments: [] };
  const segments = [];
  let raw = '';
  let words = [];
  let word = '';
  let inWord = false;
  let redirectPending = false;
  let state = 'normal';

  const endWord = () => {
    if (!inWord) {
      return true;
    }

    const finished = word;
    word = '';
    inWord = false;

    if (redirectPending) {
      redirectPending = false;
      return allowFileRedirects && isSafeRedirectTarget(finished, baseDir);
    }

    words.push(finished);
    return true;
  };

  const endSegment = (next = '') => {
    if (!endWord() || redirectPending || words.length === 0) {
      return false;
    }

    segments.push({ raw: raw.trim(), words, next });
    raw = '';
    words = [];
    return true;
  };

  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    const next = command[i + 1];

    if (state === 'single') {
      raw += ch;
      if (ch === "'") {
        state = 'normal';
      } else {
        word += ch;
      }
      continue;
    }

    if (state === 'double') {
      raw += ch;
      if (ch === '"') {
        state = 'normal';
      } else if (ch === '`' || (ch === '$' && next === '(')) {
        return failure;
      } else if (ch === '\\' && next !== undefined && '"\\$`'.includes(next)) {
        word += next;
        raw += next;
        i += 1;
      } else {
        word += ch;
      }
      continue;
    }

    if (ch === ' ' || ch === '\t') {
      if (!endWord()) {
        return failure;
      }
      raw += ch;
    } else if (ch === "'" || ch === '"') {
      state = ch === "'" ? 'single' : 'double';
      inWord = true;
      raw += ch;
    } else if (ch === '\\') {
      if (next === undefined || next === '\n' || next === '\r') {
        return failure;
      }
      word += next;
      inWord = true;
      raw += ch + next;
      i += 1;
    } else if (ch === '|') {
      if (next === '&' || !endSegment(next === '|' ? '||' : '|')) {
        return failure;
      }
      if (next === '|') {
        i += 1;
      }
    } else if (ch === ';') {
      if (!endSegment(';')) {
        return failure;
      }
    } else if (ch === '&' && next === '&') {
      if (!endSegment('&&')) {
        return failure;
      }
      i += 1;
    } else if (ch === '&' && next === '>') {
      if (!endWord()) {
        return failure;
      }
      redirectPending = true;
      raw += '&>';
      i += 1;
      if (command[i + 1] === '>') {
        raw += '>';
        i += 1;
      }
    } else if (ch === '>') {
      if (inWord && /^\d+$/.test(word)) {
        word = '';
        inWord = false;
      } else if (!endWord()) {
        return failure;
      }
      raw += ch;
      if (next === '>') {
        raw += '>';
        i += 1;
      }
      if (command[i + 1] === '&') {
        // 2>&1 のようなファイル記述子の複製のみ許可します。
        if (!/[0-9-]/.test(command[i + 2] ?? '')) {
          return failure;
        }
        raw += `&${command[i + 2]}`;
        i += 2;
      } else {
        redirectPending = true;
      }
    } else if (ch === '$' && next === "'") {
      return failure;
    } else if (
      ch === '`' ||
      ch === '<' ||
      ch === '(' ||
      ch === ')' ||
      ch === '&' ||
      ch === '\n' ||
      ch === '\r' ||
      (ch === '$' && next === '(') ||
      (ch === '#' && !inWord)
    ) {
      return failure;
    } else {
      word += ch;
      inWord = true;
      raw += ch;
    }
  }

  if (state !== 'normal' || !endSegment()) {
    return failure;
  }

  return { ok: true, segments };
}

/**
 * 先頭の環境変数代入を除去します。危険な変数が含まれる場合は null を返します。
 *
 * @param {{raw: string, words: string[], next?: string}} segment 解析済みセグメント
 * @returns {{raw: string, words: string[], next?: string}|null} 環境変数を除去したセグメント
 */
export function stripLeadingEnv(segment) {
  const words = [...segment.words];

  while (words.length > 0 && /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0])) {
    if (UNSAFE_ENV_NAME.test(words[0].split('=')[0])) {
      return null;
    }
    words.shift();
  }

  return { ...segment, raw: segment.raw.replace(ENV_ASSIGNMENT_PREFIX, '').trim(), words };
}

/**
 * 先頭の`cd <dir>`の移動先を返します。
 *
 * @param {Array<{words: string[]}>} segments 解析済みセグメント
 * @returns {string|undefined} 移動先。先頭が`cd <dir>`でない場合はundefined
 */
export function getLeadingCdTarget(segments) {
  const [first] = segments;
  const isCd = segments.length > 1 && first.words[0] === 'cd' && first.words.length === 2;

  return isCd ? first.words[1] : undefined;
}

/**
 * 先頭の`cd <dir>`セグメントを取り除きます。
 *
 * @param {Array<{words: string[]}>} segments 解析済みセグメント
 * @returns {Array<{words: string[]}>} 先頭の`cd <dir>`を除いたセグメント
 */
export function dropLeadingCd(segments) {
  return getLeadingCdTarget(segments) === undefined ? segments : segments.slice(1);
}
