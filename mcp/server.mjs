import { readFile } from 'node:fs/promises';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { compareSchools, createDataset, DEFAULTS, envelope, findStops, METHODS, TIME_PATTERN, WALK_LIMITS }
  from '../site/assets/compare.js';

const data = JSON.parse(await readFile(new URL('../data/processed/dataset.json', import.meta.url), 'utf8'));
const dataset = createDataset(data);
const server = new McpServer({ name: 'school-roundtrip', version: '1.0.0' });
const annotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const defaults = {
  date: DEFAULTS.date, school_start: DEFAULTS.school_start, club_end: DEFAULTS.club_end,
  walk_factor: DEFAULTS.walk_factor, walk_speed_m_min: DEFAULTS.walk_speed_m_min, ...METHODS,
};
const reply = value => ({
  content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value,
});
const clock = new RegExp(TIME_PATTERN);

server.registerTool('list_schools', {
  description: '対象の高校10校と校地座標・最寄りの標柱・データの版を返す / List schools, campus points and nearest poles.',
  inputSchema: {},
  annotations,
}, async () => reply(envelope(data, { ...defaults, scope: 'school_catalog' }, {
  school_ids: data.schools.map(school => school.school_id),
  stop_ids: [...new Set(data.schools.flatMap(school => school.nearest_poles.map(pole => pole.stop_id)))],
}, { schools: data.schools })));

server.registerTool('find_stops', {
  description: '停留所名の一部から標柱IDと方面を探す / Find bus stop poles by a substring of the stop name.',
  inputSchema: { name: z.string().trim().min(1).max(80).describe('停留所名の一部（例 前橋駅）') },
  annotations,
}, async ({ name }) => {
  const stops = findStops(dataset, name);
  return reply(envelope(data, { ...defaults, scope: 'stop_catalog_search', name }, {
    stop_ids: stops.map(stop => stop.stop_id),
  }, { stops }));
});

server.registerTool('check_roundtrip', {
  description: '指定日・標柱・高校の朝便と部活後の最初・最後の直通便、または便がない訳を返す / Check a direct roundtrip.',
  inputSchema: {
    stop_id: z.string().min(1).describe('出発標柱のID（find_stopsのstop_id）'),
    school_id: z.string().min(1).describe('学校ID（list_schoolsのschool_id）'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe('日本時間の運行日 YYYY-MM-DD'),
    school_start: z.string().regex(clock).describe('学校に着いていたい時刻 HH:MM'),
    club_end: z.string().regex(clock).describe('部活終了の時刻 HH:MM'),
    walk_factor: z.number().min(WALK_LIMITS.walk_factor[0]).max(WALK_LIMITS.walk_factor[1]).optional()
      .describe('直線距離に掛ける係数。既定1.3'),
    walk_speed_m_min: z.number().min(WALK_LIMITS.walk_speed_m_min[0]).max(WALK_LIMITS.walk_speed_m_min[1]).optional()
      .describe('歩く速度 m/分。既定80'),
  },
  annotations,
}, async ({ school_id, ...input }) => {
  try {
    return reply(compareSchools(dataset, input, school_id));
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error.message }] };
  }
});

await server.connect(new StdioServerTransport());
