// ── 급여 보고 탭 ──
// 급여일(15일)에 지난달 급여가 나가므로, 매달 국장님께 지난달 급여 관련 사항을 보고한다.
// 고른 달 하나에 대해 아래를 한 화면에 모은다 (기본은 지난달).
//  1) 입사 / 퇴사 / 근무일수 변동 (고정 근무요일 수나 매주·격주가 바뀐 직원)
//  2) 빨간날(공휴일) 근무 인원 — 약사 / 직원(약사 외 전체) 나눠서
//  3) 추가근무 명단과 시간
//  4) 파트타임(파트 약사 / 파트 직원) 월 근무시간
//  5) 입사자 전화번호·주민번호·계좌번호
// 계산은 다른 리포트(공휴일 근무 리포트, 파트 근무 리포트, 추가근무 합계)와 같은 함수를 써서 숫자가 서로 맞게 한다.

function _prEsc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])); }
const _prR1 = v => Math.round(v * 10) / 10;
const _prMd = d => +d.slice(5, 7) + '/' + +d.slice(8, 10);
const _prWorkTypeLabel = { full: '매주', biweek_odd: '격주(홀수 주)', biweek_even: '격주(짝수 주)' };

// 고정 근무패턴(7칸)에서 근무하는 요일 목록
function _prWorkDaysOf(pat) {
  return (pat || []).map((v, i) => (v !== null && v !== undefined && v !== 'off') ? DAY_KO[i] : null).filter(Boolean);
}

// year, month(0~11) 달의 급여 보고 내용 계산
function calcPayrollReport(year, month) {
  const dates = getDatesInMonth(year, month);
  const first = dates[0], last = dates[dates.length - 1];
  const inMonth = d => !!d && d >= first && d <= last;
  const emps = state.employees || [];
  const isPart = e => e.employmentType === 'parttime';
  const isPharm = e => e.dept === '약사';
  const byDept = (a, b) => DEPTS.indexOf(a.dept) - DEPTS.indexOf(b.dept) || String(a.joinDate || '').localeCompare(String(b.joinDate || ''));

  // 1) 입사 / 퇴사
  const joined = emps.filter(e => inMonth(e.joinDate)).slice().sort((a, b) => a.joinDate.localeCompare(b.joinDate) || byDept(a, b));
  const left = emps.filter(e => inMonth(e.leaveDate)).slice().sort((a, b) => a.leaveDate.localeCompare(b.leaveDate) || byDept(a, b));

  // 근무일수 변동: 이 달에 적용되기 시작한 고정 근무 변경 중, 근무하는 요일 수나 매주/격주가 바뀐 것
  const workDayChanges = [];
  emps.forEach(e => {
    (state.shiftHistory[e.id] || []).forEach(h => {
      if (!inMonth(h.applyFrom)) return;
      const oldDays = _prWorkDaysOf(h.oldShift), newDays = _prWorkDaysOf(h.newShift);
      const oldWt = h.oldWorkType || e.workType || 'full', newWt = h.workType || oldWt;
      const daysChanged = oldDays.join() !== newDays.join();
      const countChanged = oldDays.length !== newDays.length;
      const wtChanged = oldWt !== newWt;
      if (!countChanged && !wtChanged) return; // 근무 시간만 바뀐 경우(10-20 → 13-23 등)는 근무일수 변동이 아님
      workDayChanges.push({ emp: e, applyFrom: h.applyFrom, oldDays, newDays, daysChanged, oldWt, newWt, wtChanged });
    });
  });
  workDayChanges.sort((a, b) => a.applyFrom.localeCompare(b.applyFrom) || byDept(a.emp, b.emp));

  // 2) 빨간날 근무 인원 (날짜별 + 사람별). 근무 시간 계산은 공휴일 근무 리포트와 같은 함수를 쓴다.
  const holidayDates = dates.filter(isHoliday);
  const holidays = holidayDates.map(d => {
    const pharm = [], staff = [];
    emps.forEach(e => {
      if (e.joinDate && d < e.joinDate) return;
      if (e.leaveDate && d > e.leaveDate) return;
      const hours = holidayWorkedHours(e, d);
      if (!(hours > 0)) return;
      (isPharm(e) ? pharm : staff).push({ emp: e, hours: _prR1(hours) });
    });
    return { date: d, name: getHolidayName(d) || '공휴일', pharm, staff };
  });
  const holidayReport = calcHolidayWorkedReport(year, month);

  // 3) 추가근무 명단 (정규직 / 파트). 날짜별 내역도 함께.
  const ot = calcOvertimeSummaryByEmp(year, month + 1);
  const otDetail = empId => (state.overtimeRecords || [])
    .filter(r => r.empId === empId && inMonth(r.date))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.startTime).localeCompare(String(b.startTime)))
    .map(r => ({ date: r.date, startTime: r.startTime, endTime: r.endTime, hours: calcOtHours(r.startTime, r.endTime), reason: r.reason || '' }));
  const otRows = list => list.map(d => ({ emp: d.emp, count: d.count, hours: d.hours, records: otDetail(d.emp.id) }));
  const overtime = { regular: otRows(ot.regular), part: otRows(ot.part) };
  overtime.regularHours = _prR1(overtime.regular.reduce((s, d) => s + d.hours, 0));
  overtime.partHours = _prR1(overtime.part.reduce((s, d) => s + d.hours, 0));

  // 4) 파트타임 월 근무시간 (근무 교환·반차·추가근무 반영, 파트 근무 리포트와 같은 계산)
  const pt = calcPartTimeMonthlyReport(year, month);
  const ptPharm = pt.employees.filter(e => e.dept === '약사');
  const ptStaff = pt.employees.filter(e => e.dept !== '약사');
  const partTime = {
    pharm: ptPharm, staff: ptStaff,
    pharmHours: _prR1(ptPharm.reduce((s, e) => s + e.totalHours, 0)),
    staffHours: _prR1(ptStaff.reduce((s, e) => s + e.totalHours, 0)),
  };

  return { year, month, first, last, joined, left, workDayChanges, holidays, holidayReport, overtime, partTime };
}

