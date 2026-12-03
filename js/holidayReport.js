// ── 월별 공휴일 근무 리포트 ──
// 약사 그룹 / 그 외 전체 직원 그룹으로 나누어, 그 달의 공휴일에 실제로 근무한 직원과
// 공휴일 근무시간 합계·근무 횟수를 계산한다.
// 정해진 근무뿐 아니라 쉬는 날 추가근무, 반차로 반만 일한 날도 공휴일 근무로 센다.

function calcHolidayWorkedReport(year, month) {
  const dates = getDatesInMonth(year, month).filter(isHoliday);
  const groups = {
    pharmacist: { label: '약사', employees: [] },
    others: { label: '그 외 전체 직원', employees: [] },
  };
  const perEmp = {}; // empId -> {emp, totalHours, days: Set}

  dates.forEach(dateStr => {
    state.employees.forEach(emp => {
      if (isResigned(emp) && emp.leaveDate && dateStr > emp.leaveDate) return;
      const hours = holidayWorkedHours(emp, dateStr);
      if (!(hours > 0)) return; // 실제로 일한 시간이 없으면(쉬는 날·연차 등) 집계하지 않음
      if (!perEmp[emp.id]) perEmp[emp.id] = { emp, totalHours: 0, days: new Set() };
      perEmp[emp.id].totalHours += hours;
      perEmp[emp.id].days.add(dateStr);
    });
  });

  Object.values(perEmp).forEach(rec => {
    const target = rec.emp.dept === '약사' ? groups.pharmacist : groups.others;
    target.employees.push({
      empId: rec.emp.id,
      name: rec.emp.name,
      dept: rec.emp.dept,
      totalHours: Math.round(rec.totalHours * 10) / 10,
      holidaysWorked: rec.days.size,
      dates: [...rec.days].sort(),
    });
  });

  [groups.pharmacist, groups.others].forEach(g => {
    g.employees.sort((a, b) => b.totalHours - a.totalHours);
    g.totalHours = Math.round(g.employees.reduce((s, e) => s + e.totalHours, 0) * 10) / 10;
  });

  return { holidays: dates.map(d => ({ date: d, name: getHolidayName(d) })), groups };
}

// 그 날 실제로 일한 시간.
// 버그수정: 예전에는 정해진 근무(10-20 등)가 있는 날만 셌기 때문에
// 원래 쉬는 날 추가근무로 공휴일에 나온 직원과, 반차를 쓰고 반만 일한 직원이 리포트에서 빠졌다.
//  - 정해진 근무: 근무 구간 + 그 날 추가근무 구간을 합친 시간
//  - 반차: 남은 반쪽 근무 시간 + 추가근무 시간
//  - 쉬는 날·연차: 추가근무 시간만
function holidayWorkedHours(emp, dateStr) {
  const sh = getShiftForDate(emp, dateStr);
  const otRecs = (state.overtimeRecords || []).filter(r => r.empId === emp.id && r.date === dateStr);
  const otHours = otRecs.reduce((t, r) => t + calcOtHours(r.startTime, r.endTime), 0);
  if (isFullShiftKey(sh)) {
    const range = getWorkedRangeForDate(emp, dateStr);
    return range ? (range.endMin - range.startMin) / 60 : shiftHours(sh);
  }
  if (sh === 'half' || sh === 'half_pm') return getHalfHours(getBaseShiftForDate(emp, dateStr), sh) + otHours;
  return otHours;
}
