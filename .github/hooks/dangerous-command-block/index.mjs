#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { runTerminalCommandHook } from '../lib/hook-io.mjs';
import { normalizeStringArray } from '../lib/config.mjs';

const DEFAULT_CONFIG = Object.freeze({
  denyPatternGroups: Object.freeze({
    'broad-recursive-delete': Object.freeze([
      '(?:^|[\\s;&|(])rm\\s+(?:-{1,2}[A-Za-z][A-Za-z-]*\\s+)*(?:-[A-Za-z]*[rR][A-Za-z]*|--recursive)\\s+(?:-{1,2}[A-Za-z][A-Za-z-]*\\s+)*(?:/\\*?|~/?|\\$(?:HOME|PWD)/?|\\$\\{(?:HOME|PWD)\\}/?)(?:\\s|$)',
      '(?:^|[\\s;&|(])rm\\s[^\\n]*--no-preserve-root',
    ]),
    'privilege-escalation': Object.freeze(['(?:^|[\\s;&|(])(?:sudo|doas)\\s+']),
    'forced-history-rewrite': Object.freeze([
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*push\\s(?:[^\\n;&|]*\\s)?(?:(?:--force(?:-with-lease|-if-includes)?(?:=\\S+)?|-[A-Za-z]*f[A-Za-z]*)(?:\\s|$)|\\+\\S)',
    ]),
    'unsafe-remote-execution': Object.freeze([
      '(?:^|[\\s;&|(])(?:curl|wget)[^\\n|]*\\|\\s*(?:sudo\\s+)?(?:sh|bash|zsh|python3?|node|perl|ruby|php)(?:\\s|$)',
      '\\$\\(\\s*(?:curl|wget)\\s',
      '`\\s*(?:curl|wget)\\s',
    ]),
    'disk-destruction': Object.freeze([
      '(?:^|[\\s;&|(])dd\\s+if=',
      '(?:^|[\\s;&|(])dd\\s+[^\\n]*\\bof=/dev/',
      '(?:^|[\\s;&|(])mkfs(?:\\.[A-Za-z0-9_+-]+)?\\s',
      '(?:^|[\\s;&|(])wipefs\\s',
      '>\\s*/dev/(?:sd|nvme|disk|hd)',
    ]),
    'permission-destruction': Object.freeze([
      '(?:^|[\\s;&|(])ch(?:mod|own)\\s+(?:\\S+\\s+)*?(?:-[A-Za-z]*R[A-Za-z]*|--recursive)\\s+(?:\\S+\\s+)*?(?:/\\*?|~/?|\\$(?:HOME|PWD)/?|\\$\\{(?:HOME|PWD)\\}/?)(?:\\s|$)',
    ]),
    'system-stop': Object.freeze([
      '(?:^|[\\s;&|(])(?:shutdown|reboot|halt|poweroff)(?:\\s|$)',
      '(?:^|[\\s;&|(])init\\s+[06](?:\\s|$)',
    ]),
    'fork-bomb': Object.freeze([':\\(\\)\\s*\\{']),
  }),
  askPatternGroups: Object.freeze({
    'local-recursive-delete': Object.freeze([
      '(?:^|[\\s;&|(])rm\\s+(?:-{1,2}[A-Za-z][A-Za-z-]*\\s+)*(?:-[A-Za-z]*[rR][A-Za-z]*|--recursive)(?:\\s|$)',
    ]),
    'find-delete': Object.freeze(['(?:^|[\\s;&|(])find\\s[^\\n;&|]*\\s-(?:delete|exec(?:dir)?\\s+rm|fprint)']),
    'git-push': Object.freeze(['(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*push(?:\\s|$)']),
    'git-destructive': Object.freeze([
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*reset\\s+[^\\n;&|]*--hard(?:\\s|$)',
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*clean\\s+[^\\n;&|]*-[A-Za-z]*[fdx]',
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*checkout\\s+(?:--\\s+)?\\.(?:\\s|$)',
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*restore\\s+(?:[^\\n;&|]*\\s)?\\.(?:\\s|$)',
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*branch\\s+[^\\n;&|]*-D\\b',
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*stash\\s+(?:drop|clear)(?:\\s|$)',
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*(?:filter-branch|filter-repo)\\s',
      '(?:^|[\\s;&|(])git\\s+(?:(?:-[Cc]\\s+\\S+|--?[A-Za-z][\\w-]*(?:=\\S+)?)\\s+)*reflog\\s+(?:expire|delete)\\b',
    ]),
    'destructive-sql': Object.freeze([
      '(?:^|[\\s;&|(])(?:mysql|mariadb|mycli|psql|sqlite3|duckdb)\\s[\\s\\S]*\\b(?:drop\\s+(?:database|schema|table)|truncate\\s+(?:table\\s+)?\\w|delete\\s+from)\\b',
    ]),
    'permission-change': Object.freeze([
      '(?:^|[\\s;&|(])chmod\\s+[^\\n;&|]*\\b777\\b',
      '(?:^|[\\s;&|(])ch(?:mod|own)\\s+[^\\n;&|]*(?:-[A-Za-z]*R|--recursive)(?:\\s|$)',
    ]),
    'docker-cleanup': Object.freeze([
      '(?:^|[\\s;&|(])docker\\s+(?:compose\\s+)?down(?:\\s|$)',
      '(?:^|[\\s;&|(])docker\\s+(?:compose\\s+)?rm(?:\\s|$)',
      '(?:^|[\\s;&|(])docker\\s+(?:system|volume|image|container|network)\\s+(?:prune|rm)(?:\\s|$)',
    ]),
    'package-publish': Object.freeze([
      '(?:^|[\\s;&|(])npm\\s+publish(?:\\s|$)',
      '(?:^|[\\s;&|(])composer\\s+publish(?:\\s|$)',
    ]),
  }),
  denyPatterns: Object.freeze([]),
  askPatterns: Object.freeze([]),
});

