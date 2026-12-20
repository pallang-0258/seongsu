// ── 인플루언서 방문 목록 (레디영 현장관리 서비스) ──
// 근무관리 관리자 페이지의 '오늘' 탭에 그날 인플루언서 방문 예약을 보여주기 위해,
// 이 스크립트가 약국 공용 암호로 레디영 사이트에 로그인해서 목록을 받아 온다.
//
// 설정 방법
//   1) Apps Script 편집기 왼쪽 '파일' 옆 + 버튼 > 스크립트 > 이름 'visits' 로 새 파일을 만들고 이 코드를 통째로 붙여넣는다.
//   2) 원래 코드(Code.gs)의 doPost 안, `const body = JSON.parse(e.postData.contents);` 바로 다음 줄에 아래 한 줄을 넣는다.
//        if (body.action === 'visits') return visitsAction(body);
//   3) 프로젝트 설정(톱니바퀴) > 스크립트 속성에 VISITS_PASSWORD 를 추가하고 값으로 약국 공용 암호를 넣는다.
//   4) 배포 > 배포 관리 > 연필(수정) > 버전: 새 버전 > 배포. 외부 사이트 접속 권한을 물으면 허용한다.
// 관리자 페이지와 직원용 뷰어 모두 이 목록을 받고 '방문·응대 완료'를 누를 수 있다
// (뷰어는 비밀번호 없이 열리므로, 뷰어 주소를 아는 사람은 보고 누를 수 있다).

const VISITS_BASE = 'https://pricetag-system-production.up.railway.app';
const VISITS_SLUG = 'seongsu';
const VISITS_COOKIE_KEY = 'visits_cookie';

function visitsAction(body) {
  if (!PropertiesService.getScriptProperties().getProperty('VISITS_PASSWORD')) {
    return jsonRes({ok:false, setup:true, error:'Apps Script 스크립트 속성에 VISITS_PASSWORD(약국 공용 암호)가 아직 없어요.'});
  }
  // 방문·응대 완료 / 되돌리기: 레디영 사이트의 버튼과 같은 요청을 대신 보낸다
  if (body.op === 'complete' || body.op === 'undo') {
    const id = Number(body.id);
    if (!id || id < 0 || Math.floor(id) !== id) return jsonRes({ok:false, error:'방문 예약 번호가 올바르지 않아요'});
    let r = visitsAct(body.op, id, false);
    if (r.relogin) r = visitsAct(body.op, id, true);
    return jsonRes(r.res);
  }
  const d = String(body.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return jsonRes({ok:false, error:'날짜가 올바르지 않아요'});
  let r = visitsFetch(d, false);
  if (r.relogin) r = visitsFetch(d, true); // 로그인이 풀렸으면 한 번만 다시 로그인
  return jsonRes(r.res);
}

function visitsAct(op, id, force) {
  const cookie = visitsCookie(force);
  if (!cookie) return { res: {ok:false, error:'방문 목록 사이트에 로그인하지 못했어요. 스크립트 속성 VISITS_PASSWORD(약국 공용 암호)를 확인해 주세요.'} };
  const url = VISITS_BASE + '/store/' + VISITS_SLUG + '/visits/' + id + '/' + op;
  const resp = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(op === 'complete' ? { memo: '' } : {}),
    headers: { Cookie: cookie }, followRedirects: false, muteHttpExceptions: true,
  });
  const code = resp.getResponseCode();
  let data = null;
  try { data = JSON.parse(resp.getContentText()); } catch (e) {}
  if (!data) {
    if (!force) return { relogin: true };
    return { res: {ok:false, error:'레디영 사이트에 반영하지 못했어요 (' + code + ')'} };
  }
  if (!data.ok) return { res: {ok:false, error:data.error || (op === 'complete' ? '완료로 표시하지 못했어요' : '되돌리지 못했어요')} };
  return { res: {ok:true} };
}

// 로그인 쿠키. 6시간 동안 캐시에 두고 다시 쓴다.
function visitsCookie(force) {
  const cache = CacheService.getScriptCache();
  if (!force) { const c = cache.get(VISITS_COOKIE_KEY); if (c) return c; }
  const pw = PropertiesService.getScriptProperties().getProperty('VISITS_PASSWORD') || '';
  const resp = UrlFetchApp.fetch(VISITS_BASE + '/store/' + VISITS_SLUG + '/login', {
    method: 'post',
    payload: { password: pw, next: '/store/' + VISITS_SLUG + '/visits' },
    followRedirects: false,
    muteHttpExceptions: true,
  });
  const code = resp.getResponseCode();
  const h = resp.getAllHeaders();
  const loc = String(h['Location'] || h['location'] || '');
  let sc = h['Set-Cookie'] || h['set-cookie'] || [];
  if (!Array.isArray(sc)) sc = [sc];
  const cookie = sc.map(function (s) { return String(s).split(';')[0]; }).filter(String).join('; ');
  // 로그인에 성공하면 방문 목록으로 넘겨준다(3xx). 암호가 틀리면 로그인 화면이 다시 나온다.
  if (code < 300 || code >= 400 || /\/login/.test(loc) || !cookie) { cache.remove(VISITS_COOKIE_KEY); return null; }
  cache.put(VISITS_COOKIE_KEY, cookie, 21600);
  return cookie;
}

function visitsFetch(d, force) {
  const cookie = visitsCookie(force);
  if (!cookie) return { res: {ok:false, error:'방문 목록 사이트에 로그인하지 못했어요. 스크립트 속성 VISITS_PASSWORD(약국 공용 암호)를 확인해 주세요.'} };
  const url = VISITS_BASE + '/store/' + VISITS_SLUG + '/visits.json?from=' + d + '&to=' + d;
  const resp = UrlFetchApp.fetch(url, { headers: { Cookie: cookie }, followRedirects: false, muteHttpExceptions: true });
  const code = resp.getResponseCode();
  let data = null;
  try { data = JSON.parse(resp.getContentText()); } catch (e) {}
  if (!data || !data.ok) {
    if (!force) return { relogin: true };
    return { res: {ok:false, error:(data && data.error) || ('방문 목록을 불러오지 못했어요 (' + code + ')')} };
  }
  // 화면에 필요한 칸만 넘긴다
  const items = (data.items || []).map(function (it) {
    return {
      time: it.time || '', state: it.state || '', state_label: it.state_label || '',
      visitor: it.visitor ? { name: it.visitor.name || '', country: it.visitor.country || '', account: it.visitor.account || '' } : null,
      accounts: (it.accounts || []).map(function (a) { return { platform: a.platform || 'other', name: a.name || '' }; }),
      brand: it.brand || '', items: it.items || '', companion: it.companion || '',
      completed_at_hm: it.completed_at_hm || '', completed_by_label: it.completed_by_label || '', same_person: +it.same_person || 0,
      id: it.id, can_complete: !!it.can_complete, can_undo: !!it.can_undo,
    };
  });
  return { res: {ok:true, date:d, loaded_at:data.loaded_at || '', items:items} };
}
