/**
 * @fileoverview フック共通の入出力処理
 *
 * 標準入力のペイロード読み取り、判定結果の出力、失敗時のフェイルセーフをまとめる。
 * 失敗時は判定せず、通常の承認フローへ委ねる。
 */

import process from 'node:process';

export const TERMINAL_TOOLS = new Set(['run_in_terminal', 'send_to_terminal']);

// CLAUDE系ツール名: Copilotハーネス(Agent Host / Copilot SDK)は
// Claude互換のツール名でペイロードを送る(2026-10-05にVS Codeで実測: Edit, Read は確認済み)。
// Bash: ターミナル実行(tool_input.command は旧ハーネスと同一形状、2026-10-05実測)
// 2026-12-01の実測では、ターミナル実行は小文字の`bash`で届いたため、両方を受け付ける。
export const CLAUDE_TERMINAL_TOOLS = new Set(['Bash', 'bash', 'PowerShell', 'powershell']);

/**
 * ツール名がターミナル系ツールか判定します。
 *
 * 旧Localハーネス名とClaude系ツール名の双方に対応する。
 *
 * @param {string} toolName ツール名
 * @returns {boolean} ターミナル系ツールの場合はtrue
 */
export function isTerminalTool(toolName) {
  return TERMINAL_TOOLS.has(toolName) || CLAUDE_TERMINAL_TOOLS.has(toolName);
}

/**
 * 標準入力からフックのJSONペイロードを読み取ります。
 *
 * @returns {Promise<string>} 標準入力の文字列
 */
export function readStdin() {
  return new Promise((resolve, reject) => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      data += chunk;
    });
    process.stdin.on('end', () => resolve(data));
    process.stdin.on('error', reject);
  });
}

/**
 * JSONを標準出力へ書き出します。
 *
 * @param {object} payload 出力するJSONオブジェクト
 * @returns {void}
 */
