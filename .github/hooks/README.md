hooks運用ガイド
=========================

概要
-------------------------

このディレクトリでは、GitHub Copilotのフック設定を管理します。  
1つのフックは、`.github/hooks/<name>.json`(イベント定義)と`.github/hooks/<name>/`(判定ロジックと設定)の組で構成します。  
Copilotは`.github/hooks/`配下の`*.json`を自動で読み込むため、登録作業は不要です。

判定ロジックを`.github/hooks/`の外に置くフックもあります。  
その場合、`*.json`の`command`がスキルなどに同梱したスクリプトを指し、  
`.github/hooks/`配下に同名のディレクトリはありません。

フック定義は、Copilot形式の`version: 1`とcamelCaseのイベント名で書きます。

設定は`config.jsonc`で上書きでき、省略時は各フックの内蔵既定値で動作します。  
他プロジェクトへ流用するときは、`config.sample.jsonc`を雛形にします。

設定ファイルの拡張子
-------------------------

`config.jsonc`と`config.sample.jsonc`は、拡張子を`.jsonc`にします。

VS Codeは`.github/hooks/`の配下を再帰的に探索し、`*.json`をフック定義として読みます。  
設定ファイルを`config.json`にすると、フック定義ではないため`Invalid hook configuration`が記録されます。  
拡張子を`.jsonc`にすると探索対象から外れるため、この記録は出ません。  
フック定義そのもの(`.github/hooks/<name>.json`)は`.json`のままにします。

中身は純粋なJSONとして書きます。  
拡張子は`.jsonc`ですがコメントには対応せず、読み込みは`JSON.parse`で行うためです。  
コメントを書くと設定の読み込みに失敗します。

入出力の形式
-------------------------

camelCaseのイベント名で定義すると、入力のキーもcamelCaseで届きます。  
フックが動かなくなったときは、実行環境とイベント別の入力を確認してください。

### 入力の形式

`preToolUse`は、ツール呼び出しを`toolCalls`配列または単一ツール用のフィールドで届けます。

- `preToolUse`: `toolCalls[{id, name, args}]`、`toolName`、`toolArgs`、`cwd`
- `postToolUse`: `toolName`、`toolArgs`、`toolCallId`、`toolResult`
- `sessionStart`: `sessionId`、`timestamp`、`cwd`、`source`

`name`と`toolName`はランタイム名です。

| 操作           | ツール名    | 入力                            |
| -------------- | ----------- | ------------------------------- |
| ターミナル実行 | `bash`      | `args.command`                  |
| ファイルの作成 | `create`    | `args.path`、`args.file_text`   |
| ファイルの編集 | `edit`      | `args.path`、`args.old_str`など |
| ファイルの参照 | `view`      | `args.path`                     |
| URLの取得      | `web_fetch` | `args.url`                      |

`lib/hook-io.mjs`の`getToolCalls`は、配列形式と単一ツール形式を処理します。

### 出力の形式

`sessionStart`の追加コンテキストは、トップレベルの`additionalContext`で返します。  
`hookSpecificOutput`の入れ子で返した出力は、`events.jsonl`の`hook.end`に残りません。  
トップレベルで返した出力は`output`に残るため、後から挙動を確認できます。

`preToolUse`の判定は、トップレベルの`permissionDecision`で返します。  
新しいイベントを扱うときは、公式のイベント別出力仕様を確認します。

### イベント名の記法と、定義を足した後の確かめ方

PascalCaseのイベント名も、互換用の別名として受理されます。  
ただし、入力のキーがsnake_caseに変わり、ツール名も`Bash`や`Edit`などのClaude互換名で届きます。  
入力の形をそろえるため、イベント名はcamelCaseで統一します。

同じイベントを両方の記法で定義しないでください。  
1回の呼び出しで2回実行されます。

