(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const icon = name => `<svg aria-hidden="true" class="icon"><use href="#${name}"/></svg>`;
  const number = n => n.toLocaleString('ko-KR');
  const won = n => n ? number(n) + '원' : '판매처에서 확인';
  const pad = n => String(n).padStart(2, '0');
  const storeName = { coupang: '쿠팡', naver: '네이버', ali: '알리익스프레스', toss: '토스', ohou: '오늘의집', klook: '클룩' };
  const drawer = $('#drawer'), detail = $('#detail'), input = $('#query');
  const savedKey = 'cheojeogadang_wishlist_v1';
  const pageSize = 24;
  const motion = window.ShopMotion;
  const slides = [
    ['7776776856', '젠하이저 모멘텀 4', '노이즈 캔슬링 블루투스 헤드폰'],
    ['7390432447', '다이슨 빅+콰이엇', '블루와 골드 컬러의 BP04 공기청정기'],
    ['8969254784', '필립스 2200 시리즈', '밀크 스팀봉을 갖춘 전자동 커피머신'],
    ['9616110980', '레드미 워치 6', 'GPS와 블루투스를 지원하는 스마트워치']
  ];
  const picks = ['9024163013', '7305768602', '8847516888'];
  const shorts = ['10408470157', '9047643870', '8481268931', '324788226', '9734456513', '1005010706514997', '1005004175441565'];
  const recommended = ['9360875400', '12286413318', '6107820903', '13746026729', '9156454963', '7579354307',
    '13753699552', '12574486748', '9470477103', '7390432447', '8514792794', '7492618248'];
  const titles = new Map([
    ...slides, [picks[0], '애플 에어팟 프로 3 USB-C'], [picks[1], '드롱기 마그니피카 에보 커피머신'],
    [picks[2], '삼성 갤럭시 워치 8'], [shorts[0], '풀리오 종아리 마사지기 V3'], [shorts[1], '홈리아 더스트제로 H9'],
    [shorts[2], '케어팟 가열식 가습기 X50V'], [shorts[3], '홈플래닛 초음파 가습기 4L'],
    [shorts[4], '한경희 스텐 초음파 가습기'], [shorts[5], '5-in-1 무선 스피커'], [shorts[6], '반려동물 털 제거 브러시'],
    [recommended[0], '로보락 S10 MaxV Ultra 로봇청소기'], [recommended[1], '아누아 PDRN 보습 세럼 30ml 2개'],
    [recommended[2], '시프이컴 PTC 우드 미니 온풍기'], [recommended[3], '애플워치 SE 3 미드나이트 40mm'],
    [recommended[4], '미닉스 더플렌더 Max 음식물처리기'], [recommended[5], '브루노 카본 히터 800W'],
    [recommended[6], '애플 아이폰 18 프로 512GB 글레이셔'], [recommended[7], '나이아신아마이드 글로우 토너'],
    [recommended[8], '풀무원 스팀쿡 프라임 15L'], [recommended[10], '노르잇 투명 독서대 PR02A'],
    [recommended[11], '필립스 핸드믹서 3000 시리즈']
  ]);
  const title = p => titles.get(p.id) || p.name;
  const safe = p => p && !p.suspect && !p.stale && p.price;
  const eligible = p => safe(p) && p.image && p.url;
  const groups = {
    '전체': () => true,
    '기록 최저가': p => safe(p) && p.recordLow,
    '가격 하락': p => safe(p) && (p.drop || p.previous > p.price),
    '디지털·가전': p => /디지털|가전|가젯|컴퓨터|전기|워치|조명|난방|가습/.test(p.category),
    '주방·리빙': p => /주방|욕실|리빙|살림|수납|가구|생활|커피|세탁|침구/.test(p.category + p.subcategory),
    '생필품': p => /생필품|세제|화장지|생활용품|샴푸|물티슈|티슈|생수|치약|치솔|칫솔/.test(p.category + p.name),
    '뷰티·건강': p => /건강|화장품|뷰티|헬스|스포츠|마사지/.test(p.category + p.subcategory),
    '육아·반려': p => /육아|출산|반려|기저귀|유아|강아지|고양이/.test(p.category + p.subcategory),
    '네이버 특가': p => p.platform === 'naver',
    '쿠팡': p => p.platform === 'coupang',
    '해외직구': p => p.platform === 'ali',
    '토스': p => p.platform === 'toss',
    '오늘의집': p => p.platform === 'ohou',
    '클룩': p => p.platform === 'klook'
  };
  const sorts = {
    price: (a, b) => (a.price || Infinity) - (b.price || Infinity),
    rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
    discount: (a, b) => (safe(b) ? b.discount : 0) - (safe(a) ? a.discount : 0),
    reviews: (a, b) => b.reviews - a.reviews
  };
  let all = [], index = new Map(), group = '전체', limit = pageSize, slide = 0;
  let saved = readSaved(), updated, fetching = false, drawerMode, searchLimit = 12;
  const resolve = id => index.get(String(id));
  const sorted = (ids, items) => {
    const priority = new Set(ids);
    return [...ids.map(resolve).filter(Boolean), ...items.filter(p => !priority.has(p.id))];
  };

  function time(value) {
    if (!value) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value.replaceAll('-', '.');
    const t = new Date(value);
    if (Number.isNaN(+t)) return '';
    const kst = new Date(+t + 9 * 3600000).toISOString();
    return kst.slice(5, 10).replace('-', '.') + ' ' + kst.slice(11, 16);
  }
  function cost(p, withRef = true) {
    const discount = safe(p) && p.discount;
    const rate = discount ? `<b>${discount}%</b>` : '';
    const amount = p.price ? number(p.price) + '<small>원</small>' : '가격 확인';
    const ref = discount && withRef ? `<del aria-label="참고가 ${won(p.reference)}">${won(p.reference)}</del>` : '';
    const hint = p.estimate && p.price ? '<span class="estimate">참고가</span>' : '';
    return `<span class="cost">${hint}${rate}<span>${amount}</span>${ref}</span>`;
  }
  function condition(p) {
    if (p.expired) return '<span class="condition">특가 종료 · 판매처에서 확인</span>';
    if (p.estimate && !p.suspect && !p.stale) return '';
    if (p.platform === 'ali' && !p.suspect && !p.stale) {
      if (/신규\s*회원/.test(p.priceNote)) {
        const cap = /1인(?:당)?\s*(?:최대\s*)?1개/.test(p.priceNote) ? ' · 1인 1개' : '';
        const option = p.priceNote.split(' · ').find(part => part.includes('옵션'));
        return '<span class="condition welcome">신규 회원가' + cap + '</span>' +
          (option ? '<span class="condition">' + esc(option) + '</span>' : '');
      }
      if (/Ad Center 표시가/i.test(p.priceNote)) return '<span class="condition">혜택 조건은 판매처에서 확인</span>';
    }
    const text = p.suspect ? '판매처 가격 확인 필요' : p.stale ? '이전 확인가' : p.priceNote;
    return text ? `<span class="condition">${esc(text)}</span>` : '';
  }
  const partnerNotice = platform => $('.disclosure [data-notice="' + platform + '"]').textContent;
  function cardNotice(p) {
    return ['toss','ohou'].includes(p.platform) ? '<span class="card-notice">' + esc(partnerNotice(p.platform)) + '</span>' : '';
  }
  function rating(p) {
    if (!p.rating) return '';
    const reviews = p.reviews ? `<span>(${number(p.reviews)}${p.reviewsCapped ? '+' : ''})</span>` : '';
    return `<span class="rating" aria-label="평점 ${p.rating}점">${icon('star')}${Number.isInteger(p.rating) ? p.rating.toFixed(1) : p.rating} ${reviews}</span>`;
  }
  // External partner photos can expire independently of the price feed.
  document.addEventListener('error', event => {
    const img = event.target;
    if (img instanceof HTMLImageElement && img.closest('.thumb, .detail-art')) {
      img.outerHTML = '<span class="missing">' + icon('box') + '사진 미제공</span>';
    }
  }, true);
  function image(p, eager = false) {
    return p.image ? `<img src="${esc(p.image)}" alt="${esc(title(p))}" referrerpolicy="no-referrer" loading="${eager ? 'eager' : 'lazy'}" decoding="async">`
      : `<span class="missing">${icon('box')}사진 미제공</span>`;
  }
  function heart(p) {
    return `<button class="favorite" data-save="${esc(p.id)}" aria-pressed="${saved.has(p.id)}" aria-label="${esc(title(p))} 찜">${icon('heart')}</button>`;
  }
  function card(p, type = '', i = 0) {
    const pick = type === 'pick';
    const contained = type === 'short' && p.platform === 'coupang';
    const scene = p.platform === 'naver' && !['12286413318','12574486748','13746026729'].includes(p.id);
    return `<article class="card">
      <button class="product" aria-haspopup="dialog" data-item="${esc(p.id)}">
        <span class="thumb ${contained ? 'contained' : scene ? 'scene' : ''}">
          ${image(p, pick || type === 'short' || i < pageSize)}${pick ? '<span class="rank">' + pad(i + 1) + '</span>' : ''}
        </span>
        ${pick ? `<span class="card-info">${storeName[p.platform]} ${rating(p)}</span>` : ''}
        <span class="product-title">${esc(title(p))}</span>
        ${cost(p, type !== 'short')}${condition(p)}${cardNotice(p)}
      </button>${type !== 'short' ? heart(p) : ''}
    </article>`;
  }
  function renderHero(pos, direction = 0) {
    const available = slides.filter(([id]) => eligible(resolve(id)));
    $('.feature').hidden = !available.length;
    if (!available.length) return;
    if (direction) motion?.depart(direction);
    slide = (pos + available.length) % available.length;
    const [id, name, subtitle] = available[slide];
    const p = resolve(id);
    $('.feature').dataset.slide = slides.indexOf(available[slide]);
    $('#feature-title').textContent = name;
    $('#feature-sub').textContent = subtitle;
    $('#feature-price').innerHTML = cost(p);
    $('#feature-img').src = p.image;
    $('#feature-btn').disabled = false;
    $('#feature-btn').dataset.item = id;
    $('.feature-art').dataset.item = id;
    $('.pager').hidden = available.length < 2;
    $('#current').textContent = pad(slide + 1);
    $('#total').textContent = pad(available.length);
    motion?.arrive(direction, available.length, () => changeSlide(1));
    if (available.length > 1) {
      const preload = new Image();
      preload.src = resolve(available[(slide+1) % available.length][0]).image;
    }
  }
  const changeSlide = delta => renderHero(slide + delta, delta);
  $('#prev').onclick = () => changeSlide(-1);
  $('#next').onclick = () => changeSlide(1);
  $('.feature').onkeydown = e => {
    if (['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      changeSlide(e.key === 'ArrowLeft' ? -1 : 1);
    }
  };
  let touch;
  $('.feature').addEventListener('touchstart', e => { touch = e.touches[0]; }, {passive:true});
  $('.feature').addEventListener('touchend', e => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.clientX;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - touch.clientY)) changeSlide(dx < 0 ? 1 : -1);
    touch = null;
  }, {passive:true});

  function connectRail(list, prefix) {
    const prev = $('#' + prefix + '-prev'), next = $('#' + prefix + '-next');
    const update = () => {
      prev.disabled = list.scrollLeft <= 2;
      next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2;
      prev.parentElement.hidden = list.scrollWidth <= list.clientWidth + 2;
    };
    const step = dir => {
      const [first, second] = list.children;
      if (second) list.scrollBy({left:(second.offsetLeft - first.offsetLeft) * dir, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    };
    prev.onclick = () => step(-1);
    next.onclick = () => step(1);
    list.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',update);
    return update;
  }
  const rail = $('#short-list'), flashList = $('#flash-list');
  const updateRail = connectRail(rail,'rail');
  const updateFlash = connectRail(flashList,'flash');
  function renderFlash(ids) {
    const offers = ids.map(resolve).filter(p => safe(p) && p.url);
    $('#flash-deals').hidden = !offers.length;
    const notices = ['toss','ohou'].filter(key => offers.some(p => p.platform === key));
    $('#flash-notice').hidden = !notices.length;
    $('#flash-notice').innerHTML = notices.map(key => '<span>' + esc(partnerNotice(key)) + '</span>').join('');
    flashList.innerHTML = offers.map((p,i) => `<button data-item="${esc(p.id)}" aria-haspopup="dialog">
      <span class="thumb">${image(p, i < 3)}</span>
      <span class="offer-copy"><span class="offer-title">${storeName[p.platform]} · ${esc(title(p))}</span>
        ${cost(p,false)}${condition(p)}
      </span></button>`).join('');
    updateFlash();
    motion?.observeCards(flashList);
  }
  const shortcuts = ['all','tag','drop','digital','kitchen','daily','beauty','paw','shop'];
  function renderAisles() {
    const visible = Object.keys(groups).filter(name => !['토스','오늘의집','클룩'].includes(name) || all.some(groups[name]));
    if (!visible.includes(group)) group = '전체';
    const stores = ['쿠팡','네이버 특가','토스','오늘의집','해외직구','클룩'].filter(name => visible.includes(name));
    const shopLabels = {'네이버 특가':'네이버', '해외직구':'알리'};
    $('#category-tabs').innerHTML = visible.filter(name => !stores.includes(name))
      .map(name => `<button data-filter="${name}">${name}</button>`).join('');
    $('#shop-tabs').innerHTML = stores.map(name => `<button data-filter="${name}">${shopLabels[name] || name}<span>${number(all.filter(groups[name]).length)}</span></button>`).join('');
    $('#inventory').textContent = number(all.length);
    $('#aisles').innerHTML = Object.keys(groups).slice(0, shortcuts.length).map((name, i) => {
      const count = all.filter(groups[name]).length;
      const illustration = shortcuts[i] === 'tag' ? '<img src="assets/deal-tag.svg" alt="">' :
        `<svg aria-hidden="true" viewBox="0 0 64 64"><use href="assets/aisles.svg#${shortcuts[i]}"/></svg>`;
      return `<button data-group="${name}" style="--order:${i}">
        <span class="shortcut-art">${illustration}</span>
        <span>${i === 0 ? '전체 상품' : name}</span><small>${number(count)}개</small>
      </button>`;
    }).join('');
  }
  $('#aisles').onclick = e => {
    const btn = e.target.closest('button[data-group]');
    if (!btn) return;
    filter(btn.dataset.group);
    if (location.hash !== '#catalog') location.hash = 'catalog';
    else $('#catalog').scrollIntoView();
  };
  $$('a[href="#catalog"]').forEach(link => link.addEventListener('click', () => filter('전체')));

  const products = $('#products'), more = $('#load-more');
  let results = [];
  function appendProducts() {
    const start = products.childElementCount;
    if (start >= results.length) return;
    limit = start + pageSize;
    products.insertAdjacentHTML('beforeend', results.slice(start, limit).map((p,i) => card(p,'',i + start)).join(''));
    updateMore();
    motion?.observeCards(products, start);
  }
  function updateMore() {
    more.hidden = limit >= results.length;
    if (!more.hidden) more.innerHTML = `상품 더 보기 <span>${number(limit)} / ${number(results.length)}</span>${icon('down')}`;
  }
  // Only extend the list as the visitor approaches its end from above.
  // Jumping directly to the guides/footer should leave those sections in place.
  if ('IntersectionObserver' in window) {
    const end = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && entry.boundingClientRect.top > 0 && !more.hidden &&
          $('#catalog').getBoundingClientRect().top < 0 && !document.querySelector('dialog[open]')) appendProducts();
    }, {rootMargin:'0px 0px 550px 0px'});
    end.observe(more);
  }
  const aliFilters = $('#ali-filters');
  const aliGroups = [
    ['디지털·가전', /가전|디지털/], ['주방·생활', /주방|생활|살림/],
    ['차량용품', /차량|자동차/], ['반려동물', /반려/], ['캠핑·아웃도어', /캠핑|아웃도어/],
    ['데스크·PC', /데스크|PC/i], ['뷰티·헬스', /뷰티|헬스/]
  ];
  let aliGroup = '전체';
  function filterAli(items) {
    if (group !== '해외직구') {
      aliFilters.hidden = true;
      return items;
    }
    const buckets = new Map();
    for (const p of items) {
      const label = aliGroups.find(([,pattern]) => pattern.test(p.category))?.[0] || '기타';
      if (!buckets.has(label)) buckets.set(label, []);
      buckets.get(label).push(p);
    }
    if (!buckets.has(aliGroup)) aliGroup = '전체';
    const labels = ['전체', ...aliGroups.map(([name]) => name).concat('기타').filter(name => buckets.has(name))];
    aliFilters.hidden = buckets.size < 2;
    if (aliFilters.childElementCount !== labels.length || labels.some((name, i) => aliFilters.children[i].textContent !== name)) {
      aliFilters.innerHTML = labels.map(name => `<button type="button">${name}</button>`).join('');
    }
    for (const btn of aliFilters.children) btn.setAttribute('aria-pressed', btn.textContent === aliGroup);
    return buckets.get(aliGroup) || items;
  }
  aliFilters.onclick = e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    aliGroup = btn.textContent;
    limit = pageSize;
    renderProducts();
  };
  function renderProducts() {
    const list = filterAli(all.filter(groups[group]));
    const sort = sorts[$('#sort-by').value];
    if (sort) list.sort(sort);
    results = list;
    $('#catalog-title').textContent = group === '전체' ? '전체 상품' : group;
    $('#count').textContent = number(list.length);
    $('#products').innerHTML = list.slice(0, limit).map((p,i) => card(p,'',i)).join('') || '<p class="empty">현재 이 분류에 해당하는 상품이 없습니다.</p>';
    updateMore();
    motion?.observeCards(products);
    $$('[data-filter]').forEach(el => el.setAttribute('aria-pressed', el.dataset.filter === group));
  }
  more.onclick = appendProducts;
  $('#sort-by').onchange = () => { limit = pageSize; renderProducts(); };
  function filter(name) {
    group = name;
    aliGroup = '전체';
    limit = pageSize;
    renderProducts();
    const el = $('#categories [aria-pressed=true]');
    if (el && (el.offsetLeft < el.parentElement.scrollLeft ||
        el.offsetLeft + el.offsetWidth > el.parentElement.scrollLeft + el.parentElement.clientWidth)) {
      el.parentElement.scrollLeft = el.offsetLeft - 12;
    }
  }
  $('#categories').onclick = e => {
    const btn = e.target.closest('[data-filter]');
    if (btn) {
      filter(btn.dataset.filter);
      const links = {'토스':'toss', '오늘의집':'ohou', '해외직구':'aliexpress', '네이버 특가':'naver'};
      const route = links[group];
      if (route || Object.values(links).includes(location.hash.slice(1))) {
        history.replaceState(history.state, '', '#' + (route || 'catalog'));
      }
    }
  };

  // Retain the wishlist data format and target prices of returning visitors.
  function readSaved() {
    try {
      const rows = JSON.parse(localStorage.getItem(savedKey) || '[]');
      return new Map(rows.filter(x => x?.product_id).map(x => [String(x.product_id), x]));
    } catch { return new Map(); }
  }
  function syncSaved(write = false) {
    for (const [id, row] of saved) {
      const p = resolve(id);
      if (p && p.id !== id) {
        saved.delete(id);
        saved.set(p.id, {...row, product_id:p.id});
      }
    }
    if (write) {
      try { localStorage.setItem(savedKey, JSON.stringify([...saved.values()])); }
      catch { toast('브라우저 설정으로 이번 방문 동안만 저장됩니다.'); }
    }
    const count = $('#saved-count');
    count.hidden = !saved.size;
    count.textContent = saved.size;
    $$('[data-save]').forEach(el => el.setAttribute('aria-pressed', saved.has(el.dataset.save)));
    if (drawer.open && drawerMode === 'saved') renderDrawer();
  }
  window.addEventListener('storage', e => {
    if (!e.key || e.key === savedKey) { saved = readSaved(); syncSaved(); }
  });
  let timer;
  function toast(text) {
    const el = $('#toast');
    const parent = detail.open ? detail : drawer.open ? drawer : document.body;
    parent.append(el);
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), 2300);
  }
  function toggle(p) {
    if (saved.has(p.id)) {
      saved.delete(p.id);
      toast('찜 목록에서 삭제했습니다.');
    } else {
      saved.set(p.id, { product_id:p.id, name:p.name, current_price:p.price, target_price:null, saved_at:new Date().toISOString() });
      toast('찜 목록에 담았습니다.');
    }
    syncSaved(true);
  }
  function targetForm(p) {
    const goal = Number(saved.get(p.id)?.target_price);
    const reached = goal > 0 && safe(p) && p.price <= goal;
    const message = p.estimate ? '참고가 기준 도달' : '목표가 도달';
    return `<form class="target" data-goal="${esc(p.id)}">
      <label>${reached ? '<b>' + message + '</b>' : '목표가'} <input type="number" step="1" min="1" max="999999999" inputmode="numeric" value="${goal || ''}" placeholder="희망 가격">원</label>
      <button type="submit">저장</button></form>`;
  }
  function result(p, watch) {
    return `<article class="result">
      <button class="product" data-item="${esc(p.id)}">
        <span class="thumb">${image(p)}</span>
        <span><span class="product-title">${esc(title(p))}</span>${cost(p, false)}${condition(p)}${cardNotice(p)}</span>
      </button>${heart(p)}${watch ? targetForm(p) : ''}
    </article>`;
  }
  const clean = text => text.toLowerCase().normalize('NFC').replace(/[\s·-]/g, '');
  function renderDrawer() {
    const watch = drawerMode === 'saved';
    const query = input.value.trim();
    let rows;
    if (watch) rows = [...saved.keys()].reverse().map(resolve).filter(Boolean);
    else if (!query) rows = picks.concat(shorts.slice(0, 2)).map(resolve).filter(Boolean);
    else {
      const terms = query.split(/\s+/).map(clean);
      rows = all.filter(p => {
        const haystack = clean([p.name, title(p), p.category, p.subcategory, p.brand, storeName[p.platform], p.id].join(' '));
        return terms.every(term => haystack.includes(term));
      });
    }
    const heading = watch ? '찜한 상품 ' + rows.length + '개' : query ? '검색 결과 ' + rows.length + '개' : '추천 상품';
    const empty = watch
      ? '<strong>아직 찜한 상품이 없어요</strong>마음에 드는 상품의 하트를 눌러 보세요.<br><button class="primary" data-browse>상품 둘러보기</button>'
      : '<strong>검색 결과가 없어요</strong>다른 상품명이나 브랜드로 검색해 보세요.';
    const list = watch ? rows : rows.slice(0, searchLimit);
    $('.drawer-body').innerHTML = `<p class="results-label" role="status">${heading}</p>` +
      (rows.length ? list.map(p => result(p, watch)).join('') : `<div class="empty">${icon(watch ? 'heart' : 'search')}${empty}</div>`) +
      (rows.length > list.length ? '<button class="more" data-results>검색 결과 더 보기</button>' : '');
  }
  function openDrawer(mode, q = '') {
    drawerMode = mode;
    searchLimit = 12;
    const watch = mode === 'saved';
    $('#drawer-title').textContent = watch ? '내 찜 목록' : '상품 검색';
    $('#search-form').hidden = watch;
    input.value = q;
    renderDrawer();
    drawer.showModal();
    $('.drawer-body').scrollTop = 0;
    if (!watch) input.focus();
  }
  $('#find').onclick = () => openDrawer('search');
  $('#wishlist').onclick = () => openDrawer('saved');
  input.oninput = () => { searchLimit = 12; renderDrawer(); $('.drawer-body').scrollTop = 0; };
  $('#search-form').onsubmit = e => { e.preventDefault(); input.blur(); renderDrawer(); };
  drawer.addEventListener('submit', e => {
    const id = e.target.dataset.goal;
    if (!id || !saved.has(id)) return;
    e.preventDefault();
    const goal = e.target.querySelector('input').valueAsNumber;
    saved.get(id).target_price = goal || null;
    toast(goal ? '목표가를 저장했습니다.' : '목표가를 해제했습니다.');
    syncSaved(true);
  });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !e.ctrlKey && !e.altKey && !e.metaKey && !detail.open && !drawer.open) {
      e.preventDefault();
      openDrawer('search');
    }
  });

  function openDetail(p) {
    const store = storeName[p.platform];
    const date = time(p.checkedAt);
    const facts = [
      ['최근 하락액', p.drop ? won(p.drop) : ''],
      ['직전 확인가', p.previous && p.price !== p.previous ? won(p.previous) : ''],
      ['기록 최저가', p.lowest && !p.stale ? won(p.lowest) : ''],
      ['단위 가격', p.unit], ['배송', p.shipping], ['참고가 출처', p.source],
      [p.estimate ? '참고가 기준일' : '가격 확인', date],
      ['특가 종료', p.expiresAt && !p.expired ? time(p.expiresAt) + ' KST' : '']
    ].filter(([, value]) => value);
    const notice = partnerNotice(p.platform);
    const warning = p.suspect ? '가격 변동이 커서 판매처에서 최종 가격을 확인해야 합니다.' : p.priceNote;
    const purchase = p.url ? `<a class="primary" target="_blank" rel="noopener sponsored nofollow" data-cr-click="1" data-cr-platform="${p.platform}" href="${esc(p.url)}">${store}에서 보기 ${icon('external')}</a>` : '';
    document.body.append($('#toast'));
    detail.innerHTML = `<button class="icon-btn dialog-close" data-close aria-label="상품 상세 닫기" autofocus>${icon('close')}</button>
      <div class="detail-scroll">
        <div class="detail-art">${image(p, true)}</div>
        <div class="detail-info">
          <div class="card-info">${store} ${rating(p)}</div>
          <h2 id="detail-title">${esc(p.name)}</h2>
          ${cost(p)}
          ${warning ? '<p class="warning">' + esc(warning) + '</p>' : ''}
          <p class="description">${esc(p.description)}</p>
          <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          <p class="notice">${esc(notice)}</p>
        </div>
      </div>
      <div class="actions">${heart(p)}<button id="share" aria-label="상품 링크 복사" data-link="${esc(p.id)}">${icon('link')}</button>${purchase}</div>`;
    if (!detail.open) {
      detail.showModal();
      motion?.details(detail);
    }
    detail.scrollTop = 0;
    $('.detail-scroll').scrollTop = 0;
  }
  function currentItem() {
    return new URL(location.href).searchParams.get('item') || location.hash.match(/^#item-([\w-]+)$/)?.[1];
  }
  function closeDetail() {
    if (history.state?.product) { history.back(); return; }
    const url = new URL(location.href);
    url.searchParams.delete('item');
    if (url.hash.startsWith('#item-')) url.hash = '';
    history.replaceState(null, '', url);
    detail.close();
  }
  function showProduct(p) {
    const url = new URL(location.href);
    url.searchParams.set('item', p.id);
    history.pushState({product:true}, '', url);
    openDetail(p);
  }
  function followLink() {
    const id = currentItem();
    if (id && resolve(id)) openDetail(resolve(id));
    else if (detail.open) detail.close();
    else if (id) toast('지금은 이 상품의 정보를 확인할 수 없습니다.');
  }
  detail.oncancel = e => { e.preventDefault(); closeDetail(); };
  window.addEventListener('popstate', followLink);
  for (const dialog of [detail, drawer]) {
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        if (dialog === detail) closeDetail(); else drawer.close();
      }
    });
    dialog.addEventListener('close', () => {
      if (dialog.contains($('#toast'))) {
        $('#toast').classList.remove('show');
        document.body.append($('#toast'));
      }
    });
  }
  document.addEventListener('click', async e => {
    const btn = e.target.closest('button,[data-item]');
    if (!btn) return;
    if (btn.hasAttribute('data-close')) {
      if (btn.closest('dialog') === detail) closeDetail(); else drawer.close();
    } else if (btn.hasAttribute('data-browse')) {
      drawer.close();
      location.hash = 'catalog';
    } else if (btn.hasAttribute('data-results')) {
      searchLimit += pageSize;
      renderDrawer();
    } else if (btn.dataset.save) {
      motion?.favorite(btn, !saved.has(btn.dataset.save));
      toggle(resolve(btn.dataset.save));
    }
    else if (btn.dataset.item) showProduct(resolve(btn.dataset.item));
    else if (btn.dataset.link) {
      const url = 'https://cheojeogadang.kr/?item=' + encodeURIComponent(btn.dataset.link);
      try { await navigator.clipboard.writeText(url); toast('상품 링크를 복사했습니다.'); }
      catch { window.prompt('상품 링크를 복사하세요.', url); }
    }
  });

  // Old section URLs are still in use in guides and shared bookmarks.
  function sectionLink() {
    const hash = location.hash.slice(1);
    const categories = {toss:'토스', ohou:'오늘의집', naver:'네이버 특가', essentials:'생필품', aliexpress:'해외직구', 'catalog/highticket':'디지털·가전',
      'high-ticket':'디지털·가전', 'catalog/niche':'육아·반려', 'all':'전체', 'compare':'전체', 'expanded':'전체'};
    Object.assign(categories, {naverDeals:'네이버 특가', 'catalog/naver':'네이버 특가', 'catalog/pet':'육아·반려',
      'catalog/baby':'육아·반려','catalog/health':'뷰티·건강','catalog/kitchen':'주방·리빙',
      'catalog/winter':'생필품','catalog/pool':'전체','catalog/all':'전체',niche:'육아·반려',recent:'가격 하락'});
    const old = {top:'home',why:'guide',v5Preview:'picks',v5GuideTrust:'guide',top10:'picks',today:'picks',guides:'guide',v5Shorts:'shorts'};
    if (Object.hasOwn(categories, hash)) {
      const target = categories[hash];
      filter($('[data-filter="' + target + '"]') ? target : '전체');
    }
    const id = Object.hasOwn(categories,hash) ? 'catalog' : Object.hasOwn(old,hash) ? old[hash] : hash;
    if (id && !currentItem()) document.getElementById(id)?.scrollIntoView({behavior:'instant'});
  }
  window.addEventListener('hashchange', () => {
    if (currentItem()) followLink();
    else if (!['picks','shorts','catalog','guide','home','faq'].includes(location.hash.slice(1))) sectionLink();
  });
  const links = $$('.navbar nav a');
  let currentNav;
  function highlight() {
    const active = links.filter(a => $(a.hash).getBoundingClientRect().top <= $('#header').offsetHeight + 100).pop() || links[0];
    if (currentNav === active) return;
    currentNav = active;
    motion?.moveIndicator(active);
    for (const a of links) {
      if (a === active) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
  }
  window.addEventListener('scroll', highlight, {passive:true});
  let expiryTimer;
  async function refresh(cached = false) {
    if (fetching && !cached) return;
    if (!cached) fetching = true;
    try {
      const {updatedAt, items, flashIds = []} = await window.loadCatalog({cached});
      const revision = JSON.stringify([updatedAt, items, flashIds]);
      if (!cached) $('#loading-error').hidden = true;
      clearTimeout(expiryTimer);
      const ends = items.filter(p => p.expiresAt && !p.expired).map(p => p.expiresAt);
      if (ends.length) {
        const delay = Math.min(...ends) - Date.now();
        expiryTimer = setTimeout(() => refresh(true), Math.max(0, Math.min(delay, 2147483647)));
      }
      const delayed = Date.now() - Date.parse(updatedAt) > 30 * 60000;
      $('.update').classList.toggle('delayed', delayed);
      $('#delay-note').hidden = !delayed;
      if (revision === updated) return;
      const first = !all.length;
      index = new Map();
      for (const p of items) {
        index.set(p.id,p);
        if (p.alias) index.set(p.alias,p);
      }
      all = sorted(recommended.filter(id => eligible(resolve(id))), items).sort((a,b) => {
        const order = p => p.platform === 'ali' ? 3 : !eligible(p) ? 2 : 0;
        return order(a) - order(b);
      });
      $$('[data-updated-at]').forEach(t => { t.dateTime = updatedAt; t.textContent = time(updatedAt); });
      $('.update').hidden = false;
      renderAisles();
      renderFlash(flashIds);
      renderHero(slide);
      const featured = sorted(picks, all).filter(eligible).slice(0,3);
      $('#top3').innerHTML = featured.map((p,i) => card(p,'pick',i)).join('');
      $('#top3').setAttribute('aria-busy','false');
      rail.innerHTML = shorts.map(resolve).filter(Boolean).map(p => card(p,'short')).join('');
      motion?.observeCards($('#top3'));
      motion?.observeCards(rail);
      updateRail();
      renderProducts();
      syncSaved();
      if (first) {
        followLink();
        const q = new URL(location.href).searchParams.get('q');
        if (!currentItem() && q) openDrawer('search', q.slice(0,100));
        sectionLink();
      } else {
        if (drawer.open && drawerMode === 'search') renderDrawer();
        if (detail.open) followLink();
      }
      highlight();
      updated = revision;
    } catch (err) {
      $('#loading-error').hidden = false;
      console.warn(err);
    } finally { if (!cached) fetching = false; }
  }
  $('#retry').onclick = () => refresh();
  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, 300000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
