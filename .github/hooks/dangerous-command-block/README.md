dangerous-command-block設定ガイド
=================================

概要
-------------------------

`dangerous-command-block`は、Copilotの`preToolUse`フックで危険なターミナルコマンドを拒否または確認要求するための設定です。

想定用途は次の通りです。

- `rm -rf` などの破壊的な削除
- `sudo` を伴う特権実行
- `git push --force` のような履歴破壊操作
- `git reset --hard`、`DROP TABLE` のようなデータ破壊操作
- `curl ... | sh` のような危険なパイプ実行

構成
-------------------------

- `../dangerous-command-block.json`: フック定義ファイル
- `index.mjs`: 危険コマンド判定ロジック
- `config.sample.jsonc`: 拒否・確認対象パターンの設定サンプル
    - 拡張子が`.jsonc`なのは、Copilotが`.github/hooks/`配下の`*.json`をフック定義として読むためです。

設定は`config.jsonc`で上書きでき、省略時は`index.mjs`の内蔵既定値で動作します。  
リポジトリには雛形として`config.sample.jsonc`を同梱しています。

設定項目
-------------------------

### denyPatternGroups

一致したら自動的に拒否するパターンを、カテゴリーごとにまとめて定義します。  
内蔵の既定値は次のカテゴリーです。パターンの実体は`index.mjs`と`config.sample.jsonc`を参照してください。

- `broad-recursive-delete`: ルートやホームなどへの再帰削除(`rm -rf /`、`rm -fr ~`、`rm --recursive --force $HOME`など)
- `privilege-escalation`: `sudo`、`doas`
- `forced-history-rewrite`: `git push`の`--force`、`--force-with-lease`、`-f`、`+`付きのブランチ指定
- `unsafe-remote-execution`: ダウンロードした内容の直接実行(`curl ... | sh`、`sh -c "$(curl ...)"`など)
- `disk-destruction`: `dd`、`mkfs`、`wipefs`、ブロックデバイスへの書き込み
- `permission-destruction`: ルートやホームへの`chmod -R`、`chown -R`
- `system-stop`: `shutdown`、`reboot`、`halt`、`poweroff`
- `fork-bomb`: フォークボム

`git`のパターンは、`git -C <dir> push`のように、サブコマンドの前にオプションがあっても一致します。

設定例は次のとおりです。

```json
{
    "denyPatternGroups": {
        "privilege-escalation": [
            "(?:^|[\\s;&|(])sudo\\s+"
        ]
    }
}
```

### askPatternGroups

一致したらユーザー確認を要求するパターンを、カテゴリーごとにまとめて定義します。  
内蔵の既定値は次のカテゴリーです。

- `local-recursive-delete`: 再帰削除(`rm -r`、`rm -rf`、`rm -Rf`など、フラグの順序を問わない)
- `find-delete`: `find`の`-delete`、`-exec rm`
- `git-push`: `git push`
- `git-destructive`: 変更や履歴を失う操作
    - `git reset --hard`、`git clean -fd`、`git checkout .`
    - `git branch -D`、`git stash drop`など
- `destructive-sql`: SQLクライアント経由の`DROP`、`TRUNCATE`、`DELETE FROM`
    - 対象は`mysql`、`mycli`、`psql`、`sqlite3`、`duckdb`など
- `permission-change`: `chmod 777`、`chmod -R`、`chown -R`
- `docker-cleanup`: `docker down`、`docker rm`、`docker system prune`など
- `package-publish`: `npm publish`、`composer publish`

`config.jsonc`に同じカテゴリー名を書くと、そのカテゴリーの既定値を置き換えます。  
既定値に追加したい場合は、新しいカテゴリー名で定義するか、`askPatterns`を使ってください。

### denyPatterns / askPatterns

従来の平坦な配列形式も互換のため利用できます。

ただし、新規設定では`denyPatternGroups`と`askPatternGroups`を推奨します。

判定ルール
-------------------------

1. 対象ツールが`run_in_terminal`または`send_to_terminal`であること
2. `denyPatterns`に一致した場合は`deny`
3. `denyPatterns`に一致せず、`askPatterns`に一致した場合は`ask`
4. どちらにも一致しない場合は通常の承認フローへ委ねます

運用メモ
-------------------------

- まずは少数の明確に危険なコマンドだけ登録することを推奨します
- `rm -rf` は一律 `deny` にせず、ルートディレクトリやホームディレクトリなどの広域削除だけ `deny`、通常の作業ディレクトリ配下の削除は `ask` にすると運用バランスを取りやすくなります
- `denyPatterns`は慎重に運用し、誤検知が出る場合は`askPatterns`へ落としてください
- 本当に実行禁止にしたい操作だけを`deny`に寄せると、運用バランスを取りやすくなります

既知の限界
-------------------------

- コマンド文字列全体への正規表現によるマッチのため、引用符内でも、直前に空白があれば一致します
    - 例: `git commit -m "fix: rm -rf build"`は確認になります
- `git branch -d`(小文字)も、大文字小文字を区別しないため確認の対象です
- 難読化した書き方(変数展開や別スクリプト経由など)は防げません
