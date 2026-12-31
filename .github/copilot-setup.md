GitHub Copilot設定ガイド
=========================

このディレクトリは、GitHub Copilotと協働するための設定一式です。  
別プロジェクトへこの仕組みを組み込む手順を、このファイルで説明します。

導入先では、このディレクトリから必要なファイルをコピーして使います。

組み込み方法
-------------------------

組み込みに必要な最小構成は、次の2つだけです。

- `hooks/`: 承認制御、コンテキスト注入、編集後の自動整形のためのフックです。
- `processes/`: 注入する索引と、作業手順書の本体です。

すでに別プロジェクトで`copilot-instructions.md`を運用していても、  
この2つを`.github/`へ置けば組み込めます。

### コピーの注意

- `hooks/`は`lib/`から読み込むため、ディレクトリごとコピーします。
- `hooks/`は`processes/index.md`の実在を前提とします。
- `processes/index.md`が無い場合、フックは警告を返して何も注入しません。
- `processes/`は単体では自動で読まれません。`hooks/`かAGENTS.mdの導線が必要です。
- `processes/`は、要件定義やセキュリティポリシーなど、導入先の`docs/`に置く文書を参照します。  
  導入先にない文書は、用意するかリンクを書き換えてください。
- `hooks/`をコピーすると、承認を扱うフックも動き始めます。  
  不要なものは、[収録しているフック](#収録しているフック)を見て外してください。

### 任意で追加できるもの

次のものは任意です。  
既存の運用があるプロジェクトでは、そのまま流用できます。

- `copilot-instructions.md`: 全作業に常時適用される協働方針です。
- `instructions/`: ファイル種別に応じて自動適用される規約です。
- スキル: `feedback`などのスキルを[agent-skills](https://github.com/wate/agent-skills)で公開しています。  
  フックはスキルがなくても動きます。  
  `.agents/skills/`に`feedback`を入れると、同梱のスクリプトを`skill-script-approval`が既定で自動承認します。
- チケット管理: `processes/`の手順は、作業をチケットで管理する前提です。  
  使っている課題管理ツールがなければ、Markdownでチケットを管理する[MD-Ticket](https://github.com/wate/MD-Ticket)を使えます。  
  AIエージェントがチケットを直接読み書きできます。

各部品の書式や探索ルールはVS Codeが定めています。  
参照先のURLは、末尾の「公式ドキュメント」にまとめています。

収録しているフック
-------------------------

`hooks/`には、次のフックがあります。  
設定ファイルを置かない場合は、それぞれの既定値で動きます。

セッションの開始時と編集後に動くフックです。

- [session-context-inject](hooks/session-context-inject/README.md): プロセスの索引を会話へ注入します。
- [post-edit-auto-fix](hooks/post-edit-auto-fix/README.md): 編集したファイルを整形します。設定するまでは何もしません。

操作を止めるか、確認を出すフックです。

- [dangerous-command-block](hooks/dangerous-command-block/README.md): 危険なコマンドを拒否するか、確認を出します。
- [protected-path-approval](hooks/protected-path-approval/README.md): 指示、フック、スキルなど、AIの振る舞いを決めるファイルへの書き込みに確認を出します。

確認を省くフックです。

- [command-approval](hooks/command-approval/README.md): 許可したコマンドを自動承認します。設定するまでは何も承認しません。
- [skill-script-approval](hooks/skill-script-approval/README.md): スキルに同梱されたスクリプトを自動承認します。
- [trusted-directory-script-approval](hooks/trusted-directory-script-approval/README.md): `bin`と`scripts`にあるスクリプトを自動承認します。
- [web-fetch-approval](hooks/web-fetch-approval/README.md): 許可したURLの取得を自動承認します。

使わないフックは、`hooks/<フック名>.json`と`hooks/<フック名>/`を消すと外せます。  
設定の決まりなど、全体に共通する説明は[hooks運用ガイド](hooks/README.md)にあります。

仕組み
-------------------------

`processes/`はVS Codeの公式機能ではありません。  
本リポジトリが独自に用意した作業手順書の置き場です。

### 索引の注入

フックを使い、セッション開始時に索引をシステムプロンプト相当の文脈へ注入します。  
注入された索引を起点に、開発時に必要なドキュメントを読み込ませます。

```mermaid
flowchart LR
    A["セッション開始"] --> B["sessionStartフックが発火"]
    B --> C["processes/index.md を読み込む"]
    C --> D["additionalContext として返す"]
    D --> E["会話コンテキストへ注入"]
    E --> F["エージェントが索引を起点に該当プロセスを読み込む"]
```

処理の流れは次のとおりです。

1. Copilotがセッションを開始し、`hooks/session-context-inject.json`の`sessionStart`が発火します。
2. `hooks/session-context-inject/index.mjs`が実行され、設定に従ってファイルを読み込みます。
3. 読み込んだ本文を`additionalContext`として標準出力へ返します。
4. Copilotがその内容を会話コンテキストへ挿入します。
5. エージェントは索引を手がかりに、作業内容へ該当するプロセスを読み込みます。

注入の既定値は`processes/index.md`です。  
索引には振り分けの情報だけを置き、ドキュメント本体は必要になってから読ませます。

### 設定の変更

注入する対象は`hooks/session-context-inject/config.jsonc`で指定します。  
`config.jsonc`が無い場合は、内蔵の既定値で`processes/index.md`を注入します。  
設定項目の詳細は[設定ガイド](hooks/session-context-inject/README.md)を参照してください。

### 動作の前提

フックを動かすには、次の条件を満たす必要があります。

- VS Codeの`chat.useHooks`が有効であること(既定で有効)
- ワークスペースが信頼されていること
- Node.jsの実行環境があり、`node`コマンドが利用できること

編集後の自動整形
-------------------------

`hooks/post-edit-auto-fix.json`は、ファイル編集の直後に整形コマンドを実行するフックです。  
`postToolUse`で起動し、編集されたファイルのうち`glob`に一致するものへコマンドを適用します。

自動整形を有効にするには、`hooks/post-edit-auto-fix/config.sample.jsonc`を同じディレクトリへ`config.jsonc`としてコピーします。  
コピーした後、導入先のツールに合わせて書き換えてください。  
`config.jsonc`が無い場合は、ファイルを書き換えず、警告も表示しません。

このフックだけを使う場合は、次の3つをコピーします。

- `hooks/post-edit-auto-fix.json`: フック定義ファイルです。
- `hooks/post-edit-auto-fix/`: フックの本体と設定の雛形です。
- `hooks/lib/`: フックの共通処理です。ないとフックが起動しません。

設定項目と判定ルールは、[post-edit-auto-fix設定ガイド](hooks/post-edit-auto-fix/README.md)を参照してください。

### 実行条件

フックを動かすには、次の条件を満たす必要があります。

- `postToolUse`フックが有効であること
- `node`コマンドが利用できること

コマンドが失敗した場合は警告を返し、処理は継続します。

変更時の注意
-------------------------

**注意**: `processes/index.md`は毎セッション注入されます。  
内容を厚くすると、コンテキストを圧迫します。

- 索引には振り分けの情報だけを置き、詳細は各プロセスファイルへ書きます。
- 注入対象を増やす場合は`config.jsonc`で指定します。
- 索引が無いと条件付き参照が働かないため、索引から各プロセスへの導線を維持します。

**注意**: `post-edit-auto-fix`のルールは、編集直後にファイルを書き換えます。  
意図しない変更を避けるため、`excludeGlobs`で対象を絞ってください。

関連リンク
-------------------------

### 公式ドキュメント

- [エージェントカスタマイズの概要](https://code.visualstudio.com/docs/agent-customization/overview)
- [カスタムインストラクション](https://code.visualstudio.com/docs/agent-customization/custom-instructions)
- [プロンプトファイル](https://code.visualstudio.com/docs/agent-customization/prompt-files)
- [エージェントフック](https://code.visualstudio.com/docs/agent-customization/hooks)
- [GitHub Copilotのフックリファレンス](https://docs.github.com/ja/copilot/reference/hooks-reference)

### 本リポジトリ内

- [Copilot協働方針](copilot-instructions.md)
- [hooks運用ガイド](hooks/README.md)
- [session-context-inject設定ガイド](hooks/session-context-inject/README.md)
- [post-edit-auto-fix設定ガイド](hooks/post-edit-auto-fix/README.md)
- [プロセス索引](processes/index.md)
