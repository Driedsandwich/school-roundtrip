# 数字台本

[計測値](../submission/facts.json)を基準に、資料本文・表・発表者メモの数値、日付、時刻、数字を含む識別子を掲載順に記録。各行は表示箇所を表し、同じ値の再掲も数える。桁区切りのみを表示用に加える。文字列中の数字を抜き出した箇所は元の文字列も示す。

リポジトリのルートで `node deck/check-numbers.mjs` を実行すると本文の全数値と台本、応募欄の全数値と字数を照合する。画面内の文字は収録PNGの引用で、画像に写る値を新たな本文数値として転記していない。

<!-- numbers:start -->

| 頁 | 資料での書き方 | facts.json の欄 | 欄の値 |
| ---: | --- | --- | --- |
| 1 | 19:00 | `example.no_return_by_club_end.8.club_end` | `19:00` |
| 1 | 10校 | `schools` | `10` |
| 1 | 前橋駅 6番のりば | `scope.default_origin` | `前橋駅 6番のりば` |
| 1 | 18:00 | `scope.policy.club_end` | `18:00` |
| 1 | 19:00 | `example.no_return_by_club_end.8.club_end` | `19:00` |
| 1 | 2校 | `example.baseline.no_return_count` | `2` |
| 1 | 4校 | `example.no_return_by_club_end.8.no_return_count` | `4` |
| 2 | 前橋駅 6番のりば | `scope.default_origin` | `前橋駅 6番のりば` |
| 2 | 001007_06 | `scope.default_origin_stop_id` | `001007_06` |
| 2 | 2026-12-01 | `scope.policy.date` | `2026-12-01` |
| 2 | 08:30 | `scope.policy.school_start` | `08:30` |
| 2 | 18:00 | `scope.policy.club_end` | `18:00` |
| 2 | 19:00 | `example.no_return_by_club_end.8.club_end` | `19:00` |
| 2 | 401 | `rows.stops` | `401` |
| 2 | 24 | `rows.routes` | `24` |
| 2 | 514 | `rows.trips` | `514` |
| 2 | 15,491 | `rows.stop_times` | `15491` |
| 2 | 405ファイル | `checks.api_files` | `405` |
| 2 | 3道具 | `checks.mcp_tools` | `3` |
| 2 | 55件 | `checks.tests_passed` | `55` |
| 3 | 前橋駅 6番のりば | `scope.default_origin` | `前橋駅 6番のりば` |
| 3 | 2026-12-01 | `scope.policy.date` | `2026-12-01` |
| 3 | 08:30 | `scope.policy.school_start` | `08:30` |
| 3 | 10校 | `schools` | `10` |
| 3 | 18:00 | `scope.policy.club_end` | `18:00` |
| 3 | 2校 | `example.baseline.roundtrip_count` | `2` |
| 3 | 2校 | `example.baseline.no_return_count` | `2` |
| 3 | 19:00 | `example.no_return_by_club_end.8.club_end` | `19:00` |
| 3 | 1校 | `example.no_return_by_club_end.8.roundtrip_count` | `1` |
| 3 | 4校 | `example.no_return_by_club_end.8.no_return_count` | `4` |
| 3 | 19:30 | `example.no_return_by_club_end.10.club_end` | `19:30` |
| 3 | 0校 | `example.no_return_by_club_end.10.roundtrip_count` | `0` |
| 3 | 5校 | `example.no_return_by_club_end.10.no_return_count` | `5` |
| 3 | 2校 | `example.baseline_no_return_reasons.no_trip_serves_stops` | `2` |
| 4 | 10校 | `schools` | `10` |
| 4 | 19件 | `school_poles` | `19` |
| 4 | 150m | `scope.policy.home_alighting` | `selected stop_id and same-name poles within 150 m` |
| 4 | P29 | `scope.policy.school_point` | `P29 campus point; gate coordinates unconfirmed` |
| 4 | 1,010点 | `p29_points` | `1010` |
| 4 | 77校 | `p29_high_schools` | `77` |
| 4 | 0件 | `confirmed_gates` | `0` |
| 4 | 1.3 | `scope.policy.walk_factor` | `1.3` |
| 4 | 80m/分 | `scope.policy.walk_speed_m_min` | `80` |
| 4 | 0分 | `scope.policy.boarding_buffer_min` | `0` |
| 4 | 4,010組 | `default_comparison.stop_school_pairs` | `4010` |
| 4 | 3,395組 | `default_comparison.no_return_pairs` | `3395` |
| 4 | 3,367組 | `default_comparison.no_return_pair_reasons.no_trip_serves_stops` | `3367` |
| 4 | 28組 | `default_comparison.no_return_pair_reasons.no_trip_matches_time` | `28` |
| 5 | P29 | `scope.policy.school_point` | `P29 campus point; gate coordinates unconfirmed` |
| 5 | 前橋駅 6番のりば | `scope.default_origin` | `前橋駅 6番のりば` |
| 5 | 2026-12-01 | `scope.policy.date` | `2026-12-01` |
| 5 | 08:30 | `scope.policy.school_start` | `08:30` |
| 5 | 18:00 | `scope.policy.club_end` | `18:00` |
| 5 | 19:00 | `example.no_return_by_club_end.8.club_end` | `19:00` |
| 5 | 2校 | `example.baseline.roundtrip_count` | `2` |
| 5 | 1校 | `example.no_return_by_club_end.8.roundtrip_count` | `1` |
| 5 | 001007_06 | `scope.default_origin_stop_id` | `001007_06` |
| 5 | D110210000610 | `example.school_id` | `D110210000610` |
| 5 | 2026-12-01 | `scope.policy.date` | `2026-12-01` |
| 5 | 08:30 | `scope.policy.school_start` | `08:30` |
| 5 | 19:00 | `example.no_return_by_club_end.8.club_end` | `19:00` |
| 5 | 55件 | `checks.tests_passed` | `55` |
| 6 | 2026-10-01 | `feed_period.start` | `2026-10-01` |
| 6 | 2027-09-30 | `feed_period.end` | `2027-09-30` |
| 6 | 261日 | `service_days.mon_fri_with_service` | `261` |
| 6 | 243日 | `service_days.weekday_timetable_days` | `243` |
| 6 | 2026-12-13T00:23:42.293Z | `data_version.gtfs.retrieved_at` | `2026-12-13T00:23:42.293Z` |
| 6 | f432a908283b | `data_version.gtfs.sha256_prefix` | `f432a908283b` |
| 6 | 2026-12-13T00:23:41.853Z | `data_version.p29.retrieved_at` | `2026-12-13T00:23:41.853Z` |
| 6 | 0f820e74848c | `data_version.p29.sha256_prefix` | `0f820e74848c` |
| 6 | 20261001_2026年10月01日（永井バス補助路線・2026年10月ダイヤ対応） その筋屋 1.722 | `data_version.feed_version` | `20261001_2026年10月01日（永井バス補助路線・2026年10月ダイヤ対応） その筋屋 1.722` |
| 8 | 55件 | `checks.tests_total` | `55` |
| 8 | 55件 | `checks.tests_passed` | `55` |
| 8 | 0件 | `checks.tests_failed` | `0` |
| 8 | 0件 | `checks.tests_skipped` | `0` |
| 8 | 0件 | `checks.tsc_errors` | `0` |
| 8 | 390px | `checks.overflow_390_px` | `0` |
| 8 | 0 | `checks.overflow_390_px` | `0` |
| 8 | 4 | `checks.screen_pngs` | `4` |
| 8 | 55 | `checks.tests_passed` | `55` |
| 8 | 55 | `checks.tests_total` | `55` |
| 8 | 401標柱 | `rows.stops` | `401` |
| 9 | 3道具 | `checks.mcp_tools` | `3` |
| 9 | 405ファイル | `checks.api_files` | `405` |

