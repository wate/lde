#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { runTerminalCommandHook } from '../lib/hook-io.mjs';
import { extractScriptPath, resolvePath, toWorkspaceRelativePath } from '../lib/script-command.mjs';
import { normalizeStringArray } from '../lib/config.mjs';

const DEFAULT_CONFIG = Object.freeze({
  trustedDirectories: ['bin', 'scripts'],
  trustedExtensions: ['', '.mjs', '.js', '.sh', '.py', '.php', '.rb'],
});

/**
 * 設定を読み込み、扱いやすいSetへ正規化します。
 *
 * @returns {{ trustedDirectories: Set<string>, trustedExtensions: Set<string> }} 正規化済み設定
 */
function loadConfig() {
  const configUrl = new URL('./config.jsonc', import.meta.url);

  try {
    const parsed = JSON.parse(readFileSync(configUrl, 'utf8'));
    const trustedDirectories = normalizeStringArray(parsed.trustedDirectories, DEFAULT_CONFIG.trustedDirectories).map(
      (value) => value.replace(/^\.\//, '').replace(/\/+$/, ''),
    );
    // 空文字は拡張子なしのスクリプトを意味するため残す
    const trustedExtensions = normalizeStringArray(parsed.trustedExtensions, DEFAULT_CONFIG.trustedExtensions, {
      keepEmpty: true,
    });

    return {
      trustedDirectories: new Set(trustedDirectories.filter(Boolean)),
      trustedExtensions: new Set(trustedExtensions),
    };
  } catch {
    return {
      trustedDirectories: new Set(DEFAULT_CONFIG.trustedDirectories),
      trustedExtensions: new Set(DEFAULT_CONFIG.trustedExtensions),
    };
  }
}

/**
 * パスが信頼済みディレクトリ条件に一致するか判定します。
 *
 * @param {string} relativePath ワークスペース相対パス
 * @param {{trustedDirectories: Set<string>, trustedExtensions: Set<string>}} config 設定
 * @returns {{ok: boolean, reason: string}} 判定結果
 */
function matchTrustedPath(relativePath, config) {
  const normalized = relativePath.replace(/^\.\//, '').replace(/\\/g, '/');
  const matchedDirectory = Array.from(config.trustedDirectories).find(
    (trustedDirectory) => normalized === trustedDirectory || normalized.startsWith(`${trustedDirectory}/`),
  );

  if (!matchedDirectory) {
    return { ok: false, reason: '' };
  }

  const extension = path.extname(normalized).toLowerCase();
  if (!config.trustedExtensions.has(extension)) {
    return { ok: false, reason: '' };
  }

  return {
    ok: true,
    reason: `Trusted project script: ${normalized} (matched ${matchedDirectory})`,
  };
}

/**
 * 実行コマンドが自動承認対象か判定します。
 *
 * @param {string} command 実行コマンド
 * @param {string} cwd ワークスペースパス
 * @param {{trustedDirectories: Set<string>, trustedExtensions: Set<string>}} config 設定
 * @returns {{ok: boolean, reason: string}} 判定結果
 */
function isTrustedCommand(command, cwd, config) {
  if (!command || typeof command !== 'string') {
    return { ok: false, reason: '' };
  }

  const scriptToken = extractScriptPath(command);

  if (!scriptToken) {
    return { ok: false, reason: '' };
  }

  const resolvedPath = resolvePath(scriptToken, cwd);
  if (!resolvedPath || !existsSync(resolvedPath)) {
    return { ok: false, reason: '' };
  }

  const relativePath = toWorkspaceRelativePath(resolvedPath, cwd);
  if (!relativePath) {
    return { ok: false, reason: '' };
  }

  return matchTrustedPath(relativePath, config);
}

await runTerminalCommandHook('trusted-directory-script-approval', (command, payload) => {
  const result = isTrustedCommand(command, payload.cwd, loadConfig());

  return result.ok ? { decision: 'allow', reason: result.reason } : undefined;
});