`toolNames`は、実際に届くツール名に合わせます。  
ターミナルは`bash`、ファイルの作成は`create`、編集は`edit`で届きます。  
表にないツール名で発火しない場合は、公式のツール名の一覧と各フックの`toolNames`を突き合わせます。  
一覧は、[GitHub Copilot hooks reference](https://docs.github.com/ja/copilot/reference/hooks-reference)にあります。

ターミナル系の判定は、`lib/hook-io.mjs`の`isTerminalTool`が行います。  
`bash`と`powershell`のほか、Claude互換名と旧Localハーネスの名前も受け付けます。

定義を足した後は、許可・確認・拒否の出力、追加コンテキスト、エラー時の挙動を代表ケースで確認します。  
イベント別の入力のキーも確かめてください。

### 確認要求は承認ポリシーの影響を受ける

`ask`は`permission.requested`として承認要求を出します。  
確認ダイアログが表示されるかは、ホストの承認ポリシーがその要求を自動承認するかで決まります。  
`deny`は承認ポリシーに関係なく止まります。

そのため、確認要求の動作は承認ポリシーをそろえたうえで確かめます。  
切り分けは、セッションの`events.jsonl`で行います。  
`permission.requested`の`kind: hook`と、対応する`permission.completed`の`decisionSource`を突き合わせます。

共通モジュールとテスト
-------------------------

各フックは、共通処理を`.github/hooks/lib/`から読み込みます。  
他プロジェクトへ流用するときは、`lib/`も一緒にコピーしてください。

- `lib/hook-io.mjs`: 標準入力の読み取り、判定結果の出力、失敗時に判定せず通常の承認フローへ委ねる処理
- `lib/edited-files.mjs`: 編集ツールの名前の一覧と、ツール入力からの書き込み先のパスの取り出し
- `lib/config.mjs`: `config.jsonc`の文字列配列の正規化(前後の空白と、文字列以外の値を除去)
- `lib/command-parser.mjs`: クォートを考慮したコマンドの解析。`&&`、`||`、`;`、`|`でセグメントに分割し、危険な記法を含む場合は解析失敗にします
- `lib/script-command.mjs`: スクリプト実行コマンドの解析。スクリプトのパスを取り出し、後処理が`tail`、`head`、`grep`、`wc`、`jq`のいずれか1つへのパイプに限られることを確認します
- `lib/url-pattern.mjs`: URLのパターンの解釈と一致判定。ホストのサブドメインの`*`と、パスの`*`を扱います

`lib/hook-io.mjs`は旧形式やClaude互換形式のペイロードも受け取るため、一部の旧キーも処理します。  
この入力互換性は、フック設定でLocal形式を使う理由にはなりません。

承認系フックの判定は、`tests/hooks.test.mjs`で回帰テストします。  
フックを実プロセスとして起動して判定を検証するため、内部実装を変更しても同じテストを使えます。

```bash
node --test .github/hooks/tests/hooks.test.mjs
```

判定を変更したときは、対応するテストケースも追加してください。  
`tests/hooks.test.mjs`は、一時フォルダーに雛形の設定と仮のスクリプトを置いて動かすため、どのプロジェクトでも実行できます。  
自分のプロジェクトの`config.jsonc`を確かめるテストは、別のファイル(`tests/project.test.mjs`など)に分けます。

共有の考え方
-------------------------

共有するかどうかは、便利さではなく、安全性や運用ルールに関わるかで判断します。

### 承認・安全系のフック

誤操作防止や安全な実行許可に直結するため、次のフックを共有します。

- 危険なコマンドのブロック
- スキルに同梱された補助スクリプトの安全な実行許可
- `bin`や`scripts`などの信頼済みディレクトリに限定した実行許可
- 許可済みCLIコマンドの自動承認
- 許可済みURLの取得の自動承認
- AIへの指示やフックなど、保護パスへの書き込みの確認

### セッション開始時に情報を渡すフック

プロセス索引のように、AIに必ず参照させたい情報を渡すフックも共有します。  
渡すファイルは、`config.jsonc`でプロジェクトごとに定めます。

### ツール依存の大きいフック

整形や自動修正で使うツールは、環境ごとに異なります。  
そのためフック本体だけを共有し、実行するコマンドは`config.jsonc`でプロジェクトごとに定めます。  
他プロジェクトへ流用するときは、汎用コマンドを記した`config.sample.jsonc`を雛形にします。

### 共有しないフック

重いテストの実行や、個人の好みが強く出る通知・補助処理は、共有の必須セットには含めません。  
必要に応じて各自がローカル設定として作成します。

フックを追加するときの確認
--------------------------

共有フックとして追加する前に、次の点を確認してください。

- 特定のツールや環境に依存しすぎていないか
- 他メンバーの作業を妨げないか
- 失敗時に安全側へ倒れるか
- 実行コストが重すぎないか

補足
-------------------------

フックは増やしすぎると挙動が分かりづらくなります。

そのため、このディレクトリでは共有すべき最小限を維持し、  
便利系の自動化は必要に応じて各自で拡張する運用を基本とします。

参考リンク
-------------------------

- [GitHub Copilotのフック](https://docs.github.com/ja/copilot/concepts/customizations/hooks): フックでできることと、利用できる場所を説明した公式ドキュメントです
- [VS Codeのエージェントフック](https://code.visualstudio.com/docs/agent-customization/hooks): VS Codeでの作成・移行・切り分けの手順を説明した公式ドキュメントです
- [GitHub Copilot hooks reference](https://docs.github.com/ja/copilot/reference/hooks-reference): イベントの入力・出力とコマンド設定の仕様です

実測記録
-------------------------

フックの挙動は実行環境によって変わるため、観測した結果を日付ごとにまとめます。  
環境は、macOSのVS Codeで動くGitHub Copilotのエージェント(`copilotVersion`は`1.0.114-unstable`)です。  
ほかの版では、結果が異なることもあります。  
本文に挙動を書く場合は、根拠をこの節に置きます。

### 2026-12-01

- `sessionStart`の追加コンテキストを`hookSpecificOutput`の入れ子で返すと、`events.jsonl`の`hook.end`に出力が残りませんでした
- 同じ記録で、トップレベルで返した出力は`output`に残っていました
- 旧形式の入れ子`hookSpecificOutput.permissionDecision`でも、確認が出ました
- `PreToolUse`と`preToolUse`を同時に定義すると、1回の呼び出しで2回実行されました
- `preToolUse`は`toolCalls`の配列で、`postToolUse`は`toolName`と`toolArgs`で届きました
- 届くツール名は、ターミナルが`bash`、ファイルの作成が`create`、編集が`edit`でした

### 2026-12-02

- `.github/hooks/`配下の設定ファイルの拡張子を`.jsonc`にすると、探索対象から外れ、`Invalid hook configuration`の記録が出なくなりました
- 承認モードが`manual`の同じ設定でも、`ask`の結果が分かれました
    - `bash`の`ask`要求は`host_policy`で自動承認され、ダイアログは表示されませんでした
    - `edit`の`ask`要求は利用者へ回り、ダイアログが表示されました
