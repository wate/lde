skill-script-approval設定ガイド
===============================

概要
-------------------------

`skill-script-approval`は、Copilotの`preToolUse`フックで補助スクリプトの自動承認可否を判定する設定です。

対象は、`.github/skills/<skill-name>/scripts/`または`.github/skills/<skill-name>/assets/`配下にある実行ファイルです。  
対象のディレクトリは設定で変えられます。

構成
-------------------------

- `../skill-script-approval.json`: フック定義ファイル
- `index.mjs`: 承認判定ロジック
- `config.jsonc`: 任意の設定ファイル(置かない場合は内蔵の既定値で動く)
- `config.sample.jsonc`: 許可する範囲を絞った設定の雛形。内容は`index.mjs`の内蔵既定値と同じです
    - 拡張子が`.jsonc`なのは、Copilotが`.github/hooks/`配下の`*.json`をフック定義として読むためです。

`config.jsonc`がなければ、`index.mjs`の内蔵既定値で動作します。  
許可する範囲を広げる場合は、`config.sample.jsonc`を`config.jsonc`へコピーして編集します。  
書かなかった項目には、内蔵既定値を使います。

設定項目
-------------------------

### trustedSkills

自動承認するスキルを、スキルの置き場所ごとに指定します。  
置き場所はプロジェクトルートからの相対パスで書き、許可するスキル名を配列で並べます。

```json
{
    "trustedSkills": {
        ".github/skills": ["*"],
        ".agents/skills": ["feedback", "duckdb", "e-*"]
    }
}
```

この例では、`.github/skills`のすべてのスキルと、`.agents/skills`の`feedback`、`duckdb`、`e-`で始まるスキルを許可します。

既定値では、`.github/skills`をすべて許可し、`.agents/skills`は`feedback`だけを許可します。  
`feedback`は、このフックの作者が[agent-skills](https://github.com/wate/agent-skills)で公開しているスキルです。  
使わない場合は、`trustedSkills`から外せます。

`.agents/skills`は外部のスキルをインストールする場所のため、ほかのスキルは中身を確かめたスキルだけを書き足します。  
このフックが許可しないスクリプトの実行は、ほかのフックが許可しない限り、通常どおり確認が出ます。

スキル名には、次の書き方を使えます。

- `"*"`: すべてのスキルを対象にします
- `"e-*"`: `e-`で始まるスキルを対象にします
- `"z?"`: `z`+1文字のスキルを対象にします
- `"zx"`: 特定のスキルだけを対象にします

`trustedSkills`を書くと、既定値は置き換わります。  
書かなかった置き場所のスキルは許可されません。

以前の`trustedSkillNames`は使えません。  
残っている場合は警告を出し、`trustedSkills`を書くまで何も許可しません。

### excludedSkillNames

自動承認から外すスキル名を指定します。  
`trustedSkills`より優先し、すべての置き場所に共通で効きます。  
同じワイルドカードを使えます。

既定値は次の2つです。  
このフックの作者が使っているスキルで、同じ名前のスキルがなければ影響しません。  
どちらも引数で渡したものを実行するため、許可すると、ほかのフックの判定を迂回して任意のコマンドを動かせます。

- `devcontainer`: `exec`に渡したコマンドをコンテナの中で実行します
- `svg-js`: `--browser`に渡した実行ファイルを起動します

同じように任意のコマンドを実行できるスキルを足したときは、ここにも書き足します。  
既定値は置き換わるため、上の2つも残してください。

### trustedLocations

自動承認の対象にするディレクトリ名を指定します。

既定値は`scripts`だけです。  
`assets/`に実行ファイルを置くスキルも対象にする場合は、`assets`を書き足します。

### trustedExtensions

自動承認するファイル拡張子を指定します。

既定値は`.mjs`だけです。  
ほかの言語のスクリプトを使う場合は、`.js`、`.sh`、`.py`、`.php`、`.rb`などを書き足します。

判定ルール
-------------------------

次の条件をすべて満たす場合に自動承認します。

1. 対象ツールが`run_in_terminal`または`send_to_terminal`であること
2. 実行対象が、`trustedSkills`に書いた置き場所の`<skill-name>/<location>/`配下であること
3. 設定の`trustedSkills`、`trustedLocations`、`trustedExtensions`に一致すること
4. スキル名が`excludedSkillNames`に一致しないこと
5. ファイル名が`test`または`test-`で始まる、あるいは`_test`で終わるテスト用ファイルでないこと
6. コマンド文字列に`;`、`||`、`` ` ``、`$()`、単独の`&`などの危険な記法を含まないこと
7. 後処理を使う場合は、以下のみが許可されます:
    - FDリダイレクト (`2>&1` など)
    - `tail`、`head`、`grep`、`wc`、`jq`のいずれか1つへのパイプ(`| jq`, `| grep` など)

設定例
-------------------------

### すべての同梱スクリプトを許可する場合

```json
{
    "trustedSkills": { ".github/skills": ["*"] },
    "trustedLocations": ["scripts", "assets"],
    "trustedExtensions": [".mjs", ".js", ".sh", ".py", ".php", ".rb"]
}
```

### 一部のスキルだけを許可する場合

```json
{
    "trustedSkills": { ".github/skills": ["e-*", "zx", "redmine"] },
    "trustedLocations": ["scripts", "assets"],
    "trustedExtensions": [".mjs", ".js", ".sh"]
}
```

運用メモ
-------------------------

- `.github/skills/`への書き込みは`protected-path-approval`が確認を出すため、置かれたスキルは人間が確認している前提で許可します
- 許可するスキルを絞りたい場合は、`trustedSkills`に個別名または接頭辞パターンを書いてください
- `config.jsonc`がない場合は既定値で動き、JSONとして読めない場合は警告を出して何も許可しません
- フックの動作確認は、VS CodeのOutputパネルで`GitHub Copilot Chat Hooks`を選ぶと確認できます
- パイプ(`|`)は、後続が`tail`、`head`、`grep`、`wc`、`jq`のいずれか1つの場合だけ許可されます。`&&`や単独の`&`で後続にコマンドを付けると、信頼済みスクリプトを先頭に置いて任意のコマンドを通せてしまうためです
- 入力/出力リダイレクト(`<`, `>`)はセキュリティ上ブロックされます。FDリダイレクト(`2>&1`)は許可されています
