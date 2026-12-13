import { servicesOn } from "./service.js";
import { formatTime, isoDate, normalizeDate, toSeconds } from "./time.js";
import type {
  DirectQuery,
  DirectTripResult,
  DirectTripsResult,
  Feed,
  NoResultReason,
  RoundTripQuery,
  RoundTripResult,
  RoundTripStatus,
  StopCandidate,
  StopTime,
  TimePoint,
} from "./types.js";

function tp(sec: number): TimePoint {
  return { time: formatTime(sec), sec };
}

function normCandidates(list: StopCandidate[], label: string): { stop_id: string; walk_min: number }[] {
  if (!Array.isArray(list) || list.length === 0) throw new Error(`${label} の停留所の候補が空です`);
  const seen = new Map<string, number>();
  for (const c of list) {
    const w = c.walk_min ?? 0;
    if (!Number.isFinite(w) || w < 0) throw new Error(`${label} の歩く分数が変です: ${c.stop_id}`);
    const prev = seen.get(c.stop_id);
    // 同じ停留所が 2 度あれば、歩きの短い方を使う
    if (prev === undefined || w < prev) seen.set(c.stop_id, w);
  }
  return [...seen.entries()].map(([stop_id, walk_min]) => ({ stop_id, walk_min }));
}

interface Cand {
  board: StopTime;
  alight: StopTime;
  walkFrom: number; // 分
  walkTo: number; // 分
  leave: number; // 秒
  arrive: number; // 秒
}

function better(query: DirectQuery, a: Cand, b: Cand): boolean {
  // a が b より良いか
  if (query.mode === "depart_after" && query.boarding_order &&
      a.board.departure_sec !== b.board.departure_sec) {
    return query.boarding_order === "earliest_boarding"
      ? a.board.departure_sec! < b.board.departure_sec!
      : a.board.departure_sec! > b.board.departure_sec!;
  }
  if (query.mode === "arrive_by") {
    if (a.leave !== b.leave) return a.leave > b.leave;
    if (a.arrive !== b.arrive) return a.arrive < b.arrive;
  } else {
    if (a.arrive !== b.arrive) return a.arrive < b.arrive;
    if (a.leave !== b.leave) return a.leave > b.leave;
  }
  if (a.board.stop_sequence !== b.board.stop_sequence) return a.board.stop_sequence > b.board.stop_sequence;
  return a.alight.stop_sequence < b.alight.stop_sequence;
}

/**
 * 乗り換えなしの便を探す。
 * - mode "arrive_by": 歩きを含めて time までに着く便を、遅く出られる順に。
 * - mode "depart_after": 歩き出しが time 以降の便を、早く着く順に。boarding_order があれば乗車時刻順に。
 * どちらも、ちょうどの時刻を含む。1 つの便につき、いちばん良い乗る・降りるの組を 1 件だけ出す。
 * pickup_type=1 の停留所では乗らず、drop_off_type=1 の停留所では降りない。同じ便で、乗る停留所より前の停留所では降りない。
 * 見つからなければ trips は空で、reason に訳を入れる。
 */
