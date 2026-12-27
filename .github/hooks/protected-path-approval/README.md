protected-path-approval設定ガイド
=================================

概要
-------------------------

`protected-path-approval`は、Copilotの`preToolUse`フックで、保護パスへの書き込みに確認を出す設定です。

対象は、プロセス定義(`.github/processes/`)、指示(`.github/instructions/`)、フック(`.github/hooks/`)の配下です。
どれもAIの振る舞いや承認の範囲を規定するため、意図しない書き換えの影響が広いです。
人は変更内容を確かめる価値があります。

構成
-------------------------

- `../protected-path-approval.json`: フック定義ファイル
- `index.mjs`: 判定ロジック
- `config.jsonc`: 任意の設定ファイル(置かない場合は内蔵の既定値で動く)
    - 拡張子が`.jsonc`なのは、Copilotが`.github/hooks/`配下の`*.json`をフック定義として読むためです。

設定項目
-------------------------

### protectedPaths

書き込みに確認を出すパスを、ワークスペース相対の接頭辞で指定します。

既定値は次の3つです。

- `.github/processes/`
- `.github/instructions/`
- `.github/hooks/`

スキル(`.github/skills/`)は日常的に編集するため、既定値に含めていません。
含めると確認が常態化し、フック自体が外されるためです。

例です。

```json
{
    "protectedPaths": [".github/processes/", ".github/instructions/", ".github/hooks/", ".github/prompts/"]
}
```

### toolNames

書き込みとして判定するツール名を指定します。

既定値は次の11個で、`post-edit-auto-fix`と共通です(`../lib/edited-files.mjs`)。
ツール名は実行環境により小文字(`edit`、`create`など)またはClaude互換名(`Edit`、`Write`)で届くため、両方を受け付けます。
旧Localハーネスの名前も含めています。

- `edit`
- `create`
- `apply_patch`
- `str_replace_editor`
- `create_file`
- `replace_string_in_file`
- `multi_replace_string_in_file`
- `insert_edit_into_file`
- `write`
- `Edit`
- `Write`

判定ルール
-------------------------

次の条件をすべて満たす場合に確認要求(`ask`)を返します。

1. 対象ツールが`toolNames`に含まれること
2. ツール入力から取り出したパスが、ワークスペース内の相対パスに正規化できること
3. 相対パスが`protectedPaths`のいずれかで始まること

条件を満たさない場合は判定を返さず、通常の承認フローへ委ねます。
パスは、`path`・`filePath`・`file_path`の順に探し、`apply_patch`はパッチ本文から、移動先も含めて対象を拾います。

### イベント名と判定の返し方

設定ではcamelCaseの`preToolUse`を使います。
ペイロードは、camelCase(`toolName`と`toolArgs`)の形でも同じ判定になるよう受け付けています。

判定は、Copilotフック仕様に合わせてトップレベルの`permissionDecision`と`permissionDecisionReason`で返します。

設定例
-------------------------

### 既定値のまま使う場合

`config.jsonc`を置かずに、`index.mjs`だけで動きます。

### 対象を指示だけに絞る場合

```json
{
    "protectedPaths": [".github/instructions/"]
}
```

### 追加のツール名を対象にする場合

```json
{
    "toolNames": ["edit", "create", "apply_patch", "NotebookEdit"]
}
```

運用メモ
-------------------------

- 確認を経た書き込みは、そのまま実行されます。フックは変更内容の良し悪しを判定しません
- 判定するのは編集ツールでの書き込みだけです。ターミナルのリダイレクト(`>>`など)での書き込みは対象外で、ターミナル実行の通常の承認に委ねます
- スキルの編集を対象に加えると、確認が常態化します。対象を広げる場合は、確認の頻度と引き換えに判断してください
- フックの動作確認は、VS CodeのOutputパネルで`GitHub Copilot Chat Hooks`を選ぶと確認できます
- Claude Codeでは動きません。`.github/hooks/`はCopilotのフックのためです
- 回帰テストは`../tests/hooks.test.mjs`にあります
