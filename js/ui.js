// ── UI 렌더링 / 이벤트 배선 ──
// admin4_fixed.html의 화면 렌더링 로직을 다중 파일 구조로 이식.

// ══════════════════════ 공통 ══════════════════════
function closeModal(id) {
  document.getElementById(id).classList.remove('open');
  ui.editingCell = null;
  if (id === 'leaveModal') document.getElementById('leaveModal')._editId = null;
}
function renderAll() {
  renderSidebar();
  initWeekDropdowns();
  renderSchedule();
  renderLeaveTable();
  renderEmpTable();
  if (typeof renderPayrollReport === 'function') renderPayrollReport();
}

function switchTab(tab) {
  // 지금 보고 있는 탭(아래 탭·위 탭)을 한 번 더 누르면 맨 위로 부드럽게 올라간다
  const _curTab = document.getElementById('mtab-' + tab);
  if (_curTab && _curTab.classList.contains('active')) { const m = document.querySelector('.main'); if (m) m.scrollTo({ top: 0, behavior: 'smooth' }); }
  ['schedule', 'leave', 'overtime', 'memos', 'employees', 'payroll'].forEach((t, i) => {
    document.getElementById('tab' + t.charAt(0).toUpperCase() + t.slice(1)).style.display = t === tab ? '' : 'none';
    const tabBtns = document.querySelectorAll('.header-tabs .tab');
    if (tabBtns[i]) tabBtns[i].className = 'tab' + (t === tab ? ' active' : '');
    const mt = document.getElementById('mtab-' + t);
    if (mt) mt.className = 'mobile-tab' + (t === tab ? ' active' : '');
  });
  document.getElementById('sidebar').style.display = tab === 'schedule' ? '' : 'none';
  closeMobileSidebar();
  if (tab === 'leave') { initLeaveFilters(); initLeaveTableFilters(); renderLeaveTable(); renderLeaveHistory(); initCalendar(); renderLeaveBalanceSimple(); setTimeout(fitTableToScreen, 100); }
  if (tab === 'overtime') { initOvertimeTab(); }
  if (tab === 'payroll') { initPayrollTab(); }
  if (tab === 'memos') { initShiftMemoTab(); }
  if (tab === 'employees') { renderEmpTable(); }
  if (tab === 'schedule') setTimeout(fitTableToScreen, 50);
  if (tab === 'schedule') setTimeout(fitPartTimeReport, 50); // 숨겨져 있던 동안엔 폭을 잴 수 없어서 다시 맞춤
}

let _wasMobileWidth = window.innerWidth <= 768;
function checkMobile() {
  const isMobile = window.innerWidth <= 768;
  const mobileBtn = document.getElementById('mobileSidebarBtn');
  if (mobileBtn) mobileBtn.style.display = isMobile ? '' : 'none';
  // 모바일/데스크톱 경계를 넘어 리사이즈(예: 태블릿 회전)되면 직원 표 레이아웃(카드 vs 표)을 다시 그림
  if (isMobile !== _wasMobileWidth) {
    _wasMobileWidth = isMobile;
    const empTab = document.getElementById('tabEmployees');
    if (empTab && empTab.style.display !== 'none') renderEmpTable();
  }
}
window.addEventListener('resize', checkMobile);

function toggleMobileSidebar() {
  const sb = document.getElementById('sidebar');
  const ov = document.getElementById('sidebarOverlay');
  const isOpen = sb.classList.contains('mobile-open');
  if (isOpen) { sb.classList.remove('mobile-open'); ov.classList.remove('open'); }
  else { sb.classList.add('mobile-open'); ov.classList.add('open'); }
}
function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('mobile-open');
  document.getElementById('sidebarOverlay').classList.remove('open');
}

function startEditTitle() {
  const el = document.getElementById('siteTitle');
  const cur = el.textContent;
  const input = document.createElement('input');
  input.value = cur;
  input.className = 'header-title-input';
  el.replaceWith(input);
  input.focus(); input.select();
  function commit() {
    const val = input.value.trim() || cur;
    const div = document.createElement('div');
    div.className = 'header-title'; div.id = 'siteTitle'; div.title = '클릭하여 이름 수정'; div.style.cursor = 'pointer';
    div.textContent = val.replace(/^📋\s*/, ''); div.onclick = startEditTitle;
    input.replaceWith(div);
    document.title = val.replace(/^📋\s*/, '');
    try { localStorage.setItem('wms_sitename', val); } catch (e) {}
  }
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = cur; input.blur(); } });
}
function loadSiteTitle() {
  try {
    const saved = localStorage.getItem('wms_sitename');
    if (saved) { const el = document.getElementById('siteTitle'); if (el) { el.textContent = saved.replace(/^📋\s*/, ''); document.title = saved.replace(/^📋\s*/, ''); } }
  } catch (e) {}
}

// 연차/반차 신청 현황·추가근무 기록 목록은 접어두고, 제목을 누를 때만 펼친다
function toggleFold(cardId) {
  const card = document.getElementById(cardId); if (!card) return;
  const open = card.classList.toggle('open');
  const btn = card.querySelector('.fold-toggle'); if (btn) btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) setTimeout(fitTableToScreen, 0);
}
// 접힌 목록 제목 옆에 지금 고른 기간의 건수를 보여준다 (예: "11월 · 3건")
function setFoldCount(id, year, month, n) {
  const el = document.getElementById(id); if (!el) return;
  el.textContent = (month ? (+month) + '월' : year ? year + '년' : '전체') + ' · ' + n + '건';
}

// 모바일 화면에서 표가 넘칠 때 비율 축소
function fitTableToScreen() {
  if (window.innerWidth > 768) { if (window.refreshSchFloatHead) refreshSchFloatHead(); return; }
  const targets = [
    { tblId: 'screenSchTable', wrapSel: '.sch-wrap' },
    { tblId: 'screenSummary', wrapSel: '.sum-wrap' },
    { tblId: 'leaveTable', wrapId: 'leaveTableWrap' },
    { tblId: 'overtimeTable', wrapId: 'overtimeTableWrap' },
  ];
  targets.forEach(({ tblId, wrapSel, wrapId }) => {
    const tbl = document.getElementById(tblId); if (!tbl) return;
    const wrap = wrapId ? document.getElementById(wrapId) : tbl.closest(wrapSel); if (!wrap) return;
    // 다른 탭에 가려져 있는 표는 폭을 잴 수 없으니 건드리지 않는다 (예전엔 여기서 줄인 크기를 풀어버려서 돌아오면 표가 화면 밖으로 넘쳤다)
    if (!wrap.offsetParent) return;
    tbl.style.transform = ''; tbl.style.transformOrigin = ''; tbl.dataset.scale = '1'; wrap.style.height = ''; wrap.style.overflow = 'visible';
    const tblW = tbl.scrollWidth, wrapW = wrap.clientWidth;
    if (tblW > wrapW && wrapW > 0) {
      const scale = wrapW / tblW;
      tbl.dataset.scale = String(scale);
      tbl.style.transform = 'scale(' + scale + ')'; tbl.style.transformOrigin = 'top left';
      wrap.style.height = (tbl.scrollHeight * scale) + 'px';
    }
  });
  if (window.refreshSchFloatHead) refreshSchFloatHead();
}
// 휴대폰 브라우저의 "실제로 보이는" 화면 높이를 CSS 변수(--app-h)로 넘긴다. 아이폰 사파리의 100vh는 주소창이
// 숨었을 때 기준이라 화면보다 커서, 맨 아래 내용이 가려지거나 손을 떼면 화면이 위로 튕겼다.
function setAppHeight() { document.documentElement.style.setProperty('--app-h', window.innerHeight + 'px'); }
setAppHeight();
window.addEventListener('resize', setAppHeight);
window.addEventListener('orientationchange', setAppHeight);
// 글꼴(Pretendard)이 늦게 받아지면 표 높이가 달라져 줄여 둔 표의 아래쪽이 잘릴 수 있어, 글꼴을 받은 뒤와
// 화면 크기가 바뀐 뒤(가로/세로 회전 등)에 한 번 더 맞춘다.
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitTableToScreen());
let _fitResizeTimer = null;
window.addEventListener('resize', () => { clearTimeout(_fitResizeTimer); _fitResizeTimer = setTimeout(fitTableToScreen, 150); });
function fitCalToScreen() {
  if (window.innerWidth > 768) return;
  [['calGrid', 'calGridWrap'], ['otCalGrid', 'otCalGridWrap']].forEach(([gridId, wrapId]) => {
    const grid = document.getElementById(gridId);
    const wrap = document.getElementById(wrapId) || (grid && grid.parentElement);
    if (!grid || !wrap) return;
    grid.style.transform = ''; grid.style.transformOrigin = ''; wrap.style.height = '';
    const gridW = grid.scrollWidth, wrapW = wrap.clientWidth || wrap.offsetWidth;
    if (gridW > 0 && wrapW > 0 && gridW > wrapW) {
      const scale = wrapW / gridW;
      grid.style.transform = 'scale(' + scale + ')'; grid.style.transformOrigin = 'top left';
      wrap.style.height = (grid.scrollHeight * scale) + 'px'; wrap.style.overflow = 'visible';
    }
  });
}
window.addEventListener('resize', fitCalToScreen);

document.addEventListener('click', e => {
  // 모달 배경 클릭 시 닫기 (index.html 로드 후 위임)
});

// ══════════════════════ 사이드바 ══════════════════════
// 근무표 왼쪽 필터: 부서 단위로만 거른다 (전체 / 약사 / 일본어 / 중국어 / 물류)
function renderSidebar() {
  const off = ui.weekOffset;
  const count = dept => state.employees.filter(e => (!dept || e.dept === dept) && isActiveForWeek(e, off)).length;
  const item = (dept, label) => '<div class="emp-item' + ((ui.selectedDept || null) === dept ? ' selected' : '') + '" onclick="selectDept(' + (dept ? "'" + dept + "'" : 'null') + ')">'
    + '<div class="emp-name-s" style="flex:1">' + label + '</div><span style="font-size:11px;color:#999">' + count(dept) + '명</span></div>';
  document.getElementById('empList').innerHTML = item(null, '전체') + DEPTS.map(d => item(d, d)).join('');
}
function selectDept(dept) {
  ui.selectedDept = dept;
  renderSchedule(); // renderSchedule이 사이드바도 다시 그림
  if (window.innerWidth <= 768 && typeof closeMobileSidebar === 'function') closeMobileSidebar();
}

// ══════════════════════ 근무표 ══════════════════════
function buildSchTable(el, off) {
  const days = getWeekDays(off);
  const emps = ui.selectedDept ? state.employees.filter(e => e.dept === ui.selectedDept) : state.employees;
  const depts = DEPTS.filter(d => emps.some(e => e.dept === d));
  const isMobile = window.innerWidth <= 768;
  const deptW = isMobile ? '22px' : '40px';
  const nameW = isMobile ? '40px' : '60px';
  let html = '<colgroup><col style="width:' + deptW + '"><col style="width:' + nameW + '">' + days.map(() => '<col>').join('') + '</colgroup>'
    + '<thead><tr><th>부서</th><th style="text-align:left;padding-left:7px">직원</th>'
    + days.map((d, i) => {
        const dateStr = toLocalDateStr(d);
        const hol = isHoliday(dateStr);
        const wknd = i >= 5 || hol;
        const holName = hol ? getHolidayName(dateStr) : '';
        return '<th class="' + (wknd ? 'wknd' : '') + '"' + (hol ? ' title="' + holName + '"' : '') + '>' + DAY_KO[i] + (hol ? ' 🔴' : '') + '<br><span style="font-weight:400;font-size:10px">' + (d.getMonth() + 1) + '/' + d.getDate() + '</span></th>';
      }).join('')
    + '</tr></thead><tbody>';
  const colCount = days.length + 2;
  depts.forEach((dept, deptIdx) => {
    const de = emps.filter(e => e.dept === dept && isActiveForWeek(e, off));
    if (!de.length) return;
    if (deptIdx > 0) html += '<tr><td colspan="' + colCount + '" style="height:8px;background:#f5f4f0;border:none;padding:0"></td></tr>';
    de.forEach((emp, ri) => {
      html += '<tr>';
      if (ri === 0) html += '<td class="dept-cell" rowspan="' + de.length + '">' + dept + '</td>';
      html += '<td class="emp-cell"><span style="font-size:11px;font-weight:600">' + emp.name + '</span></td>';
      days.forEach((dayDate, di) => {
        const dateStr = toLocalDateStr(dayDate);
        const sh = getShift(emp, di, off);
        // 추가근무 기록 (추가근무 탭에서 등록) — 원래 쉬는 날에 한 추가근무는 그 시간을 파란 칸으로 보여준다
        const otRecs = (state.overtimeRecords || []).filter(r => r.empId === emp.id && r.date === dateStr);
        const otHours = Math.round(otRecs.reduce((t, r) => t + calcOtHours(r.startTime, r.endTime), 0) * 10) / 10;
        const otOnlyPill = () => {
          const t = otRecs.filter(r => r.startTime && r.endTime).map(r => r.startTime.replace(/:00$/, '').replace(/^0/, '') + '-' + r.endTime.replace(/:00$/, '').replace(/^0/, '')).join(', ');
          return '<div class="shift-pill" style="pointer-events:none;background:#e3f2fd;color:#1565c0">' + (t || '추가근무') + '</div>';
        };
        if (sh === '__off__' && otHours) {
          html += '<td onclick="openShiftEdit(' + emp.id + ',' + di + ')" style="cursor:pointer">'
            + '<div class="shift-cell" style="flex-direction:column;gap:0;position:relative">' + otOnlyPill() + '</div></td>';
          return;
        }
        if (sh === '__off__') {
          html += '<td onclick="openShiftEdit(' + emp.id + ',' + di + ')" style="cursor:pointer">'
            + '<div style="width:100%;height:40px;display:flex;align-items:center;justify-content:center;background:#f7f7f7"><span style="font-size:10px;color:#ccc">—</span></div></td>';
          return;
        }
        let lb, cl, extraLabel = '';
        const k = weekKey(off);
        const isManuallySet = state.schedules[k]?.[emp.id]?.[di] !== undefined;
        const otRange = getWorkedRangeForDate(emp, dateStr);

        if (sh === 'half' || sh === 'half_pm') {
          const base = getBaseShift(emp, di, off);
          lb = getHalfLabel(base, sh); cl = 's-half';
          extraLabel = '<div style="font-size:9px;color:#880e4f;margin-top:1px;pointer-events:none">' + (sh === 'half' ? '오전반차' : '오후반차') + '</div>';
        } else if (sh === 'off' && isManuallySet) {
          lb = ''; cl = '';
          if (otHours) { lb = null; extraLabel = otOnlyPill(); }
        } else if (isFullShiftKey(sh) && otRange) {
          // 기능5: 추가근무가 있으면 실제 근무 구간을 표시 (예: 10-20 + 3h → 10-23)
          lb = otRange.text; cl = shiftCls(sh);
        } else if (sh === 'off' && otHours) {
          lb = null; extraLabel = otOnlyPill();
        } else {
          cl = shiftCls(sh); lb = shiftLabel(sh);
        }

        const noteText = getNote(emp.id, di, off);
        const hasOtNote = noteText && noteText.includes('[추가근무]');
        const hasManualNote = noteText && noteText.split('\n').some(l => !l.startsWith('[추가근무]') && l.trim());
        const noteDot = hasOtNote && hasManualNote
          ? '<span title="' + noteText + '" style="position:absolute;top:3px;right:4px;width:6px;height:6px;border-radius:50%;background:linear-gradient(135deg,#1565c0 50%,#f57f17 50%);pointer-events:none"></span>'
          : hasOtNote
          ? '<span title="' + noteText + '" style="position:absolute;top:3px;right:4px;width:6px;height:6px;border-radius:50%;background:#1565c0;pointer-events:none"></span>'
          : hasManualNote
          ? '<span title="' + noteText + '" style="position:absolute;top:3px;right:4px;width:6px;height:6px;border-radius:50%;background:#f57f17;pointer-events:none"></span>' : '';
        const swap = getSwapForCell(emp, dateStr);
        // 교환 내용은 칸을 눌렀을 때 뜨는 근무 변경 창에 보여준다 (마우스를 올려야만 보이던 말풍선은 없앰)
        const swapMark = swap ? '<span style="position:absolute;top:3px;left:4px;width:7px;height:7px;border-radius:50%;background:#1e88e5;pointer-events:none"></span>' : '';
        html += '<td onclick="openShiftEdit(' + emp.id + ',' + di + ')">'
          + '<div class="shift-cell" style="flex-direction:column;gap:0;position:relative">'
          + noteDot + swapMark
          + (lb ? '<div class="shift-pill ' + cl + '" style="pointer-events:none">' + lb + '</div>' : lb === null ? '' : '<span style="font-size:10px;color:#ccc">-</span>')
          + extraLabel
          + '</div></td>';
      });
      html += '</tr>';
    });
  });
  el.innerHTML = html + '</tbody>';
}

