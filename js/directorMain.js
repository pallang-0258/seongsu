// ── 국장님 화면(조회 전용) 시작 코드 ──
// 관리자 페이지와 같은 화면·같은 계산을 쓰되, 아무것도 바꿀 수 없게 한다.
//  1) 서버: 국장님용 비밀번호로는 Apps Script가 저장을 거부한다 (constants.js의 GAS_CODE 참고). ← 진짜 잠금
//  2) 화면: 수정·삭제·등록 버튼을 숨기고, 그 기능들을 "조회 전용" 안내만 띄우는 함수로 바꿔 끼운다.
//  3) 혹시 어떤 경로로든 화면 데이터가 바뀌어 save()가 불리면, 서버로 보내지 않고 받은 데이터로 되돌린다.

(function setupDirectorMode() {
  document.body.classList.add('director-mode');
  document.title = '근무관리 시스템 · 국장님';

  // ── 안내 토스트 ──
  let toastTimer = null;
  function roNotice(text) {
    let el = document.getElementById('roToast');
    if (!el) { el = document.createElement('div'); el.id = 'roToast'; el.className = 'ro-toast'; document.body.appendChild(el); }
    el.textContent = text || '국장님 화면은 보기 전용이에요. 수정은 관리자 페이지에서 해 주세요.';
    el.style.display = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 2600);
  }
  window.roNotice = roNotice;

  // ── 고치는 기능은 모두 막는다 ──
  // 버튼으로 바로 열리는 수정·등록·삭제 기능 (버튼도 함께 숨긴다)
  const EDIT_FNS = [
    'applyShift', 'openSwapModal', 'submitSwap', 'cancelSwapUI',
    'confirmScheduleUI', 'unconfirmScheduleUI', 'resetWeekScheduleUI',
    'toggleHoliday', 'clearHolidayOverride', 'addHolidayFromInput',
    'openLeaveModal', 'openEditLeave', 'openCalLeaveNew', 'submitLeave', 'deleteLeaveUI', 'deleteFromEditModal',
    'openOvertimeModal', 'openOvertimeModalWithDate', 'openEditOvertime', 'submitOvertime', 'deleteOvertimeUI',
    'openShiftMemoModal', 'openEditShiftMemo', 'submitShiftMemo', 'deleteShiftMemo', 'pinShiftMemo', 'openPinnedMemoModal',
    'openEmpModal', 'openEditEmp', 'saveEmp', 'removeEmp',
    'openBonusAnnualModal', 'saveBonusAnnualUI', 'deleteBonusAnnualAdjustmentUI', 'cancelShiftHistory',
    'openSheetsSettingModal', 'saveGasUrl', 'pullFromSheets', 'copyGasCode', 'testGasConnection',
  ];
  EDIT_FNS.forEach(name => { window[name] = function () { roNotice(); }; });
  // 칸·제목을 눌렀을 때 열리던 수정 창은 조용히 막는다 (보다가 실수로 눌러도 안내가 계속 뜨지 않게)
  window.openShiftEdit = function () {};
  window.startEditTitle = function () {};
  window.initEmpDragDrop = function () {}; // 직원 순서 끌어서 바꾸기
  // 달력 날짜: 등록된 내용이 있으면 보기만, 없으면 아무것도 안 함
  window.openCalLeaveModal = function (dateStr) { if (leaveEntriesOnDate(dateStr).length) openCalDay('leave', dateStr); };
  window.openOtCalDay = function (dateStr) {
    if (state.overtimeRecords.some(r => r.date === dateStr && state.employees.some(e => e.id === r.empId))) openCalDay('ot', dateStr);
  };

  // 수정 버튼 숨기기: 위 기능을 부르는 버튼 + 코드로 만드는 버튼들
  const hideSel = EDIT_FNS.map(n => 'body.director-mode button[onclick*="' + n + '("]').concat([
    'body.director-mode #overtimeTable button',
    'body.director-mode .cal-day-acts',
    'body.director-mode #calDayAddBtn',
    'body.director-mode .sm-edit',
    'body.director-mode .sm-pin-btn',
    'body.director-mode .hdr-btn',
  ]);
  const style = document.createElement('style');
  style.textContent = hideSel.join(',\n') + ' { display: none !important; }\n'
    + 'body.director-mode .drag-handle { visibility: hidden; cursor: default !important; }\n'
    + 'body.director-mode #siteTitle { cursor: default !important; }\n'
    + 'body.director-mode .sch-table td[onclick] { cursor: default !important; }\n';
  document.head.appendChild(style);

  // 공휴일 관리 카드의 "날짜 지정/해제" 줄은 통째로 숨긴다
  const holInput = document.getElementById('holidayDateInput');
  if (holInput) { const row = holInput.closest('div[style*="align-items:flex-end"]'); if (row) row.style.display = 'none'; }

  // 머리줄: 제목 옆에 "보기 전용" 표시, 오른쪽에 "잠그기"(이 기기에서 비밀번호 지우기)
  const title = document.getElementById('siteTitle');
  if (title) {
    title.removeAttribute('onclick'); title.removeAttribute('title');
    const badge = document.createElement('span');
    badge.className = 'ro-badge'; badge.textContent = '보기 전용';
    title.insertAdjacentElement('afterend', badge);
  }
  const hdrRight = document.querySelector('.header > div:last-child');
  if (hdrRight) {
    const lockBtn = document.createElement('button');
    lockBtn.className = 'btn sm'; lockBtn.textContent = '잠그기';
    lockBtn.title = '이 기기에 저장된 비밀번호와 데이터를 지웁니다';
    lockBtn.onclick = () => {
      if (!confirm('이 기기에서 국장님 화면을 잠글까요?\n다음에 열 때 비밀번호를 다시 입력해야 해요.')) return;
      try { localStorage.removeItem(DIRECTOR_KEY_STORAGE); localStorage.removeItem(cacheKey()); } catch (e) {}
      location.reload();
    };
    hdrRight.appendChild(lockBtn);
  }
})();

