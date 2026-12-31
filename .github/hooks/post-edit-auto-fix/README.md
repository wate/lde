post-edit-auto-fix設定ガイド
============================

概要
-------------------------

`post-edit-auto-fix`は、Copilotの`postToolUse`フックで、編集されたファイルに対してLintの自動修正コマンドを実行するための設定です。

ファイル編集の直後に整形を走らせ、レビュー前に表記ゆれや体裁の崩れを減らすことを目的としています。

構成
-------------------------

- `../post-edit-auto-fix.json`: フック定義ファイル
- `index.mjs`: 対象ファイル抽出とルール実行ロジック
- `config.sample.jsonc`: 実行ルールの雛形
    - 拡張子が`.jsonc`なのは、Copilotが`.github/hooks/`配下の`*.json`をフック定義として読むためです。
- `README.md`: この設定ガイド

ほかのプロジェクトで使う場合は、このディレクトリのほかに次の2つもコピーします。

- `../post-edit-auto-fix.json`: フック定義
- `../lib/`: フックの共通処理。ないとフックが起動しません

自動整形を有効にするには、`config.sample.jsonc`を同じディレクトリへ`config.jsonc`としてコピーし、  
導入先のツールに合わせて書き換えてください。

`config.jsonc`が無い場合も、フックは起動します。  
ただし適用するルールが0件のため、ファイルを書き換えず、警告も表示しません。

設定項目
-------------------------

### toolNames

フックを起動する対象ツール名です。  
既定値は次のとおりです。

- `apply_patch`
- `create`(Copilotハーネス: ファイル新規作成)
- `create_file`
- `edit`(Copilotハーネス: ファイル編集)
- `replace_string_in_file`
- `multi_replace_string_in_file`
- `insert_edit_into_file`
- `str_replace_editor`
- `write`
- `Edit`(Claude互換名)
- `Write`(Claude互換名)

ハーネスによってツール名が異なります。  
2026-12-01のCopilotハーネスでは、ファイルの作成が`create`、編集が`edit`で届きます。  
`config.jsonc`で`toolNames`を指定する場合も、受け取りうる名前をすべて列挙してください。

### autoApply

ルールを自動適用するかどうかの真偽値です。  
`false`の場合はどのルールも実行しません。

### rules

実行するコマンドをルール単位で定義します。  
各ルールは次の項目を持ちます。

- `glob`: 対象ファイルのglobパターンです(`**/*.md`など)
- `excludeGlobs`: 対象から除外するglobパターンの配列です
- `command`: 実行するコマンドです(プレースホルダーを展開します)
- `timeoutMs`: コマンドのタイムアウト時間です(ミリ秒)
- `cwd`: コマンドを実行するディレクトリです(既定はプロジェクトルート)
- `autoApply`: ルール単位で自動適用を上書きします(省略可)

`command`では`{files}`を一致したファイル一覧へ、`{firstFile}`を先頭のファイルへ置換します。  
ファイルパスはシェル向けにエスケープされます。

判定ルール
-------------------------

1. 対象ツールが`toolNames`に含まれること
2. 編集ファイルが`glob`に一致し、`excludeGlobs`に一致しないこと
3. `autoApply`が`true`であること

一致したルールのコマンドを順に実行します。  
削除したファイルと、移動元のファイルは対象から除きます。  
失敗した場合は標準エラーへ警告を書き出し、`additionalContext`でエージェントに通知します。  
フックは処理を継続します。
