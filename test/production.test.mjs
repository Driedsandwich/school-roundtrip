import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { compareSchools, createDataset, DEFAULTS, findStops } from '../site/assets/compare.js';
import { servicesOn, toSeconds } from '../packages/transit-core/dist/index.js';

const root = new URL('../', import.meta.url);
const bytes = path => readFileSync(new URL(path, root));
const read = path => JSON.parse(bytes(path));
const api = path => read('site/api/v1/' + path);
const rawData = read('site/assets/data.json');
const dataset = createDataset(rawData);
const measurements = read('data/processed/measurements.json');

describe('ブラウザーと静的 API', () => {
  it('ブラウザーの計算結果が全401標柱のJSONと完全に一致する', () => {
    const catalog = api('index.json').endpoints.default_by_stop;
    const defaultPaths = readdirSync(new URL('site/api/v1/default/', root)).sort();
    expect(defaultPaths).toEqual(catalog.map(entry => entry.stop_id + '.json').sort());
    expect(catalog.map(entry => entry.stop_id)).toEqual(rawData.stops.map(stop => stop.stop_id));
    for (const { stop_id, href } of catalog) {
      expect(href).toBe('default/' + stop_id + '.json');
      expect(JSON.stringify(compareSchools(dataset, { stop_id }))).toBe(bytes('site/api/v1/' + href).toString().trimEnd());
    }
  });

  it('配布したデータはバイト単位で同じ版で、全応答に出典・条件・根拠がある', () => {
    expect(bytes('site/assets/data.json').equals(bytes('data/processed/dataset.json'))).toBe(true);
    const manifest = read('data/manifests/source-manifest.json');
    const candidate = bytes(manifest.local_inputs[0].path);
    expect(createHash('sha256').update(candidate).digest('hex')).toBe(manifest.local_inputs[0].sha256);
    const { gtfs, p29 } = rawData.data_version;
    for (const [version, source] of [[gtfs, manifest.sources[0]], [p29, manifest.sources[1]]]) {
      expect(version).toEqual({ retrieved_at: source.retrieved_at, sha256_prefix: source.sha256.slice(0, 12) });
      expect(source.terms.every(term => term.quote && term.url)).toBe(true);
    }
    for (const file of ['index.json', 'schools.json', 'stops.json', 'service-days.json', `default/${DEFAULTS.stop_id}.json`]) {
      const doc = api(file);
      expect(doc.data_version).toEqual(rawData.data_version);
      expect(doc.sources).toEqual(rawData.sources);
      expect(doc.conditions).toMatchObject({ date: DEFAULTS.date, school_start: '08:30', club_end: '18:00', mode: 'direct_only' });
      expect(doc.evidence.source_ids).toEqual(['nagai-gtfs', 'mlit-p29']);
      expect(Object.keys(doc.evidence).length).toBeGreaterThan(1);
    }
    expect(api('schools.json').schools).toEqual(rawData.schools);
    expect(api('stops.json').stops).toEqual(rawData.stops);
  });

  it('OpenAPIは公開した5パスのGETを記述し、加工済みの配布量は20MB以内', () => {
    const openapi = read('site/openapi.json');
    expect(openapi.openapi).toBe('3.1.0');
    const publishedDocument = 'https://driedsandwich.github.io/school-roundtrip/openapi.json';
    expect(openapi.servers.map(server => server.url)).toEqual([
      'https://driedsandwich.github.io/school-roundtrip/api/v1', './api/v1',
    ]);
    expect(new URL(openapi.servers[1].url, publishedDocument).href).toBe(openapi.servers[0].url);
    expect(Object.keys(openapi.paths)).toHaveLength(5);
    expect(Object.values(openapi.paths).every(path => Object.keys(path).join() === 'get')).toBe(true);
    function sumDirectory(dir) {
      return readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => {
        const path = new URL(entry.name + (entry.isDirectory() ? '/' : ''), dir);
        return sum + (entry.isDirectory() ? sumDirectory(path) : statSync(path).size);
      }, 0);
    }
    expect(sumDirectory(new URL('site/', root)) + sumDirectory(new URL('data/processed/', root))).toBeLessThanOrEqual(20_000_000);
  });
});

