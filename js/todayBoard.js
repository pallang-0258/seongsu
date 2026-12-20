// ── 오늘 탭: 그날 근무 인원(오전팀/오후팀) + 인플루언서 담당 ──
// 관리자 페이지와 직원용 뷰어가 같이 쓴다. 뷰어에서는 아무것도 저장하지 않고 보여주기만 한다.
//
// 인플루언서 담당: 매일 오전 일본어·오전 중국어·오후 일본어·오후 중국어 1명씩 4명.
// 한 주(월~일)를 한 번에 뽑는데, 그 주에 담당 횟수가 최대한 고르게 돌아가도록 여러 번 뽑아 보고
// 가장 고른 결과를 쓴다. 같은 주·같은 근무표면 언제 뽑아도 같은 결과가 나온다(주 날짜로 고정한 난수).
// 뽑은 결과는 관리자 페이지가 구글시트에 저장해 두고(state.influencer.days), 한번 정해진 날은 바뀌지 않는다.
// 다만 오늘 이후 날짜에 담당자가 연차·근무 변경 등으로 그 팀에 없게 되면 그 자리만 다시 뽑는다.

const INF_SLOTS = [
  { key: 'amJp', team: 'am', dept: '일본어', label: '오전 일본어' },
  { key: 'amCn', team: 'am', dept: '중국어', label: '오전 중국어' },
  { key: 'pmJp', team: 'pm', dept: '일본어', label: '오후 일본어' },
  { key: 'pmCn', team: 'pm', dept: '중국어', label: '오후 중국어' },
];
// 제외 직원을 따로 고른 적이 없을 때 기본으로 빼는 직원
// 인플루언서 담당 시간
const INF_TEAM_TIME = { am: '10:00-16:30', pm: '16:30-23:00' };
const INF_DEFAULT_EXCLUDED_NAMES = ['조순주'];
// 구글시트 데이터가 계속 커지지 않게, 이보다 오래된 담당 기록은 저장할 때 지운다
const INF_KEEP_DAYS = 400;
// 인플루언서 방문 목록 (레디영 현장관리 서비스, 약국 공용 암호로 로그인)
const INF_VISITS_URL = 'https://pricetag-system-production.up.railway.app/store/seongsu/visits';

let _infCanPersist = false; // 관리자 페이지: 구글시트에서 처음 불러오기가 끝난 뒤에만 뽑은 결과를 저장한다
function infAllowPersist() { _infCanPersist = true; }

function infEsc(t) { return String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }

function infState() {
  if (!state.influencer || typeof state.influencer !== 'object') state.influencer = {};
  if (!state.influencer.days || typeof state.influencer.days !== 'object') state.influencer.days = {};
  return state.influencer;
}
function getInfExcludedIds() {
  const s = infState();
  if (Array.isArray(s.excluded)) return s.excluded;
  return state.employees.filter(e => INF_DEFAULT_EXCLUDED_NAMES.includes(e.name)).map(e => e.id);
}
function empById(id) { return state.employees.find(e => e.id === id); }

// ── 그날 근무 인원 ──
// 오전/오후 나누는 기준은 '요일별 근무 명단 요약'과 같다(반차·직접 입력·추가근무 포함).
function getTeamsForDate(dateStr) {
  const off = dateToWeekOffset(dateStr), di = dateToDayIndex(dateStr);
  const res = { am: [], pm: [], annual: [], half: [] };
  DEPTS.forEach(dept => {
    state.employees.filter(e => e.dept === dept && isActiveForWeek(e, off)).forEach(e => {
      const sh = getShiftForDate(e, dateStr);
      if (sh === 'annual') { res.annual.push(e); return; }
      const info = getDisplayInfo(e, di, off);
      const team = shiftInSummaryRow(true, info.shiftKey, dept) ? 'am' : shiftInSummaryRow(false, info.shiftKey, dept) ? 'pm' : null;
      if (!team) return;
      const time = info.isHalf ? getHalfLabel(info.shiftKey, info.halfType) : shiftLabel(info.shiftKey);
      const item = { emp: e, dept, time, isHalf: !!info.isHalf, halfType: info.halfType, plain: !info.isHalf && !isCustomShiftKey(info.shiftKey) };
      res[team].push(item);
      if (info.isHalf) res.half.push(item);
    });
  });
  return res;
}

