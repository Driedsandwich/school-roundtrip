import { directTrips } from '../packages/transit-core/dist/search.js';
import { servicesOn } from '../packages/transit-core/dist/service.js';
import { formatTime, isoDate, normalizeDate, toSeconds } from '../packages/transit-core/dist/time.js';

export const MODEL_VERSION = '1.0';
export const HOME_RADIUS_M = 150;
export const DEFAULTS = Object.freeze({
  stop_id: '001007_06',
  date: '2026-12-01',
  school_start: '08:30',
  club_end: '18:00',
  walk_factor: 1.3,
  walk_speed_m_min: 80,
});
export const WALK_LIMITS = Object.freeze({
  walk_factor: [1, 5],
  walk_speed_m_min: [10, 200],
});
export const TIME_PATTERN = '^(?:[01]\\d|2[0-3]):[0-5]\\d$';

const REASONS = {
  out_of_feed_period: '指定日が時刻表の有効期間外です。',
  no_service_on_date: '指定日に有効な運行区分がありません。',
  no_trip_serves_stops: '指定日に、この停留所間を順に乗降できる直通便がありません。',
};
export const METHODS = Object.freeze({
  mode: 'direct_only',
  timezone: 'Asia/Tokyo',
  walking: 'haversine_m × walk_factor ÷ walk_speed_m_min, rounded to seconds',
  school_point: 'P29 campus point; gate coordinates unconfirmed',
  home_boarding: 'selected stop_id',
  home_alighting: 'selected stop_id and same-name poles within 150 m',
  home_side_walk_min: 0,
  boarding_buffer_min: 0,
  return_extremes_by: 'school-side boarding time',
});

