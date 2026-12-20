/*!
 * 최저가당(https://abcabc751-bit.github.io/coupang-radar/) 방문자·상품클릭 카운터
 * 백엔드: Abacus (https://abacus.jasoncameron.dev) — 무료, 가입 불필요, CORS 허용, HTTPS
 *   - 방문(세션) 누적:  GET /hit/<namespace>/<visit_key>   (증가 + 값 반환)
 *   - 상품 클릭 누적:  GET /hit/<namespace>/<click_key>   (증가 + 값 반환)
 *   - 값 읽기(증가 X): GET /get/<namespace>/<key>          (check.sh가 5분마다 조회)
 *
 * 삽입 방법: _template.html 의 </body> 바로 앞(기존 인라인 <script> 뒤)에
 *   <script src="assets/visitor_tracker.js" defer></script>
 * 또는 파일을 인라인으로 <script> ... </script> 에 붙여 넣는다.
 *
 * 동작 규칙
 *   - 렌더링을 막지 않도록 window 'load' + requestIdleCallback 뒤에 비동기로 1회 전송. 모든 오류는 조용히 무시.
 *   - 같은 브라우저는 30분 쿨다운(방문 1회만 카운트). localStorage 불가 시 sessionStorage → 메모리 순 폴백.
 *   - 봇/크롤러(navigator.webdriver, 대표 봇 UA, HeadlessChrome)는 카운트하지 않음.
 *   - 본인 테스트 제외: 주소에 ?noself=1 → 이 브라우저에서 방문·클릭 모두 카운트 중지(저장됨). ?noself=0 으로 해제.
 *   - 우리 IP 제외: hit(방문·클릭) 전송 전 https://api.ipify.org?format=json 로 접속 IP를 확인(타임아웃 2초).
 *     EXCLUDED_IPS 목록이면 절대 hit를 보내지 않음. 확인 결과는 sessionStorage에 캐시. 확인 실패 시 기존 동작 유지(카운트).
 *   - 쿠팡/알리 상품 링크(호스트가 coupang.com·*.coupang.com·*.aliexpress.com, 또는 data-cr-click 속성) 클릭을 위임 감지해 클릭 카운트.
 *   - 페이지에 [data-cr-count="visit"] / [data-cr-count="click"] 요소가 있으면 누적값을 채워 넣음(없으면 조회 안 함).
 *   - 콘솔/디버그: 누적값이 갱신될 때마다 window에 'cr:counter' CustomEvent 발생.
 *     수동 호출: window.CRVisitorTracker.trackVisit() / .trackClick() / .getCounts(cb)
 */
