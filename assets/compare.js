// The guide fixes the comparison sizes, not the prices or destinations.
(() => {
  'use strict';
  const stores = {coupang:'쿠팡', naver:'네이버', toss:'토스', ohou:'오늘의집', ali:'알리'};
  const won = n => Math.round(n).toLocaleString('ko-KR') + '원';
  const date = new Intl.DateTimeFormat('ko-KR', {
    timeZone:'Asia/Seoul', year:'numeric', month:'long', day:'numeric',
    hour:'2-digit', minute:'2-digit', hour12:false
  });
  function el(tag, css, text) {
    const node = document.createElement(tag);
    node.className = css;
    node.textContent = text;
    return node;
  }
  function render(row, item) {
    const {store, spec, unit, base, count} = row.dataset;
    const link = row.querySelector('.details');
    if (!item || item.platform !== store) {
      row.replaceChildren(el('span', 'details', link.textContent), el('span', 'muted', '현재 정보 없음'));
      return;
    }
    const sameName = item.name.trim() === link.textContent.trim();
    link.textContent = item.name;
    const safe = item.price && !item.suspect && !item.expired && !item.stale;
    const info = el('div','info','');
    const caption = [stores[store]];
    if (item.rating && item.reviews) {
      caption.push('★ ' + item.rating + ' · 리뷰 ' + item.reviews.toLocaleString('ko-KR') +
        (item.reviewsCapped ? '+' : ''));
    }
    info.append(el('span','muted',caption.join('　')), link);
    if (sameName && spec) info.append(el('span','pack','비교 구성　' + spec));
    if (item.priceNote && !item.estimate) info.append(el('small','note',item.priceNote));
    const value = el('div','value','');
    if (safe) {
      if (item.estimate) value.append(el('span','muted','토스 참고가'));
      value.append(el('strong','amount',won(item.price)));
      const quotes = [];
      if (sameName && spec && Number(base) > 0) {
        quotes.push(unit + '당 ' + won(item.price / Number(base)));
        if (Number(count) > 1) quotes.push((unit === '10m' ? '롤' : '개') + '당 ' + won(item.price / Number(count)));
      } else if (item.unit) quotes.push(item.unit);
      if (quotes.length) value.append(el('span','units',quotes.join(' · ')));
      if (item.savings) value.append(el('small','muted',item.referenceType + ' 대비 ' + won(item.savings) + ' 저렴'));
      const day = item.priceDate || (item.checkedAt && String(item.checkedAt).slice(0,10));
      if (day) value.append(el('small','muted',String(day).split('T')[0] + ' 기준'));
    } else {
      value.append(el('span','note',item.expired ? '행사 종료' : '판매처 가격 확인 필요'));
    }
    row.replaceChildren(info, value);
    if (!item.url || (store === 'coupang' && !item.affiliateTarget)) return;
    const label = item.affiliateTarget === 'search' ? '쿠팡 검색 결과 보기' : stores[store] + '에서 보기';
    const action = el('a','buy',label + ' ↗');
    action.href = item.url;
    action.setAttribute('aria-label', item.name + ' · ' + label);
    action.target = '_blank';
    action.rel = 'noopener sponsored nofollow';
    action.dataset.crPlatform = store;
    action.dataset.crClick = '1';
    row.append(action);
  }
  const observed = document.getElementById('observed');
  window.loadCatalog().then(({items, updatedAt}) => {
    const map = new Map(items.map(p => [p.id, p]));
    for (const row of document.querySelectorAll('[data-id]')) render(row, map.get(row.dataset.id));
    observed.textContent = '목록 갱신　' + date.format(new Date(updatedAt)) + ' KST';
  }).catch(() => {
    observed.textContent = '비교 가격을 불러오지 못했습니다. 상품명을 눌러 개별 상품을 확인하세요.';
  });
})();
