import { unzipSync, strFromU8 } from "fflate";
import { parseCsv } from "./csv.js";
import { parseTime } from "./time.js";
import type { CalendarDate, CalendarRow, Feed, FeedInfo, Route, Stop, StopTime, StopVisit, Trip } from "./types.js";

const WANTED = ["stops", "routes", "trips", "stop_times", "calendar", "calendar_dates", "feed_info"] as const;
type Wanted = (typeof WANTED)[number];

function num(s: string | undefined, dflt: number): number {
  if (s === undefined || s.trim() === "") return dflt;
  const v = Number(s);
  return Number.isFinite(v) ? v : dflt;
}
function numOrNull(s: string | undefined): number | null {
  if (s === undefined || s.trim() === "") return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}
function dateOrNull(s: string | undefined): string | null {
  const t = (s ?? "").trim();
  return /^\d{8}$/.test(t) ? t : null;
}

/** zip の中の必要な txt を名前（フォルダ抜き）で取る。 */
function extract(zipBytes: Uint8Array): Partial<Record<Wanted, string>> {
  const files = unzipSync(zipBytes, {
    filter: (f) => {
      const base = f.name.split("/").pop() ?? "";
      return WANTED.some((w) => base === `${w}.txt`);
    },
  });
  const out: Partial<Record<Wanted, string>> = {};
  for (const [name, bytes] of Object.entries(files)) {
    const base = (name.split("/").pop() ?? "").replace(/\.txt$/, "") as Wanted;
    if (out[base] === undefined) out[base] = strFromU8(bytes);
  }
  return out;
}

/**
 * GTFS(-JP) の zip を読み、型の付いた形にする。
 * stops・routes・trips・stop_times は必須。calendar と calendar_dates はどちらか一方でよい。feed_info は任意。
 */
export function loadFeed(zipBytes: Uint8Array | ArrayBuffer): Feed {
  const bytes = zipBytes instanceof Uint8Array ? zipBytes : new Uint8Array(zipBytes);
  const txt = extract(bytes);
  for (const req of ["stops", "routes", "trips", "stop_times"] as const) {
    if (txt[req] === undefined) throw new Error(`${req}.txt がありません`);
  }
  if (txt.calendar === undefined && txt.calendar_dates === undefined) {
    throw new Error("calendar.txt も calendar_dates.txt もありません");
  }
  const warnings: string[] = [];

  const stops = new Map<string, Stop>();
  for (const r of parseCsv(txt.stops!)) {
    if (!r.stop_id) continue;
    stops.set(r.stop_id, {
      stop_id: r.stop_id,
      stop_name: r.stop_name ?? "",
      stop_lat: numOrNull(r.stop_lat),
      stop_lon: numOrNull(r.stop_lon),
      location_type: num(r.location_type, 0),
      parent_station: r.parent_station ? r.parent_station : null,
    });
  }

  const routes = new Map<string, Route>();
  for (const r of parseCsv(txt.routes!)) {
    if (!r.route_id) continue;
    routes.set(r.route_id, {
      route_id: r.route_id,
      agency_id: r.agency_id ? r.agency_id : null,
      route_short_name: r.route_short_name ?? "",
      route_long_name: r.route_long_name ?? "",
      route_type: num(r.route_type, 3),
    });
  }

  const trips = new Map<string, Trip>();
  for (const r of parseCsv(txt.trips!)) {
    if (!r.trip_id) continue;
    trips.set(r.trip_id, {
      trip_id: r.trip_id,
      route_id: r.route_id ?? "",
      service_id: r.service_id ?? "",
      trip_headsign: r.trip_headsign ?? "",
      direction_id: numOrNull(r.direction_id),
    });
  }

  const stopTimesByTrip = new Map<string, StopTime[]>();
  let stopTimeCount = 0;
  let unknownTrip = 0;
  for (const r of parseCsv(txt.stop_times!)) {
    const tripId = r.trip_id ?? "";
    if (!trips.has(tripId)) {
      unknownTrip++;
      continue;
    }
    let arr = parseTime(r.arrival_time ?? "");
    let dep = parseTime(r.departure_time ?? "");
    if (arr === null) arr = dep;
    if (dep === null) dep = arr;
    const st: StopTime = {
      trip_id: tripId,
      stop_id: r.stop_id ?? "",
      stop_sequence: num(r.stop_sequence, 0),
      arrival_sec: arr,
      departure_sec: dep,
      pickup_type: num(r.pickup_type, 0),
      drop_off_type: num(r.drop_off_type, 0),
    };
    let list = stopTimesByTrip.get(tripId);
    if (!list) stopTimesByTrip.set(tripId, (list = []));
    list.push(st);
    stopTimeCount++;
  }
  if (unknownTrip > 0) warnings.push(`trips.txt に無い trip_id の stop_times を ${unknownTrip} 行とばした`);

  const visitsByStop = new Map<string, StopVisit[]>();
  for (const [tripId, list] of stopTimesByTrip) {
    list.sort((a, b) => a.stop_sequence - b.stop_sequence);
    list.forEach((st, index) => {
      let v = visitsByStop.get(st.stop_id);
      if (!v) visitsByStop.set(st.stop_id, (v = []));
      v.push({ trip_id: tripId, index });
    });
  }

  const calendar = new Map<string, CalendarRow>();
  if (txt.calendar !== undefined) {
    for (const r of parseCsv(txt.calendar)) {
      if (!r.service_id) continue;
      const start = dateOrNull(r.start_date);
      const end = dateOrNull(r.end_date);
      if (!start || !end) {
        warnings.push(`calendar の ${r.service_id} の期間が読めない`);
        continue;
      }
      calendar.set(r.service_id, {
        service_id: r.service_id,
        monday: r.monday === "1",
        tuesday: r.tuesday === "1",
        wednesday: r.wednesday === "1",
        thursday: r.thursday === "1",
        friday: r.friday === "1",
        saturday: r.saturday === "1",
        sunday: r.sunday === "1",
        start_date: start,
        end_date: end,
      });
    }
  }

  const calendarDates: CalendarDate[] = [];
  if (txt.calendar_dates !== undefined) {
    for (const r of parseCsv(txt.calendar_dates)) {
      const d = dateOrNull(r.date);
      const et = num(r.exception_type, 0);
      if (!r.service_id || !d || (et !== 1 && et !== 2)) continue;
      calendarDates.push({ service_id: r.service_id, date: d, exception_type: et });
    }
  }

  let feedInfo: FeedInfo | null = null;
  if (txt.feed_info !== undefined) {
    const r = parseCsv(txt.feed_info)[0];
    if (r) {
      feedInfo = {
        feed_publisher_name: r.feed_publisher_name ?? "",
        feed_lang: r.feed_lang ?? "",
        feed_start_date: dateOrNull(r.feed_start_date),
        feed_end_date: dateOrNull(r.feed_end_date),
        feed_version: r.feed_version ? r.feed_version : null,
      };
    }
  }

  return {
    stops,
    routes,
    trips,
    stopTimesByTrip,
    visitsByStop,
    calendar,
    calendarDates,
    feedInfo,
    counts: {
      stops: stops.size,
      routes: routes.size,
      trips: trips.size,
      stop_times: stopTimeCount,
      calendar: calendar.size,
      calendar_dates: calendarDates.length,
    },
    warnings,
  };
}

/** 停留所を通る便の索引を返す（乗り換えを足すときの足場）。 */
export function visitsAt(feed: Feed, stopId: string): readonly StopVisit[] {
  return feed.visitsByStop.get(stopId) ?? [];
}