(function () {
  'use strict';

  var CFG = {
    BASE: 'https://abacus.jasoncameron.dev',
    NAMESPACE: 'abcabc751-bit.github.io',
    VISIT_KEY: 'coupang-radar-visit',
    CLICK_KEY: 'coupang-radar-click',
    VISIT_COOLDOWN_MS: 30 * 60 * 1000, /* 같은 브라우저 30분 내 재방문은 방문수에 넣지 않음 */
    CLICK_DEBOUNCE_MS: 800,            /* 같은 클릭이 연달아 두 번 들어오는 것만 방지 */
    NOSELF_KEY: 'cr_no_self',
    VISIT_TS_KEY: 'cr_last_visit_ts',
    IP_CHECK_URL: 'https://api.ipify.org?format=json',
    IP_TIMEOUT_MS: 2000,
    IP_CACHE_KEY: 'cr_client_ip',
    EXCLUDED_IPS: ['34.216.77.246', '54.245.185.117', '44.249.152.228'],
    BOT_RE: /(?:googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|facebookexternalhit|twitterbot|slackbot|discordbot|telegrambot|whatsapp|linkedinbot|pinterestbot|applebot|petalbot|semrushbot|ahrefsbot|mj12bot|dotbot|bytespider|gptbot|claudebot|ccbot|perplexitybot|amazonbot|headlesschrome|phantomjs|puppeteer|playwright|selenium|lighthouse|pagespeed|gtmetrix|python-requests|python-urllib|curl\/|wget\/|go-http-client|okhttp|scrapy|node-fetch)/i
  };

  /* ---------- 저장소 (localStorage → sessionStorage → 메모리 폴백) ---------- */
  var memStore = {};
  function storageGet(k) {
    try { var v = window.localStorage.getItem(k); if (v !== null) return v; } catch (e) {}
    try { var s = window.sessionStorage.getItem(k); if (s !== null) return s; } catch (e2) {}
    return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null;
  }
  function storageSet(k, v) {
    memStore[k] = v;
    try { window.localStorage.setItem(k, v); return; } catch (e) {}
    try { window.sessionStorage.setItem(k, v); } catch (e2) {}
  }
  function storageRemove(k) {
    delete memStore[k];
    try { window.localStorage.removeItem(k); } catch (e) {}
    try { window.sessionStorage.removeItem(k); } catch (e2) {}
  }

  /* ---------- 봇/크롤러 판정 ---------- */
  function isBot() {
    try {
      var nav = window.navigator || {};
      if (nav.webdriver === true) return true;                        /* 자동화/헤드리스 드라이버 */
      if (window.__CR_DISABLE_TRACKING__ === true) return true;      /* 수동 비활성 스위치 */
      var ua = nav.userAgent || '';
      if (!ua) return true;
      if (CFG.BOT_RE.test(ua)) return true;
      var brands = nav.userAgentData && nav.userAgentData.brands;
      if (brands && brands.length) {
        for (var i = 0; i < brands.length; i++) {
          if (/headless|phantom/i.test(String(brands[i].brand || ''))) return true;
        }
      }
    } catch (e) { return true; }
    return false;
  }

  /* ---------- ?noself=1 본인 테스트 제외 ---------- */
  function applyNoselfParam() {
    try {
      if (!window.URLSearchParams || !window.location) return;
      var q = new window.URLSearchParams(window.location.search || '');
      var v = q.get('noself');
      if (v === null) return;
      v = String(v).toLowerCase();
      if (v === '1' || v === 'true' || v === 'on' || v === 'yes') storageSet(CFG.NOSELF_KEY, '1');
      else if (v === '0' || v === 'false' || v === 'off' || v === 'no') storageRemove(CFG.NOSELF_KEY);
    } catch (e) {}
  }
  function isNoSelf() { return storageGet(CFG.NOSELF_KEY) === '1'; }

  /* ---------- 우리 IP 제외 (api.ipify.org, 2초 타임아웃, sessionStorage 캐시) ---------- */
  var ipState = { checked: false, ip: null, excluded: false };
  function isExcludedIp(ip) {
    try {
      if (!ip) return false;
      var v = String(ip).trim();
      for (var i = 0; i < CFG.EXCLUDED_IPS.length; i++) {
        if (CFG.EXCLUDED_IPS[i] === v) return true;
      }
    } catch (e) {}
    return false;
  }
  function readIpCache() {
    try {
      var raw = window.sessionStorage.getItem(CFG.IP_CACHE_KEY);
      if (!raw) return null;
      var c = JSON.parse(raw);
      if (c && typeof c.ip === 'string' && c.ip) return { ip: c.ip };
      if (c && c.failed === true) return { failed: true };
    } catch (e) {}
    return null;
  }
  function writeIpCache(obj) {
    try { window.sessionStorage.setItem(CFG.IP_CACHE_KEY, JSON.stringify(obj)); } catch (e) {}
  }
  function getClientIp(cb) {
    if (ipState.checked) { if (cb) cb(ipState.ip); return; }
    var cached = readIpCache();
    if (cached) {
      ipState.checked = true;
      ipState.ip = cached.ip || null;
      ipState.excluded = isExcludedIp(ipState.ip);
      if (cb) cb(ipState.ip);
      return;
    }
    if (typeof window.fetch !== 'function') {
      ipState.checked = true;
      if (cb) cb(null);
      return;
    }
    var done = false;
    var timer = null;
    var ctrl = null;
    function finish(ip) {
      if (done) return;
      done = true;
      if (timer) { try { window.clearTimeout(timer); } catch (e) {} }
      ipState.checked = true;
      ipState.ip = ip && typeof ip === 'string' ? ip.trim() : null;
      ipState.excluded = isExcludedIp(ipState.ip);
      if (ipState.ip) writeIpCache({ ip: ipState.ip, ts: Date.now() });
      else writeIpCache({ failed: true, ts: Date.now() });
      if (cb) cb(ipState.ip);
    }
    try {
      if (typeof window.AbortController === 'function') ctrl = new window.AbortController();
      timer = window.setTimeout(function () {
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        finish(null); /* 타임아웃 → 기존 동작 유지(제외 안 함) */
      }, CFG.IP_TIMEOUT_MS);
      var opts = { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' };
      if (ctrl) opts.signal = ctrl.signal;
      window.fetch(CFG.IP_CHECK_URL, opts)
        .then(function (res) { return res && res.ok ? res.json() : null; })
        .then(function (data) {
          var ip = data && typeof data.ip === 'string' ? data.ip : null;
          finish(ip);
        })['catch'](function () { finish(null); });
    } catch (e) { finish(null); }
  }

  /* ---------- HTTP ---------- */
  function counterUrl(kind, key) {
    return CFG.BASE + '/' + kind + '/' + encodeURIComponent(CFG.NAMESPACE) + '/' + encodeURIComponent(key);
  }
  function emit(name, detail) {
    try {
      if (typeof window.CustomEvent === 'function') {
        window.dispatchEvent(new window.CustomEvent(name, { detail: detail }));
      }
    } catch (e) {}
  }
  function fire(kind, key, done) {
    try {
      if (typeof window.fetch !== 'function') { if (done) done(null); return; }
      window.fetch(counterUrl(kind, key), {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        keepalive: true,
        headers: { 'Accept': 'application/json' }
      }).then(function (res) {
        if (!res || !res.ok) return null;
        return res.json();
      }).then(function (data) {
        if (data && typeof data.value === 'number') {
          emit('cr:counter', { kind: kind, key: key, value: data.value });
        }
        if (done) done(data);
      })['catch'](function () { /* 추적 실패는 페이지에 영향 주지 않음 */ if (done) done(null); });
    } catch (e) { if (done) done(null); }
  }
  function readCount(key, cb) {
    try {
      if (typeof window.fetch !== 'function') return;
      window.fetch(counterUrl('get', key), {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'no-store',
        headers: { 'Accept': 'application/json' }
      }).then(function (res) {
        return res && res.ok ? res.json() : null;
      }).then(function (data) {
        if (data && typeof data.value === 'number') cb(data.value);
      })['catch'](function () {});
    } catch (e) {}
  }

  /* ---------- 방문(세션) 카운트: 30분 쿨다운 ---------- */
  function shouldCountVisit() {
    var now = Date.now();
    var last = parseInt(storageGet(CFG.VISIT_TS_KEY) || '0', 10);
    if (!isFinite(last) || last <= 0) return true;
    var diff = now - last;
    if (diff < 0) return true; /* 시계가 뒤로 간 경우 */
    return diff >= CFG.VISIT_COOLDOWN_MS;
  }
  function trackVisit(done) {
    try {
      if (ipState.excluded) { if (done) done(null); return false; }
      if (!shouldCountVisit()) { if (done) done(null); return false; }
      /* 전송 실패 시에도 쿨다운 유지: API 장애 중 새로고침 연타로 요청이 몰리지 않게 */
      storageSet(CFG.VISIT_TS_KEY, String(Date.now()));
      fire('hit', CFG.VISIT_KEY, done);
      return true;
    } catch (e) { if (done) done(null); return false; }
  }

  /* ---------- 상품(쿠팡 CTA) 클릭 카운트 ---------- */
  var lastClickTs = 0;
  function trackClick() {
    try {
      if (ipState.excluded) return false;
      var now = Date.now();
      if (now - lastClickTs < CFG.CLICK_DEBOUNCE_MS) return false;
      lastClickTs = now;
      fire('hit', CFG.CLICK_KEY);
      return true;
    } catch (e) { return false; }
  }
  function isCoupangLink(a) {
    try {
      var raw = a.getAttribute('href') || '';
      if (!raw) return false;
      var u = new window.URL(raw, window.location.href);
      var h = String(u.hostname || '').toLowerCase();
      return h === 'coupang.com' || /\.coupang\.com$/.test(h);
    } catch (e) { return false; }
  }
  function isAffiliateLink(a) {
    try {
      var raw = a.getAttribute('href') || '';
      if (!raw) return false;
      var u = new window.URL(raw, window.location.href);
      var h = String(u.hostname || '').toLowerCase();
      if (h === 'aliexpress.com' || /\.aliexpress\.com$/.test(h)) return true;
      // 네이버 쇼핑 커넥트 제휴 링크(naver.me 단축 · naver.com 상품)도 동일하게 클릭 집계
      return h === 'naver.me' || /\.naver\.me$/.test(h) || h === 'naver.com' || /\.naver\.com$/.test(h);
    } catch (e) { return false; }
  }
  function onDocClick(ev) {
    try {
      var el = ev && ev.target;
      var a = el && el.closest ? el.closest('a[href]') : null;
      if (!a) return;
      if (a.hasAttribute('data-cr-click') || isCoupangLink(a) || isAffiliateLink(a)) trackClick();
    } catch (e) {}
  }

  /* ---------- 페이지 안 카운터 표시(요소가 있을 때만) ---------- */
  function renderCounters() {
    try {
      if (!window.document || !window.document.querySelectorAll) return;
      var nodes = window.document.querySelectorAll('[data-cr-count]');
      for (var i = 0; i < nodes.length; i++) {
        (function (node) {
          var which = node.getAttribute('data-cr-count');
          var key = which === 'click' ? CFG.CLICK_KEY : (which === 'visit' ? CFG.VISIT_KEY : null);
          if (!key) return;
          readCount(key, function (v) {
            try { node.textContent = v.toLocaleString('ko-KR'); } catch (e) {}
            emit('cr:counter', { kind: 'get', key: key, value: v });
          });
        })(nodes[i]);
      }
    } catch (e) {}
  }

  /* ---------- 부팅 ---------- */
  function whenIdle(fn) {
    try {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(function () { try { fn(); } catch (e) {} }, { timeout: 3000 });
      } else {
        window.setTimeout(function () { try { fn(); } catch (e) {} }, 1200);
      }
    } catch (e) { try { fn(); } catch (e2) {} }
  }
  function boot() {
    try {
      if (isBot()) return;
      applyNoselfParam();
      if (isNoSelf()) return;
      /* 접속 IP 확인(최대 2초) → 우리 IP면 절대 hit를 보내지 않는다 */
      getClientIp(function (ip) {
        try {
          if (isExcludedIp(ip)) { ipState.excluded = true; return; }
          /* 클릭 위임은 즉시 등록(비용 없음). 네트워크 요청은 idle 뒤 */
          if (window.document && window.document.addEventListener) {
            window.document.addEventListener('click', onDocClick, true);
          }
          whenIdle(function () {
            /* 방문 hit 응답(최신 누적값)이 온 뒤에 표시 요소를 채워, 방금 방문이 빠진 값을 보여주지 않게 */
            trackVisit(function () { renderCounters(); });
          });
        } catch (e) {}
      });
    } catch (e) {}
  }

  window.CRVisitorTracker = {
    config: CFG,
    trackVisit: trackVisit,
    trackClick: trackClick,
    isBot: isBot,
    isNoSelf: isNoSelf,
    isExcludedIp: isExcludedIp,
    getClientIp: getClientIp,
    getCounts: function (cb) {
      var out = { visit: null, click: null }, left = 2;
      function done() { if (--left === 0 && typeof cb === 'function') { try { cb(out); } catch (e) {} } }
      readCount(CFG.VISIT_KEY, function (v) { out.visit = v; done(); });
      readCount(CFG.CLICK_KEY, function (v) { out.click = v; done(); });
    }
  };

  try {
    if (window.document && window.document.readyState === 'complete') boot();
    else if (window.addEventListener) window.addEventListener('load', boot, { once: true });
    else boot();
  } catch (e) {}
})();