// ── 화면 ──
function _prDefaultMonth() {
  const d = new Date(TODAY.getFullYear(), TODAY.getMonth() - 1, 1); // 지난달
  return { year: d.getFullYear(), month: d.getMonth() };
}
function initPayrollTab() {
  if (ui.prYear === undefined) { const d = _prDefaultMonth(); ui.prYear = d.year; ui.prMonth = d.month; }
  renderPayrollReport();
}
function payrollChangeMonth(dir) {
  if (ui.prYear === undefined) { const d = _prDefaultMonth(); ui.prYear = d.year; ui.prMonth = d.month; }
  const d = new Date(ui.prYear, ui.prMonth + dir, 1);
  ui.prYear = d.getFullYear(); ui.prMonth = d.getMonth();
  renderPayrollReport();
}
function payrollGoLastMonth() { const d = _prDefaultMonth(); ui.prYear = d.year; ui.prMonth = d.month; renderPayrollReport(); }

// 주민번호는 화면에서 뒷자리를 가려 두고, 누르면 보인다 (옆에서 화면을 볼 때를 대비)
function _prMaskRrn(v) {
  const s = String(v || '');
  const m = s.match(/^(\d{6})-?(\d)(\d*)$/);
  if (m) return m[1] + '-' + m[2] + '●'.repeat(Math.max(m[3].length, 6));
  return s.length > 4 ? s.slice(0, Math.ceil(s.length / 2)) + '●'.repeat(s.length - Math.ceil(s.length / 2)) : '●●●●';
}
function togglePayrollSecret(btn) {
  const span = btn.previousElementSibling; if (!span) return;
  const show = btn.dataset.shown !== '1';
  span.textContent = show ? span.dataset.full : span.dataset.masked;
  btn.dataset.shown = show ? '1' : '0';
  btn.textContent = show ? '가리기' : '보기';
}

