import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const width = 1920;
const height = 1080;
const smallestAllowedFont = 24;
const entry = new URL('./index.html', import.meta.url);
const output = new URL('./out/', import.meta.url);
const pngDir = new URL('png/', output);
const report = {
  ok: false,
  pages: 0,
  pdf_pages: 0,
  overflow: 0,
  min_font_px: null,
  images_ok: false,
  external_requests: 0,
  external_urls: [],
  slides: [],
  errors: [],
};

function inspect({ width, height, smallestAllowedFont }) {
  const epsilon = 0.5;
  return [...document.querySelectorAll('main > section.slide')].map((slide, i) => {
    const frame = slide.getBoundingClientRect();
    const overflow = [];
    if (Math.abs(frame.width - width) > epsilon || Math.abs(frame.height - height) > epsilon) {
      overflow.push({ element: 'section', reason: 'page size', width: frame.width, height: frame.height });
    }
    const outside = rect => rect.width > 0 && rect.height > 0 && (
      rect.left < frame.left - epsilon || rect.top < frame.top - epsilon ||
      rect.right > frame.right + epsilon || rect.bottom > frame.bottom + epsilon
    );
    for (const el of [slide, ...slide.querySelectorAll('*')]) {
      if (!el.getClientRects().length) continue;
      const croppedImage = el.matches('.crop > img') && /^(hidden|clip)$/.test(getComputedStyle(el.parentElement).overflow);
      if (!croppedImage && [...el.getClientRects()].some(outside)) {
        overflow.push({ element: el.className || el.localName, reason: 'element bounds' });
      }
    }

    let minFont = Infinity;
    const smallText = [];
    const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const boxes = [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0);
      if (!boxes.length || getComputedStyle(node.parentElement).visibility === 'hidden') continue;
      const snippet = node.textContent.trim().slice(0, 80);
      if (boxes.some(outside)) overflow.push({ element: snippet, reason: 'text bounds' });
      const size = parseFloat(getComputedStyle(node.parentElement).fontSize);
      minFont = Math.min(minFont, size);
      if (size < smallestAllowedFont) smallText.push({ text: snippet, px: size });
    }
    const images = [...slide.querySelectorAll('img')].map(img => ({
      src: img.getAttribute('src'),
      ok: img.complete && img.naturalWidth > 0 && img.naturalHeight > 0,
    }));
    return { page: i + 1, id: slide.id, overflow, min_font_px: Number.isFinite(minFont) ? minFont : null, small_text: smallText, images };
  });
}

let browser;
const external = new Set();
try {
  await mkdir(pngDir, { recursive: true });
  const { chromium } = await import('playwright').catch(error => {
    if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    return import('playwright-core');
  });
  browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  const isExternal = url => !/^(file:|data:|blob:|about:)/i.test(url);
  await context.route(url => isExternal(url.href), async route => {
    external.add(route.request().url());
    await route.abort();
  });
  await context.addInitScript(() => {
    window.blockedDeckRequests = [];
    window.addEventListener('securitypolicyviolation', event => {
      if (/^(https?|wss?|ftp):/i.test(event.blockedURI)) window.blockedDeckRequests.push(event.blockedURI);
    });
  });

  const page = await context.newPage();
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('request', request => {
    if (isExternal(request.url())) external.add(request.url());
  });
  await page.goto(entry.href, { waitUntil: 'load' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled([...document.images].map(img => img.decode()));
  });

  const limits = { width, height, smallestAllowedFont };
  report.screen = await page.evaluate(inspect, limits);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  report.slides = await page.evaluate(inspect, limits);
  report.pages = report.slides.length;
  const allLayouts = [...report.screen, ...report.slides];
  report.overflow = new Set(allLayouts.filter(slide => slide.overflow.length).map(slide => slide.page)).size;
  const sizes = allLayouts.map(slide => slide.min_font_px).filter(size => size !== null);
  report.min_font_px = sizes.length ? Math.min(...sizes) : null;
  const images = report.slides.flatMap(slide => slide.images);
  report.images_ok = images.length > 0 && images.every(img => img.ok);

  const pdf = await page.pdf({
    path: fileURLToPath(new URL('deck.pdf', output)),
    preferCSSPageSize: true,
    printBackground: true,
  });
  const pdfText = pdf.toString('latin1');
  report.pdf_pages = (pdfText.match(/\/Type\s*\/Page\b/g) ?? []).length;
  const mediaBoxes = [...pdfText.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
  if (mediaBoxes.length !== report.pages || mediaBoxes.some(([, w, h]) => Number(w) !== width * 0.75 || Number(h) !== height * 0.75)) {
    report.errors.push('PDF page dimensions differ from slide dimensions');
  }
  if (/\/URI\s*\(file:/i.test(pdfText)) report.errors.push('PDF contains a local file URL');
  const slides = page.locator('main > section.slide');
  for (let i = 0; i < report.pages; i += 1) {
    const name = String(i + 1).padStart(2, '0') + '.png';
    const png = await slides.nth(i).screenshot({ path: fileURLToPath(new URL(name, pngDir)), animations: 'disabled' });
    if (png.readUInt32BE(16) !== width || png.readUInt32BE(20) !== height) {
      report.errors.push(`PNG ${name} has the wrong dimensions`);
    }
  }
  for (const url of await page.evaluate(() => window.blockedDeckRequests)) external.add(url);

  if (!report.pages || report.pdf_pages !== report.pages) report.errors.push('PDF page count differs from slide count');
  if (report.overflow) report.errors.push('Content exceeds page bounds');
  if (report.min_font_px === null || report.min_font_px < smallestAllowedFont) report.errors.push('Body text must be at least 24px');
  if (!report.images_ok) report.errors.push('Some images could not be decoded');
} catch (error) {
  report.errors.push(error.message);
} finally {
  if (browser) await browser.close().catch(error => report.errors.push(error.message));
  report.external_urls = [...external];
  report.external_requests = external.size;
  if (external.size) report.errors.push('External requests are forbidden');
  report.ok = report.errors.length === 0;
  await writeFile(new URL('check.json', output), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({
    ok: report.ok, pages: report.pages, overflow: report.overflow, min_font_px: report.min_font_px,
    images_ok: report.images_ok, external_requests: report.external_requests, errors: report.errors,
  }));
  if (!report.ok) process.exitCode = 1;
}
