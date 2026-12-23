import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const defaultComparisonPath = '../site/api/v1/default/001007_06.json';
const [html, factText, numberDoc, formDoc, sourceDoc, comparisonText] = await Promise.all([
  read('index.html'), read('../submission/facts.json'), read('NUMBERS.md'), read('FORM_FIELDS.md'), read('SOURCES.md'),
  read(defaultComparisonPath),
]);
const facts = JSON.parse(factText);
const comparison = JSON.parse(comparisonText);
const schoolCount = comparison.results.length;
const noReturnService = comparison.results.filter(
  school => school.return.reason?.code === 'no_trip_serves_stops',
).length;
const missingReturnAtDefault = comparison.results.filter(school => !school.return.first).length;
const roundtripAtDefault = comparison.results.filter(school => school.outbound.trip && school.return.first).length;
const { club_end: defaultEnd } = comparison.conditions;
assert.equal(schoolCount, facts.schools);
assert.equal(defaultEnd, facts.scope.policy.club_end);
assert.equal(missingReturnAtDefault, comparison.summary.no_return_count);
assert.equal(roundtripAtDefault, comparison.summary.roundtrip_count);
assert.equal(noReturnService, facts.example.baseline_no_return_reasons.no_trip_serves_stops);
assert.equal(missingReturnAtDefault, facts.example.baseline.no_return_count);
assert.equal(roundtripAtDefault, facts.example.baseline.roundtrip_count);
const apiSource = `[既定比較JSON](${defaultComparisonPath})`;
const comparisonCounts = new Map();
for (const [index, { club_end, roundtrip_count, no_return_count }] of facts.example.no_return_by_club_end.entries()) {
  if (club_end < defaultEnd) continue;
  const isDefault = club_end === defaultEnd;
  if (isDefault) {
    assert.equal(roundtrip_count, roundtripAtDefault);
    assert.equal(no_return_count, missingReturnAtDefault);
  }
  const roundtrip = isDefault ? roundtripAtDefault : roundtrip_count;
  const missingReturn = isDefault ? missingReturnAtDefault : no_return_count;
  const counts = {
    roundtrip,
    return_only: schoolCount - missingReturn - roundtrip,
    missed_return: missingReturn - noReturnService,
    no_return_service: noReturnService,
  };
  assert(Object.values(counts).every(count => Number.isSafeInteger(count) && count >= 0), `Invalid counts for ${club_end}`);
  const factPath = `example.no_return_by_club_end.${index}`;
  const roundtripSource = `facts.json · \`${factPath}.roundtrip_count\``;
  const missingReturnSource = `facts.json · \`${factPath}.no_return_count\``;
  const sourcesByCount = {
    roundtrip: roundtripSource,
    return_only: `${apiSource} ＋ ${roundtripSource} ＋ \`${factPath}.no_return_count\``,
    missed_return: `${apiSource} ＋ ${missingReturnSource}`,
    no_return_service: apiSource,
  };
  for (const [key, value] of Object.entries(counts)) {
    comparisonCounts.set(`${club_end}.${key}`, { value, source: isDefault ? apiSource : sourcesByCount[key] });
  }
}
const digits = /\p{Decimal_Number}/u;
const formNumber = /P29|\d{4}-\d{2}-\d{2}|\d{2}:\d{2}|\d+(?:,\d{3})*(?:\.\d+)?/g;
const sources = new Map();
for (const [index, line] of sourceDoc.split('\n').entries()) {
  const entry = line.match(/^- <a id="([\w-]+)"><\/a>\*\*([^*]+)\*\*/);
  if (!entry) continue;
  const [, id, value] = entry;
  assert(!sources.has(id), `Duplicate source anchor: ${id}`);
  sources.set(id, { line: index + 1, value });
}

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
const pageById = new Map(slides.map(([section], index) => [section.match(/^<section\b[^>]*\sid="([\w-]+)"/)?.[1], index + 1]));
assert(pageById.size === slides.length && !pageById.has(undefined), 'Expected a unique ID for each slide');
const rows = [];
const numberElement = /<([a-z][\w-]*)\b[^>]*\bdata-(fact|source|api|page)="([^"]+)"([^>]*)>([^<>]+)<\/\1>/g;
const unitAfter = /^(?:\s*<\/[\w-]+>)*(校|件|年|割|ファイル|道具|のりば|標柱|路線|便|停車時刻|日|頁|点|組|分|px|m\/分|m)/;

