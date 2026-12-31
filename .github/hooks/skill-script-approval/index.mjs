#!/usr/bin/env node

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { runTerminalCommandHook } from '../lib/hook-io.mjs';
import { extractScriptPath, resolvePath, toWorkspaceRelativePath } from '../lib/script-command.mjs';
import { normalizeStringArray } from '../lib/config.mjs';

const DEFAULT_CONFIG = Object.freeze({
  trustedSkills: { '.github/skills': ['*'], '.agents/skills': ['feedback'] },
  // 引数で渡したコマンドや実行ファイルを起動するスキル。許可すると、ほかのフックの判定を迂回できる
  excludedSkillNames: ['devcontainer', 'svg-js'],
  trustedLocations: ['scripts'],
  trustedExtensions: ['.mjs'],
});

/**
 * ディレクトリごとの許可スキルの設定を正規化します。
 *
 * @param {unknown} value 設定値(ディレクトリから、許可するスキル名の配列へのマップ)
 * @returns {Map<string, Set<string>>} ディレクトリから、許可するスキル名の集合へのマップ。形式が不正な場合は空
 */
function normalizeTrustedSkills(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return new Map();
  }

  return new Map(
    Object.entries(value)
      .map(([directory, names]) => [
        directory.trim().replace(/^\.\//, '').replace(/\/+$/, ''),
        new Set(normalizeStringArray(names)),
      ])
      .filter(([directory]) => directory !== ''),
  );
}

/**
 * ホワイトリスト設定を読み込み、扱いやすいSetへ正規化します。
 *
 * 設定ファイルがない場合は既定値を使います。
 * 設定ファイルを読めない場合は、意図より広く許可しないよう、何も許可しない設定を返します。
 *
 * @returns {{
 *   trustedSkills: Map<string, Set<string>>,
 *   excludedSkillNames: Set<string>,
 *   trustedLocations: Set<string>,
 *   trustedExtensions: Set<string>
 * }} 正規化済み設定
 */
function loadConfig() {
  const configUrl = new URL('./config.jsonc', import.meta.url);
  let parsed = {};

  try {
    parsed = JSON.parse(readFileSync(configUrl, 'utf8')) ?? {};
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      console.error(`[skill-script-approval] failed to load config.jsonc: ${error.message}`);
      parsed = { trustedSkills: {} };
    }
  }

  // 旧形式の設定を無視して既定値を使うと、意図より広く許可してしまう
  if (parsed.trustedSkills === undefined && (parsed.trustedSkillNames || parsed.trustedDirectories)) {
    console.error('[skill-script-approval] trustedSkillNames is no longer supported: use trustedSkills');
    parsed = { ...parsed, trustedSkills: {} };
  }

  const read = (key) => normalizeStringArray(parsed[key], DEFAULT_CONFIG[key]);

  return {
    trustedSkills: normalizeTrustedSkills(parsed.trustedSkills ?? DEFAULT_CONFIG.trustedSkills),
    excludedSkillNames: new Set(read('excludedSkillNames')),
    trustedLocations: new Set(read('trustedLocations')),
    trustedExtensions: new Set(read('trustedExtensions')),
  };
}

/**
 * ワイルドカードを含むパターンに値が一致するか判定します。
 *
 * `*` は任意長の文字列、`?` は任意の1文字として扱います。
 *
 * @param {string} value 判定対象の値
 * @param {string} pattern ワイルドカードパターン
 * @returns {boolean} 一致した場合はtrue
 */
function matchesWildcardPattern(value, pattern) {
  const escapedPattern = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*')
    .replace(/\?/g, '.');

  return new RegExp(`^${escapedPattern}$`).test(value);
}

/**
 * 複数パターンのいずれかに一致するか判定します。
 *
 * @param {string} value 判定対象の値
 * @param {Set<string>} patterns ワイルドカード対応パターン集合
 * @returns {boolean} 一致した場合はtrue
 */
function matchesAnyPattern(value, patterns) {
  return Array.from(patterns).some((pattern) => matchesWildcardPattern(value, pattern));
}

/**
 * パスがホワイトリスト条件に一致するか判定します。
 *
 * @param {string} relativePath ワークスペース相対パス
 * @param {{
 *   trustedSkills: Map<string, Set<string>>,
 *   excludedSkillNames: Set<string>,
 *   trustedLocations: Set<string>,
 *   trustedExtensions: Set<string>
 * }} config 設定
 * @returns {{ok: boolean, reason: string}} 判定結果
 */
function matchTrustedPath(relativePath, config) {
  const matched = Array.from(config.trustedSkills).find(([value]) => relativePath.startsWith(`${value}/`));

  if (!matched) {
    return { ok: false, reason: '' };
  }

  const [directory, trustedNames] = matched;

  const [skillName, location, ...rest] = relativePath.slice(directory.length + 1).split('/');

  if (rest.length === 0) {
    return { ok: false, reason: '' };
  }

  const extension = path.extname(relativePath).toLowerCase();
  const basename = path.basename(relativePath, extension);

  if (!matchesAnyPattern(skillName, trustedNames)) {
    return { ok: false, reason: '' };
  }

  if (matchesAnyPattern(skillName, config.excludedSkillNames)) {
    return { ok: false, reason: '' };
  }

  if (!config.trustedLocations.has(location)) {
    return { ok: false, reason: '' };
  }

  if (!config.trustedExtensions.has(extension)) {
    return { ok: false, reason: '' };
  }

  // テスト用ファイルは自動承認の対象外とする
  // - ファイル名が「test」または「test-」で始まる
  // - ファイル名が「_test」で終わる
  if (/^test(-|$)/.test(basename) || basename.endsWith('_test')) {
    return { ok: false, reason: '' };
  }

  return {
    ok: true,
    reason: `Trusted skill helper asset: ${relativePath}`,
  };
}

/**
 * 実行コマンドが自動承認対象か判定します。
 *
 * @param {string} command 実行コマンド
 * @param {string} cwd ワークスペースパス
 * @param {{
 *   trustedSkills: Map<string, Set<string>>,
 *   excludedSkillNames: Set<string>,
 *   trustedLocations: Set<string>,
 *   trustedExtensions: Set<string>
 * }} config 設定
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

await runTerminalCommandHook('skill-script-approval', (command, payload) => {
  const result = isTrustedCommand(command, payload.cwd, loadConfig());

  return result.ok ? { decision: 'allow', reason: result.reason } : undefined;
});
