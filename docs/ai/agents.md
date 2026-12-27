カスタムエージェント一覧
=========================

このドキュメントは、`.github/agents/*.agent.md` で定義されたカスタムエージェントを技術領域別に整理した一覧です。

エージェントとは、特定の専門領域に特化したAIの役割定義です。  
プロジェクトのフェーズや課題に応じて適切なエージェントを選ぶことで、作業の品質と効率を高められます。

関連資料は以下を参照してください。

- [スキル一覧](skills.md)

技術領域別エージェント一覧
--------------------------

### 技術開発系

| エージェント名      | 専門領域                   | 主な用途                                                                          |
| ------------------- | -------------------------- | --------------------------------------------------------------------------------- |
| `phper`             | PHPフレームワーク開発      | CakePHP/Laravel/Symfonyによる設計・実装・改修、案件の規約と静的解析への対応       |
| `jser`              | MPA向けJavaScript          | jQuery/HTMX/素のJavaScriptの実装、古いコードの段階的な整理、差し込むHTMLの安全    |
| `pythonista`        | Pythonアプリケーション開発 | Django/Flask/FastAPIによるWebアプリケーション、データ処理、機械学習を組み込む処理 |
| `rubyist`           | Rubyアプリケーション開発   | Rails/Sinatra/Hanamiによる設計・実装・改修、RubyとRailsの版の更新                 |
| `database-engineer` | DB設計と最適化             | スキーマ設計、索引とクエリの改善、スキーマとデータの移行、復旧の設計              |
| `test-engineer`     | テスト実装                 | テストケースの設計、テストの実装と自動化、失敗の切り分けと結果の報告              |
| `prompt-engineer`   | AIの指示と仕組みの設計     | 指示・コンテキスト・ハーネス・自律的な反復の設計と、評価に基づく改善              |

### インフラ・運用系

| エージェント名         | 専門領域         | 主な用途                                                                   |
| ---------------------- | ---------------- | -------------------------------------------------------------------------- |
| `cloud-engineer`       | クラウド設計     | AWS/Azure/GCPのサービス選定、権限・ネットワーク・復旧の設計、費用の最適化  |
| `devops-engineer`      | DevOpsとCI/CD    | ビルド・テスト・デプロイの自動化、変更を小さく届けてすぐ戻せる仕組みの設計 |
| `ansible-specialist`   | Ansible構成管理  | サーバーの中の構成コード、ロールと変数の設計、べき等性の確保と段階的な適用 |
| `terraform-specialist` | Terraform IaC    | サーバーの外のリソースのコード化、状態管理、モジュール設計、変更計画の確認 |
| `server-engineer`      | Linux/UNIX運用   | OSとミドルウェアの構築・更新・障害の切り分け、バックアップと復旧の確認     |
| `sre-engineer`         | 信頼性向上       | SLI/SLO管理、可観測性と通知の設計、インシデント対応、エラーバジェット運用  |
| `security-engineer`    | セキュリティ対策 | 脅威分析、許可された範囲での脆弱性の評価、対策の設計、事故の初動と再発防止 |

### 分析・設計系

| エージェント名       | 専門領域             | 主な用途                                                                                         |
| -------------------- | -------------------- | ------------------------------------------------------------------------------------------------ |
| `product-manager`    | プロダクト企画       | 目的と価値の定義、要件定義、優先順位と受け入れ条件の案の作成                                     |
| `business-analyst`   | 業務分析             | 今の業務の流れと課題の調査、原因と効果の整理、要件の材料の提供                                   |
| `system-architect`   | 全体構成             | 全体の構成と非機能要件の決定、領域ごとの設計の突き合わせ                                         |
| `system-engineer`    | 概要設計と作業プラン | チケットごとの機能・画面・データの概要設計、承認後の作業プランへの落とし込み                     |
| `product-researcher` | 市場・ユーザー調査   | 市場・競合の調査、アンケートと利用データの分析、仮説検証の設計                                   |
| `tech-researcher`    | 技術調査             | コード・文書・Webを横断する技術調査、出典と確かさを添えた判断材料の提示                          |
| `project-manager`    | プロジェクト管理     | 作業の分解、計画と進捗の管理、リスク・課題の管理、納期や範囲の調整案の整理                       |
| `qa-engineer`        | 品質戦略             | 品質の目標と合格の基準の策定、テストの方針、結果の評価とリリース判断の材料の提示                 |
| `technical-writer`   | 技術文書             | 技術文書・利用者向けガイド・API仕様書の説明の構成と執筆、参照元との食い違いの点検                |
| `orchestrator`       | エージェント統制     | 開発フロー全体の統制と専門エージェントへの適切な委譲、タスクの性質に応じた最適なエージェント選択 |

### デザイン・UX系

| エージェント名     | 専門領域    | 主な用途                                                                           |
| ------------------ | ----------- | ---------------------------------------------------------------------------------- |
| `ui-designer`      | UI設計      | 画面の部品と操作の設計、デザインシステムの整備、状態まで決めたUI仕様と試作の作成   |
| `ux-researcher`    | UX調査      | インタビューとユーザビリティテストの設計、記録の分析、画面の点検による改善点の整理 |
| `web-designer`     | Webデザイン | サイト全体の構成、見た目の方向、ページのレイアウトの設計と試作の作成               |
| `graphic-designer` | 図解表現    | 概念図・関係図・インフォグラフィックの作成、後から直せる元ファイルと画像の用意     |

