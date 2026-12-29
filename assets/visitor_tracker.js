/*!
 * 최저가당(https://cheojeogadang.kr/) 방문자·상품클릭 카운터 v2
 * 백엔드: Abacus (https://abacus.jasoncameron.dev) — 무료, 가입 불필요, CORS 허용, HTTPS
 *   - 방문(세션) 누적:  GET /hit/<namespace>/<visit_key>        (증가 + 값 반환)
 *   - 상품 클릭 누적:  GET /hit/<namespace>/<click_key>         (증가 + 값 반환)  ← 기존 메인 카운터 유지
 *   - 보조: 플랫폼별 클릭 · 유입경로별 방문 · 쇼츠 직결(상품 랜딩) 카운터
 *   - 값 읽기(증가 X): GET /get/<namespace>/<key>               (5분 방문자 알림 check.sh가 조회)
 *
 * 삽입: _template.html 의 </body> 앞 <script src="assets/visitor_tracker.js" defer></script>
 *
 * v2 동작 규칙
 *   - 스크립트 실행 즉시 클릭 위임 리스너를 붙인다(window.load·IP 확인을 기다리지 않음).
 *     → 로딩 직후 상단 상품을 바로 눌러도 클릭이 누락되지 않는다.
 *   - 클릭 시점에 IP 확인이 아직 끝나지 않았으면 클릭을 큐에 넣고, getClientIp 콜백에서
 *     제외 IP가 아닐 때만 keepalive fetch로 전송한다. EXCLUDED_IPS(캐시 포함)면 절대 전송 안 함.
 *   - 봇/크롤러(navigator.webdriver, 대표 봇 UA, HeadlessChrome)와 ?noself=1(저장됨)은 방문·클릭·보조 모두 제외.
 *   - 메인 카운터(방문·클릭)는 기존 키를 그대로 사용하고, 아래 보조 카운터를 함께 hit한다.
 *       플랫폼별 클릭: coupang-radar-click-coupang / -naver / -ali / -toss / -ohou / -klook
 *       홈 첫 상품 바로가기 클릭: coupang-radar-click-home_top1 (기존 클릭의 부분집합)
 *       유입경로별 방문(방문 30분 쿨다운 시 1회): coupang-radar-src-youtube / -naver / -google / -daum / -direct / -other
 *       쇼츠 직결 진입: coupang-radar-item-landing  (?item= 또는 #item-{id}, 30분 쿨다운)
 *   - 같은 브라우저 방문은 30분 쿨다운(방문 1회·유입경로 1회). 클릭은 800ms 디바운스.
 *   - 전송 실패·네트워크 오류는 모두 조용히 무시한다. UI·네비게이션을 절대 막지 않는다.
 *   - 콘솔/디버그: window 'cr:counter' CustomEvent.
 *     수동 호출: window.CRVisitorTracker.trackVisit() / .trackClick(platform) / .getCounts(cb)
 */
