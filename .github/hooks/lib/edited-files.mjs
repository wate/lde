/**
 * @fileoverview 編集ツールの入力からの、書き込み先のパスの取り出し
 *
 * 編集を扱うフックが共通で使う。
 * ツール名と入力の形はハーネスで変わるため、受け取りうる形をここにまとめる。
 */

import path from 'node:path';

// ツール名はハーネスとイベント名の記法で変わる。
// 2026-12-01の実測では、Copilotハーネスはランタイム名(`edit`、`create`、`apply_patch`)で届く。
// Claude互換名(Edit/Write)と旧Localハーネスの名前も受け付ける。
export const EDIT_TOOL_NAMES = Object.freeze([
  'apply_patch',
  'create',
  'create_file',
  'edit',
  'replace_string_in_file',
  'multi_replace_string_in_file',
  'insert_edit_into_file',
  'str_replace_editor',
  'write',
  'Edit',
  'Write',
]);

/**
 * パスをワークスペース相対へ正規化します。
 *
 * @param {string} filePath ファイルパス
 * @param {string} baseDir ワークスペースディレクトリ
 * @returns {string} 正規化済み相対パス。ワークスペース外の場合は空文字
 */
export function toRelativePath(filePath, baseDir) {
  const relativePath = path.relative(baseDir, path.resolve(baseDir, filePath)).replace(/\\/g, '/');

  if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    return '';
  }

  return relativePath;
}

/**
 * `apply_patch`のパッチ本文から、対象ファイルを抽出します。
 *
 * ファイル名を変える場合は、移動元と移動先(`Move to`)の両方を返します。
 *
 * @param {string} patch パッチ本文
 * @returns {string[]} ファイルパス一覧
 */
function extractFilesFromPatch(patch) {
  return patch
    .split(/\r?\n/)
    .map((line) => line.match(/^\*\*\*\s+(?:(?:Add|Update|Delete)\s+File|Move\s+to):\s+(.+)$/))
    .filter(Boolean)
    .flatMap((match) => match[1].split(/\s+->\s+/))
    .map((filePath) => filePath.trim())
    .filter(Boolean);
}

/**
 * オブジェクトからファイルパスを取り出します。
 *
 * パスのキーはハーネスで変わるため、`path`、`filePath`、`file_path`の順に探します。
 *
 * @param {object} source ツール入力、または置換の要素
 * @returns {string[]} ファイルパス一覧
 */
function extractPath(source) {
  const found = [source?.path, source?.filePath, source?.file_path].find(
    (candidate) => typeof candidate === 'string' && candidate.trim() !== '',
  );

  return found ? [found] : [];
}

/**
 * 編集ツールの入力から、書き込み先のファイルパスを抽出します。
 *
 * `apply_patch`のパッチ本文は、文字列で届く場合と、`input`キーを持つオブジェクトで届く場合があります。
 *
 * @param {string} toolName ツール名
 * @param {object|string|undefined} toolInput ツール入力
 * @returns {string[]} ファイルパス一覧
 */
export function extractEditedFiles(toolName, toolInput) {
  if (toolName === 'apply_patch') {
    const patch = typeof toolInput === 'string' ? toolInput : toolInput?.input;

    return typeof patch === 'string' ? extractFilesFromPatch(patch) : [];
  }

  if (!toolInput || typeof toolInput !== 'object') {
    return [];
  }

  return Array.isArray(toolInput.replacements) ? toolInput.replacements.flatMap(extractPath) : extractPath(toolInput);
}
