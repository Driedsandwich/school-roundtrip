# 通える高校・帰れる放課後

高校を選ぶ中学生と保護者が、自宅近くの停留所から始業に間に合う便と、部活のあとに帰れる便を高校ごとに比べる作品です。群馬県の前橋・玉村周辺にある高校10校と、永井運輸の静的ダイヤを対象にしています。朝には通えても、部活後に間に合う帰り便がなくなる条件を、一日の時刻線で確認できます。

## 使う人向け

### 画面を使う

公開先は [通える高校・帰れる放課後](https://driedsandwich.github.io/school-roundtrip/) です。閲覧にはブラウザーを使います。

[公開画面](https://driedsandwich.github.io/school-roundtrip/)で「部活終了」を **18:00 → 19:00** に変えると、既定の前橋駅6番のりばでは、前橋市立前橋高校の帰りが **18:52発** から **帰りの便なし** に変わります。スマートフォンでは「条件変更」から入力できます。「詳細」でその日の最終便と判定理由を確認できます。

- 停留所名、のりば、行先の説明、標柱IDで候補を絞り、朝に乗る停留所を選びます。同じ表示名の候補は、標柱IDとGTFSの緯度・経度で区別できます。候補欄の文字が収まらないときは、検索して「表示名が同じ候補の位置（緯度・経度）」を開くと選ぶ前に位置を確認できます。選んだ標柱IDはスマートフォンの条件要約にも表示します。既定の停留所は前橋駅北口の6番のりばです。[永井運輸ののりば案内](https://www.nagai-unyu.net/scheduled-bus/)
- 日付、始業（学校に着いていたい時刻）、部活終了の時刻を変えるとその場で再計算します。「停留所〜校地の徒歩推計」で距離の倍率と歩く速さを変更できます。
- 帰り便の太い帯は最初に乗れる便です。朝側の破線は利用できる朝便なし、帰り側の破線は利用できる帰り便なし。期間外は判定できません。各校の「詳細」で朝に乗る最後の便、最初と最後の帰り便、降車標柱、計算の根拠をまとめて確認できます。

ブラウザーは同じサイトの静的ファイルを読み、入力をブラウザー内で計算します。Cookie、アクセス解析、入力送信、外部フォント配信、地図タイルは使いません。

### 計算の範囲

- **永井バスの直通便だけ**を検索します。GTFS の `calendar` と `calendar_dates` を使い、その日に運行するサービスに限定します。便の停車順と乗降可否を確認します。乗り換え、他社交通、リアルタイムの運休・遅延は対象外です。
- 行きは選んだ標柱から乗ります。帰りは同じ名前で選んだ標柱から直線150 m以内の標柱でも降りられます。自宅側の徒歩は0分扱いです。画面の「家側の停留所着」は家の近くの停留所に着く時刻です。「帰りに乗れる便なし」は指定日に区間の直通便がない学校と、部活終了から停留所までの徒歩を含めると乗れない学校を含みます。朝便の有無は別に数えます。
- 前橋・玉村周辺の高校10校を対象にしています。学校側では校地の点に最も近い標柱と、その標柱から500 m以内の同名標柱を使います。通常利用する門の座標を確定できた学校は0校です。
- 学校側の徒歩は **校地点までの直線距離 × 係数 ÷ 歩く速さ** の推計値です。直線距離は球面距離を0.1 mまで記録し、徒歩は秒に丸めます。既定は係数1.3、速さ80 m/分で、画面と MCP で変更できます。門、歩道や横断、信号、坂、余分な待ち時間は含めません。
- 行きは徒歩後の校地到着が始業以前の便から、発車が最も遅いものを選びます。余裕は校地到着から始業までです。帰りは部活終了と同時に校地を出て、徒歩後に乗車できる便を、発車時刻で最初と最後に分けます。待ちは標柱への参考到着から発車までです。ちょうどの時刻も含めます。
- 有効期間は **2026-10-01〜2027-09-30** です。期間外は「期間外」と表示し、通学可否の数は出ません。学校の授業日や部活動の実際の終了時刻は入力する人が確認してください。

### 読むだけの API

全標柱の既定比較は静的 JSON の GET で取得できます。相対の `href` は API 一覧ファイルのURLを基準に解決します。[公開API一覧](https://driedsandwich.github.io/school-roundtrip/api/v1/index.json) ／ [OpenAPI 3.1](https://driedsandwich.github.io/school-roundtrip/openapi.json) ／ [AI 向け案内（日・英）](https://driedsandwich.github.io/school-roundtrip/llms.txt)

| パス（公開サイトの `api/v1/` から） | 内容 |
| --- | --- |
| `index.json` | API と標柱別ファイルの一覧 |
| `schools.json` | 高校10校の校地の座標、最寄り標柱と距離 |
| `stops.json` | GTFS 全401標柱のID、座標、のりば等、帰りの候補ID |
| `service-days.json` | 全365日の運行区分、例外、対象便数 |
| `default/<stop_id>.json` | 各標柱から10校への既定比較。2026-12-01、08:30始業、18:00部活終了 |

API は日時をクエリで受け取りません。応答には取得時刻・SHA-256 の先頭12桁・出典・計算条件・根拠IDが付きます。結果の `outbound.trip`、`return.first`、`return.last` が `null` のときは対応する `reason` を見ます。`no_return_count` は区間に直通便がない学校も含みます。朝夕の条件を変更した比較はブラウザーで実行できます。時刻は日本時間の運行日基準です。

### データの出典と利用条件

- バスは © 永井運輸株式会社「永井バス GTFS-JP」。許諾の記載は「ライセンス：CC BY4.0」。DriedSandwich が固定版から時刻表の項目を抽出・加工し、運行日、帰りの標柱候補、往復便を計算しました。[永井バスオープンデータサイト](https://www.nagai-unyu.net/scheduled-bus/open-data/) ／ [GTFSデータリポジトリ利用規約](http://docs.gtfs-data.jp/site/kiyaku.pdf)
- 学校位置は国土交通省「国土数値情報（学校データ）2023年度・群馬県」。許諾の記載は「オープンデータ（CC_BY_4.0）」。DriedSandwich が対象10校の校地の点を抽出・加工し、GTFSの標柱と照合して徒歩時間を推計しました。[国土数値情報 P29 データ詳細](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-P29-2023.html) ／ [国土数値情報ダウンロードサイト利用規約](https://nlftp.mlit.go.jp/ksj/other/agreement.html)
- 両データには CC BY 4.0 の無保証条項が適用されます。実際に利用する際は最新のダイヤと学校の案内を確認してください。[CC BY 4.0 ライセンス本文](https://creativecommons.org/licenses/by/4.0/legalcode.ja)

原データの取得URL・日時・バイト数・完全なSHA-256・規約引用は [データマニフェスト](data/manifests/source-manifest.json) にあります。コードは [MIT](LICENSE)。データと依存ライブラリの条件は [第三者表示](THIRD_PARTY_NOTICES.md) を参照してください。

### 応募

アーバンデータチャレンジ2026の本応募締切は「2026年12月27日(日) 23:59 まで」です。[公式の作品募集要領](https://urbandata-challenge.jp/udc2026_entry)

## 再現と開発

### 手元で起動する

手元でHTTP配信するときは Node.js 20 以上で `npm run serve` を実行し、[ローカル画面](http://127.0.0.1:8080/school-roundtrip/)を開きます。依存パッケージの導入やビルドは不要です。

### GitHub Pages の設定

GitHub の Settings → Pages で公開元を GitHub Actions に設定します。`main` への push または Actions の手動実行で、収録済みの `site/` が配信されます。配信手順は [pages.yml](.github/workflows/pages.yml) にあります。[GitHub Pages の公開元設定](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

### 試験と再ビルド

```sh
npm ci
npm test
npx tsc --noEmit
npm run check:pages
```

- `npm test` は時刻表計算の単体試験に加え、ブラウザーが使うモジュールと比較JSON 401件の完全一致、GTFSの件数、365日分の運行日と判定、説明図、AI向け案内、MCPの道具一覧と呼び出しを検査します。別の時刻表データを使う結合試験は、`bash packages/transit-core/scripts/fetch-data.sh` で伊賀のデータを取得してから、`npm run test:integration --workspace gtfs-core` で実行します。
- `npm run data:refresh` は指定URLから固定版のZIPを `.work/raw/` に取得し、SHA-256 を検証してからマニフェスト・加工済みデータ・APIを再生成します。元ZIPとnpmキャッシュは配布物に含みません。前回取得した版・日時で再ビルドするときは `npm run build` を使います。
- `src/compare.mjs` と `packages/transit-core` をまとめたブラウザー用モジュールで、静的 API も生成します。配布時に `data/processed/dataset.json` と `site/assets/data.json` の同一性を検査します。
- ブラウザーの導入後は `npm run submission:screens -- --cross-browser && npm run submission:facts` でPNGを撮り直し、ブラウザーの版とはみ出しの実測を `submission/facts.json` に反映します。
- `npm run check:pages` は `site/` を手元の `/school-roundtrip/` だけで配信し、トップ、API一覧と標柱別JSON、`llms.txt`、OpenAPI、深い欠損パスの404を検査します。

### ローカル MCP

`npm ci` の後、`node mcp/server.mjs` で起動する標準入出力のMCPです。同梱のデータとブラウザーと同じモジュールで計算します。

| 道具 | 入力と出力 |
| --- | --- |
| `list_schools` | 引数なし。学校ID、校地の座標、最寄り標柱 |
| `find_stops` | `name`（停留所名の一部）。一致する標柱とそのID |
| `check_roundtrip` | `stop_id`、`school_id`、`date`、`school_start`、`club_end`。任意で `walk_factor`、`walk_speed_m_min`。1校分の結果と根拠 |

例の入力は `{"stop_id":"001007_06","school_id":"D110210000610","date":"2026-12-01","school_start":"08:30","club_end":"19:00"}` です。MCP サーバーが使う道具はローカルの読み取りだけです。

GitHub Pages で使える取得先は静的ファイルの [公開API一覧](https://driedsandwich.github.io/school-roundtrip/api/v1/index.json) です。MCP は手元に取得したリポジトリから起動します。Claude Desktop の `claude_desktop_config.json` では、例の山括弧の部分をそれぞれ手元の絶対パスに置き換えてください。[ローカルMCPの設定例](https://modelcontextprotocol.io/docs/develop/connect-local-servers)

```json
{
  "mcpServers": {
    "school-roundtrip": {
      "command": "<Node実行ファイルの絶対パス>",
      "args": ["<school-roundtrip/mcp/server.mjsの絶対パス>"]
    }
  }
}
```

### 説明資料用の素材

[実測値](submission/facts.json)には、データの行数・属性数、平日の運行日数、全4,010組のうち既定条件で帰りの直通便に乗れない組数とその理由、試験結果があります。祝日などを含む暦上の月〜金の運行日数と、運行区分「平日」が有効な日数をそれぞれ収録しています。

- [1440pxの初期画面](submission/screens/1440-initial.png) ／ [操作後](submission/screens/1440-after-club-end.png)
- [390pxの初期画面](submission/screens/390-initial.png) ／ [操作後](submission/screens/390-after-club-end.png) ／ [はみ出しと操作の検査](submission/screens/check.json)
- [10校の時刻線](submission/figures/school-timelines.svg) ／ [部活終了を遅くしたときの折れ線](submission/figures/no-return-by-club-end.svg)

画面の撮影には Playwright の Chromium を使用し、WebKit と Firefox でも390px幅を測れます。`submission/screens/check.json` の `screenshots_updated` が `false` の回は `--check-only` で測定した回で、掲載PNGは前回の撮影分です。下記はブラウザーの保存先を作業フォルダ内に指定する例です。

```sh
npm run build:code
export PLAYWRIGHT_BROWSERS_PATH="$PWD/.work/playwright"
npx playwright install --only-shell chromium webkit firefox
npm run submission:screens -- --cross-browser
npm run submission:figures
npm run submission:facts
```
