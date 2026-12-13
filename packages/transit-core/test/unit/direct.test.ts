import { describe, expect, it } from "vitest";
import { directTrips } from "../../src/index.js";
import type { DirectQuery } from "../../src/index.js";
import { miniFeed } from "../helpers.js";

const feed = miniFeed();
const MON = "2026-11-09";
const ids = (q: DirectQuery) => directTrips(feed, q).trips.map((t) => t.trip_id);

describe("directTrips: 着く条件（arrive_by）", () => {
  it("平日 A→D 08:30 まで: 遅く出られる順に T3, T2, T1", () => {
    expect(ids({ date: MON, from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:30" })).toEqual(["T3", "T2", "T1"]);
  });

  it("境目: ちょうど 08:00 に着く T2 は入り、07:59 なら入らない", () => {
    const r = directTrips(feed, { date: MON, from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:00" });
    expect(r.trips.map((t) => t.trip_id)).toEqual(["T2", "T1"]);
    expect(r.trips[0]!.slack_min).toBe(0);
    expect(r.trips[1]!.slack_min).toBe(30);
    expect(r.trips[0]!.wait_min).toBeNull();
    expect(ids({ date: MON, from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "07:59" })).toEqual(["T1"]);
  });

  it("歩きを含める: A まで 5 分・D から 10 分で 08:10 まで → T2 は 07:25 発 08:10 着", () => {
    const r = directTrips(feed, { date: MON, from: [{ stop_id: "A", walk_min: 5 }], to: [{ stop_id: "D", walk_min: 10 }], mode: "arrive_by", time: "08:10" });
    expect(r.trips.map((t) => t.trip_id)).toEqual(["T2", "T1"]);
    const t2 = r.trips[0]!;
    expect(t2.leave_at).toEqual({ time: "07:25:00", sec: 26700 });
    expect(t2.arrive_at).toEqual({ time: "08:10:00", sec: 29400 });
    expect(t2.board.time).toBe("07:30:00");
    expect(t2.alight.time).toBe("08:00:00");
    expect(t2.ride_min).toBe(30);
    expect(t2.total_min).toBe(45);
    expect(r.trips[1]!.slack_min).toBe(30);
  });

  it("乗れない停留所を避ける: B で乗れない T2 は B→D に出ない", () => {
    expect(ids({ date: MON, from: [{ stop_id: "B" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:30" })).toEqual(["T3", "T1"]);
  });

  it("候補が複数: A（0 分）と B（3 分）からは、便ごとに遅く出られる方で乗る", () => {
    const r = directTrips(feed, { date: MON, from: [{ stop_id: "A" }, { stop_id: "B", walk_min: 3 }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:30" });
    expect(r.trips.map((t) => [t.trip_id, t.board.stop_id, t.leave_at.time])).toEqual([
      ["T3", "B", "08:07:00"],
      ["T2", "A", "07:30:00"],
      ["T1", "B", "07:07:00"],
    ]);
  });

  it("休日（11-14）は休日の便 T4 だけ", () => {
    expect(ids({ date: "2026-11-14", from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "10:00" })).toEqual(["T4"]);
  });

  it("calendar_dates で WD を抜いた 11-03 は平日の便が出ず、08:30 までは訳 no_trip_matches_time", () => {
    const r = directTrips(feed, { date: "2026-11-03", from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:30" });
    expect(r.trips).toEqual([]);
    expect(r.reason).toBe("no_trip_matches_time");
    expect(ids({ date: "2026-11-03", from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "10:00" })).toEqual(["T4"]);
  });

  it("limit で数を絞る", () => {
    expect(ids({ date: MON, from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:30", limit: 1 })).toEqual(["T3"]);
  });
});

describe("directTrips: 出る条件（depart_after）", () => {
  it("乗車時刻順は同じ便で複数の標柱に乗れる場合も最初と最後を選ぶ", () => {
    const query = {
      date: MON, from: [{ stop_id: "D" }, { stop_id: "C", walk_min: 5 }],
      to: [{ stop_id: "A" }], mode: "depart_after", time: "16:00", limit: 1,
    } as const;
    const base = { ...query, from: [...query.from], to: [...query.to] };
    expect(directTrips(feed, base).trips[0]?.board.stop_id).toBe("C");
    const first = directTrips(feed, { ...base, boarding_order: "earliest_boarding" }).trips[0];
    expect([first?.trip_id, first?.board.stop_id]).toEqual(["T5", "D"]);
    const missed = directTrips(feed, {
      ...base, boarding_order: "earliest_boarding", time: "16:01",
    }).trips[0];
    expect([missed?.trip_id, missed?.board.stop_id]).toEqual(["T5", "C"]);
    const last = directTrips(feed, { ...base, boarding_order: "latest_boarding" }).trips[0];
    expect([last?.trip_id, last?.board.stop_id]).toEqual(["T8", "C"]);
  });

  it("境目: 平日 D→A 16:00 以降は、ちょうど 16:00 の T5 を含め早く着く順に T5, T6, T8", () => {
    const r = directTrips(feed, { date: MON, from: [{ stop_id: "D" }], to: [{ stop_id: "A" }], mode: "depart_after", time: "16:00" });
    expect(r.trips.map((t) => t.trip_id)).toEqual(["T5", "T6", "T8"]);
    expect(r.trips.map((t) => t.wait_min)).toEqual([0, 90, 530]);
    expect(r.trips[0]!.slack_min).toBeNull();
    expect(ids({ date: MON, from: [{ stop_id: "D" }], to: [{ stop_id: "A" }], mode: "depart_after", time: "16:01" })).toEqual(["T6", "T8"]);
  });

  it("24:00 を超える便: 24:00 以降の T8 は 24:50 発 25:20 着", () => {
    const r = directTrips(feed, { date: MON, from: [{ stop_id: "D" }], to: [{ stop_id: "A" }], mode: "depart_after", time: "24:00" });
    expect(r.trips.map((t) => t.trip_id)).toEqual(["T8"]);
    expect(r.trips[0]!.board).toEqual({ stop_id: "D", stop_name: "高校前", stop_sequence: 1, time: "24:50:00", sec: 89400 });
    expect(r.trips[0]!.arrive_at).toEqual({ time: "25:20:00", sec: 91200 });
  });

  it("降りられない停留所を避ける: T6 は C で降りられないので D→C 15:00 以降は T5 と T8（T6 は出ない）", () => {
    expect(ids({ date: MON, from: [{ stop_id: "D" }], to: [{ stop_id: "C" }], mode: "depart_after", time: "15:00" })).toEqual(["T5", "T8"]);
    expect(ids({ date: MON, from: [{ stop_id: "D" }], to: [{ stop_id: "C" }], mode: "depart_after", time: "17:00" })).toEqual(["T8"]);
  });

  it("逆向きを使わない: E→A は T5 が A の後に E を通るので no_trip_serves_stops、A→E は T5", () => {
    const r = directTrips(feed, { date: MON, from: [{ stop_id: "E" }], to: [{ stop_id: "A" }], mode: "depart_after", time: "00:00" });
    expect(r.trips).toEqual([]);
    expect(r.reason).toBe("no_trip_serves_stops");
    expect(ids({ date: MON, from: [{ stop_id: "A" }], to: [{ stop_id: "E" }], mode: "depart_after", time: "16:00" })).toEqual(["T5"]);
  });

  it("朝の便を逆に使わない: 平日 D→A 09:00 までは便が無い（no_trip_matches_time）", () => {
    const r = directTrips(feed, { date: MON, from: [{ stop_id: "D" }], to: [{ stop_id: "A" }], mode: "arrive_by", time: "09:00" });
    expect(r.trips).toEqual([]);
    expect(r.reason).toBe("no_trip_matches_time");
  });
});

describe("directTrips: 便が無いときの訳と根拠", () => {
  it("期間外の日は out_of_feed_period", () => {
    const r = directTrips(feed, { date: "2027-04-01", from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:30" });
    expect(r.found).toBe(false);
    expect(r.reason).toBe("out_of_feed_period");
  });

  it("その日に便が無い（2026-12-31）は no_service_on_date", () => {
    const r = directTrips(feed, { date: "2026-12-31", from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:30" });
    expect(r.reason).toBe("no_service_on_date");
  });

  it("候補の停留所を通る便が無い（乗れない F から・知らない停留所）は no_trip_serves_stops", () => {
    const r1 = directTrips(feed, { date: MON, from: [{ stop_id: "F" }], to: [{ stop_id: "A" }], mode: "depart_after", time: "00:00" });
    expect(r1.reason).toBe("no_trip_serves_stops");
    const r2 = directTrips(feed, { date: MON, from: [{ stop_id: "ZZZ" }], to: [{ stop_id: "A" }], mode: "depart_after", time: "00:00" });
    expect(r2.reason).toBe("no_trip_serves_stops");
    expect(r2.evidence.unknown_stop_ids).toEqual(["ZZZ"]);
  });

  it("根拠に trip_id・stop_id・service_id・feed_version を含め、JSON にそのまま出せる", () => {
    const r = directTrips(feed, { date: MON, from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:00" });
    expect(r.evidence).toEqual({
      feed_version: "fixture-v1",
      date: "2026-11-09",
      service_day_status: "ok",
      service_ids_active: ["WD"],
      trip_ids: ["T2", "T1"],
      stop_ids: ["A", "D"],
      service_ids_used: ["WD"],
      unknown_stop_ids: [],
    });
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });

  it("入力の誤りは例外（mode が変・候補が空）", () => {
    expect(() => directTrips(feed, { date: MON, from: [{ stop_id: "A" }], to: [{ stop_id: "D" }], mode: "soon" as never, time: "08:00" })).toThrow();
    expect(() => directTrips(feed, { date: MON, from: [], to: [{ stop_id: "D" }], mode: "arrive_by", time: "08:00" })).toThrow();
  });
});
