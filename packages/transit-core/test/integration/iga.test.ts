/**
 * 伊賀の 2 つのデータでの読み込みと、平日の 3 つの問い。
 * data/igacity.zip・data/sancoiga.zip が無ければ（scripts/fetch-data.sh で取る）この試験はとばす。
 * 結果は test/integration/output/iga-results.json に書き出す（README に貼る物の元）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadFeed, roundTrip, servicesOn } from "../../src/index.js";
import type { RoundTripQuery } from "../../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const paths = { igacity: join(root, "data", "igacity.zip"), sancoiga: join(root, "data", "sancoiga.zip") };
const have = existsSync(paths.igacity) && existsSync(paths.sancoiga);
const DATE = "2026-11-11"; // 水曜

const QUERIES: { name: string; feed: keyof typeof paths; q: RoundTripQuery }[] = [
  {
    name: "伊賀市 行政バス: 上野市駅 ↔ 白鳳高校前（08:30 始業・17:00 部活終わり）",
    feed: "igacity",
    q: { date: DATE, home: [{ stop_id: "1001_01" }], school: [{ stop_id: "1048_01" }, { stop_id: "1048_02" }], arrive_by: "08:30", depart_after: "17:00" },
  },
  {
    name: "三重交通 伊賀: 名張駅東口（2 つののりば・歩き 5 分）↔ 名張青峰高校前（08:30 始業・17:00 部活終わり）",
    feed: "sancoiga",
    q: { date: DATE, home: [{ stop_id: "5803_1", walk_min: 5 }, { stop_id: "5803_2", walk_min: 5 }], school: [{ stop_id: "5620_1" }, { stop_id: "5620_2" }], arrive_by: "08:30", depart_after: "17:00" },
  },
  {
    name: "伊賀市 行政バス: 青山町駅前 ↔ 青山複合施設アオーネ（08:30 始業・17:00 部活終わり）",
    feed: "igacity",
    q: { date: DATE, home: [{ stop_id: "6001_01" }], school: [{ stop_id: "6074_01" }], arrive_by: "08:30", depart_after: "17:00" },
  },
];

describe.skipIf(!have)("伊賀の 2 つのデータ", () => {
  const feeds = have ? { igacity: loadFeed(readFileSync(paths.igacity)), sancoiga: loadFeed(readFileSync(paths.sancoiga)) } : null;

  it("読み込みが通り、件数が 0 でない", () => {
    for (const [name, f] of Object.entries(feeds!)) {
      console.log(name, JSON.stringify(f.counts), f.feedInfo?.feed_version);
      expect(f.counts.stops).toBeGreaterThan(0);
      expect(f.counts.trips).toBeGreaterThan(0);
      expect(f.counts.stop_times).toBeGreaterThan(0);
      expect(f.warnings).toEqual([]);
    }
  });

  it("平日の 3 つの問いを流し、結果を書き出す", () => {
    const out = {
      date: DATE,
      feeds: Object.fromEntries(Object.entries(feeds!).map(([n, f]) => [n, { counts: f.counts, feed_version: f.feedInfo?.feed_version ?? null, services_on_date: servicesOn(f, DATE).service_ids }])),
      queries: QUERIES.map(({ name, feed, q }) => {
        const f = feeds![feed];
        for (const c of [...q.home, ...q.school]) expect(f.stops.has(c.stop_id)).toBe(true);
        const r = roundTrip(f, q);
        expect(JSON.parse(JSON.stringify(r))).toEqual(r);
        return { name, feed, query: q, result: r };
      }),
    };
    const dir = join(root, "test", "integration", "output");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "iga-results.json"), JSON.stringify(out, null, 2) + "\n");
  });
});
