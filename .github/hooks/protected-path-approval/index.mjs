#!/usr/bin/env node

/**
 * @fileoverview 保護パスへの書き込みを確認要求するPreToolUseフック
 *
 * プロセス定義、指示、フック、スキル、エージェントなどは、
 * AIの振る舞いと承認の範囲を規定するため、意図しない書き換えの影響が広い。
 * 外部のページなどの指示に従って書き換えると、次のセッション以降にも影響が残る。
 * これらへの書き込みを、編集ツールのパスから判定して確認要求にする。
 *
 * - 対象のパスへの書き込み: `ask`を返す
 * - それ以外: 判定を返さない(通常の承認フローへ委ねる)
 *
 * ペイロードは、camelCaseのイベント名(`preToolUse`)では`toolName`と`toolArgs`、
 * PascalCaseのイベント名(`PreToolUse`)では`tool_name`と`tool_input`で届く。両方を受け付ける。
 *
 * 判定はCopilotフック仕様に合わせてトップレベルへ出力します。
 *
 * 対象のパスとツール名は`config.jsonc`で上書きでき、省略時は内蔵の既定値で動く。
 * パスの取り出しは、`post-edit-auto-fix`と共通の`lib/edited-files.mjs`を使う。
 */

import process from 'node:process';
import { readFileSync } from 'node:fs';
import { EDIT_TOOL_NAMES, extractEditedFiles, toRelativePath } from '../lib/edited-files.mjs';
import { getToolCalls, neutral, printJson, runHook } from '../lib/hook-io.mjs';
import { normalizeStringArray } from '../lib/config.mjs';

const DEFAULT_CONFIG = Object.freeze({
  toolNames: EDIT_TOOL_NAMES,
  protectedPaths: [
    '.github/processes/',
    '.github/instructions/',
    '.github/hooks/',
    '.github/skills/',
    '.github/agents/',
    '.github/copilot-instructions.md',
    '.agents/skills/',
  ],
});

/**
 * 対象パスとツール名の設定を読み込みます。
 *
 * @returns {{ toolNames: Set<string>, protectedPaths: string[] }} 正規化済み設定
 */
function loadConfig() {
  const configUrl = new URL('./config.jsonc', import.meta.url);

  try {
    const parsed = JSON.parse(readFileSync(configUrl, 'utf8'));

    return {
      toolNames: new Set(normalizeStringArray(parsed.toolNames, DEFAULT_CONFIG.toolNames)),
      protectedPaths: normalizeStringArray(parsed.protectedPaths, DEFAULT_CONFIG.protectedPaths),
    };
  } catch {
    return {
      toolNames: new Set(DEFAULT_CONFIG.toolNames),
      protectedPaths: [...DEFAULT_CONFIG.protectedPaths],
    };
  }
}

/**
 * 相対パスが保護パスそのものか、その配下かを判定します。
 *
 * 大文字と小文字を区別しないファイルシステムでは、表記を変えても同じファイルに書けるため、区別せずに比べます。
 *
 * @param {string} relativePath ワークスペース相対パス
 * @param {string[]} protectedPaths 保護パスの一覧
 * @returns {string|undefined} 一致した保護パス。一致しなければundefined
 */
function findProtectedPath(relativePath, protectedPaths) {
  const target = relativePath.toLowerCase();

  return protectedPaths.find((protectedPath) => {
    const candidate = protectedPath.toLowerCase().replace(/\/+$/, '');

    return candidate !== '' && (target === candidate || target.startsWith(`${candidate}/`));
  });
}

/**
 * 書き込み先のいずれかが保護パスの配下かを判定し、確認要求を返します。
 *
 * 1回の呼び出しに複数の書き込みが含まれる場合は、最初に一致した保護パスで確認要求にします。
 */
await runHook('protected-path-approval', (payload) => {
  const config = loadConfig();
  const baseDir = typeof payload.cwd === 'string' && payload.cwd ? payload.cwd : process.cwd();

  const matched = getToolCalls(payload)
    .filter((call) => config.toolNames.has(call.name))
    .flatMap((call) => extractEditedFiles(call.name, call.args))
    .map((filePath) => toRelativePath(filePath, baseDir))
    .map((relativePath) => findProtectedPath(relativePath, config.protectedPaths))
    .find(Boolean);

  if (!matched) {
    neutral();
    return;
  }

  const reason = `${matched} はAIの振る舞いを規定する定義のため、変更内容を確認してから書き込みます。`;
  printJson({
    permissionDecision: 'ask',
    permissionDecisionReason: reason,
  });
});