// ── 저장 막기 ──
// 서버에서 받은 데이터를 그대로 들고 있다가, 무엇이든 save()가 불리면 그 데이터로 되돌린다.
let _directorLoaded = null; // JSON 문자열
function _directorKeepSnapshot() { try { _directorLoaded = JSON.stringify(serializeState()); } catch (e) {} }
save = function () {
  if (_directorLoaded) { try { applyLoadedData(JSON.parse(_directorLoaded)); } catch (e) {} }
  if (typeof renderAll === 'function') renderAll();
  roNotice();
};
syncToSheets = function () {};
flushPendingSync = function () {};
// 관리자 페이지와 같은 기기에서 열어도 관리자 쪽 "못 보낸 변경" 표시·버전 번호를 건드리지 않게 한다
markDirty = function () {};
clearDirty = function () {};
hasUnsyncedLocalChanges = function () { return false; };
setServerVersion = function () {};

// ── 시작 ──
(function initDirector() {
  document.querySelectorAll('.modal-bg').forEach(bg => bg.addEventListener('click', e => { if (e.target === bg) bg.classList.remove('open'); }));
  checkMobile();
  initEmpSearchBoxes();
  initHolidayReportSel();

  // 1) 이 기기에 남아 있는 국장님 화면 데이터로 먼저 보여 준다 (관리자 데이터와 따로 보관)
  load();
  loadSiteTitle();
  _directorKeepSnapshot();
  renderAll();
  switchTab('payroll'); // 국장님은 급여 보고부터

  // 2) 구글시트에서 최신 데이터를 받는다 (국장님용 비밀번호 필요)
  const ind = document.getElementById('syncIndicator');
  const blocker = _startedWithoutLocalData ? showFirstLoadBlocker() : null;
  function refresh() {
    if (ind) { ind.textContent = '☁ 불러오는 중…'; ind.style.color = '#888'; }
    if (blocker) blocker.setLoading();
    loadFromSheets(ok => {
      if (ok) {
        if (blocker) blocker.remove();
        _directorKeepSnapshot();
        renderAll();
        if (ind) { ind.textContent = '☁ 최신 데이터'; ind.style.color = '#2e7d32'; setTimeout(() => { if (ind) ind.textContent = ''; }, 3000); }
      } else if (blocker && _startedWithoutLocalData) {
        blocker.setFailed(refresh);
      } else if (ind) {
        ind.textContent = '☁ 저장된 데이터 사용 중'; ind.style.color = '#f57f17'; setTimeout(() => { if (ind) ind.textContent = ''; }, 3000);
      }
    });
  }
  if (GAS_URL) refresh();
  // 다른 앱에 갔다가 돌아오면 최신 데이터로 다시 받는다 (관리자가 그사이 고쳤을 수 있으니)
  let lastRefresh = Date.now();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && GAS_URL && Date.now() - lastRefresh > 60000) { lastRefresh = Date.now(); refresh(); }
  });
})();

// main.js의 첫 불러오기 가림막과 같은 것 (main.js는 국장님 화면에서 불러오지 않으므로 여기 둔다)
function showFirstLoadBlocker() {
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(255,255,255,.92);display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;font-size:14px;color:#333';
  document.body.appendChild(el);
  return {
    setLoading() { el.innerHTML = '<div>☁ 구글시트에서 데이터를 불러오는 중…</div>'; },
    setFailed(retry) {
      el.innerHTML = '<div><div style="margin-bottom:12px">데이터를 불러오지 못했어요.<br>비밀번호와 인터넷 연결을 확인한 뒤 다시 시도해 주세요.</div>'
        + '<button class="btn">다시 시도</button></div>';
      el.querySelector('button').onclick = retry;
    },
    remove() { el.remove(); },
  };
}