export function printJson(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

/**
 * 判定を行わず、通常の処理へ委ねます。
 *
 * @param {string} [systemMessage] 任意の補足メッセージ
 * @param {{includeInContext?: boolean}} [options] 追加コンテキストを出力できるイベントかどうか
 * @returns {void}
 */
export function neutral(systemMessage = '', { includeInContext = false } = {}) {
  if (!systemMessage) {
    printJson({});
    return;
  }

  process.stderr.write(`${systemMessage}\n`);
  printJson(includeInContext ? { additionalContext: systemMessage } : {});
}

/**
 * PreToolUseの判定を出力します。
 *
 * @param {'allow'|'ask'|'deny'} decision 判定
 * @param {string} reason 判定理由
 * @returns {void}
 */
export function decide(decision, reason) {
  printJson({
    permissionDecision: decision,
    permissionDecisionReason: reason,
  });
}

/**
 * ツール入力から実行コマンド文字列を取り出します。
 *
 * @param {string} toolName ツール名
 * @param {object|string} toolInput ツール入力
 * @returns {string} 実行コマンド。ターミナル系ツール以外は空文字
 */
export function extractCommand(toolName, toolInput) {
  if (!isTerminalTool(toolName) || !toolInput || typeof toolInput !== 'object') {
    return '';
  }

  return typeof toolInput.command === 'string' ? toolInput.command : '';
}

/**
 * ペイロードやツール呼び出しの要素からツール名を取り出します。
 *
 * @param {object} source ペイロードまたはツール呼び出し
 * @returns {string} ツール名。取得できなければ空文字
 */
export function resolveToolName(source) {
  if (!source || typeof source !== 'object') {
    return '';
  }

  for (const key of ['toolName', 'tool_name', 'name']) {
    if (typeof source[key] === 'string' && source[key]) {
      return source[key];
    }
  }

  return '';
}

/**
 * ツール入力をそろえます。
 *
 * オブジェクトを表すJSON文字列で届いた場合は、オブジェクトへ変換します。
 * それ以外の文字列(`apply_patch`のパッチ本文など)は、そのまま返します。
 *
 * @param {object|string|undefined} toolInput ツール入力
 * @returns {object|string|undefined} そろえたツール入力
 */
function normalizeToolInput(toolInput) {
  if (typeof toolInput !== 'string') {
    return toolInput;
  }

  try {
    const parsed = JSON.parse(toolInput);

    return parsed && typeof parsed === 'object' ? parsed : toolInput;
  } catch {
    return toolInput;
  }
}

/**
 * ツール入力を取り出します。
 *
 * @param {object} payload フックのペイロード
 * @returns {object|string|undefined} ツール入力
 */
export function resolveToolInput(payload) {
  if (!payload || typeof payload !== 'object') {
    return undefined;
  }

  return normalizeToolInput(payload.toolArgs ?? payload.tool_input);
}

/**
 * フックのペイロードから、判定対象のツール呼び出し一覧を取り出します。
 *
 * 2026-12-01の実測では、`preToolUse`は`toolCalls`の配列、`postToolUse`は
 * `toolName`と`toolArgs`で届く。旧ハーネスの`tool_name`と`tool_input`も受け付ける。
 *
 * @param {object} payload フックのペイロード
 * @returns {Array<{id: string, name: string, args: object|string|undefined}>} ツール呼び出しの一覧
 */
export function getToolCalls(payload) {
  if (payload && typeof payload === 'object' && Array.isArray(payload.toolCalls)) {
    return payload.toolCalls
      .filter((call) => call && typeof call === 'object')
      .map((call) => ({
        id: typeof call.id === 'string' ? call.id : typeof call.toolCallId === 'string' ? call.toolCallId : '',
        name: resolveToolName(call),
        args: normalizeToolInput(call.args ?? call.toolArgs ?? call.tool_input),
      }));
  }

  const id = payload && typeof payload === 'object' ? payload.toolCallId ?? payload.tool_use_id ?? '' : '';

  return [{ id: typeof id === 'string' ? id : '', name: resolveToolName(payload), args: resolveToolInput(payload) }];
}

/**
 * フックを実行します。
 *
 * ペイロードを読み取って`handler`へ渡します。
 * 読み取りや処理で例外が発生した場合は、判定せず警告メッセージ付きで通常の処理へ委ねます。
 *
 * @param {string} hookName フック名(警告メッセージに使用)
 * @param {(payload: object) => Promise<void>|void} handler ペイロードを処理して出力する関数
 * @param {{includeWarningInContext?: boolean}} [options] 警告を追加コンテキストへ出力できるイベントかどうか
 * @returns {Promise<void>} 実行結果
 */
export async function runHook(hookName, handler, { includeWarningInContext = false } = {}) {
  try {
    const rawInput = await readStdin();
    const payload = rawInput.trim() ? JSON.parse(rawInput) : {};

    await handler(payload);
  } catch (error) {
    neutral(`${hookName} hook warning: ${error instanceof Error ? error.message : String(error)}`, {
      includeInContext: includeWarningInContext,
    });
  }
}

/**
 * ターミナルコマンドを対象とするPreToolUseフックを実行します。
 *
 * ターミナル系以外のツールは判定しません。
 * `judge`が判定を返した場合はそれを出力し、返さない場合は通常の承認フローへ委ねます。
 * 1回の呼び出しに複数のコマンドが含まれる場合は、deny、ask、allowの順に強い判定を採用します。
 * allowは、含まれるすべての呼び出しがallowと判定できた場合だけ返します。
 *
 * @param {string} hookName フック名
 * @param {(command: string, payload: object, call: {id: string, name: string, args: object|string|undefined}) => {decision: 'allow'|'ask'|'deny', reason: string}|undefined} judge 判定関数
 * @returns {Promise<void>} 実行結果
 */
export async function runTerminalCommandHook(hookName, judge) {
  await runHook(hookName, (payload) => {
    const allCalls = getToolCalls(payload);
    const calls = allCalls.filter((call) => isTerminalTool(call.name));

    if (calls.length === 0) {
      neutral();
      return;
    }

    const results = calls
      .map((call) => judge(extractCommand(call.name, call.args), payload, call))
      .filter(Boolean);

    const denied = results.find((result) => result.decision === 'deny');
    if (denied) {
      decide('deny', denied.reason);
      return;
    }

    const asked = results.find((result) => result.decision === 'ask');
    if (asked) {
      decide('ask', asked.reason);
      return;
    }

    const allCallsAreTerminal = allCalls.length === calls.length;
    const allAllowed = results.length === calls.length && results.every((result) => result.decision === 'allow');

    if (allCallsAreTerminal && allAllowed) {
      decide(
        'allow',
        results
          .map((result) => result.reason)
          .filter(Boolean)
          .join(' / '),
      );
      return;
    }

    neutral();
  });
}