describe('固定版の実測値と判定', () => {
  it('入力表、加工データ、件数台本が同じ実データ件数を示す', () => {
    const { timetable, schools, stops } = rawData;
    const rows = {
      stops: stops.length, trips: timetable.trips.length, routes: timetable.routes.length,
      stop_times: timetable.stop_times.reduce((sum, [, times]) => sum + times.length, 0),
      calendar: timetable.calendar.length, calendar_dates: timetable.calendar_dates.length,
    };
    expect(rows).toEqual({ stops: 401, trips: 514, routes: 24, stop_times: 15491, calendar: 2, calendar_dates: 158 });
    expect(measurements.rows).toEqual(rows);
    expect(schools.length).toBe(10);
    expect(measurements.schools).toBe(schools.length);
    expect(measurements.school_poles).toBe(schools.flatMap(s => s.nearest_poles).length);
    expect(measurements.confirmed_gates).toBe(schools.filter(s => s.gate_coordinates !== null).length);
    expect(measurements.distributed_attributes).toEqual({
      school: Object.keys(schools[0]).length, stop: Object.keys(stops[0]).length,
      nearest_pole: Object.keys(schools[0].nearest_poles[0]).length,
      stop_time: timetable.stop_time_fields.length + 1,
    });
  });

  it('運行日と例外を全期間再計算し平日の件数台本と一致する', () => {
    const { days, statistics } = api('service-days.json');
    expect(days).toHaveLength(365);
    expect(days[0].date).toBe('2026-10-01');
    expect(days.at(-1).date).toBe('2027-09-30');
    const trips = dataset.data.timetable.trips;
    for (const { trip_count, ...day } of days) {
      expect(day).toEqual(servicesOn(dataset.feed, day.date));
      expect(trip_count).toBe(trips.filter(t => day.service_ids.includes(t.service_id)).length);
    }
    const monFri = days.filter(day => !['saturday', 'sunday'].includes(day.weekday) && day.trip_count > 0);
    const weekday = days.filter(day => day.service_ids.includes('平日'));
    const review = rows => rows.filter(day => day.date >= '2026-12-01' && day.date <= '2027-02-28').length;
    expect(statistics).toEqual(measurements.service_days);
    expect([monFri.length, weekday.length, review(monFri), review(weekday)]).toEqual([261, 243, 64, 58]);
    expect([monFri.length, weekday.length, review(monFri), review(weekday)]).toEqual([
      statistics.mon_fri_with_service, statistics.weekday_timetable_days,
      statistics.review_mon_fri_with_service, statistics.review_weekday_timetable_days,
    ]);
    expect(days.find(day => day.date === '2027-01-11').service_ids).toEqual(['土日祝']);
  });

  it('既定の帰り便なしの組数を全応答の結果から再集計する', () => {
    let pairs = 0;
    let missing = 0;
    for (const { href } of api('index.json').endpoints.default_by_stop) {
      const { results, summary } = api(href);
      const noReturn = results.filter(row => row.return.first === null).length;
      expect(noReturn).toBe(summary.no_return_count);
      pairs += results.length;
      missing += noReturn;
    }
    expect([pairs, missing]).toEqual([4010, 3395]);
    expect(measurements.default_comparison).toMatchObject({ stop_school_pairs: pairs, no_return_pairs: missing });
  });

  it('実便の朝の余裕、帰りの最初・最後と待ちを秒で照合でき、部活終了で判定が変わる', () => {
    const schoolId = 'D110210000610';
    const standard = compareSchools(dataset, {}, schoolId);
    const [school] = standard.results;
    const { trip } = school.outbound;
    const { first, last } = school.return;
    expect(trip.board.stop_id).toBe(DEFAULTS.stop_id);
    expect(trip.board.time).toBe('08:10:00');
    expect(trip.school_arrival.sec).toBe(trip.alight.sec + trip.walk_sec);
    expect(trip.slack_min * 60).toBeCloseTo(toSeconds(DEFAULTS.school_start) - trip.school_arrival.sec);
    expect(first.board.time).toBe('18:52:00');
    expect(last.board.sec).toBeGreaterThanOrEqual(first.board.sec);
    expect(first.ready_at_stop.sec).toBe(toSeconds(DEFAULTS.club_end) + first.walk_sec);
    expect(first.wait_min * 60).toBeCloseTo(first.board.sec - first.ready_at_stop.sec);
    expect(standard.conditions.return_stop_ids).toContain(first.home_stop_arrival.stop_id);
    const changed = compareSchools(dataset, { club_end: '19:00' }, schoolId);
    expect(changed.results[0].return).toMatchObject({ first: null, reason: { code: 'no_trip_matches_time' },
      earlier_last: { board: { time: '18:52:00' } } });
    expect(compareSchools(dataset, {}, 'D110210000497').results[0].return.reason.code).toBe('no_trip_serves_stops');
    const slower = compareSchools(dataset, { walk_factor: 5, walk_speed_m_min: 10 }, schoolId);
    expect(slower.results[0].evidence.school_poles[0].walk_sec).toBeGreaterThan(school.evidence.school_poles[0].walk_sec);
  });

  it('期間外と無効な入力を区別でき、実在する停留所を部分一致で探せる', () => {
    const out = compareSchools(dataset, { date: '2027-10-01' });
    expect(out.service_day.status).toBe('out_of_feed_period');
    expect(out.summary).toEqual({ school_count: 10, outbound_count: null, roundtrip_count: null, no_return_count: null });
    expect(out.results.every(s => s.return.reason.code === 'out_of_feed_period')).toBe(true);
    expect(findStops(dataset, '前橋駅').some(s => s.stop_id === DEFAULTS.stop_id)).toBe(true);
    expect(findStops(dataset, '該当しない・停留所 ∞')).toEqual([]);
    for (const input of [{ stop_id: 'missing' }, { date: '2026-02-30' }, { club_end: '25:00' },
      { walk_factor: 0.9 }, { walk_speed_m_min: NaN }, { club_end: '08:00' }]) {
      expect(() => compareSchools(dataset, input)).toThrow();
    }
  });
});