<!-- numbers:end -->

## 引用した収録画面

| 頁 | 収録PNG | 確認できる箇所 |
| --- | --- | --- |
| 1 | [変更前・デスクトップ](../submission/screens/1440-initial.png) | 学校別の時刻線 |
| 2 | [変更前](../submission/screens/1440-initial.png)・[変更後](../submission/screens/1440-after-club-end.png) | 同じ学校の「帰り便 18:52発」から「帰りの便なし」への変化。便時刻と学校名は [README](../README.md) にも記録され、factsでは校IDのみが対応する |
| 7 | [変更後・スマートフォン](../submission/screens/390-after-club-end.png) | 条件変更と判定理由 |

## 審査員としての改稿

| 物差し | 改稿前（5点満点） | 改稿後（5点満点） | 点を下げた箇所と対応 |
| --- | ---: | ---: | --- |
| 実用度 | 3 | 4 | 画面結果を見た後の判断が薄かった。7頁に、校門から標柱までの道順と乗車余裕を確かめる場面を追加。利用者評価は未掲載。 |
| 完成度 | 3 | 4 | 試験総数だけでは何を確かめたか分かりにくかった。8頁で試験の実出力と、全標柱の既定比較・個別校の変更後の照合範囲を示した。 |
| 挑戦度 | 3 | 4 | MCPが件数と名称の説明にとどまっていた。9頁で時刻条件による便なしの実応答を引用し、6頁に固定版の更新手順を記載。先行例との比較と運用担当の記録は未掲載。 |

