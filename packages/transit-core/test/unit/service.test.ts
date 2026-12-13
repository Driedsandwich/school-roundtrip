import { describe, expect, it } from "vitest";
import { servicesOn } from "../../src/index.js";
import { miniFeed } from "../helpers.js";

const feed = miniFeed();

describe("servicesOn", () => {
  it("平日（2026-11-09 月）は WD だけ", () => {
    const r = servicesOn(feed, "2026-11-09");
    expect(r.status).toBe("ok");
    expect(r.weekday).toBe("monday");
    expect(r.service_ids).toEqual(["WD"]);
    expect(r.basis).toEqual([{ service_id: "WD", by: "calendar" }]);
  });

  it("休日（2026-11-14 土・2026-11-15 日）は HD だけ", () => {
    expect(servicesOn(feed, "2026-11-14").service_ids).toEqual(["HD"]);
    expect(servicesOn(feed, "20261115").service_ids).toEqual(["HD"]);
  });

  it("calendar_dates で抜いた日（11-03 の WD）は走らず、足した日（11-03 の HD）は走る", () => {
    const r = servicesOn(feed, "2026-11-03");
    expect(r.weekday).toBe("tuesday");
    expect(r.service_ids).toEqual(["HD"]);
    expect(r.basis).toEqual([{ service_id: "HD", by: "calendar_dates_added" }]);
    expect(r.removed_by_calendar_dates).toEqual(["WD"]);
  });

  it("抜いた結果どれも走らない日（2026-12-31）は no_service", () => {
    const r = servicesOn(feed, "2026-12-31");
    expect(r.status).toBe("no_service");
    expect(r.service_ids).toEqual([]);
  });

  it("feed_info の期間の外の日（2027-04-01・2026-03-31）は out_of_feed_period", () => {
    for (const d of ["2027-04-01", "2026-03-31"]) {
      const r = servicesOn(feed, d);
      expect(r.status).toBe("out_of_feed_period");
      expect(r.in_feed_period).toBe(false);
      expect(r.service_ids).toEqual([]);
      expect(r.feed_period).toEqual({ start: "2026-04-01", end: "2027-03-31" });
    }
  });

  it("期間の端の日（2027-03-31 水）は期間内", () => {
    const r = servicesOn(feed, "2027-03-31");
    expect(r.status).toBe("ok");
    expect(r.service_ids).toEqual(["WD"]);
    expect(r.evidence.feed_version).toBe("fixture-v1");
  });
});
