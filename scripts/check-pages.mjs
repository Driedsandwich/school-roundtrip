import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { DEFAULTS } from '../site/assets/compare.js';
import { PROJECT_PATH, siteServer } from './serve.mjs';

const server = siteServer({ projectOnly: true });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const local = new URL(PROJECT_PATH, `http://127.0.0.1:${server.address().port}`);
const published = new URL(PROJECT_PATH, 'https://driedsandwich.github.io');
const checked = new Map();
const mime = {
  html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json',
  txt: 'text/plain', svg: 'image/svg+xml', woff2: 'font/woff2',
};

async function get(url, { status = 200, type = mime[url.pathname.split('.').at(-1)] ?? mime.html } = {}) {
  assert.equal(url.origin, local.origin);
  assert.ok(url.pathname.startsWith(PROJECT_PATH), url.pathname);
  assert.equal(url.search, '');
  if (!checked.has(url.pathname)) {
    const response = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
    assert.equal(response.status, status, url.pathname);
    assert.equal(response.headers.get('content-type')?.split(';')[0], type, url.pathname);
    checked.set(url.pathname, { status, body: Buffer.from(await response.arrayBuffer()) });
  }
  return checked.get(url.pathname).body;
}

const htmlLinks = html => [...html.matchAll(/<(\w+)\b[^>]*?\b(href|src)="([^"]+)"/g)]
  // Source links are opened by the reader. Check resources served by the local site.
  .filter(([, tag, attribute, href]) => !(tag === 'a' && attribute === 'href' && href.startsWith('https://')))
  .map(([, , , href]) => href);
const json = async url => JSON.parse(await get(url));

try {
  const rootResponse = await fetch(new URL('/', local), { redirect: 'manual' });
  assert.equal(rootResponse.status, 404);
  await rootResponse.arrayBuffer();
  const moved = await fetch(new URL(PROJECT_PATH.slice(0, -1), local), { redirect: 'manual' });
  assert.equal(moved.status, 302);
  assert.equal(moved.headers.get('location'), PROJECT_PATH);
  await moved.arrayBuffer();

  const home = (await get(local)).toString('utf8');
  assert.match(home, /<title>通える高校・帰れる放課後<\/title>/);
  const homeLinks = htmlLinks(home);
  for (const href of homeLinks) await get(new URL(href, local));

  const appUrl = new URL('assets/app.js', local);
  const app = (await get(appUrl)).toString('utf8');
  const appLinks = [...app.matchAll(/(?:from |new URL\()'([^']+)'/g)].map(match => match[1]);
  for (const href of appLinks) await get(new URL(href, appUrl));

  const fontsUrl = new URL('assets/fonts/index.css', local);
  const css = (await get(fontsUrl)).toString('utf8');
  const fontLinks = [...css.matchAll(/url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/g)].map(match => match[1]);
  assert.ok(fontLinks.length > 0);
  await Promise.all([...new Set(fontLinks)].map(href => get(new URL(href, fontsUrl))));

  const indexUrl = new URL('api/v1/index.json', local);
  const { endpoints } = await json(indexUrl);
  const { default_by_stop: defaults, ...links } = endpoints;
  const catalogUrls = new Set();
  for (const href of Object.values(links)) {
    const url = new URL(href, indexUrl);
    await get(url);
    catalogUrls.add(url.pathname);
  }
  const { stops } = await json(new URL(links.stops, indexUrl));
  assert.deepEqual(defaults.map(entry => entry.stop_id).sort(), stops.map(stop => stop.stop_id).sort());
  assert.ok(defaults.some(entry => entry.stop_id === DEFAULTS.stop_id));
  for (let start = 0; start < defaults.length; start += 16) {
    await Promise.all(defaults.slice(start, start + 16).map(async ({ stop_id, href }) => {
      const url = new URL(href, indexUrl);
      const comparison = await json(url);
      assert.equal(comparison.origin.stop_id, stop_id);
      assert.equal(comparison.conditions.stop_id, stop_id);
      assert.equal(comparison.results.length, comparison.summary.school_count);
      catalogUrls.add(url.pathname);
    }));
  }

  const aiUrl = new URL('llms.txt', local);
  const ai = (await get(aiUrl)).toString('utf8');
  const aiLinks = [...ai.matchAll(/\]\((https:\/\/[^)]+)\)/g)].map(match => new URL(match[1]));
  assert.ok(aiLinks.length > 0);
  for (const url of aiLinks) {
    assert.equal(url.origin, published.origin);
    await get(new URL(url.pathname, local));
  }

  const openapiUrl = new URL('openapi.json', local);
  const api = await json(openapiUrl);
  assert.equal(api.openapi, '3.1.0');
  const [absolute, relative] = api.servers.map(entry => entry.url);
  assert.equal(new URL(relative, new URL('openapi.json', published)).href, absolute);
  const localApiRoot = new URL(relative, openapiUrl).pathname;
  const described = new Set();
  for (const [path, methods] of Object.entries(api.paths)) {
    assert.deepEqual(Object.keys(methods), ['get']);
    assert.ok(methods.get.responses['200'].content['application/json'].schema.$ref);
    const paths = path.includes('{stop_id}') ? defaults.map(({ stop_id }) => path.replace('{stop_id}', stop_id)) : [path];
    for (const resource of paths) described.add(localApiRoot + resource);
  }
  assert.deepEqual(described, new Set([...catalogUrls].filter(path => path.startsWith(localApiRoot + '/'))));

  const missingUrl = new URL('missing/deep/document/', local);
  const missing = await get(missingUrl, { status: 404 });
  assert.deepEqual(missing, await readFile(new URL('../site/404.html', import.meta.url)));
  const missingLinks = htmlLinks(missing.toString('utf8')).map(href => new URL(href, missingUrl));
  assert.ok(missingLinks.some(url => url.href === local.href));
  for (const url of missingLinks) await get(url);

  const example = defaults.find(entry => entry.stop_id === DEFAULTS.stop_id);
  const entryPoints = [local, indexUrl, new URL(example.href, indexUrl), aiUrl, openapiUrl, missingUrl];
  console.log(JSON.stringify({
    project_path: PROJECT_PATH,
    entry_points: Object.fromEntries(entryPoints.map(url => [url.pathname, checked.get(url.pathname).status])),
    site_links: homeLinks.length,
    app_links: appLinks.length,
    font_links: fontLinks.length,
    llms_links: aiLinks.length,
    catalog_resources: catalogUrls.size,
    openapi_get_resources: described.size,
    responses_checked: checked.size,
  }, null, 2));
} finally {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}
