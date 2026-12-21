// Keep the published sponsored href usable before the feed loads or if it is offline.
(() => {
  'use strict';
  const anchors = [...document.querySelectorAll('a[data-cp-id][data-cr-platform="coupang"]')];
  if (!anchors.length) return;
  const shortLink = /^https:\/\/link\.coupang\.com\/a\/[A-Za-z0-9_-]{5,64}$/;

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
        a.href = row.affiliate_url;
        if (row.affiliate_target === 'search') {
          if (a.classList.contains('btn')) a.textContent = '쿠팡 검색 결과 보기';
          else a.append(' (쿠팡 검색 결과)');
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
