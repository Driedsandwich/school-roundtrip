import { describe, expect, it } from "vitest";
import { roundTrip } from "../../src/index.js";
import { miniFeed } from "../helpers.js";

const feed = miniFeed();
const base = { home: [{ stop_id: "A" }], school: [{ stop_id: "D" }] };

describe("roundTrip の 4 つの状態", () => {
  it("行きも帰りも成立（平日・08:00 始業・17:00 部活終わり）", () => {
    const r = roundTrip(feed, { ...base, date: "2026-11-09", arrive_by: "08:00", depart_after: "17:00" });
    expect(r.status).toBe("both");
    expect(r.status_ja).toBe("行きも帰りも成立");
    expect(r.outbound.trips.map((t) => t.trip_id)).toEqual(["T2", "T1"]);
    expect(r.return.trips.map((t) => t.trip_id)).toEqual(["T6", "T8"]);
    expect(r.evidence).toEqual({ feed_version: "fixture-v1", trip_ids: ["T2", "T1", "T6", "T8"], stop_ids: ["A", "D"], service_ids_used: ["WD"] });
    expect(JSON.parse(JSON.stringify(r))).toEqual(r);
  });

  it("行きだけ（部活の終わりが 25:00 で帰りの便が無い）", () => {
    const r = roundTrip(feed, { ...base, date: "2026-11-09", arrive_by: "08:00", depart_after: "25:00" });
    expect(r.status).toBe("outbound_only");
    expect(r.status_ja).toBe("行きだけ");
    expect(r.return.reason).toBe("no_trip_matches_time");
  });

  it("帰りだけ（07:00 始業に間に合う便が無い）", () => {
    const r = roundTrip(feed, { ...base, date: "2026-11-09", arrive_by: "07:00", depart_after: "17:00" });
    expect(r.status).toBe("return_only");
    expect(r.status_ja).toBe("帰りだけ");
    expect(r.outbound.reason).toBe("no_trip_matches_time");
  });

  it("どちらも無い（便の無い 2026-12-31）", () => {
    const r = roundTrip(feed, { ...base, date: "2026-12-31", arrive_by: "08:00", depart_after: "17:00" });
    expect(r.status).toBe("none");
    expect(r.status_ja).toBe("どちらも無い");
    expect(r.outbound.reason).toBe("no_service_on_date");
    expect(r.return.reason).toBe("no_service_on_date");
  });

  it("休日（11-14）は休日の便で成立し、帰りは 17:00 ちょうどの T7 を含む", () => {
    const r = roundTrip(feed, { ...base, date: "2026-11-14", arrive_by: "10:00", depart_after: "17:00" });
    expect(r.status).toBe("both");
    expect(r.outbound.trips.map((t) => t.trip_id)).toEqual(["T4"]);
    expect(r.return.trips.map((t) => t.trip_id)).toEqual(["T7"]);
    expect(r.evidence.service_ids_used).toEqual(["HD"]);
  });
});
