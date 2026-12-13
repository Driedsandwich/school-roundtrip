import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [html, factText, numberDoc, formDoc] = await Promise.all([
  read('index.html'), read('../submission/facts.json'), read('NUMBERS.md'), read('FORM_FIELDS.md'),
]);
const facts = JSON.parse(factText);
const digits = /\p{Decimal_Number}/u;
const formNumber = /P29|\d{4}-\d{2}-\d{2}|\d{2}:\d{2}|\d+(?:,\d{3})*(?:\.\d+)?/g;

function factAt(path) {
  let value = facts;
  for (const key of path.split('.')) {
    assert(value && Object.hasOwn(value, key), `Unknown facts path: ${path}`);
    value = value[key];
  }
  assert(['number', 'string'].includes(typeof value), `Not a scalar fact: ${path}`);
  return value;
}

function matches(print, value, project, path) {
  switch (project) {
    case 'token':
      assert(typeof value === 'string', `Token requires a string: ${path}`);
      return value.match(/[A-Za-z]*\d+(?:\.\d+)?/g)?.includes(print);
    case 'key':
      // The inspection width is encoded in overflow_390_px, whose value is the overflow measured at that width.
      return path.match(/^checks\.overflow_(\d+)_px$/)?.[1] === print;
    case undefined:
      return typeof value === 'number'
        ? print === String(value) || print === new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 }).format(value)
        : print === value;
    default:
      throw new Error(`Unknown fact projection: ${project}`);
  }
}

const slides = [...html.matchAll(/<section\b[^>]*\bclass="slide\b[^"]*"[^>]*>([\s\S]*?)<\/section>/g)];
assert(slides.length, 'Expected section.slide elements');
const rows = [];
const factElement = /<([a-z][\w-]*)\b[^>]*\bdata-fact="([^"]+)"([^>]*)>([^<>]+)<\/\1>/g;
const unitAfter = /^(?:<\/[\w-]+>)*(校|件|ファイル|道具|標柱|路線|便|停車時刻|日|点|組|分|px|m\/分|m)/;
for (const [i, [, slide]] of slides.entries()) {
  const page = i + 1;
  const checked = slide.replace(factElement, (whole, tag, path, attrs, display, offset) => {
    const value = factAt(path);
    const project = attrs.match(/\bdata-project="([^"]+)"/)?.[1];
    const print = display.trim();
    assert(digits.test(print) && matches(print, value, project, path),
      `Page ${page}: "${print}" does not match ${path} = "${value}"`);
    const unit = slide.slice(offset + whole.length).match(unitAfter)?.[1] ?? '';
    rows.push([page, print + unit, path, value]);
    return '';
  });
  assert(!checked.includes('data-fact='), `Page ${page}: invalid fact markup`);
  const accessibleText = [...slide.matchAll(/\b(?:alt|aria-label|title)="([^"]*)"/g)].map(([, caption]) => caption);
  const text = checked.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '');
  assert(!/&#(?:x[0-9a-f]+|\d+);/i.test(text), `Page ${page}: write numeric text literally`);
  const untracked = [text, ...accessibleText].join(' ').match(digits);
  assert(!untracked, `Page ${page}: untracked numeric text near "${untracked?.input.slice(Math.max(0, untracked.index - 10), untracked.index + 20)}"`);
}

const formPaths = {
  作品概要: ['schools', 'scope.policy.school_point#token'],
  実用度: ['scope.default_origin#token', 'scope.policy.date', 'scope.policy.school_start', 'scope.policy.club_end',
    'example.no_return_by_club_end.8.club_end', 'example.no_return_by_club_end.10.club_end',
    'example.baseline.roundtrip_count', 'example.no_return_by_club_end.8.roundtrip_count', 'example.no_return_by_club_end.10.roundtrip_count'],
  完成度: ['rows.stops', 'rows.routes', 'rows.trips', 'rows.stop_times', 'checks.tests_total', 'checks.tests_passed',
    'checks.tests_failed', 'checks.tsc_errors', 'checks.screen_pngs', 'checks.overflow_390_px#key', 'checks.overflow_390_px'],
  挑戦度: ['checks.api_files', 'checks.mcp_tools'],
};
const fields = [...formDoc.matchAll(/^## (.+)\n\n([\s\S]*?)\n\n字数（空白を除く） (\d+)$/gm)];
assert.deepEqual(fields.map(([, name]) => name), Object.keys(formPaths), 'Missing, extra or reordered form fields');
const formChars = {};
for (const [, name, body, statedCount] of fields) {
  const count = [...body.replace(/\s/gu, '')].length;
  assert(count > 0 && count <= 200 && count === Number(statedCount), `${name}: invalid character count (${count})`);
  formChars[name] = count;
  const numbers = body.match(formNumber) ?? [];
  assert(!digits.test(body.replace(formNumber, '')), `${name}: untracked numeric text`);
  assert.equal(numbers.length, formPaths[name].length, `${name}: number of numeric entries`);
  for (const [i, reference] of formPaths[name].entries()) {
    const [path, projection] = reference.split('#');
    assert(matches(numbers[i], factAt(path), projection, path), `${name}: ${numbers[i]} differs from ${path}`);
  }
}

const table = [
  '<!-- numbers:start -->',
  '',
  '| 頁 | 資料での書き方 | facts.json の欄 | 欄の値 |',
  '| ---: | --- | --- | --- |',
  ...rows.map(([page, print, path, value]) => `| ${page} | ${print} | \`${path}\` | \`${value}\` |`),
  '',
  '<!-- numbers:end -->',
].join('\n');
const tableRegion = /<!-- numbers:start -->[\s\S]*?<!-- numbers:end -->/;
assert(tableRegion.test(numberDoc), 'NUMBERS.md must contain a generated table region');
const updated = numberDoc.replace(tableRegion, () => table);
if (process.argv.includes('--write-table')) {
  await writeFile(new URL('NUMBERS.md', import.meta.url), updated);
} else {
  assert.equal(updated, numberDoc, 'NUMBERS.md differs from index.html. Run with --write-table to update the table.');
}
const corrections = numberDoc.split('## 改訂原稿から直した箇所')[1] ?? '';
const fixedFromDraft = corrections.split('\n').filter(line => line.startsWith('| ') && !/^\| (箇所|---)/.test(line)).length;
console.log(JSON.stringify({
  pages: slides.length,
  numbers: { total: rows.length, matched: rows.length, fixed_from_draft: fixedFromDraft },
  form_chars: formChars,
}));
