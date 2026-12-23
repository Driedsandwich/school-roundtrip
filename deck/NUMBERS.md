# 数字台本

デッキと応募フォーム本文の数値を掲載順に記録。日付・時刻・数字を含む識別子も扱い、同じ値の再掲はそれぞれ数える。照合先は [計算・計測値](../submission/facts.json)、[既定比較JSON](../site/api/v1/default/001007_06.json)、[出典台帳](SOURCES.md)。応募欄の字数は空白を含む Unicode 文字数で照合する。

## 学校数の内訳

既定の18:00は、配布データの `results` から集計。帰りの区間に直通便がない学校は `return.reason.code` が `no_trip_serves_stops` の学校。往復できる学校は `outbound.trip` と `return.first` がそろう学校。帰りだけ使える学校は「全校 − 帰りに乗れる便がない学校 − 往復できる学校」。部活後は帰り便に間に合わない学校は「帰りに乗れる便がない学校 − 帰りの区間に直通便がない学校」。

19:00・19:30は [部活終了別の集計](../submission/facts.json) の `roundtrip_count` と `no_return_count` に同じ式を適用。日付・朝ののりば・始業を固定しているため、帰りの区間に直通便がない学校は各行で共通。ここでの帰り便の判定は、部活終了後に学校からのりばまで歩く時間を含む。

## 掲載数値の照合

リポジトリのルートから `node deck/check-numbers.mjs` で照合する。原稿の数値を更新したときは `node deck/check-numbers.mjs --write` を先に実行する。

<!-- numbers:start -->