function buildSummaryTable(el, off) {
  const days = getWeekDays(off);
  const activeDepts = DEPTS.filter(d => state.employees.some(e => e.dept === d));
  const shiftDefs = [{ keys: AM_KEYS, label: '오전', cls: 's-1020' }, { keys: PM_KEYS, label: '오후', cls: 's-1323' }];
  const isMobile = window.innerWidth <= 768;
  const shiftW = isMobile ? '20px' : '44px';
  const deptW = isMobile ? '28px' : '72px';
  // 요일 칸은 같은 너비(각 1/7)로 — 이름(시간)이 안 들어갈 때만 그 칸이 넓어진다
  let html = '<colgroup><col style="width:' + shiftW + '"><col style="width:' + deptW + '">' + days.map(() => '<col style="width:' + (100 / 7).toFixed(2) + '%">').join('') + '</colgroup>'
    + '<thead><tr><th colspan="2"></th>'
    + days.map((d, i) => {
        const hol = isHoliday(toLocalDateStr(d));
        return '<th class="' + ((i >= 5 || hol) ? 'wknd' : '') + '">' + DAY_KO[i] + '<br><span style="font-weight:400;font-size:10px">' + (d.getMonth() + 1) + '/' + d.getDate() + '</span></th>';
      }).join('')
    + '</tr></thead><tbody>';
  shiftDefs.forEach((sd, sdIdx) => {
    const rowDepts = activeDepts.filter(d => !PM_EXCLUDE_DEPTS.includes(d) || sd.keys === AM_KEYS);
    if (!rowDepts.length) return;
    if (sdIdx > 0) { const colCount = days.length + 2; html += '<tr><td colspan="' + colCount + '" style="height:8px;background:#f5f4f0;border:none;padding:0"></td></tr>'; }
    rowDepts.forEach((dept, di) => {
      const dEmps = state.employees.filter(e => e.dept === dept);
      html += '<tr>';
      if (di === 0) html += '<td class="sum-shift-cell" rowspan="' + rowDepts.length + '"><div class="sum-shift-inner"><div class="shift-pill ' + sd.cls + '" style="font-size:10px">' + sd.label + '</div></div></td>';
      html += '<td class="sum-dept-cell" style="width:80px">' + dept + '</td>';
      days.forEach((_, di2) => {
        const entries = dEmps.filter(e => isActiveForWeek(e, off)).map(e => { const { shiftKey, isHalf, halfType } = getDisplayInfo(e, di2, off); return { name: e.name, shiftKey, isHalf, halfType }; }).filter(x => shiftInSummaryRow(sd.keys === AM_KEYS, x.shiftKey, dept));
        const cell = entries.map(x => {
          // 이름(시간)은 항상 한 줄로 이름 옆에
          const nw = t => '<span style="white-space:nowrap">' + t + '</span>';
          if (x.isHalf) { const timeLabel = getHalfLabel(x.shiftKey, x.halfType); return nw(x.name + '<span style="font-size:9px;color:#c0392b">(' + timeLabel + ')</span>'); }
          if (isCustomShiftKey(x.shiftKey)) return nw(x.name + '<span style="font-size:9px;color:#666">(' + shiftLabel(x.shiftKey) + ')</span>');
          return nw(x.name);
        }).join('<br>');
        html += '<td class="sum-name-cell">' + (cell || '<span style="color:#ddd">-</span>') + '</td>';
      });
      html += '</tr>';
    });
  });
  el.innerHTML = html + '</tbody>';
}

function renderConfirmBadgeAndButtons() {
  const off = ui.weekOffset;
  const k = weekKey(off);
  const isConf = isWeekConfirmed(off);
  const badge = document.getElementById('confirmBadge');
  badge.className = 'confirm-badge ' + (isConf ? 'confirmed' : 'unconfirmed');
  badge.textContent = isConf ? '✓ 확정됨' : '● 미확정';
  const confirmBtn = document.getElementById('confirmScheduleBtn');
  const unconfirmBtn = document.getElementById('unconfirmScheduleBtn');
  const resetBtn = document.getElementById('resetWeekBtn');
  if (confirmBtn) confirmBtn.style.display = isConf ? 'none' : '';
  if (unconfirmBtn) unconfirmBtn.style.display = isConf ? '' : 'none';
  if (resetBtn) resetBtn.disabled = isConf;
}

function renderSchedule() {
  syncWeekDropdowns();
  const odd = isOddWeek(ui.weekOffset);
  const wb = document.getElementById('weekTypeBadge');
  wb.textContent = odd ? '홀수 주' : '짝수 주';
  wb.style.background = odd ? '#e8f5e9' : '#e3f2fd';
  wb.style.color = odd ? '#2e7d32' : '#1565c0';
  renderConfirmBadgeAndButtons();
  renderSidebar(); // 주를 옮기면 부서별 인원수도 그 주 기준으로
  buildSchTable(document.getElementById('screenSchTable'), ui.weekOffset);
  buildSummaryTable(document.getElementById('screenSummary'), ui.weekOffset);
  updateStats();
  renderHolidayManager();
  renderHolidayReport();
  initSwapHistoryFilters();
  syncSwapHistoryMonth();
  renderSwapHistory();
  syncPartTimeReportMonth();
  renderPartTimeReport();
  setTimeout(fitTableToScreen, 50);
}

// ── 주차 드롭다운 ──
function initWeekDropdowns() {
  const yr = document.getElementById('weekYearSel');
  const cur = TODAY.getFullYear();
  yr.innerHTML = [cur - 1, cur, cur + 1].map(y => '<option value="' + y + '"' + (y === cur ? ' selected' : '') + '>' + y + '년</option>').join('');
  populateWeekMonthSel();
  populateWeekPickSel(cur, TODAY.getMonth());
  syncWeekDropdowns();
}
function populateWeekMonthSel() {
  document.getElementById('weekMonthSel').innerHTML = Array.from({ length: 12 }, (_, i) => '<option value="' + i + '">' + (i + 1) + '월</option>').join('');
}
function populateWeekPickSel(year, month) {
  const el = document.getElementById('weekPickSel');
  const weeks = getWeeksInMonth(year, month);
  const fmt = d => (d.getMonth() + 1) + '/' + d.getDate();
  el.innerHTML = weeks.map(off => {
    const days = getWeekDays(off);
    const label = days[0].getFullYear() + '년 ' + fmt(days[0]) + ' ~ ' + fmt(days[6]);
    const odd = isOddWeek(off);
    const conf = isWeekConfirmed(off) ? ' ✓' : '';
    return '<option value="' + off + '">' + label + ' (' + (odd ? '홀' : '짝') + '주)' + conf + '</option>';
  }).join('');
}
function syncWeekDropdowns() {
  const days = getWeekDays(ui.weekOffset);
  const year = days[0].getFullYear(), month = days[0].getMonth();
  const yr = document.getElementById('weekYearSel'), mo = document.getElementById('weekMonthSel'), pk = document.getElementById('weekPickSel');
  if (!yr || !mo || !pk) return;
  if (yr.value != year) { yr.value = year; if (!yr.value) { yr.innerHTML += '<option value="' + year + '">' + year + '년</option>'; yr.value = year; } }
  mo.value = month;
  populateWeekPickSel(year, month);
  pk.value = ui.weekOffset;
  if (pk.value != ui.weekOffset) {
    const fmt = d => (d.getMonth() + 1) + '/' + d.getDate();
    const d0 = getWeekDays(ui.weekOffset);
    const label = d0[0].getFullYear() + '년 ' + fmt(d0[0]) + ' ~ ' + fmt(d0[6]);
    pk.innerHTML = '<option value="' + ui.weekOffset + '">' + label + '</option>' + pk.innerHTML;
    pk.value = ui.weekOffset;
  }
}
function onWeekSelChange() { populateWeekPickSel(+document.getElementById('weekYearSel').value, +document.getElementById('weekMonthSel').value); }
function onWeekPick() { ui.weekOffset = +document.getElementById('weekPickSel').value; renderSchedule(); }
function goToThisWeek() { ui.weekOffset = 0; renderSchedule(); }
function changeWeek(dir) { ui.weekOffset += dir; renderSchedule(); }
function updateStats() {
  // 퇴사한 직원(퇴사일이 오늘보다 이전)은 인원수에서 뺀다
  const working = state.employees.filter(e => !isResigned(e));
  document.getElementById('statTotal').textContent = working.length;
  DEPTS.forEach((dept, i) => { const el = document.getElementById('statDept' + i); if (el) el.textContent = working.filter(e => e.dept === dept).length; });
}

// ── 확정/해제/초기화 UI 래퍼 ──
function confirmScheduleUI() { confirmSchedule(ui.weekOffset); renderSchedule(); }
function unconfirmScheduleUI() { unconfirmSchedule(ui.weekOffset); }
function resetWeekScheduleUI() { resetWeekSchedule(ui.weekOffset); }

