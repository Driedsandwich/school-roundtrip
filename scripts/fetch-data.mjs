import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const raw = new URL('.work/raw/', root);
const manifestPath = new URL('data/manifests/source-manifest.json', root);
const pins = JSON.parse(await readFile(new URL('data/manifests/source-pins.json', root), 'utf8'));
const sha256 = buffer => createHash('sha256').update(buffer).digest('hex');

await mkdir(raw, { recursive: true });
const sources = await Promise.all(pins.inputs.map(async input => {
  const response = await fetch(input.url, { signal: AbortSignal.timeout(90_000) });
  if (!response.ok) throw new Error(`${input.id}: HTTP ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  const retrievedAt = new Date().toISOString();
  const digest = sha256(data);
  if (digest !== input.sha256) throw new Error(`${input.id}: 固定版の SHA-256 と一致しません (${digest})`);
  await writeFile(new URL(input.file, raw), data);
  return { ...input, retrieved_at: retrievedAt, bytes: data.byteLength };
}));
const candidates = await readFile(new URL('data/inputs/schools.csv', root));
const manifest = {
  schema_version: '1.0',
  sources,
  local_inputs: [{
    id: 'school-candidates',
    path: 'data/inputs/schools.csv',
    derived_from: '提供資料 reference/data_a05/schools_candidates.csv（6列を抽出）',
    source_ids: ['nagai-gtfs', 'mlit-p29'],
    bytes: candidates.byteLength,
    sha256: sha256(candidates),
  }],
};
await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(JSON.stringify(manifest, null, 2));
