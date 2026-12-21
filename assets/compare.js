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
  // Only compare the two editorially matched packs. Keep the guide's static
  // explanation if the feed or the recorded pack configuration has changed.
  const examples = {
    cola: {
      title:'코카콜라 제로와 제로제로', unit:'100ml',
      hint:'제로슈거와 제로카페인 표시는 각각 확인하세요.',
      packs:[['6955197525','제로',370,24], ['7566747125','제로제로',350,24]]
    },
    water: {
      title:'빅토리아 플레인 탄산수', unit:'100ml',
      hint:'한 번에 마실 양과 보관할 공간도 생각해 보세요.',
      packs:[['9167193519','250ml',250,30], ['7107842144','500ml',500,20]]
    },
    home: {
      title:'3겹 화장지 30롤', unit:'10m',
      hint:'같은 3겹이어도 원료와 폭을 확인하세요.',
      packs:[['8056327270','코멧',30,30], ['9428251682','브릭홈',27,30]]
    }
  };
  const safePrice = p => Number.isSafeInteger(p.price) && p.price > 0 && !p.suspect && !p.expired && !p.stale;

  // Check a supplier quote only when it uses the very same denominator.
  // A missing quote for a stated drink size can indicate a catalog conflict.
  function matchesPack({base, count, unit}, p) {
    if (!Number.isFinite(Number(base)) || Number(base) <= 0 || !unit) return false;
    if (p.packCount && Number(count) > 0 && p.packCount !== Number(count)) return false;
    if (p.platform === 'coupang' && unit === '100ml' && /\d+\s*ml\b/i.test(p.name) && p.unitKey !== unit) return false;
    return p.unitKey !== unit || Math.round(p.unitPrice) === Math.round(p.price / Number(base));
  }

  // A successful collection can still return an older historical quote.
  function quoteDate(p) {
    const checked = Date.parse(p.checkedAt);
    const age = Date.now() - checked;
    if (!Number.isFinite(age) || age < 0 || age > 48 * 3600000) return null;
    const parts = String(p.priceDate).match(/^(\d{4})[.-]\s*(\d{1,2})[.-]\s*(\d{1,2})\.?$/);
    if (!parts) return null;
    const stamp = parts.slice(1).map(s => s.padStart(2,'0')).join('-');
    const ms = Date.parse(stamp + 'T00:00:00Z');
    if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0,10) !== stamp || ms > checked + 9 * 3600000) return null;
    return stamp.replaceAll('-','.');
  }

  function showExample(aside, catalog) {
    const example = examples[aside.dataset.example];
    if (!example) return;
    const {title, unit, hint, packs} = example;
    const rolls = unit === '10m';
    const choices = [];
    for (const [id, name, size, count] of packs) {
      const row = document.querySelector('li[data-id="' + id + '"]');
      const p = catalog.get(id);
      if (!row || !p || !safePrice(p) || p.priceNote || p.estimate || !p.priceDate ||
          p.platform !== 'coupang' || p.affiliateTarget !== 'product' || !p.url ||
          p.name.trim() !== row.querySelector('.details').textContent.trim()) return;
      const day = quoteDate(p);
      if (!day) return;
      const data = row.dataset;
      const spec = size + (rolls ? 'm' : 'ml') + ' × ' + count + (rolls ? '롤' : '개');
      const base = size * count / (rolls ? 10 : 100);
      if (data.store !== p.platform || data.unit !== unit || data.spec !== spec ||
          Number(data.base) !== base || Number(data.count) !== count ||
          (p.unitKey && p.unitKey !== unit) || !matchesPack(data, p)) return;
      choices.push({row, name, spec, size, count, base, day, p});
    }

    const top = el('div','example-top','');
    const tabs = el('div','example-switch','');
    tabs.setAttribute('role','group');
    tabs.setAttribute('aria-label','가격 비교 기준');
    top.append(el('h2','',title), tabs);
    const pair = el('div','example-pair','');
    for (const c of choices) {
      const {row, name, size, count, spec, p} = c;
      row.id = 'pack-' + p.id;
      const card = el('a','example-card','');
      card.href = '#' + row.id;
      const total = rolls ? size * count + 'm' : size * count / 1000 + 'L';
      const label = el('span','example-label',name === size + 'ml' ? spec : name);
      if (name !== size + 'ml') label.append(el('span','example-spec',spec));
      card.append(label,el('span','example-volume','총 ' + total),
        el('strong','example-price',''), el('span','example-date',c.day + ' 기준'));
      pair.append(card);
    }
    const answer = el('p','example-answer','');
    answer.setAttribute('role','status');
    const labels = ['묶음 가격', unit + '당', rolls ? '롤당' : '개당'];
    function select(mode) {
      const prices = choices.map(c => Math.round(c.p.price / [1,c.base,c.count][mode]));
      const gap = Math.abs(prices[0] - prices[1]);
      for (const [i, card] of [...pair.children].entries()) {
        card.classList.toggle('lower',prices[i] < prices[1 - i]);
        card.querySelector('.example-price').textContent = won(prices[i]);
        const c = choices[i];
        card.setAttribute('aria-label',[c.p.name,c.spec,labels[mode],won(prices[i]),c.day + ' 기준','비교표에서 보기'].join(' · '));
      }
      [...tabs.children].forEach((b,i) => b.setAttribute('aria-pressed',String(i === mode)));
      const cheaper = choices[prices[0] < prices[1] ? 0 : 1];
      answer.textContent = gap
        ? cheaper.name + ' 쪽이 ' + (mode ? labels[mode] + ' 약 ' : '한 묶음에 ') + won(gap) + ' 저렴해요.'
        : '두 묶음의 표시 가격이 같아요.';
    }
    labels.forEach((label, i) => {
      const button = el('button','',label);
      button.type = 'button';
      button.addEventListener('click', () => select(i));
      tabs.append(button);
    });
    select(0);
    const basis = choices[0].day === choices[1].day
      ? '쿠폰·배송비에 따라 결제 금액이 달라져요.' : '예시 가격의 기준일이 서로 달라요.';
    aside.classList.add('example');
    aside.replaceChildren(top, pair, answer, el('p','example-note',basis + ' ' + hint));
  }

  function render(row, item) {
    const {store, spec, unit, base, count} = row.dataset;
    const link = row.querySelector('.details');
    if (!item || item.platform !== store) {
      row.replaceChildren(el('span', 'details', link.textContent), el('span', 'muted', '현재 정보 없음'));
      return;
    }
    const sameName = item.name.trim() === link.textContent.trim();
    const confirmedPack = sameName && spec && matchesPack(row.dataset, item);
    link.textContent = item.name;
    const safe = safePrice(item);
    const info = el('div','info','');
    const caption = [stores[store]];
    if (item.rating && item.reviews) {
      caption.push('★ ' + item.rating + ' · 리뷰 ' + item.reviews.toLocaleString('ko-KR') +
        (item.reviewsCapped ? '+' : ''));
    }
    info.append(el('span','muted',caption.join('　')), link);
    if (confirmedPack) info.append(el('span','pack','비교 구성　' + spec));
    if (item.priceNote && !item.estimate) info.append(el('small','note',item.priceNote));
    const value = el('div','value','');
    if (safe) {
      if (item.estimate) value.append(el('span','muted','토스 참고가'));
      value.append(el('strong','amount',won(item.price)));
      const quotes = [];
      if (confirmedPack) {
        quotes.push(unit + '당 ' + won(item.price / Number(base)));
        if (Number(count) > 1) quotes.push((unit === '10m' ? '롤' : '개') + '당 ' + won(item.price / Number(count)));
      } else if (!spec && item.unit) quotes.push(item.unit);
      if (quotes.length) {
        const units = el('span','units','');
        for (const quote of quotes) units.append(el('span','',quote));
        value.append(units);
      }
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
    const aside = document.querySelector('aside[data-example]');
    if (aside) showExample(aside, map);
    for (const row of document.querySelectorAll('[data-id]')) render(row, map.get(row.dataset.id));
    observed.textContent = '목록 갱신　' + date.format(new Date(updatedAt)) + ' KST';
  }).catch(() => {
    observed.textContent = '비교 가격을 불러오지 못했습니다. 상품명을 눌러 개별 상품을 확인하세요.';
  });
})();