(function () {
  'use strict';

  var CFG = {
    BASE: 'https://abacus.jasoncameron.dev',
    NAMESPACE: 'abcabc751-bit.github.io',
    VISIT_KEY: 'coupang-radar-visit',
    CLICK_KEY: 'coupang-radar-click',
    HOME_TOP1_KEY: 'coupang-radar-click-home_top1',
    CLICK_KEYS: {
      coupang: 'coupang-radar-click-coupang',
      naver: 'coupang-radar-click-naver',
      ali: 'coupang-radar-click-ali',
      toss: 'coupang-radar-click-toss',
      ohou: 'coupang-radar-click-ohou',
      klook: 'coupang-radar-click-klook'
    },
    SRC_KEYS: {
      youtube: 'coupang-radar-src-youtube',
      naver: 'coupang-radar-src-naver',
      google: 'coupang-radar-src-google',
      daum: 'coupang-radar-src-daum',
      direct: 'coupang-radar-src-direct',
      other: 'coupang-radar-src-other'
    },
    ITEM_LANDING_KEY: 'coupang-radar-item-landing',
    ITEM_LANDING_COOLDOWN_MS: 30 * 60 * 1000,
    VISIT_COOLDOWN_MS: 30 * 60 * 1000, /* 같은 브라우저 30분 내 재방문은 방문수에 넣지 않음 */
    CLICK_DEBOUNCE_MS: 800,            /* 같은 클릭이 연달아 두 번 들어오는 것만 방지 */
    NOSELF_KEY: 'cr_no_self',
    VISIT_TS_KEY: 'cr_last_visit_ts',
    ITEM_LANDING_TS_PREFIX: 'cr_last_item_land_',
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
  var ipState = { checked: false, ip: null, excluded: false, pending: false };
  var ipWaiters = [];
  var pendingClicks = [];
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
  function flushPendingClicks() {
    if (ipState.excluded) { pendingClicks.length = 0; return; }
    var q = pendingClicks.splice(0);
    for (var i = 0; i < q.length; i++) sendClick(q[i]);
  }
  function finishIp(ip, persist) {
    if (ipState.checked) return;
    ipState.pending = false;
    ipState.checked = true;
    ipState.ip = ip && typeof ip === 'string' ? ip.trim() : null;
    ipState.excluded = isExcludedIp(ipState.ip);
    if (persist) {
      if (ipState.ip) writeIpCache({ ip: ipState.ip, ts: Date.now() });
      else writeIpCache({ failed: true, ts: Date.now() });
    }
    var waiters = ipWaiters.splice(0);
    for (var i = 0; i < waiters.length; i++) { try { waiters[i](ipState.ip); } catch (e) {} }
    flushPendingClicks();
  }
  /* IP 확인을 시작하고, 끝나면 cb(ip) 호출. 이미 확인됐으면 즉시 cb 호출. */
  function getClientIp(cb) {
    if (ipState.checked) { if (cb) cb(ipState.ip); return; }
    if (cb) ipWaiters.push(cb);
    if (ipState.pending) return;
    var cached = readIpCache();
    if (cached) {
      finishIp(cached.failed ? null : cached.ip, false);
      return;
    }
    if (typeof window.fetch !== 'function') {
      finishIp(null, false);
      return;
    }
    ipState.pending = true;
    var done = false;
    var timer = null;
    var ctrl = null;
    function once(ip, persist) {
      if (done) return;
      done = true;
      if (timer) { try { window.clearTimeout(timer); } catch (e) {} }
      finishIp(ip, persist);
    }
    try {
      if (typeof window.AbortController === 'function') ctrl = new window.AbortController();
      timer = window.setTimeout(function () {
        try { if (ctrl) ctrl.abort(); } catch (e) {}
        once(null, true); /* 타임아웃 → 기존 동작 유지(제외 안 함) + 실패 캐시 */
      }, CFG.IP_TIMEOUT_MS);
      var opts = { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store' };
      if (ctrl) opts.signal = ctrl.signal;
      window.fetch(CFG.IP_CHECK_URL, opts)
        .then(function (res) { return res && res.ok ? res.json() : null; })
        .then(function (data) {
          var ip = data && typeof data.ip === 'string' ? data.ip : null;
          once(ip, true);
        })['catch'](function () { once(null, true); });
    } catch (e) { once(null, true); }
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

  /* ---------- 유입 경로 판정 (?ref= 우선 → document.referrer) ---------- */
  function normalizeSource(raw) {
    var s = String(raw == null ? '' : raw).trim().toLowerCase();
    if (!s) return '';
    if (s === 'yt' || s === 'youtube' || s === 'shorts' || s === 'youtu.be' || s.indexOf('youtube') !== -1) return 'youtube';
    if (s === 'naver' || s === 'nv' || s.indexOf('naver') !== -1 || s.indexOf('blog.') === 0) return 'naver';
    if (s.indexOf('google') !== -1) return 'google';
    if (s.indexOf('daum') !== -1 || s.indexOf('kakao') !== -1) return 'daum';
    if (s === 'direct' || s === 'none' || s === 'self' || s === 'internal') return 'direct';
    return 'other';
  }
  function detectSource() {
    try {
      if (window.URLSearchParams && window.location) {
        var q = new window.URLSearchParams(window.location.search || '');
        var ref = q.get('ref');
        if (ref !== null && String(ref).trim() !== '') return normalizeSource(ref) || 'other';
      }
      var r = (window.document && window.document.referrer) || '';
      if (!r) return 'direct';
      var u = new window.URL(r, (window.location && window.location.href) || undefined);
      var h = String(u.hostname || '').toLowerCase();
      var here = String((window.location && window.location.hostname) || '').toLowerCase();
      if (!h || h === here) return 'direct';
      if (h === 'youtu.be' || h === 'youtube.com' || /\.youtube\.com$/.test(h) || /\.youtu\.be$/.test(h)) return 'youtube';
      if (h === 'naver.me' || /\.naver\.me$/.test(h) || h === 'naver.com' || /\.naver\.com$/.test(h)) return 'naver';
      if (/(^|\.)google\.[a-z.]+$/.test(h)) return 'google';
      if (h === 'daum.net' || /\.daum\.net$/.test(h) || h === 'kakao.com' || /\.kakao\.com$/.test(h)) return 'daum';
      return 'other';
    } catch (e) { return 'direct'; }
  }
  function srcKey(source) { return CFG.SRC_KEYS[source] || CFG.SRC_KEYS.other; }

  /* ---------- 방문(세션) 카운트 + 유입경로 보조 카운트: 30분 쿨다운 ---------- */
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
      if (isBot() || isNoSelf()) { if (done) done(null); return false; }
      if (ipState.checked && ipState.excluded) { if (done) done(null); return false; }
      if (!shouldCountVisit()) { if (done) done(null); return false; }
      /* 전송 실패 시에도 쿨다운 유지: API 장애 중 새로고침 연타로 요청이 몰리지 않게 */
      storageSet(CFG.VISIT_TS_KEY, String(Date.now()));
      var source = detectSource();
      getClientIp(function () {
        if (ipState.excluded) { if (done) done(null); return; }
        fire('hit', CFG.VISIT_KEY, done);
        fire('hit', srcKey(source));
      });
      return true;
    } catch (e) { if (done) done(null); return false; }
  }

  /* ---------- 쇼츠 직결 진입(상품 랜딩) 카운트: 상품별 30분 쿨다운 ---------- */
  function readItemParam() {
    try {
      if (window.URLSearchParams && window.location) {
        var q = new window.URLSearchParams(window.location.search || '');
        var v = q.get('item');
        if (v && String(v).trim()) return String(v).trim();
      }
      var h = String((window.location && window.location.hash) || '');
      if (h.indexOf('#item-') === 0) {
        var raw = h.slice(6);
        try { raw = decodeURIComponent(raw); } catch (e) {}
        if (raw && raw.trim()) return raw.trim();
      }
    } catch (e) {}
    return '';
  }
  function trackItemLanding(itemId, done) {
    try {
      if (isBot() || isNoSelf()) { if (done) done(null); return false; }
      if (ipState.checked && ipState.excluded) { if (done) done(null); return false; }
      var pid = String(itemId == null ? readItemParam() : itemId).trim();
      if (!pid) { if (done) done(null); return false; }
      var k = CFG.ITEM_LANDING_TS_PREFIX + pid;
      var last = parseInt(storageGet(k) || '0', 10);
      var now = Date.now();
      if (isFinite(last) && last > 0 && now >= last && now - last < CFG.ITEM_LANDING_COOLDOWN_MS) {
        if (done) done(null);
        return false;
      }
      storageSet(k, String(now));
      getClientIp(function () {
        if (ipState.excluded) { if (done) done(null); return; }
        fire('hit', CFG.ITEM_LANDING_KEY, done);
      });
      return true;
    } catch (e) { if (done) done(null); return false; }
  }

  /* ---------- 상품(제휴 링크) 클릭 카운트 ---------- */
  var lastClickTs = 0;
  function normalizePlatform(p) {
    return typeof p === 'string' && Object.prototype.hasOwnProperty.call(CFG.CLICK_KEYS, p) ? p : 'coupang';
  }
  /* GA4(설치된 페이지에서만) — 어떤 위치의 어떤 판매처 버튼이 눌렸는지 이벤트로 남긴다. */
  function gaEvent(name, params) {
    try {
      if (typeof window.gtag === 'function') { window.gtag('event', name, params); return; }
      if (window.dataLayer && typeof window.dataLayer.push === 'function') {
        window.dataLayer.push(Object.assign({ event: name }, params));
      }
    } catch (e) {}
  }
  function sendClick(click) {
    fire('hit', CFG.CLICK_KEY);                 /* 기존 메인 클릭 카운터 유지 */
    var aux = CFG.CLICK_KEYS[click.platform];
    if (aux) fire('hit', aux);
    if (click.homeTop1) fire('hit', CFG.HOME_TOP1_KEY);
    gaEvent('partner_click', {
      platform: click.platform,
      placement: click.placement || (click.homeTop1 ? 'home_top1' : 'other'),
      item_id: click.itemId || ''
    });
  }
  function trackClick(platform, placement, itemId) {
    try {
      if (isBot() || isNoSelf()) return false;
      if (ipState.checked && ipState.excluded) return false;
      var now = Date.now();
      if (now - lastClickTs < CFG.CLICK_DEBOUNCE_MS) return false;
      lastClickTs = now;
      /* 유입 ref와 분리하고, IP 확인 중에도 클릭별 위치만 보관한다. */
      var click = {
        platform: normalizePlatform(platform),
        placement: typeof placement === 'string' ? placement.slice(0, 48) : '',
        itemId: typeof itemId === 'string' ? itemId.slice(0, 40) : '',
        homeTop1: platform === 'coupang' && placement === 'home_top1'
      };
      if (ipState.checked) {
        sendClick(click);
      } else {
        /* IP 확인이 아직 끝나지 않음 → 콜백에서 제외 IP가 아닐 때만 전송 */
        pendingClicks.push(click);
        getClientIp();
      }
      return true;
    } catch (e) { return false; }
  }
  function hostOf(a) {
    try {
      var raw = a.getAttribute('href') || '';
      if (!raw) return '';
      var u = new window.URL(raw, (window.location && window.location.href) || undefined);
      return String(u.hostname || '').toLowerCase();
    } catch (e) { return ''; }
  }
  function platformOf(a) {
    try {
      var h = hostOf(a);
      if (/(^|\.)coupang\.com$/.test(h)) return 'coupang';
      if (/(^|\.)aliexpress\.com$/.test(h)) return 'ali';
      if (/(^|\.)naver\.(me|com)$/.test(h)) return 'naver';
      if (/(^|\.)toss\.(im|shopping)$/.test(h)) return 'toss';
      if (/(^|\.)(ohou\.se|ozip\.me)$/.test(h)) return 'ohou';
      if (/(^|\.)klook\.com$/.test(h)) return 'klook';
      var p = a.getAttribute && a.getAttribute('data-cr-platform');
      if (p === 'toss' || p === 'ohou' || p === 'klook') return p;
      if (a.hasAttribute && a.hasAttribute('data-cr-click')) return normalizePlatform(p);
    } catch (e) {}
    return null;
  }
  function onDocClick(ev) {
    try {
      if (isBot() || isNoSelf()) return;
      var el = ev && ev.target;
      if (el && el.nodeType === 3) el = el.parentNode;
      var a = el && el.closest ? el.closest('a[href]') : null;
      if (!a) return;
      var plat = platformOf(a);
      if (!plat) return;
      trackClick(plat, a.getAttribute('data-cr-placement'), a.getAttribute('data-cp-id'));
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
  function scheduleVisit() {
    try {
      whenIdle(function () {
        /* 방문 hit 응답(최신 누적값)이 온 뒤에 표시 요소를 채워, 방금 방문이 빠진 값을 보여주지 않게 */
        trackVisit(function () { renderCounters(); });
        /* 쇼츠 직결(?item= / #item-{id})로 들어온 경우 상품 랜딩 보조 카운터 */
        var item = readItemParam();
        if (item) trackItemLanding(item);
      });
    } catch (e) {}
  }
  function boot() {
    try {
      /* 즉시 실행: 봇/본인 제외 판정 → 클릭 리스너 선(先)부착 → IP 확인은 비동기로 병행 */
      applyNoselfParam();
      if (isBot() || isNoSelf()) return;
      getClientIp(); /* IP 확인 시작(캐시가 있으면 즉시 완료) */
      if (ipState.checked && ipState.excluded) return; /* 캐시된 제외 IP면 절대 전송·리스너 부착 안 함 */
      if (window.document && window.document.addEventListener) {
        window.document.addEventListener('click', onDocClick, true);
      }
      if (window.document && window.document.readyState === 'complete') scheduleVisit();
      else if (window.addEventListener) window.addEventListener('load', scheduleVisit, { once: true });
      else scheduleVisit();
    } catch (e) {}
  }

  window.CRVisitorTracker = {
    config: CFG,
    trackVisit: trackVisit,
    trackClick: trackClick,
    trackItemLanding: trackItemLanding,
    detectSource: detectSource,
    readItemParam: readItemParam,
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

  try { boot(); } catch (e) {}
})();
