import { isoDate, normalizeDate, weekdayOf } from "./time.js";
import type { Feed, ServicesOnResult } from "./types.js";

/**
 * その日（運行日）に走る service_id の集まり。
 * calendar の曜日と期間で決め、calendar_dates の 1（足す）と 2（抜く）で直す。
 * feed_info の有効期間の外の日は status "out_of_feed_period" で、service_ids は空。
 */
export function servicesOn(feed: Feed, date: string): ServicesOnResult {
  const d = normalizeDate(date);
  const wd = weekdayOf(d);
  const start = feed.feedInfo?.feed_start_date ?? null;
  const end = feed.feedInfo?.feed_end_date ?? null;
  const inPeriod = (start === null || d >= start) && (end === null || d <= end);
  const base = {
    date: isoDate(d),
    weekday: wd,
    in_feed_period: inPeriod,
    feed_period: { start: start ? isoDate(start) : null, end: end ? isoDate(end) : null },
    evidence: { feed_version: feed.feedInfo?.feed_version ?? null },
  };
  if (!inPeriod) {
    return { ...base, status: "out_of_feed_period", service_ids: [], basis: [], removed_by_calendar_dates: [] };
  }
  const active = new Map<string, "calendar" | "calendar_dates_added">();
  for (const c of feed.calendar.values()) {
    if (d >= c.start_date && d <= c.end_date && c[wd]) active.set(c.service_id, "calendar");
  }
  const removed: string[] = [];
  for (const cd of feed.calendarDates) {
    if (cd.date !== d) continue;
    if (cd.exception_type === 1) {
      if (!active.has(cd.service_id)) active.set(cd.service_id, "calendar_dates_added");
    }
  }
  for (const cd of feed.calendarDates) {
    if (cd.date !== d || cd.exception_type !== 2) continue;
    if (active.delete(cd.service_id)) removed.push(cd.service_id);
  }
  const ids = [...active.keys()].sort();
  return {
    ...base,
    status: ids.length > 0 ? "ok" : "no_service",
    service_ids: ids,
    basis: ids.map((id) => ({ service_id: id, by: active.get(id)! })),
    removed_by_calendar_dates: [...new Set(removed)].sort(),
  };
}
