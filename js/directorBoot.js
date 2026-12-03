// ── 국장님 화면 시작 ──
// 관리자 페이지(admin4_fixed.html)의 HTML을 그대로 가져와 이 페이지에 붙이고, 같은 스크립트를 같은 순서로 불러온다.
// 마지막 main.js(관리자용 시작 코드)만 directorMain.js(조회 전용 시작 코드)로 바꿔 끼운다.
// 이렇게 하면 관리자 페이지에 탭이나 기능이 늘어나도 국장님 화면에 따로 옮길 필요가 없다.
(function bootDirector() {
  const fail = () => {
    let msg = document.getElementById('directorBootMsg');
    if (!msg) {
      msg = document.createElement('div');
      msg.style.cssText = 'position:fixed;inset:0;z-index:100001;background:#fff;padding:40px 16px;text-align:center;color:#5d6b82;font-size:14px';
      document.body.appendChild(msg);
    }
    msg.innerHTML = '화면을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 <a href="" style="color:#1a5fd6">새로고침</a> 해 주세요.';
  };
  fetch('admin4_fixed.html', { cache: 'no-cache' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(html => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      // 스타일시트(글꼴·디자인)
      doc.head.querySelectorAll('link[rel="stylesheet"]').forEach(l => document.head.appendChild(document.importNode(l, true)));
      // 스크립트 목록을 챙겨 두고 본문에서는 뺀다
      const scripts = [...doc.body.querySelectorAll('script[src]')].map(s => s.getAttribute('src'));
      doc.body.querySelectorAll('script').forEach(s => s.remove());
      document.body.innerHTML = doc.body.innerHTML;
      document.body.classList.add('director-mode');
      const list = scripts.map(src => /(^|\/)js\/main\.js(\?|$)/.test(src) ? src.replace(/main\.js/, 'directorMain.js') : src);
      if (!list.some(src => /directorMain\.js/.test(src))) list.push('js/directorMain.js?v=20261203p');
      // 순서대로 실행되도록 async=false 로 붙인다
      list.forEach(src => {
        const el = document.createElement('script');
        el.src = src; el.async = false;
        el.onerror = fail;
        document.body.appendChild(el);
      });
    })
    .catch(fail);
})();
