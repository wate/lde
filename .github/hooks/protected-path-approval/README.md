protected-path-approval設定ガイド
=================================

概要
-------------------------

`protected-path-approval`は、Copilotの`preToolUse`フックで、保護パスへの書き込みに確認を出す設定です。

対象は、プロセス定義、指示、フック、スキル、エージェントと、`.github/copilot-instructions.md`です。  
どれもAIの振る舞いや承認の範囲を規定するため、意図しない書き換えの影響が広いです。

取得したWebページなどに書かれた指示に、AIが従ってしまう場合があります。  
そのときに指示ファイルを書き換えられると、次のセッション以降にも影響が残ります。  
書き込みの前に、人が変更内容を確かめます。

構成
-------------------------

- `../protected-path-approval.json`: フック定義ファイル
- `index.mjs`: 判定ロジック
- `config.jsonc`: 任意の設定ファイル(置かない場合は内蔵の既定値で動く)
    - 拡張子が`.jsonc`なのは、Copilotが`.github/hooks/`配下の`*.json`をフック定義として読むためです。

設定項目
-------------------------

### protectedPaths

書き込みに確認を出すディレクトリかファイルを、ワークスペース相対のパスで指定します。

- ディレクトリを指定すると、その配下のすべてに一致します
- ファイルを指定すると、そのファイルだけに一致します
- 大文字と小文字は区別しません

既定値は次の7つです。

- `.github/processes/`
- `.github/instructions/`
- `.github/hooks/`
- `.github/skills/`
- `.github/agents/`
- `.github/copilot-instructions.md`
- `.agents/skills/`

プロジェクトにない場所が含まれていても、影響はありません。

次のものは、既定値に含めていません。

- `AGENTS.md`: AIに更新を頼むたびに確認が出て、作業の妨げになるためです。  
  プロジェクトのルートにあって変更に気づきやすいため、意図しない書き換えはコミット前の差分で確かめます
- AIが自律的に記録する場所(`.github/feedback/`など): 記録のたびに確認が出るためです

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
3. 相対パスが`protectedPaths`のいずれかと同じか、その配下であること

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
- `cp`での書き込みは、`command-approval`の`config.sample.jsonc`で自動承認から外しています。  
  `protectedPaths`を変えるときは、そちらのパターンも合わせます
- スキルやエージェントをまとめて直す作業では、確認が続きます。  
  妨げになる場合は、`config.jsonc`の`protectedPaths`から外せます
- フックの動作確認は、VS CodeのOutputパネルで`GitHub Copilot Chat Hooks`を選ぶと確認できます
- Claude Codeでは動きません。`.github/hooks/`はCopilotのフックのためです
- 回帰テストは`../tests/hooks.test.mjs`にあります
