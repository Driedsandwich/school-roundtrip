import { compareSchools, createDataset, DEFAULTS, TIME_PATTERN } from './compare.js';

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
const editConditions = $('edit-conditions');
const conditionsPanel = editConditions.closest('.conditions');
const opened = new Set();
const esc = value => String(value).replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const minuteTime = time => time ? time.replace(/:00$/, '') : 'データなし';
const pointTime = value => value ? minuteTime(value.time) : 'データなし';
const trackTime = value => value.time.slice(0, 5);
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

function gtfsStopLabel(stop) {
  return stop.stop_name + (stop.description ? ' / ' + stop.description : '');
}

function boardingPlace(stop) {
  // 永井運輸「前橋駅北口バスのりばのご案内」。GTFSの停留所名とIDは計算にそのまま使用する。
  if (stop.stop_id === '001007_06') return '前橋駅北口 6番のりば';
  return gtfsStopLabel(stop);
}

const coordinates = stop => `${stop.stop_lat}, ${stop.stop_lon}`;
const normalizeSearch = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('ja');

function absentLabel(reason, timeLabel) {
  return {
    out_of_feed_period: '期間外',
    no_service_on_date: '運行なし',
    no_trip_serves_stops: '直通なし',
    no_trip_matches_time: timeLabel,
  }[reason.code];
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
    return `<p><strong>${absentLabel(reason, '間に合う便なし')}</strong></p><p class="muted">${esc(reason.message_ja)}</p>`;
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
    <p>徒歩推計 ${min(trip.walk_sec / 60)} → 停留所 ${esc(pointTime(trip.ready_at_stop))}着 ／ 待ち ${min(trip.wait_min)}</p>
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

function returnPanel(leg, clubEnd) {
  const { first, earlier_last: earlier, reason } = leg;
  if (first) {
    return `<div class="return-box">
      <p class="return-main">帰り便 <strong>${esc(pointTime(first.board))}</strong>発</p>
      <div class="metrics"><span>待ち <b>${min(first.wait_min)}</b></span><span>家側の停留所着 <b>${esc(pointTime(first.alight))}</b></span></div>
      </div>`;
  }
  const missesWhileWalking = earlier && trackTime(earlier.board) >= clubEnd;
  const last = earlier ? `最終 ${pointTime(earlier.board)}発。 ` : '';
  const notes = {
    out_of_feed_period: '時刻表の有効期間外',
    no_service_on_date: '指定日の運行なし',
    no_trip_serves_stops: 'この停留所間に直通便なし',
    no_trip_matches_time: last + (missesWhileWalking ? '徒歩を含めると最終便に間に合わない' : '部活後に発車する便なし'),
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
    [outbound.trip ? trackTime(outbound.trip.board) : absentLabel(outbound.reason, '間に合う便なし'), '朝の発車'],
    [conditions.school_start, '始業'],
    [conditions.club_end, '部活終了'],
    [home.first ? trackTime(home.first.alight) : absentLabel(home.reason, '乗れる便なし'), '家側の停留所'],
  ];
  const morning = outbound.trip ? '朝の余裕 ' + min(outbound.trip.slack_min)
    : '朝は' + absentLabel(outbound.reason, '始業に間に合う便なし');
  return `<article class="school" data-school="${id}" aria-labelledby="name-${id}">
    <div class="school-head">
      <h3 id="name-${id}">${esc(school.short_name)}</h3>
      <p class="school-stop"><span>学校側の停留所 <strong>${esc(school.nearest_poles[0].stop_name)}</strong></span>
        <span class="morning-note"><span aria-hidden="true">／</span> ${esc(morning)}</span></p>
      <button type="button" class="detail-toggle" data-detail="${id}" aria-expanded="${expanded}"
        aria-label="${esc(school.short_name)}の詳細" aria-controls="detail-${id}">詳細<span class="toggle-icon" aria-hidden="true">${expanded ? '−' : '＋'}</span></button>
    </div>
    <div class="school-body">
      <div class="timeline ${outbound.trip ? '' : 'no-morning'} ${home.first ? '' : 'no-return'}">
        ${times.map(([time, label]) => point(time, label)).join('')}
      </div>
      ${returnPanel(home, conditions.club_end)}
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
  const labelCounts = new Map();
  for (const stop of allStops) {
    const label = boardingPlace(stop);
    labelCounts.set(label, (labelCounts.get(label) ?? 0) + 1);
  }
  const needsPoleId = stop => labelCounts.get(boardingPlace(stop)) > 1;
  const selectedLabel = stop => needsPoleId(stop)
    ? `${boardingPlace(stop)}（標柱 ${stop.stop_id}）` : boardingPlace(stop);
  const optionLabel = stop => needsPoleId(stop)
    ? `標柱 ${stop.stop_id} ｜ ${boardingPlace(stop)} ｜ ${coordinates(stop)}` : boardingPlace(stop);
  const searchTerms = new Map(allStops.map(stop => [stop.stop_id, [
    stop.stop_name, stop.description ?? '', stop.stop_id, gtfsStopLabel(stop), optionLabel(stop), selectedLabel(stop),
  ].map(normalizeSearch)]));

  function setStopOptions(selected, term = '') {
    const query = normalizeSearch(term);
    const visible = query
      ? allStops.filter(stop => searchTerms.get(stop.stop_id).some(text => text.includes(query))) : allStops;
    const selectedStop = dataset.feed.stops.get(selected);
    const visibleOptions = visible.map(stop => new Option(optionLabel(stop), stop.stop_id));
    if (query && !visible.includes(selectedStop)) visibleOptions.unshift(new Option('現在：' + optionLabel(selectedStop), selected));
    fields.stop_id.replaceChildren(...visibleOptions);
    fields.stop_id.value = selected;
    $('stop-hint').textContent = query
      ? (visible.length ? `一致する候補 ${visible.length}件` : '該当なし。今の停留所で表示中')
      : '名前・のりば・標柱IDで候補を絞り、朝に乗る場所を選びます。';
    const duplicateMatches = query ? visible.filter(needsPoleId) : [];
    const positions = $('pole-positions');
    positions.hidden = duplicateMatches.length === 0;
    if (positions.hidden) positions.open = false;
    $('pole-position-list').innerHTML = duplicateMatches
      .map(stop => `<li>${esc(selectedLabel(stop))}　${esc(coordinates(stop))}</li>`).join('');
  }

  function render() {
    const input = Object.fromEntries(Object.entries(fields).map(([key, field]) =>
      [key, field.type === 'number' ? field.valueAsNumber : field.value]));
    const stop = dataset.feed.stops.get(input.stop_id);
    $('selected-stop').textContent = selectedLabel(stop);
    $('stop-location').textContent = `位置（緯度・経度） ${coordinates(stop)}`;
    let comparison;
    try {
      comparison = compareSchools(dataset, input);
    } catch (cause) {
      const message = cause.message.replace('walk_factor', '距離の倍率').replace('walk_speed_m_min', '歩く速さ');
      error.textContent = `${message} 表示中の比較は直前の有効な条件の結果です。`;
      error.hidden = false;
      return;
    }
    const { results, conditions, service_day: day, origin, summary } = comparison;
    $('walk-values').textContent = `距離 ${conditions.walk_factor}倍・速さ ${conditions.walk_speed_m_min}m/分`;
    $('compact-stop').textContent = selectedLabel(origin);
    $('compact-times').textContent = `始業 ${conditions.school_start} ／ 部活終了 ${conditions.club_end}`;
    $('context').textContent = `${day.date}（${WEEKDAYS[day.weekday]}）`;
    const known = summary.no_return_count !== null;
    if (known) {
      const countReason = code => results.filter(row => row.return.reason?.code === code).length;
      const breakdown = [
        `区間に直通便なし ${countReason('no_trip_serves_stops')}校`,
        `部活終了＋徒歩で乗れる直通便なし ${countReason('no_trip_matches_time')}校`,
      ];
      const noService = countReason('no_service_on_date');
      if (noService) breakdown.push(`指定日に運行なし ${noService}校`);
      $('summary').innerHTML = `<p class="counts"><span>朝・帰りとも乗れる <strong>${summary.roundtrip_count}</strong>校（対象${summary.school_count}校）</span>
        <span>帰りに乗れる便なし <strong>${summary.no_return_count}</strong>校</span></p>
        <p class="breakdown">帰り便なしの内訳　${breakdown.join(' ／ ')}</p>`;
    } else {
      $('summary').innerHTML = '<p class="counts">時刻表の有効期間外で判定できません。</p>';
    }
    error.hidden = true;
    const displayOrder = row => row.outbound.trip ? 0 : row.return.first ? 2 : 1;
    const ordered = [...results].sort((a, b) => displayOrder(a) - displayOrder(b));
    const focused = document.activeElement?.dataset.detail;
    schools.innerHTML = ordered.map(result => schoolCard(dataset, result, conditions)).join('');
    if (focused) $('name-' + focused).parentElement.querySelector('button').focus({ preventScroll: true });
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
      if (event.key === 'Enter' && !event.isComposing) render();
    });
  }
  filter.disabled = false;
  reset.disabled = false;
  editConditions.disabled = false;
  let returnPosition;
  editConditions.addEventListener('click', () => {
    const expanded = editConditions.getAttribute('aria-expanded') === 'true';
    if (!expanded) {
      const panelBottom = conditionsPanel.getBoundingClientRect().bottom;
      const school = [...schools.children].find(card => {
        const { top, bottom } = card.getBoundingClientRect();
        return bottom > panelBottom && top < window.innerHeight;
      });
      returnPosition = { id: school?.dataset.school, top: school?.getBoundingClientRect().top, y: window.scrollY };
    }
    editConditions.setAttribute('aria-expanded', String(!expanded));
    editConditions.textContent = expanded ? '条件変更' : '条件を閉じる';
    if (!expanded) {
      conditionsPanel.scrollIntoView({ block: 'start' });
    } else {
      const anchor = returnPosition.id && $('name-' + returnPosition.id)?.closest('.school');
      if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - returnPosition.top);
      else window.scrollTo(0, returnPosition.y);
      returnPosition = undefined;
    }
  });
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