function renderPayrollReport() {
  const wrap = document.getElementById('payrollReportWrap'); if (!wrap) return;
  if (ui.prYear === undefined) { const d = _prDefaultMonth(); ui.prYear = d.year; ui.prMonth = d.month; }
  const year = ui.prYear, month = ui.prMonth;
  const rep = calcPayrollReport(year, month);
  const payDay = new Date(year, month + 1, 15);
  const label = document.getElementById('prMonthLabel');
  if (label) label.textContent = year + '년 ' + (month + 1) + '월';
  const sub = document.getElementById('prMonthSub');
  if (sub) sub.textContent = (payDay.getFullYear() !== year ? payDay.getFullYear() + '년 ' : '') + (payDay.getMonth() + 1) + '월 15일 지급분 · ' + _prMd(rep.first) + '~' + _prMd(rep.last) + ' 근무 기준';

  const empty = msg => '<div class="pr-empty">' + msg + '</div>';
  const nameCell = e => '<strong>' + _prEsc(e.name) + '</strong>' + (e.employmentType === 'parttime' ? ' <span class="pr-chip part">파트</span>' : '');
  const deptCell = e => '<span class="pr-dim">' + _prEsc(e.dept) + '</span>';
  const H = v => _prR1(v) + '시간';

  // ── 한눈에 보기 ──
  const holPharmSet = new Set(), holStaffSet = new Set();
  rep.holidays.forEach(h => { h.pharm.forEach(x => holPharmSet.add(x.emp.id)); h.staff.forEach(x => holStaffSet.add(x.emp.id)); });
  const otPeople = rep.overtime.regular.length + rep.overtime.part.length;
  const otHours = _prR1(rep.overtime.regularHours + rep.overtime.partHours);
  const stat = (lbl, val, unit, note) => '<div class="stat-card"><div class="stat-label">' + lbl + '</div><div class="stat-value">' + val + '</div><div class="stat-sub">' + unit + (note ? ' · ' + note : '') + '</div></div>';
  let html = '<div class="stats-grid pr-stats">'
    + stat('입사', rep.joined.length, '명')
    + stat('퇴사', rep.left.length, '명')
    + stat('근무일수 변동', rep.workDayChanges.length, '건')
    + stat('빨간날 근무', rep.holidays.length ? holPharmSet.size + ' / ' + holStaffSet.size : '-', rep.holidays.length ? '명 (약사 / 직원)' : '빨간날 없음')
    + stat('추가근무', otPeople, '명', otHours + '시간')
    + stat('파트 근무', _prR1(rep.partTime.pharmHours + rep.partTime.staffHours), '시간', (rep.partTime.pharm.length + rep.partTime.staff.length) + '명')
    + '</div>';

  // ── 1. 입사 / 퇴사 / 근무일수 변동 ──
  const peopleTable = (list, dateKey, dateLabel) => '<table class="lv-table pr-table"><thead><tr><th>이름</th><th>부서</th><th>' + dateLabel + '</th></tr></thead><tbody>'
    + list.map(e => '<tr><td>' + nameCell(e) + '</td><td>' + deptCell(e) + '</td><td>' + _prEsc(e[dateKey]) + '</td></tr>').join('') + '</tbody></table>';
  const changeLine = c => {
    const parts = [];
    if (c.oldDays.length !== c.newDays.length || c.daysChanged) {
      parts.push('주 ' + c.oldDays.length + '일 → <strong>주 ' + c.newDays.length + '일</strong>'
        + '<div class="pr-dim" style="font-size:11px">' + (c.oldDays.join('·') || '없음') + ' → ' + (c.newDays.join('·') || '없음') + '</div>');
    }
    if (c.wtChanged) parts.push((_prWorkTypeLabel[c.oldWt] || c.oldWt) + ' → <strong>' + (_prWorkTypeLabel[c.newWt] || c.newWt) + '</strong>');
    return parts.join('<div style="height:4px"></div>');
  };
  html += '<div class="card"><div class="card-title pr-h">1. 입사 · 퇴사 · 근무일수 변동</div>'
    + '<div class="pr-grid3">'
    + '<div><div class="pr-sub">입사 <span class="pr-count">' + rep.joined.length + '명</span></div>' + (rep.joined.length ? peopleTable(rep.joined, 'joinDate', '입사일') : empty('입사자 없음')) + '</div>'
    + '<div><div class="pr-sub">퇴사 <span class="pr-count">' + rep.left.length + '명</span></div>' + (rep.left.length ? peopleTable(rep.left, 'leaveDate', '퇴사일') : empty('퇴사자 없음')) + '</div>'
    + '<div><div class="pr-sub">근무일수 변동 <span class="pr-count">' + rep.workDayChanges.length + '건</span></div>'
    + (rep.workDayChanges.length
      ? '<table class="lv-table pr-table"><thead><tr><th>이름</th><th>적용일</th><th>변동 내용</th></tr></thead><tbody>'
        + rep.workDayChanges.map(c => '<tr><td>' + nameCell(c.emp) + '<div>' + deptCell(c.emp) + '</div></td><td style="white-space:nowrap">' + _prMd(c.applyFrom) + '부터</td><td>' + changeLine(c) + '</td></tr>').join('')
        + '</tbody></table>'
      : empty('근무일수 변동 없음'))
    + '<div class="pr-note">직원 관리에서 고정 근무 요일 수나 매주·격주를 바꾼 경우만 나와요. 근무 시간만 바꾼 경우(10-20 → 13-23 등)는 빠져요.</div>'
    + '</div></div></div>';

  // ── 2. 빨간날 근무 인원 ──
  const nameList = list => list.length
    ? list.map(x => '<span class="pr-name">' + _prEsc(x.emp.name) + (x.emp.employmentType === 'parttime' ? '<span class="pr-chip part">파트</span>' : '') + '<span class="pr-dim"> ' + x.hours + 'h</span></span>').join('')
    : '<span class="pr-dim">없음</span>';
  const g = rep.holidayReport.groups;
  const personTable = grp => grp.employees.length
    ? '<table class="lv-table pr-table"><thead><tr><th>이름</th><th>부서</th><th>근무일</th><th>시간</th></tr></thead><tbody>'
      + grp.employees.map(e => '<tr><td><strong>' + _prEsc(e.name) + '</strong></td><td>' + '<span class="pr-dim">' + _prEsc(e.dept) + '</span></td><td>' + e.holidaysWorked + '일 <span class="pr-dim" style="font-size:11px">(' + e.dates.map(_prMd).join(', ') + ')</span></td><td class="pr-num">' + H(e.totalHours) + '</td></tr>').join('')
      + '</tbody></table>'
    : empty('근무한 사람 없음');
  html += '<div class="card"><div class="card-title pr-h">2. 빨간날 근무 인원</div>';
  if (!rep.holidays.length) {
    html += empty('이 달에는 빨간날(공휴일)이 없어요');
  } else {
    html += '<table class="lv-table pr-table pr-hol"><thead><tr><th>날짜</th><th>약사</th><th>직원</th></tr></thead><tbody>'
      + rep.holidays.map(h => '<tr><td style="white-space:nowrap"><strong style="color:#c0392b">' + _prMd(h.date) + '(' + '일월화수목금토'[parseLocalDate(h.date).getDay()] + ')</strong><div class="pr-dim" style="font-size:11px">' + _prEsc(h.name) + '</div></td>'
        + '<td><div class="pr-count">' + h.pharm.length + '명</div>' + nameList(h.pharm) + '</td>'
        + '<td><div class="pr-count">' + h.staff.length + '명</div>' + nameList(h.staff) + '</td></tr>').join('')
      + '</tbody></table>'
      + '<div class="pr-grid2" style="margin-top:12px">'
      + '<div><div class="pr-sub">약사 <span class="pr-count">' + g.pharmacist.employees.length + '명 · ' + H(g.pharmacist.totalHours) + '</span></div>' + personTable(g.pharmacist) + '</div>'
      + '<div><div class="pr-sub">직원 (약사 외 전체) <span class="pr-count">' + g.others.employees.length + '명 · ' + H(g.others.totalHours) + '</span></div>' + personTable(g.others) + '</div>'
      + '</div>'
      + '<div class="pr-note">정해진 근무 · 반차로 반만 일한 날 · 쉬는 날 추가근무 모두 들어가요. 연차로 쉰 사람은 빠져요.</div>';
  }
  html += '</div>';

  // ── 3. 추가근무 ──
  const otTable = list => '<table class="lv-table pr-table"><thead><tr><th>이름</th><th>부서</th><th>횟수</th><th>시간</th><th>내역</th></tr></thead><tbody>'
    + list.map(d => '<tr><td>' + nameCell(d.emp) + '</td><td>' + deptCell(d.emp) + '</td><td style="text-align:center">' + d.count + '회</td><td class="pr-num">' + H(d.hours) + '</td>'
      + '<td class="pr-ot-detail">' + d.records.map(r => '<div>' + _prMd(r.date) + ' ' + _prEsc(r.startTime) + '~' + _prEsc(r.endTime) + ' <span class="pr-dim">(' + r.hours + 'h' + (r.reason ? ', ' + _prEsc(r.reason) : '') + ')</span></div>').join('') + '</td></tr>').join('')
    + '</tbody></table>';
  html += '<div class="card"><div class="card-title pr-h">3. 추가근무 명단 <span class="pr-count">' + rep.overtime.regular.length + '명 · ' + H(rep.overtime.regularHours) + '</span></div>'
    + (rep.overtime.regular.length ? '<div style="overflow-x:auto">' + otTable(rep.overtime.regular) + '</div>' : empty('정규직 추가근무 없음'))
    + (rep.overtime.part.length
      ? '<div class="pr-sub" style="margin-top:14px">파트 직원 추가근무 <span class="pr-count">' + rep.overtime.part.length + '명 · ' + H(rep.overtime.partHours) + '</span></div>'
        + '<div style="overflow-x:auto">' + otTable(rep.overtime.part) + '</div>'
        + '<div class="pr-note">파트 직원의 추가근무 시간은 아래 4번 파트 근무시간에 이미 들어가 있어요.</div>'
      : '')
    + '</div>';

  // ── 4. 파트 근무시간 ──
  const ptTable = list => '<table class="lv-table pr-table"><thead><tr><th>이름</th><th>부서</th><th>근무일수</th><th>근무시간</th></tr></thead><tbody>'
    + list.map(e => '<tr><td><strong>' + _prEsc(e.name) + '</strong></td><td><span class="pr-dim">' + _prEsc(e.dept) + '</span></td><td style="text-align:center">' + e.days + '일</td><td class="pr-num">' + H(e.totalHours) + '</td></tr>').join('')
    + '</tbody></table>';
  html += '<div class="card"><div class="card-title pr-h">4. 파트 근무시간</div><div class="pr-grid2">'
    + '<div><div class="pr-sub">파트 약사 <span class="pr-count">' + rep.partTime.pharm.length + '명 · 합계 ' + H(rep.partTime.pharmHours) + '</span></div>' + (rep.partTime.pharm.length ? ptTable(rep.partTime.pharm) : empty('파트 약사 근무 없음')) + '</div>'
    + '<div><div class="pr-sub">파트 직원 <span class="pr-count">' + rep.partTime.staff.length + '명 · 합계 ' + H(rep.partTime.staffHours) + '</span></div>' + (rep.partTime.staff.length ? ptTable(rep.partTime.staff) : empty('파트 직원 근무 없음')) + '</div>'
    + '</div><div class="pr-note">직원 관리에서 고용형태가 파트타임인 사람만 나와요. 근무 교환 · 반차 · 추가근무가 반영된 실제 근무시간이에요.</div></div>';

  // ── 5. 입사자 정보 ──
  const secret = (v, masked) => v
    ? '<span class="pr-secret" data-full="' + _prEsc(v) + '" data-masked="' + _prEsc(masked) + '">' + _prEsc(masked) + '</span><button type="button" class="btn sm pr-reveal" onclick="togglePayrollSecret(this)">보기</button>'
    : '<span class="pr-missing">미입력</span>';
  html += '<div class="card"><div class="card-title pr-h">5. 입사자 정보 <span class="pr-count">' + rep.joined.length + '명</span></div>';
  if (!rep.joined.length) html += empty('이 달 입사자가 없어요');
  else {
    html += '<div style="overflow-x:auto"><table class="lv-table pr-table pr-newhire"><thead><tr><th>이름</th><th>부서</th><th>입사일</th><th>전화번호</th><th>주민번호</th><th>계좌번호</th></tr></thead><tbody>'
      + rep.joined.map(e => '<tr><td>' + nameCell(e) + '</td><td>' + deptCell(e) + '</td><td style="white-space:nowrap">' + _prEsc(e.joinDate) + '</td>'
        + '<td style="white-space:nowrap">' + (e.phone ? _prEsc(e.phone) : '<span class="pr-missing">미입력</span>') + '</td>'
        + '<td style="white-space:nowrap">' + secret(e.rrn, _prMaskRrn(e.rrn)) + '</td>'
        + '<td>' + (e.bankAccount ? _prEsc(e.bankAccount) : '<span class="pr-missing">미입력</span>') + '</td></tr>').join('')
      + '</tbody></table></div>'
      + '<div class="pr-note">' + (isDirectorMode() ? '' : '빈 칸은 직원 관리 탭에서 직원 수정으로 채울 수 있어요. ') + '주민번호는 옆 사람이 보지 않게 가려 두었어요. 보기를 누르면 보여요.</div>';
  }
  html += '</div>';

  wrap.innerHTML = html;
}
