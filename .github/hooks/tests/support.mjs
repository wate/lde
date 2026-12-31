/**
 * @fileoverview フックのテストで共通に使う、実行と一時ワークスペースの補助
 */

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOOKS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const hookNames = readdirSync(HOOKS_DIR).filter((name) => existsSync(path.join(HOOKS_DIR, name, 'index.mjs')));

/**
 * フックだけを置いた一時ワークスペースを作ります。
 *
 * 導入先の`config.jsonc`は写さず、渡された設定だけを置きます。
 * 使い終わったら、呼び出し側で削除します。
 *
 * @param {Record<string, object>} [configs] フック名と`config.jsonc`の内容
 * @param {Record<string, string>} [files] ワークスペースに置くファイルのパスと内容
 * @returns {string} ワークスペースのパス
 */
export function createWorkspace(configs = {}, files = {}) {
  const workspace = realpathSync(mkdtempSync(path.join(tmpdir(), 'hooks-test-')));
  const hooksDir = path.join(workspace, '.github/hooks');

  cpSync(path.join(HOOKS_DIR, 'lib'), path.join(hooksDir, 'lib'), { recursive: true });
  for (const hookName of hookNames) {
    cpSync(path.join(HOOKS_DIR, hookName, 'index.mjs'), path.join(hooksDir, hookName, 'index.mjs'));
  }
  for (const [hookName, config] of Object.entries(configs)) {
    writeFileSync(path.join(hooksDir, hookName, 'config.jsonc'), JSON.stringify(config));
  }
  for (const [file, content] of Object.entries(files)) {
    const filePath = path.join(workspace, file);

    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, content, { mode: 0o755 });
  }

  return workspace;
}

/**
 * ワークスペースに置いたフックを実行する関数をまとめて作ります。
 *
 * @param {string} root フックを置いたワークスペースのパス
 * @returns {{ runHook: Function, decide: Function, registerCases: Function, registerClaudeToolCases: Function }} 実行と登録の関数
 */
export function createRunner(root) {
  /**
   * フックを実行し、標準出力のJSONを返します。
   *
   * @param {string} hookName フックのディレクトリ名
   * @param {string} input 標準入力に渡す文字列
   * @returns {object} 標準出力をパースしたJSON
   */
  function runHook(hookName, input) {
    const result = spawnSync('node', [path.join(root, '.github/hooks', hookName, 'index.mjs')], {
      input,
      cwd: root,
      encoding: 'utf8',
    });

    return JSON.parse(result.stdout);
  }

  /**
   * ターミナルコマンドに対するフックの判定を返します。
   *
   * @param {string} hookName フックのディレクトリ名
   * @param {string} command 実行コマンド
   * @param {string} [cwd] ワークスペースのパス。省略した場合は`root`
   * @returns {string} allow / ask / deny / neutral のいずれか
   */
  function decide(hookName, command, cwd = root) {
    const payload = { tool_name: 'run_in_terminal', cwd, tool_input: { command } };
    const output = runHook(hookName, JSON.stringify(payload));

    return output.permissionDecision ?? 'neutral';
  }

  /**
   * 期待値の一覧から、コマンドごとのテストを登録します。
   *
   * @param {string} hookName フックのディレクトリ名
   * @param {Record<string, string[]>} expectations 判定ごとのコマンド一覧
   * @returns {void}
   */
  function registerCases(hookName, expectations) {
    for (const [expected, commands] of Object.entries(expectations)) {
      for (const command of commands) {
        test(`${hookName}: ${expected}: ${command.replaceAll('\n', '\\n')}`, () => {
          assert.equal(decide(hookName, command), expected);
        });
      }
    }
  }

  /**
   * 旧形式やClaude互換ツール名での判定を検証します。
   *
   * 判定ロジックは旧Localハーネス名と同一であることを回帰テストで担保します。
   *
   * @param {string} hookName フックのディレクトリ名
   * @param {Record<string, string[]>} expectations 判定ごとのコマンド一覧
   * @returns {void}
   */
  function registerClaudeToolCases(hookName, expectations) {
    for (const [expected, commands] of Object.entries(expectations)) {
      for (const command of commands) {
        test(`${hookName}: ${expected}: (tool_name=Bash) ${command.replaceAll('\n', '\\n')}`, () => {
          const payload = { tool_name: 'Bash', cwd: root, tool_input: { command } };
          const output = runHook(hookName, JSON.stringify(payload));

          assert.equal(output.permissionDecision ?? 'neutral', expected);
        });
      }
    }
  }

  return { runHook, decide, registerCases, registerClaudeToolCases };
}
