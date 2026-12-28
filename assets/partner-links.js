// Keep the published sponsored href usable before the feed loads or if it is offline.
(() => {
  'use strict';
  // Reuse the existing card and its tracked merchant link for the theme pick.
  const jump = document.getElementById('pick-go');
  const pick = document.getElementById('theme-pick');
  if (jump && pick) {
    jump.hidden = false;
    jump.addEventListener('click', () => {
      pick.focus({preventScroll:true});
      pick.scrollIntoView({block:'center', behavior:'instant'});
    });
  }
  const anchors = [...document.querySelectorAll('a[data-cp-id][data-cr-platform="coupang"]')];
  if (!anchors.length) return;
  const shortLink = /^https:\/\/link\.coupang\.com\/a\/[A-Za-z0-9_-]{5,64}$/;

  // A collection is a dated snapshot. Only mention savings when the visible
  // prices and discount still match a recent, verified product observation.
  function saving(card, row) {
    if (!card || row.affiliate_target !== 'product' || row.suspect_price_change ||
        row.suspect || row.stale || row.is_stale || /역산|추정/.test(row.price_ref_basis || '')) return 0;
    const now = Date.now(), checked = Date.parse(row.checked_at);
    if (!Number.isFinite(checked) || checked > now ||
        (row.deal_ends_at && !(Date.parse(row.deal_ends_at) > now))) return 0;
    const kstDay = ms => new Date(ms + 9 * 3600000).toISOString().slice(0,10);
    const source = String(row.source_as_of || '').match(/^(?:(\d{4})[.-]\s*)?(\d{1,2})(?:[.-]|월)\s*(\d{1,2})[.일]?$/);
    if (!source) return 0;
    const monthDay = source[2].padStart(2, '0') + '-' + source[3].padStart(2, '0');
    const checkedDay = kstDay(checked);
    const recent = [kstDay(now), kstDay(now - 86400000)];
    if (!recent.includes(checkedDay) || !recent.some(day => day <= checkedDay &&
        day.endsWith(monthDay) && (!source[1] || day.startsWith(source[1])))) return 0;
    const {price_now: price, price_ref: reference, discount_pct: discount} = row;
    if (!Number.isSafeInteger(price) || !Number.isSafeInteger(reference) || price <= 0 ||
        price >= reference || !Number.isFinite(discount) || discount <= 0 || discount >= 100 ||
        Math.abs((1 - price / reference) * 100 - discount) >
          (Number.isInteger(discount) ? 0.5 : 0.05) + 1e-8) return 0;
    const label = selector => card.querySelector('.price ' + selector)?.textContent.trim();
    if (label('.now') !== price.toLocaleString('ko-KR') + '원' ||
        label('.orig') !== reference.toLocaleString('ko-KR') + '원' ||
        label('.disc') !== discount + '%↓') return 0;
    return reference - price;
  }

  function recentRow(row) {
    if (row.suspect_price_change || row.suspect || row.stale || row.is_stale || /역산|추정/.test(row.price_ref_basis || '')) return false;
    const now = Date.now(), checked = Date.parse(row.checked_at);
    if (!Number.isFinite(checked) || checked > now ||
        (row.deal_ends_at && !(Date.parse(row.deal_ends_at) > now))) return false;
    const kstDay = ms => new Date(ms + 9 * 3600000).toISOString().slice(0,10);
    const source = String(row.source_as_of || '').match(/^(?:(\d{4})[.-]\s*)?(\d{1,2})(?:[.-]|월)\s*(\d{1,2})[.일]?$/);
    if (!source) return false;
    const monthDay = source[2].padStart(2, '0') + '-' + source[3].padStart(2, '0');
    const checkedDay = kstDay(checked);
    const recent = [kstDay(now), kstDay(now - 86400000)];
    return recent.includes(checkedDay) && recent.some(day => day <= checkedDay &&
      day.endsWith(monthDay) && (!source[1] || day.startsWith(source[1])));
  }
  function discountOf(row) {
    if (!recentRow(row)) return 0;
    const price = row.price_now, reference = row.price_ref, pct = row.discount_pct;
    if (!Number.isSafeInteger(price) || !Number.isSafeInteger(reference) || price <= 0 || price >= reference) return 0;
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) return 0;
    if (Math.abs((1 - price / reference) * 100 - pct) > (Number.isInteger(pct) ? 0.5 : 0.05) + 1e-8) return 0;
    return reference - price;
  }
  function recordLowOf(row) {
    return recentRow(row) && row.is_record_low === true && Number.isSafeInteger(row.price_now) && row.price_now > 0 &&
      row.price_now === row.lowest_price_krw && Number.isSafeInteger(row.highest_price_krw) && row.highest_price_krw > row.price_now;
  }
  function dropOf(row) {
    if (!recentRow(row)) return 0;
    const lc = row.last_change || {};
    if (row.badge_type !== 'drop' || lc.type !== 'drop' || !Number.isSafeInteger(row.delta_krw) || row.delta_krw >= 0) return 0;
    if (lc.delta_krw !== row.delta_krw || lc.delta_pct !== row.delta_pct) return 0;
    const prev = row.price_now - row.delta_krw;
    if (prev <= 0 || Math.abs(100 * row.delta_krw / prev - row.delta_pct) > 0.05) return 0;
    const today = new Date(Date.now() + 32400000).toISOString().slice(0,10);
    if (!String(lc.at || '').startsWith(today)) return 0;
    return -row.delta_krw;
  }
  const money = n => Number(n).toLocaleString('ko-KR') + '원';
  const stamp = v => {
    const t = Date.parse(v);
    if (!Number.isFinite(t)) return '';
    const k = new Date(t + 32400000).toISOString();
    return k.slice(5, 10).replace('-', '.') + ' ' + k.slice(11, 16);
  };
  const stripName = row => {
    const n = String(row.name || row.title || '').replace(/^\[[^\]]+\]\s*/, '');
    return n.length > 46 ? n.slice(0, 45) + '…' : n;
  };
  const stripImg = row => {
    if (typeof row.image === 'string' && row.image) return row.image.startsWith('http') ? row.image : '/' + row.image.replace(/^\.?\//, '');
    return typeof row.image_url === 'string' && /^https:\/\//.test(row.image_url) ? row.image_url : '';
  };
  function renderStrip(feed) {
    if (document.getElementById('today-verified')) return;
    const main = document.querySelector('main');
    if (!main) return;
    const usable = row => {
      const link = row.affiliate_url;
      if (row.affiliate_target !== 'product' || typeof link !== 'string' || !shortLink.test(link)) return false;
      if ((row.source_platform || row.platform || 'coupang') !== 'coupang') return false;
      if (row.coupang_url && String(row.coupang_url).split('?')[0] !== 'https://www.coupang.com/vp/products/' + row.product_id) return false;
      return Boolean(stripImg(row));
    };
    const items = [];
    const drops = feed.items.filter(row => usable(row) && dropOf(row) > 0)
      .sort((a, b) => dropOf(b) - dropOf(a)).slice(0, 2);
    const used = new Set(drops.map(row => String(row.product_id)));
    const lows = feed.items.filter(row => usable(row) && recordLowOf(row) && !used.has(String(row.product_id)))
      .sort((a, b) => (b.highest_price_krw - b.price_now) / b.highest_price_krw - (a.highest_price_krw - a.price_now) / a.highest_price_krw)
      .slice(0, 2);
    for (const row of drops) items.push({row, kind: 'drop'});
    for (const row of lows) items.push({row, kind: 'low'});
    if (items.length < 2) return;
    const style = document.createElement('style');
    style.textContent = '#today-verified{margin:14px 0 0;background:#fff;border:1px solid #E5E7EB;border-left:4px solid #0064FF;border-radius:14px;padding:12px 14px}' +
      '#today-verified .tv-head{margin:0 0 8px;font-size:13px;font-weight:800;color:#1f2937}' +
      '#today-verified .tv-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px}' +
      '#today-verified .tv-item{display:flex;gap:9px;align-items:center;padding:8px;border:1px solid #EEF0F4;border-radius:12px;color:#111827}' +
      '#today-verified .tv-item:hover{border-color:#0064FF;text-decoration:none}' +
      '#today-verified img{width:48px;height:48px;object-fit:contain;background:#F3F5F8;border-radius:9px;flex:none}' +
      '#today-verified .tv-body{display:flex;flex-direction:column;gap:1px;min-width:0}' +
      '#today-verified .tv-name{font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '#today-verified .tv-price{font-size:13px;font-weight:800}' +
      '#today-verified .tv-price em{font-style:normal;color:#D22B2B;font-weight:800}' +
      '#today-verified .tv-meta{font-size:11px;color:#6B7280}' +
      '#today-verified .tv-note{margin:8px 0 0;font-size:11.5px;color:#6B7280}';
    document.head.appendChild(style);
    const box = document.createElement('section');
    box.id = 'today-verified';
    box.setAttribute('aria-label', '오늘 검증된 하락·기록 최저');
    const head = document.createElement('p');
    head.className = 'tv-head';
    head.textContent = '오늘 검증된 하락·기록 최저 · ' + stamp(feed.updated_at) + ' 기준';
    box.appendChild(head);
    const list = document.createElement('div');
    list.className = 'tv-list';
    for (const {row, kind} of items) {
      const a = document.createElement('a');
      a.className = 'tv-item';
      a.href = row.affiliate_url;
      a.target = '_blank';
      a.rel = 'noopener sponsored';
      a.setAttribute('data-cr-click', '1');
      a.setAttribute('data-cr-platform', 'coupang');
      a.setAttribute('data-cp-id', String(row.product_id));
      const img = document.createElement('img');
      img.src = stripImg(row); img.alt = ''; img.width = 48; img.height = 48; img.loading = 'lazy';
      const body = document.createElement('span'); body.className = 'tv-body';
      const nm = document.createElement('b'); nm.className = 'tv-name'; nm.textContent = stripName(row);
      const pr = document.createElement('span'); pr.className = 'tv-price'; pr.textContent = money(row.price_now) + ' ';
      const em = document.createElement('em');
      const dd = discountOf(row);
      if (kind === 'drop') em.textContent = '▼' + money(dropOf(row)) + ' 하락' + (dd ? ' · 참고가 대비 ' + money(dd) + ' 절약' : '');
      else em.textContent = '기록 최저 · 최고가 대비 ' + money(row.highest_price_krw - row.price_now) + ' 낮음' + (dd ? ' · 절약 ' + money(dd) : '');
      pr.appendChild(em);
      const meta = document.createElement('span'); meta.className = 'tv-meta';
      meta.textContent = stamp(row.checked_at) + ' 확인 · ' + (row.source === '4uprice' ? '4UPrice' : row.source === 'rankingbox' ? '랭킹박스' : '공개 추적') + ' · 쿠팡에서 보기 →';
      body.appendChild(nm); body.appendChild(pr); body.appendChild(meta);
      a.appendChild(img); a.appendChild(body);
      list.appendChild(a);
    }
    box.appendChild(list);
    const note = document.createElement('p');
    note.className = 'tv-note';
    note.textContent = '이상 급변·확인 지연 상품은 제외했습니다. 실제 결제가는 쿠팡에서 확인하세요.';
    box.appendChild(note);
    main.insertBefore(box, main.firstElementChild);
  }

  async function sync() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch('/data.json', {
        credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-cache',
        mode: 'same-origin', redirect: 'error', signal: controller.signal
      });
      if (!res.ok) return;
      const feed = await res.json();
      if (!Array.isArray(feed?.items)) return;
      const rows = new Map();
      for (const row of feed.items) {
        const id = String(row?.product_id ?? row?.id ?? '');
        if (!/^\d+$/.test(id)) continue;
        // Ignore ambiguous product IDs, even when only one of their URLs is valid.
        rows.set(id, rows.has(id) ? null : row);
      }
      renderStrip(feed);
      for (const a of anchors) {
        const id = a.dataset.cpId;
        const row = rows.get(id);
        if (!row || typeof row.affiliate_url !== 'string' || !shortLink.test(row.affiliate_url)) continue;
        if ((row.source_platform || row.platform || 'coupang') !== 'coupang') continue;
        if (row.coupang_url && String(row.coupang_url).split('?')[0] !== 'https://www.coupang.com/vp/products/' + id) continue;
        const card = a.closest('[data-product-id]');
        if (card && card.dataset.productId !== id) continue;
        if (card && card === pick && (row.affiliate_target !== 'product' ||
            row.suspect_price_change || row.stale || row.is_stale || row.source_as_of === 'stale')) {
          document.querySelector('.theme-hero')?.classList.add('no-pick');
        }
        const changed = a.href !== row.affiliate_url;
        a.href = row.affiliate_url;
        if (row.affiliate_target === 'search') {
          if (a.classList.contains('btn')) a.textContent = '쿠팡 검색 결과 보기';
          else a.append(' (쿠팡 검색 결과)');
        } else if (card && a.classList.contains('btn') && (changed || row.affiliate_target === 'product')) {
          const amount = saving(card, row);
          a.textContent = amount ? amount.toLocaleString('ko-KR') + '원 절약 · 쿠팡 보기' : '쿠팡에서 보기';
          if (amount) a.title = '표시된 참고가 ' + row.price_ref.toLocaleString('ko-KR') + '원 대비';
        }
      }
    } catch {
      // The page already has the last verified link for each product.
    } finally {
      clearTimeout(timer);
    }
  }
  sync();
})();
