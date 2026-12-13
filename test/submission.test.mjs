import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { figureData, morningAbsenceLabel } from '../scripts/figure-data.mjs';
import { compareSchools } from '../site/assets/compare.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

it('説明図の朝の理由と帰りの到着は既定比較に一致する', async () => {
  const { dataset, comparison } = await figureData();
  const svg = read('submission/figures/school-timelines.svg');
  const statuses = [...svg.matchAll(/<text x="955"[^>]*>([^<]+ → [^<]+)<\/text>/g)]
    .map(match => match[1]).filter(label => !label.startsWith('朝の発車'));
  const missing = comparison.results.filter(row => row.outbound.reason?.code === 'no_trip_serves_stops' && row.return.first);
  expect(missing.length).toBeGreaterThan(0);
  expect(statuses).toHaveLength(comparison.results.length);
  expect(statuses.filter(status => status.startsWith('朝は直通なし →') && status.endsWith('着')).sort())
    .toEqual(missing.map(row => `朝は直通なし → ${row.return.first.alight.time.replace(/:00$/, '')}着`).sort());
  expect(svg).not.toContain('始業には間に合わず');

  const schoolId = 'D110210000610';
  const early = compareSchools(dataset, { school_start: '08:10' }, schoolId).results[0];
  expect(early.outbound.reason.code).toBe('no_trip_matches_time');
  expect(morningAbsenceLabel(early.outbound.reason)).toBe('始業には間に合わず');
  const outside = compareSchools(dataset, { date: '2027-10-01' }, schoolId).results[0];
  expect(morningAbsenceLabel(outside.outbound.reason)).toBe('朝は期間外');
  expect(morningAbsenceLabel({ code: 'no_service_on_date' })).toBe('朝は運行なし');
});

it('説明図と画面は破線の意味と配色を共有する', () => {
  const timeline = read('submission/figures/school-timelines.svg');
  const alt = timeline.match(/<desc[^>]*>([^<]+)<\/desc>/)[1];
  const legend = ['朝側の破線は利用できる朝便なし', '帰り側の破線は利用できる帰り便なし', '期間外は判定できません。'];
  for (const doc of [timeline, alt, read('site/index.html'), read('README.md')]) {
    for (const line of legend) expect(doc).toContain(line);
  }
  const css = read('site/assets/site.css');
  const colors = new Set([...css.matchAll(/^  --[\w-]+: (#[\da-f]+);$/gm)].map(match => match[1]));
  const radius = css.match(/^  --radius: (\d+)px;$/m)[1];
  expect(timeline).toContain(`rx="${radius}"`);
  for (const doc of [timeline, read('submission/figures/no-return-by-club-end.svg'), read('site/assets/icon.svg')]) {
    for (const [, color] of doc.matchAll(/(?:fill|stroke)="(#[\da-f]+)"/g)) expect(colors.has(color)).toBe(true);
  }
});

it('AI向け案内の根拠キーと便への参照先はAPI契約に一致する', () => {
  const doc = read('site/llms.txt');
  const lines = doc.split('\n').filter(line => line.includes('results[].evidence'));
  expect(lines).toHaveLength(2);
  const { schemas } = JSON.parse(read('site/openapi.json')).components;
  const { SchoolResult: schema } = schemas;
  const comparison = JSON.parse(read('site/api/v1/default/001007_06.json'));
  for (const line of lines) {
    for (const key of schema.properties.evidence.required) expect(line).toContain(key);
    for (const field of ['outbound.trip', 'return.first', 'return.last', 'return.earlier_last']) {
      const [leg, key] = field.split('.');
      expect(line).toContain(field);
      const variant = schema.properties[leg].properties[key].anyOf[0];
      const trip = variant.$ref ? schemas[variant.$ref.split('/').at(-1)] : variant;
      expect(trip.required).toEqual(expect.arrayContaining(['trip_id', 'service_id']));
    }
  }
  for (const row of comparison.results) expect(Object.keys(row.evidence)).toEqual(schema.properties.evidence.required);
});
