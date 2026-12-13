# 第三者のデータとソフトウェア

## データ

| 対象 | 許諾と出典 | 変更 |
| --- | --- | --- |
| 永井バス GTFS-JP | © 永井運輸株式会社、CC BY 4.0。[オープンデータサイト](https://www.nagai-unyu.net/scheduled-bus/open-data/) | 配信ZIPから必要な項目を抽出し、運行日・標柱候補・往復便を計算 |
| GTFSデータリポジトリ | 一般社団法人社会基盤情報流通推進協議会。付帯データは CC BY 4.0。[利用規約](http://docs.gtfs-data.jp/site/kiyaku.pdf) | 固定UIDなど配信の版情報を記録 |
| 国土数値情報（学校データ）2023年度 群馬県 | 国土交通省、CC BY 4.0。[P29 個別データ](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-P29-2023.html) ／ [利用規約](https://nlftp.mlit.go.jp/ksj/other/agreement.html) | 候補高校の校地の点を抽出し、標柱との直線距離、徒歩推計を作成 |

DriedSandwich が上記データを加工。提供元ライセンスには免責・無保証の定めがあります。取得元と原文引用は [データマニフェスト](data/manifests/source-manifest.json) に記載しています。[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja) ／ [ライセンス本文](https://creativecommons.org/licenses/by/4.0/legalcode.ja)

## 部品

| 部品 | 用途 | ライセンス |
| --- | --- | --- |
| gtfs-core | 作者が別に作った GTFS の直通便の計算部品（同梱）。乗車時刻順のオプションを追加 | MIT（`packages/transit-core/package.json`） |
| Noto Sans JP Variable | 静的サイトに同梱。Fontsourceで配布されるWebフォント | SIL Open Font License 1.1。[同梱ライセンス](site/assets/fonts/LICENSE.txt) |
| fflate | 再ビルド時のZIP読み込み | MIT。[プロジェクト](https://github.com/101arrowz/fflate) |
| esbuild | ブラウザー用計算モジュールの生成 | MIT。[プロジェクト](https://github.com/evanw/esbuild) |
| TypeScript | 芯の型検査・変換 | Apache-2.0。[プロジェクト](https://github.com/microsoft/TypeScript) |
| @types/node | Node.js 型定義 | MIT。[配布元](https://www.npmjs.com/package/@types/node) |
| Vitest、Vite | 試験の実行 | MIT。[Vitest](https://github.com/vitest-dev/vitest) ／ [Vite](https://github.com/vitejs/vite) |
| @modelcontextprotocol/sdk | ローカル MCP の stdio プロトコル | MIT。[v1 SDK](https://ts.sdk.modelcontextprotocol.io/) |
| Zod | MCP の入力の検査 | MIT。[プロジェクト](https://github.com/colinhacks/zod) |
| Playwright | 静的サイトの実ブラウザー検査と画面撮影 | Apache-2.0。[プロジェクト](https://github.com/microsoft/playwright) |

npm パッケージの固定版は [package-lock.json](package-lock.json) にあります。
