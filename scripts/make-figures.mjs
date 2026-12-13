import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { figureData, morningAbsenceLabel, returnReasons } from './figure-data.mjs';
import { toSeconds } from '../packages/transit-core/dist/time.js';

const { dataset, comparison, series } = await figureData();
const { origin, conditions, summary, data_version } = comparison;
const css = await readFile(new URL('../site/assets/site.css', import.meta.url), 'utf8');
function token(name) {
  const value = css.match(new RegExp(`^\\s*--${name}:\\s*([^;]+);`, 'm'))?.[1].trim();
  if (!value) throw new Error(`site.css に --${name} がありません。`);
  return value;
}
const [paper, bg, ink, muted, accent, deep, soft, line, track] =
  ['paper', 'bg', 'ink', 'muted', 'accent', 'deep', 'soft', 'line', 'control'].map(token);
const radius = Number.parseInt(token('radius'), 10);
const font = 'Noto Sans JP, Hiragino Kaku Gothic ProN, Yu Gothic, Meiryo, sans-serif';
const source = `永井運輸 GTFS-JP / 国土交通省 国土数値情報 P29（CC BY 4.0、加工）　GTFS SHA-256 ${data_version.gtfs.sha256_prefix}`;
const assumption = `直通便のみ。校地の点までの参考徒歩は直線距離 × ${conditions.walk_factor} ÷（${conditions.walk_speed_m_min} m/分）。門位置は未確認。`;
const esc = value => String(value).replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]
));
function svg(width, height, title, description, content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title description">
  <title id="title">${esc(title)}</title>
  <desc id="description">${esc(description)}</desc>
  <g font-family="${font}" fill="${ink}">
    <rect width="${width}" height="${height}" fill="${paper}"/>
    <rect width="${width}" height="6" fill="${deep}"/>
    ${content.join('\n    ')}
  </g>
</svg>\n`;
}
const text = (x, y, s, options = {}) =>
  `<text x="${x}" y="${y}" font-size="${options.size ?? 17}" font-weight="${options.weight ?? 500}" fill="${options.fill ?? ink}" text-anchor="${options.anchor ?? 'start'}">${esc(s)}</text>`;
const rule = (x1, y1, x2, y2, stroke, width = 1, dash = '') =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const dot = (x, y, fill, stroke = accent, r = 4) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
const rect = (x, y, width, height, color, radius = 0) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${radius}" fill="${color}"/>`;
const hhmm = time => time.time.replace(/:00$/, '');
const shortClock = seconds => `${String(Math.floor(seconds / 3600)).padStart(2, '0')}:00`;
const originLabel = `${origin.stop_name} ${origin.description}`;
const baselineReasons = returnReasons(comparison);
const returnLabels = {
  out_of_feed_period: '帰りは期間外',
  no_service_on_date: '帰りは運行なし',
  no_trip_serves_stops: '帰りは直通なし',
  no_trip_matches_time: '帰りの便なし',
};

function timeline() {
  const title = '10校の一日の時刻線';
  const rows = [...comparison.results].sort((a, b) => {
    const rank = row => row.outbound.trip ? 0 : row.return.first ? 2 : 1;
    return rank(a) - rank(b);
  });
  const start = toSeconds(conditions.school_start);
  const end = toSeconds(conditions.club_end);
  const firstSec = Math.min(start, ...rows.flatMap(s => s.outbound.trip ? [s.outbound.trip.board.sec] : []));
  const lastSec = Math.max(end, ...rows.flatMap(s => s.return.first ? [s.return.first.alight.sec] : []));
  const from = Math.floor(firstSec / 3600) * 3600;
  const to = Math.ceil(lastSec / 3600) * 3600;
  const x = seconds => Number((248 + (seconds - from) / (to - from) * 678).toFixed(2));
  const rowTop = 181;
  const rowHeight = 53;
  const bottom = rowTop + rows.length * rowHeight;
  const parts = [
    text(38, 55, title, { size: 34, weight: 800 }),
    text(39, 87, `${originLabel}　${conditions.date}　始業 ${conditions.school_start} ／ 部活終了 ${conditions.club_end}`, { fill: muted }),
    rect(907, 29, 335, 44, soft, radius),
    text(1074, 58, `朝・帰りとも乗れる ${summary.roundtrip_count}校　帰り便なし ${summary.no_return_count}校`, { anchor: 'middle', size: 16, weight: 750, fill: deep }),
    text(38, 157, '学校', { fill: muted, size: 15, weight: 700 }),
    text(955, 157, '朝の発車 → 家側の停留所着／理由', { fill: muted, size: 15, weight: 700 }),
  ];
  rows.forEach((_, i) => {
    if (i % 2 === 0) parts.push(rect(26, rowTop + i * rowHeight, 1228, rowHeight, bg, radius));
  });
  for (let t = from; t <= to; t += 3600 * 2) {
    parts.push(rule(x(t), rowTop, x(t), bottom, line), text(x(t), 157, shortClock(t), { size: 13, anchor: 'middle', fill: muted }));
  }
  if ((to - from) % 7200 !== 0) {
    parts.push(rule(x(to), rowTop, x(to), bottom, line), text(x(to), 157, shortClock(to), { size: 13, anchor: 'middle', fill: muted }));
  }
  for (const [sec, label] of [[start, `始業 ${conditions.school_start}`], [end, `部活終了 ${conditions.club_end}`]]) {
    parts.push(rule(x(sec), 162, x(sec), bottom, accent, 1.5, '3 5'),
      text(x(sec), 125, label, { size: 15, anchor: 'middle', weight: 750, fill: accent }));
  }

  rows.forEach((row, i) => {
    const y = rowTop + i * rowHeight + 27;
    const school = dataset.schools.get(row.school_id);
    const out = row.outbound.trip;
    const back = row.return.first;
    parts.push(text(38, y + 6, school.short_name, { size: 18, weight: 750 }), rule(x(start), y, x(end), y, track, 2));
    if (out) {
      parts.push(rule(x(out.board.sec), y, x(out.school_arrival.sec), y, accent, 4),
        dot(x(out.board.sec), y, paper), dot(x(out.school_arrival.sec), y, accent));
    } else {
      parts.push(rule(x(start) - 23, y, x(start), y, track, 2, '3 4'));
    }
    if (back) {
      parts.push(rule(x(end), y, x(back.board.sec), y, track, 3),
        rule(x(back.board.sec), y, x(back.alight.sec), y, accent, 7),
        dot(x(back.alight.sec), y, accent));
    } else {
      parts.push(rule(x(end), y, x(to), y, accent, 2, '7 6'), dot(x(to), y, paper));
    }
    const morning = out ? `${hhmm(out.board)}発` : morningAbsenceLabel(row.outbound.reason);
    const home = back ? `${hhmm(back.alight)}着` : returnLabels[row.return.reason.code];
    const earlier = row.return.earlier_last;
    parts.push(text(955, y + (earlier ? 1 : 6), `${morning} → ${home}`, { size: 17, weight: 700, fill: back ? ink : deep }));
    if (earlier) {
      parts.push(text(955, y + 18, `この日の最終便 ${hhmm(earlier.board)}発`, { size: 14, fill: muted }));
    }
  });

  parts.push(
    rule(39, 746, 66, 746, accent, 6), text(76, 751, '最初に乗れる帰り便', { size: 15 }),
    rule(267, 746, 294, 746, track, 2, '3 4'), text(304, 751, '朝側の破線は利用できる朝便なし', { size: 15 }),
    rule(563, 746, 590, 746, accent, 2, '7 6'), text(600, 751, '帰り側の破線は利用できる帰り便なし', { size: 15 }),
    text(885, 751, '期間外は判定できません。', { size: 15 }),
    text(39, 780, `帰り便なしの内訳　区間に直通便なし ${baselineReasons.no_trip_serves_stops ?? 0}校 ／ 部活終了＋徒歩で乗れる直通便なし ${baselineReasons.no_trip_matches_time ?? 0}校`, { size: 15 }),
    text(39, 806, assumption, { size: 15, fill: muted }),
    text(39, 830, source, { size: 15, fill: muted }),
  );
  return svg(1280, 856, title, '横軸に時刻、縦軸に高校10校。行きの便と最初の帰り便を印で示す。朝側の破線は利用できる朝便なし、帰り側の破線は利用できる帰り便なし。期間外は判定できません。', parts);
}

function curve() {
  const title = '部活終了時刻ごとに、帰りの直通便に乗れない高校は何校か';
  const left = 106;
  const right = 1050;
  const top = 188;
  const bottom = 504;
  const max = summary.school_count;
  const x = i => Math.round((left + i * (right - left) / (series.length - 1)) * 10) / 10;
  const y = count => Math.round((bottom - count * (bottom - top) / max) * 10) / 10;
  const parts = [
    text(38, 55, title, { size: 29, weight: 800 }),
    text(39, 86, `${originLabel}　${conditions.date}　始業 ${conditions.school_start}　対象 ${max}校`, { fill: muted }),
    text(39, 116, '区間に直通便がない学校と、直通便はあっても部活終了後に徒歩を含めると乗れない学校の合計。', { size: 16 }),
    text(106, 151, '帰りに乗れる直通便なし（校）', { size: 17, weight: 750, fill: deep }),
  ];
  for (let count = 0; count <= max; count += 2) {
    parts.push(rule(left, y(count), right, y(count), count ? line : track),
      text(left - 18, y(count) + 5, count, { size: 15, anchor: 'end', fill: muted }));
  }
  const points = series.map((item, i) => `${x(i)},${y(item.no_return_count)}`);
  parts.push(`<polygon points="${left},${bottom} ${points.join(' ')} ${right},${bottom}" fill="${soft}"/>`);
  const marked = new Set([conditions.club_end, '19:00']);
  series.forEach((item, i) => {
    const focus = marked.has(item.club_end);
    if (focus) parts.push(rule(x(i), y(item.no_return_count) + 9, x(i), bottom, accent, 1.5, '4 5'));
    if (i % 2 === 0) {
      parts.push(rule(x(i), bottom, x(i), bottom + 7, accent),
        text(x(i), bottom + 29, item.club_end, { anchor: 'middle', size: 15, weight: focus ? 800 : 500, fill: focus ? deep : muted }));
    }
  });
  parts.push(`<polyline points="${points.join(' ')}" fill="none" stroke="${accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`);
  series.forEach((item, i) => {
    const focus = marked.has(item.club_end);
    parts.push(dot(x(i), y(item.no_return_count), focus ? accent : paper, accent, focus ? 7 : 4));
    if (focus || i === 0 || i === series.length - 1) {
      parts.push(text(x(i), y(item.no_return_count) - 19, `${item.no_return_count}校`, {
        anchor: 'middle', size: 19, weight: 800, fill: deep,
      }));
    }
  });
  const first = series[0].club_end;
  const last = series.at(-1).club_end;
  const step = (toSeconds(series[1].club_end) - toSeconds(first)) / 60;
  parts.push(
    text(right, bottom + 56, `部活終了　${first}〜${last}、${step}分きざみ`, { anchor: 'end', size: 16, fill: muted }),
    text(39, 606, '朝の便の有無とは別に集計しています。', { size: 16 }),
    text(39, 633, assumption, { size: 15, fill: muted }),
    text(39, 657, source, { size: 15, fill: muted }),
  );
  return svg(1140, 684, title, '部活終了時刻ごとに、帰りの直通便に乗れない学校の総数。指定日に区間の直通便がない学校を含む。', parts);
}

const directory = new URL('../submission/figures/', import.meta.url);
await mkdir(directory, { recursive: true });
await Promise.all([
  writeFile(new URL('school-timelines.svg', directory), timeline()),
  writeFile(new URL('no-return-by-club-end.svg', directory), curve()),
]);