// ── 근무 변경 모달 ──
// 근무 변경 창에 보여줄 이 칸의 근무 교환 내용 (없으면 '')
function shiftSwapInfoText(emp, dateStr) {
  const swap = getSwapForCell(emp, dateStr);
  if (!swap) return '';
  const c = swap.cells.find(x => x.empId === emp.id && x.date === dateStr);
  // 근무일 옮김은 창 제목에 이미 이름이 있으니 날짜만 적는다
  return (isSelfSwap(swap) ? '근무일 옮김: ' : '근무 교환: ') + swapSummaryNoName(swap)
    + '\n이 날 근무: ' + swapShiftLabel(c.before) + ' → ' + swapShiftLabel(c.after)
    + (swap.memo ? '\n사유: ' + swap.memo : '');
}
function openShiftEdit(empId, di) {
  const emp = state.employees.find(e => e.id === empId);
  const d = getWeekDays(ui.weekOffset)[di];
  const swapInfo = emp ? shiftSwapInfoText(emp, toLocalDateStr(d)) : '';
  if (isWeekConfirmed(ui.weekOffset)) { alert((swapInfo ? swapInfo + '\n\n' : '') + '이 주는 확정되어 있습니다. 수정하려면 먼저 확정을 해제하세요.'); return; }
  ui.editingCell = { empId, di };
  const swapEl = document.getElementById('shiftSwapInfo');
  swapEl.style.display = swapInfo ? '' : 'none';
  swapEl.textContent = swapInfo;
  const isOrigOff = !shouldWork(emp, di, ui.weekOffset);
  document.getElementById('shiftModalTitle').innerHTML = emp.name + ' — ' + (d.getMonth() + 1) + '/' + d.getDate() + ' 근무 변경'
    + (isOrigOff ? ' <span style="font-size:11px;font-weight:400;color:#f57f17">(원래 비근무일)</span>' : '');
  const cur = getShift(emp, di, ui.weekOffset);
  document.getElementById('shiftSelect').value = (cur === '__off__') ? 'off' : isCustomShiftKey(cur) ? 'custom' : cur;
  // 직접 입력 칸에는 지금 근무 시간을 미리 채워둔다 (예: 10-20 근무에서 5시간만 하면 종료만 15:00으로)
  const dateStr = toLocalDateStr(d);
  const range = shiftRangeMin(cur) || shiftRangeMin(getBaseShiftForDate(emp, dateStr)) || SHIFT_RANGE_MIN['1020'];
  const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  document.getElementById('customShiftStart').value = hhmm(range[0]);
  document.getElementById('customShiftEnd').value = hhmm(range[1]);
  onShiftSelectChange();
  const fullNote = getNote(empId, di, ui.weekOffset);
  const otLines = fullNote.split('\n').filter(l => l.startsWith('[추가근무]'));
  const manualLines = fullNote.split('\n').filter(l => !l.startsWith('[추가근무]')).join('\n').trim();
  const otNoteEl = document.getElementById('shiftOtNote');
  if (otLines.length) { otNoteEl.style.display = ''; otNoteEl.textContent = otLines.join('\n'); }
  else { otNoteEl.style.display = 'none'; otNoteEl.textContent = ''; }
  document.getElementById('shiftNote').value = manualLines;
  // 고정 메모: 이미 고정된 메모면 체크된 상태로 보여준다
  const pinned = manualLines && typeof isMemoPinned === 'function' && isMemoPinned(empId, manualLines);
  const pinBox = document.getElementById('shiftPin');
  if (pinBox) pinBox.checked = !!pinned;
  const hint = document.getElementById('shiftPinnedHint');
  if (hint) { hint.style.display = pinned ? '' : 'none'; hint.textContent = pinned ? '이 메모는 이미 고정 메모에 있어요 (근무 메모 탭에서 수정·삭제)' : ''; }
  document.getElementById('shiftModal').classList.add('open');
}
function onShiftSelectChange() {
  const isCustom = document.getElementById('shiftSelect').value === 'custom';
  document.getElementById('customShiftRow').style.display = isCustom ? '' : 'none';
  if (isCustom) updateCustomShiftInfo();
}
function readCustomShiftInput() {
  const toMin = v => { if (!v) return null; const [h, m] = v.split(':').map(Number); return h * 60 + m; };
  const s = toMin(document.getElementById('customShiftStart').value);
  const e = toMin(document.getElementById('customShiftEnd').value);
  if (s === null || e === null) return { error: '시작 시간과 종료 시간을 모두 입력해 주세요.' };
  if (e <= s) return { error: '종료 시간이 시작 시간보다 늦어야 해요.' };
  return { start: s, end: e };
}
function updateCustomShiftInfo() {
  const r = readCustomShiftInput();
  const el = document.getElementById('customShiftInfo');
  if (r.error) { el.style.color = '#c0392b'; el.textContent = r.error; return; }
  const mins = r.end - r.start, h = Math.floor(mins / 60), m = mins % 60;
  el.style.color = '#555';
  el.textContent = '근무표 표시: ' + formatMinutesLabel(r.start) + '-' + formatMinutesLabel(r.end)
    + ' · 총 ' + h + '시간' + (m ? ' ' + m + '분' : '') + ' · ' + (r.start < CUSTOM_PM_START_MIN ? '오전' : '오후') + ' 근무로 표시';
}
function applyShift() {
  const { empId, di } = ui.editingCell;
  let sel = document.getElementById('shiftSelect').value;
  if (sel === 'custom') {
    const r = readCustomShiftInput();
    if (r.error) { alert(r.error); return; }
    // 정해진 근무와 시간이 같으면 그 근무로 저장한다 (예: 10:00~20:00 → 10-20)
    const preset = Object.keys(SHIFT_RANGE_MIN).find(k => SHIFT_RANGE_MIN[k][0] === r.start && SHIFT_RANGE_MIN[k][1] === r.end);
    sel = preset || makeCustomShiftKey(r.start, r.end);
  }
  const emp = state.employees.find(e => e.id === empId);
  const isOrigOff = !shouldWork(emp, di, ui.weekOffset);
  const dateStr = toLocalDateStr(getWeekDays(ui.weekOffset)[di]);

  const existingIdx = state.leaveRequests.findIndex(r => r.empId === empId && r.start === dateStr && r.end === dateStr && (r.type === 'annual' || r.type === 'half' || r.type === 'half_pm'));

  if (sel === 'annual' || sel === 'half' || sel === 'half_pm') {
    if (existingIdx >= 0) { state.leaveRequests[existingIdx].type = sel; }
    else { state.leaveRequests.push({ id: nextId(state.leaveRequests), empId, type: sel, start: dateStr, end: dateStr, reason: '근무표에서 등록', status: 'approved', createdAt: toLocalDateStr(TODAY) }); }
    const k = weekKey(ui.weekOffset);
    // 근무 교환한 날, 시간을 직접 입력한 날은 그 근무를 남겨둔다 (반차 시간이 그 근무 기준이 되도록)
    const prevOv = state.schedules[k]?.[empId]?.[di];
    if (prevOv !== undefined && !getSwapForCell(emp, dateStr) && !isCustomShiftKey(prevOv)) delete state.schedules[k][empId][di];
    state.confirmed[k] = false;
  } else {
    if (existingIdx >= 0) state.leaveRequests.splice(existingIdx, 1);
    if (isOrigOff && sel === 'off') {
      const k = weekKey(ui.weekOffset);
      if (state.schedules[k]?.[empId]?.[di] !== undefined) { delete state.schedules[k][empId][di]; state.confirmed[k] = false; }
    } else {
      setShiftRaw(empId, di, sel, ui.weekOffset);
    }
  }
  const manualNote = document.getElementById('shiftNote').value;
  const existingNote = getNote(empId, di, ui.weekOffset);
  const otLines = existingNote.split('\n').filter(l => l.startsWith('[추가근무]'));
  const combined = otLines.join('\n') + (otLines.length && manualNote.trim() ? '\n' : '') + manualNote;
  setNote(empId, di, combined, ui.weekOffset);
  // "고정 메모로도 남기기"를 체크했으면 이 메모를 그 직원의 고정 메모에 붙인다 (날짜 메모는 그대로)
  const pinBox = document.getElementById('shiftPin');
  if (pinBox && pinBox.checked && manualNote.trim() && typeof addToPinnedMemo === 'function') addToPinnedMemo(empId, manualNote);
  save(); closeModal('shiftModal'); renderSchedule();
}

// ══════════════════════ 근무 교환 ══════════════════════
function swapEsc(t) { return String(t).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch])); }
function swapEmpOptions(selectedId, query) {
  const q = (query || '').replace(/\s+/g, '').toLowerCase();
  const emps = DEPTS.flatMap(d => state.employees.filter(e => e.dept === d && !isResigned(e)))
    .filter(e => !q || e.name.replace(/\s+/g, '').toLowerCase().includes(q));
  return '<option value="">' + (q ? (emps.length ? '검색 결과 ' + emps.length + '명' : '검색 결과 없음') : '선택') + '</option>' + emps.map(e => '<option value="' + e.id + '"' + (e.id === selectedId ? ' selected' : '') + '>' + swapEsc(e.name) + ' (' + e.dept + ')</option>').join('');
}
// 교환 등록 창: 이름을 입력하면 아래 목록이 그 이름만 남도록 줄어든다. 한 명만 남으면 바로 선택된다.
function filterSwapEmp(which) {
  const sel = document.getElementById('swapEmp' + which);
  const q = document.getElementById('swapEmp' + which + 'Q').value;
  sel.innerHTML = swapEmpOptions(+sel.value || null, q);
  const matches = [...sel.options].filter(o => o.value);
  if (q.trim() && matches.length === 1) sel.value = matches[0].value;
  renderSwapPreview();
}
function pickFirstSwapEmp(which) {
  const sel = document.getElementById('swapEmp' + which);
  const first = [...sel.options].find(o => o.value);
  if (first) { sel.value = first.value; renderSwapPreview(); }
}
function getSwapMode() { return document.querySelector('input[name="swapMode"]:checked').value; }
function openSwapModal() {
  document.getElementById('swapEmpA').innerHTML = swapEmpOptions(ui.selectedEmpId);
  document.getElementById('swapEmpB').innerHTML = swapEmpOptions(null);
  document.getElementById('swapEmpAQ').value = '';
  document.getElementById('swapEmpBQ').value = '';
  document.querySelector('input[name="swapMode"][value="same"]').checked = true;
  const defDate = ui.weekOffset === 0 ? toLocalDateStr(TODAY) : weekKey(ui.weekOffset);
  document.getElementById('swapDate1').value = defDate;
  document.getElementById('swapDate2').value = '';
  document.getElementById('swapMemo').value = '';
  onSwapModeChange();
  document.getElementById('swapModal').classList.add('open');
}
function onSwapModeChange() {
  const mode = getSwapMode(), self = mode === 'self', twoDates = mode !== 'same';
  document.getElementById('swapDate2Wrap').style.display = twoDates ? '' : 'none';
  document.getElementById('swapDate1Label').textContent = self ? '원래 근무일 (쉬는 날)' : twoDates ? '첫 번째 날짜' : '날짜';
  document.getElementById('swapDate2Label').textContent = self ? '대체 근무일' : '두 번째 날짜';
  document.getElementById('swapEmpBWrap').style.display = self ? 'none' : '';
  document.getElementById('swapEmpALabel').textContent = self ? '직원' : '직원 1';
  renderSwapPreview();
}
function readSwapForm() {
  const a = +document.getElementById('swapEmpA').value || null;
  const mode = getSwapMode();
  // 혼자 날짜 바꾸기는 직원 1·2를 같은 사람으로 넘긴다 (swapEngine이 type:'self'로 기록)
  const b = mode === 'self' ? a : (+document.getElementById('swapEmpB').value || null);
  const dates = [document.getElementById('swapDate1').value];
  if (mode !== 'same') dates.push(document.getElementById('swapDate2').value);
  return { a, b, dates };
}
function renderSwapPreview() {
  const { a, b, dates } = readSwapForm();
  const el = document.getElementById('swapPreview');
  const btn = document.getElementById('swapSubmitBtn');
  if (!a || !b || dates.some(d => !d)) { el.innerHTML = '<span style="color:#999">' + (getSwapMode() === 'self' ? '직원과 두 날짜를 고르면 바뀌는 내용을 미리 보여드려요.' : '직원 두 명과 날짜를 고르면 바뀌는 내용을 미리 보여드려요.') + '</span>'; btn.disabled = true; return; }
  const plan = planShiftSwap(a, b, dates);
  let html = '';
  if (plan.errors.length) {
    html = plan.errors.map(e => '<div style="color:#c0392b">⚠ ' + swapEsc(e) + '</div>').join('');
  } else {
    html = '<div style="font-weight:600;margin-bottom:2px">바뀌는 내용</div>' + plan.cells.map(c => {
      const emp = state.employees.find(e => e.id === c.empId);
      const changed = swapNorm(c.before) !== swapNorm(c.after);
      return '<div' + (changed ? '' : ' style="color:#aaa"') + '>' + c.date.slice(5).replace('-', '/') + ' ' + swapEsc(emp.name) + ': '
        + swapShiftLabel(c.before) + ' → <strong>' + swapShiftLabel(c.after) + '</strong>'
        + (changed ? '' : ' (변화 없음)') + '</div>';
    }).join('');
    if (dates.some(d => isDateConfirmed(d))) html += '<div style="color:#f57f17;margin-top:4px">확정된 주가 포함되어 있어요. 확정된 근무표에 바로 반영됩니다.</div>';
  }
  el.innerHTML = html;
  btn.disabled = !!plan.errors.length;
}
function submitSwap() {
  const { a, b, dates } = readSwapForm();
  const res = applyShiftSwap(a, b, dates, document.getElementById('swapMemo').value);
  if (!res.ok) { alert(res.errors.join('\n')); return; }
  closeModal('swapModal');
  renderSchedule();
}
function initSwapHistoryFilters() {
  const ySel = document.getElementById('swapYearSel');
  if (!ySel) return;
  const curY = ySel.value || String(TODAY.getFullYear());
  const years = new Set([TODAY.getFullYear(), +curY]);
  (state.shiftSwaps || []).forEach(s => s.dates.forEach(d => years.add(+d.slice(0, 4))));
  ySel.innerHTML = [...years].sort().map(y => '<option value="' + y + '"' + (String(y) === curY ? ' selected' : '') + '>' + y + '년</option>').join('');
  const mSel = document.getElementById('swapMonthSel');
  if (!mSel.options.length) mSel.innerHTML = '<option value="">전체</option>' + Array.from({ length: 12 }, (_, i) => '<option value="' + String(i + 1).padStart(2, '0') + '">' + (i + 1) + '월</option>').join('');
  const eSel = document.getElementById('swapEmpSel');
  const curE = eSel.value;
  eSel.innerHTML = '<option value="">전체 직원</option>' + DEPTS.flatMap(d => state.employees.filter(e => e.dept === d)).map(e => '<option value="' + e.id + '"' + (String(e.id) === curE ? ' selected' : '') + '>' + swapEsc(e.name) + '</option>').join('');
}
// 근무 교환 내역은 근무표에서 보고 있는 달(주차 드롭다운과 같은 기준)을 따라간다.
// 같은 달 안에서 주를 옮길 때는 직접 고른 연/월(전체 포함)을 그대로 둔다.
function syncSwapHistoryMonth() {
  const ySel = document.getElementById('swapYearSel'), mSel = document.getElementById('swapMonthSel');
  if (!ySel || !mSel) return;
  const d = getWeekDays(ui.weekOffset)[0];
  const y = String(d.getFullYear()), m = String(d.getMonth() + 1).padStart(2, '0');
  if (ui.swapHistoryMonth === y + '-' + m) return;
  ui.swapHistoryMonth = y + '-' + m;
  if (![...ySel.options].some(o => o.value === y)) ySel.innerHTML += '<option value="' + y + '">' + y + '년</option>';
  ySel.value = y;
  mSel.value = m;
}
function renderSwapHistory() {
  const table = document.getElementById('swapHistoryTable');
  if (!table) return;
  if (!document.getElementById('swapYearSel').options.length) initSwapHistoryFilters();
  const year = document.getElementById('swapYearSel').value;
  const month = document.getElementById('swapMonthSel').value;
  const empId = +document.getElementById('swapEmpSel').value || null;
  const prefix = month ? year + '-' + month : year;
  const list = activeShiftSwaps()
    .filter(s => s.dates.some(d => d.startsWith(prefix)))
    .filter(s => !empId || s.empA === empId || s.empB === empId)
    .sort((x, y) => y.dates[0].localeCompare(x.dates[0]) || y.id - x.id);
  const name = id => { const e = state.employees.find(x => x.id === id); return e ? swapEsc(e.name) : '(삭제된 직원)'; };
  let html = '<thead><tr><th>교환 날짜</th><th>직원</th><th>근무교환</th><th>메모</th><th>등록일</th><th>관리</th></tr></thead><tbody>';
  if (!list.length) html += '<tr class="m-card-empty"><td colspan="6" style="text-align:center;color:#aaa;padding:16px">해당 내역이 없습니다</td></tr>';
  list.forEach(s => {
    const changes = swapEsc(swapSummaryText(s));
    const changedSince = swapChangedSince(s).length;
    const manage = (changedSince ? '<div style="font-size:10px;color:#f57f17;margin-bottom:2px" title="교환 후에 같은 칸이 다시 수정되었어요">⚠<span class="hide-m"> 이후 수정됨</span></div>' : '')
        + '<button class="btn sm danger" onclick="cancelSwapUI(' + s.id + ')">교환 취소</button>';
    html += '<tr>'
      + '<td data-label="교환 날짜">' + s.dates.map(d => d.slice(5).replace('-', '/')).join(', ') + '</td>'
      + '<td data-label="직원">' + (isSelfSwap(s) ? '<strong>' + name(s.empA) + '</strong> <span style="font-size:11px;color:#888">날짜 변경</span>' : '<strong>' + name(s.empA) + '</strong> ↔ <strong>' + name(s.empB) + '</strong>') + '</td>'
      + '<td data-label="근무교환" style="white-space:nowrap">' + changes + '</td>'
      + '<td data-label="메모" style="color:#888">' + (s.memo ? swapEsc(s.memo) : '<span class="hide-m">-</span>') + '</td>'
      + '<td data-label="등록일" style="font-size:11px;color:#888">' + (s.createdAt || '-') + '</td>'
      + '<td class="m-card-actions" style="white-space:nowrap">' + manage + '</td></tr>';
  });
  table.innerHTML = html + '</tbody>';
}
function cancelSwapUI(id) {
  const s = (state.shiftSwaps || []).find(x => x.id === id);
  if (!s) return;
  const changed = swapChangedSince(s);
  let msg = '이 근무 교환을 취소하고 교환 전 근무로 되돌릴까요?\n취소한 교환은 내역에서도 삭제됩니다.';
  if (changed.length) msg += '\n\n주의: 교환한 뒤에 같은 칸이 다시 수정되었어요. 취소하면 그 수정도 교환 전 근무로 덮어써집니다.';
  if (!confirm(msg)) return;
  cancelShiftSwap(id);
  renderSchedule();
}

