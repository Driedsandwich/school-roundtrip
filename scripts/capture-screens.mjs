import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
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
  after: { club_end: '19:00', checked_detail_school_id: 'D110210000610' },
  viewports: [],
};
const measure = page => page.evaluate(() => {
  const visible = [...document.querySelectorAll('button, input, select, summary, a[href]')]
    .map(el => el.getBoundingClientRect()).filter(rect => rect.width > 0 && rect.height > 0);
  const client = document.documentElement.clientWidth;
  const cards = [...document.querySelectorAll('.school')];
  const ends = selector => cards.filter(card => {
    const bounds = card.querySelector(selector).getBoundingClientRect();
    return bounds.top >= 0 && bounds.bottom <= innerHeight;
  }).length;
  return {
    visible_school_timelines: ends('.timeline'),
    visible_return_panels: ends('.return-box'),
    viewport_width_px: innerWidth,
    document_client_width_px: client,
    document_scroll_width_px: document.documentElement.scrollWidth,
    body_scroll_width_px: document.body.scrollWidth,
    overflow_px: Math.max(0, document.documentElement.scrollWidth - client, document.body.scrollWidth - client),
    smallest_target_height_px: Math.floor(Math.min(...visible.map(rect => rect.height))),
    smallest_target_width_px: Math.floor(Math.min(...visible.map(rect => rect.width))),
  };
});
const waitForFonts = page => page.evaluate(() => document.fonts.ready.then(() => undefined));
const contrastChecks = page => page.evaluate(() => {
  const tokens = getComputedStyle(document.documentElement);
  const luminance = name => {
    const hex = tokens.getPropertyValue('--' + name).trim().slice(1);
    const values = hex.length === 3 ? [...hex].map(value => value.repeat(2)) : hex.match(/../g);
    return values.map(value => {
      const s = parseInt(value, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }).reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const contrast = (fg, bg) => {
    const levels = [luminance(fg), luminance(bg)];
    return (Math.max(...levels) + 0.05) / (Math.min(...levels) + 0.05);
  };
  return {
    input_border_on_white: contrast('control', 'paper'),
    timeline_rail_on_white: contrast('control', 'paper'),
    supporting_text_on_white: contrast('muted', 'paper'),
    supporting_text_on_page: contrast('muted', 'bg'),
    white_text_on_return_band: contrast('paper', 'accent'),
  };
});
const toggleConditions = async page => {
  const edit = page.locator('#edit-conditions');
  if (await edit.isVisible()) await edit.click();
};
const toTop = page => page.evaluate(() => window.scrollTo(0, 0));
const clubEnd = page => page.locator('#club-end');
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  });
  report.browser_version = browser.version();
  const missing = await fetch(origin + report.entry + 'missing/path/');
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), new RegExp('href="' + report.entry + '"'));
  report.deep_404_status = missing.status;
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


      await page.goto(origin + report.entry);
      await school.waitFor({ state: 'visible' });
      assert.equal(await page.locator('article.school').count(), 10);
      assert.match(await mainReturn.innerText(), /18:52/);
      assert.match(await summary.innerText(), /朝・帰りとも乗れる 2校（対象10校）/);
      assert.match(await summary.innerText(), /帰りに乗れる便なし 2校/);
      assert.match(await summary.innerText(), /区間に直通便なし 2校/);
      assert.match(await page.locator('#compact-stop').textContent(), /前橋駅北口 6番のりば/);
      assert.match(await page.locator('.school').filter({ hasText: '前橋工業高校' }).locator('.timeline').innerText(), /直通なし/);
      const initialPath = `${viewport.width}-initial.png`;
      await waitForFonts(page);
      if (!report.contrast_ratios) {
        const ratios = await contrastChecks(page);
        assert.ok(ratios.input_border_on_white >= 3);
        assert.ok(ratios.timeline_rail_on_white >= 3);
        assert.ok(ratios.supporting_text_on_white >= 4.5);
        assert.ok(ratios.supporting_text_on_page >= 4.5);
        assert.ok(ratios.white_text_on_return_band >= 4.5);
        report.contrast_ratios = Object.fromEntries(Object.entries(ratios)
          .map(([key, ratio]) => [key, Number(ratio.toFixed(2))]));
      }
      const initial = await measure(page);
      assert.ok(initial.visible_school_timelines >= 2);
      assert.ok(initial.visible_return_panels >= 2);
      await page.screenshot({ path: fileURLToPath(new URL(initialPath, folder)), animations: 'disabled' });

      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), viewport.width === 390 ? 'edit-conditions' : 'reset');
      assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'solid');
      if (viewport.width === 390) {
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('#edit-conditions').getAttribute('aria-expanded'), 'true');
        await page.keyboard.press('Tab');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'reset');
      }
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'stop-search');

      await clubEnd(page).fill('07:00');
      await clubEnd(page).press('Enter');
      assert.ok(await clubEnd(page).evaluate(el => document.activeElement === el));
      assert.match(await page.locator('#error').innerText(), /直前の有効な条件/);
      assert.match(await mainReturn.innerText(), /18:52/);
      await clubEnd(page).fill('1900');
      assert.equal(await clubEnd(page).inputValue(), '19:00');
      await clubEnd(page).press('Enter');
      assert.ok(await clubEnd(page).evaluate(el => document.activeElement === el));
      assert.ok(await page.locator('#error').isHidden());
      await toggleConditions(page);
      assert.match(await mainReturn.innerText(), /帰りの便なし/);
      assert.match(await summary.innerText(), /帰りに乗れる便なし 4校/);
      assert.match(await summary.innerText(), /部活終了＋徒歩で乗れる直通便なし 2校/);
      const girls = page.locator('.school').filter({ hasText: '前橋女子高校' });
      assert.match(await girls.locator('.return-box').innerText(), /最終 19:01発。 徒歩を含めると最終便に間に合わない/);
      await toTop(page);
      await waitForFonts(page);
      const changed = await measure(page);
      assert.ok(changed.visible_return_panels >= 2);
      const changedPath = `${viewport.width}-after-club-end.png`;
      await page.screenshot({ path: fileURLToPath(new URL(changedPath, folder)), animations: 'disabled' });

      await school.getByRole('button', { name: '前橋市立前橋高校の詳細' }).click();
      assert.match(await school.locator('.detail-content').innerText(), /最終便\s+18:52/);
      const schoolDetails = await measure(page);
      await toggleConditions(page);
      await page.locator('#stop-search').fill('けやきウォーク南');
      assert.match(await page.locator('#stop-hint').innerText(), /2件/);
      await page.locator('#stop').selectOption('006003_01');
      assert.match(await page.locator('#selected-stop').innerText(), /けやきウォーク南/);
      await page.locator('#stop-search').fill('下細井町');
      await page.locator('#stop').selectOption('005004_02');
      assert.match(await page.locator('#selected-stop').innerText(), /ポール向かい側でお待ちください/);
      const longStop = await measure(page);
      await page.locator('#service-date').fill('20271001');
      assert.equal(await page.locator('#service-date').inputValue(), '2027-10-01');
      await page.locator('#service-date').press('Enter');
      assert.match(await summary.innerText(), /時刻表の有効期間外/);
      assert.match(await school.locator('.timeline').innerText(), /期間外/);
      await page.locator('#reset').click();
      assert.match(await mainReturn.innerText(), /18:52/);
      await page.locator('#school-start').fill('0810');
      await page.locator('#school-start').blur();
      assert.match(await school.locator('.school-stop').innerText(), /始業に間に合う便なし/);
      await page.locator('#reset').click();
      await page.locator('.walk-settings summary').click();
      await page.locator('#walk-factor').fill('1.8');
      await page.locator('#walk-factor').blur();
      assert.match(await page.locator('#walk-values').innerText(), /距離 1\.8倍/);
      await page.locator('#walk-speed').fill('60');
      await page.locator('#walk-speed').blur();
      assert.match(await page.locator('#walk-values').innerText(), /60m\/分/);
      assert.match(await school.locator('.school-stop').innerText(), /始業に間に合う便なし/);
      await waitForFonts(page);
      const expanded = await measure(page);

      for (const bounds of [initial, changed, schoolDetails, longStop, expanded]) {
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
        expanded_school_details: schoolDetails,
        expanded_walking_settings: expanded,
        selected_long_stop: longStop,
        screenshots: 2,
        console_or_http_errors: errors.length,
        external_requests: external.length,
        local_json_requests: dataRequests,
        cookies: 0,
        checked_operations: ['club_end', 'school_details', 'stop_name_filter', 'stop_selection',
          'long_stop_label', 'invalid_input', 'keyboard_focus', 'outside_feed_date', 'reset', 'school_start', 'walk_factor', 'walk_speed'],
      });
    } finally {
      await context.close();
    }
  }
  const widths = Object.values(report.viewports.find(item => item.viewport.width === 390))
    .filter(value => value?.overflow_px !== undefined).map(value => value.overflow_px);
  if (process.argv.includes('--cross-browser')) {
    report.engines_390 = {};
    for (const [name, engine] of Object.entries({ webkit, firefox })) {
      let alternate;
      try {
        alternate = await engine.launch();
        const page = await alternate.newPage({ viewport: { width: 390, height: 844 },
          deviceScaleFactor: 1, locale: 'ja-JP', timezoneId: 'Asia/Tokyo',
          isMobile: name === 'webkit', hasTouch: true });
        await page.goto(origin + report.entry);
        await page.locator('article.school').first().waitFor();
        await waitForFonts(page);
        const initial = await measure(page);
        await toggleConditions(page);
        await clubEnd(page).fill('19:00');
        await clubEnd(page).press('Enter');
        await toggleConditions(page);
        assert.match(await page.locator('#summary').innerText(), /帰りに乗れる便なし 4校/);
        await toTop(page);
        await waitForFonts(page);
        const changed = await measure(page);
        await toggleConditions(page);
        await page.locator('.walk-settings summary').click();
        await waitForFonts(page);
        const expanded = await measure(page);
        assert.ok([initial, changed, expanded].every(bounds => bounds.viewport_width_px === 390));
        const overflow = Math.max(initial.overflow_px, changed.overflow_px, expanded.overflow_px);
        widths.push(overflow);
        report.engines_390[name] = { browser_version: alternate.version(), mobile_emulation: name === 'webkit',
          initial, after_club_end: changed, expanded_conditions: expanded, overflow_px: overflow };
      } catch (cause) {
        if (alternate) throw cause;
        report.engines_390[name] = { status: 'launch_failed' };
        console.error(cause);
      } finally {
        await alternate?.close();
      }
    }
  }
  report.overflow_390_px = Math.max(...widths);
  await writeFile(new URL('check.json', folder), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} finally {
  await browser?.close();
  server.close();
}
