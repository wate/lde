#!/usr/bin/env node

/**
 * @fileoverview URL取得(web_fetch)を自動承認するPreToolUseフック
 *
 * web_fetchは外部の内容を読むツールで、通常はホストごとに確認を求められる。
 * 調べる目的の取得で毎回確認が出ると作業の妨げになるため、
 * 設定したURLのパターンに一致するHTTPSの取得だけを自動承認する。
 *
 * - 呼び出しがすべてweb_fetchで、URLが`allowedUrls`のパターンに一致する: `allow`を返す
 * - それ以外(許可外のURL、https以外、URLが読めない、ほかのツールが混在する): 判定を返さない
 * - 設定の誤り(JSONの構文エラー、対応していないパターン): 標準エラーへ警告を出し、その設定を使わない
 *
 * パターンは`https://docs.github.com/*`のようにホストとパスを書きます。
 * ホストは先頭の`*.`で任意のサブドメインを表し、それ以外の`*`は`.`をまたがずに一致します。
 * パスの`*`は任意の文字列に一致します。
 * 許可するURLとツール名は`config.jsonc`で上書きでき、省略時は内蔵の既定値で動きます。
 * 判定は既定値と設定ファイルだけで決まるため、取得したページの文に影響されません。
 * 判定はCopilotフック仕様に合わせてトップレベルへ出力します。
 */

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { compileUrlPattern } from '../lib/url-pattern.mjs';
import { decide, getToolCalls, neutral, runHook } from '../lib/hook-io.mjs';
import { normalizeStringArray } from '../lib/config.mjs';

const DEFAULT_CONFIG = Object.freeze({
  toolNames: ['web_fetch', 'WebFetch'],
  allowedUrls: ['https://docs.github.com/*', 'https://code.visualstudio.com/*'],
});

/**
 * ツール名と許可するURLのパターンの設定を読み込みます。
 *
 * 設定ファイルがない場合は、内蔵の既定値を使います。
 * 設定ファイルが読めない場合は、既定値へ戻さず、どのURLも許可しません。
 * 許可を狭めた設定が壊れたときに、既定値の範囲まで広がるのを防ぐためです。
 *
 * @returns {{ toolNames: Set<string>, allowedUrls: { pattern: string, test: (url: URL) => boolean }[], warnings: string[] }} 正規化済み設定と、設定の誤りの警告
 */
function loadConfig() {
  const configUrl = new URL('./config.jsonc', import.meta.url);
  const allowedUrls = [];
  const warnings = [];
  let parsed = {};

  try {
    parsed = JSON.parse(readFileSync(configUrl, 'utf8')) ?? {};
  } catch (error) {
    if (error?.code !== 'ENOENT') {
      warnings.push(`failed to load config.jsonc: ${error.message}`);
      parsed = { allowedUrls: [] };
    }
  }

  for (const pattern of normalizeStringArray(parsed.allowedUrls, DEFAULT_CONFIG.allowedUrls)) {
    const compiled = compileUrlPattern(pattern);

    if (compiled) {
      allowedUrls.push(compiled);
    } else {
      warnings.push(`unsupported URL pattern ignored: ${pattern}`);
    }
  }

  return {
    toolNames: new Set(normalizeStringArray(parsed.toolNames, DEFAULT_CONFIG.toolNames)),
    allowedUrls,
    warnings,
  };
}

/**
 * 取得先のURLが自動承認の条件を満たすか判定します。
 *
 * ポートや資格情報を含むURLは、パターンに一致しても判定しません。
 * パスに符号化した区切り文字(`%2f`・`%5c`)を含むURLも判定しません。
 * `..%2f`は`new URL()`で正規化されず、復号するサーバーでは許可したパスの外を指すためです。
 *
 * @param {object|string|undefined} args ツール引数
 * @param {{ toolNames: Set<string>, allowedUrls: { pattern: string, test: (url: URL) => boolean }[] }} config 設定
 * @returns {string|undefined} 一致したパターン。条件を満たさなければundefined
 */
function findAllowedUrl(args, config) {
  if (!args || typeof args !== 'object' || typeof args.url !== 'string') {
    return undefined;
  }

  let parsed;

  try {
    parsed = new URL(args.url);
  } catch {
    return undefined;
  }

  if (parsed.protocol !== 'https:' || parsed.port || parsed.username || parsed.password) {
    return undefined;
  }

  if (/%2f|%5c/i.test(parsed.pathname)) {
    return undefined;
  }

  return config.allowedUrls.find((allowedUrl) => allowedUrl.test(parsed))?.pattern;
}

await runHook('web-fetch-approval', (payload) => {
  const config = loadConfig();
  const calls = getToolCalls(payload);

  if (calls.length === 0 || !calls.every((call) => config.toolNames.has(call.name))) {
    neutral();
    return;
  }

  for (const warning of config.warnings) {
    process.stderr.write(`web-fetch-approval hook warning: ${warning}\n`);
  }

  const patterns = calls.map((call) => findAllowedUrl(call.args, config));

  if (patterns.some((pattern) => !pattern)) {
    neutral();
    return;
  }

  decide('allow', `Trusted web fetch URL: ${[...new Set(patterns)].join(', ')}`);
});