// ══════════════════════ 공휴일 관리 (근무표 탭) ══════════════════════
function renderHolidayManager() {
  const wrap = document.getElementById('holidayManagerWrap'); if (!wrap) return;
  const days = getWeekDays(ui.weekOffset);
  const y = days[0].getFullYear(), m = days[0].getMonth();
  const monthStr = y + '-' + String(m + 1).padStart(2, '0');
  const allDates = new Set([...Object.keys(KOREAN_HOLIDAYS_DEFAULT).filter(d => d.startsWith(monthStr)), ...Object.keys(state.holidayOverrides || {}).filter(d => d.startsWith(monthStr))]);
  const list = [...allDates].sort().map(d => {
    const hol = isHoliday(d);
    const isOverridden = Object.prototype.hasOwnProperty.call(state.holidayOverrides || {}, d);
    const name = getHolidayName(d) || (Object.prototype.hasOwnProperty.call(KOREAN_HOLIDAYS_DEFAULT, d) ? KOREAN_HOLIDAYS_DEFAULT[d] : '지정 휴일');
    return '<div style="display:flex;align-items:center;gap:8px;padding:4px 0;font-size:12px">'
      + '<span style="min-width:80px;font-weight:600;' + (hol ? 'color:#c0392b' : 'color:#aaa;text-decoration:line-through') + '">' + d + '</span>'
      + '<span style="flex:1;color:#666">' + name + (isOverridden ? ' <span style="font-size:10px;color:#1565c0">(수동설정)</span>' : '') + '</span>'
      + '<button class="btn sm" onclick="toggleHoliday(\'' + d + '\');renderSchedule();">' + (hol ? '해제' : '지정') + '</button>'
      + (isOverridden ? '<button class="btn sm" onclick="clearHolidayOverride(\'' + d + '\');save();renderSchedule();">기본값</button>' : '')
      + '</div>';
  }).join('');
  wrap.innerHTML = (list || '<div style="color:#aaa;font-size:12px">이 달에는 등록된 공휴일이 없습니다</div>');
}
function addHolidayFromInput() {
  const v = document.getElementById('holidayDateInput').value;
  if (!v) return;
  setHolidayOverride(v, true);
  save(); renderSchedule();
}

// ══════════════════════ 월별 공휴일 근무 리포트 ══════════════════════
function initHolidayReportSel() {
  const yr = document.getElementById('hrYearSel'); if (!yr) return;
  const cur = TODAY.getFullYear();
  yr.innerHTML = [cur - 1, cur, cur + 1].map(y => '<option value="' + y + '">' + y + '년</option>').join('');
  yr.value = cur;
  const mo = document.getElementById('hrMonthSel');
  mo.innerHTML = Array.from({ length: 12 }, (_, i) => '<option value="' + i + '">' + (i + 1) + '월</option>').join('');
  mo.value = TODAY.getMonth();
}
function renderHolidayReport() {
  const wrap = document.getElementById('holidayReportWrap'); if (!wrap) return;
  const yEl = document.getElementById('hrYearSel'), mEl = document.getElementById('hrMonthSel');
  if (!yEl.value) initHolidayReportSel();
  const year = +yEl.value, month = +mEl.value;
  const report = calcHolidayWorkedReport(year, month);
  const holHtml = report.holidays.length
    ? report.holidays.map(h => '<span style="display:inline-block;margin:2px 6px 2px 0;font-size:11px;color:#c0392b">' + h.date + ' (' + (h.name || '') + ')</span>').join('')
    : '<span style="color:#aaa;font-size:12px">이 달에는 공휴일이 없습니다</span>';
  function groupHtml(g) {
    if (!g.employees.length) return '<div style="color:#aaa;font-size:12px;padding:6px 0">해당 그룹에서 공휴일 근무 내역이 없습니다</div>';
    return '<table class="lv-table" style="font-size:12px"><thead><tr><th>이름</th><th>부서</th><th>공휴일 근무일수</th><th>공휴일 근무시간</th></tr></thead><tbody>'
      + g.employees.map(e => '<tr><td><strong>' + e.name + '</strong></td><td style="color:#888">' + e.dept + '</td><td style="text-align:center">' + e.holidaysWorked + '일</td><td style="text-align:center;font-weight:600;color:#1565c0">' + e.totalHours + '시간</td></tr>').join('')
      + '</tbody></table>';
  }
  wrap.innerHTML = '<div style="margin-bottom:10px">' + holHtml + '</div>'
    + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">'
    + '<div><div style="font-weight:600;font-size:12px;margin-bottom:6px;color:#1565c0">약사 (합계 ' + report.groups.pharmacist.totalHours + '시간)</div>' + groupHtml(report.groups.pharmacist) + '</div>'
    + '<div><div style="font-weight:600;font-size:12px;margin-bottom:6px;color:#1565c0">그 외 전체 직원 (합계 ' + report.groups.others.totalHours + '시간)</div>' + groupHtml(report.groups.others) + '</div>'
    + '</div>';
}
function onHolidayReportSelChange() { renderHolidayReport(); }

// ══════════════════════ 월별 파트 근무 리포트 ══════════════════════
// 근무 교환 내역처럼 근무표에서 보고 있는 달을 따라가고, 같은 달 안에서는 직접 고른 달을 유지한다.
function syncPartTimeReportMonth() {
  const yEl = document.getElementById('ptYearSel'), mEl = document.getElementById('ptMonthSel');
  if (!yEl || !mEl) return;
  const d = getWeekDays(ui.weekOffset)[0];
  const y = d.getFullYear(), m = d.getMonth();
  if (!mEl.options.length) mEl.innerHTML = Array.from({ length: 12 }, (_, i) => '<option value="' + i + '">' + (i + 1) + '월</option>').join('');
  if (ui.ptReportMonth === y + '-' + m && yEl.options.length) return;
  ui.ptReportMonth = y + '-' + m;
  const cur = TODAY.getFullYear();
  const years = [...new Set([cur - 1, cur, cur + 1, y])].sort();
  yEl.innerHTML = years.map(v => '<option value="' + v + '">' + v + '년</option>').join('');
  yEl.value = y; mEl.value = m;
}
function renderPartTimeReport() {
  const wrap = document.getElementById('partTimeReportWrap'); if (!wrap) return;
  const yEl = document.getElementById('ptYearSel'), mEl = document.getElementById('ptMonthSel');
  if (!yEl.value) syncPartTimeReportMonth();
  const year = +yEl.value, month = +mEl.value;
  const rep = calcPartTimeMonthlyReport(year, month);
  if (!rep.employees.length) { wrap.innerHTML = '<div style="color:#aaa;font-size:12px;padding:6px 0">이 달에 근무한 파트타임 직원이 없습니다. (직원 관리 탭에서 고용형태를 파트타임으로 지정한 직원만 나와요)</div>'; return; }
  const md = d => +d.slice(5, 7) + '/' + +d.slice(8, 10);
  const weekTh = rep.weeks.map(w => '<th style="font-weight:500;font-size:11px;text-align:center">' + (w.start === w.end ? md(w.start) : md(w.start) + '~' + md(w.end)) + '</th>').join('');
  // 주별 칸: 실제 근무한 날을 "11일(10h)"로 한 줄씩
  const weekCell = list => !list.length ? '<span style="color:#ccc">-</span>'
    : list.map(x => '<div>' + +x.date.slice(8, 10) + '일<span style="color:#888">(' + x.hours + 'h)</span></div>').join('');
  wrap.innerHTML = '<div style="font-size:12px;color:#888;margin-bottom:8px">' + (month + 1) + '월 파트 근무시간 합계 <strong style="color:#1565c0">' + rep.totalHours + '시간</strong> · 근무 교환·추가근무 반영</div>'
    + '<div id="ptReportFit"><table class="lv-table pt-report" id="ptReportTable" style="font-size:12px;white-space:nowrap;width:100%"><thead><tr><th>이름</th><th>부서</th><th style="text-align:center">근무일수</th><th style="text-align:center">월 근무시간</th>' + weekTh + '</tr></thead><tbody>'
    + rep.employees.map(e => '<tr><td><strong>' + swapEsc(e.name) + '</strong></td><td style="color:#888">' + e.dept + '</td>'
      + '<td style="text-align:center">' + e.days + '일</td>'
      + '<td style="text-align:center;font-weight:600;color:#1565c0">' + e.totalHours + '시간</td>'
      + e.weekDays.map(list => '<td style="text-align:center;color:#333;vertical-align:top;line-height:1.6">' + weekCell(list) + '</td>').join('') + '</tr>').join('')
    + '</tbody></table></div>';
  fitPartTimeReport();
}
// 가로 스크롤 없이 한눈에: 표가 카드보다 넓으면 카드 폭에 맞게 통째로 줄인다
function fitPartTimeReport() {
  const wrap = document.getElementById('ptReportFit'), tbl = document.getElementById('ptReportTable');
  if (!wrap || !tbl) return;
  tbl.style.transform = ''; wrap.style.height = '';
  const tblW = tbl.scrollWidth, wrapW = wrap.clientWidth;
  if (tblW > wrapW && wrapW > 0) {
    const scale = wrapW / tblW;
    tbl.style.transform = 'scale(' + scale + ')'; tbl.style.transformOrigin = 'top left';
    wrap.style.height = (tbl.offsetHeight * scale) + 'px';
  }
}
window.addEventListener('resize', fitPartTimeReport);

// ══════════════════════ 근무 명단 요약 모달 ══════════════════════
function openSummaryModal() {
  ui.smOffset = ui.weekOffset;
  initSmDropdowns();
  renderSummaryModal();
  document.getElementById('summaryModal').classList.add('open');
}
function initSmDropdowns() {
  const yr = document.getElementById('smYearSel'); const cur = TODAY.getFullYear();
  yr.innerHTML = [cur - 1, cur, cur + 1].map(y => '<option value="' + y + '"' + (y === cur ? ' selected' : '') + '>' + y + '년</option>').join('');
  document.getElementById('smMonthSel').innerHTML = Array.from({ length: 12 }, (_, i) => '<option value="' + i + '">' + (i + 1) + '월</option>').join('');
  syncSmDropdowns();
}
function syncSmDropdowns() {
  const days = getWeekDays(ui.smOffset);
  const year = days[0].getFullYear(), month = days[0].getMonth();
  const yr = document.getElementById('smYearSel'), mo = document.getElementById('smMonthSel'), pk = document.getElementById('smWeekSel');
  if (!yr || !mo || !pk) return;
  yr.value = year; mo.value = month;
  const weeks = getWeeksInMonth(year, month);
  const fmt = d => (d.getMonth() + 1) + '/' + d.getDate();
  pk.innerHTML = weeks.map(off => { const ds = getWeekDays(off); const label = ds[0].getFullYear() + '년 ' + fmt(ds[0]) + ' ~ ' + fmt(ds[6]); return '<option value="' + off + '">' + label + ' (' + (isOddWeek(off) ? '홀' : '짝') + '주)</option>'; }).join('');
  pk.value = ui.smOffset;
  if (pk.value != ui.smOffset) {
    const ds = getWeekDays(ui.smOffset);
    pk.innerHTML = '<option value="' + ui.smOffset + '">' + ds[0].getFullYear() + '년 ' + fmt(ds[0]) + ' ~ ' + fmt(ds[6]) + '</option>' + pk.innerHTML;
    pk.value = ui.smOffset;
  }
  const badge = document.getElementById('smWeekBadge');
  if (badge) { const odd = isOddWeek(ui.smOffset); badge.textContent = odd ? '홀수 주' : '짝수 주'; badge.style.background = odd ? '#e8f5e9' : '#e3f2fd'; badge.style.color = odd ? '#2e7d32' : '#1565c0'; }
}
function onSmSelChange() {
  const year = +document.getElementById('smYearSel').value, month = +document.getElementById('smMonthSel').value;
  const weeks = getWeeksInMonth(year, month);
  ui.smOffset = weeks[0];
  syncSmDropdowns(); renderSummaryModal();
}
function onSmWeekPick() { ui.smOffset = +document.getElementById('smWeekSel').value; syncSmDropdowns(); renderSummaryModal(); }
function smChangeWeek(dir) { ui.smOffset += dir; syncSmDropdowns(); renderSummaryModal(); }
function smGoToday() { ui.smOffset = 0; syncSmDropdowns(); renderSummaryModal(); }
function renderSummaryModal() { const el = document.getElementById('summaryModalTable'); if (!el) return; buildSummaryTable(el, ui.smOffset); }

