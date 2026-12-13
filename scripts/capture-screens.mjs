import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { siteServer } from './serve.mjs';
import { DEFAULTS } from '../site/assets/compare.js';

const folder = new URL('../submission/screens/', import.meta.url);
await mkdir(folder, { recursive: true });
const server = siteServer();
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = `http://127.0.0.1:${server.address().port}`;
const report = {
  engine: 'Chromium',
  playwright: JSON.parse(await readFile(
    new URL('../node_modules/playwright/package.json', import.meta.url), 'utf8')).version,
  entry: '/school-roundtrip/',
  initial: { stop_id: DEFAULTS.stop_id, date: DEFAULTS.date, school_start: DEFAULTS.school_start, club_end: DEFAULTS.club_end },
  after: { club_end: '19:00', detail_school_id: 'D110210000610' },
  viewports: [],
};
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  });
  report.browser_version = browser.version();
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'ja-JP',
      timezoneId: 'Asia/Tokyo', isMobile: viewport.width === 390, hasTouch: viewport.width === 390 });
    try {
      const errors = [];
      const external = [];
      const local = [];
      await context.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== origin) {
          external.push(request.url());
          await route.abort();
        } else {
          local.push({ method: request.method(), path: url.pathname, query: url.search });
          await route.continue();
        }
      });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
      });
      const school = page.locator('[data-school="D110210000610"]');
      const mainReturn = school.locator('.return-main');
      const summary = page.locator('#summary');
      const measure = () => page.evaluate(() => {
        const visible = [...document.querySelectorAll('button, input, select, summary, a[href]')]
          .map(el => el.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0);
        const client = document.documentElement.clientWidth;
        return {
          viewport_width_px: innerWidth,
          document_client_width_px: client,
          document_scroll_width_px: document.documentElement.scrollWidth,
          body_scroll_width_px: document.body.scrollWidth,
          overflow_px: Math.max(0, document.documentElement.scrollWidth - client, document.body.scrollWidth - client),
          smallest_target_height_px: Math.floor(Math.min(...visible.map(rect => rect.height))),
          smallest_target_width_px: Math.floor(Math.min(...visible.map(rect => rect.width))),
        };
      });

      await page.goto(origin + report.entry);
      await school.waitFor({ state: 'visible' });
      assert.equal(await page.locator('article.school').count(), 10);
      assert.match(await mainReturn.innerText(), /18:52/);
      assert.match(await summary.innerText(), /2校は帰りの便なし/);
      const initialPath = `${viewport.width}-initial.png`;
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const initial = await measure();
      await page.screenshot({ path: fileURLToPath(new URL(initialPath, folder)), animations: 'disabled' });

      await page.locator('#club-end').fill('1900');
      assert.equal(await page.locator('#club-end').inputValue(), '19:00');
      await page.locator('#club-end').blur();
      await school.getByRole('button', { name: '前橋市立前橋高校の詳細' }).click();
      assert.match(await mainReturn.innerText(), /帰りの便なし/);
      assert.match(await school.locator('.detail-content').innerText(), /最終便\s+18:52/);
      assert.match(await summary.innerText(), /4校は帰りの便なし/);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const changed = await measure();
      const changedPath = `${viewport.width}-after-club-end.png`;
      await page.screenshot({ path: fileURLToPath(new URL(changedPath, folder)), animations: 'disabled' });

      await page.locator('#stop-search').fill('けやきウォーク南');
      assert.match(await page.locator('#stop-hint').innerText(), /2件/);
      await page.locator('#stop').selectOption('006003_01');
      assert.match(await page.locator('#context').innerText(), /けやきウォーク南/);
      await page.locator('#service-date').fill('20271001');
      assert.equal(await page.locator('#service-date').inputValue(), '2027-10-01');
      await page.locator('#service-date').blur();
      assert.match(await summary.innerText(), /データなし/);
      await page.locator('#reset').click();
      assert.match(await mainReturn.innerText(), /18:52/);
      await page.locator('#school-start').fill('0810');
      await page.locator('#school-start').blur();
      assert.match(await school.locator('.school-stop').innerText(), /始業に間に合う便なし/);
      await page.locator('#reset').click();
      await page.locator('.walk-settings summary').click();
      await page.locator('#walk-factor').fill('1.8');
      await page.locator('#walk-factor').blur();
      assert.match(await page.locator('#walk-values').innerText(), /係数 1\.8/);
      await page.locator('#walk-speed').fill('60');
      await page.locator('#walk-speed').blur();
      assert.match(await page.locator('#walk-values').innerText(), /60m\/分/);
      assert.match(await school.locator('.school-stop').innerText(), /始業に間に合う便なし/);
      const expanded = await measure();

      for (const bounds of [initial, changed, expanded]) {
        assert.equal(bounds.viewport_width_px, viewport.width);
        assert.equal(bounds.overflow_px, 0);
        assert.ok(bounds.smallest_target_height_px >= 44, JSON.stringify(bounds));
        assert.ok(bounds.smallest_target_width_px >= 44, JSON.stringify(bounds));
      }
      assert.deepEqual(errors, []);
      assert.deepEqual(external, []);
      assert.deepEqual(await context.cookies(), []);
      assert.ok(local.every(request => request.method === 'GET' && request.query === ''));
      const dataRequests = local.filter(request => request.path.endsWith('.json')).map(request => request.path);
      assert.deepEqual(dataRequests, [report.entry + 'assets/data.json']);
      report.viewports.push({
        viewport,
        initial: { png: initialPath, ...initial },
        after_club_end: { png: changedPath, ...changed },
        expanded_walking_settings: expanded,
        screenshots: 2,
        console_or_http_errors: errors.length,
        external_requests: external.length,
        local_json_requests: dataRequests,
        cookies: 0,
        checked_operations: ['club_end', 'school_details', 'stop_name_filter', 'stop_selection',
          'outside_feed_date', 'reset', 'school_start', 'walk_factor', 'walk_speed'],
      });
    } finally {
      await context.close();
    }
  }
  report.overflow_390_px = Math.max(...Object.entries(report.viewports.find(item => item.viewport.width === 390))
    .filter(([, value]) => value?.overflow_px !== undefined).map(([, value]) => value.overflow_px));
  await writeFile(new URL('check.json', folder), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server.close();
}