// 그 자리를 맡을 수 있는 직원 id (그 팀·그 부서에서 일하고 제외 명단에 없는 사람)
function infValidIds(slot, teams) {
  const excl = new Set(getInfExcludedIds());
  return teams[slot.team].filter(x => x.dept === slot.dept && !excl.has(x.emp.id)).map(x => x.emp.id);
}
// 자동으로 뽑을 때 후보: 반차인 사람은 하루 종일 있는 사람이 없을 때만
function infAutoCandidates(slot, teams) {
  const excl = new Set(getInfExcludedIds());
  const list = teams[slot.team].filter(x => x.dept === slot.dept && !excl.has(x.emp.id));
  const full = list.filter(x => !x.isHalf);
  return (full.length ? full : list).map(x => x.emp.id);
}

function infWeekDates(dateStr) {
  const mon = parseLocalDate(weekKeyForDate(dateStr));
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(d.getDate() + i); return toLocalDateStr(d); });
}

// 주 날짜로 고정한 난수 — 같은 주는 어느 기기에서 뽑아도 같은 결과
function infRng(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 한 주 뽑기. fixed: { 날짜: { 자리: id|null } } 이미 정해져서 그대로 둘 자리.
// 비어 있는 자리를 채워 { 날짜: { amJp, amCn, pmJp, pmCn } }를 돌려준다.
function planInfluencerWeek(dates, teamsByDate, fixed) {
  const counts0 = {}, used0 = {};
  dates.forEach(d => {
    used0[d] = new Set();
    INF_SLOTS.forEach(slot => {
      const v = fixed[d] && fixed[d][slot.key];
      if (v != null) { counts0[v] = (counts0[v] || 0) + 1; used0[d].add(v); }
    });
  });
  const open = [];
  dates.forEach((d, i) => INF_SLOTS.forEach(slot => {
    if (fixed[d] && slot.key in fixed[d]) return;
    open.push({ d, i, slot: slot.key, cands: infAutoCandidates(slot, teamsByDate[d]) });
  }));
  const rng = infRng('inf|' + dates[0] + '|' + (infState().rerollSeed || 0));
  const TRIALS = 300;
  let best = null, bestScore = Infinity;
  for (let t = 0; t < TRIALS; t++) {
    const counts = Object.assign({}, counts0);
    const used = {}; dates.forEach(d => { used[d] = new Set(used0[d]); });
    const pick = {}; // 'i|slot' → id
    const dayOf = {}; // id → 이번 주 맡은 날짜 번호들
    dates.forEach((d, i) => INF_SLOTS.forEach(slot => { const v = fixed[d] && fixed[d][slot.key]; if (v != null) (dayOf[v] = dayOf[v] || []).push(i); }));
    // 후보가 적은 자리부터(같으면 무작위 순서로) 채운다
    const order = open.map(o => ({ o, r: rng() })).sort((a, b) => (a.o.cands.length - b.o.cands.length) || (a.r - b.r)).map(x => x.o);
    order.forEach(o => {
      const avail = o.cands.filter(id => !used[o.d].has(id));
      if (!avail.length) { pick[o.i + '|' + o.slot] = null; return; }
      // 이번 주에 적게 맡은 사람 우선, 같으면 전날·다음날 담당이 아닌 사람, 그래도 같으면 무작위
      const score = id => (counts[id] || 0) + ((dayOf[id] || []).some(j => Math.abs(j - o.i) === 1) ? 0.4 : 0) + rng() * 0.1;
      let chosen = avail[0], cs = Infinity;
      avail.forEach(id => { const s = score(id); if (s < cs) { cs = s; chosen = id; } });
      pick[o.i + '|' + o.slot] = chosen;
      counts[chosen] = (counts[chosen] || 0) + 1;
      used[o.d].add(chosen);
      (dayOf[chosen] = dayOf[chosen] || []).push(o.i);
    });
    // 다듬기: 더 적게 맡은 사람에게 넘길 수 있는 자리는 넘긴다 (더 바뀔 게 없을 때까지)
    for (let moved = true, guard = 0; moved && guard < 50; guard++) {
      moved = false;
      open.forEach(o => {
        const k = o.i + '|' + o.slot, cur = pick[k];
        if (cur == null) return;
        let to = null;
        o.cands.forEach(id => { if (id !== cur && !used[o.d].has(id) && (counts[id] || 0) + 1 < counts[cur] && (to == null || (counts[id] || 0) < (counts[to] || 0))) to = id; });
        if (to == null) return;
        pick[k] = to; counts[cur]--; counts[to] = (counts[to] || 0) + 1;
        used[o.d].delete(cur); used[o.d].add(to);
        dayOf[cur] = dayOf[cur].filter(j => j !== o.i); (dayOf[to] = dayOf[to] || []).push(o.i);
        moved = true;
      });
    }
    // 얼마나 고른지: 담당 횟수 제곱의 합(작을수록 고름) + 연달아 맡은 날 조금
    let sc = 0;
    Object.keys(counts).forEach(id => { sc += counts[id] * counts[id]; });
    Object.keys(dayOf).forEach(id => { const ds = dayOf[id].slice().sort((a, b) => a - b); for (let k = 1; k < ds.length; k++) if (ds[k] - ds[k - 1] === 1) sc += 0.3; });
    if (sc < bestScore - 1e-9) { bestScore = sc; best = pick; }
  }
  const out = {};
  dates.forEach((d, i) => {
    out[d] = {};
    INF_SLOTS.forEach(slot => {
      if (fixed[d] && slot.key in fixed[d]) out[d][slot.key] = fixed[d][slot.key];
      else out[d][slot.key] = best ? (best[i + '|' + slot.key] ?? null) : null;
    });
  });
  return out;
}

// 날짜가 속한 주의 담당표. 저장된 값 중 그대로 둘 것(지난 날 / 아직 그 팀에서 일하는 사람)은 두고 나머지만 뽑는다.
function resolveInfluencerWeek(dateStr) {
  const s = infState();
  const dates = infWeekDates(dateStr);
  const todayStr = toLocalDateStr(TODAY);
  const teamsByDate = {};
  const fixed = {};
  dates.forEach(d => {
    const teams = teamsByDate[d] = getTeamsForDate(d);
    const stored = s.days[d];
    fixed[d] = {};
    if (!stored) return;
    INF_SLOTS.forEach(slot => {
      const v = stored[slot.key] ?? null;
      if (d < todayStr) { fixed[d][slot.key] = v; return; } // 지난 날은 바꾸지 않는다
      // 오늘 이후: 그 팀에 없거나, 연차·반차가 생겼으면(하루 종일 있는 사람이 있는데 반차인 경우) 다시 뽑는다
      if (v != null && infAutoCandidates(slot, teams).includes(v)) fixed[d][slot.key] = v;
    });
  });
  const plan = planInfluencerWeek(dates, teamsByDate, fixed);
  const changed = dates.some(d => INF_SLOTS.some(slot => (s.days[d] ? s.days[d][slot.key] ?? null : undefined) !== plan[d][slot.key]));
  return { dates, plan, teamsByDate, changed };
}

// 관리자 페이지: 뽑은 결과가 저장된 것과 다르면 저장한다
function persistInfluencerWeek(week) {
  if (isViewerMode() || !_infCanPersist || !week.changed) return;
  const s = infState();
  week.dates.forEach(d => { s.days[d] = Object.assign({}, week.plan[d]); });
  const cutoff = new Date(TODAY); cutoff.setDate(cutoff.getDate() - INF_KEEP_DAYS);
  const cutStr = toLocalDateStr(cutoff);
  Object.keys(s.days).forEach(d => { if (d < cutStr) delete s.days[d]; });
  week.changed = false;
  save();
}

// ── 화면 ──
function todayDateStr() {
  if (!ui.todayDate) ui.todayDate = toLocalDateStr(TODAY);
  return ui.todayDate;
}
function todayChangeDay(dir) {
  const d = parseLocalDate(todayDateStr()); d.setDate(d.getDate() + dir);
  ui.todayDate = toLocalDateStr(d); renderToday();
}
function todayGoToday() { ui.todayDate = toLocalDateStr(TODAY); renderToday(); }
function todayPickDate(v) { if (v) { ui.todayDate = v; renderToday(); } }

function fmtDateKo(dateStr, withYear) {
  const d = parseLocalDate(dateStr);
  return (withYear ? d.getFullYear() + '년 ' : '') + (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DAY_KO[dateToDayIndex(dateStr)] + ')';
}

function infNameHtml(id) {
  if (id == null) return '<span class="inf-none">담당 가능한 직원 없음</span>';
  const e = empById(id);
  return infEsc(e ? e.name : '(삭제된 직원)');
}

function renderToday() {
  const wrap = document.getElementById('todayWrap');
  if (!wrap) return;
  const dateStr = todayDateStr();
  const todayStr = toLocalDateStr(TODAY);
  const isToday = dateStr === todayStr;
  const week = resolveInfluencerWeek(dateStr);
  persistInfluencerWeek(week);
  const teams = week.teamsByDate[dateStr];
  const dayPlan = week.plan[dateStr];
  const editable = !isViewerMode();
  const hol = isHoliday(dateStr);
  const di = dateToDayIndex(dateStr);

  let h = '';
  // 날짜 줄
  h += '<div class="card today-datebar">'
    + '<button class="btn sm" onclick="todayChangeDay(-1)" aria-label="전날">◀</button>'
    + '<label class="today-date' + ((di >= 5 || hol) ? ' wknd' : '') + '">' + fmtDateKo(dateStr, !isToday && dateStr.slice(0, 4) !== todayStr.slice(0, 4))
    + '<input type="date" value="' + dateStr + '" onchange="todayPickDate(this.value)" aria-label="날짜 고르기"></label>'
    + (isToday ? '<span class="today-badge">오늘</span>' : '')
    + '<button class="btn sm" onclick="todayChangeDay(1)" aria-label="다음날">▶</button>'
    + (isToday ? '' : '<button class="btn sm" onclick="todayGoToday()">오늘로</button>')
    + (hol ? '<span class="today-hol">공휴일</span>' : '')
    + '</div>';

  h += '<div class="today-grid">';
  // 인플루언서 담당
  h += '<div class="card inf-card"><div class="card-header"><div class="card-title">인플루언서 담당</div>'
    + '<div style="display:flex;align-items:center;gap:8px">' + (editable ? '<span class="today-hint">이름을 눌러 바꿀 수 있어요</span>' : '')
    + '</div></div>'
    + '<div class="inf-grid">';
  ['am', 'pm'].forEach(team => {
    h += '<div class="inf-team ' + team + '"><div class="inf-team-label"><span class="shift-pill ' + (team === 'am' ? 's-1020' : 's-1323') + '">' + (team === 'am' ? '오전' : '오후') + '</span><span class="inf-team-time">' + INF_TEAM_TIME[team] + '</span></div>';
    INF_SLOTS.filter(s => s.team === team).forEach(slot => {
      const id = dayPlan[slot.key];
      h += '<div class="inf-slot"><div class="inf-slot-dept">' + slot.dept + '</div>';
      if (editable) {
        const valid = infValidIds(slot, teams);
        const others = teams[slot.team].filter(x => x.dept === slot.dept && !valid.includes(x.emp.id)).map(x => x.emp.id);
        const opts = valid.concat(others);
        if (id != null && !opts.includes(id)) opts.unshift(id);
        h += '<select class="inf-select" onchange="setInfluencerSlot(\'' + dateStr + '\',\'' + slot.key + '\',this.value)">'
          + (id == null ? '<option value="">담당자 없음</option>' : '')
          + opts.map(o => { const e = empById(o); return '<option value="' + o + '"' + (o === id ? ' selected' : '') + '>' + infEsc(e ? e.name : '?') + (valid.includes(o) ? '' : ' (제외 직원)') + '</option>'; }).join('')
          + '</select>';
      } else {
        h += '<div class="inf-slot-name">' + infNameHtml(id) + '</div>';
      }
      h += '</div>';
    });
    h += '</div>';
  });
  h += '</div></div>';

  // 근무 인원
  h += '<div class="card crew-card"><div class="card-header"><div class="card-title">근무 인원</div></div>'
    + '<div class="crew-grid">';
  ['am', 'pm'].forEach(team => {
    const list = teams[team];
    h += '<div class="crew-team ' + team + '"><div class="crew-head"><span class="crew-label">' + (team === 'am' ? '오전팀' : '오후팀') + '</span>'
      + '<span class="crew-count">' + list.length + '<small>명</small></span></div>'
      ;
    if (!list.length) h += '<div class="crew-empty">근무자 없음</div>';
    DEPTS.forEach(dept => {
      const de = list.filter(x => x.dept === dept);
      if (!de.length) return;
      h += '<div class="crew-dept"><span class="crew-dept-name">' + dept + ' ' + de.length + '</span><span class="crew-names">'
        + de.map(x => '<span class="crew-name' + (x.isHalf ? ' half' : '') + '">' + infEsc(x.emp.name) + (x.plain ? '' : '<small>' + infEsc(x.time) + (x.isHalf ? ' 반차' : '') + '</small>') + '</span>').join('')
        + '</span></div>';
    });
    h += '</div>';
  });
  h += '</div>';
  h += '</div>';
  h += '</div>'; // today-grid

  // 인플루언서 방문 목록 (Apps Script가 레디영 사이트에서 받아 온다)
  h += '<div class="card" id="infVisitsCard">' + visitsCardHtml(dateStr) + '</div>';

  // 이번 주 담당표
  const counts = {};
  week.dates.forEach(d => INF_SLOTS.forEach(slot => { const v = week.plan[d][slot.key]; if (v != null) counts[v] = (counts[v] || 0) + 1; }));
  const m0 = parseLocalDate(week.dates[0]), m6 = parseLocalDate(week.dates[6]);
  h += '<div class="card"><div class="card-header"><div class="card-title">이번 주 인플루언서 담당표 <span class="today-sub">' + (m0.getMonth() + 1) + '/' + m0.getDate() + ' ~ ' + (m6.getMonth() + 1) + '/' + m6.getDate() + '</span></div>'
    + (editable ? '<button class="btn sm" onclick="rerollInfluencerWeek()" title="오늘부터 이번 주 끝까지 다시 뽑습니다">다시 뽑기</button>' : '') + '</div>'
    + '<div class="inf-week-wrap"><table class="inf-week"><thead><tr><th></th>' + INF_SLOTS.map(s => '<th class="' + s.team + '">' + s.label.replace(' ', '<br>') + '<span class="inf-th-time">' + INF_TEAM_TIME[s.team] + '</span></th>').join('') + '</tr></thead><tbody>';
  week.dates.forEach((d, i) => {
    const dd = parseLocalDate(d);
    const cls = [d === dateStr ? 'sel' : '', d === todayStr ? 'is-today' : '', d < todayStr ? 'past' : ''].filter(Boolean).join(' ');
    h += '<tr class="' + cls + '" onclick="todayPickDate(\'' + d + '\')"><th class="' + ((i >= 5 || isHoliday(d)) ? 'wknd' : '') + '">' + DAY_KO[i] + ' <span>' + (dd.getMonth() + 1) + '/' + dd.getDate() + '</span></th>'
      + INF_SLOTS.map(s => '<td>' + (week.plan[d][s.key] == null ? '<span class="inf-none">-</span>' : infNameHtml(week.plan[d][s.key])) + '</td>').join('') + '</tr>';
  });
  h += '</tbody></table></div>';
  // 담당 횟수 (공평하게 돌아가는지 확인용, 관리자만)
  if (editable) ['일본어', '중국어'].forEach(dept => {
    const excl = new Set(getInfExcludedIds());
    const ids = new Set(Object.keys(counts).map(Number).filter(id => (empById(id) || {}).dept === dept));
    week.dates.forEach(d => { const t = week.teamsByDate[d]; ['am', 'pm'].forEach(tm => t[tm].forEach(x => { if (x.dept === dept && !excl.has(x.emp.id)) ids.add(x.emp.id); })); });
    if (!ids.size) return;
    const arr = [...ids].map(id => ({ id, n: counts[id] || 0, e: empById(id) })).filter(x => x.e).sort((a, b) => b.n - a.n || a.e.name.localeCompare(b.e.name, 'ko'));
    h += '<div class="inf-counts"><span class="inf-counts-label">' + dept + ' 담당 횟수</span>' + arr.map(x => '<span class="inf-count">' + infEsc(x.e.name) + ' <b>' + x.n + '</b></span>').join('') + '</div>';
  });
  // 제외 직원
  const exclIds = getInfExcludedIds();
  if (editable) {
    const pool = state.employees.filter(e => (e.dept === '일본어' || e.dept === '중국어') && !isResigned(e));
    h += '<details class="inf-excl"><summary>담당 제외 직원 <span>' + (exclIds.length ? exclIds.map(id => infEsc((empById(id) || {}).name || '')).filter(Boolean).join(', ') : '없음') + '</span></summary>'
      + '<div class="inf-excl-list">' + pool.map(e => '<label><input type="checkbox"' + (exclIds.includes(e.id) ? ' checked' : '') + ' onchange="toggleInfluencerExcluded(' + e.id + ',this.checked)"> ' + infEsc(e.name) + ' <small>' + e.dept + '</small></label>').join('') + '</div>'
      + '<div class="today-hint" style="margin-top:6px">체크한 직원은 인플루언서 담당으로 뽑지 않아요. 바꾸면 오늘 이후 담당이 다시 정해져요.</div></details>';
  }
  h += '</div>';

  wrap.innerHTML = h;
  loadInfVisits(dateStr, false);
}

// ── 인플루언서 방문 목록 ──
const INF_VISITS_MAX_AGE = 3 * 60 * 1000; // 이보다 오래된 목록은 화면을 다시 그릴 때 새로 받는다
const INF_PF = { instagram: '인스타그램', xiaohongshu: '샤오홍슈', tiktok: '틱톡', douyin: '더우인', twitter: 'X', facebook: '페이스북', youtube: '유튜브', other: '기타' };
const _infVisits = {}; // { 날짜: { at, res, loading } }

function loadInfVisits(dateStr, force) {
  if (!GAS_URL) return;
  const c = _infVisits[dateStr];
  if (c && c.loading) return;
  if (!force && c && c.res && Date.now() - c.at < INF_VISITS_MAX_AGE) return;
  _infVisits[dateStr] = Object.assign({}, c, { loading: true });
  paintInfVisits(dateStr);
  fetch(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'visits', key: getAdminKey(), date: dateStr }) })
    .then(r => r.json())
    .catch(() => ({ ok: false, error: '방문 목록을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.' }))
    .then(res => {
      if (res && res.error === 'unknown action') res = { ok: false, setup: true, error: 'Apps Script에 방문 목록 코드를 아직 넣지 않았어요.' };
      _infVisits[dateStr] = { at: Date.now(), res: res || { ok: false, error: '방문 목록을 불러오지 못했어요.' }, loading: false };
      paintInfVisits(dateStr);
    });
}
function paintInfVisits(dateStr) {
  const el = document.getElementById('infVisitsCard');
  if (el && todayDateStr() === dateStr) el.innerHTML = visitsCardHtml(dateStr);
}
function visitsCardHtml(dateStr) {
  const c = _infVisits[dateStr] || {};
  const res = c.res;
  const n = res && res.ok ? res.items.length : null;
  let h = '<div class="card-header"><div class="card-title">인플루언서 방문 목록' + (n != null ? ' <span class="today-sub">' + n + '건</span>' : '') + '</div>'
    + '<div style="display:flex;align-items:center;gap:8px">'
    + (res && res.ok && res.loaded_at ? '<span class="today-hint">불러온 시각 ' + infEsc(res.loaded_at) + '</span>' : '')
    + '<button class="btn sm" onclick="loadInfVisits(\'' + dateStr + '\', true)"' + (c.loading ? ' disabled' : '') + '>' + (c.loading ? '불러오는 중…' : '새로고침') + '</button>'
    + (isViewerMode() ? '' : '<a class="btn sm" href="' + INF_VISITS_URL + '?d=' + dateStr + '" target="_blank" rel="noopener">원래 화면 ↗</a>') + '</div></div>';
  if (!GAS_URL) return h + '<div class="vis-empty">구글시트 연동 주소가 없어서 방문 목록을 불러올 수 없어요.</div>';
  if (!res) return h + '<div class="vis-empty">불러오는 중…</div>';
  if (!res.ok) return h + '<div class="vis-empty vis-err">' + infEsc(res.error || '방문 목록을 불러오지 못했어요.') + '</div>';
  if (!res.items.length) return h + '<div class="vis-empty">이날은 방문 예약이 없어요.</div>';
  h += '<div class="vis-list">' + res.items.map(it => {
    const done = it.state === 'completed';
    const v = it.visitor;
    const who = v ? (v.name ? infEsc(v.name) + (v.country ? ' <span class="vis-ctry">(' + infEsc(v.country) + ')</span>' : '') : '<span class="vis-ctry">성함 미기재</span>') : '';
    const accts = (it.accounts || []).map(a => '<span class="vis-acct"><span class="vis-pf ' + infEsc(a.platform) + '">' + infEsc(INF_PF[a.platform] || '기타') + '</span>' + (v && v.name && a.name === v.name ? '' : infEsc(a.name)) + '</span>').join('');
    return '<div class="vis-item' + (done ? ' done' : it.state === 'reserved' ? '' : ' gray') + '">'
      + '<div class="vis-top"><span class="vis-time">' + infEsc(it.time) + '</span><span class="vis-state">' + infEsc(it.state_label) + '</span>'
      + (it.companion ? '<span class="vis-tag">동행</span>' : '') + (it.same_person ? '<span class="vis-tag">동일인물 ' + it.same_person + '건</span>' : '')
      + (done && it.completed_at_hm ? '<span class="vis-done">✓ ' + infEsc(it.completed_at_hm) + (it.completed_by_label ? ' · ' + infEsc(it.completed_by_label) : '') + '</span>' : '') + '</div>'
      + (who ? '<div class="vis-who">' + who + '</div>' : '')
      + (accts ? '<div class="vis-accts">' + accts + '</div>' : '')
      + '<div class="vis-kv">' + (it.brand ? '<b>브랜드사</b><span>' + infEsc(it.brand) + '</span>' : '') + (it.items ? '<b>제공품목</b><span>' + infEsc(it.items) + '</span>' : '') + (it.companion ? '<b>동행</b><span>' + infEsc(it.companion) + '</span>' : '') + '</div>'
      + (it.id != null && (it.can_complete || it.can_undo) ? '<div class="vis-acts">'
        + (it.can_complete ? '<button class="btn primary sm" onclick="visitAct(\'' + dateStr + '\',' + Number(it.id) + ',\'complete\',this)">방문·응대 완료</button>' : '')
        + (it.can_undo ? '<button class="btn sm" onclick="visitAct(\'' + dateStr + '\',' + Number(it.id) + ',\'undo\',this)">되돌리기</button>' : '')
        + '</div>' : '')
      + '</div>';
  }).join('') + '</div>';
  return h;
}