## 改訂原稿から直した箇所

「変更」は、旧稿由来の情報や欠落を含め、掲載資料で直した箇所を指す。原稿が挙げた未測定の項目は、記録がある範囲で扱った。

| 箇所 | 改訂原稿の扱い | 掲載資料と根拠 |
| --- | --- | --- |
| 表紙 | 往復成立が10校中2校を主見出し | K3指定に沿い「帰りに乗れる直通便なし」2校→4校。往復成立は3頁の別列。根拠は `example.baseline` と `example.no_return_by_club_end.8`。 |
| 対象校 | 「提供の高校10校」 | `scope.school_selection` の「前橋・玉村周辺の対象10校」。 |
| 個別校 | 校名と18:52発はfactsにないため省く | 2頁にREADMEに記載された校名を置き、発車時刻は収録PNGの画面引用で示す。factsの該当IDは `example.school_id`。 |
| 試験結果 | 総数・成功数52件 | 総数・成功数55件。失敗・スキップは各0件。`checks.tests_total`・`checks.tests_passed`。 |
| 配布容量 | 全体12,406,766、サイト11,669,654 bytes | 現行値は全体12,411,943、サイト11,674,831 bytes。加工データ737,112 bytes。`checks` の容量欄を確認し、資料では容量を使わずAPI405ファイルとMCP3道具を提示。 |
| 入口間の照合 | 共通化は設計方針。照合記録未提示 | リポジトリ内の [既定比較の試験](../test/production.test.mjs) と [MCPの試験](../test/mcp.test.mjs) が対象とする範囲を記載。静的APIは既定比較、変更は画面とMCP。 |
| 公開先 | 実行先・照合先はfactsにない | [README](../README.md) の公開サイト、API、OpenAPI、llms.txtとローカルMCPの起動手順を掲載。 |
| データ取得と許諾 | 取得元URL・完全なハッシュ・加工・規約の記録未提示 | [README](../README.md)、[第三者表示](../THIRD_PARTY_NOTICES.md)、[マニフェスト](../data/manifests/source-manifest.json) を照合。取得時刻・ハッシュ先頭はfacts、完全なハッシュと原文はマニフェストへの参照、年度と許諾版は資料のデータ詳細・ライセンスのリンク先で特定。 |
| 別作品 | 他作品の情報がfactsにない | 依頼文にある「投票所まで何分」の対象と問いを表紙に掲載。 |
