import { writeFile } from 'node:fs/promises';

const str = { type: 'string' };
const num = { type: 'number' };
const int = { type: 'integer' };
const bool = { type: 'boolean' };
const nil = { type: 'null' };
const date = { type: 'string', format: 'date' };
const uri = { type: 'string', format: 'uri' };
const array = items => ({ type: 'array', items });
const obj = (properties, required = Object.keys(properties)) => ({ type: 'object', properties, required });
const nullable = schema => ({ anyOf: [schema, nil] });
const ref = name => ({ $ref: '#/components/schemas/' + name });
const ids = array(str);
const envelope = properties => ({
  allOf: [ref('Envelope'), obj(properties)],
});
const get = (summary, schema, parameters = []) => ({
  get: {
    summary, ...(parameters.length ? { parameters } : {}),
    responses: {
      200: { description: 'この版の静的 JSON', content: { 'application/json': { schema: ref(schema) } } },
    },
  },
});

export async function writeOpenApi(path, data, defaults) {
  const period = obj({ start: date, end: date });
  const version = obj({ retrieved_at: { type: 'string', format: 'date-time' }, sha256_prefix: str });
  const timeFields = { time: str, sec: int };
  const stopAtTime = obj({ ...timeFields, stop_id: str, stop_name: str, stop_sequence: int });
  const tripFields = {
    trip_id: str, service_id: str, route_id: str, route_name: nullable(str), headsign: nullable(str),
    board: ref('StopAtTime'), alight: ref('StopAtTime'), walk_sec: int,
  };
  const reason = obj({
    code: { enum: ['out_of_feed_period', 'no_service_on_date', 'no_trip_serves_stops', 'no_trip_matches_time'] },
    message_ja: str,
  });
  const serviceDay = obj({
    date, weekday: str, in_feed_period: bool, feed_period: obj({ start: nullable(date), end: nullable(date) }),
    status: { enum: ['ok', 'no_service', 'out_of_feed_period'] },
    service_ids: ids,
    basis: array(obj({ service_id: str, by: { enum: ['calendar', 'calendar_dates_added'] } })),
    removed_by_calendar_dates: ids, evidence: obj({ feed_version: nullable(str) }),
    trip_count: int,
  }, ['date', 'weekday', 'in_feed_period', 'feed_period', 'status', 'service_ids', 'basis',
    'removed_by_calendar_dates', 'evidence']);
  const schemas = {
    Envelope: obj({
      schema_version: str, model_version: str,
      data_version: obj({
        gtfs: version, p29: version, candidates_sha256_prefix: str, feed_version: str,
      }),
      sources: array(obj({
        id: str, uid: str, title: str, url: uri, source_url: uri, attribution: str, license: str,
        license_url: uri, terms_urls: array(uri),
      }, ['id', 'title', 'url', 'source_url', 'attribution', 'license', 'license_url', 'terms_urls'])),
      conditions: obj({
        scope: str, date, school_start: str, club_end: str, walk_factor: num, walk_speed_m_min: num,
        mode: { const: 'direct_only' }, timezone: { const: 'Asia/Tokyo' },
        stop_id: str, return_stop_ids: ids,
      }, ['date', 'school_start', 'club_end', 'walk_factor', 'walk_speed_m_min', 'mode', 'timezone']),
      evidence: obj({
        source_ids: ids, school_ids: ids, stop_ids: ids, service_ids: ids, table_ids: ids,
      }, ['source_ids']),
    }),
    Stop: obj({
      stop_id: str, stop_name: str, stop_lat: num, stop_lon: num, location_type: int,
      parent_station: nullable(str), description: nullable(str), platform_code: nullable(str), return_stop_ids: ids,
    }),
    School: obj({
      school_id: str, school_name: str, short_name: str, address: str, latitude: num, longitude: num,
      gate_coordinates: nil, nearest_poles: array(obj({
        stop_id: str, stop_name: str, description: nullable(str), latitude: num, longitude: num, distance_m: num,
      })),
    }),
    ServiceDay: serviceDay,
    StopAtTime: stopAtTime,
    OutboundTrip: obj({ ...tripFields, school_arrival: obj(timeFields), slack_min: num }),
    ReturnTrip: obj({
      ...tripFields, ready_at_stop: obj(timeFields), wait_min: num, home_stop_arrival: ref('StopAtTime'),
    }),
    SchoolResult: obj({
      school_id: str, school_name: str,
      outbound: obj({ trip: nullable(ref('OutboundTrip')), reason: nullable(reason) }),
      return: obj({
        first: nullable(ref('ReturnTrip')), last: nullable(ref('ReturnTrip')), reason: nullable(reason),
        earlier_last: nullable(obj({ trip_id: str, service_id: str, route_id: str, board: ref('StopAtTime') })),
      }),
      evidence: obj({
        school_id: str, outbound_stop_id: str, return_stop_ids: ids,
        school_poles: array(obj({ stop_id: str, walk_sec: int })), service_ids: ids, trip_ids: ids,
      }),
    }),
    Comparison: envelope({
      origin: obj({ stop_id: str, stop_name: str, description: nullable(str) }),
      service_day: ref('ServiceDay'),
      results: array(ref('SchoolResult')),
      summary: obj({ school_count: int, outbound_count: nullable(int), roundtrip_count: nullable(int),
        no_return_count: { ...nullable(int), description: '帰りに乗れる直通便がない学校数。指定日に直通便がない学校も含む。朝の結果とは別集計。時刻表の有効期間外は null。' } }),
    }),
    Catalog: envelope({
      endpoints: obj({
        index: str, schools: str, stops: str, service_days: str, openapi: str, llms: str,
        default_by_stop: array(obj({ stop_id: str, href: str })),
      }),
    }),
    Schools: envelope({ schools: array(ref('School')) }),
    Stops: envelope({ stops: array(ref('Stop')) }),
    ServiceDays: envelope({
      period,
      statistics: obj({
        period_days: int, mon_fri_with_service: int, weekday_timetable_days: int, review_period: period,
        review_mon_fri_with_service: int, review_weekday_timetable_days: int,
      }),
      days: array(ref('ServiceDay')),
    }),
  };
  const doc = {
    openapi: '3.1.0',
    info: {
      title: '通える高校・帰れる放課後 / School Roundtrip',
      version: '1.0.0',
      description: '永井バスの直通便と校地までの徒歩推計。静的 GET 専用。既定比較の日付・時刻の変更はブラウザー画面か MCP で行う。コードは MIT。データは [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode.ja)（永井運輸・国土交通省）。出典は各応答に記載。',
      license: { name: 'MIT', identifier: 'MIT' },
    },
    servers: [
      { url: 'https://driedsandwich.github.io/school-roundtrip/api/v1', description: '公開 API' },
      { url: './api/v1', description: 'openapi.json からの相対パス' },
    ],
    paths: {
      '/index.json': get('APIと標柱別ファイルの一覧', 'Catalog'),
      '/schools.json': get('高校と最寄りの標柱', 'Schools'),
      '/stops.json': get('GTFSの全標柱', 'Stops'),
      '/service-days.json': get('運行日と適用サービスID', 'ServiceDays'),
      '/default/{stop_id}.json': get(
        `${defaults.date}、始業 ${defaults.school_start}、部活終了 ${defaults.club_end} の比較`,
        'Comparison',
        [{ in: 'path', name: 'stop_id', required: true, schema: { type: 'string', pattern: '^[A-Za-z0-9_-]+$' },
          example: defaults.stop_id, description: 'index.json または stops.json の stop_id' }],
      ),
    },
    components: { schemas },
    'x-data-version': data.data_version,
  };
  await writeFile(path, JSON.stringify(doc, null, 2) + '\n');
}
