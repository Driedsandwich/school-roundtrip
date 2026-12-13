import { compareSchools, createDataset, DEFAULTS, findStops, TIME_PATTERN } from './compare.js';

const $ = id => document.getElementById(id);
const fields = {
  stop_id: $('stop'),
  date: $('service-date'),
  school_start: $('school-start'),
  club_end: $('club-end'),
  walk_factor: $('walk-factor'),
  walk_speed_m_min: $('walk-speed'),
};
const filter = $('stop-search');
const schools = $('schools');
const reset = $('reset');
const error = $('error');
const opened = new Set();
const esc = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const minuteTime = time => time ? time.replace(/:00$/, '') : 'データなし';
const pointTime = value => value ? minuteTime(value.time) : 'データなし';
const trackTime = value => value ? value.time.slice(0, 5) : 'データなし';
const min = value => value > 0 && value < 0.1 ? '0.1分未満'
  : Number(value.toFixed(1)).toLocaleString('ja-JP') + '分';
const clockPattern = new RegExp(TIME_PATTERN);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const WEEKDAYS = {
  monday: '月', tuesday: '火', wednesday: '水', thursday: '木', friday: '金', saturday: '土', sunday: '日',
};

function point(value, label) {
  return `<div class="point"><strong>${esc(value)}</strong><span class="rail" aria-hidden="true"><span class="dot"></span></span><small>${label}</small></div>`;
}

function labelStop(stop) {
  return stop.stop_name + (stop.description ? ' / ' + stop.description : '');
}

function describeStop(dataset, stopAtTime) {
  const stop = dataset.feed.stops.get(stopAtTime.stop_id);
  return `${esc(stopAtTime.stop_name)}${stop?.description ? ' / ' + esc(stop.description) : ''}`;
}

function tripLine(dataset, stop, action) {
  return `<p class="trip-line"><strong>${esc(pointTime(stop))}</strong> ${esc(action)}　${describeStop(dataset, stop)}</p>`;
}

function tripMeta(trip) {
  const text = [trip.route_name, trip.headsign].filter(Boolean).join(' ／ ');
  return `<p class="trip-meta">${text ? esc(text) : '路線名　データなし'}</p>`;
}

function morningDetail(dataset, leg) {
  const { trip, reason } = leg;
  if (!trip) {
    return `<p><strong>始業に間に合う便のデータなし</strong></p><p class="muted">${esc(reason.message_ja)}</p>`;
  }
  return `${tripMeta(trip)}
    ${tripLine(dataset, trip.board, '乗る')}
    ${tripLine(dataset, trip.alight, '降りる')}
    <p>徒歩推計 ${min(trip.walk_sec / 60)} → 校地 <strong>${esc(pointTime(trip.school_arrival))}</strong></p>
    <p>始業まで余裕 <strong>${min(trip.slack_min)}</strong></p>`;
}

function returnTripDetail(dataset, trip, title) {
  return `<section aria-label="${title}">
    <p class="trip-kind">${title}</p>${tripMeta(trip)}
    <p>徒歩推計 ${min(trip.walk_sec / 60)} → 標柱 ${esc(pointTime(trip.ready_at_stop))}着 ／ 待ち ${min(trip.wait_min)}</p>
    ${tripLine(dataset, trip.board, '乗る')}
    ${tripLine(dataset, trip.alight, '家側に着く')}
    </section>`;
}

function returnDetail(dataset, leg) {
  if (!leg.first) {
    return `<p><strong>${leg.reason.code === 'out_of_feed_period' ? 'データなし' : '帰りの便なし'}</strong></p>
      <p class="muted">${esc(leg.reason.message_ja)}</p>
      ${leg.earlier_last ? `<p>この日の最終便　${esc(pointTime(leg.earlier_last.board))} ${describeStop(dataset, leg.earlier_last.board)}発</p>` : ''}`;
  }
  const same = leg.first.trip_id === leg.last.trip_id && leg.first.board.stop_sequence === leg.last.board.stop_sequence;
  return `${returnTripDetail(dataset, leg.first, same ? '最初・最後の帰り便' : '最初の帰り便')}
    ${same ? '' : returnTripDetail(dataset, leg.last, '最後の帰り便')}`;
}