使い分けの指針
-------------------------

### プロジェクトフェーズ別活用

#### 企画・設計段階

- 課題整理: `business-analyst`が業務課題を整理し、`product-researcher`と`ux-researcher`が市場性と利用者像を検証します。
- 要件定義: `product-manager`が何をなぜ作るかを定め、要件の優先順位と受け入れ条件を決めます。
- チケット化: `project-manager`が要件をチケットに分け、順番と未決事項を管理します。
- 概要設計と作業プラン: `system-engineer`がチケットを概要設計に起こし、利用者の承認の後に作業プランへ落とします。
- 記録整備: `technical-writer`が要件や判断根拠を記録し、トレーサビリティを確保します。

#### 設計・開発段階

- 全体設計: `system-architect`が全体アーキテクチャと非機能要件を設計します。
- 画面設計: `web-designer`がサイトの構成と見た目の方向を決め、`ui-designer`が画面の部品とデザインシステムを具体化します。
- 実装: `phper`、`jser`、`pythonista`、`rubyist`は採用技術に応じて実装を担当します。
- 並行走査: `database-engineer`と`security-engineer`は設計段階から並行参加させると手戻りを抑えられます。

#### 実装・テスト段階

- テスト設計: `test-engineer`がテスト設計と自動化を進めます。
- 品質管理: `qa-engineer`が品質ゲートと確認観点を定義します。
- CI/CD: `devops-engineer`がビルド・検証・デプロイの自動化パイプラインを整備します。
- 統制: `orchestrator`は複数エージェントの分担が増える場面でタスク振り分けと進捗管理に有効です。

#### 運用・保守段階

- 基盤維持: `server-engineer`、`cloud-engineer`、`terraform-specialist`、`ansible-specialist`がインフラ基盤を維持します。
- 監視改善: `sre-engineer`が監視・通知・SLI/SLO・障害対応を継続改善します。
- セキュリティ: `security-engineer`は運用時の脆弱性管理と防御設計を継続します。

### 技術領域別の選択指針

#### Webアプリケーション開発

中核は`phper`(または使用言語に応じて`pythonista`、`rubyist`)、`jser`、`ui-designer`、`database-engineer`です。
企画寄りの初期段階では`business-analyst`、`ux-researcher`、`product-researcher`を加えます。
リリース前後では`test-engineer`、`qa-engineer`、`devops-engineer`、`sre-engineer`を優先します。

#### エンタープライズシステム

`system-engineer`、`system-architect`、`database-engineer`を中心に構成します。
`project-manager`、`qa-engineer`、`technical-writer`を加えると統制と文書整備が安定します。
`security-engineer`は早い段階から参加させる前提で進めます。

#### スタートアップ・新規事業

`product-manager`を起点に、`product-researcher`、`ux-researcher`、`web-designer`で仮説検証を高速に回します。
実装は`jser`、`phper`、`pythonista`など採用技術に合わせて最小構成に絞ります。
`devops-engineer`は早期デリバリー基盤の整備に向きます。

#### サーバー構築・運用保守

`server-engineer`、`ansible-specialist`、`terraform-specialist`が構築の主担当です。`cloud-engineer`、`system-architect`は設計の整合性を担保し、`sre-engineer`、`security-engineer`は運用品質と安全性の維持を担当します。

実践的活用例
-------------------------

### 例1: Webアプリケーション新規開発

#### 企画・調査

- `business-analyst`が業務上の課題と現状フローを整理します。
- `product-researcher`と`ux-researcher`が市場性・競合状況・利用者像を検証します。
- `product-manager`が調査結果をもとに要件を定義し、優先順位と受け入れ条件を決めます。
- `project-manager`が要件を作業に分け、スケジュールと体制の計画を立てます。

#### 設計・仕様策定

- `system-engineer`が要件定義書に基づき画面仕様とデータ要件を具体化します。
- `web-designer`がサイトの構成とレイアウトを、`ui-designer`が画面の部品と操作を設計し、試作にまとめます。
- `database-engineer`がエンティティ設計とインデックス戦略を、`security-engineer`が認証・認可設計をそれぞれ策定します。
- `technical-writer`が設計判断とトレードオフの記録を整備します。

#### 開発・実装

- `phper`(または`pythonista`/`rubyist`)がバックエンドのAPIとビジネスロジックを実装します。
- `jser`がフロントエンドの画面制御とサーバーとのデータ連携を実装します。
- `devops-engineer`がCI/CDパイプラインとステージング環境を整備します。

#### テスト・品質保証

- `test-engineer`が単体テスト・結合テストの設計と自動化を進めます。
- `qa-engineer`が合格の基準を定義し、テスト結果を評価してリリース判断の材料を示します。
- `technical-writer`が運用手順書とエンドユーザー向けマニュアルを整備します。

#### デプロイ・運用

