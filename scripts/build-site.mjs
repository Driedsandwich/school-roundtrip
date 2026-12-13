import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { prepareData } from './prepare-data.mjs';
import { writeOpenApi } from './openapi.mjs';
import { fileMetrics } from './file-metrics.mjs';
import { compareSchools, createDataset, DEFAULTS, envelope, METHODS } from '../site/assets/compare.js';
import { isoDate, servicesOn } from '../packages/transit-core/dist/index.js';

const root = new URL('../', import.meta.url);
const path = name => new URL(name, root);
const put = (name, value) => writeFile(path(name), JSON.stringify(value) + '\n');
const folders = ['site/assets/', 'site/api/v1/default/', 'data/processed/'];
await Promise.all(folders.map(folder => mkdir(path(folder), { recursive: true })));
const { data, measurements } = await prepareData();
const dataset = createDataset(data);
const defaultConditions = Object.fromEntries(Object.entries(DEFAULTS).filter(([key]) => key !== 'stop_id'));
const referenceConditions = { ...defaultConditions, ...METHODS };
const { feed_start_date, feed_end_date } = data.timetable.feed_info;
const period = { start: isoDate(feed_start_date), end: isoDate(feed_end_date) };
const review = { start: '2026-12-01', end: '2027-02-28' };
const days = [];
const tripCounts = new Map();
for (const t of dataset.feed.trips.values()) {
  tripCounts.set(t.service_id, (tripCounts.get(t.service_id) ?? 0) + 1);
}
for (let day = Date.parse(period.start); day <= Date.parse(period.end); day += 86400_000) {
  const status = servicesOn(dataset.feed, new Date(day).toISOString().slice(0, 10));
  days.push({
    ...status,
    trip_count: status.service_ids.reduce((count, id) => count + (tripCounts.get(id) ?? 0), 0),
  });
}
const monFri = days.filter(day => !['saturday', 'sunday'].includes(day.weekday));
const reviewMonFri = monFri.filter(day => day.date >= review.start && day.date <= review.end);
const daysStats = {
  period_days: days.length,
  mon_fri_with_service: monFri.filter(day => day.trip_count > 0).length,
  weekday_timetable_days: days.filter(day => day.service_ids.includes('平日')).length,
  review_period: review,
  review_mon_fri_with_service: reviewMonFri.filter(day => day.trip_count > 0).length,
  review_weekday_timetable_days: reviewMonFri.filter(day => day.service_ids.includes('平日')).length,
};
const defaults = [];
let missing = 0;
const commonEvidence = {
  school_ids: data.schools.map(s => s.school_id),
  stop_ids: data.stops.map(s => s.stop_id),
};
const api = 'site/api/v1/';
for (const { stop_id } of data.stops) {
  if (!/^[A-Za-z0-9_-]+$/.test(stop_id)) throw new Error(`パスに使えない標柱ID: ${stop_id}`);
  const response = compareSchools(dataset, { stop_id });
  const file = 'default/' + stop_id + '.json';
  await put(api + file, response);
  defaults.push({ stop_id, href: file });
  missing += response.summary.no_return_count;
}
const resultCounts = {
  stop_school_pairs: data.stops.length * data.schools.length,
  no_return_pairs: missing,
};
await Promise.all([
  put('data/processed/dataset.json', data),
  put('site/assets/data.json', data),
  put(api + 'schools.json', envelope(data, { ...referenceConditions, scope: 'school_catalog' }, {
    school_ids: commonEvidence.school_ids, stop_ids: [...new Set(data.schools.flatMap(s => s.nearest_poles.map(p => p.stop_id)))],
  }, { schools: data.schools })),
  put(api + 'stops.json', envelope(data, { ...referenceConditions, scope: 'stop_catalog' }, {
    stop_ids: commonEvidence.stop_ids,
  }, { stops: data.stops })),
  put(api + 'service-days.json', envelope(data, { ...referenceConditions, scope: 'feed_calendar', period }, {
    service_ids: [...new Set(days.flatMap(d => d.service_ids))].sort(),
    table_ids: ['calendar.txt', 'calendar_dates.txt', 'feed_info.txt', 'trips.txt'],
  }, { period, statistics: daysStats, days })),
  put(api + 'index.json', envelope(data, { ...referenceConditions, scope: 'api_catalog' }, {
    ...commonEvidence, service_ids: servicesOn(dataset.feed, DEFAULTS.date).service_ids,
  }, {
    endpoints: {
      index: 'index.json', schools: 'schools.json', stops: 'stops.json', service_days: 'service-days.json',
      default_by_stop: defaults, openapi: '../../openapi.json', llms: '../../llms.txt',
    },
  })),
  writeOpenApi(path('site/openapi.json'), data, DEFAULTS),
]);

const fontPackage = path('node_modules/@fontsource-variable/noto-sans-jp/');
const fonts = path('site/assets/fonts/');
const fontFiles = new URL('files/', fonts);
await mkdir(fontFiles, { recursive: true });
const fontCss = await readFile(new URL('index.css', fontPackage), 'utf8');
await Promise.all([
  writeFile(new URL('index.css', fonts), fontCss),
  copyFile(new URL('LICENSE', fontPackage), new URL('LICENSE.txt', fonts)),
  ...[...fontCss.matchAll(/url\(\.\/files\/([^)]*)\)/g)].map(match =>
    copyFile(new URL('files/' + match[1], fontPackage), new URL(match[1], fontFiles))),
]);
const facts = {
  ...measurements, service_days: daysStats, default_comparison: { ...resultCounts, conditions: referenceConditions },
  feed_period: period, data_version: data.data_version,
};
await put('data/processed/measurements.json', facts);
const [{ bytes: siteBytes }, { bytes: processedBytes }] = await Promise.all([
  fileMetrics(path('site/')), fileMetrics(path('data/processed/')),
]);
if (siteBytes + processedBytes > 20_000_000) throw new Error('site/ と data/processed/ が 20MB を超えました。');
console.log(JSON.stringify({ ...facts, site_bytes: siteBytes, processed_bytes: processedBytes, api_files: defaults.length + 4 }, null, 2));