// ── 관리자: 담당 바꾸기 ──
function setInfluencerSlot(dateStr, slotKey, val) {
  if (isViewerMode()) return;
  const week = resolveInfluencerWeek(dateStr);
  const s = infState();
  week.dates.forEach(d => { s.days[d] = Object.assign({}, week.plan[d]); });
  s.days[dateStr][slotKey] = val === '' ? null : Number(val);
  save();
  renderToday();
}
function rerollInfluencerWeek() {
  if (isViewerMode()) return;
  const todayStr = toLocalDateStr(TODAY);
  const dates = infWeekDates(todayDateStr());
  const targets = dates.filter(d => d >= todayStr);
  if (!targets.length) { alert('지난 주의 담당은 다시 뽑을 수 없어요.'); return; }
  if (!confirm('이번 주 ' + (targets[0] === todayStr ? '오늘' : fmtDateKo(targets[0])) + '부터 일요일까지의 인플루언서 담당을 다시 뽑을까요?\n(손으로 바꾼 담당도 다시 정해져요)')) return;
  const s = infState();
  targets.forEach(d => { delete s.days[d]; });
  // 다시 뽑기는 같은 결과가 나오지 않게, 남겨둔 날을 고정하고 한 번 더 섞는다
  s.rerollSeed = (s.rerollSeed || 0) + 1;
  const week = resolveInfluencerWeek(todayDateStr());
  week.dates.forEach(d => { s.days[d] = Object.assign({}, week.plan[d]); });
  save();
  renderToday();
}
function toggleInfluencerExcluded(empId, on) {
  if (isViewerMode()) return;
  const s = infState();
  const cur = new Set(getInfExcludedIds());
  if (on) cur.add(empId); else cur.delete(empId);
  s.excluded = [...cur];
  save(); // 담당 다시 정하기는 renderToday 안에서 (제외된 사람이 맡은 오늘 이후 자리만)
  renderToday();
}