// ══════════════════════ 연차/반차 탭 ══════════════════════
// 기능4: 파트타임 직원은 연차/반차 시스템에서 완전히 제외 (드롭다운/잔여현황/이력 전부)
function initLeaveFilters() {
  document.getElementById('leaveEmpFilter').innerHTML = '<option value="">전체 직원</option>' + fulltimeEmployees().map(e => '<option value="' + e.id + '">' + e.name + ' (' + e.dept + ')</option>').join('');
  document.getElementById('leaveYearFilter').innerHTML = buildYearOptions();
}
function initLeaveTableFilters() {
  const el = document.getElementById('leaveTableYear'); if (!el) return;
  el.innerHTML = buildYearOptions();
  const m = String(TODAY.getMonth() + 1).padStart(2, '0');
  const ms = document.getElementById('leaveTableMonth'); if (ms) ms.value = m;
}
function ftLeaveRequests() {
  const ftIds = new Set(fulltimeEmployees().map(e => e.id));
  return state.leaveRequests.filter(r => ftIds.has(r.empId));
}
function renderLeaveTable() {
  const year = document.getElementById('leaveTableYear')?.value || '';
  const month = document.getElementById('leaveTableMonth')?.value || '';
  let filtered = ftLeaveRequests();
  if (year) filtered = filtered.filter(r => r.start.startsWith(year) || (month === '' && r.end.startsWith(year)));
  if (month && year) { const ym = year + '-' + month; filtered = filtered.filter(r => r.start.startsWith(ym) || r.end.startsWith(ym) || (r.start < ym + '-01' && r.end >= ym + '-01')); }
  filtered = filtered.sort((a, b) => b.start.localeCompare(a.start));
  setFoldCount('leaveListCount', year, month, filtered.filter(lr => state.employees.some(e => e.id === lr.empId)).length);
  let html = '<thead><tr><th>직원</th><th>유형</th><th>신청일</th><th>기간</th><th>사유</th><th>관리</th></tr></thead><tbody>';
  if (!filtered.length) html += '<tr><td colspan="6" style="text-align:center;color:#aaa;padding:16px">해당 내역이 없습니다</td></tr>';
  else filtered.forEach(lr => {
    const emp = state.employees.find(e => e.id === lr.empId); if (!emp) return;
    const tl = lr.type === 'annual' ? '연차' : lr.type === 'half' ? '반차(오전)' : '반차(오후)';
    html += '<tr><td><strong>' + emp.name + '</strong> <span style="font-size:11px;color:#aaa">' + emp.dept + '</span></td>'
      + '<td>' + tl + '</td>'
      + '<td style="font-size:11px;color:#888">' + (lr.createdAt || '-') + '</td>'
      + '<td>' + (lr.start === lr.end ? lr.start : lr.start + '~' + lr.end) + '</td>'
      + '<td style="color:#888">' + (lr.reason || '-') + '</td>'
      + '<td style="white-space:nowrap"><button class="btn sm" onclick="openEditLeave(' + lr.id + ')">수정</button> <button class="btn sm danger" onclick="deleteLeaveUI(' + lr.id + ')">삭제</button></td></tr>';
  });
  document.getElementById('leaveTable').innerHTML = html + '</tbody>';
}
function openEditLeave(id) {
  const lr = state.leaveRequests.find(r => r.id === id); if (!lr) return;
  document.getElementById('leaveModalTitle').textContent = '연차 / 반차 수정';
  document.getElementById('leaveEmpSel').innerHTML = fulltimeEmployees().map(e => '<option value="' + e.id + '"' + (e.id === lr.empId ? ' selected' : '') + '>' + e.name + ' (' + e.dept + ')</option>').join('');
  document.getElementById('leaveTypeSel').value = lr.type;
  document.getElementById('lvStart').value = lr.start;
  document.getElementById('lvEnd').value = lr.end;
  document.getElementById('lvReason').value = lr.reason || '';
  document.getElementById('leaveModal')._editId = id;
  document.getElementById('leaveModal').classList.add('open'); setEditMode('leaveModal');
}
function deleteLeaveUI(id) {
  if (!confirm('신청을 삭제하시겠습니까?')) return;
  deleteLeaveRequest(id);
  renderLeaveTable(); renderLeaveHistory(); renderLeaveBalanceSimple(); renderCalendar(); renderSchedule();
}
function openLeaveModal() {
  document.getElementById('leaveModalTitle').textContent = '연차 / 반차 신청';
  document.getElementById('leaveEmpSel').innerHTML = fulltimeEmployees().map(e => '<option value="' + e.id + '">' + e.name + ' (' + e.dept + ')</option>').join('');
  const t = toLocalDateStr(TODAY);
  document.getElementById('lvStart').value = t; document.getElementById('lvEnd').value = t; document.getElementById('lvReason').value = '';
  document.getElementById('leaveModal')._editId = null;
  document.getElementById('leaveModal').classList.add('open'); setEditMode('leaveModal');
}
function openCalLeaveModal(dateStr) {
  const entries = leaveEntriesOnDate(dateStr);
  if (entries.length) { openCalDay('leave', dateStr); return; }
  openCalLeaveNew(dateStr);
}
function openCalLeaveNew(dateStr) {
  document.getElementById('leaveModalTitle').textContent = '연차 / 반차 신청 — ' + dateStr;
  document.getElementById('leaveEmpSel').innerHTML = fulltimeEmployees().map(e => '<option value="' + e.id + '">' + e.name + ' (' + e.dept + ')</option>').join('');
  document.getElementById('lvStart').value = dateStr; document.getElementById('lvEnd').value = dateStr; document.getElementById('lvReason').value = '';
  document.getElementById('leaveModal')._editId = null;
  document.getElementById('leaveModal').classList.add('open'); setEditMode('leaveModal');
}
function submitLeave() {
  const empId = +document.getElementById('leaveEmpSel').value;
  const type = document.getElementById('leaveTypeSel').value;
  const start = document.getElementById('lvStart').value;
  const end = document.getElementById('lvEnd').value;
  const reason = document.getElementById('lvReason').value;
  if (!start || !end) return;
  const editId = document.getElementById('leaveModal')._editId;
  if (editId) updateLeaveRequest(editId, { empId, type, start, end, reason });
  else createLeaveRequest({ empId, type, start, end, reason });
  document.getElementById('leaveModal')._editId = null;
  closeModal('leaveModal'); renderLeaveTable(); renderCalendar(); renderLeaveHistory(); renderLeaveBalanceSimple(); renderSchedule();
}

function renderLeaveBalanceSimple() {
  const el = document.getElementById('leaveBalanceSimpleTable'); if (!el) return;
  let html = '<thead><tr><th>이름</th><th>부서</th><th>입사일</th><th>발생</th><th>사용</th><th>잔여</th></tr></thead><tbody>';
  fulltimeEmployees().forEach(e => {
    const earned = calcEarnedAnnual(e.joinDate, e.bonusAnnual, e);
    const used = calcUsedAnnual(e.id); const rem = earned - used;
    const isFuture = e.joinDate && parseLocalDate(e.joinDate) > TODAY;
    html += '<tr><td><strong>' + e.name + '</strong>' + (isFuture ? ' <span style="font-size:10px;background:#e3f2fd;color:#1565c0;padding:1px 5px;border-radius:8px">예정</span>' : '') + '</td>'
      + '<td style="color:#888">' + e.dept + '</td>'
      + '<td style="font-size:11px;color:#888">' + (e.joinDate || '-') + (e.trueJoinDate ? '<div style="color:#1565c0">연차 ' + e.trueJoinDate + '~</div>' : '') + '</td>'
      + '<td style="text-align:center">' + earned + '일</td>'
      + '<td style="text-align:center">' + used + '일</td>'
      + '<td style="text-align:center;font-weight:600;color:' + (rem < 0 ? '#c0392b' : rem === 0 ? '#888' : '#2e7d32') + '">' + rem + '일</td></tr>';
  });
  el.innerHTML = html + '</tbody>';
}

function renderBonusAnnualModalContent(empId) {
  const e = state.employees.find(emp => emp.id === empId); if (!e) return;
  const base = calcEarnedAnnual(e.joinDate, 0, e);
  const baseLabel = e.trueJoinDate ? ('연차 인정 시작일(' + e.trueJoinDate + ') 기준') : '입사일 기준';
  document.getElementById('bonusBaseInfo').textContent = baseLabel + ' ' + base + '일 발생';
  const total = computeBonusAnnualTotal(e.bonusAnnualHistory);
  document.getElementById('bonusCurrentTotal').textContent = (total > 0 ? '+' : '') + total + '일';
  const histWrap = document.getElementById('bonusAnnualHistoryWrap');
  const hist = e.bonusAnnualHistory || [];
  if (hist.length) {
    histWrap.style.display = '';
    let running = 0;
    const rows = hist.map(h => {
      const isDelta = h.delta !== undefined;
      running = isDelta ? running + h.delta : h.bonus;
      const amountLabel = isDelta ? ((h.delta > 0 ? '+' : '') + h.delta + '일') : ('→ ' + h.bonus + '일로 설정 (이전 방식)');
      const delBtn = h.id !== undefined ? '<button class="btn sm danger" style="font-size:10px;padding:1px 6px;flex-shrink:0" onclick="deleteBonusAnnualAdjustmentUI(' + empId + ',' + h.id + ')">삭제</button>' : '';
      return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px solid #f0ede8">'
        + '<span style="color:#1565c0;font-weight:600;white-space:nowrap">' + amountLabel + '</span>'
        + '<span style="flex:1;color:#555">' + (h.reason || '–') + '</span>'
        + '<span style="color:#aaa;white-space:nowrap">' + h.date + '</span>'
        + delBtn + '</div>';
    });
    document.getElementById('bonusAnnualHistory').innerHTML = rows.reverse().join('');
  } else { histWrap.style.display = 'none'; }
}
function openBonusAnnualModal(empId) {
  ui.editingEmpId = empId;
  const e = state.employees.find(emp => emp.id === empId); if (!e) return;
  document.getElementById('bonusAnnualModalTitle').textContent = '연차 조정 – ' + e.name;
  document.getElementById('bonusAnnualInput').value = '';
  document.getElementById('bonusAnnualReason').value = '';
  renderBonusAnnualModalContent(empId);
  document.getElementById('bonusAnnualModal').classList.add('open');
}
function saveBonusAnnualUI() {
  const delta = parseFloat(document.getElementById('bonusAnnualInput').value) || 0;
  if (!delta) { alert('추가하거나 차감할 일수를 입력하세요 (0이 아닌 값).'); return; }
  const reason = document.getElementById('bonusAnnualReason').value.trim();
  addBonusAnnualAdjustment(ui.editingEmpId, delta, reason);
  document.getElementById('bonusAnnualInput').value = '';
  document.getElementById('bonusAnnualReason').value = '';
  renderBonusAnnualModalContent(ui.editingEmpId);
  renderLeaveBalanceSimple(); renderLeaveHistory(); renderEmpTable();
}
function deleteBonusAnnualAdjustmentUI(empId, historyId) {
  if (!confirm('이 조정 내역을 삭제할까요? 삭제하면 그만큼 합계에서 다시 빠집니다.')) return;
  deleteBonusAnnualAdjustment(empId, historyId);
  renderBonusAnnualModalContent(empId);
  renderLeaveBalanceSimple(); renderLeaveHistory(); renderEmpTable();
}

function renderLeaveHistory() {
  const empId = +document.getElementById('leaveEmpFilter').value || null;
  const year = document.getElementById('leaveYearFilter').value;
  let filtered = ftLeaveRequests().filter(r => r.status !== 'rejected');
  if (empId) filtered = filtered.filter(r => r.empId === empId);
  if (year) filtered = filtered.filter(r => r.start.startsWith(year));
  filtered = [...filtered].sort((a, b) => b.start.localeCompare(a.start));
  const container = document.getElementById('leaveHistory');
  if (!filtered.length) { container.innerHTML = '<div style="color:#aaa;font-size:12px;padding:12px 0;text-align:center">해당 내역이 없습니다</div>'; return; }
  if (!empId) {
    const grouped = {}; filtered.forEach(r => { if (!grouped[r.empId]) grouped[r.empId] = []; grouped[r.empId].push(r); });
    let html = '';
    fulltimeEmployees().filter(e => grouped[e.id]).forEach(e => {
      const earned = calcEarnedAnnual(e.joinDate, e.bonusAnnual, e); const used = calcUsedAnnual(e.id); const rem = earned - used;
      html += '<div style="margin-bottom:16px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid #dde4ee">'
        + '<span style="font-weight:600;font-size:13px">' + e.name + '</span><span style="font-size:11px;color:#aaa">' + e.dept + '</span>'
        + '<span style="margin-left:auto;font-size:11px;color:#888">발생 ' + earned + '일 · 사용 ' + used + '일 · <strong style="color:' + (rem < 0 ? '#c0392b' : '#2e7d32') + '">' + rem + '일 잔여</strong></span></div>'
        + buildLeaveRows(grouped[e.id]) + '</div>';
    });
    container.innerHTML = html;
  } else container.innerHTML = buildLeaveRows(filtered);
}
function buildLeaveRows(requests) {
  if (!requests.length) return '<div style="color:#aaa;font-size:12px;padding:8px 0">내역 없음</div>';
  return '<table class="lv-table" style="font-size:12px"><thead><tr><th>유형</th><th>기간</th><th>일수</th><th>사유</th><th>상태</th></tr></thead><tbody>'
    + requests.map(r => {
      const tl = r.type === 'annual' ? '연차' : r.type === 'half' ? '반차(오전)' : '반차(오후)';
      const days = r.type === 'annual' ? Math.round((parseLocalDate(r.end) - parseLocalDate(r.start)) / 864e5) + 1 : 0.5;
      return '<tr><td><span class="badge badge-approved" style="font-size:10px">' + tl + '</span></td>'
        + '<td>' + (r.start === r.end ? r.start : r.start + ' ~ ' + r.end) + '</td>'
        + '<td style="text-align:center;font-weight:600">' + days + '일</td>'
        + '<td style="color:#888">' + (r.reason || '-') + '</td>'
        + '<td><span class="badge badge-approved" style="font-size:10px">승인</span></td></tr>';
    }).join('') + '</tbody></table>';
}

