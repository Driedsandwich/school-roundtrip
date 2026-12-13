/* Generated from src/compare.mjs and gtfs-core. MIT, DriedSandwich. */

// packages/transit-core/dist/time.js
function parseTime(s) {
  const t = s.trim();
  if (t === "")
    return null;
  const m = /^(\d{1,3}):(\d{2})(?::(\d{2}))?$/.exec(t);
  if (!m)
    throw new Error(`時刻の形が読めません: "${s}"`);
  const h = Number(m[1]);
  const mi = Number(m[2]);
  const se = m[3] ? Number(m[3]) : 0;
  if (mi > 59 || se > 59)
    throw new Error(`時刻の形が読めません: "${s}"`);
  return h * 3600 + mi * 60 + se;
}
function formatTime(sec) {
  const sign = sec < 0 ? "-" : "";
  const a = Math.abs(sec);
  const h = Math.floor(a / 3600);
  const m = Math.floor(a % 3600 / 60);
  const s = a % 60;
  return `${sign}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
function toSeconds(t) {
  if (typeof t === "number") {
    if (!Number.isFinite(t))
      throw new Error(`時刻が数ではありません: ${t}`);
    return Math.round(t);
  }
  const v = parseTime(t);
  if (v === null)
    throw new Error("時刻が空です");
  return v;
}
function normalizeDate(d) {
  const t = d.trim();
  const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(t);
  if (!m)
    throw new Error(`日付の形が読めません: "${d}"`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const da = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, da));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== da) {
    throw new Error(`実在しない日付です: "${d}"`);
  }
  return `${m[1]}${m[2]}${m[3]}`;
}
function isoDate(yyyymmdd) {
  return `${yyyymmdd.slice(0, 4)}-${yyyymmdd.slice(4, 6)}-${yyyymmdd.slice(6, 8)}`;
}
var WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
function weekdayOf(yyyymmdd) {
  const y = Number(yyyymmdd.slice(0, 4));
  const mo = Number(yyyymmdd.slice(4, 6));
  const da = Number(yyyymmdd.slice(6, 8));
  return WEEKDAYS[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()];
}

// packages/transit-core/dist/service.js
function servicesOn(feed, date) {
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
    evidence: { feed_version: feed.feedInfo?.feed_version ?? null }
  };
  if (!inPeriod) {
    return { ...base, status: "out_of_feed_period", service_ids: [], basis: [], removed_by_calendar_dates: [] };
  }
  const active = /* @__PURE__ */ new Map();
  for (const c of feed.calendar.values()) {
    if (d >= c.start_date && d <= c.end_date && c[wd])
      active.set(c.service_id, "calendar");
  }
  const removed = [];
  for (const cd of feed.calendarDates) {
    if (cd.date !== d)
      continue;
    if (cd.exception_type === 1) {
      if (!active.has(cd.service_id))
        active.set(cd.service_id, "calendar_dates_added");
    }
  }
  for (const cd of feed.calendarDates) {
    if (cd.date !== d || cd.exception_type !== 2)
      continue;
    if (active.delete(cd.service_id))
      removed.push(cd.service_id);
  }
  const ids = [...active.keys()].sort();
  return {
    ...base,
    status: ids.length > 0 ? "ok" : "no_service",
    service_ids: ids,
    basis: ids.map((id) => ({ service_id: id, by: active.get(id) })),
    removed_by_calendar_dates: [...new Set(removed)].sort()
  };
}

// packages/transit-core/dist/search.js
function tp(sec) {
  return { time: formatTime(sec), sec };
}
function normCandidates(list, label) {
  if (!Array.isArray(list) || list.length === 0)
    throw new Error(`${label} の停留所の候補が空です`);
  const seen = /* @__PURE__ */ new Map();
  for (const c of list) {
    const w = c.walk_min ?? 0;
    if (!Number.isFinite(w) || w < 0)
      throw new Error(`${label} の歩く分数が変です: ${c.stop_id}`);
    const prev = seen.get(c.stop_id);
    if (prev === void 0 || w < prev)
      seen.set(c.stop_id, w);
  }
  return [...seen.entries()].map(([stop_id, walk_min]) => ({ stop_id, walk_min }));
}
function better(query, a, b) {
  if (query.mode === "depart_after" && query.boarding_order && a.board.departure_sec !== b.board.departure_sec) {
    return query.boarding_order === "earliest_boarding" ? a.board.departure_sec < b.board.departure_sec : a.board.departure_sec > b.board.departure_sec;
  }
  if (query.mode === "arrive_by") {
    if (a.leave !== b.leave)
      return a.leave > b.leave;
    if (a.arrive !== b.arrive)
      return a.arrive < b.arrive;
  } else {
    if (a.arrive !== b.arrive)
      return a.arrive < b.arrive;
    if (a.leave !== b.leave)
      return a.leave > b.leave;
  }
  if (a.board.stop_sequence !== b.board.stop_sequence)
    return a.board.stop_sequence > b.board.stop_sequence;
  return a.alight.stop_sequence < b.alight.stop_sequence;
}
function directTrips(feed, query) {
  if (query.mode !== "arrive_by" && query.mode !== "depart_after") {
    throw new Error(`mode は "arrive_by" か "depart_after": ${String(query.mode)}`);
  }
  if (query.boarding_order !== void 0 && (query.mode !== "depart_after" || !["earliest_boarding", "latest_boarding"].includes(query.boarding_order))) {
    throw new Error("boarding_order は depart_after の乗車時刻順を指定します");
  }
  const d = normalizeDate(query.date);
  const t = toSeconds(query.time);
  const from = normCandidates(query.from, "乗る側");
  const to = normCandidates(query.to, "降りる側");
  const limit = query.limit !== void 0 && query.limit > 0 ? Math.floor(query.limit) : null;
  const svc = servicesOn(feed, d);
  const active = new Set(svc.service_ids);
  const toWalk = new Map(to.map((c) => [c.stop_id, c.walk_min]));
  const unknown = [...new Set([...from, ...to].map((c) => c.stop_id).filter((id) => !feed.stops.has(id)))].sort();
  const best = /* @__PURE__ */ new Map();
  let servedAnyTime = false;
  if (svc.status === "ok") {
    for (const f of from) {
      for (const v of feed.visitsByStop.get(f.stop_id) ?? []) {
        const trip = feed.trips.get(v.trip_id);
        if (!trip || !active.has(trip.service_id))
          continue;
        const sts = feed.stopTimesByTrip.get(v.trip_id);
        const b = sts[v.index];
        if (b.pickup_type === 1 || b.departure_sec === null)
          continue;
        for (let j = v.index + 1; j < sts.length; j++) {
          const a = sts[j];
          const wt = toWalk.get(a.stop_id);
          if (wt === void 0)
            continue;
          if (a.drop_off_type === 1 || a.arrival_sec === null)
            continue;
          if (a.stop_sequence <= b.stop_sequence)
            continue;
          servedAnyTime = true;
          const leave = b.departure_sec - Math.round(f.walk_min * 60);
          const arrive = a.arrival_sec + Math.round(wt * 60);
          const ok = query.mode === "arrive_by" ? arrive <= t : leave >= t;
          if (!ok)
            continue;
          const c = { board: b, alight: a, walkFrom: f.walk_min, walkTo: wt, leave, arrive };
          const cur = best.get(v.trip_id);
          if (!cur || better(query, c, cur))
            best.set(v.trip_id, c);
        }
      }
    }
  }
  let cands = [...best.entries()];
  cands.sort(([ia, a], [ib, b]) => {
    if (better(query, a, b))
      return -1;
    if (better(query, b, a))
      return 1;
    return ia < ib ? -1 : ia > ib ? 1 : 0;
  });
  if (limit !== null)
    cands = cands.slice(0, limit);
  const trips = cands.map(([tripId, c]) => {
    const trip = feed.trips.get(tripId);
    const route = feed.routes.get(trip.route_id);
    const stopName = (id) => feed.stops.get(id)?.stop_name ?? "";
    return {
      trip_id: tripId,
      service_id: trip.service_id,
      route: {
        route_id: trip.route_id,
        route_short_name: route?.route_short_name ?? "",
        route_long_name: route?.route_long_name ?? ""
      },
      trip_headsign: trip.trip_headsign,
      board: { stop_id: c.board.stop_id, stop_name: stopName(c.board.stop_id), stop_sequence: c.board.stop_sequence, ...tp(c.board.departure_sec) },
      alight: { stop_id: c.alight.stop_id, stop_name: stopName(c.alight.stop_id), stop_sequence: c.alight.stop_sequence, ...tp(c.alight.arrival_sec) },
      walk_from_min: c.walkFrom,
      walk_to_min: c.walkTo,
      leave_at: tp(c.leave),
      arrive_at: tp(c.arrive),
      ride_min: (c.alight.arrival_sec - c.board.departure_sec) / 60,
      total_min: (c.arrive - c.leave) / 60,
      wait_min: query.mode === "depart_after" ? (c.leave - t) / 60 : null,
      slack_min: query.mode === "arrive_by" ? (t - c.arrive) / 60 : null
    };
  });
  let reason2 = null;
  if (trips.length === 0) {
    if (svc.status === "out_of_feed_period")
      reason2 = "out_of_feed_period";
    else if (svc.status === "no_service")
      reason2 = "no_service_on_date";
    else if (!servedAnyTime)
      reason2 = "no_trip_serves_stops";
    else
      reason2 = "no_trip_matches_time";
  }
  return {
    query: {
      date: isoDate(d),
      mode: query.mode,
      time: tp(t),
      from,
      to,
      limit,
      ...query.boarding_order ? { boarding_order: query.boarding_order } : {}
    },
    found: trips.length > 0,
    reason: reason2,
    trips,
    evidence: {
      feed_version: feed.feedInfo?.feed_version ?? null,
      date: isoDate(d),
      service_day_status: svc.status,
      service_ids_active: svc.service_ids,
      trip_ids: trips.map((x) => x.trip_id),
      stop_ids: [...new Set(trips.flatMap((x) => [x.board.stop_id, x.alight.stop_id]))].sort(),
      service_ids_used: [...new Set(trips.map((x) => x.service_id))].sort(),
      unknown_stop_ids: unknown
    }
  };
}

// src/compare.mjs
var MODEL_VERSION = "1.0";
var HOME_RADIUS_M = 150;
var DEFAULTS = Object.freeze({
  stop_id: "001007_06",
  date: "2026-12-01",
  school_start: "08:30",
  club_end: "18:00",
  walk_factor: 1.3,
  walk_speed_m_min: 80
});
var WALK_LIMITS = Object.freeze({
  walk_factor: [1, 5],
  walk_speed_m_min: [10, 200]
});
var TIME_PATTERN = "^(?:[01]\\d|2[0-3]):[0-5]\\d$";
var REASONS = {
  out_of_feed_period: "指定日が時刻表の有効期間外です。",
  no_service_on_date: "指定日に有効な運行区分がありません。",
  no_trip_serves_stops: "指定日に、この停留所間を順に乗降できる直通便がありません。"
};
var METHODS = Object.freeze({
  mode: "direct_only",
  timezone: "Asia/Tokyo",
  walking: "haversine_m × walk_factor ÷ walk_speed_m_min, rounded to seconds",
  school_point: "P29 campus point; gate coordinates unconfirmed",
  home_boarding: "selected stop_id",
  home_alighting: "selected stop_id and same-name poles within 150 m",
  home_side_walk_min: 0,
  boarding_buffer_min: 0,
  return_extremes_by: "school-side boarding time"
});
function distanceM(latA, lonA, latB, lonB) {
  const rad = Math.PI / 180;
  const dLat = (latB - latA) * rad;
  const dLon = (lonB - lonA) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(latA * rad) * Math.cos(latB * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 63710088e-1 * Math.asin(Math.sqrt(Math.min(1, a)));
}
function createDataset(data) {
  const stops = new Map(data.stops.map((stop) => [stop.stop_id, stop]));
  const trips = new Map(data.timetable.trips.map((trip) => [trip.trip_id, trip]));
  const stopTimesByTrip = /* @__PURE__ */ new Map();
  const visitsByStop = /* @__PURE__ */ new Map();
  for (const [trip_id, rows] of data.timetable.stop_times) {
    const times = rows.map(([stop_id, stop_sequence, arrival_sec, departure_sec, pickup_type, drop_off_type]) => ({ trip_id, stop_id, stop_sequence, arrival_sec, departure_sec, pickup_type, drop_off_type }));
    stopTimesByTrip.set(trip_id, times);
    times.forEach((time, index) => {
      if (!visitsByStop.has(time.stop_id)) visitsByStop.set(time.stop_id, []);
      visitsByStop.get(time.stop_id).push({ trip_id, index });
    });
  }
  return {
    data,
    schools: new Map(data.schools.map((school) => [school.school_id, school])),
    feed: {
      stops,
      trips,
      stopTimesByTrip,
      visitsByStop,
      routes: new Map(data.timetable.routes.map((route) => [route.route_id, route])),
      calendar: new Map(data.timetable.calendar.map((row) => [row.service_id, row])),
      calendarDates: data.timetable.calendar_dates,
      feedInfo: data.timetable.feed_info
    }
  };
}
var unique = (values) => [...new Set(values)].sort();
var timePoint = (sec) => ({ time: formatTime(sec), sec });
var bounded = (key, value) => {
  const [min, max] = WALK_LIMITS[key];
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${key} は ${min}〜${max} の数値を指定してください。`);
  }
  return value;
};
function envelope(data, conditions, evidence, body) {
  return {
    schema_version: "1.0",
    model_version: MODEL_VERSION,
    data_version: data.data_version,
    sources: data.sources,
    conditions,
    evidence: { source_ids: data.sources.map((source) => source.id), ...evidence },
    ...body
  };
}
function findStops(dataset, name) {
  const query = name.normalize("NFKC").trim().toLocaleLowerCase("ja");
  return dataset.data.stops.filter((stop) => stop.stop_name.normalize("NFKC").toLocaleLowerCase("ja").includes(query));
}
function compactTrip(trip, endSec = null) {
  if (!trip) return null;
  const result = {
    trip_id: trip.trip_id,
    service_id: trip.service_id,
    route_id: trip.route.route_id,
    route_name: trip.route.route_long_name || trip.route.route_short_name || null,
    headsign: trip.trip_headsign || null,
    board: trip.board,
    alight: trip.alight,
    walk_sec: Math.round((endSec === null ? trip.walk_to_min : trip.walk_from_min) * 60)
  };
  if (endSec === null) {
    return { ...result, school_arrival: trip.arrive_at, slack_min: trip.slack_min };
  }
  const ready = endSec + result.walk_sec;
  return {
    ...result,
    ready_at_stop: timePoint(ready),
    wait_min: (trip.board.sec - ready) / 60,
    home_stop_arrival: trip.alight
  };
}
function reason(code, direction) {
  if (!code) return null;
  const text = direction === "outbound" ? "直通便はありますが、校地への参考徒歩を含めると始業までに着く便がありません。" : "直通便はありますが、部活終了から標柱への参考徒歩を含めると乗れる便がありません。";
  return { code, message_ja: REASONS[code] ?? text };
}
function calculateSchool(feed, school, conditions, day) {
  const { date, stop_id, school_start, club_end, walk_factor, walk_speed_m_min, return_stop_ids } = conditions;
  const schoolPoles = school.nearest_poles.map((pole) => ({
    stop_id: pole.stop_id,
    walk_min: pole.distance_m * walk_factor / walk_speed_m_min
  }));
  const out = directTrips(feed, {
    date,
    from: [{ stop_id }],
    to: schoolPoles,
    time: school_start,
    mode: "arrive_by",
    limit: 1
  });
  const back = {
    date,
    from: schoolPoles,
    to: return_stop_ids.map((stop_id2) => ({ stop_id: stop_id2 })),
    mode: "depart_after",
    time: club_end,
    limit: 1
  };
  const first = directTrips(feed, { ...back, boarding_order: "earliest_boarding" });
  const lastQuery = { ...back, boarding_order: "latest_boarding" };
  const last = first.found ? directTrips(feed, lastQuery) : first;
  const lastEarlier = first.reason === "no_trip_matches_time" ? directTrips(feed, { ...lastQuery, time: -86400 }).trips[0] : null;
  const end = toSeconds(club_end);
  const tripIds = unique([...out.trips, ...first.trips, ...last.trips, ...lastEarlier ? [lastEarlier] : []].map((trip) => trip.trip_id));
  return {
    school_id: school.school_id,
    school_name: school.school_name,
    outbound: { trip: compactTrip(out.trips[0]), reason: reason(out.reason, "outbound") },
    return: {
      first: compactTrip(first.trips[0], end),
      last: compactTrip(last.trips[0], end),
      reason: reason(first.reason, "return"),
      earlier_last: lastEarlier ? {
        trip_id: lastEarlier.trip_id,
        service_id: lastEarlier.service_id,
        route_id: lastEarlier.route.route_id,
        board: lastEarlier.board
      } : null
    },
    evidence: {
      school_id: school.school_id,
      outbound_stop_id: stop_id,
      return_stop_ids,
      school_poles: schoolPoles.map((pole) => ({
        stop_id: pole.stop_id,
        walk_sec: Math.round(pole.walk_min * 60)
      })),
      service_ids: day.service_ids,
      trip_ids: tripIds
    }
  };
}
function compareSchools(dataset, input = {}, schoolId = null) {
  const conditions = { ...DEFAULTS, ...input };
  conditions.date = isoDate(normalizeDate(conditions.date));
  for (const key of ["school_start", "club_end"]) {
    if (typeof conditions[key] !== "string" || !new RegExp(TIME_PATTERN).test(conditions[key])) {
      throw new RangeError("時刻は 00:00〜23:59 の HH:MM で指定してください。");
    }
  }
  if (conditions.school_start > conditions.club_end) throw new RangeError("部活終了は始業以降にしてください。");
  const { stop_id, date, school_start, club_end, walk_factor, walk_speed_m_min } = conditions;
  bounded("walk_factor", walk_factor);
  bounded("walk_speed_m_min", walk_speed_m_min);
  const home = dataset.feed.stops.get(stop_id);
  if (!home) throw new RangeError("出発する標柱のIDが見つかりません。");
  if (schoolId !== null && !dataset.schools.has(schoolId)) throw new RangeError("学校IDが見つかりません。");
  const query = {
    stop_id,
    date,
    school_start,
    club_end,
    walk_factor,
    walk_speed_m_min,
    return_stop_ids: home.return_stop_ids,
    ...METHODS
  };
  const day = servicesOn(dataset.feed, date);
  const schools = schoolId === null ? dataset.data.schools : [dataset.schools.get(schoolId)];
  const results = schools.map((school) => calculateSchool(dataset.feed, school, query, day));
  return envelope(dataset.data, query, {
    stop_ids: unique([stop_id, ...home.return_stop_ids, ...results.flatMap((s) => s.evidence.school_poles.map((p) => p.stop_id))]),
    school_ids: schools.map((s) => s.school_id),
    service_ids: day.service_ids
  }, {
    origin: { stop_id, stop_name: home.stop_name, description: home.description },
    service_day: day,
    results,
    summary: {
      school_count: results.length,
      outbound_count: day.in_feed_period ? results.filter((s) => s.outbound.trip).length : null,
      roundtrip_count: day.in_feed_period ? results.filter((s) => s.outbound.trip && s.return.first).length : null,
      no_return_count: day.in_feed_period ? results.filter((s) => !s.return.first).length : null
    }
  });
}
export {
  DEFAULTS,
  HOME_RADIUS_M,
  METHODS,
  MODEL_VERSION,
  TIME_PATTERN,
  WALK_LIMITS,
  compareSchools,
  createDataset,
  distanceM,
  envelope,
  findStops
};