export function directTrips(feed: Feed, query: DirectQuery): DirectTripsResult {
  if (query.mode !== "arrive_by" && query.mode !== "depart_after") {
    throw new Error(`mode は "arrive_by" か "depart_after": ${String(query.mode)}`);
  }
  if (query.boarding_order !== undefined &&
      (query.mode !== "depart_after" ||
       !["earliest_boarding", "latest_boarding"].includes(query.boarding_order))) {
    throw new Error("boarding_order は depart_after の乗車時刻順を指定します");
  }
  const d = normalizeDate(query.date);
  const t = toSeconds(query.time);
  const from = normCandidates(query.from, "乗る側");
  const to = normCandidates(query.to, "降りる側");
  const limit = query.limit !== undefined && query.limit > 0 ? Math.floor(query.limit) : null;
  const svc = servicesOn(feed, d);
  const active = new Set(svc.service_ids);
  const toWalk = new Map(to.map((c) => [c.stop_id, c.walk_min]));
  const unknown = [...new Set([...from, ...to].map((c) => c.stop_id).filter((id) => !feed.stops.has(id)))].sort();

  const best = new Map<string, Cand>();
  let servedAnyTime = false;
  if (svc.status === "ok") {
    for (const f of from) {
      for (const v of feed.visitsByStop.get(f.stop_id) ?? []) {
        const trip = feed.trips.get(v.trip_id);
        if (!trip || !active.has(trip.service_id)) continue;
        const sts = feed.stopTimesByTrip.get(v.trip_id)!;
        const b = sts[v.index]!;
        if (b.pickup_type === 1 || b.departure_sec === null) continue;
        for (let j = v.index + 1; j < sts.length; j++) {
          const a = sts[j]!;
          const wt = toWalk.get(a.stop_id);
          if (wt === undefined) continue;
          if (a.drop_off_type === 1 || a.arrival_sec === null) continue;
          if (a.stop_sequence <= b.stop_sequence) continue;
          servedAnyTime = true;
          const leave = b.departure_sec - Math.round(f.walk_min * 60);
          const arrive = a.arrival_sec + Math.round(wt * 60);
          const ok = query.mode === "arrive_by" ? arrive <= t : leave >= t;
          if (!ok) continue;
          const c: Cand = { board: b, alight: a, walkFrom: f.walk_min, walkTo: wt, leave, arrive };
          const cur = best.get(v.trip_id);
          if (!cur || better(query, c, cur)) best.set(v.trip_id, c);
        }
      }
    }
  }

  let cands = [...best.entries()];
  cands.sort(([ia, a], [ib, b]) => {
    if (better(query, a, b)) return -1;
    if (better(query, b, a)) return 1;
    return ia < ib ? -1 : ia > ib ? 1 : 0;
  });
  if (limit !== null) cands = cands.slice(0, limit);

  const trips: DirectTripResult[] = cands.map(([tripId, c]) => {
    const trip = feed.trips.get(tripId)!;
    const route = feed.routes.get(trip.route_id);
    const stopName = (id: string) => feed.stops.get(id)?.stop_name ?? "";
    return {
      trip_id: tripId,
      service_id: trip.service_id,
      route: {
        route_id: trip.route_id,
        route_short_name: route?.route_short_name ?? "",
        route_long_name: route?.route_long_name ?? "",
      },
      trip_headsign: trip.trip_headsign,
      board: { stop_id: c.board.stop_id, stop_name: stopName(c.board.stop_id), stop_sequence: c.board.stop_sequence, ...tp(c.board.departure_sec!) },
      alight: { stop_id: c.alight.stop_id, stop_name: stopName(c.alight.stop_id), stop_sequence: c.alight.stop_sequence, ...tp(c.alight.arrival_sec!) },
      walk_from_min: c.walkFrom,
      walk_to_min: c.walkTo,
      leave_at: tp(c.leave),
      arrive_at: tp(c.arrive),
      ride_min: (c.alight.arrival_sec! - c.board.departure_sec!) / 60,
      total_min: (c.arrive - c.leave) / 60,
      wait_min: query.mode === "depart_after" ? (c.leave - t) / 60 : null,
      slack_min: query.mode === "arrive_by" ? (t - c.arrive) / 60 : null,
    };
  });

  let reason: NoResultReason | null = null;
  if (trips.length === 0) {
    if (svc.status === "out_of_feed_period") reason = "out_of_feed_period";
    else if (svc.status === "no_service") reason = "no_service_on_date";
    else if (!servedAnyTime) reason = "no_trip_serves_stops";
    else reason = "no_trip_matches_time";
  }

  return {
    query: { date: isoDate(d), mode: query.mode, time: tp(t), from, to, limit,
      ...(query.boarding_order ? { boarding_order: query.boarding_order } : {}) },
    found: trips.length > 0,
    reason,
    trips,
    evidence: {
      feed_version: feed.feedInfo?.feed_version ?? null,
      date: isoDate(d),
      service_day_status: svc.status,
      service_ids_active: svc.service_ids,
      trip_ids: trips.map((x) => x.trip_id),
      stop_ids: [...new Set(trips.flatMap((x) => [x.board.stop_id, x.alight.stop_id]))].sort(),
      service_ids_used: [...new Set(trips.map((x) => x.service_id))].sort(),
      unknown_stop_ids: unknown,
    },
  };
}

const STATUS_JA = {
  both: "行きも帰りも成立",
  outbound_only: "行きだけ",
  return_only: "帰りだけ",
  none: "どちらも無い",
} as const;

/**
 * 行き（家 → 学校、arrive_by までに着く）と帰り（学校 → 家、depart_after より後に出る）を 1 回で調べる。
 */
export function roundTrip(feed: Feed, query: RoundTripQuery): RoundTripResult {
  const outbound = directTrips(feed, {
    date: query.date,
    from: query.home,
    to: query.school,
    mode: "arrive_by",
    time: query.arrive_by,
    ...(query.limit !== undefined ? { limit: query.limit } : {}),
  });
  const ret = directTrips(feed, {
    date: query.date,
    from: query.school,
    to: query.home,
    mode: "depart_after",
    time: query.depart_after,
    ...(query.limit !== undefined ? { limit: query.limit } : {}),
  });
  const status: RoundTripStatus =
    outbound.found && ret.found ? "both" : outbound.found ? "outbound_only" : ret.found ? "return_only" : "none";
  return {
    date: outbound.query.date,
    status,
    status_ja: STATUS_JA[status],
    outbound,
    return: ret,
    evidence: {
      feed_version: feed.feedInfo?.feed_version ?? null,
      trip_ids: [...outbound.evidence.trip_ids, ...ret.evidence.trip_ids],
      stop_ids: [...new Set([...outbound.evidence.stop_ids, ...ret.evidence.stop_ids])].sort(),
      service_ids_used: [...new Set([...outbound.evidence.service_ids_used, ...ret.evidence.service_ids_used])].sort(),
    },
  };
}