// ── 연차/반차 달력 ──
function initCalendar() { ui.calYear = TODAY.getFullYear(); ui.calMonth = TODAY.getMonth(); ui.calSelectedEmps = new Set(); ui.calSelectedDept = null; renderCalEmpFilter(); renderCalendar(); }
function calToggleDept(dept) {
  if (ui.calSelectedDept === dept) { ui.calSelectedDept = null; ui.calSelectedEmps = new Set(); }
  else { ui.calSelectedDept = dept; ui.calSelectedEmps = new Set(fulltimeEmployees().filter(e => e.dept === dept && !isResigned(e)).map(e => e.id)); }
  renderCalEmpFilter(); renderCalendar();
}
function renderCalEmpFilter() {
  const wrap = document.getElementById('calEmpFilter'); if (!wrap) return;
  const allActive = ui.calSelectedEmps.size === 0;
  let html = '<div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid #dde4ee">';
  html += '<button class="cal-emp-btn' + (allActive ? ' active' : '') + '" style="' + (allActive ? 'background:#1565c0;color:#fff;border-color:#1565c0' : '') + '" onclick="calToggleEmp(null)">전체</button>';
  DEPTS.forEach(dept => { const active = ui.calSelectedDept === dept; html += '<button class="cal-emp-btn' + (active ? ' active' : '') + '" style="' + (active ? 'background:#1565c0;color:#fff;border-color:#1565c0' : '') + '" onclick="calToggleDept(\'' + dept + '\')">' + dept + '</button>'; });
  html += '</div><div style="display:flex;flex-wrap:wrap;gap:5px">';
  const visibleEmps = ui.calSelectedDept ? fulltimeEmployees().filter(e => e.dept === ui.calSelectedDept && !isResigned(e)) : fulltimeEmployees().filter(e => !isResigned(e));
  visibleEmps.forEach(e => {
    const [bg, fg] = COLORS[e.color % COLORS.length];
    const active = ui.calSelectedEmps.has(e.id) && ui.calSelectedDept === null;
    html += '<button class="cal-emp-btn' + (active ? ' active' : '') + '" style="' + (active ? 'background:' + bg + ';color:' + fg + ';border-color:' + fg : '') + '" onclick="calToggleEmp(' + e.id + ')">' + e.name + '</button>';
  });
  wrap.innerHTML = html + '</div>';
}
function calToggleEmp(id) {
  ui.calSelectedDept = null;
  if (id === null) ui.calSelectedEmps = new Set();
  else { if (ui.calSelectedEmps.has(id)) ui.calSelectedEmps.delete(id); else ui.calSelectedEmps.add(id); }
  renderCalEmpFilter(); renderCalendar();
}
function calChangeMonth(dir) { ui.calMonth += dir; if (ui.calMonth > 11) { ui.calMonth = 0; ui.calYear++; } if (ui.calMonth < 0) { ui.calMonth = 11; ui.calYear--; } renderCalendar(); }
function renderCalendar() {
  const lbl = document.getElementById('calMonthLabel'); const grid = document.getElementById('calGrid'); if (!lbl || !grid) return;
  lbl.textContent = ui.calYear + '년 ' + (ui.calMonth + 1) + '월';
  const targetEmps = ui.calSelectedEmps.size > 0 ? fulltimeEmployees().filter(e => ui.calSelectedEmps.has(e.id)) : fulltimeEmployees();
  const monthStr = ui.calYear + '-' + String(ui.calMonth + 1).padStart(2, '0');
  const relevant = ftLeaveRequests().filter(r => r.status !== 'rejected' && targetEmps.some(e => e.id === r.empId) && (r.start.startsWith(monthStr) || r.end.startsWith(monthStr) || (r.start < monthStr + '-01' && r.end >= monthStr + '-01')));
  const dayMap = {};
  relevant.forEach(r => {
    const emp = state.employees.find(e => e.id === r.empId); if (!emp) return;
    let cur = parseLocalDate(r.start); const end = parseLocalDate(r.end);
    while (cur <= end) { const key = toLocalDateStr(cur); if (!dayMap[key]) dayMap[key] = []; dayMap[key].push({ name: emp.name, type: r.type, status: r.status }); cur.setDate(cur.getDate() + 1); }
  });
  const firstDay = new Date(ui.calYear, ui.calMonth, 1); const lastDay = new Date(ui.calYear, ui.calMonth + 1, 0);
  let startDow = firstDay.getDay();
  const todayStr = toLocalDateStr(TODAY);
  let html = ['일', '월', '화', '수', '목', '금', '토'].map((d, i) => '<div class="cal-day-hd' + (i === 0 || i === 6 ? ' wknd' : '') + '">' + d + '</div>').join('');
  for (let i = 0; i < startDow; i++) { const d = new Date(ui.calYear, ui.calMonth, 1 - (startDow - i)); html += '<div class="cal-cell other-month"><div class="cal-date">' + d.getDate() + '</div></div>'; }
  for (let d = 1; d <= lastDay.getDate(); d++) {
    const date = new Date(ui.calYear, ui.calMonth, d); const dow = date.getDay(); const dateStr = toLocalDateStr(date);
    const hol = isHoliday(dateStr); const isWknd = dow === 0 || dow === 6 || hol;
    const isToday = dateStr === todayStr;
    const entries = dayMap[dateStr] || [];
    const dateNumHtml = isToday ? '<span class="cal-date today-num">' + d + '</span>' : '<span class="cal-date' + (isWknd ? ' wknd' : '') + '">' + d + '</span>';
    const tagsHtml = entries.slice(0, 4).map(en => { const tc = en.type === 'annual' ? 'annual' : en.type === 'half' ? 'half' : 'half_pm'; const tl = en.type === 'annual' ? '연차' : en.type === 'half' ? '반차(오전)' : '반차(오후)'; return '<span class="cal-tag ' + tc + '"' + (en.status === 'pending' ? ' style="opacity:.6"' : '') + '>' + en.name + ' ' + tl + '</span>'; }).join('');
    const moreHtml = entries.length > 4 ? '<span style="font-size:10px;color:#aaa">+' + (entries.length - 4) + '명 더</span>' : '';
    const holBadge = hol ? '<div style="font-size:9px;color:#c0392b" title="' + getHolidayName(dateStr) + '">' + getHolidayName(dateStr) + '</div>' : '';
    html += '<div class="cal-cell' + (isToday ? ' today' : '') + (hol ? ' holiday' : '') + '" onclick="openCalLeaveModal(\'' + dateStr + '\')">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">' + dateNumHtml + '<span class="cal-add-btn">+</span></div>'
      + holBadge + tagsHtml + moreHtml + '</div>';
  }
  const total = startDow + lastDay.getDate(); const remain = total % 7 === 0 ? 0 : 7 - (total % 7);
  for (let i = 1; i <= remain; i++) html += '<div class="cal-cell other-month"><div class="cal-date">' + i + '</div></div>';
  grid.innerHTML = html;
  setTimeout(fitCalToScreen, 50);
}

// ── 달력 날짜 창: 그날 등록된 연차/반차·추가근무를 보고 수정·삭제한다 ──
// 휴대폰에서는 달력이 작게 줄어 이름표를 정확히 누르기 어려워서, 날짜 칸 전체를 누르면 이 창이 뜬다.
function leaveEntriesOnDate(dateStr) {
  return ftLeaveRequests().filter(r => r.status !== 'rejected' && r.start <= dateStr && r.end >= dateStr && state.employees.some(e => e.id === r.empId));
}
function setEditMode(modalId) {
  const m = document.getElementById(modalId); if (!m) return;
  const isEdit = !!m._editId;
  const [delId, subId] = modalId === 'leaveModal' ? ['leaveDeleteBtn', 'leaveSubmitBtn'] : ['otDeleteBtn', 'otSubmitBtn'];
  const del = document.getElementById(delId), sub = document.getElementById(subId);
  if (del) del.style.display = isEdit ? '' : 'none';
  if (sub) sub.textContent = isEdit ? '저장' : '등록';
}
function deleteFromEditModal(modalId) {
  const id = document.getElementById(modalId)?._editId; if (!id) return;
  const before = modalId === 'leaveModal' ? state.leaveRequests.length : state.overtimeRecords.length;
  if (modalId === 'leaveModal') deleteLeaveUI(id); else deleteOvertimeUI(id);
  const after = modalId === 'leaveModal' ? state.leaveRequests.length : state.overtimeRecords.length;
  if (after < before) { document.getElementById(modalId)._editId = null; closeModal(modalId); }
}
function openCalDay(kind, dateStr) {
  const modal = document.getElementById('calDayModal'); if (!modal) return;
  modal._kind = kind; modal._date = dateStr;
  const d = parseLocalDate(dateStr);
  const label = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + '일월화수목금토'[d.getDay()] + ')';
  document.getElementById('calDayTitle').textContent = label + (kind === 'leave' ? ' 연차 / 반차' : ' 추가근무');
  const list = document.getElementById('calDayList');
  const empOf = id => state.employees.find(e => e.id === id);
  let rows = [];
  if (kind === 'leave') {
    rows = leaveEntriesOnDate(dateStr).map(r => {
      const emp = empOf(r.empId);
      const tl = r.type === 'annual' ? '연차' : r.type === 'half' ? '반차(오전)' : '반차(오후)';
      const tc = r.type === 'annual' ? 'annual' : r.type === 'half' ? 'half' : 'half_pm';
      const period = r.start === r.end ? '' : ' · ' + r.start.slice(5).replace('-', '/') + '~' + r.end.slice(5).replace('-', '/');
      return { id: r.id, main: '<strong>' + emp.name + '</strong> <span class="cal-tag ' + tc + '" style="display:inline-block;margin:0;vertical-align:middle">' + tl + '</span>', sub: emp.dept + period + (r.reason ? ' · ' + r.reason : '') };
    });
  } else {
    rows = state.overtimeRecords.filter(r => r.date === dateStr && empOf(r.empId)).map(r => {
      const emp = empOf(r.empId);
      return { id: r.id, main: '<strong>' + emp.name + '</strong> <span style="color:#1565c0;font-weight:600">' + r.startTime + '~' + r.endTime + ' (' + calcOtHours(r.startTime, r.endTime) + '시간)</span>', sub: emp.dept + (r.reason ? ' · ' + r.reason : '') };
    });
  }
  if (!rows.length) { closeModal('calDayModal'); return; }
  list.innerHTML = rows.map(r => '<div class="cal-day-row"><div class="cal-day-info"><div>' + r.main + '</div><div class="cal-day-sub">' + r.sub + '</div></div>'
    + '<div class="cal-day-acts"><button class="btn sm" data-act="edit" data-id="' + r.id + '">수정</button><button class="btn sm danger" data-act="del" data-id="' + r.id + '">삭제</button></div></div>').join('');
  list.querySelectorAll('button').forEach(b => b.onclick = () => {
    const id = +b.dataset.id;
    if (b.dataset.act === 'edit') { closeModal('calDayModal'); kind === 'leave' ? openEditLeave(id) : openEditOvertime(id); return; }
    if (kind === 'leave') deleteLeaveUI(id); else deleteOvertimeUI(id);
    openCalDay(kind, dateStr); // 남은 내용으로 다시 그림 (다 지웠으면 닫힘)
  });
  document.getElementById('calDayAddBtn').onclick = () => { closeModal('calDayModal'); kind === 'leave' ? openCalLeaveNew(dateStr) : openOvertimeModalWithDate(dateStr); };
  modal.classList.add('open');
}