// 방문·응대 완료 / 되돌리기 — Apps Script가 레디영 사이트에 같은 요청을 보낸다
function visitAct(dateStr, id, op, btn) {
  const c = _infVisits[dateStr];
  const it = c && c.res && c.res.ok ? c.res.items.find(x => x.id === id) : null;
  const who = it ? ((it.visitor && it.visitor.name) || ((it.accounts || [])[0] || {}).name || '') : '';
  const msg = op === 'complete'
    ? (it ? it.time + ' ' + who + '\n' : '') + '방문·응대 완료로 표시할까요? 레디영 사이트에도 바로 반영돼요.'
    : "레디영 사이트 상태가 '방문 예약'으로 돌아가요. 되돌리기는 완료를 누른 날만 할 수 있어요.\n되돌릴까요?";
  if (!confirm(msg)) return;
  if (btn) { btn.disabled = true; btn.textContent = '처리 중…'; }
  fetch(GAS_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'visits', op, id, key: getAdminKey() }) })
    .then(r => r.json())
    .catch(() => ({ ok: false, error: '인터넷 연결을 확인해 주세요.' }))
    .then(res => {
      if (!res || !res.ok) {
        const err = res && res.error === 'unknown action' ? 'Apps Script에 방문 목록 코드를 아직 넣지 않았어요.' : ((res && res.error) || '처리하지 못했어요.');
        alert((op === 'complete' ? '완료로 표시하지 못했어요.\n' : '되돌리지 못했어요.\n') + err);
      }
      loadInfVisits(dateStr, true);
    });
}
