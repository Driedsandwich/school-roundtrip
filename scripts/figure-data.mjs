import { readFile } from 'node:fs/promises';
import { compareSchools, createDataset } from '../site/assets/compare.js';

export function morningAbsenceLabel(reason) {
  return {
    out_of_feed_period: '朝は期間外',
    no_service_on_date: '朝は運行なし',
    no_trip_serves_stops: '朝は直通なし',
    no_trip_matches_time: '始業には間に合わず',
  }[reason.code];
}

export function returnReasons(comparison) {
  const counts = {};
  for (const { return: leg } of comparison.results) {
    if (leg.reason) counts[leg.reason.code] = (counts[leg.reason.code] ?? 0) + 1;
  }
  return counts;
}

export async function figureData() {
  const dataset = createDataset(JSON.parse(await readFile(new URL('../data/processed/dataset.json', import.meta.url), 'utf8')));
  const comparison = compareSchools(dataset);
  const series = [];
  for (let minute = 17 * 60; minute <= 20 * 60; minute += 15) {
    const hour = Math.floor(minute / 60);
    const club_end = `${hour}:${String(minute % 60).padStart(2, '0')}`;
    const result = compareSchools(dataset, { club_end });
    series.push({ club_end, no_return_count: result.summary.no_return_count, roundtrip_count: result.summary.roundtrip_count });
  }
  return { dataset, comparison, series };
}