// ══════════════════════ 추가근무 탭 ══════════════════════
function initOvertimeTab() {
  const years = new Set(state.overtimeRecords.map(r => r.date.slice(0, 4)));
  years.add(String(TODAY.getFullYear()));
  const cur = String(TODAY.getFullYear());
  const yHtml = [...years].sort().reverse().map(y => '<option value="' + y + '"' + (y === cur ? ' selected' : '') + '>' + y + '년</option>').join('');
  document.getElementById('otYear').innerHTML = yHtml;
  document.getElementById('otSumYear').innerHTML = yHtml;
  const m = String(TODAY.getMonth() + 1).padStart(2, '0');
  document.getElementById('otMonth').value = m;
  document.getElementById('otSumMonth').value = m;
  document.getElementById('otEmpFilter').innerHTML = '<option value="">전체 직원</option>' + state.employees.map(e => '<option value="' + e.id + '">' + e.name + ' (' + e.dept + ')</option>').join('');
  ui.otCalYear = TODAY.getFullYear(); ui.otCalMonth = TODAY.getMonth();
  renderOvertimeTable(); renderOvertimeSummary(); renderOtCalendar();
}
function renderOvertimeTable() {
  const year = document.getElementById('otYear')?.value || '';
  const month = document.getElementById('otMonth')?.value || '';
  const empId = +document.getElementById('otEmpFilter')?.value || 0;
  let filtered = [...state.overtimeRecords];
  if (year) filtered = filtered.filter(r => r.date.startsWith(year));
  if (month && year) filtered = filtered.filter(r => r.date.startsWith(year + '-' + month));
  if (empId) filtered = filtered.filter(r => r.empId === empId);
  filtered.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  setFoldCount('otListCount', year, month, filtered.filter(r => state.employees.some(e => e.id === r.empId)).length);
  const tbl = document.getElementById('overtimeTable'); tbl.innerHTML = '';
  const thead = tbl.createTHead();
  thead.innerHTML = '<tr><th>직원</th><th>날짜</th><th>시간</th><th>근무 시간</th><th>사유</th><th>관리</th></tr>';
  const tbody = tbl.createTBody();
  if (!filtered.length) { tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#aaa;padding:16px">등록된 추가근무가 없습니다</td></tr>'; return; }
  filtered.forEach(r => {
    const emp = state.employees.find(e => e.id === r.empId); if (!emp) return;
    const hrs = calcOtHours(r.startTime, r.endTime);
    const [bg, fg] = COLORS[emp.color % COLORS.length];
    const tr = document.createElement('tr');
    tr.innerHTML = '<td><div style="display:flex;align-items:center;gap:5px"><div class="avatar" style="background:' + bg + ';color:' + fg + ';width:20px;height:20px;font-size:9px;flex-shrink:0">' + emp.name[0] + '</div><strong>' + emp.name + '</strong> <span style="font-size:11px;color:#aaa">' + emp.dept + '</span></div></td>'
      + '<td>' + r.date + '</td>'
      + '<td><span style="background:#e3f2fd;color:#1565c0;padding:2px 8px;border-radius:12px;font-size:11px;font-weight:600">' + r.startTime + ' ~ ' + r.endTime + '</span></td>'
      + '<td style="text-align:center;font-weight:600;color:#1565c0">' + hrs + '시간</td>'
      + '<td style="color:#888">' + (r.reason || '-') + '</td>'
      + '<td style="white-space:nowrap"></td>';
    const actionTd = tr.querySelector('td:last-child');
    const editBtn = document.createElement('button'); editBtn.className = 'btn sm'; editBtn.textContent = '수정'; editBtn.style.marginRight = '4px'; editBtn.onclick = () => openEditOvertime(r.id);
    const delBtn = document.createElement('button'); delBtn.className = 'btn sm danger'; delBtn.textContent = '삭제'; delBtn.onclick = () => deleteOvertimeUI(r.id);
    actionTd.appendChild(editBtn); actionTd.appendChild(delBtn);
    tbody.appendChild(tr);
  });
}
// 직원별 추가근무 합계 — 정규직은 기본급에 추가근무만 더하므로 추가근무 시간만 보여준다.
// 그 기간에 추가근무한 직원만 나오고, 파트 직원은 근무표 탭 파트 리포트에 이미 반영되므로 접어둔다.
function renderOvertimeSummary() {
  const year = document.getElementById('otSumYear')?.value || String(TODAY.getFullYear());
  const month = document.getElementById('otSumMonth')?.value || '';
  const el = document.getElementById('overtimeSummaryTable');
  const partEl = document.getElementById('overtimePartSummary');
  const { regular, part } = calcOvertimeSummaryByEmp(year, month);
  const periodLabel = month ? '해당 월' : '해당 연도';
  const head = '<thead><tr><th>직원</th><th>부서</th><th>추가근무 횟수</th><th>추가근무 시간</th></tr></thead>';
  const rows = list => list.map(d => '<tr><td><strong>' + d.emp.name + '</strong></td><td style="color:#888">' + d.emp.dept + '</td>'
    + '<td style="text-align:center">' + d.count + '회</td>'
    + '<td style="text-align:center;font-weight:700;color:#1565c0">' + d.hours + '시간</td></tr>').join('');
  el.innerHTML = head + '<tbody>' + (regular.length ? rows(regular)
    : '<tr><td colspan="4" style="text-align:center;color:#aaa;padding:16px">' + periodLabel + ' 정규직 추가근무 내역이 없습니다</td></tr>') + '</tbody>';
  if (!partEl) return;
  if (!part.length) { partEl.style.display = 'none'; partEl.innerHTML = ''; return; }
  const wasOpen = partEl.querySelector('details')?.open || false;
  const partTotal = Math.round(part.reduce((s, d) => s + d.hours, 0) * 10) / 10;
  partEl.style.display = '';
  partEl.innerHTML = '<details class="ot-part"' + (wasOpen ? ' open' : '') + '><summary>파트 직원 추가근무 <span class="ot-part-meta">' + part.length + '명 · ' + partTotal + '시간 · 근무표 탭 파트 리포트에 이미 반영됨</span></summary>'
    + '<div style="overflow-x:auto;margin-top:8px"><table class="lv-table wrap-hd">' + head + '<tbody>' + rows(part) + '</tbody></table></div></details>';
}
function exportOvertimeMonthCsvUI() {
  const year = +(document.getElementById('otSumYear')?.value || TODAY.getFullYear());
  const month = document.getElementById('otSumMonth')?.value;
  if (!month) { alert('내보낼 월을 선택해주세요.'); return; }
  exportOvertimeMonthCsv(year, +month - 1);
}
function renderOtCalendar() {
  const lbl = document.getElementById('otCalMonthLabel'); const grid = document.getElementById('otCalGrid'); if (!lbl || !grid) return;
  lbl.textContent = ui.otCalYear + '년 ' + (ui.otCalMonth + 1) + '월';
  const monthStr = ui.otCalYear + '-' + String(ui.otCalMonth + 1).padStart(2, '0');
  const relevant = state.overtimeRecords.filter(r => r.date.startsWith(monthStr));
  const dayMap = {};
  relevant.forEach(r => { if (!dayMap[r.date]) dayMap[r.date] = []; const emp = state.employees.find(e => e.id === r.empId); if (emp) dayMap[r.date].push({ name: emp.name, startTime: r.startTime, endTime: r.endTime, hrs: calcOtHours(r.startTime, r.endTime) }); });
  const firstDay = new Date(ui.otCalYear, ui.otCalMonth, 1); const lastDay = new Date(ui.otCalYear, ui.otCalMonth + 1, 0);
  const startDow = firstDay.getDay(); const todayStr = toLocalDateStr(TODAY);
  let html = ['일', '월', '화', '수', '목', '금', '토'].map((d, i) => '<div class="cal-day-hd' + (i === 0 || i === 6 ? ' wknd' : '') + '">' + d + '</div>').join('');
  for (let i = 0; i < startDow; i++) { const d = new Date(ui.otCalYear, ui.otCalMonth, 1 - (startDow - i)); html += '<div class="cal-cell other-month"><div class="cal-date">' + d.getDate() + '</div></div>'; }
  for (let d = 1; d <= lastDay.getDate(); d++) {
    const date = new Date(ui.otCalYear, ui.otCalMonth, d); const dow = date.getDay(); const dateStr = toLocalDateStr(date);
    const hol = isHoliday(dateStr); const isWknd = dow === 0 || dow === 6 || hol; const isToday = dateStr === todayStr;
    const entries = dayMap[dateStr] || [];
    const dateNumHtml = isToday ? '<span class="cal-date today-num">' + d + '</span>' : '<span class="cal-date' + (isWknd ? ' wknd' : '') + '">' + d + '</span>';
    const totalHrs = entries.reduce((s, e) => s + e.hrs, 0);
    const tagsHtml = entries.slice(0, 3).map(en => '<span class="cal-tag" style="background:#e3f2fd;color:#1565c0">' + en.name + ' ' + en.startTime + '~' + en.endTime + '</span>').join('');
    const moreHtml = entries.length > 3 ? '<span style="font-size:10px;color:#aaa">+' + (entries.length - 3) + '명 더</span>' : '';
    const hrsHtml = entries.length > 0 ? '<div style="font-size:9px;color:#1565c0;font-weight:600;margin-top:2px">총 ' + totalHrs + '시간</div>' : '';
    html += '<div class="cal-cell' + (isToday ? ' today' : '') + (hol ? ' holiday' : '') + '" onclick="openOtCalDay(\'' + dateStr + '\')">'
      + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">' + dateNumHtml + '<span class="cal-add-btn">+</span></div>'
      + tagsHtml + moreHtml + hrsHtml + '</div>';
  }
  const total = startDow + lastDay.getDate(); const remain = total % 7 === 0 ? 0 : 7 - (total % 7);
  for (let i = 1; i <= remain; i++) html += '<div class="cal-cell other-month"><div class="cal-date">' + i + '</div></div>';
  grid.innerHTML = html;
  setTimeout(fitCalToScreen, 50);
}
function otCalChangeMonth(dir) { ui.otCalMonth += dir; if (ui.otCalMonth > 11) { ui.otCalMonth = 0; ui.otCalYear++; } if (ui.otCalMonth < 0) { ui.otCalMonth = 11; ui.otCalYear--; } renderOtCalendar(); }

function openOvertimeModal() {
  document.getElementById('overtimeModalTitle').textContent = '추가근무 등록';
  document.getElementById('otEmpSel').innerHTML = state.employees.map(e => '<option value="' + e.id + '">' + e.name + ' (' + e.dept + ')</option>').join('');
  document.getElementById('otDate').value = toLocalDateStr(TODAY);
  document.getElementById('otStartTime').value = ''; document.getElementById('otEndTime').value = ''; document.getElementById('otReason').value = '';
  document.getElementById('otCalcHours').textContent = '';
  document.getElementById('overtimeModal')._editId = null;
  document.getElementById('overtimeModal').classList.add('open'); setEditMode('overtimeModal');
}
function openOtCalDay(dateStr) {
  if (state.overtimeRecords.some(r => r.date === dateStr && state.employees.some(e => e.id === r.empId))) openCalDay('ot', dateStr);
  else openOvertimeModalWithDate(dateStr);
}
function openOvertimeModalWithDate(dateStr) { openOvertimeModal(); document.getElementById('otDate').value = dateStr; }
function openEditOvertime(id) {
  const r = state.overtimeRecords.find(x => x.id === id); if (!r) return;
  document.getElementById('overtimeModalTitle').textContent = '추가근무 수정';
  document.getElementById('otEmpSel').innerHTML = state.employees.map(e => '<option value="' + e.id + '"' + (e.id === r.empId ? ' selected' : '') + '>' + e.name + ' (' + e.dept + ')</option>').join('');
  document.getElementById('otDate').value = r.date;
  document.getElementById('otStartTime').value = r.startTime; document.getElementById('otEndTime').value = r.endTime; document.getElementById('otReason').value = r.reason || '';
  const hrs = calcOtHours(r.startTime, r.endTime);
  document.getElementById('otCalcHours').textContent = hrs > 0 ? '(' + hrs + '시간)' : '';
  document.getElementById('overtimeModal')._editId = id;
  document.getElementById('overtimeModal').classList.add('open'); setEditMode('overtimeModal');
}
function submitOvertime() {
  const empId = +document.getElementById('otEmpSel').value;
  const date = document.getElementById('otDate').value;
  const startTime = document.getElementById('otStartTime').value;
  const endTime = document.getElementById('otEndTime').value;
  const reason = document.getElementById('otReason').value;
  if (!date || !startTime || !endTime) { alert('날짜와 시작/종료 시간을 입력해주세요.'); return; }
  const editId = document.getElementById('overtimeModal')._editId;
  if (editId) updateOvertime(editId, { empId, date, startTime, endTime, reason });
  else createOvertime({ empId, date, startTime, endTime, reason });
  closeModal('overtimeModal');
  renderOvertimeTable(); renderOvertimeSummary(); renderOtCalendar(); renderSchedule();
}
function deleteOvertimeUI(id) {
  if (!confirm('추가근무 기록을 삭제하시겠습니까?')) return;
  deleteOvertime(id);
  renderOvertimeTable(); renderOvertimeSummary(); renderOtCalendar(); renderSchedule();
}
document.addEventListener('DOMContentLoaded', () => {
  ['otStartTime', 'otEndTime'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => {
      const s = document.getElementById('otStartTime').value, e = document.getElementById('otEndTime').value;
      const hrs = calcOtHours(s, e);
      document.getElementById('otCalcHours').textContent = (s && e && hrs > 0) ? '(' + hrs + '시간)' : '';
    });
  });
});

// ══════════════════════ 직원 관리 탭 ══════════════════════
function setEmpDeptFilter(dept) {
  ui.empDeptFilter = dept;
  document.querySelectorAll('#empDeptFilter .cal-emp-btn').forEach(btn => {
    const isActive = btn.textContent === (dept || '전체');
    btn.classList.toggle('active', isActive);
    btn.style.background = isActive ? '#1a1a1a' : ''; btn.style.color = isActive ? '#fff' : ''; btn.style.borderColor = isActive ? '#1a1a1a' : '';
  });
  renderEmpTable();
}
function renderEmpTable() {
  if (window.innerWidth <= 768) { renderEmpTableMobile(); return; }
  const tm = { full: '매주', biweek_odd: '격주(홀수)', biweek_even: '격주(짝수)' };
  const filtered = ui.empDeptFilter ? state.employees.filter(e => e.dept === ui.empDeptFilter) : state.employees;
  let html = '<thead><tr><th style="width:28px"></th><th>이름</th><th>부서</th><th>고용형태</th><th>입사일</th><th>퇴사일</th><th>근무유형</th>'
    + DAY_KO.map((d, i) => '<th style="' + (i >= 5 ? 'color:#c0392b' : '') + ';min-width:60px">' + d + '</th>').join('')
    + '<th>연차</th><th>관리</th></tr></thead><tbody id="empTbody">';
  if (!filtered.length) html += '<tr><td colspan="15" style="text-align:center;color:#aaa;padding:16px">해당 부서 직원이 없습니다</td></tr>';
  filtered.forEach(e => {
    const pat = getCurrentPattern(e.id);
    const isPT = e.employmentType === 'parttime';
    const base = calcEarnedAnnual(e.joinDate, 0, e);
    const bonus = e.bonusAnnual || 0;
    const earned = base + bonus;
    const used = calcUsedAnnual(e.id);
    const rem = earned - used;
    const isFuture = e.joinDate && parseLocalDate(e.joinDate) > TODAY;
    const resigned = isResigned(e);
    const rowStyle = resigned ? 'opacity:0.5;background:#fafafa;' : '';
    const todayStr = toLocalDateStr(TODAY);
    const pendingChanges = (state.shiftHistory[e.id] || []).filter(h => h.applyFrom > todayStr);
    const pendingBadge = pendingChanges.length > 0 ? ' <span style="font-size:10px;background:#fff3e0;color:#e65100;padding:1px 6px;border-radius:10px;cursor:pointer" onclick="showShiftHistory(' + e.id + ')" title="클릭하여 변경 예정 상세보기">📅 변경예정 ' + pendingChanges.length + '건</span>' : '';
    html += '<tr data-id="' + e.id + '" style="' + rowStyle + '">'
      + '<td style="text-align:center;cursor:grab;color:#ccc;font-size:14px;user-select:none" class="drag-handle" title="드래그하여 순서 변경">⠿</td>'
      + '<td><strong>' + e.name + '</strong>' + (isFuture ? ' <span style="font-size:10px;background:#e3f2fd;color:#1565c0;padding:1px 6px;border-radius:10px">입사예정</span>' : '') + (resigned ? ' <span style="font-size:10px;background:#fce4ec;color:#880e4f;padding:1px 6px;border-radius:10px">퇴사</span>' : '') + pendingBadge + (e.phone ? '<div style="font-size:10px;color:#90aac8"><a href="tel:' + e.phone + '" style="color:inherit;text-decoration:none">' + e.phone + '</a></div>' : '') + empPrivateInfoHtml(e) + '</td>'
      + '<td>' + e.dept + '</td>'
      + '<td>' + (isPT ? '<span style="font-size:10px;background:#fff3e0;color:#e65100;padding:1px 6px;border-radius:10px">파트타임</span>' : '<span style="font-size:11px;color:#888">정규직</span>') + '</td>'
      + '<td style="font-size:11px;color:#888">' + (e.joinDate || '-') + '</td>'
      + '<td style="font-size:11px;color:' + (resigned ? '#c0392b' : '#888') + '">' + (e.leaveDate || '-') + '</td>'
      + '<td style="font-size:11px">' + (resigned ? '<span style="color:#bbb">퇴사</span>' : (tm[getCurrentWorkType(e)] || getCurrentWorkType(e))) + '</td>';
    pat.forEach((sh, di) => {
      const isWknd = di >= 5;
      html += '<td style="text-align:center;' + (isWknd ? 'background:#fafafa' : '') + '">'
        + (sh ? '<span class="shift-pill ' + dayShiftClass(sh, 0) + '" style="font-size:10px;padding:1px 5px" title="' + dayShiftLabel(sh) + '">' + dayShiftLabel(sh) + '</span>' : '<span style="color:#ccc;font-size:11px">—</span>')
        + '</td>';
    });
    html += '<td style="font-size:11px;white-space:nowrap">'
      + (isPT ? '<span style="color:#bbb">해당없음</span>' : '<span style="font-weight:600;color:' + (rem < 0 ? '#c0392b' : rem === 0 ? '#888' : '#2e7d32') + '">' + rem + '일</span>'
        + ' <span style="color:#aaa">(' + base + (bonus ? '<span style="color:#f57f17;font-weight:600">+' + bonus + '</span>' : '') + '/사용 ' + used + ')</span>'
        + ' <button class="btn sm" onclick="openBonusAnnualModal(' + e.id + ')" style="font-size:10px;padding:2px 7px;margin-left:3px" title="연차 조정">✏</button>')
      + '</td>'
      + '<td style="white-space:nowrap"><button class="btn sm" onclick="openEditEmp(' + e.id + ')" style="margin-right:4px">수정</button><button class="btn sm danger" onclick="removeEmp(' + e.id + ')">삭제</button></td></tr>';
  });
  const tbl = document.getElementById('empTable');
  tbl.innerHTML = '';
  const tmp = document.createElement('table'); tmp.innerHTML = html + '</tbody>';
  while (tmp.firstChild) tbl.appendChild(tmp.firstChild);
  initEmpDragDrop();
}

