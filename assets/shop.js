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
  // Only the editorial copy is fixed. Prices, eligibility and links come from the active feed.
  const dailyPicks = new Map([
    ['143624', ['일리 캡슐커피', '아라비카 콜롬비아 · 21개입']],
    ['6726839965', ['코멧 절수 샤워기', '3단 수압 조절 · 실버 헤드']],
    ['8174374237', ['백산수 생수', '라벨 없는 생수 묶음']],
    ['4947594003', ['필립스 보풀제거기', '니트와 겨울옷 손질에']],
    ['1541104559', ['홈플래닛 주방저울', '스테인리스 디지털 저울 · 1kg']],
    ['9670451408', ['코멧 손난로', '포켓형 핫팩 · 100g']]
  ]);
  let slides = [];
  const picks = ['9024163013', '7305768602', '8847516888'];
  // A new episode must not shift the display name of any earlier product.
  const shortTitles = new Map([
    ['12376943885', '린클 이지 음식물처리기'],
    ['10408470157', '풀리오 종아리 마사지기 V3'],
    ['9047643870', '홈리아 더스트제로 H9'],
    ['8481268931', '케어팟 가열식 가습기 X50V'],
    ['324788226', '홈플래닛 초음파 가습기 4L'],
    ['9734456513', '한경희 스텐 초음파 가습기'],
    ['1005010706514997', '5-in-1 무선 스피커'],
    ['1005004175441565', '반려동물 털 제거 브러시']
  ]);
  const shorts = [...shortTitles.keys()];
  function shortVideo(p) {
    if (p.id !== '12376943885' || p.platform !== 'naver' || !/린클\s*이지.*음식물처리기/.test(p.name)) return '';
    return `<a class="short-video" href="https://youtube.com/shorts/N15KckrB1H8" target="_blank" rel="noopener noreferrer"
      aria-label="유튜브 쇼츠 15호 · 린클 이지 음식물처리기 영상 보기 (새 창)">
      <svg viewBox="0 0 24 18" width="18" height="14" aria-hidden="true"><rect y="1" width="24" height="16" rx="5" fill="#ed133b"/><path d="M10 5v8l6-4z" fill="white"/></svg>15호 보기</a>`;
  }
  const recommended = ['9360875400', '12286413318', '6107820903', '13746026729', '9156454963', '7579354307',
    '13753699552', '12574486748', '9470477103', '7390432447', '8514792794', '7492618248'];
  const titles = new Map([
    ['7776776856','젠하이저 모멘텀 4'], ['7390432447','다이슨 빅+콰이엇'],
    ['8969254784','필립스 2200 시리즈'], ['9616110980','레드미 워치 6'],
    ['8987334168','몽비오스 휴대용 가스버너'], ['9136778714','시나모롤 소프트니트 장갑'],
    ['9157959912','신지모루 100W C타입 충전 케이블'], ['9779546993','앙피앙 주니어 기모 바지 1+1'],
    [picks[0], '애플 에어팟 프로 3 USB-C'], [picks[1], '드롱기 마그니피카 에보 커피머신'],
    [picks[2], '삼성 갤럭시 워치 8'], ...shortTitles,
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
    '가격 하락': p => recentPrice(p) && fall(p) > 0,
    '디지털·가전': p => /디지털|가전|가젯|컴퓨터|전기|워치|조명|난방|가습/.test(p.category),
    '주방·리빙': p => /주방|욕실|리빙|살림|수납|가구|생활|커피|세탁|침구/.test(p.category + p.subcategory),
    '생필품': p => /생필품|세제|화장지|생활용품|샴푸|물티슈|티슈|생수|치약|치솔|칫솔/.test(p.category + p.name),
    '뷰티·건강': p => /건강|화장품|뷰티|헬스|스포츠|마사지/.test(p.category + p.subcategory),
    '육아·반려': p => /육아|출산|반려|기저귀|유아|강아지|고양이/.test(p.category + p.subcategory),
    '네이버 특가': p => p.platform === 'naver',
    '식품·음료·과자': p => foodTest(p),
    '쿠팡': p => p.platform === 'coupang',
    '해외직구': p => p.platform === 'ali',
    '토스': p => p.platform === 'toss',
    '오늘의집': p => p.platform === 'ohou',
    '클룩': p => p.platform === 'klook'
  };
  const sorts = {
    price: (a, b) => (a.price || Infinity) - (b.price || Infinity),
    unit: (a, b) => a.unitPrice - b.unitPrice || a.price - b.price,
    rating: (a, b) => b.rating - a.rating || b.reviews - a.reviews,
    discount: (a, b) => (safe(b) ? b.discount : 0) - (safe(a) ? a.discount : 0),
    reviews: (a, b) => b.reviews - a.reviews
  };
  let all = [], index = new Map(), group = '전체', limit = pageSize, slide = 0;
  let dealCounts = {active_deals: 0, expired_deals: 0};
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
    const amount = p.price ? number(p.price) + '<small>원</small>' : p.estimate ? '토스 앱에서 확인' : '가격 확인';
    const ref = discount && withRef ? `<del aria-label="참고가 ${won(p.reference)}">${won(p.reference)}</del>` : '';
    const hint = p.estimate && p.price ? '<span class="estimate">참고가</span>' : '';
    return `<span class="cost">${hint}${rate}<span>${amount}</span>${ref}</span>`;
  }
  function condition(p) {
    if (p.expired) return '<span class="condition">특가 종료 · 판매처에서 확인</span>';
    if (p.estimate && !p.suspect && !p.stale) return '';
    if (p.platform === 'coupang' && safe(p) && !today(p) && sourceLabel(p)) {
      return '<span class="condition">' + sourceLabel(p) + ' 가격 기준</span>';
    }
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
    const reviews = p.reviews ? `<span>리뷰 ${number(p.reviews)}${p.reviewsCapped ? '+' : ''}</span>` : '';
    return `<span class="rating" aria-label="평점 ${p.rating}점${p.reviews ? `, 리뷰 ${number(p.reviews)}건${p.reviewsCapped ? ' 이상' : ''}` : ''}">${icon('star')}${Number.isInteger(p.rating) ? p.rating.toFixed(1) : p.rating} ${reviews}</span>`;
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
  // Compare calendar dates in Korea, independently of the visitor's time zone.
  function dayOf(value) {
    if (!value) return '';
    const parsed = String(value).match(/^(\d{4})[.-]\s*(\d{1,2})[.-]\s*(\d{1,2})\.?$/);
    if (parsed) return parsed[1] + '-' + pad(+parsed[2]) + '-' + pad(+parsed[3]);
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? new Date(ms + 32400000).toISOString().slice(0,10) : '';
  }
  const foodName = '식품·음료·과자';
  const foodTest = p => !!p.foodGroup || /^(식품|음료|간식|가공식품|신선식품|푸드|커피·차)/.test(p.category.trim()) ||
    (/생필품/.test(p.category) && /생수/.test(p.name));
  function sourceDay(p) {
    const partial = String(p.priceDate).match(/^(\d{1,2})월\s*(\d{1,2})일$/);
    const checked = dayOf(p.checkedAt);
    if (!partial || !checked) return dayOf(p.priceDate || p.checkedAt);
    const suffix = '-' + pad(+partial[1]) + '-' + pad(+partial[2]);
    const year = +checked.slice(0,4);
    return (year + suffix > checked ? year - 1 : year) + suffix;
  }
  const today = p => sourceDay(p) === dayOf(Date.now());
  const recentPrice = p => {
    const day = sourceDay(p);
    return day && day >= dayOf(Date.now() - 86400000) && day <= dayOf(Date.now());
  };
  const sourceLabel = p => sourceDay(p).slice(5).replace('-', '.');
  const saving = p => safe(p) && p.savings ? p.savings : 0;
  const summary = p => saving(p)
    ? `<span class="saving"><span>${p.referenceType} 대비</span> <strong>${won(p.savings)}</strong> 저렴</span>` : '';
  // Keep package costs separate from weight/volume and from the seller's reference price.
  const perPiece = p => p.eachPrice && p.packCount > 1 ? p.eachUnit + '당 ' + won(p.eachPrice) : '';
  const fall = p => safe(p) && p.previous > p.price ? p.previous - p.price : 0;
  const byFall = (a,b) => fall(b) - fall(a) || sorts.reviews(a,b) || a.price - b.price;
  function buyerNote(p) {
    if (p.affiliateTarget === 'search') return '검색 결과에서 같은 옵션을 골라야 해요.';
    if (!p.price || p.expired || p.stale || p.suspect) return '';
    if (p.packCount >= 12) return number(p.packCount) + p.eachUnit + ' 묶음이라 보관 공간이 필요해요.';
    const checks = [
      [/캡슐커피|커피캡슐/, '사용 중인 머신과 호환되는지 확인하세요.'],
      [/화장지|두루마리/, '같은 롤 수라도 길이와 겹수가 달라요.'],
      [/물티슈/, '한 팩의 매수와 시트 두께를 확인하세요.'],
      [/제습기|가습기/, '물통을 분리하고 씻을 공간이 필요해요.'],
      [/청소기|음식물처리기/, '필터 등 소모품 비용이 추가될 수 있어요.'],
      [/온풍기|히터|전기요/, '사용 시간에 따라 전기료가 달라져요.'],
      [/세제|섬유유연제/, '농도에 따라 한 번에 쓰는 양이 달라요.'],
      [/생수|두유|탄산수|콜라|주스|라면|사이다|이온음료/, '묶음 수량과 배송비를 함께 확인하세요.'],
      [/갤럭시|아이폰|아이패드|노트북/, '모델과 세부 옵션에 따라 가격이 달라요.']
    ];
    return checks.find(([pattern]) => pattern.test(p.name))?.[1] || '';
  }
  function usage(p) {
    const scenes = [
      [/캡슐커피|커피캡슐/, '아침마다 한 잔씩 내린다면 캡슐 한 개 가격을 비교해 보세요.'],
      [/탄산음료|탄산수|이온음료|콜라|사이다/, '외출할 때 한 개씩 챙긴다면 낱개 가격과 마실 양을 함께 보세요.'],
      [/생수|삼다수|탐사수/, '집에서 마실 물은 100ml당 가격을, 들고 다닐 물은 병 크기를 먼저 보세요.'],
      [/물티슈/, '집과 차에 나눠 두려면 한 팩의 크기와 전체 팩 수가 중요해요.'],
      [/온풍기|히터/, '책상 밑에 둘 때는 제품 크기와 발을 둘 공간을 함께 재 보세요.'],
      [/가습기/, '침실에서 매일 쓴다면 세척 방식과 물을 채우는 동선을 먼저 살펴보세요.'],
      [/청소기/, '매일 짧게 청소한다면 꺼내기 쉬운 곳에 거치할 수 있는지 살펴보세요.']
    ];
    return scenes.find(([pattern]) => pattern.test(p.name))?.[1] || '';
  }
  function buyingInfo(p, detailView = false) {
    const unit = p.unit ? `<strong class="unit-price">${esc(p.unit)}</strong>` : '';
    const piece = perPiece(p);
    const each = piece && p.unitKey !== p.eachUnit ? `<span class="piece-price">${esc(piece)}</span>` : '';
    const savings = !detailView && fall(p) && recentPrice(p)
      ? `<span class="saving">직전가보다 <strong>${won(fall(p))}</strong> 하락</span>` : summary(p);
    const verified = !detailView && p.platform === 'coupang' && recentPrice(p) && p.checkedAt
      ? `<span class="verified-at">${sourceLabel(p)} ${time(p.checkedAt).slice(-5)} 확인</span>` : '';
    return unit || each || savings || verified
      ? `<span class="buying-info">${verified}${unit}${each}${savings}</span>` : '';
  }

  function badge(p) {
    if (p.expired) return '<span class="price-badge ended">특가 종료</span>';
    if (!safe(p) || p.estimate) return '';
    let label, tone;
    if (p.recordLow) {
      label = '기록 최저가';
      tone = 'lowest';
    } else if (p.discount && saving(p)) {
      label = (today(p) ? '오늘 ' : '') + '−' + p.discount + '%';
      tone = 'discount';
    }
    return label ? `<span class="price-badge ${tone}">${label}</span>` : '';
  }

  const comparable = p => safe(p) && p.lowest && p.highest > p.lowest && p.price >= p.lowest && p.price <= p.highest;
  // Compare the same item against two different baselines. The last price
  // change in the collector can predate the previous observation.
  function priceContext(p) {
    if (!safe(p) || p.estimate) return '';
    const rows = [];
    const recent = recentPrice(p);
    if (recent && p.previous && p.previous !== p.price) {
      const delta = p.price - p.previous;
      rows.push(['직전 확인가', p.previous, won(Math.abs(delta)) + (delta < 0 ? ' 하락' : ' 상승'), delta < 0]);
    }
    if (comparable(p)) {
      const gap = p.price - p.lowest;
      const note = !recent ? '추적 기간 기준' : gap ? won(gap) + ' 높아요' :
        p.recordLow ? '현재가가 기록 최저가예요' : '확인가와 같아요';
      rows.push(['기록 최저가', p.lowest, note, recent && !gap]);
    }
    if (!rows.length) return '';
    return `<div class="price-context" role="group" aria-label="확인한 상품가 비교">
      ${rows.map(([label,amount,difference,positive]) =>
        `<div><span>${label} <b>${won(amount)}</b></span><strong class="${positive ? 'lower' : ''}">${difference}</strong></div>`).join('')}
    </div>`;
  }
  function buyText(p) {
    const store = storeName[p.platform];
    if (p.affiliateTarget === 'search') return '쿠팡 검색 결과 보기';
    if (!p.price || p.expired || p.suspect || p.stale) return store + '에서 가격 확인';
    if (p.estimate) return '토스 앱에서 가격 확인';
    if (p.platform === 'coupang' && !recentPrice(p)) return store + '에서 가격 확인';
    if (p.priceNote && /쿠폰|신규\s*회원|옵션|조건|Ad Center/.test(p.priceNote)) return store + ' 혜택 확인';
    const amount = saving(p);
    if (amount) return won(amount) + ' 절약 · ' + store + '에서 보기';
    return store + '에서 보기';
  }
  function trust(p) {
    const text = p.affiliateTarget === 'search' ? '검색 결과에서 상품과 옵션을 확인하세요' :
      p.shipping ? esc(p.shipping) + ' · 최종가 확인' : '배송비·쿠폰은 판매처에서 확인';
    return `<span class="buy-trust">${text}</span>`;
  }
  function purchaseLink(p, css) {
    if (!p.url) return '';
    const text = buyText(p);
    const placement = css === 'primary' ? 'detail' : 'card';
    return `<a class="${css}" href="${esc(p.url)}" target="_blank" rel="noopener sponsored nofollow"
      data-cr-click="1" data-cr-platform="${p.platform}" data-cr-placement="${placement}" aria-label="${esc(title(p))} · ${text}">
      <span>${text}</span>${icon('external')}</a>`;
  }

  /* 상세 창에서 같은 분류의 검증 최저가와 테마 랜딩으로 이어지는 동선 (쇼츠 직결 랜딩 포함). */
  function relatedDeals(p) {
    if (!eligible(p) || p.platform !== 'coupang') return '';
    const pool = all.filter(x => x.id !== p.id && eligible(x) && x.platform === 'coupang' &&
      x.affiliateTarget === 'product' && !x.priceNote && recentPrice(x));
    const sameCat = pool.filter(x => x.category && x.category === p.category);
    const rank = (a, b) => Number(b.recordLow) - Number(a.recordLow) || (b.discount || 0) - (a.discount || 0) ||
      a.price - b.price;
    const same = sameCat.length >= 2;
    const picks = (same ? sameCat : pool.filter(x => x.recordLow)).sort(rank).slice(0, 3);
    if (!picks.length) return '';
    return `<div class="detail-related" aria-label="함께 보면 좋은 최저가">
      <p class="dr-head">${same ? '같은 분류 최저가' : '오늘 기록 최저가'} ${picks.length}종</p>
      <ul>${picks.map(x => `<li><a href="?item=${esc(x.id)}&amp;ref=related">${esc(title(x))} · ${won(x.price)}${x.recordLow ? ' · 기록 최저가' : ''}</a></li>`).join('')}</ul>
      <p class="dr-links"><a href="/deals/today-biggest-drops/">오늘 하락 TOP 20 보기 →</a><a href="/deals/">테마별 최저가 전체 →</a></p>
    </div>`;
  }

  const staples = [
    ['9396277466','토레타 48개', /토레타.*340ml.*48개/i],
    ['9775933350','햇반 잡곡밥 16개', /햇반.*16개/],
    ['9468023817','해피홈 캡슐세제 50개', /해피홈.*캡슐세제.*50개/],
    ['8087630748','환타 오렌지 24개', /환타.*오렌지.*24개/],
    ['7123842679','마마 똠냠라면 30개', /마마.*라면.*30개/],
    ['6945178392','샘표 찹쌀통팥죽 4개', /샘표.*팥죽.*4개/]
  ];
  // The editorial order is fixed, but an item must still qualify on every refresh.
  function dailyOffers() {
    const pool = all.filter(p => p.platform === 'coupang' && p.affiliateTarget === 'product' &&
      eligible(p) && !p.priceNote && recentPrice(p) && p.price >= 10000 && p.price < 30000 &&
      p.previous >= p.price && p.packCount > 1 && p.eachPrice);
    const curated = staples.flatMap(([id, label, match]) => {
      const p = pool.find(row => row.id === id && match.test(row.name));
      return p ? [{p, label}] : [];
    });
    const extra = pool.filter(p => (foodTest(p) || /세제|화장지|물티슈|샴푸|치약/.test(p.name)) &&
      !curated.some(x => x.p === p)).sort((a,b) => Number(b.recordLow) - Number(a.recordLow) || sorts.price(a,b));
    return curated.concat(extra.map(p => ({p,label:title(p)}))).slice(0,3);
  }
  let showRecords = false;
  let ranked = [], rankedToday = false;
  function rankDrops(delayed) {
    const pool = all.filter(p => eligible(p) && p.platform === 'coupang' &&
      p.affiliateTarget === 'product' && !p.priceNote && !p.estimate && recentPrice(p) &&
      Date.parse(p.checkedAt) <= Date.now() && fall(p) > 0).sort(byFall);
    const current = delayed ? [] : pool.filter(p => today(p) && dayOf(p.checkedAt) === dayOf(Date.now()));
    rankedToday = current.length > 0;
    ranked = (rankedToday ? current : pool).slice(0,3);
  }
  const topImage = $('#top-image');
  topImage.onerror = () => {
    topImage.hidden = true;
    topImage.nextElementSibling.removeAttribute('hidden');
  };
  function renderTopDeal() {
    const section = $('#top-deal'), buy = $('#top-buy');
    section.hidden = !rankedToday;
    if (!rankedToday) {
      buy.removeAttribute('href');
      return;
    }
    const p = ranked[0];
    // This comparison uses the previous observation, never the seller's list price.
    const difference = fall(p);
    const pct = +(100 * difference / p.previous).toFixed(1);
    const [name, ...options] = p.name.split(/,\s+/);
    const tv = name.match(/^(.{3,32} (?:UHD|QLED|OLED|LED) TV) /i);
    $('#top-name').textContent = tv ? tv[1] : name;
    $('#top-name').title = p.name;
    $('#top-spec').textContent = options.join(' · ');
    $('#top-spec').hidden = !options.length;
    $('#top-time').textContent = '쿠팡 ' + time(p.checkedAt).slice(-5) + ' 확인';
    $('#top-time').dateTime = p.checkedAt;
    $('#top-price').textContent = won(p.price);
    $('#top-low').hidden = !p.recordLow;
    $('#top-before').textContent = won(p.previous);
    $('#top-difference').textContent = won(difference) + ' 하락' + (pct ? ' (' + pct + '%)' : '');
    const amount = saving(p);
    const topSaving = $('#top-saving');
    topSaving.hidden = !amount;
    topSaving.textContent = amount ? '참고가 ' + won(p.reference) + ' 대비 ' + won(amount) + ' 절약 (' + p.discount + '%↓)' : '';
    const unit = perPiece(p) || p.unit;
    $('#top-unit').hidden = !unit;
    $('#top-unit').textContent = unit || '';
    if (topImage.getAttribute('src') !== p.image) {
      topImage.hidden = false;
      topImage.nextElementSibling.setAttribute('hidden','');
      topImage.src = p.image;
    }
    buy.href = p.url;
    const action = amount ? won(amount) + ' 절약 · 쿠팡에서 보기' : won(p.price) + ' 쿠팡에서 보기';
    $('#top-buy span').textContent = action;
    buy.setAttribute('aria-label', p.name + ' · ' + action + ' (새 창)');
    $('#top-more span').textContent = ranked.length > 1 ? '오늘 가격 하락 TOP ' + ranked.length + ' 보기' : '가격이 내린 상품 더 보기';
    $('#top-more').href = ranked.length > 1 ? '#drop-rank' : '#drops';
  }
  $('#rank-switch').onclick = () => {
    showRecords = !showRecords;
    if (!showRecords && location.hash === '#drop-rank') history.replaceState(history.state, '', '#picks');
    renderRanks();
  };
  function renderRanks() {
    $('#watch-count').textContent = number(all.filter(p => p.platform === 'coupang').length);
    $('#drop-count').textContent = number(all.filter(groups['가격 하락']).length);
    $('#guarded').textContent = number(all.filter(p => p.suspect).length);
    $('#low-count').textContent = number(all.filter(groups['기록 최저가']).length);
    const measured = all.filter(p => p.platform === 'coupang').map(p => Date.parse(p.checkedAt)).filter(Number.isFinite);
    const last = measured.length ? Math.max(...measured) : null;
    $('#last-check').textContent = last ? (dayOf(last) === dayOf(Date.now()) ? time(last).slice(-5) : time(last)) : '대기 중';
    if (last) $('#last-check').dateTime = new Date(last).toISOString();
    const daily = dailyOffers();
    $('#top3').hidden = !daily.length && !ranked.length;
    const records = (showRecords && ranked.length > 0) || !daily.length;
    const count = records ? ranked.length : daily.length;
    $('#rank-title').innerHTML = records ? '가격 하락' + (count ? ` <em>TOP ${count}</em>` : '')
      : `장보기 추천 <em>${count}선</em>`;
    $('#rank-basis').textContent = records ? (count ? (rankedToday ? '오늘 확인한 쿠팡 상품' : '쿠팡 상품 직행') + ' · 직전 확인가 대비 하락액순' : '현재 조건에 맞는 상품이 없어요.')
      : '1~2만원대 묶음 상품 · 낱개 가격으로 비교하세요';
    $('#rank-switch').hidden = !daily.length || !ranked.length;
    $('#rank-switch').innerHTML = (records ? `장보기 추천 ${daily.length}선` : `가격 하락 TOP ${ranked.length}`) + icon('right');
    $('#daily-top').hidden = $('.rank-trust').hidden = records;
    $('#record-top').hidden = $('.all-lows').hidden = !records || !ranked.length;
    const top = records ? ranked.map(p => ({p, label:title(p)})) : daily;
    const panel = records ? $('#record-top') : $('#daily-top');
    (records ? $('#daily-top') : $('#record-top')).replaceChildren();
    panel.innerHTML = top.map(({p,label},i) => {
      const benefit = records ? won(fall(p)) + ' 하락' : perPiece(p);
      return `<article class="card rank-item">
        <button class="product" data-item="${esc(p.id)}" aria-label="${esc(p.name)} 상세 보기" aria-haspopup="dialog">
          <span class="thumb">${image(p,true)}${records ? `<span class="rank">${i+1}</span>` : ''}</span>
          <span class="rank-info">
            <span class="product-title">${esc(label)}</span>
            <span class="cost"><span>${number(p.price)}<small>원</small></span></span>
            ${benefit ? `<span class="rank-drop">${esc(benefit)}</span>` : ''}
          </span>
        </button>
        <a class="rank-buy" href="${esc(p.url)}" target="_blank" rel="noopener sponsored nofollow"
          data-cr-click="1" data-cr-platform="coupang" data-cr-placement="rank_top3" aria-label="${esc(p.name)} 쿠팡에서 보기">쿠팡 보기 ${icon('external')}</a>
      </article>`;
    }).join('');
    $('#top3').setAttribute('aria-busy','false');
    motion?.observeCards($('#top3'));
  }

  function card(p, type = '', i = 0) {
    const short = type === 'short';
    const showLow = comparable(p) && p.price > p.lowest;
    const comparison = showLow ? `<span class="low-compare">${recentPrice(p)
      ? '기록 최저가보다 ' + won(p.price - p.lowest) + ' 높음' : '기록 최저가 ' + won(p.lowest)}</span>` : '';
    const caution = buyerNote(p);
    const contained = short && p.platform === 'coupang';
    const scene = p.platform === 'naver' && !['12286413318','12574486748','13746026729'].includes(p.id);
    return `<article class="card shop-card">
      <button class="product" aria-haspopup="dialog" data-item="${esc(p.id)}">
        <span class="thumb ${contained ? 'contained' : scene ? 'scene' : ''}">
          ${image(p, short || i < pageSize)}${short && !p.recordLow ? '' : badge(p)}
        </span>
        <span class="card-info">${storeName[p.platform]} ${rating(p)}</span>
        <span class="product-title">${esc(title(p))}</span>
        ${cost(p, !short)}${buyingInfo(p)}${comparison}${condition(p)}
        ${caution ? `<span class="buyer-note">${esc(caution)}</span>` : ''}
      </button>
      ${short ? shortVideo(p) : heart(p)}
      ${purchaseLink(p,'card-buy')}
      ${p.url ? trust(p) + cardNotice(p) : ''}
    </article>`;
  }
  function selectOffers() {
    const everyday = p => foodTest(p) || groups['생필품'](p) || groups['주방·리빙'](p);
    const candidates = all.filter(p => p.platform === 'coupang' && p.affiliateTarget !== 'search' && eligible(p) &&
      p.price < 10000 && recentPrice(p) && !p.priceNote && (dailyPicks.has(p.id) || everyday(p)));
    const curated = [...dailyPicks.keys()];
    const priority = p => curated.includes(p.id) ? curated.indexOf(p.id) : curated.length;
    return candidates.sort((a,b) => Number(b.recordLow) - Number(a.recordLow) ||
      priority(a) - priority(b) || Number(today(b)) - Number(today(a)) ||
      b.reviews - a.reviews || a.price - b.price).slice(0,4);
  }
  const heroPhoto = $('#feature-img');
  heroPhoto.onerror = () => {
    heroPhoto.hidden = true;
    $('#feature-placeholder').removeAttribute('hidden');
  };
  function renderHero(pos, direction = 0) {
    $('.feature').hidden = !slides.length;
    if (!slides.length) return;
    if (direction) motion?.depart(direction);
    slide = (pos + slides.length) % slides.length;
    const p = slides[slide], id = p.id;
    const [name, subtitle] = dailyPicks.get(id) || [title(p), p.category];
    $('.feature').dataset.slide = slide;
    $('#feature-title').textContent = name;
    $('#feature-label').textContent = '1만원 미만';
    $('#feature-sub').textContent = perPiece(p) ? p.packCount + p.eachUnit + ' 묶음 · ' + perPiece(p) : subtitle;
    $('#feature-price').innerHTML = `<span class="cost"><span>${number(p.price)}<small>원</small></span>
      ${p.recordLow ? '<span class="record">기록 최저가</span>' : ''}</span>` +
      (saving(p) ? `<span class="saving">참고가 대비 <strong>${won(saving(p))}</strong> 절약</span>` : '');
    $('.hero-trust').innerHTML = rating(p) + '<span>' + (sourceLabel(p) ? sourceLabel(p) + ' 가격 기준' : '판매처에서 최종가 확인') + '</span>';
    heroPhoto.hidden = false;
    $('#feature-placeholder').setAttribute('hidden','');
    heroPhoto.src = p.image;
    $('#feature-btn').href = p.url;
    $('#feature-btn').dataset.crPlatform = p.platform;
    $('#feature-btn').dataset.crPlacement = 'hero';
    $('#feature-btn').innerHTML = `${buyText(p)} ${icon('external')}`;
    $('#feature-btn').setAttribute('aria-label', p.name + ' · ' + buyText(p));
    $('#feature-info').disabled = false;
    $('#feature-info').dataset.item = id;
    $('.feature-art').dataset.item = id;
    $('.pager').hidden = slides.length < 2;
    $('#current').textContent = pad(slide + 1);
    $('#total').textContent = pad(slides.length);
    motion?.arrive(direction, slides.length, () => changeSlide(1));
    if (slides.length > 1) {
      const preload = new Image();
      preload.referrerPolicy = 'no-referrer';
      preload.src = slides[(slide+1) % slides.length].image;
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
  function showAllShorts(expanded) {
    rail.classList.toggle('expanded', expanded);
    $('#short-view').setAttribute('aria-expanded', String(expanded));
    $('#short-view').textContent = expanded ? '한 줄 보기' : '모두 보기';
    updateRail();
  }
  $('#short-view').onclick = () => showAllShorts(!rail.classList.contains('expanded'));
  function renderFlash(ids) {
    const offers = ids.map(resolve).filter(p => safe(p) && p.url && (p.platform !== 'coupang' || today(p)));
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
    if (!visible.includes(group) && !comparisons.has(group)) group = '전체';
    const stores = ['쿠팡','네이버 특가','토스','오늘의집','해외직구','클룩'].filter(name => visible.includes(name));
    const shopLabels = {'네이버 특가':'네이버', '해외직구':'알리'};
    $('#category-tabs').innerHTML = visible.filter(name => !stores.includes(name))
      .map(name => `<button data-filter="${name}">${name}</button>`).join('');
    // 종료된 특가는 탭 숫자에도 따로 표시해 '진행 중'처럼 보이지 않게 한다.
    $('#shop-tabs').innerHTML = stores.map(name => {
      const rows = all.filter(groups[name]);
      const ended = rows.filter(p => p.expired).length;
      return `<button data-filter="${name}" aria-label="${name} ${number(rows.length)}개${ended ? ', 종료된 특가 ' + number(ended) + '개' : ''}">${shopLabels[name] || name}<span>${number(rows.length)}${ended ? ' · 종료 ' + number(ended) : ''}</span></button>`;
    }).join('');
    $('#shop-tabs').dataset.activeDeals = String(dealCounts.active_deals);
    $('#shop-tabs').dataset.expiredDeals = String(dealCounts.expired_deals);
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
  const routes = {'가격 하락':'drops', [foodName]:'food','기록 최저가':'lows','생필품':'essentials','토스':'toss','오늘의집':'ohou','해외직구':'aliexpress','네이버 특가':'naver'};
  $('#aisles').onclick = e => {
    const btn = e.target.closest('button[data-group]');
    if (!btn) return;
    filter(btn.dataset.group);
    const route = routes[group] || 'catalog';
    if (location.hash !== '#' + route) location.hash = route;
    else $('#catalog').scrollIntoView();
  };
  $$('a[href="#catalog"]').forEach(link => link.addEventListener('click', () => filter('전체')));

  const products = $('#products'), more = $('#load-more');
  const priceFilter = $('#price-filter');
  const sortBy = $('#sort-by'), unitSelect = $('#unit-select');
  const water = p => /생수|삼다수|백산수|탐사수|심층수|아이시스|미네랄워터|먹는샘물|천년수|분유 물/.test(p.name) &&
    !/거치대|정수기|디스펜서|펌프/.test(p.name);
  const comparisons = new Map([
    ['compare-food', {title:'음료·과자', sort:'unit', test:p => foodTest(p) && !water(p) &&
      /음료|스낵|과자|식혜|우유|두유|초콜릿|간식|견과|젤리|쿠키|사이다|탄산수|주스|커피|보리차/.test(p.subcategory + ' ' + p.name) &&
      !/버터|케첩|양념|김치|깍두기|슬라임|피젯토이|피자치즈|슬라이스 치즈|우유치즈|프로틴 파우더/.test(p.name)}],
    ['compare-water', {title:'생수', sort:'price', test:water}],
    ['compare-bulk', {title:'화장지·세제', sort:'price', test:p => /화장지|두루마리|세제|휴지|키친타[올월]/.test(p.name) &&
      (/대용량|점보롤/.test(p.subcategory + p.name) || /\d+\s*L,\s*[2-9]개|\d{2,}\s*(?:롤|매|개입)/i.test(p.name)) &&
      !/휴지통|케이스|보관함|거치대|디스펜서|걸이|리필용기/.test(p.name)}],
    ['compare-winter', {title:'겨울 난방', sort:'reviews', test:p => /온풍기|히터|난로|전기[요장매담]|발열매트|온수매트|카본매트|탄소매트|난방기|컨벡터|라디에이터/.test(p.name) &&
      !/손난로|발난로|핫팩|가방|케이스|커버|차량용/.test(p.name)}]
  ]);
  let unitKey = '';
  function comparisonList(rows) {
    const scope = comparisons.get(group);
    const units = new Map();
    for (const p of rows) {
      if (p.unitKey && p.unitPrice > 0) units.set(p.unitKey, (units.get(p.unitKey) || 0) + 1);
    }
    const choices = [...units.keys()].sort((a,b) => units.get(b) - units.get(a));
    if (!units.has(unitKey)) unitKey = choices[0] || '';
    const unitOption = sortBy.querySelector('option[value="unit"]');
    unitOption.disabled = !unitKey;
    if (!unitKey && sortBy.value === 'unit') sortBy.value = 'price';
    const byUnit = sortBy.value === 'unit';
    $('#compare-tools').hidden = !scope && !byUnit;
    for (const button of $$('[data-quick-sort]')) {
      button.hidden = button.dataset.quickSort === 'unit' && !unitKey;
      button.setAttribute('aria-pressed', button.dataset.quickSort === sortBy.value);
    }
    for (const chip of $$('#compare-chips button')) {
      chip.setAttribute('aria-pressed', 'compare-' + chip.dataset.compare === group);
    }
    unitSelect.hidden = !byUnit;
    if (byUnit) {
      unitSelect.replaceChildren(...choices.map(key => new Option(
        (/^\d/.test(key) ? key : '1' + key) + '당 · ' + units.get(key) + '개', key)));
      unitSelect.value = unitKey;
    }
    const note = $('#compare-note');
    const guides = {
      'compare-food':['cola', '콜라 용량별 비교'],
      'compare-water':['water', '생수와 탄산수 비교'],
      'compare-bulk':['home', '화장지·세제 비교'],
      'compare-winter':['winter', '난방용품 고르는 법']
    };
    note.hidden = !scope && !byUnit;
    const unitLabel = unitKey && (/^\d/.test(unitKey) ? unitKey : '1' + unitKey);
    note.textContent = byUnit ? `${unitLabel}당 가격을 확인한 상품만 보여드려요.${group === 'compare-bulk' ? ' 길이·겹수와 농도도 확인하세요.' : ''}` :
      sortBy.value === 'price' ? '상품가 기준이에요. 묶음 수량과 배송비도 확인하세요.' : '';
    if (scope) {
      const [slug, label] = guides[group];
      const link = document.createElement('a');
      link.href = '/compare/' + slug + '/';
      link.textContent = label + ' →';
      if (note.textContent) note.append(' ');
      note.append(link);
    }
    return byUnit ? rows.filter(p => p.unitKey === unitKey) : rows;
  }
  $('#compare-chips').onclick = e => {
    const button = e.target.closest('[data-compare]');
    if (!button) return;
    const key = 'compare-' + button.dataset.compare;
    if (location.hash === '#' + key) sectionLink();
    else location.hash = key;
  };
  $('#compare-tools').onclick = e => {
    const button = e.target.closest('[data-quick-sort]');
    if (!button) return;
    sortBy.value = button.dataset.quickSort;
    resetResults();
  };
  unitSelect.onchange = () => { unitKey = unitSelect.value; resetResults(); };
  const catalog = $('#catalog');
  const automaticLimit = pageSize * 2;
  function startOfResults() {
    // A pinned filter can be used many screens down the previous results.
    catalog.scrollIntoView({behavior:'instant',block:'start'});
  }
  function resetResults() {
    limit = pageSize;
    renderProducts();
    revealCategory();
    startOfResults();
  }
  let results = [];
  function appendProducts(manual = false) {
    const start = products.childElementCount;
    if (start >= results.length) return;
    limit = start + pageSize;
    products.insertAdjacentHTML('beforeend', results.slice(start, limit).map((p,i) => card(p,'',i + start)).join(''));
    updateMore();
    motion?.observeCards(products, start);
    if (manual) {
      const first = products.children[start];
      first.querySelector('.product').focus({preventScroll:true});
      const top = first.getBoundingClientRect().top;
      if (top > innerHeight * .65 || top < $('#catalog-tools').getBoundingClientRect().bottom) {
        first.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
  }
  function updateMore() {
    const total = results.length, shown = Math.min(total,limit);
    const next = Math.min(pageSize, total - shown);
    $('#catalog-progress').hidden = total <= pageSize;
    $('#shown').innerHTML = `전체 ${number(total)}개 중 <strong>${number(shown)}개</strong> 표시`;
    $('#browse-progress').max = total || 1;
    $('#browse-progress').value = shown;
    more.hidden = !next;
    if (next) more.innerHTML = `상품 ${next}개 더 보기 ${icon('down')}`;
  }
  // The first approach adds one batch. Further batches require a deliberate click.
  // Never extend the grid while navigating directly to a section below it.
  let navigatingPastList = ['#guide','#faq'].includes(location.hash);
  // IntersectionObserver may fire *after* scrollend on an anchor jump.
  // Resume on the next user gesture instead of treating that jump as browsing.
  for (const link of $$('a[href^="#"]')) {
    link.addEventListener('click', () => { navigatingPastList = true; });
  }
  for (const type of ['pointerdown','touchstart','wheel','keydown']) {
    window.addEventListener(type, () => { navigatingPastList = false; }, {passive:true,capture:true});
  }
  if ('IntersectionObserver' in window) {
    const end = new IntersectionObserver(([entry]) => {
      if (limit < automaticLimit && entry.isIntersecting && entry.boundingClientRect.top > 0 &&
          !more.hidden && catalog.getBoundingClientRect().top < 0 &&
          !navigatingPastList && !document.querySelector('dialog[open]')) appendProducts();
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
    resetResults();
  };
  const foodFilters = $('#food-filters');
  const foodSections = [
    ['음료·식혜', /주스|콜라|식혜|탄산(?!수)|사이다|스포츠음료|이온음료|전통음료|음료수|즙|펩시/],
    ['커피·차·생수', /커피|생수|두유|^차$|차류|우유|보리차|탄산수|티백|삼다수/],
    ['과자·간식', /과자|스낵|간식|초콜릿|초코|사탕|견과|육포|파이|젤리|캔디|쿠키|오트밀|너츠/],
    ['라면·간편식', /라면|사발면|즉석|통조림|만두|간편식|오뚜기밥|소스|햇반|핫도그/]
  ];
  let foodSection = '전체';
  function foodList(rows) {
    foodFilters.hidden = group !== foodName;
    if (foodFilters.hidden) return rows;
    const section = p => foodSections.find(([,re]) => re.test(p.foodGroup || p.subcategory + ' ' + p.name))?.[0] || '기타 식품';
    const labels = ['전체', ...foodSections.map(([name]) => name), '기타 식품']
      .filter(name => name === '전체' || rows.some(p => section(p) === name));
    if (!labels.includes(foodSection)) foodSection = '전체';
    if (foodFilters.dataset.labels !== labels.join(',')) {
      foodFilters.dataset.labels = labels.join(',');
      foodFilters.innerHTML = labels.map(name => `<button>${name}</button>`).join('');
    }
    for (const btn of foodFilters.children) btn.setAttribute('aria-pressed', btn.textContent === foodSection);
    return foodSection === '전체' ? rows : rows.filter(p => section(p) === foodSection);
  }
  foodFilters.onclick = e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    foodSection = btn.textContent;
    resetResults();
  };
  function renderProducts() {
    const scope = comparisons.get(group);
    let list = foodList(filterAli(all.filter(scope ? p => safe(p) && !p.estimate && scope.test(p) : groups[group])));
    const range = priceFilter.selectedOptions[0];
    const limited = !!range.value;
    $('#price-label').textContent = limited ? range.textContent : '가격대';
    priceFilter.parentElement.classList.toggle('active',limited);
    if (limited) {
      const min = Number(range.value), max = Number(range.dataset.upper || Infinity);
      list = list.filter(p => safe(p) && p.price >= min && p.price < max);
    }
    list = comparisonList(list);
    const dropList = group === '가격 하락';
    sortBy.querySelector('[value="recommended"]').textContent = dropList ? '하락액순' : '추천순';
    const sort = dropList && sortBy.value === 'recommended' ? byFall : sorts[sortBy.value];
    // Keep expired offers accessible for old links without ranking them as live deals.
    const ended = list.filter(p => p.expired).length;
    const openDeals = list.filter(p => p.expiresAt && !p.expired).length;
    if (ended || sort) list.sort((a,b) => Number(a.expired) - Number(b.expired) || (sort ? sort(a,b) : 0));
    const summary = $('#expiry-summary');
    summary.hidden = !ended;
    if (!summary.hidden) {
      summary.textContent = ended === list.length
        ? `특가 ${number(ended)}개가 모두 종료됐어요. 현재 가격은 판매처에서 확인하세요.`
        : openDeals
          ? `진행 중인 특가 ${number(openDeals)}개 · 종료된 특가 ${number(ended)}개는 목록 끝에 모았어요.`
          : `종료된 특가 ${number(ended)}개는 목록 끝에 모았어요.`;
    }
    summary.dataset.activeDeals = String(openDeals);
    summary.dataset.expiredDeals = String(ended);
    results = list;
    $('#catalog-title').textContent = scope?.title || (group === '전체' ? (limited ? range.textContent : '전체 상품') : group);
    $('#count').textContent = number(list.length);
    products.innerHTML = list.slice(0, limit).map((p,i) => card(p,'',i)).join('') ||
      (limited ? '<div class="empty"><strong>이 가격대에 해당하는 상품이 없어요</strong><button class="primary" data-reset-price>가격 필터 해제</button></div>'
        : '<p class="empty">현재 이 분류에 해당하는 상품이 없습니다.</p>');
    updateMore();
    motion?.observeCards(products);
    $$('[data-filter]').forEach(el => el.setAttribute('aria-pressed', el.dataset.filter === group));
  }
  more.onclick = () => appendProducts(true);
  $('#sort-by').onchange = resetResults;
  priceFilter.onchange = () => {
    if (group === '전체' && (location.hash === '#under10k' || priceFilter.value === '0')) {
      history.replaceState(history.state, '', priceFilter.value === '0' ? '#under10k' : '#catalog');
    }
    resetResults();
  };
  products.addEventListener('click', e => {
    if (e.target.closest('[data-reset-price]')) {
      priceFilter.value = '';
      priceFilter.onchange();
      priceFilter.focus({preventScroll:true});
    }
  });
  function filter(name, keepPrice = false) {
    if (!keepPrice) priceFilter.value = '';
    const scope = comparisons.get(name);
    if (scope) sortBy.value = scope.sort;
    else if (comparisons.has(group) || sortBy.value === 'unit') sortBy.value = 'recommended';
    unitKey = scope && name === 'compare-food' ? '100ml' : '';
    group = name;
    aliGroup = '전체';
    foodSection = '전체';
    limit = pageSize;
    renderProducts();
    revealCategory();
  }
  function revealCategory() {
    const el = $('#categories [aria-pressed=true]');
    if (el && (el.offsetLeft < el.parentElement.scrollLeft ||
        el.offsetLeft + el.offsetWidth > el.parentElement.scrollLeft + el.parentElement.clientWidth)) {
      el.parentElement.scrollLeft = el.offsetLeft - 12;
    }
  }
  $('#categories').onclick = e => {
    const btn = e.target.closest('[data-filter]');
    if (btn) {
      filter(btn.dataset.filter, true);
      startOfResults();
      const route = routes[group] || (group === '전체' && priceFilter.value === '0' ? 'under10k' : '');
      if (route || location.hash === '#under10k' || comparisons.has(location.hash.slice(1)) || Object.values(routes).includes(location.hash.slice(1))) {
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
    if (detail.open) {
      const panel = detail.querySelector('.goal-panel');
      const item = resolve(panel?.dataset.id);
      if (item) panel.innerHTML = goalContents(item);
    }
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
  function saveItem(p) {
    saved.set(p.id, {product_id:p.id, name:p.name, current_price:p.price, target_price:null, saved_at:new Date().toISOString()});
  }
  function toggle(p) {
    if (saved.has(p.id)) {
      saved.delete(p.id);
      toast('찜 목록에서 삭제했습니다.');
    } else {
      saveItem(p);
      toast('찜 목록에 담았습니다.');
    }
    syncSaved(true);
  }
  function targetValue(p) {
    const goal = Number(saved.get(p.id)?.target_price);
    return Number.isSafeInteger(goal) && goal > 0 && goal <= 999999999 ? goal : null;
  }
  function goalStatus(p) {
    const goal = targetValue(p);
    if (!goal) return '';
    const row = saved.get(p.id);
    if (row.name && String(row.name).trim() !== p.name.trim()) return '상품명이 바뀌었어요. 구성을 다시 확인하세요.';
    if (!safe(p) || !recentPrice(p)) return '최근 가격 확인 필요';
    if (p.affiliateTarget === 'search') return '검색 결과에서 옵션과 가격을 확인하세요.';
    if (p.estimate) return '토스 앱에서 실제 가격을 확인하세요.';
    if (p.priceNote) return '판매처에서 적용 조건을 확인하세요.';
    const gap = p.price - goal;
    return gap > 0 ? '목표가까지 ' + won(gap) :
      '목표가 도달' + (gap ? ' · ' + won(-gap) + ' 낮아요' : '');
  }
  function targetForm(p, inDetail = false) {
    const goal = targetValue(p);
    const message = goalStatus(p);
    return `<form class="target" data-goal="${esc(p.id)}">
      ${!inDetail && message ? `<b>${message}</b>` : ''}
      <label>목표가 <input type="number" step="1" min="1" max="999999999" inputmode="numeric" value="${goal || ''}"
        placeholder="희망 가격" aria-label="${esc(title(p))} 목표가" ${goal ? '' : 'required'}>원</label>
      <button type="submit">저장</button>${goal ? '<button type="button" data-clear-goal>해제</button>' : ''}
    </form>`;
  }
  function goalContents(p) {
    const goal = targetValue(p);
    const label = goal ? goalStatus(p) : saved.has(p.id) ? '목표가 설정' : '찜하고 목표가 설정';
    return `<summary><span>${label}</span>${icon('down')}</summary>
      ${targetForm(p,true)}<small>이 브라우저에 저장돼요. 찜 목록에서 다시 확인하세요.</small>`;
  }
  function result(p, watch) {
    return `<article class="result">
      <button class="product" data-item="${esc(p.id)}">
        <span class="thumb">${image(p)}</span>
        <span><span class="product-title">${esc(title(p))}</span>${cost(p, false)}${p.unit ? `<span class="result-unit">${esc(p.unit)}</span>` : ''}${condition(p)}${cardNotice(p)}</span>
      </button>${heart(p)}${watch ? targetForm(p) : ''}
    </article>`;
  }
  // Recent products stay on this browser. Resolve only IDs against the current feed.
  const recentKey = 'cheojeogadang_recent_v1';
  const recentLimit = 20;
  function readRecent() {
    try {
      const ids = JSON.parse(localStorage.getItem(recentKey) || '[]');
      return [...new Set(ids.filter(id => typeof id === 'string'))].slice(0,recentLimit);
    } catch { return []; }
  }
  let recentIds = readRecent();
  function updateRecent() {
    $('#recent').classList.toggle('has-items',recentIds.some(resolve));
    if (drawer.open && drawerMode === 'recent') renderDrawer();
  }
  function saveRecent(ids) {
    recentIds = ids.slice(0,recentLimit);
    try {
      if (recentIds.length) localStorage.setItem(recentKey, JSON.stringify(recentIds));
      else localStorage.removeItem(recentKey);
    } catch { /* Memory-only when local storage is unavailable. */ }
    updateRecent();
  }
  window.addEventListener('storage', e => {
    if (!e.key || e.key === recentKey) { recentIds = readRecent(); updateRecent(); }
  });
  const clean = text => text.toLowerCase().normalize('NFC').replace(/[\s·-]/g, '');
  function renderDrawer() {
    if (drawerMode === 'recent') {
      const rows = recentIds.map(resolve).filter(Boolean);
      $('.drawer-body').innerHTML = rows.length
        ? `<div class="recent-head"><span>이 브라우저에 최근 20개까지 저장</span><button data-clear-recent>전체 삭제</button></div>` +
          rows.map(p => result(p,false)).join('')
        : `<div class="empty">${icon('history')}<strong>최근 본 상품이 없어요</strong>상품 상세 정보를 열면 여기에 표시됩니다.<br><button class="primary" data-browse>상품 둘러보기</button></div>`;
      return;
    }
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
      (watch && rows.length ? '<p class="saved-note">이 브라우저에 저장한 목표가와 최근 상품가를 비교해요. 배송비와 쿠폰은 별도예요.</p>' : '') +
      (rows.length ? list.map(p => result(p, watch)).join('') : `<div class="empty">${icon(watch ? 'heart' : 'search')}${empty}</div>`) +
      (rows.length > list.length ? '<button class="more" data-results>검색 결과 더 보기</button>' : '');
  }
  function openDrawer(mode, q = '') {
    drawerMode = mode;
    searchLimit = 12;
    const watch = mode === 'saved';
    $('#drawer-title').textContent = watch ? '내 찜 목록' : mode === 'recent' ? '최근 본 상품' : '상품 검색';
    $('#search-form').hidden = mode !== 'search';
    input.value = q;
    renderDrawer();
    drawer.showModal();
    $('.drawer-body').scrollTop = 0;
    if (mode === 'search') input.focus();
  }
  $('#find').onclick = () => openDrawer('search');
  $('#wishlist').onclick = () => openDrawer('saved');
  $('#recent').onclick = () => openDrawer('recent');
  input.oninput = () => { searchLimit = 12; renderDrawer(); $('.drawer-body').scrollTop = 0; };
  $('#search-form').onsubmit = e => { e.preventDefault(); input.blur(); renderDrawer(); };
  function setGoal(form, goal) {
    const id = form.dataset.goal, item = resolve(id);
    if (!item || (!goal && !saved.has(id))) return;
    if (!saved.has(id)) saveItem(item);
    const row = saved.get(id);
    row.target_price = goal || null;
    if (goal) row.name = item.name;
    toast(goal ? '목표가를 저장했습니다.' : '목표가를 해제했습니다.');
    syncSaved(true);
    if (detail.open) {
      const panel = detail.querySelector('.goal-panel');
      panel.open = false;
      panel.querySelector('summary').focus({preventScroll:true});
    }
  }
  detail.addEventListener('toggle', e => {
    const panel = e.target;
    if (panel.open && panel.matches('.goal-panel')) panel.scrollIntoView({block:'nearest',behavior:'instant'});
  }, true);
  document.addEventListener('submit', e => {
    if (!e.target.matches('.target[data-goal]')) return;
    e.preventDefault();
    setGoal(e.target, e.target.querySelector('input').valueAsNumber);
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
      [p.referenceType, saving(p) ? won(p.reference) : ''],
      ['배송', p.shipping], ['참고가 출처', p.source],
      ['가격 기준일', p.platform === 'coupang' && p.priceDate ? sourceDay(p).replaceAll('-', '.') : ''],
      [p.estimate ? '참고가 기준일' : '가격 확인', date],
      ['특가 종료', p.expiresAt ? time(p.expiresAt) + ' KST' : '']
    ].filter(([, value]) => value);
    const notice = partnerNotice(p.platform);
    const caution = buyerNote(p);
    const scene = usage(p);
    const delayedPrice = p.platform === 'coupang' && !$('#delay-note').hidden && date && safe(p);
    const warning = p.suspect ? '가격 변동이 커서 판매처에서 최종 가격을 확인해야 합니다.' :
      p.priceNote || (delayedPrice ? '가격 갱신이 늦어져 ' + date + '에 확인한 금액을 표시합니다. 쿠팡에서 최종가를 확인하세요.' : '');
    const purchase = purchaseLink(p,'primary');
    const purchaseHint = p.affiliateTarget === 'search' ? '검색 결과에서 상품명과 옵션을 확인한 뒤 구매하세요.' :
      p.platform === 'coupang' && !p.affiliateTarget ? '쿠팡 검색 결과가 열릴 수 있어요. 상품명과 최종가를 확인하세요.' :
      '배송비와 쿠폰 적용 후 최종 금액은 판매처에서 확인하세요.';
    document.body.append($('#toast'));
    detail.innerHTML = `<button class="icon-btn dialog-close" data-close aria-label="상품 상세 닫기" autofocus>${icon('close')}</button>
      <div class="detail-scroll">
        <div class="detail-art">${image(p, true)}</div>
        <div class="detail-info">
          <div class="card-info">${store} ${rating(p)}${shortVideo(p)}</div>
          <h2 id="detail-title">${esc(p.name)}</h2>
          ${cost(p)}${buyingInfo(p,true)}
          ${priceContext(p)}
          <details class="goal-panel" data-id="${esc(p.id)}">${goalContents(p)}</details>
          ${caution ? `<p class="buyer-note">${esc(caution)}</p>` : ''}
          ${warning ? '<p class="warning">' + esc(warning) + '</p>' : ''}
          ${scene || p.description ? `<p class="description">${esc(scene || p.description)}</p>` : ''}
          <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
          ${relatedDeals(p)}
          <p class="notice">${esc(notice)}</p>
        </div>
      </div>
      <div class="actions">${heart(p)}<button id="share" aria-label="상품 링크 복사" data-link="${esc(p.id)}">${icon('link')}</button>${purchase}${purchase ? '<span class="action-trust">' + purchaseHint + '</span>' : ''}</div>`;
    if (!detail.open) {
      if (recentIds[0] !== p.id) saveRecent([p.id,...recentIds.filter(id => id !== p.id)]);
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
  function rememberList(trigger) {
    const card = trigger.closest('#products .shop-card');
    const target = card?.querySelector('.product');
    const back = {url: location.href, y: scrollY, id: target?.dataset.item,
      top: card?.getBoundingClientRect().top, limit, group, foodSection, aliGroup, unitKey,
      sort: $('#sort-by').value, price: priceFilter.value, tabs: $('#category-tabs').scrollLeft};
    history.replaceState({...history.state, shopReturn:back}, '');
  }
  function restoreList(back) {
    // On a fresh #catalog entry the browser may apply the fragment after popstate.
    // Restore the card's viewport offset after that and dialog focus restoration.
    if (back.id && (group !== back.group || limit !== back.limit ||
        foodSection !== back.foodSection || aliGroup !== back.aliGroup || unitKey !== back.unitKey ||
        priceFilter.value !== back.price || $('#sort-by').value !== back.sort)) {
      group = Object.hasOwn(groups,back.group) || comparisons.has(back.group) ? back.group : '전체';
      unitKey = back.unitKey || '';
      limit = back.limit;
      foodSection = back.foodSection;
      aliGroup = back.aliGroup;
      $('#sort-by').value = back.sort;
      priceFilter.value = back.price;
      renderProducts();
    }
    const place = () => {
      if (location.href !== back.url || detail.open) return;
      $('#category-tabs').scrollLeft = back.tabs;
      const item = back.id && Array.from(products.querySelectorAll('.product')).find(el => el.dataset.item === back.id);
      const top = item ? scrollY + item.closest('.shop-card').getBoundingClientRect().top - back.top : back.y;
      window.scrollTo({top,behavior:'instant'});
    };
    requestAnimationFrame(() => { place(); requestAnimationFrame(place); });
  }
  function showProduct(p, trigger) {
    if (!p) return;
    rememberList(trigger);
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
  window.addEventListener('popstate', e => {
    const back = detail.open && !currentItem() && e.state?.shopReturn;
    followLink();
    if (back && back.url === location.href) restoreList(back);
  });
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
    if (!btn) {
      const product = e.target.closest('.shop-card')?.querySelector('.product');
      if (product && !e.target.closest('a')) product.click();
      return;
    }
    if (btn.hasAttribute('data-close')) {
      if (btn.closest('dialog') === detail) closeDetail(); else drawer.close();
    } else if (btn.hasAttribute('data-clear-goal')) {
      setGoal(btn.closest('.target'), null);
    } else if (btn.hasAttribute('data-clear-recent')) {
      saveRecent([]);
      $('#drawer [data-close]').focus({preventScroll:true});
    } else if (btn.hasAttribute('data-browse')) {
      drawer.close();
      filter('전체');
      if (location.hash === '#catalog') startOfResults();
      else location.hash = 'catalog';
    } else if (btn.hasAttribute('data-results')) {
      searchLimit += pageSize;
      renderDrawer();
    } else if (btn.dataset.save) {
      motion?.favorite(btn, !saved.has(btn.dataset.save));
      toggle(resolve(btn.dataset.save));
    }
    else if (btn.dataset.item) showProduct(resolve(btn.dataset.item),btn);
    else if (btn.dataset.link) {
      const url = 'https://cheojeogadang.kr/?item=' + encodeURIComponent(btn.dataset.link);
      try { await navigator.clipboard.writeText(url); toast('상품 링크를 복사했습니다.'); }
      catch { window.prompt('상품 링크를 복사하세요.', url); }
    }
  });

  // Old section URLs are still in use in guides and shared bookmarks.
  function sectionLink() {
    const hash = location.hash.slice(1);
    if (hash === 'drop-rank') {
      showRecords = true;
      renderRanks();
      if (!currentItem()) {
        $('#picks').scrollIntoView({behavior:'instant'});
        $('#rank-title').focus({preventScroll:true});
      }
      return;
    }
    if (comparisons.has(hash)) {
      filter(hash);
      if (!currentItem()) startOfResults();
      return;
    }
    const categories = {under10k:'전체', food:foodName, lows:'기록 최저가', toss:'토스', ohou:'오늘의집', naver:'네이버 특가', essentials:'생필품', aliexpress:'해외직구', 'catalog/highticket':'디지털·가전',
      'high-ticket':'디지털·가전', 'catalog/niche':'육아·반려', 'all':'전체', 'compare':'전체', 'expanded':'전체'};
    Object.assign(categories, {naverDeals:'네이버 특가', 'catalog/naver':'네이버 특가', 'catalog/pet':'육아·반려',
      'catalog/baby':'육아·반려','catalog/health':'뷰티·건강','catalog/kitchen':'주방·리빙',
      'catalog/winter':'생필품','catalog/pool':'전체','catalog/all':'전체',niche:'육아·반려',recent:'가격 하락', drops:'가격 하락'});
    const old = {top:'home',why:'guide',v5Preview:'picks',v5GuideTrust:'guide',top10:'picks',today:'picks',guides:'guide',v5Shorts:'shorts'};
    if (Object.hasOwn(categories, hash)) {
      const target = categories[hash];
      if (hash === 'under10k') priceFilter.value = '0';
      filter($('[data-filter="' + target + '"]') ? target : '전체', hash === 'under10k');
    }
    const id = Object.hasOwn(categories,hash) ? 'catalog' : Object.hasOwn(old,hash) ? old[hash] : hash;
    if (id && !currentItem()) document.getElementById(id)?.scrollIntoView({behavior:'instant'});
  }
  $('.navbar a[href="#picks"]').addEventListener('click', e => {
    if (showRecords && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      showRecords = false;
      renderRanks();
    }
  });
  $$('#top-more,a[href="#food"],a[href="#drops"],a[href="#lows"],a[href="#essentials"],a[href="#under10k"]').forEach(link => {
    link.addEventListener('click', e => {
      if (location.hash !== link.hash || !all.length || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      sectionLink();
    });
  });
  window.addEventListener('hashchange', e => {
    if (currentItem()) followLink();
    else if (location.hash === '#catalog' && (new URL(e.oldURL).hash === '#under10k' || comparisons.has(group))) filter('전체');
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
      const {updatedAt, items, flashIds = [], dealCounts: counts} = await window.loadCatalog({cached});
      if (counts) dealCounts = counts;
      // Ten-minute checks sample six items. Full sweeps can wait 90 minutes,
      // plus the next sample and about 20 minutes to collect and publish.
      const freshUntil = Date.parse(updatedAt) + 120 * 60000;
      const delayed = !Number.isFinite(freshUntil) || Date.now() >= freshUntil;
      const revision = JSON.stringify([updatedAt, items, flashIds, dayOf(Date.now()), delayed]);
      if (!cached) $('#loading-error').hidden = true;
      clearTimeout(expiryTimer);
      const ends = items.filter(p => p.expiresAt && !p.expired).map(p => p.expiresAt);
      // Recompute today's badges at midnight even when the collector is offline.
      const midnight = Date.parse(dayOf(Date.now()) + 'T00:00:00+09:00') + 86400000;
      const delay = Math.min(midnight, delayed ? Infinity : freshUntil, ...ends) - Date.now();
      expiryTimer = setTimeout(() => refresh(true), Math.max(0, delay));
      $('.update').classList.toggle('delayed', delayed);
      $('#delay-note').hidden = !delayed;
      if (revision === updated) return;
      const first = !all.length;
      index = new Map();
      for (const p of items) {
        index.set(p.id,p);
        if (p.alias) index.set(p.alias,p);
      }
      const order = p => {
        if (p.platform === 'ali') return 3;
        if (!eligible(p)) return 2;
        if (!p.recordLow || !recentPrice(p)) return 0;
        if (p.price >= 10000) return -1;
        return dailyPicks.has(p.id) || foodTest(p) || groups['생필품'](p) ? -3 : -2;
      };
      all = sorted(recommended.filter(id => eligible(resolve(id))), items).sort((a,b) => order(a) - order(b));
      $$('[data-updated-at]').forEach(t => { t.dateTime = updatedAt; t.textContent = time(updatedAt); });
      $('.update').hidden = false;
      renderAisles();
      renderFlash(flashIds);
      rankDrops(delayed);
      renderTopDeal();
      slides = selectOffers();
      renderHero(slide);
      renderRanks();
      const videos = shorts.map(resolve).filter(Boolean);
      rail.innerHTML = videos.map(p => card(p,'short')).join('');
      rail.setAttribute('aria-label', '쇼츠 상품 ' + videos.length + '개');
      motion?.observeCards(rail);
      updateRail();
      renderProducts();
      syncSaved();
      updateRecent();
      if (first) {
        const q = new URL(location.href).searchParams.get('q');
        // Land on the video collection without overriding a product, query or category.
        const source = window.CRVisitorTracker?.detectSource?.();
        if (videos.length && !q && (!location.hash || location.hash === '#shorts') && source === 'youtube') {
          showAllShorts(true);
          if (!location.hash) history.replaceState(history.state, '', '#shorts');
          if (currentItem()) $('#shorts').scrollIntoView({behavior:'instant'});
        }
        followLink();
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
