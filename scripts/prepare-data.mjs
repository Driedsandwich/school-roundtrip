import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { strFromU8, unzipSync } from 'fflate';
import { loadFeed, parseCsv } from '../packages/transit-core/dist/index.js';
import { distanceM, HOME_RADIUS_M } from '../site/assets/compare.js';

const root = new URL('../', import.meta.url);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const asMap = (rows, key) => new Map(rows.map(row => [row[key], row]));
const geoDistance = (point, stop) => distanceM(point[1], point[0], stop.stop_lat, stop.stop_lon);

async function verifiedFile(path, record) {
  const bytes = await readFile(new URL(path, root));
  if (bytes.byteLength !== record.bytes || sha256(bytes) !== record.sha256) {
    throw new Error(`サイズまたは SHA-256 がマニフェストと一致しません: ${path}`);
  }
  return bytes;
}

export async function prepareData() {
  const manifest = JSON.parse(await readFile(new URL('data/manifests/source-manifest.json', root), 'utf8'));
  const [gtfs, p29] = manifest.sources;
  const local = manifest.local_inputs[0];
  const [gtfsZip, p29Zip, candidateCsv] = await Promise.all([
    verifiedFile('.work/raw/nagai.zip', gtfs),
    verifiedFile('.work/raw/p29.zip', p29),
    verifiedFile(local.path, local),
  ]);
  const feed = loadFeed(gtfsZip);
  const raw = unzipSync(gtfsZip, {
    filter: file => ['stops', 'trips', 'stop_times', 'calendar', 'calendar_dates', 'routes']
      .some(table => file.name === table + '.txt'),
  });
  const tables = Object.fromEntries(Object.entries(raw)
    .map(([file, bytes]) => [file.replace(/\.txt$/, ''), parseCsv(strFromU8(bytes))]));
  for (const [table, count] of Object.entries(feed.counts)) {
    if (tables[table].length !== count) throw new Error(`GTFS行数の不一致: ${table}`);
  }
  if (feed.warnings.length) throw new Error(feed.warnings.join('\n'));
  const stopRows = asMap(tables.stops, 'stop_id');
  const stops = [...feed.stops.values()].map(stop => ({
    ...stop,
    description: stopRows.get(stop.stop_id).stop_desc || null,
    platform_code: stopRows.get(stop.stop_id).platform_code || null,
  }));
  for (const stop of stops) {
    if (![stop.stop_lat, stop.stop_lon].every(Number.isFinite)) {
      throw new Error(`標柱に座標がありません: ${stop.stop_id}`);
    }
    stop.return_stop_ids = stops.filter(other => stop.stop_name === other.stop_name &&
      geoDistance([stop.stop_lon, stop.stop_lat], other) <= HOME_RADIUS_M).map(other => other.stop_id).sort();
  }
  const stopsById = asMap(stops, 'stop_id');

  const p29Files = unzipSync(p29Zip, { filter: file => file.name.endsWith('.geojson') });
  const { features } = JSON.parse(strFromU8(Object.values(p29Files)[0]));
  const highSchools = features.filter(f => f.properties.P29_003 === '16004');
  const p29ById = new Map(highSchools.map(f => [f.properties.P29_002, f]));
  const candidates = parseCsv(candidateCsv.toString('utf8'));
  const schoolsById = new Map();
  for (const row of candidates) {
    const p = p29ById.get(row.school_code);
    const stop = stopsById.get(row.stop_id);
    if (!p || p.geometry.type !== 'Point' || p.properties.P29_004 !== row.school_name ||
        !stop || stop.stop_name !== row.stop_name) {
      throw new Error(`提供された候補をP29とGTFSで確認できません: ${row.school_code} / ${row.stop_id}`);
    }
    const [lon, lat] = p.geometry.coordinates;
    if (lon !== Number(row.p29_longitude) || lat !== Number(row.p29_latitude)) {
      throw new Error(`P29座標の不一致: ${row.school_code}`);
    }
    if (!schoolsById.has(row.school_code)) {
      schoolsById.set(row.school_code, {
        school_id: row.school_code,
        school_name: row.school_name,
        short_name: row.school_name.replace(/^群馬県立/, '').replace(/高等学校$/, '高校'),
        address: p.properties.P29_005,
        latitude: lat,
        longitude: lon,
        gate_coordinates: null,
        nearest_poles: [],
      });
    }
    schoolsById.get(row.school_code).nearest_poles.push({
      stop_id: stop.stop_id, stop_name: stop.stop_name, description: stop.description,
      latitude: stop.stop_lat, longitude: stop.stop_lon,
      distance_m: Math.round(geoDistance([lon, lat], stop) * 10) / 10,
    });
  }
  const schools = [...schoolsById.values()];
  if (schools.length !== 10 ||
      candidates.length !== schools.reduce((sum, s) => sum + new Set(s.nearest_poles.map(p => p.stop_id)).size, 0)) {
    throw new Error('提供された10校と重複のない標柱を確認できません。');
  }
  for (const school of schools) {
    const point = [school.longitude, school.latitude];
    const closest = stops.reduce((a, b) => geoDistance(point, a) <= geoDistance(point, b) ? a : b);
    const poles = stops.filter(s => s.stop_name === closest.stop_name &&
      geoDistance([closest.stop_lon, closest.stop_lat], s) <= 500);
    const expected = poles.map(s => s.stop_id).sort();
    const actual = school.nearest_poles.map(s => s.stop_id).sort();
    if (expected.join() !== actual.join()) throw new Error(`最寄り標柱の不一致: ${school.school_id}`);
  }

  const version = source => ({
    retrieved_at: source.retrieved_at, sha256_prefix: source.sha256.slice(0, 12),
  });
  const sources = manifest.sources.map(({ id, uid, title, url, source_url, attribution, license, license_url, terms }) => ({
    id, ...(uid ? { uid } : {}), title, url, source_url, attribution, license, license_url,
    terms_urls: [...new Set(terms.map(term => term.url))],
  }));
  const stopTimeFields = ['stop_id', 'stop_sequence', 'arrival_sec', 'departure_sec', 'pickup_type', 'drop_off_type'];
  const data = {
    data_version: {
      gtfs: version(gtfs), p29: version(p29), candidates_sha256_prefix: local.sha256.slice(0, 12),
      feed_version: feed.feedInfo.feed_version,
    },
    sources,
    schools,
    stops,
    timetable: {
      feed_info: feed.feedInfo,
      routes: [...feed.routes.values()],
      trips: [...feed.trips.values()],
      stop_time_fields: stopTimeFields,
      stop_times: [...feed.stopTimesByTrip].map(([tripId, rows]) =>
        [tripId, rows.map(row => stopTimeFields.map(field => row[field]))]),
      calendar: [...feed.calendar.values()],
      calendar_dates: feed.calendarDates,
    },
  };
  const measurements = {
    rows: Object.fromEntries(Object.entries(tables).map(([key, rows]) => [key, rows.length])),
    source_attributes: {
      ...Object.fromEntries(Object.entries(tables).map(([key, rows]) => [key, Object.keys(rows[0]).length])),
      p29_properties: Object.keys(features[0].properties).length,
    },
    p29_points: features.length,
    p29_high_schools: highSchools.length,
    schools: schools.length,
    school_poles: candidates.length,
    confirmed_gates: schools.filter(s => s.gate_coordinates).length,
    distributed_attributes: {
      stop: Object.keys(stops[0]).length,
      school: Object.keys(schools[0]).length,
      nearest_pole: Object.keys(schools[0].nearest_poles[0]).length,
      stop_time: stopTimeFields.length + 1,
    },
  };
  return { data, measurements };
}