function returnPanel(leg) {
  const { first, earlier_last: earlier, reason } = leg;
  if (first) {
    return `<div class="return-box">
      <p class="return-main">帰り便 <strong>${esc(pointTime(first.board))}</strong></p>
      <div class="metrics"><span>待ち <b>${min(first.wait_min)}</b></span><span>帰宅 <b>${esc(pointTime(first.alight))}</b></span></div>
      </div>`;
  }
  const notes = {
    out_of_feed_period: '時刻表の有効期間外',
    no_service_on_date: '指定日の運行なし',
    no_trip_serves_stops: 'この停留所間に直通便なし',
    no_trip_matches_time: earlier ? 'この日の最終 ' + pointTime(earlier.board) + ' 発' : '部活後の発車なし',
  };
  return `<div class="return-box is-missing">
    <p class="return-main">${reason.code === 'out_of_feed_period' ? 'データなし' : '帰りの便なし'}</p>
    <div class="metrics"><span class="reason-label">${esc(notes[reason.code])}</span></div></div>`;
}

function schoolCard(dataset, result, conditions) {
  const school = dataset.schools.get(result.school_id);
  const { outbound, return: home, evidence } = result;
  const expanded = opened.has(school.school_id);
  const id = esc(school.school_id);
  const times = [
    [trackTime(outbound.trip?.board), '行き便'],
    [conditions.school_start, '始業'],
    [conditions.club_end, '部活終了'],
    [trackTime(home.first?.alight), '帰宅'],
  ];
  const morning = outbound.trip ? '朝の余裕 ' + min(outbound.trip.slack_min)
    : outbound.reason.code === 'out_of_feed_period' ? '朝もデータなし' : '始業に間に合う便なし';
  return `<article class="school" data-school="${id}" aria-labelledby="name-${id}">
    <div class="school-head">
      <h3 id="name-${id}">${esc(school.short_name)}</h3>
      <p class="school-stop">${esc(school.nearest_poles[0].stop_name)} <span aria-hidden="true">·</span> ${esc(morning)}</p>
    </div>
    <div class="school-body">
      <div class="timeline ${outbound.trip ? '' : 'no-morning'} ${home.first ? '' : 'no-return'}">
        ${times.map(([time, label]) => point(time, label)).join('')}
      </div>
      ${returnPanel(home)}
      <button type="button" class="detail-toggle" data-detail="${id}" aria-expanded="${expanded}"
        aria-label="${esc(school.short_name)}の詳細" aria-controls="detail-${id}">詳細<span class="toggle-icon" aria-hidden="true">${expanded ? '−' : '＋'}</span></button>
    </div>
    <div class="detail-content" id="detail-${id}" ${expanded ? '' : 'hidden'}>
      <div class="detail-grid">
        <section class="leg"><h4>行き　始業までに着く最後の便</h4>${morningDetail(dataset, outbound)}</section>
        <section class="leg"><h4>帰り　部活終了後に乗れる便</h4>${returnDetail(dataset, home)}</section>
      </div>
      <div class="evidence"><p>学校　${esc(school.school_name)}（${id}） ／ 運行区分　${esc(evidence.service_ids.join('・') || 'データなし')}</p>
      <p>便ID　${esc(evidence.trip_ids.join(' ／ ') || 'データなし')}</p></div>
    </div>
  </article>`;
}

