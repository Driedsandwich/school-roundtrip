# 応募説明資料の出典

Webの閲覧日 2026-12-22。引用は各資料に記載された範囲。調査の回答、作品の計算結果、今後の計画をそれぞれの根拠とともに記す。

## 前橋での通学課題

前橋市「市内高校生、保護者アンケート結果概要」。前橋市地域公共交通活性化協議会の議事2・資料3。PDFの2頁に調査対象と回答数、6頁に理由別の件数がある。[協議会の議事と配布資料](https://www.city.maebashi.gunma.jp/soshiki/toshikeikakubu/kotsuseisaku/gyomu/6/2/reiwa6nenndo/44937.html) ／ [調査結果PDF](https://www.city.maebashi.gunma.jp/material/files/group/9/4siryou37-3-18.pdf#page=6)

- <a id="maebashi-year"></a>**2025年公表**（2025年3月18日開催の協議会）。議事名の原文は「市内高校生、保護者アンケート調査結果について」。
- <a id="maebashi-students"></a>**3,176件**。PDFの2頁「生 徒 回答」欄の合計は「3,176」。対象は「市内の高校生及びその保護者」。
- <a id="maebashi-return"></a>**359件**。原文は「下校時間帯にバスがない」。PDFの6頁「通学にバスを使わない理由（生徒回答・複数回答可）」の該当項目。棒グラフ上で項目と件数の対応を確認した。
- <a id="maebashi-info"></a>**582件**。原文は「通学に使えるバスがあるか知らない」。PDFの6頁「通学にバスを使わない理由（生徒回答・複数回答可）」の該当項目。
- <a id="maebashi-morning"></a>**478件**。同じ6頁の生徒回答の該当項目。生徒のグラフの項目名は「投稿時間帯にバスがない」と印字されており、同じ頁の保護者のグラフにある「登校時間帯にバスがない」の誤記と読んで、資料では「登校時間帯にバスがない」と書いた。
- <a id="maebashi-stop"></a>**908件**。原文は「家の近くに停留所がない」。同じ6頁の生徒回答で最も多い項目。
- <a id="maebashi-fare"></a>**864件**。原文は「定期代が高い」。同じ6頁の生徒回答で2番目に多い項目。生徒回答の10項目は、多い順に908・864・643・582・478・407・359・299・254・159件。

集計は前橋市内の高校を通じた回答。学校によって回答数に差があり、同じ生徒が複数の理由を選べる。部活後に絞った件数や、作品の対象校での普及率には換算していない。

前橋市「前橋市地域公共交通計画」（2026年3月公開）の本編10頁でも「中高生の公共交通利用（とりわけバス利用）が少なく、自転車による通学が顕著」と記載。地域の課題の背景として確認した。[計画の掲載頁](https://www.city.maebashi.gunma.jp/soshiki/toshikeikakubu/kotsuseisaku/gyomu/5/2/keikaku/48606.html) ／ [本編](https://www.city.maebashi.gunma.jp/material/files/group/9/koutsuukeikakuhonnpenn.pdf#page=12)

<a id="precedents"></a>
## 先行例

表は公表された説明・研究で確認できた内容と本作で読み取れる結果を対応させた。各サービスの実機操作は今回の確認範囲外。

| 名 | 実際に読んだ資料と箇所 | 抜き書きと確認内容 | 資料への採否 |
| --- | --- | --- | --- |
| まなびの運賃 | [公開サイト](https://manabi-no-unchin.subara3.workers.dev/) ／ [制作者の README](https://github.com/Subara3/manabi-no-unchin) しくみの節 ／ 推計の処理 `tools/commute.mjs` | READMEは「バスは、GTFS の時刻表で、始業に間に合い放課後に帰れる便を調べる」。画面は行きと帰りの便の時刻と、便が見つからない理由も示す。推計では始業前と放課後の時刻を固定の値で置いている。画面の入力欄は住所・地域・町名の検索などで、時刻を変える欄はない（web/sim.html・sim.js・commute.html・commute.js を2026-12-25に閲覧）。 | 採用。始業と放課後の両方の便を調べる点が近い。 |
| かえりみち | [制作者の README](https://github.com/munimtechnologies/kaerimichi) なぜ・使い方の節 | 「出発の停留所と行き先（病院・駅・スーパーなど）を選ぶだけで」往復の可否を示す。「目的地での最低滞在」を選べる。帰りの最終に間に合わない区分もある（2026-12-25閲覧）。 | 採用。往復の可否と理由の区分が近い。 |
| 元気な学校 | [公式サイト](https://genkina-gakko.jp/) 冒頭の検索欄 ／ [アーチャレスの制作事例](https://www.archeress.co.jp/cases/genkina-gakko) 学校検索機能の節 | 公式サイトの検索欄は「自宅最寄り駅から探す」。制作事例は「通学時間が短い順に学校が一覧されます」「学校毎に所要時間や乗り換え回数を確認できる」。 | 閲覧済み。便の往復まで調べるより近い例を表に採用。 |
| 恵那市・高校通学モデルコース | [恵那市の掲載頁](https://www.city.ena.lg.jp/soshikiichiran/machizukurikikakubu/koutsuu/9/11840.html) 中学校区別モデルコース ／ [恵那西地区PDF](https://www.city.ena.lg.jp/material/files/group/43/nishitiku.pdf) 表紙と2頁 | 市の見出しは「バスや鉄道を利用した高校通学のモデルコースを紹介」。案内本文は「中学校区別の高校通学モデルコースを作成しました」。PDFの表紙は「令和8年10月版」。2頁に「登校」「下校」の欄。 | 閲覧済み。便の往復まで調べるより近い例を表に採用。 |
| 松本市の高校アクセス研究 | [出版社の書誌・要旨](https://link.springer.com/article/10.1007/s12469-026-00431-3) ／ [著者公開原稿](https://arxiv.org/pdf/2605.09467) 19頁 | Sato・Takami・Paradyの論文は2026年10月22日公開。要旨は “using GTFS data representing both scheduled timetables and actual operating conditions.” 著者原稿は “weighted travel times for the round trips”。 | 採用。要旨でGTFSと遅延、著者原稿で往復の評価を確認。 |
| 迷わないバスナビ | [UDC公式受賞結果](https://urbandata-challenge.jp/news/udc2025prize) ／ [清水怜一郎の発表PDF](https://busdata.or.jp/document/odd2026/odd2026_05.pdf) 12–14頁 | 受賞結果に「迷わないバスナビ」。作者は「次のバスの時刻と乗り場がすぐわかる」と説明。 | 閲覧済み。学校選びとAI照会により近い4件を採用。 |
| ハチ公のりものレポート | [長洋平の発表PDF](https://busdata.or.jp/document/odd2026/odd2026_07.pdf) 7頁 | 2026年3月7日の発表。「MCPサーバー経由でClaude APIが、GTFSデータの抽出・集計・分析を自動で実行」。 | 採用。PDFは直接取得して本文を読んだ。 |

12月13日に指定した9 URLはいずれも本文・要旨・PDFの該当箇所を閲覧できた。恵那西地区と長洋平のPDFはWeb閲覧ツールの取得エラー後、元URLからPDFを取得して確認した。出版社の閲覧範囲は書誌と要旨。

## データの出所と展開範囲

- **GTFS賞の条件**。主催者の受賞条件の原文は「GTFSデータリポジトリのデータ、APIを使用している作品。」。本作の永井バスGTFSの取得元はマニフェストに収録したリポジトリ配信のURL。[作品募集要領](https://urbandata-challenge.jp/udc2026_entry) ／ [取得記録](../data/manifests/source-manifest.json)
- **永井運輸の提供条件**。「ライセンス：CC BY4.0」。本作は提供版の停留所・便・運行日から比較用データを作成。[永井バスオープンデータサイト](https://www.nagai-unyu.net/scheduled-bus/open-data/)
- **学校位置**。国土交通省「国土数値情報 学校データ」（2023年度）。内容欄は「学校教育法に規定する全国の幼稚園、小学校、中学校、義務教育学校、高等学校」。データ形状は「点」。都道府県別のデータを掲載。使用許諾条件は「オープンデータ（CC_BY_4.0）」。本作は群馬県分を使用。[データ詳細](https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-P29-2023.html)
- <a id="gtfs-coverage"></a>**約4割**。国土交通省「COMmmmONS」のGTFS-JP改訂報告で、参画した日本バス情報協会の太田恒平氏は「現在、GTFSを公開しているのは国内のバス事業者・自治体の約4割にとどまり」と説明。記事時点の公開主体の割合で、路線や地域の割合ではない。[公開率についての節](https://www.mlit.go.jp/commmmons/projectreport/08_02/#:~:text=公開率と品質をどう引き上げるか)
- <a id="cc-by-version"></a>**4.0**。Creative Commonsの原文「表示 4.0 国際」。永井運輸と国土数値情報のデータ詳細が掲げる使用許諾の版。[コモンズ証](https://creativecommons.org/licenses/by/4.0/deed.ja)

## 本作の計算と更新の根拠

- <a id="maebashi-trip"></a>**18:52**。収録した既定比較で前橋市立前橋高等学校の帰りの最初・最後の便は「学校前」を18:52発。READMEの操作例の原文は「18:52発」。[操作例](../README.md#画面を使う) ／ [収録した既定比較](../site/api/v1/default/001007_06.json)
- 同校の部活終了を19:00に変えてMCPの `check_roundtrip` を実行。応答の `results[0].return.reason.message_ja` は「直通便はありますが、部活終了から標柱への参考徒歩を含めると乗れる便がありません。」。原文の「標柱」はバスのりばを指す。[入力例](../README.md#ローカル-mcp) ／ [MCPの試験](../test/mcp.test.mjs)
- 本作のケース別の学校数、試験数、データの版は[集計記録](../submission/facts.json)。便の比較と静的API・MCPの一致は[配布データの試験](../test/production.test.mjs)と[MCPの試験](../test/mcp.test.mjs)。数値の掲載箇所は[数字台本](NUMBERS.md)。
- 更新手順の根拠は[試験と再ビルド](../README.md#試験と再ビルド)、[取得する固定版の指定](../data/manifests/source-pins.json)、[固定版の取得と照合](../scripts/fetch-data.mjs)、[学校と標柱の対応](../data/inputs/schools.csv)、[候補の照合処理](../scripts/prepare-data.mjs)、[既定の出発停留所・時刻](../src/compare.mjs)、[配信先の検査](../scripts/check-pages.mjs)。別の町への適用は、CSVの学校コード・校名・座標とGTFSの標柱ID・標柱名を新しいデータに合わせる。対象校数を変える場合は加工時の校数条件も合わせて見直す計画。
- <a id="maebashi-north-origin"></a>**前橋駅北口 6番のりば**。画面の `boardingPlace` は既定の `001007_06` をこの名で表示する。[画面の表示名](../site/assets/app.js#L42) ／ [のりばの説明](../README.md#画面を使う)
- <a id="prefectural-maebashi-last-trip"></a>**19:32**。既定比較の群馬県立前橋高等学校の `return.last.board.time` は `19:32:00`（県立前橋高校北発）。[収録した既定比較](../site/api/v1/default/001007_06.json)
- <a id="pin-sha256-field"></a>**sha256**。取得するZIPと同じ版か確かめる値を指定する項目。同じファイルの `url` が取得先。[固定版の指定](../data/manifests/source-pins.json#L7-L13) ／ [取得と照合](../scripts/fetch-data.mjs#L7-L17)