| 掲載箇所 | 資料での書き方 | 照合先 | 根拠の値 |
| --- | --- | --- | --- |
| 1 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 1 | 前橋駅北口 6番のりば | [SOURCES.md L50](SOURCES.md#maebashi-north-origin) | `前橋駅北口 6番のりば` |
| 1 | 19:30 | facts.json · `example.no_return_by_club_end.10.club_end` | `19:30` |
| 1 | 前橋駅北口 6番のりば | [SOURCES.md L50](SOURCES.md#maebashi-north-origin) | `前橋駅北口 6番のりば` |
| 1 | 18:00 | facts.json · `scope.policy.club_end` | `18:00` |
| 1 | 19:30 | facts.json · `example.no_return_by_club_end.10.club_end` | `19:30` |
| 1 | 2026-12-01 | facts.json · `scope.policy.date` | `2026-12-01` |
| 1 | 08:30 | facts.json · `scope.policy.school_start` | `08:30` |
| 1 | 10校 | facts.json · `schools` | `10` |
| 1 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 1 | 18:00 | facts.json · `scope.policy.club_end` | `18:00` |
| 1 | 2校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `18:00.roundtrip` | `2` |
| 1 | 19:30 | facts.json · `example.no_return_by_club_end.10.club_end` | `19:30` |
| 1 | 0校 | facts.json · `example.no_return_by_club_end.10.roundtrip_count` · `19:30.roundtrip` | `0` |
| 1 | 18:00 | facts.json · `scope.policy.club_end` | `18:00` |
| 1 | 6校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `18:00.return_only` | `6` |
| 1 | 2校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `18:00.no_return_service` | `2` |
| 2 | 3,176件 | [SOURCES.md L10](SOURCES.md#maebashi-students) | `3,176件` |
| 2 | 582件 | [SOURCES.md L12](SOURCES.md#maebashi-info) | `582件` |
| 2 | 478件 | [SOURCES.md L13](SOURCES.md#maebashi-morning) | `478件` |
| 2 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 2 | 359件 | [SOURCES.md L11](SOURCES.md#maebashi-return) | `359件` |
| 2 | 908件 | [SOURCES.md L14](SOURCES.md#maebashi-stop) | `908件` |
| 2 | 864件 | [SOURCES.md L15](SOURCES.md#maebashi-fare) | `864件` |
| 2 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 2 | 2025年 | [SOURCES.md L9](SOURCES.md#maebashi-year) | `2025年公表` |
| 3 | 前橋駅北口 6番のりば | [SOURCES.md L50](SOURCES.md#maebashi-north-origin) | `前橋駅北口 6番のりば` |
| 3 | 2026-12-01 | facts.json · `scope.policy.date` | `2026-12-01` |
| 3 | 08:30 | facts.json · `scope.policy.school_start` | `08:30` |
| 3 | 10校 | facts.json · `schools` | `10` |
| 3 | 18:00 | facts.json · `scope.policy.club_end` | `18:00` |
| 3 | 2校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `18:00.roundtrip` | `2` |
| 3 | 6校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `18:00.return_only` | `6` |
| 3 | 0校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `18:00.missed_return` | `0` |
| 3 | 2校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `18:00.no_return_service` | `2` |
| 3 | 19:00 | facts.json · `example.no_return_by_club_end.8.club_end` | `19:00` |
| 3 | 1校 | facts.json · `example.no_return_by_club_end.8.roundtrip_count` · `19:00.roundtrip` | `1` |
| 3 | 5校 | [既定比較JSON](../site/api/v1/default/001007_06.json) ＋ facts.json · `example.no_return_by_club_end.8.roundtrip_count` ＋ `example.no_return_by_club_end.8.no_return_count` · `19:00.return_only` | `5` |
| 3 | 2校 | [既定比較JSON](../site/api/v1/default/001007_06.json) ＋ facts.json · `example.no_return_by_club_end.8.no_return_count` · `19:00.missed_return` | `2` |
| 3 | 2校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `19:00.no_return_service` | `2` |
| 3 | 19:30 | facts.json · `example.no_return_by_club_end.10.club_end` | `19:30` |
| 3 | 0校 | facts.json · `example.no_return_by_club_end.10.roundtrip_count` · `19:30.roundtrip` | `0` |
| 3 | 5校 | [既定比較JSON](../site/api/v1/default/001007_06.json) ＋ facts.json · `example.no_return_by_club_end.10.roundtrip_count` ＋ `example.no_return_by_club_end.10.no_return_count` · `19:30.return_only` | `5` |
| 3 | 3校 | [既定比較JSON](../site/api/v1/default/001007_06.json) ＋ facts.json · `example.no_return_by_club_end.10.no_return_count` · `19:30.missed_return` | `3` |
| 3 | 2校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `19:30.no_return_service` | `2` |
| 3 | 10校 | facts.json · `schools` | `10` |
| 4 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 4 | 18:00 | facts.json · `scope.policy.club_end` | `18:00` |
| 4 | 19:00 | facts.json · `example.no_return_by_club_end.8.club_end` | `19:00` |
| 5 | 10校 | facts.json · `schools` | `10` |
| 5 | 150m | facts.json · `scope.policy.home_alighting` | `selected stop_id and same-name poles within 150 m` |
| 5 | 1.3 | facts.json · `scope.policy.walk_factor` | `1.3` |
| 5 | 80m/分 | facts.json · `scope.policy.walk_speed_m_min` | `80` |
| 7 | 18:00 | facts.json · `scope.policy.club_end` | `18:00` |
| 7 | 18:52 | [SOURCES.md L46](SOURCES.md#maebashi-trip) | `18:52` |
| 7 | 19:00 | facts.json · `example.no_return_by_club_end.8.club_end` | `19:00` |
| 7 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 8 | 55件 | facts.json · `checks.tests_passed` | `55` |
| 8 | 55件 | facts.json · `checks.tests_total` | `55` |
| 8 | 401のりば | facts.json · `rows.stops` | `401` |
| 8 | 390px | facts.json · `checks.overflow_390_px` | `0` |
| 8 | 0 | facts.json · `checks.overflow_390_px` | `0` |
| 8 | 405ファイル | facts.json · `checks.api_files` | `405` |
| 9 | 19:00 | facts.json · `example.no_return_by_club_end.8.club_end` | `19:00` |
| 9 | 18:52 | [SOURCES.md L46](SOURCES.md#maebashi-trip) | `18:52` |
| 9 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 10 | sha256 | [SOURCES.md L52](SOURCES.md#pin-sha256-field) | `sha256` |
| 10 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 10 | 4割 | [SOURCES.md L41](SOURCES.md#gtfs-coverage) | `約4割` |
| 10 | 11頁 | [資料の参照先](index.html#access) | `11` |
| 11 | 4.0 | [SOURCES.md L42](SOURCES.md#cc-by-version) | `4.0` |
| 11 | f432a908283b | facts.json · `data_version.gtfs.sha256_prefix` | `f432a908283b` |
| 11 | 0f820e74848c | facts.json · `data_version.p29.sha256_prefix` | `0f820e74848c` |
| 11 | 2026-10-01 | facts.json · `feed_period.start` | `2026-10-01` |
| 11 | 2027-09-30 | facts.json · `feed_period.end` | `2027-09-30` |
| 11 | 2校 | [既定比較JSON](../site/api/v1/default/001007_06.json) · `18:00.roundtrip` | `2` |
| 11 | 19:30 | facts.json · `example.no_return_by_club_end.10.club_end` | `19:30` |
| 11 | 18:52 | [SOURCES.md L46](SOURCES.md#maebashi-trip) | `18:52` |
| 11 | 19:32 | [SOURCES.md L51](SOURCES.md#prefectural-maebashi-last-trip) | `19:32` |
| 11 | 001007_06 | facts.json · `scope.default_origin_stop_id` | `001007_06` |
| 11 | D110210000610 | facts.json · `example.school_id` | `D110210000610` |
| 11 | 2026-12-01 | facts.json · `scope.policy.date` | `2026-12-01` |
| 11 | 08:30 | facts.json · `scope.policy.school_start` | `08:30` |
| 11 | 19:00 | facts.json · `example.no_return_by_club_end.8.club_end` | `19:00` |
| 応募欄・作品概要 | 10校 | facts.json · `schools` | `10` |
| 応募欄・実用度 | 3,176件 | [SOURCES.md L10](SOURCES.md#maebashi-students) | `3,176件` |
| 応募欄・実用度 | 2025年 | [SOURCES.md L9](SOURCES.md#maebashi-year) | `2025年公表` |
| 応募欄・実用度 | 582件 | [SOURCES.md L12](SOURCES.md#maebashi-info) | `582件` |
| 応募欄・実用度 | 2026-12-01 | facts.json · `scope.policy.date` | `2026-12-01` |
| 応募欄・実用度 | 08:30 | facts.json · `scope.policy.school_start` | `08:30` |
| 応募欄・実用度 | 6 | [SOURCES.md L50](SOURCES.md#maebashi-north-origin) | `前橋駅北口 6番のりば` |
| 応募欄・実用度 | 18:00 | facts.json · `example.no_return_by_club_end.4.club_end` | `18:00` |
| 応募欄・実用度 | 10校 | facts.json · `schools` | `10` |
| 応募欄・実用度 | 2校 | facts.json · `example.no_return_by_club_end.4.roundtrip_count` | `2` |
| 応募欄・実用度 | 19:00 | facts.json · `example.no_return_by_club_end.8.club_end` | `19:00` |
| 応募欄・実用度 | 1校 | facts.json · `example.no_return_by_club_end.8.roundtrip_count` | `1` |
| 応募欄・実用度 | 19:30 | facts.json · `example.no_return_by_club_end.10.club_end` | `19:30` |
| 応募欄・実用度 | 0校 | facts.json · `example.no_return_by_club_end.10.roundtrip_count` | `0` |
| 応募欄・完成度 | 55件 | facts.json · `checks.tests_total` | `55` |
| 応募欄・完成度 | 55件 | facts.json · `checks.tests_passed` | `55` |
| 応募欄・完成度 | 401のりば | facts.json · `rows.stops` | `401` |
| 応募欄・完成度 | 2026-12-01 | facts.json · `scope.policy.date` | `2026-12-01` |
| 応募欄・完成度 | 08:30 | facts.json · `scope.policy.school_start` | `08:30` |
| 応募欄・完成度 | 18:00 | facts.json · `scope.policy.club_end` | `18:00` |
| 応募欄・完成度 | 390px | facts.json · `checks.overflow_390_px` | `0` |
| 応募欄・完成度 | 0 | facts.json · `checks.overflow_390_px` | `0` |

<!-- numbers:end -->

## 引用した収録画面

| 頁 | 収録画面 | 確認できる箇所 |
| --- | --- | --- |
| 1 | [デスクトップ・変更前](../submission/screens/1440-initial.png) | 既定条件の学校別の時刻線。 |
| 4 | [デスクトップ・変更前](../submission/screens/1440-initial.png)・[変更後](../submission/screens/1440-after-club-end.png) | 前橋市立前橋高校の「帰り便 18:52発」から「帰りの便なし」への変化。発車時刻の出典は [SOURCES.md の操作例](SOURCES.md#maebashi-trip)。 |
| 7 | [スマートフォン・変更後](../submission/screens/390-after-club-end.png) | 条件変更と変更後の時刻線。 |
