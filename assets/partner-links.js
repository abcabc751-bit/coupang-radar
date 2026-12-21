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