export function distanceM(latA, lonA, latB, lonB) {
  const rad = Math.PI / 180;
  const dLat = (latB - latA) * rad;
  const dLon = (lonB - lonA) * rad;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(latA * rad) * Math.cos(latB * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function createDataset(data) {
  const stops = new Map(data.stops.map(stop => [stop.stop_id, stop]));
  const trips = new Map(data.timetable.trips.map(trip => [trip.trip_id, trip]));
  const stopTimesByTrip = new Map();
  const visitsByStop = new Map();
  for (const [trip_id, rows] of data.timetable.stop_times) {
    const times = rows.map(([stop_id, stop_sequence, arrival_sec, departure_sec, pickup_type, drop_off_type]) =>
      ({ trip_id, stop_id, stop_sequence, arrival_sec, departure_sec, pickup_type, drop_off_type }));
    stopTimesByTrip.set(trip_id, times);
    times.forEach((time, index) => {
      if (!visitsByStop.has(time.stop_id)) visitsByStop.set(time.stop_id, []);
      visitsByStop.get(time.stop_id).push({ trip_id, index });
    });
  }
  return {
    data,
    schools: new Map(data.schools.map(school => [school.school_id, school])),
    feed: {
      stops, trips, stopTimesByTrip, visitsByStop,
      routes: new Map(data.timetable.routes.map(route => [route.route_id, route])),
      calendar: new Map(data.timetable.calendar.map(row => [row.service_id, row])),
      calendarDates: data.timetable.calendar_dates,
      feedInfo: data.timetable.feed_info,
    },
  };
}

const unique = values => [...new Set(values)].sort();
const timePoint = sec => ({ time: formatTime(sec), sec });
const bounded = (key, value) => {
  const [min, max] = WALK_LIMITS[key];
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${key} は ${min}〜${max} の数値を指定してください。`);
  }
  return value;
};

export function envelope(data, conditions, evidence, body) {
  return {
    schema_version: '1.0',
    model_version: MODEL_VERSION,
    data_version: data.data_version,
    sources: data.sources,
    conditions,
    evidence: { source_ids: data.sources.map(source => source.id), ...evidence },
    ...body,
  };
}

export function findStops(dataset, name) {
  const query = name.normalize('NFKC').trim().toLocaleLowerCase('ja');
  return dataset.data.stops.filter(stop => stop.stop_name.normalize('NFKC').toLocaleLowerCase('ja').includes(query));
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
    walk_sec: Math.round((endSec === null ? trip.walk_to_min : trip.walk_from_min) * 60),
  };
  if (endSec === null) {
    return { ...result, school_arrival: trip.arrive_at, slack_min: trip.slack_min };
  }
  const ready = endSec + result.walk_sec;
  return {
    ...result,
    ready_at_stop: timePoint(ready),
    wait_min: (trip.board.sec - ready) / 60,
    home_stop_arrival: trip.alight,
  };
}

function reason(code, direction) {
  if (!code) return null;
  const text = direction === 'outbound'
    ? '直通便はありますが、校地への参考徒歩を含めると始業までに着く便がありません。'
    : '直通便はありますが、部活終了から標柱への参考徒歩を含めると乗れる便がありません。';
  return { code, message_ja: REASONS[code] ?? text };
}

function calculateSchool(feed, school, conditions, day) {
  const { date, stop_id, school_start, club_end, walk_factor, walk_speed_m_min, return_stop_ids } = conditions;
  const schoolPoles = school.nearest_poles.map(pole => ({
    stop_id: pole.stop_id,
    walk_min: pole.distance_m * walk_factor / walk_speed_m_min,
  }));
  const out = directTrips(feed, {
    date, from: [{ stop_id }], to: schoolPoles, time: school_start, mode: 'arrive_by', limit: 1,
  });
  const back = {
    date, from: schoolPoles, to: return_stop_ids.map(stop_id => ({ stop_id })),
    mode: 'depart_after', time: club_end, limit: 1,
  };
  const first = directTrips(feed, { ...back, boarding_order: 'earliest_boarding' });
  const lastQuery = { ...back, boarding_order: 'latest_boarding' };
  const last = first.found ? directTrips(feed, lastQuery) : first;
  const lastEarlier = first.reason === 'no_trip_matches_time'
    ? directTrips(feed, { ...lastQuery, time: -86400 }).trips[0]
    : null;
  const end = toSeconds(club_end);
  const tripIds = unique([...out.trips, ...first.trips, ...last.trips, ...(lastEarlier ? [lastEarlier] : [])]
    .map(trip => trip.trip_id));
  return {
    school_id: school.school_id,
    school_name: school.school_name,
    outbound: { trip: compactTrip(out.trips[0]), reason: reason(out.reason, 'outbound') },
    return: {
      first: compactTrip(first.trips[0], end),
      last: compactTrip(last.trips[0], end),
      reason: reason(first.reason, 'return'),
      earlier_last: lastEarlier ? {
        trip_id: lastEarlier.trip_id, service_id: lastEarlier.service_id,
        route_id: lastEarlier.route.route_id, board: lastEarlier.board,
      } : null,
    },
    evidence: {
      school_id: school.school_id,
      outbound_stop_id: stop_id,
      return_stop_ids,
      school_poles: schoolPoles.map(pole => ({
        stop_id: pole.stop_id, walk_sec: Math.round(pole.walk_min * 60),
      })),
      service_ids: day.service_ids,
      trip_ids: tripIds,
    },
  };
}

export function compareSchools(dataset, input = {}, schoolId = null) {
  const conditions = { ...DEFAULTS, ...input };
  conditions.date = isoDate(normalizeDate(conditions.date));
  for (const key of ['school_start', 'club_end']) {
    if (typeof conditions[key] !== 'string' || !new RegExp(TIME_PATTERN).test(conditions[key])) {
      throw new RangeError('時刻は 00:00〜23:59 の HH:MM で指定してください。');
    }
  }
  if (conditions.school_start > conditions.club_end) throw new RangeError('部活終了は始業以降にしてください。');
  const { stop_id, date, school_start, club_end, walk_factor, walk_speed_m_min } = conditions;
  bounded('walk_factor', walk_factor);
  bounded('walk_speed_m_min', walk_speed_m_min);
  const home = dataset.feed.stops.get(stop_id);
  if (!home) throw new RangeError('出発する標柱のIDが見つかりません。');
  if (schoolId !== null && !dataset.schools.has(schoolId)) throw new RangeError('学校IDが見つかりません。');

  const query = {
    stop_id, date, school_start, club_end, walk_factor, walk_speed_m_min,
    return_stop_ids: home.return_stop_ids,
    ...METHODS,
  };
  const day = servicesOn(dataset.feed, date);
  const schools = schoolId === null ? dataset.data.schools : [dataset.schools.get(schoolId)];
  const results = schools.map(school => calculateSchool(dataset.feed, school, query, day));
  return envelope(dataset.data, query, {
    stop_ids: unique([stop_id, ...home.return_stop_ids, ...results.flatMap(s => s.evidence.school_poles.map(p => p.stop_id))]),
    school_ids: schools.map(s => s.school_id),
    service_ids: day.service_ids,
  }, {
    origin: { stop_id, stop_name: home.stop_name, description: home.description },
    service_day: day,
    results,
    summary: {
      school_count: results.length,
      outbound_count: day.in_feed_period ? results.filter(s => s.outbound.trip).length : null,
      roundtrip_count: day.in_feed_period ? results.filter(s => s.outbound.trip && s.return.first).length : null,
      no_return_count: day.in_feed_period ? results.filter(s => !s.return.first).length : null,
    },
  });
}
