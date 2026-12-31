/**
 * @fileoverview URLのパターンの解釈と一致判定
 *
 * パターンは`https://`で始め、ホストとパスを書きます。
 *
 * - ホストの先頭の`*.`: 1階層以上の任意のサブドメインに一致します
 * - ホストのそれ以外の`*`: `.`をまたがない文字列に一致します(`doc*.github.com`、`api.*.example.com`)
 * - パスの`*`: 任意の文字列に一致します
 *
 * ホストの比較とパスの一致を分けるのは、`*`が`/`をまたぐとホストをすり抜けられるためです。
 * たとえば`https://*.github.com/*`をURLの全体に正規表現で当てると、
 * `https://evil.example/.github.com/`のような、ホストが違うURLにも一致してしまいます。
 *
 * ホストの末尾の2階層に`*`を使えないのは、`*github.com`や`github.*`が
 * `evilgithub.com`や`github.evil`のような、他人が取得できるドメインに一致するためです。
 */

/**
 * URLのパターンを、判定に使う形へコンパイルします。
 *
 * 次の場合はコンパイルできず、`undefined`を返します。
 *
 * - `https://`で始まらない
 * - ホストにポートや資格情報など、英数字・`-`・`.`・`*`以外の文字を含む
 * - ホストの末尾の2階層に`*`を含む
 *
 * @param {string} pattern URLのパターン
 * @returns {{ pattern: string, test: (url: URL) => boolean }|undefined} コンパイルしたパターン
 */
export function compileUrlPattern(pattern) {
  if (typeof pattern !== 'string') {
    return undefined;
  }

  const match = /^https:\/\/([^/?#]+)(\/.*)?$/.exec(pattern);

  if (!match) {
    return undefined;
  }

  const [, hostPart, pathPart = '/'] = match;
  const hostRegexp = compileHostPattern(hostPart.toLowerCase());

  if (!hostRegexp) {
    return undefined;
  }

  const pathRegexp = new RegExp(`^${toRegexpSource(pathPart, '.*')}$`);

  return {
    pattern,
    test(url) {
      return hostRegexp.test(url.hostname.toLowerCase()) && pathRegexp.test(`${url.pathname}${url.search}`);
    },
  };
}

/**
 * ホストのパターンを正規表現に変換します。
 *
 * @param {string} host 小文字にそろえたホストのパターン
 * @returns {RegExp|undefined} ホスト全体に当てる正規表現。対応していないパターンの場合はundefined
 */
function compileHostPattern(host) {
  const labels = host.split('.');

  if (!/^[a-z0-9.*-]+$/.test(host) || labels.some((label) => !label)) {
    return undefined;
  }

  if (!host.includes('*')) {
    return new RegExp(`^${toRegexpSource(host, '')}$`);
  }

  if (labels.length < 3 || labels.slice(-2).some((label) => label.includes('*'))) {
    return undefined;
  }

  const sources = labels.map((label, index) => {
    if (label === '*') {
      return index === 0 ? '[^.]+(?:\\.[^.]+)*' : '[^.]+';
    }

    return toRegexpSource(label, '[^.]*');
  });

  return new RegExp(`^${sources.join('\\.')}$`);
}

/**
 * パターンの文字列を正規表現のソースに変換します。
 *
 * `*`は`wildcard`に置き換え、それ以外は文字どおりに扱います。
 *
 * @param {string} text パターンの文字列
 * @param {string} wildcard `*`を置き換える正規表現のソース
 * @returns {string} 正規表現のソース
 */
function toRegexpSource(text, wildcard) {
  return text.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, () => wildcard);
}