function checkNumber(location, print, reference, project, unit = '') {
  assert(digits.test(print), `${location}: expected a number in "${print}"`);
  if (reference.startsWith('page:')) {
    const id = reference.slice('page:'.length);
    assert(pageById.has(id) && !project, `${location}: invalid page reference ${id}`);
    const page = pageById.get(id);
    assert.equal(print, String(page), `${location}: ${id} is on page ${page}`);
    rows.push([location, print + unit, `[資料の参照先](index.html#${id})`, `\`${page}\``]);
    return;
  }
  if (reference.startsWith('api:')) {
    const id = reference.slice('api:'.length);
    const entry = comparisonCounts.get(id);
    assert(entry && !project, `${location}: invalid comparison reference ${id}`);
    assert.equal(print, String(entry.value), `${location}: ${id} does not match the comparison data`);
    rows.push([location, print + unit, `${entry.source} · \`${id}\``, `\`${entry.value}\``]);
    return;
  }
  if (reference.startsWith('source:')) {
    const id = reference.slice('source:'.length);
    const source = sources.get(id);
    assert(source && (!project || project === 'label'), `${location}: invalid source reference ${id}`);
    const expected = project === 'label' ? [source.value] : source.value.match(formNumber);
    assert.deepEqual(expected, [print], `${location}: "${print}" does not match SOURCES.md line ${source.line} = "${source.value}"`);
    rows.push([location, print + unit, `[SOURCES.md L${source.line}](SOURCES.md#${id})`, `\`${source.value}\``]);
    return;
  }
  const value = factAt(reference);
  assert(matches(print, value, project, reference),
    `${location}: "${print}" does not match ${reference} = "${value}"`);
  rows.push([location, print + unit, `facts.json · \`${reference}\``, `\`${value}\``]);
}

for (const [i, [, slide]] of slides.entries()) {
  const page = i + 1;
  const checked = slide.replace(numberElement, (whole, tag, kind, path, attrs, display, offset) => {
    const project = attrs.match(/\bdata-project="([^"]+)"/)?.[1];
    const unit = slide.slice(offset + whole.length).match(unitAfter)?.[1] ?? '';
    checkNumber(`${page}`, display.trim(), kind === 'fact' ? path : `${kind}:${path}`, project, unit);
    return '';
  });
  assert(!/\bdata-(fact|source|api|page)=/.test(checked), `Page ${page}: invalid numeric markup`);
  const accessibleText = [...slide.matchAll(/\b(?:alt|aria-label|title)="([^"]*)"/g)].map(([, caption]) => caption);
  const text = checked.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '');
  assert(!/&#(?:x[0-9a-f]+|\d+);/i.test(text), `Page ${page}: write numeric text literally`);
  const untracked = [text, ...accessibleText].join(' ').match(digits);
  assert(!untracked, `Page ${page}: untracked numeric text near "${untracked?.input.slice(Math.max(0, untracked.index - 10), untracked.index + 20)}"`);
}

const formPaths = {
  作品概要: ['schools'],
  実用度: ['source:maebashi-students', 'source:maebashi-year', 'source:maebashi-info', 'scope.policy.date', 'scope.policy.school_start', 'source:maebashi-north-origin', 'example.no_return_by_club_end.4.club_end', 'schools', 'example.no_return_by_club_end.4.roundtrip_count',
    'example.no_return_by_club_end.8.club_end', 'example.no_return_by_club_end.8.roundtrip_count', 'example.no_return_by_club_end.10.club_end', 'example.no_return_by_club_end.10.roundtrip_count'],
  完成度: ['checks.tests_total', 'checks.tests_passed', 'rows.stops', 'scope.policy.date', 'scope.policy.school_start', 'scope.policy.club_end', 'checks.overflow_390_px#key', 'checks.overflow_390_px'],
  挑戦度: [],
};
const fields = [...formDoc.matchAll(/^## (.+)\n\n([\s\S]*?)\n\n字数（空白込み） (\d+)$/gm)];
assert.deepEqual(fields.map(([, name]) => name), Object.keys(formPaths), 'Missing, extra or reordered form fields');
const formChars = {};
for (const [, name, body, statedCount] of fields) {
  const count = [...body].length;
  assert(count > 0 && count <= 200 && count === Number(statedCount), `${name}: invalid character count (${count})`);
  formChars[name] = count;
  const numbers = [...body.matchAll(formNumber)];
  assert(!digits.test(body.replace(formNumber, '')), `${name}: untracked numeric text`);
  assert.equal(numbers.length, formPaths[name].length, `${name}: number of numeric entries`);
  for (const [i, reference] of formPaths[name].entries()) {
    const [path, projection] = reference.split('#');
    const { 0: print, index } = numbers[i];
    const unit = body.slice(index + print.length).match(unitAfter)?.[1] ?? '';
    checkNumber(`応募欄・${name}`, print, path, projection, unit);
  }
}

const table = [
  '<!-- numbers:start -->',
  '',
  '| 掲載箇所 | 資料での書き方 | 照合先 | 根拠の値 |',
  '| --- | --- | --- | --- |',
  ...rows.map(row => `| ${row.join(' | ')} |`),
  '',
  '<!-- numbers:end -->',
].join('\n');
const tableRegion = /<!-- numbers:start -->[\s\S]*?<!-- numbers:end -->/;
assert(tableRegion.test(numberDoc), 'NUMBERS.md must contain a generated table region');
const updated = numberDoc.replace(tableRegion, () => table);
if (process.argv.includes('--write') || process.argv.includes('--write-table')) {
  await writeFile(new URL('NUMBERS.md', import.meta.url), updated);
} else {
  assert.equal(updated, numberDoc, 'NUMBERS.md differs from the deck or form. Run with --write to update the table.');
}
console.log(JSON.stringify({
  pages: slides.length,
  numbers: { total: rows.length, matched: rows.length },
  form_chars: formChars,
}));
