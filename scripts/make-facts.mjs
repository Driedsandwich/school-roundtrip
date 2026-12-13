import { spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { figureData } from './figure-data.mjs';
import { fileMetrics } from './file-metrics.mjs';

const root = new URL('../', import.meta.url);
const cwd = fileURLToPath(root);
const read = async file => JSON.parse(await readFile(new URL(file, root), 'utf8'));
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const reportPath = '.work/test-report.json';
await mkdir(new URL('.work/', root), { recursive: true });
const vitest = spawnSync(npm, ['test', '--', '--reporter=json', `--outputFile=${reportPath}`], { cwd, encoding: 'utf8' });
if (vitest.status !== 0) throw new Error(vitest.error ?? vitest.stdout + '\n' + vitest.stderr);
const tsc = spawnSync(npx, ['tsc', '--noEmit', '--pretty', 'false'], { cwd, encoding: 'utf8' });
if (tsc.status !== 0) throw new Error(tsc.error ?? tsc.stdout + '\n' + tsc.stderr);
const [tests, measurements, screens, site, processed, api, { comparison, series }] = await Promise.all([
  read(reportPath), read('data/processed/measurements.json'), read('submission/screens/check.json'),
  fileMetrics(new URL('site/', root)), fileMetrics(new URL('data/processed/', root)),
  fileMetrics(new URL('site/api/v1/', root)), figureData(),
]);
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
  scope: {
    operator: '永井運輸株式会社',
    gtfs_region: '群馬県・永井運輸の収録標柱',
    school_selection: '提供の高校10校。P29の校地点・GTFSの標柱IDを原データと照合',
    default_origin_stop_id: comparison.origin.stop_id,
    default_origin: comparison.origin.stop_name + ' ' + comparison.origin.description,
    policy: comparison.conditions,
  },
  example: {
    baseline: comparison.summary,
    school_id: 'D110210000610',
    weekday_service_ids: comparison.service_day.service_ids,
    no_return_by_club_end: series,
  },
  checks: {
    npm_test_command: 'npm test',
    tests_total: tests.numTotalTests,
    tests_passed: tests.numPassedTests,
    tests_failed: tests.numFailedTests,
    tests_skipped: tests.numPendingTests + tests.numTodoTests,
    tsc_command: 'npx tsc --noEmit',
    tsc_errors: (tsc.stdout.match(/error TS\d+:/g) ?? []).length,
    site_bytes: site.bytes,
    processed_bytes: processed.bytes,
    distributed_bytes: site.bytes + processed.bytes,
    api_files: api.files,
    mcp_tools: tools.length,
    mcp_tool_names: tools.map(tool => tool.name),
    screen_pngs: screens.viewports.reduce((sum, viewport) => sum + viewport.screenshots, 0),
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
