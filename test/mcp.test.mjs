import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { compareSchools, createDataset, DEFAULTS } from '../site/assets/compare.js';

const root = new URL('../', import.meta.url);
const read = path => JSON.parse(readFileSync(new URL(path, root)));
const dataset = createDataset(read('data/processed/dataset.json'));
const client = new Client({ name: 'school-roundtrip-test', version: '1.0.0' });

describe('ローカル MCP stdio', () => {
  beforeAll(async () => {
    await client.connect(new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('mcp/server.mjs', root))],
      cwd: fileURLToPath(root),
    }));
  });
  afterAll(async () => client.close());

  it('道具は読み取り専用3本で、外部操作を宣言しない', async () => {
    const { tools } = await client.listTools();
    expect(tools.map(tool => tool.name).sort()).toEqual(['check_roundtrip', 'find_stops', 'list_schools']);
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false, openWorldHint: false });
    }
  });

  it('学校と停留所を検索し、配布データのIDを返す', async () => {
    const list = await client.callTool({ name: 'list_schools', arguments: {} });
    expect(list.structuredContent.schools).toEqual(dataset.data.schools);
    const found = await client.callTool({ name: 'find_stops', arguments: { name: '前橋駅' } });
    expect(found.structuredContent.stops.map(stop => stop.stop_id)).toContain(DEFAULTS.stop_id);
    expect(found.structuredContent.data_version).toEqual(dataset.data.data_version);
  });

  it('同条件の往復と資料の版が静的APIおよびブラウザーと一致し、指定時刻も計算する', async () => {
    const school_id = 'D110210000610';
    const args = { stop_id: DEFAULTS.stop_id, school_id, date: DEFAULTS.date, school_start: '08:30', club_end: '18:00' };
    const call = await client.callTool({ name: 'check_roundtrip', arguments: args });
    const fixture = read(`site/api/v1/default/${args.stop_id}.json`);
    expect(call.structuredContent.results).toEqual(fixture.results.filter(s => s.school_id === school_id));
    expect(call.structuredContent.data_version).toEqual(fixture.data_version);
    const changed = { ...args, club_end: '19:00' };
    const fresh = await client.callTool({ name: 'check_roundtrip', arguments: changed });
    const expected = compareSchools(dataset, changed, school_id);
    expect(fresh.structuredContent).toEqual(expected);
    expect(fresh.structuredContent.results[0].return.first).toBeNull();
    expect(JSON.parse(fresh.content[0].text)).toEqual(expected);
  });
});