// 직원 관리 표에서 이름 아래에 작게 보여주는 주민번호·계좌번호 (관리자 페이지에서만 받아오는 정보)
function empPrivateInfoHtml(e) {
  return (e.rrn ? '<div style="font-size:10px;color:#999;white-space:nowrap">주민 ' + swapEsc(e.rrn) + '</div>' : '')
    + (e.bankAccount ? '<div style="font-size:10px;color:#999;white-space:nowrap">계좌 ' + swapEsc(e.bankAccount) + '</div>' : '');
}
// 모바일: 15열 표 대신 한 열짜리 카드 리스트로 렌더링 — 가로 스크롤이 생기지 않도록
// (요일별 근무시간은 칩을 flex-wrap으로 감싸서 한 화면 폭 안에서 줄바꿈되게 함)
function renderEmpTableMobile() {
  const tm = { full: '매주', biweek_odd: '격주(홀수)', biweek_even: '격주(짝수)' };
  const filtered = ui.empDeptFilter ? state.employees.filter(e => e.dept === ui.empDeptFilter) : state.employees;
  let html = '<tbody id="empTbody">';
  if (!filtered.length) html += '<tr><td style="text-align:center;color:#aaa;padding:16px">해당 부서 직원이 없습니다</td></tr>';
  filtered.forEach(e => {
    const pat = getCurrentPattern(e.id);
    const isPT = e.employmentType === 'parttime';
    const base = calcEarnedAnnual(e.joinDate, 0, e);
    const bonus = e.bonusAnnual || 0;
    const earned = base + bonus;
    const used = calcUsedAnnual(e.id);
    const rem = earned - used;
    const isFuture = e.joinDate && parseLocalDate(e.joinDate) > TODAY;
    const resigned = isResigned(e);
    const rowStyle = resigned ? 'opacity:0.5;background:#fafafa;' : '';
    const todayStr = toLocalDateStr(TODAY);
    const pendingChanges = (state.shiftHistory[e.id] || []).filter(h => h.applyFrom > todayStr);
    const pendingBadge = pendingChanges.length > 0 ? ' <span style="font-size:10px;background:#fff3e0;color:#e65100;padding:1px 6px;border-radius:10px" onclick="showShiftHistory(' + e.id + ')">📅 변경예정 ' + pendingChanges.length + '건</span>' : '';
    const dayChips = pat.map((sh, di) => {
      if (!sh) return '';
      const isWknd = di >= 5;
      return '<span class="shift-pill ' + dayShiftClass(sh, 0) + '" style="font-size:10px;padding:2px 6px;' + (isWknd ? 'outline:1px solid #f5c6c2' : '') + '">' + DAY_KO[di] + ' ' + dayShiftLabel(sh) + '</span>';
    }).join('');
    html += '<tr data-id="' + e.id + '" style="' + rowStyle + '"><td style="padding:10px 4px">'
      + '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">'
      + '<div style="min-width:0"><div style="font-size:14px"><strong>' + e.name + '</strong>'
      + (isFuture ? ' <span style="font-size:10px;background:#e3f2fd;color:#1565c0;padding:1px 6px;border-radius:10px">입사예정</span>' : '')
      + (resigned ? ' <span style="font-size:10px;background:#fce4ec;color:#880e4f;padding:1px 6px;border-radius:10px">퇴사</span>' : '')
      + '</div><div style="font-size:11px;color:#888;margin-top:2px">' + e.dept + ' · ' + (isPT ? '파트타임' : '정규직') + ' · ' + (resigned ? '퇴사' : (tm[getCurrentWorkType(e)] || getCurrentWorkType(e))) + pendingBadge + '</div>'
      + (e.phone ? '<div style="font-size:11px;margin-top:2px"><a href="tel:' + e.phone + '" style="color:#1565c0;text-decoration:none">📞 ' + e.phone + '</a></div>' : '') + empPrivateInfoHtml(e) + '</div>'
      + '<div style="display:flex;gap:6px;flex-shrink:0">'
      + '<button class="btn sm" onclick="openEditEmp(' + e.id + ')">수정</button>'
      + '<button class="btn sm danger" onclick="removeEmp(' + e.id + ')">삭제</button>'
      + '</div></div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:8px">' + (dayChips || '<span style="font-size:11px;color:#ccc">요일별 근무 없음</span>') + '</div>'
      + '<div style="margin-top:8px;font-size:12px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">'
      + (isPT ? '<span style="color:#bbb">연차 해당없음</span>' : '연차 <strong style="color:' + (rem < 0 ? '#c0392b' : rem === 0 ? '#888' : '#2e7d32') + '">' + rem + '일</strong>'
        + ' <span style="color:#aaa;font-size:11px">(' + base + (bonus ? '<span style="color:#f57f17;font-weight:600">+' + bonus + '</span>' : '') + '/사용 ' + used + ')</span>'
        + '<button class="btn sm" onclick="openBonusAnnualModal(' + e.id + ')" style="font-size:10px;padding:2px 7px">✏ 조정</button>')
      + '</div>'
      + '</td></tr>';
  });
  const tbl = document.getElementById('empTable');
  tbl.innerHTML = '';
  const tmp = document.createElement('table'); tmp.innerHTML = html + '</tbody>';
  while (tmp.firstChild) tbl.appendChild(tmp.firstChild);
}

// ── 직원 순서 드래그앤드롭 (데스크톱 표 전용) ──
let dragSrcId = null, dragClone = null, dragOffsetY = 0;
function initEmpDragDrop() {
  const tbody = document.getElementById('empTbody'); if (!tbody) return;
  tbody.querySelectorAll('tr[data-id]').forEach(row => {
    const handle = row.querySelector('.drag-handle'); if (!handle) return;
    handle.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      const startX = e.clientX, startY = e.clientY; let dragging = false;
      const rowId = +row.dataset.id;
      function startDrag() {
        dragging = true; dragSrcId = rowId;
        const rect = row.getBoundingClientRect(); dragOffsetY = startY - rect.top;
        dragClone = row.cloneNode(true);
        dragClone.style.cssText = 'position:fixed;left:' + rect.left + 'px;top:' + rect.top + 'px;width:' + rect.width + 'px;opacity:0.7;pointer-events:none;background:#fff;box-shadow:0 4px 12px rgba(0,0,0,.15);z-index:9999;';
        document.body.appendChild(dragClone); row.style.opacity = '0.3';
      }
      function onMove(e) {
        if (!dragging) { if (Math.abs(e.clientY - startY) > 5 || Math.abs(e.clientX - startX) > 5) startDrag(); return; }
        dragClone.style.top = (e.clientY - dragOffsetY) + 'px';
        tbody.querySelectorAll('tr[data-id]').forEach(r => r.style.borderTop = '');
        dragClone.style.display = 'none';
        const el = document.elementFromPoint(e.clientX, e.clientY);
        dragClone.style.display = '';
        const targetRow = el && el.closest('tr[data-id]');
        if (targetRow && +targetRow.dataset.id !== dragSrcId) targetRow.style.borderTop = '2px solid #1a1a1a';
      }
      function onUp(e) {
        document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp);
        if (dragClone) { dragClone.remove(); dragClone = null; }
        tbody.querySelectorAll('tr[data-id]').forEach(r => { r.style.borderTop = ''; r.style.opacity = ''; });
        if (!dragging) { dragSrcId = null; return; }
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const targetRow = el && el.closest('tr[data-id]');
        if (targetRow) {
          const targetId = +targetRow.dataset.id;
          if (targetId !== dragSrcId) {
            const srcIdx = state.employees.findIndex(emp => emp.id === dragSrcId);
            const tgtIdx = state.employees.findIndex(emp => emp.id === targetId);
            if (srcIdx !== -1 && tgtIdx !== -1) {
              const [moved] = state.employees.splice(srcIdx, 1);
              const newTgt = state.employees.findIndex(emp => emp.id === targetId);
              state.employees.splice(newTgt, 0, moved);
              save(); renderEmpTable(); renderSchedule(); renderSidebar();
            }
          }
        }
        dragSrcId = null;
      }
      document.addEventListener('mousemove', onMove); document.addEventListener('mouseup', onUp);
    });
  });
}

// ══════════════════════ Google Sheets 연동 설정 ══════════════════════
function openSheetsSettingModal() {
  document.getElementById('gasUrlInput').value = GAS_URL;
  document.getElementById('gasTestResult').textContent = '';
  document.getElementById('gasCodeBlock').textContent = GAS_CODE;
  document.getElementById('sheetsSettingModal').classList.add('open');
}
function copyGasCode() {
  navigator.clipboard.writeText(GAS_CODE).then(() => {
    const btn = document.querySelector('[onclick="copyGasCode()"]');
    if (btn) { btn.textContent = '✓ 복사됨'; setTimeout(() => btn.textContent = '복사', 1500); }
  });
}
function saveGasUrl() {
  const url = document.getElementById('gasUrlInput').value.trim();
  setGasUrl(url);
  closeModal('sheetsSettingModal');
  if (url) { const ind = document.getElementById('syncIndicator'); if (ind) { ind.textContent = '☁ 연결됨'; ind.style.color = '#2e7d32'; } }
}
function testGasConnection() {
  const url = document.getElementById('gasUrlInput').value.trim();
  const res = document.getElementById('gasTestResult');
  if (!url) { res.textContent = '⚠ URL을 먼저 입력하세요'; res.style.color = '#f57f17'; return; }
  res.textContent = '연결 중…'; res.style.color = '#888';
  fetch(url + '?action=load').then(r => r.json()).then(d => {
    res.textContent = d.ok ? '✓ 연결 성공!' : '✗ 응답 오류: ' + d.error;
    res.style.color = d.ok ? '#2e7d32' : '#c0392b';
  }).catch(() => { res.textContent = '✗ 연결 실패 (CORS 또는 URL 오류)'; res.style.color = '#c0392b'; });
}
function pullFromSheets() {
  const url = document.getElementById('gasUrlInput').value.trim();
  const res = document.getElementById('gasTestResult');
  if (!url) { res.textContent = '⚠ URL을 먼저 입력하세요'; res.style.color = '#f57f17'; return; }
  res.textContent = '가져오는 중…'; res.style.color = '#888';
  const prevUrl = GAS_URL; GAS_URL = url;
  loadFromSheets(ok => {
    if (ok) { res.textContent = '✓ 데이터 가져오기 성공!'; res.style.color = '#2e7d32'; renderAll(); }
    else { res.textContent = '✗ 데이터 없음 또는 실패'; res.style.color = '#c0392b'; GAS_URL = prevUrl; }
  }, { overwriteUnsynced: true });
}

// ══════════════════════ 직원 선택칸 이름 검색 ══════════════════════
// 직원 선택칸(<select>) 앞에 이름 입력칸을 붙인다. 글자를 치면 입력칸 바로 아래에 맞는 직원 목록이 펼쳐지고,
// 누르면(또는 Enter로 첫 번째) 그 직원이 선택칸에 선택된다. 선택칸의 onchange는 그대로 실행된다.
// 선택칸 목록을 코드가 새로 채우면(창을 다시 열 때 등) 검색어는 자동으로 지워진다.
function attachEmpSearch(selectId, { inline = false } = {}) {
  const sel = document.getElementById(selectId);
  if (!sel || sel._empSearch) return;
  const box = document.createElement('div');
  box.style.cssText = 'position:relative;' + (inline ? 'display:inline-block;width:96px' : 'margin-bottom:6px');
  const input = document.createElement('input');
  input.type = 'text'; input.placeholder = '이름 검색'; input.autocomplete = 'off';
  input.style.cssText = inline ? 'height:32px;font-size:12px;width:100%' : 'width:100%';
  const panel = document.createElement('div');
  panel.style.cssText = 'display:none;position:absolute;left:0;top:100%;margin-top:2px;z-index:1000;background:#fff;border:1px solid #d8d5cf;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.12);max-height:240px;overflow-y:auto;min-width:160px;width:100%';
  box.appendChild(input); box.appendChild(panel);
  sel.parentNode.insertBefore(box, sel);
  sel._empSearch = true;
  const norm = t => String(t).replace(/\s+/g, '').toLowerCase();
  let hits = [];
  const pick = opt => {
    panel.style.display = 'none';
    input.value = '';
    if (sel.value !== opt.value) { sel.value = opt.value; sel.dispatchEvent(new Event('change')); }
  };
  const render = () => {
    const q = norm(input.value);
    if (!q) { panel.style.display = 'none'; return; }
    hits = [...sel.options].filter(o => o.value && norm(o.text).includes(q));
    panel.innerHTML = hits.length
      ? hits.map((o, i) => '<div data-i="' + i + '" style="padding:8px 10px;font-size:13px;cursor:pointer;white-space:nowrap;' + (i === 0 ? 'background:#f0f6ff' : '') + '" onmouseover="this.style.background=\'#f0f6ff\'" onmouseout="this.style.background=\'' + (i === 0 ? '#f0f6ff' : '') + '\'">' + swapEsc(o.text) + '</div>').join('')
      : '<div style="padding:8px 10px;font-size:12px;color:#aaa;white-space:nowrap">맞는 직원이 없어요</div>';
    panel.style.display = '';
  };
  // mousedown: 입력칸 blur보다 먼저 처리해야 클릭이 먹힌다
  panel.addEventListener('mousedown', e => {
    const row = e.target.closest('[data-i]'); if (!row) return;
    e.preventDefault(); pick(hits[+row.dataset.i]);
  });
  input.addEventListener('input', render);
  input.addEventListener('focus', render);
  input.addEventListener('blur', () => setTimeout(() => { panel.style.display = 'none'; }, 150));
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); if (e.isComposing) return; render(); if (hits[0]) pick(hits[0]); }
    if (e.key === 'Escape') { panel.style.display = 'none'; }
  });
  new MutationObserver(() => { input.value = ''; panel.style.display = 'none'; }).observe(sel, { childList: true });
}
function initEmpSearchBoxes() {
  ['leaveEmpSel', 'otEmpSel', 'smmEmp'].forEach(id => attachEmpSearch(id));
  ['leaveEmpFilter', 'otEmpFilter', 'swapEmpSel'].forEach(id => attachEmpSearch(id, { inline: true }));
}