/**
 * パターングループ設定を正規化します。
 *
 * @param {unknown} patternGroups パターングループ定義
 * @returns {Record<string, string[]>} 正規化済みグループ
 */
function normalizePatternGroups(patternGroups) {
  if (!patternGroups || typeof patternGroups !== 'object' || Array.isArray(patternGroups)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(patternGroups)
      .filter(([groupName, patterns]) => typeof groupName === 'string' && Array.isArray(patterns))
      .map(([groupName, patterns]) => [
        groupName.trim(),
        patterns
          .filter((value) => typeof value === 'string')
          .map((value) => value.trim())
          .filter(Boolean),
      ])
      .filter(([groupName, patterns]) => groupName && patterns.length > 0),
  );
}

/**
 * グループ化されたパターンを平坦化します。
 *
 * @param {Record<string, string[]>} patternGroups パターングループ
 * @returns {string[]} パターン一覧
 */
function flattenPatternGroups(patternGroups) {
  return Object.values(patternGroups).flat();
}

/**
 * パターングループをデフォルトへマージします。
 *
 * @param {Record<string, string[]>} defaults デフォルト定義
 * @param {Record<string, string[]>} overrides 上書き定義
 * @returns {Record<string, string[]>} マージ済みグループ
 */
function mergePatternGroups(defaults, overrides) {
  return {
    ...defaults,
    ...overrides,
  };
}

/**
 * 設定ファイルを読み込みます。
 *
 * @returns {{
 *   denyPatternGroups: Record<string, string[]>,
 *   askPatternGroups: Record<string, string[]>,
 *   denyPatterns: string[],
 *   askPatterns: string[]
 * }} 正規化済み設定
 */
function loadConfig() {
  const configUrl = new URL('./config.jsonc', import.meta.url);
  const defaultDenyPatternGroups = normalizePatternGroups(DEFAULT_CONFIG.denyPatternGroups);
  const defaultAskPatternGroups = normalizePatternGroups(DEFAULT_CONFIG.askPatternGroups);
  const defaultDenyPatterns = normalizeStringArray(DEFAULT_CONFIG.denyPatterns);
  const defaultAskPatterns = normalizeStringArray(DEFAULT_CONFIG.askPatterns);

  try {
    const parsed = JSON.parse(readFileSync(configUrl, 'utf8'));
    const denyPatternGroups = mergePatternGroups(
      defaultDenyPatternGroups,
      normalizePatternGroups(parsed.denyPatternGroups),
    );
    const askPatternGroups = mergePatternGroups(
      defaultAskPatternGroups,
      normalizePatternGroups(parsed.askPatternGroups),
    );
    const denyPatterns = [...defaultDenyPatterns, ...normalizeStringArray(parsed.denyPatterns)];
    const askPatterns = [...defaultAskPatterns, ...normalizeStringArray(parsed.askPatterns)];

    return {
      denyPatternGroups,
      askPatternGroups,
      denyPatterns: [...flattenPatternGroups(denyPatternGroups), ...denyPatterns.filter(Boolean)],
      askPatterns: [...flattenPatternGroups(askPatternGroups), ...askPatterns.filter(Boolean)],
    };
  } catch {
    return {
      denyPatternGroups: defaultDenyPatternGroups,
      askPatternGroups: defaultAskPatternGroups,
      denyPatterns: [...flattenPatternGroups(defaultDenyPatternGroups), ...defaultDenyPatterns],
      askPatterns: [...flattenPatternGroups(defaultAskPatternGroups), ...defaultAskPatterns],
    };
  }
}

/**
 * コマンドがパターンに一致するか確認します。
 *
 * @param {string} command 実行コマンド
 * @param {string[]} patterns 正規表現パターン一覧
 * @returns {string} 一致したパターン。なければ空文字
 */
function findMatchedPattern(command, patterns) {
  for (const pattern of patterns) {
    try {
      if (new RegExp(pattern, 'i').test(command)) {
        return pattern;
      }
    } catch {
      continue;
    }
  }

  return '';
}

await runTerminalCommandHook('dangerous-command-block', (command) => {
  const config = loadConfig();
  const deniedBy = findMatchedPattern(command, config.denyPatterns);

  if (deniedBy) {
    return { decision: 'deny', reason: `Blocked dangerous command pattern: ${deniedBy}` };
  }

  const askedBy = findMatchedPattern(command, config.askPatterns);

  return askedBy ? { decision: 'ask', reason: `Confirmation required for command pattern: ${askedBy}` } : undefined;
});