- `cloud-engineer`と`terraform-specialist`が本番環境のインフラ基盤をコードで管理します。
- `sre-engineer`が監視ダッシュボードとアラートルールを設定し、リリース後の安定運用を確保します。

### 例2: レガシーシステム改善

#### 現状分析・課題抽出

- `business-analyst`が現行業務上の痛点と改善要望を整理します。
- `system-engineer`が現行システムの機能・データ・外部連携を、`system-architect`が構成と制約を可視化します。
- `jser`や`phper`が既存コードの品質・技術負債・改善余地をコードレベルで評価します。

#### 改善戦略策定

- `project-manager`が段階的移行のロードマップとリスク対応計画を立てます。
- `qa-engineer`が品質基準とリグレッション判定基準を定めます。
- `database-engineer`がスキーマ移行計画を、`security-engineer`が脆弱性対応の優先順位をそれぞれ策定します。

#### 段階的実装

- `phper`、`jser`、`test-engineer`で改善範囲の改修と回帰確認を反復します。
- `devops-engineer`がテスト自動化とデプロイパイプラインを整備し、リリースサイクルを短縮します。
- `technical-writer`が旧仕様と新仕様の差分を文書化し、ナレッジの散逸を防ぎます。

### 例3: サーバー構築・インフラ整備

#### 要件定義・設計

- `system-architect`がシステム全体構成と非機能要件(性能・可用性・拡張性)を設計します。
- `cloud-engineer`または`server-engineer`が配置するクラウド/オンプレの選定と配置方針を具体化します。
- `security-engineer`がネットワーク分離・アクセス制御・暗号化の方針を定義します。

#### サーバー構築・設定

- `terraform-specialist`がIaCでサーバーリソースをコード化します。
- `ansible-specialist`がミドルウェアの構成管理と冪等性を確保したプレイブックを作成します。
- `server-engineer`がOSパラメータ調整・ミドルウェア設定・運用手順を固めます。

#### 運用体制構築

- `sre-engineer`が監視基盤・通知ルール・SLO目標値とエラーバジェットポリシーを設計します。
- `devops-engineer`がデプロイやパッチ適用の自動化を継続的に改善します。
- `technical-writer`が運用手順書・障害対応手順・バックアップリストア手順を整備します。

効率化のポイント
-------------------------

### エージェント連携による相乗効果

- 要件から実装まで: `product-manager`・`project-manager` -> `system-engineer` -> `phper`など使用言語のエージェントの順に使います。要件からコードまでのつながりを保てます。全体の構成を決める必要がある場合は、`system-engineer`の前に`system-architect`を使います。
- 画面開発: `ux-researcher`(調査)-> `ui-designer`(設計)-> `jser`(実装)の流れで調査から実装までカバーできます。
- 品質保証: `test-engineer`(テスト設計)・`qa-engineer`(品質基準)・`security-engineer`(セキュリティ検証)の併用で多角的な品質保証が可能です。
- インフラ構築: 4つのエージェントを直列に連携させると効果的です。
    - `terraform-specialist`: コード化
    - `ansible-specialist`: 構成管理
    - `server-engineer`: 運用
    - `sre-engineer`: 監視

### プロジェクト規模別の推奨組み合わせ

#### 小規模プロジェクト(3ヵ月以内、2-3人月)

`product-researcher`、`ui-designer`、`jser`、`phper`、`devops-engineer`の組み合わせが軽量です。
実装寄りのエージェントに絞り、分析系はチャットベースの簡易利用に留めます。

#### 中規模プロジェクト(6ヵ月程度、5-10人月)

小規模の構成に`business-analyst`、`system-engineer`、`database-engineer`、`test-engineer`、`qa-engineer`を加えます。
上流工程の品質を確保し、テストの自動化まで対応します。

#### 大規模プロジェクト(1年以上、10人月超)

中規模の構成に`project-manager`、`orchestrator`を加えて分担と意思決定を明確化します。
`technical-writer`を早い段階から参加させ、文書資産を整備します。

### 技術特化プロジェクトでの組み合わせ

#### サーバー構築・運用

`server-engineer`、`terraform-specialist`、`ansible-specialist`、`sre-engineer`の4名が中核です。
`cloud-engineer`や`security-engineer`を必要に応じて追加します。

#### データ分析基盤

`database-engineer`、`pythonista`、`system-architect`、`devops-engineer`の連携が有効です。
`product-researcher`を加えると分析要件の具体化がスムーズになります。

#### セキュアシステム

`security-engineer`、`qa-engineer`、`test-engineer`、`technical-writer`を早期から併走させます。
`system-architect`と`database-engineer`の設計段階からの参加も推奨します。

まとめ
-------------------------

カスタムエージェントは、専門領域で分類して把握すると選定しやすく、プロジェクトのフェーズに沿って配置すると連携しやすくなります。
Web開発・レガシー改善・サーバー構築のいずれの案件でも、分析・設計・実装・品質・運用の役割を分担し、必要最小限の構成から始めてフェーズの進行に応じてエージェントを追加するアプローチが効果的です。

まずは主担当を1つ決め、周辺領域のエージェントを追加する形で運用を始めてみてください。