async function start() {
  const response = await fetch(new URL('./data.json', import.meta.url));
  if (!response.ok) throw new Error('時刻表を読み込めませんでした（HTTP ' + response.status + '）。');
  const dataset = createDataset(await response.json());
  const { feed_start_date, feed_end_date } = dataset.data.timetable.feed_info;
  const { gtfs, p29 } = dataset.data.data_version;
  const period = date => [date.slice(0, 4), date.slice(4, 6), date.slice(6)].join('-');
  $('version').textContent = `ダイヤの有効期間 ${period(feed_start_date)}〜${period(feed_end_date)}。GTFS 取得 ${gtfs.retrieved_at.slice(0, 10)}（UTC、SHA-256 ${gtfs.sha256_prefix}）／ P29 取得 ${p29.retrieved_at.slice(0, 10)}（UTC、SHA-256 ${p29.sha256_prefix}）。`;

  const allStops = [...dataset.data.stops].sort((a, b) => a.stop_name.localeCompare(b.stop_name, 'ja') ||
    a.stop_id.localeCompare(b.stop_id));
  function setStopOptions(selected, term = '') {
    const matched = term.trim() ? new Set(findStops(dataset, term).map(s => s.stop_id)) : null;
    const visible = matched ? allStops.filter(s => matched.has(s.stop_id)) : allStops;
    const selectedStop = dataset.feed.stops.get(selected);
    const visibleOptions = visible.map(stop => new Option(labelStop(stop), stop.stop_id));
    if (matched && !matched.has(selected)) visibleOptions.unshift(new Option('現在：' + labelStop(selectedStop), selected));
    fields.stop_id.replaceChildren(...visibleOptions);
    fields.stop_id.value = selected;
    $('stop-hint').textContent = matched ? (visible.length ? `${visible.length}件。候補を選んで比較` : '該当なし。今の停留所で表示中') : '';
  }

  function render() {
    const input = Object.fromEntries(Object.entries(fields).map(([key, field]) =>
      [key, field.type === 'number' ? field.valueAsNumber : field.value]));
    let comparison;
    try {
      comparison = compareSchools(dataset, input);
    } catch (cause) {
      error.textContent = `${cause.message} 入力を確認してください。`;
      error.hidden = false;
      return;
    }
    const { results, conditions, service_day: day, origin, summary } = comparison;
    $('walk-values').textContent = `係数 ${conditions.walk_factor} × 直線距離 ／ ${conditions.walk_speed_m_min}m/分`;
    $('context').textContent = `${labelStop({ stop_name: origin.stop_name, description: origin.description })} ・ ${day.date}（${WEEKDAYS[day.weekday]}）`;
    const known = summary.no_return_count !== null;
    $('summary').innerHTML = known
      ? `<span class="both"><strong>${summary.roundtrip_count}/${summary.school_count}</strong>校が往復できる</span><span class="missing"><strong>${summary.no_return_count}</strong>校は帰りの便なし</span>`
      : '<span class="missing"><strong>データなし</strong> 時刻表の有効期間外</span>';
    error.hidden = true;
    const displayOrder = row => row.outbound.trip ? 0 : row.return.first ? 2 : 1;
    const ordered = [...results].sort((a, b) => displayOrder(a) - displayOrder(b));
    schools.innerHTML = ordered.map(result => schoolCard(dataset, result, conditions)).join('');
    schools.setAttribute('aria-busy', 'false');
  }

  function setDefaults() {
    filter.value = '';
    setStopOptions(DEFAULTS.stop_id);
    for (const [key, field] of Object.entries(fields)) field.value = DEFAULTS[key];
    render();
  }
  for (const field of Object.values(fields)) {
    field.disabled = false;
    field.addEventListener('change', render);
  }
  for (const key of ['date', 'school_start', 'club_end']) {
    const field = fields[key];
    field.addEventListener('input', () => {
      const normalized = field.value.normalize('NFKC');
      if (key === 'date') {
        field.value = normalized.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
        if (datePattern.test(field.value)) render();
      } else {
        field.value = normalized.replace(/^(\d{2})(\d{2})$/, '$1:$2');
        if (clockPattern.test(field.value)) render();
      }
    });
    field.addEventListener('keydown', event => {
      if (event.key === 'Enter') field.blur();
    });
  }
  filter.disabled = false;
  reset.disabled = false;
  filter.addEventListener('input', () => setStopOptions(fields.stop_id.value, filter.value));
  reset.addEventListener('click', setDefaults);
  schools.addEventListener('click', event => {
    const button = event.target.closest('[data-detail]');
    if (!button) return;
    const id = button.dataset.detail;
    const expanded = button.getAttribute('aria-expanded') === 'true';
    if (expanded) opened.delete(id);
    else opened.add(id);
    button.setAttribute('aria-expanded', String(!expanded));
    button.querySelector('.toggle-icon').textContent = expanded ? '＋' : '−';
    $('detail-' + id).hidden = expanded;
  });
  setDefaults();
}

start().catch(cause => {
  $('summary').textContent = 'データなし';
  schools.setAttribute('aria-busy', 'false');
  error.textContent = cause.message;
  error.hidden = false;
});
