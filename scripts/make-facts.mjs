import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { figureData, returnReasons } from './figure-data.mjs';
import { compareSchools } from '../site/assets/compare.js';
import { fileMetrics } from './file-metrics.mjs';

const root = new URL('../', import.meta.url);
const cwd = fileURLToPath(root);
const read = async file => JSON.parse(await readFile(new URL(file, root), 'utf8'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const reportDir = await mkdtemp(join(tmpdir(), 'school-roundtrip-facts-'));
let tests;
try {
  const reportPath = join(reportDir, 'vitest.json');
  const vitest = spawnSync(npm, ['test', '--', '--reporter=json', `--outputFile=${reportPath}`], { cwd, encoding: 'utf8' });
  if (vitest.status !== 0) throw new Error(vitest.error ?? vitest.stdout + '\n' + vitest.stderr);
  tests = JSON.parse(await readFile(reportPath, 'utf8'));
} finally {
  await rm(reportDir, { recursive: true });
}
const tsc = spawnSync(npx, ['tsc', '--noEmit', '--pretty', 'false'], { cwd, encoding: 'utf8' });
if (tsc.status !== 0) throw new Error(tsc.error ?? tsc.stdout + '\n' + tsc.stderr);
const [measurements, screens, screenFiles, site, processed, api, { dataset, comparison, series }] = await Promise.all([
  read('data/processed/measurements.json'), read('submission/screens/check.json'),
  readdir(new URL('submission/screens/', root)),
  fileMetrics(new URL('site/', root)), fileMetrics(new URL('data/processed/', root)),
  fileMetrics(new URL('site/api/v1/', root)), figureData(),
]);
const noReturnReasons = { no_trip_serves_stops: 0, no_trip_matches_time: 0 };
for (const { stop_id } of dataset.data.stops) {
  for (const [reason, count] of Object.entries(returnReasons(compareSchools(dataset, { stop_id })))) {
    noReturnReasons[reason] = (noReturnReasons[reason] ?? 0) + count;
  }
}
const pairCount = measurements.default_comparison.stop_school_pairs;
const noReturnPairCount = Object.values(noReturnReasons).reduce((sum, count) => sum + count, 0);
if (noReturnPairCount !== measurements.default_comparison.no_return_pairs) throw new Error('帰り便なしの内訳が既定比較の集計と一致しません。');
const { conditions, summary } = comparison;
const later = series.find(point => point.club_end === '19:00');
const n = count => count.toLocaleString('ja-JP');
const browserVersions = { chromium: screens.browser_version };
for (const [name, engine] of Object.entries(screens.engines_390 ?? {})) {
  if (engine.browser_version) browserVersions[name] = engine.browser_version;
}
const client = new Client({ name: 'school-roundtrip-facts', version: '1.0.0' });
let tools;
try {
  await client.connect(new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('mcp/server.mjs', root))],
    cwd,
  }));
  ({ tools } = await client.listTools());
} finally {
  await client.close();
}
const facts = {
  title: '通える高校・帰れる放課後',
  ...measurements,
  default_comparison: {
    ...measurements.default_comparison,
    no_return_pair_reasons: noReturnReasons,
    no_return_count_definition: '指定日に帰りの直通便に乗れない標柱と高校の組数。朝便の有無とは別に数える。',
  },
  scope: {
    operator: '永井運輸株式会社',
    gtfs_region: '群馬県・永井運輸の収録標柱',
    school_selection: `前橋・玉村周辺の高校${summary.school_count}校を対象にしています。P29の校地点とGTFSの標柱IDを原データと照合しました。`,
    default_origin_stop_id: comparison.origin.stop_id,
    default_origin: comparison.origin.stop_name + ' ' + comparison.origin.description,
    policy: comparison.conditions,
  },
  example: {
    baseline: comparison.summary,
    baseline_no_return_reasons: returnReasons(comparison),
    school_id: 'D110210000610',
    weekday_service_ids: comparison.service_day.service_ids,
    no_return_by_club_end: series,
  },
  headline_candidates: [
    `${summary.school_count}校中${summary.roundtrip_count}校。前橋駅北口6番のりば・${conditions.date}・始業${conditions.school_start}・部活終了${conditions.club_end}で、朝と帰りの両方に直通便が使える高校数。`,
    `${summary.no_return_count}校 → ${later.no_return_count}校。同じ停留所・同じ日で部活終了を${conditions.club_end}から${later.club_end}に変えたとき、帰りに乗れる直通便がない高校数。区間に直通便がない高校を含む。`,
    `${n(pairCount)}組中${n(noReturnPairCount)}組。全標柱と全高校の組み合わせで、既定条件の帰りに乗れる直通便がない組数。区間に直通便なし${n(noReturnReasons.no_trip_serves_stops)}組、直通便はあるが部活終了＋徒歩で乗れない${n(noReturnReasons.no_trip_matches_time)}組。`,
  ],
  checks: {
    npm_test_command: 'npm test',
    tests_total: tests.numTotalTests,
    tests_passed: tests.numPassedTests,
    tests_failed: tests.numFailedTests,
    tests_skipped: tests.numPendingTests + tests.numTodoTests,
    tsc_command: 'npx tsc --noEmit',
    tsc_errors: ((tsc.stdout + tsc.stderr).match(/error TS\d+:/g) ?? []).length,
    site_files: site.files,
    site_bytes: site.bytes,
    processed_bytes: processed.bytes,
    distributed_bytes: site.bytes + processed.bytes,
    api_files: api.files,
    mcp_tools: tools.length,
    mcp_tool_names: tools.map(tool => tool.name),
    screen_pngs: screenFiles.filter(file => file.endsWith('.png')).length,
    screen_pngs_updated: screens.screenshots_updated ?? true,
    browser_versions: browserVersions,
    overflow_390_px: screens.overflow_390_px,
  },
  evidence_files: {
    data_counts: 'data/processed/measurements.json',
    source_manifest: 'data/manifests/source-manifest.json',
    screen_check: 'submission/screens/check.json',
    timelines: 'submission/figures/school-timelines.svg',
    curve: 'submission/figures/no-return-by-club-end.svg',
  },
};
await writeFile(new URL('submission/facts.json', root), JSON.stringify(facts, null, 2) + '\n');
console.log(JSON.stringify(facts.checks, null, 2));
