import { describe, expect, it } from "vitest";
import { zipSync, strToU8 } from "fflate";
import { loadFeed, parseCsv, parseTime, formatTime, visitsAt, normalizeDate } from "../../src/index.js";
import { miniFeed } from "../helpers.js";

describe("loadFeed", () => {
  const feed = miniFeed();

  it("件数を数える（停留所 6・路線 1・便 8・stop_times 34）", () => {
    expect(feed.counts).toEqual({ stops: 6, routes: 1, trips: 8, stop_times: 34, calendar: 2, calendar_dates: 3 });
  });

  it("BOM と引用符の付いた stops.txt を読む", () => {
    expect(feed.stops.get("A")).toEqual({
      stop_id: "A", stop_name: "駅前", stop_lat: 34.77, stop_lon: 136.13, location_type: 0, parent_station: null,
    });
  });

  it("24:00 を超える時刻を 0 時からの秒のまま持つ（25:10 = 90600 秒）", () => {
    const t8 = feed.stopTimesByTrip.get("T8")!;
    expect(t8.map((s) => s.arrival_sec)).toEqual([89400, 90000, 90600, 91200, 91800]);
  });

  it("空欄の pickup_type / drop_off_type は 0", () => {
    const t3 = feed.stopTimesByTrip.get("T3")!;
    expect(t3.every((s) => s.pickup_type === 0 && s.drop_off_type === 0)).toBe(true);
  });

  it("feed_info の版と有効期間を読む", () => {
    expect(feed.feedInfo).toEqual({
      feed_publisher_name: "試しバス", feed_lang: "ja",
      feed_start_date: "20260401", feed_end_date: "20270331", feed_version: "fixture-v1",
    });
  });

  it("停留所ごとの索引（乗り換えの足場）: B は 8 便すべてが通る", () => {
    expect(visitsAt(feed, "B").map((v) => v.trip_id).sort()).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8"]);
    const v = visitsAt(feed, "E")[0]!;
    expect(feed.stopTimesByTrip.get(v.trip_id)![v.index]!.stop_id).toBe("E");
  });

  it("stop_times を stop_sequence の順に並べ直す", () => {
    const z = zipSync({
      "stops.txt": strToU8("stop_id,stop_name\nX,x\nY,y\n"),
      "routes.txt": strToU8("route_id,route_type\nR,3\n"),
      "trips.txt": strToU8("route_id,service_id,trip_id\nR,S,TT\n"),
      "stop_times.txt": strToU8("trip_id,arrival_time,departure_time,stop_id,stop_sequence\r\nTT,08:10:00,08:10:00,Y,20\r\nTT,08:00:00,,X,10\r\n"),
      "calendar_dates.txt": strToU8("service_id,date,exception_type\nS,20261109,1\n"),
    });
    const f = loadFeed(z);
    expect(f.stopTimesByTrip.get("TT")!.map((s) => [s.stop_id, s.departure_sec])).toEqual([["X", 28800], ["Y", 29400]]);
    expect(f.feedInfo).toBeNull();
    expect(f.calendar.size).toBe(0);
  });

  it("必須のファイルが無ければ例外", () => {
    const z = zipSync({ "stops.txt": strToU8("stop_id\nA\n") });
    expect(() => loadFeed(z)).toThrow(/routes.txt/);
  });
});

describe("小さな道具", () => {
  it("parseCsv は \"\" の逃がしと引用符の中のカンマを読む", () => {
    expect(parseCsv('a,b\n"x,1","say ""hi"""\n')).toEqual([{ a: "x,1", b: 'say "hi"' }]);
  });
  it("parseTime / formatTime は 24 時超えを往復する", () => {
    expect(parseTime("25:10")).toBe(90600);
    expect(formatTime(90600)).toBe("25:10:00");
    expect(parseTime("")).toBeNull();
    expect(() => parseTime("7時")).toThrow();
  });
  it("normalizeDate は 2 つの形を受け、実在しない日を断る", () => {
    expect(normalizeDate("2026-11-09")).toBe("20261109");
    expect(normalizeDate("20261109")).toBe("20261109");
    expect(() => normalizeDate("2026-02-30")).toThrow();
  });
});
