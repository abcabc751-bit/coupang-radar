/* The watcher owns data.json. Only the existing Shorts links, editorial
   descriptions and Ali listings live here, outside that recurring feed. */
(() => {
  'use strict';

  const shortsLinks = {
    '8481268931': 'https://link.coupang.com/a/jBuSKEUyFU',
    '324788226': 'https://link.coupang.com/a/jBxdnt4V6O',
    '9734456513': 'https://link.coupang.com/a/jBxtcaNoaa',
    '9047643870': 'https://link.coupang.com/a/jCZr2BNxng'
  };

  const notes = {
    '10408470157': '종아리를 감싸는 풀리오 V3에 압박밴드와 보관용 파우치를 더한 구성입니다.',
    '9047643870': '청소를 마치고 타워에 거치하면 먼지통을 자동으로 비워 주는 무선청소기입니다.',
    '8481268931': '물을 낮은 온도로 데워 가습하는 케어팟 X50V 모델입니다.',
    '324788226': '4L 물통을 갖춘 초음파식 가습기입니다. 설치할 곳의 너비와 물통을 꺼낼 공간을 함께 확인하세요.',
    '9734456513': '316 스테인리스 소재와 무드등을 갖춘 초음파 가습기입니다. 화이트 색상의 HA-HD1500 모델입니다.',
    '7136860724': '달걀 한 판을 세 층으로 나눠 보관할 수 있는 자동 오픈형 30구 보관함입니다.',
    '9360875400': '로보락 S10 MaxV Ultra 모델입니다. 본체와 함께 놓을 도크의 설치 공간을 미리 확인하세요.',
    '8969254784': '밀크 스팀봉을 갖춘 전자동 커피머신으로 에스프레소에 우유 거품을 더할 수 있습니다.',
    '13622731226': '주방 조리대에 놓고 에스프레소를 내리는 슬림형 전자동 커피머신입니다. 모델명은 SA403BK0입니다.',
    '13624832952': '폭이 좁은 블랙 색상의 전자동 에스프레소 머신입니다. 모델명은 SA4028K0입니다.',
    '13746026729': '미드나이트 색상의 40mm 알루미늄 케이스에 네이비 블루 스포츠 밴드를 조합한 GPS 모델입니다.',
    '7776776856': '주변 소음을 줄여 주는 액티브 노이즈 캔슬링 기능을 갖춘 블루투스 헤드폰입니다.',
    '8542629824': '오픈형 유선 헤드폰으로, 주변 사람에게 소리가 새어 나갈 수 있어 조용한 개인 공간에 잘 맞습니다.',
    '8906922724': '레트로 디자인의 필립스 무선 헤드폰입니다. 블루투스로 연결하는 블랙 색상의 TAH2000 모델입니다.',
    '8855558837': '표기 제습 용량은 18L입니다. 물통 크기와 연속 배수 가능 여부는 판매처에서 확인하세요.',
    '8657850118': '자동 문 열림 기능과 UV 램프를 갖춘 6인용 식기세척기입니다. 방문 설치 상품입니다.',
    '9454415215': '휴대용 MoGo 4 빔프로젝터와 파워베이스 스탠드를 함께 담은 세트입니다.',
    '7670491291': '바닐라코튼 향의 유아용 세탁세제입니다. 1L 용기 두 개가 한 세트입니다.',
    '12574486748': '나이아신아마이드 10%를 함유한 잇퓨 글로우 토너입니다.',
    '8260884754': '필요한 수량만큼 나눠 쓰기 좋은 일회용 치약과 칫솔 50세트 구성입니다.'
  };

  // Short product-specific buying tips. Match names, not broad feed
  // categories (e.g. the same category can contain a laptop and its stand).
  const tips = [
    [/셀카봉/, '휴대폰을 케이스에 넣었을 때의 너비가 거치대에 맞는지 확인하세요.'],
    [/방수 스프레이/, '신발 소재에 맞는 제품인지 확인하세요.'],
    [/롤팬/, '사용 중인 조리기구에 맞는 지름과 열원인지 확인하세요.'],
    [/노트북.*(?:거치대|받침대|백팩)/, '사용하는 노트북의 화면 크기와 실제 가로·세로 길이를 함께 대조해 보세요.'],
    [/보조배터리|파워뱅크/, '기기에 필요한 충전 출력과 각 포트가 지원하는 최대 출력을 비교해 보세요.'],
    [/갤럭시북|HP .*노트북/, '메모리와 저장 용량을 비교하고 운영체제 포함 여부를 확인하세요.'],
    [/모니터.*(?:조명|받침대)|스크린바/, '모니터 크기와 받침대 모양을 기준으로 책상 위에 놓을 공간을 가늠해 보세요.'],
    [/모니터/, '화면 크기와 해상도 외에 사용 중인 컴퓨터와 맞는 연결 단자도 확인하세요.'],
    [/스마트 ?TV|UHD TV/, 'TV를 놓을 자리에 맞춰 화면의 가로 길이와 스탠드 폭을 함께 확인하세요.'],
    [/청소기/, '주로 청소할 공간에 알맞은 크기인지, 교체용 소모품은 구하기 쉬운지 살펴보세요.'],
    [/공기청정기/, '사용할 방의 면적을 기준으로 고르고 교체 필터의 가격도 함께 비교해 보세요.'],
    [/안마의자|사무용의자|게이밍 의자|컴퓨터 책상 의자/, '설치할 곳의 가로 폭과 등받이를 뒤로 기울일 때 필요한 공간을 확인하세요.'],
    [/마사지기|안마기|찜질기/, '사용하려는 부위에 맞는 크기와 부속품 구성을 확인하세요.'],
    [/빔프로젝터/, '화면을 띄울 벽의 크기와 렌즈에서 벽까지의 거리를 먼저 재 보세요.'],
    [/커피머신/, '물통을 꺼내고 원두를 보충할 수 있도록 윗공간과 옆 공간을 확인하세요.'],
    [/펜슬|터치펜|터치 S펜/, '태블릿 모델명과 출시 세대가 호환 목록에 있는지 확인하세요.'],
    [/태블릿|아이폰 .*프로/, '저장 용량과 통신 방식이 같은 옵션끼리 가격을 비교하세요.'],
    [/냉장고 자석 선반/, '선반을 붙일 곳에 자석이 잘 붙는지 먼저 확인하세요.'],
    [/식기세척기세제|세탁세제|세탁보조제|캡슐세제|액체세제/, '포장 수량과 한 번에 쓰는 양을 확인하면 세탁이나 세척 한 번에 드는 비용을 비교할 수 있습니다.'],
    [/식기세척기|냉장고|세탁기/, '주방이나 세탁실에 들어가는 경로와 문을 여는 데 필요한 공간까지 재 보세요.'],
    [/음식물처리기/, '처리할 수 있는 음식물의 종류와 별도로 필요한 소모품을 확인하세요.'],
    [/텐트|캠핑스툴|가스버너/, '펼쳤을 때의 크기와 접어서 이동할 때의 수납 크기를 비교해 보세요.'],
    [/매트리스|토퍼|전기요/, '침대나 매트리스에 맞도록 실제 가로와 세로 치수를 비교하세요.'],
    [/워치/, '사용 중인 휴대폰과의 호환 여부와 손목 둘레에 맞는 밴드 길이를 확인하세요.'],
    [/사운드바|스피커|이어폰|헤드폰/, '함께 쓸 기기의 연결 방식과 기본 제공 액세서리를 살펴보세요.'],
    [/제습기|가습기/, '제품 크기와 물통을 꺼낼 때 필요한 공간을 확인하세요.'],
    [/온풍기|히터/, '사용할 위치에 맞는 크기인지 확인하고 소비전력을 함께 비교하세요.'],
    [/핫팩|포켓형 손난로/, '한 팩의 무게와 묶음에 들어 있는 수량을 함께 비교하세요.'],
    [/밀크 *[시씨]슬|실리마린|오메가3|마그네슘|멀티비타민|비타민 D|영양제|유산균|락토핏|홍삼|프로바이오틱|에너씨슬|흑염소/, '한 상자의 총 내용량과 포장에 적힌 섭취량을 기준으로 며칠분인지 비교하세요.'],
    [/고양이.*모래/, '한 봉지의 무게와 묶음 수량으로 총중량을 계산해 1kg당 가격을 비교하세요.'],
    [/반려동물|건식사료|강아지|고양이|배변패드|급식기/, '반려동물의 나이와 크기에 맞는 제품인지 판매처의 옵션을 확인하세요.'],
    [/유아물티슈|분유|이유식|아기|기저귀|유아용|베이비/, '제품의 크기와 구성 수량을 확인한 후 같은 옵션끼리 비교하세요.'],
    [/조리|파스타 쿠커|믹서|식품건조기|전자레인지|오븐|포트|에어프라이어(?! 통등심)/, '평소에 조리하는 양을 기준으로 용량을 고르고 수납할 자리도 확인하세요.'],
    [/화장지|두루마리/, '겹수와 한 롤의 길이, 전체 롤 수를 같이 보면 묶음 상품을 비교하기 쉽습니다.'],
    [/샤워기/, '기존 샤워 호스와 연결 규격이 맞는지 확인하세요.'],
    [/생수|커피믹스|치약|칫솔 세트|주방세제|건전지|코인육수|반숙란|돈까스|프로틴|테스트기|변기크리너|탈취제|김서림방지제|샴푸|가글|캡슐|배변봉투/, '낱개 용량과 전체 수량이 같은 옵션끼리 배송비를 포함해 비교하세요.'],
    [/화장품|세럼|크림|케어 .*세트|립 글로우밤|보습|스킨로션|헤어|로션|클렌징|멀티밤|미백|팩트 기획/, '본품 용량과 추가로 포함되는 구성을 확인하고 같은 옵션끼리 비교하세요.'],
    [/차량|와이퍼|자동차|타이어|워셔액|리빙 스프레이 체인/, '차종과 사용 부위가 판매처의 호환 조건에 맞는지 확인하세요.'],
    [/선반|정리함|수납함|정리대|회전 트레이|씽크대|독서대/, '설치할 곳의 폭과 깊이를 먼저 재고 제품의 실제 치수와 비교하세요.'],
    [/조명|무드등|건조기|보풀제거기|디바이스|주방저울|티니핑 노트북|LED|무선 충전|충전기|마우스|드릴|면도기/, '전원 연결 방식과 함께 제공되는 케이블 등 기본 구성품을 확인하세요.'],
    [/주방가위|채칼|요가매트|덤벨|테이프 클리너|슬리퍼|양말|욕실화|조끼/, '선택한 크기와 수량에 따라 가격이 달라질 수 있으니 옵션을 확인하세요.']
  ];

  function describe(row, id) {
    if (Object.hasOwn(notes, id)) return notes[id];
    if (row.unit_text) return '같은 용량으로 비교하면 ' + row.unit_text + '입니다.';
    const tip = tips.find(([pattern]) => pattern.test(row.name));
    return tip ? tip[1] : '';
  }

  // Snapshot from the original radar-data product records. Keep conditions
  // next to each price. Never import internal sales or commission metadata.
  const ali = [
    {
      product_id: '1005010706514997', name: '5-in-1 자동 감지 무선 스피커, RGB 조명, 휴대폰 거치대, 스테레오 사운드, 휴대용 블루투스 폰 홀더',
      category: '디지털·가전', subcategory: '스피커·거치대', url: 'https://s.click.aliexpress.com/e/_c3gNuf8D',
      price: 10550, list_price: 21067, rating: 4.9, reviews: 537,
      description: '휴대폰을 세워 두고 음악을 들을 수 있는 블루투스 스피커입니다. RGB 조명을 함께 사용할 수 있습니다.'
    },
    {
      product_id: '1005004175441565', name: '휴대용 반려동물 털 제거 브러시, 수동 린트 롤러',
      category: '반려동물', subcategory: '청소용품', url: 'https://s.click.aliexpress.com/e/_c39DYd69',
      price: 1503, list_price: 2221, rating: 4.7, reviews: 1835,
      description: '소파나 옷에 붙은 반려동물 털을 손으로 쓸어내는 휴대용 브러시입니다.',
      priceNote: '신규 회원 전용 가격 · 1인 1개 한정'
    },
    {
      product_id: '1005007445710537', name: 'LMETJMA 5-in-1 로터리 치즈 강판 · 만돌린 야채 슬라이서 JT247',
      category: '주방·살림', subcategory: '채칼', url: 'https://s.click.aliexpress.com/e/_c3wbC473',
      price: 13419, list_price: 18955, rating: 4.8, reviews: 144,
      description: '손잡이를 돌려 치즈를 갈거나 채소를 채 썰 수 있는 회전식 강판입니다.',
      priceNote: '신규 회원 전용 가격 · 1인 1개 한정'
    },
    {
      product_id: '1005010157020393', name: '미지아 차량용 무선 청소기 21kPa 2400mAh',
      category: '디지털·가전', subcategory: '무선청소기', url: 'https://s.click.aliexpress.com/e/_c3CpCyzX',
      price: 65868, list_price: 71426, rating: 4.8, reviews: 890,
      description: 'USB-C 충전과 5단계 필터링을 지원하는 차량용 무선청소기입니다.',
      priceNote: '신규 회원 전용 가격'
    },
    {
      product_id: '1005005430810239', name: '요피드라 2-in-1 휴대용 무선 진공청소기',
      category: '디지털·가전', subcategory: '무선청소기', url: 'https://s.click.aliexpress.com/e/_c3jvf9rf',
      price: 25047, list_price: 30605, rating: 4.7, reviews: 292,
      description: '집과 차량에서 모두 쓸 수 있는 청소기입니다. 배터리와 충전기 구성은 옵션별로 확인하세요.',
      priceNote: '신규 회원 전용 가격 · 배터리 별매 옵션'
    },
    {
      product_id: '1005007233239062', name: 'CENRR 휴대용 차량용 무선 진공청소기',
      category: '디지털·가전', subcategory: '차량용 청소기', url: 'https://s.click.aliexpress.com/e/_c3yPLBId',
      price: 23996, list_price: 29542, rating: 4.7, reviews: 202,
      description: '차 안의 좁은 공간을 청소할 때 쓸 수 있는 무선 핸디형 청소기입니다.',
      priceNote: '신규 회원 전용 가격'
    },
    {
      product_id: '1005006965436436', name: 'BYINTEK U4 러브 1 스마트 미니 홈 시어터 프로젝터',
      category: '디지털·가전', subcategory: '미니빔 프로젝터', url: 'https://s.click.aliexpress.com/e/_c3HwqrUD',
      price: 136918, rating: 4.9, reviews: 819,
      description: '안드로이드와 Wi-Fi를 지원하는 가정용 소형 빔프로젝터입니다.',
      priceNote: 'U4 옵션 기준'
    },
    {
      product_id: '1005005565049006', name: 'Magcubic HY300 Pro+ 휴대용 빔프로젝터',
      category: '디지털·가전', subcategory: '미니빔 프로젝터', url: 'https://s.click.aliexpress.com/e/_c3MbjjW5',
      price: 50365, list_price: 57179, rating: 4.7, reviews: 782,
      description: '1280 × 720 해상도에 Wi-Fi 6와 블루투스 5.4 연결을 지원하는 휴대용 모델입니다.',
      priceNote: 'HY300 Pro-Grey 옵션 기준'
    },
    {
      product_id: '1005009478062304', name: 'HORLAT TOF 포커스 안드로이드 홈시어터 프로젝터',
      category: '디지털·가전', subcategory: '미니빔 프로젝터', url: 'https://s.click.aliexpress.com/e/_c3X5iKtJ',
      price: 261891, list_price: 277913, rating: 4.7, reviews: 328,
      description: 'Wi-Fi 6와 TOF 초점 조절 기능을 지원하는 가정용 빔프로젝터입니다.',
      priceNote: '신규 회원 전용 가격 · 1인 1개 한정 · T10PRO 128G 옵션'
    }
  ];

  const positive = value => Number.isFinite(value) && value > 0 ? value : null;

  function unitQuote(key, amount) {
    const rounded = Math.round(amount);
    if (!Number.isSafeInteger(rounded) || rounded < 1) return null;
    const label = /^\d/.test(key) ? key : '1' + key;
    return {key, amount, text: label + '당 ' + rounded.toLocaleString('ko-KR') + '원'};
  }

  // Compare only identical denominators. Never extrapolate from a rounded
  // supplier quote (e.g. a 10ml quote is not a 100ml quote).
  function unitPricing(row, name, price, cp) {
    const text = name.normalize('NFKC').trim().toLowerCase();
    const category = String(row.category || '');
    if (/가전|디지털|전자기기/.test(category) ||
        /옵션|택\s*\d|선택|랜덤|추정|정수기|가습기|머신|냉장고|전기|충전|전동|무선|디스펜서/.test(text)) return null;
    const pack = cp && Number.isSafeInteger(price) ? packagePricing(text, category, price) : null;
    const provided = row.unit_text || row.unit_note;
    if (provided) {
      const quote = String(provided).trim().match(/^([1-9]\d{0,3})?\s*(ml|g|롤|매|개|팩|병|캔|봉|포|장)\s*당\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*원$/i);
      if (!quote) return null;
      const [, size = '1', unit, won] = quote;
      const key = (size !== '1' || /^(ml|g)$/i.test(unit) ? size : '') + unit.toLowerCase();
      const quotePrice = unitQuote(key, Number(won.replaceAll(',', '')));
      if (!quotePrice) return null;
      if (pack && pack.key === key && Math.round(pack.amount) !== Math.round(quotePrice.amount)) return null;
      return {...pack, ...quotePrice};
    }
    return pack;
  }

  function packagePricing(text, category, price) {
    if (/세트|혼합|증정|사은품|구성|이상|이하|약\s*\d|총\s*\d|[+~∼/]|[0-9]\s*[-,]\s*\d|\d+\s*종|박스|묶음|포트|용기|물병|텀블러|보관함/.test(text)) return null;
    const food = /^(식품|음료|과자|간식|생수|유제품)/.test(category.trim()) ||
      /생수|삼다수|백산수|탐사수|심층수|분유|두유|탄산수|음료|콜라|사이다|주스|컵라면|커피믹스|캡슐커피|견과|과자|초콜릿/.test(text);
    const cleaner = /세제|섬유유연제|샴푸|바디워시|워셔액|세정액/.test(text);
    const paper = /화장지|휴지|티슈|기저귀|키친타[올월]|지퍼백|위생백|쓰레기봉투|마스크|배변패드|생리대|물걸레포|색종이/.test(text);
    if (!food && !cleaner && !paper) return null;

    // Only read the complete trailing specification. In particular a weight
    // alone ("사발면 85g") doesn't say how many portions the price covers.
    const spec = text.replace(/([lg롤매장]\s*[x×*])\s*(\d+)$/, '$1$2개');
    const parts = [...spec.matchAll(/(\d+(?:\.\d+)?)\s*(ml|kg|l|g|롤|매입?|개입?|팩|병|캔|봉|포|장|입)(?=$|[\s,x×*()])/g)];
    if (!parts.length || parts.length > 3) return null;
    let cursor = parts[0].index, size = 0, key = '', count = 1, countKey = '';
    if (/[\d.]\s*[x×*]\s*$/.test(spec.slice(0, cursor))) return null;
    for (const part of parts) {
      if (!/^[\s,x×*()]*$/.test(spec.slice(cursor, part.index))) return null;
      cursor = part.index + part[0].length;
      const n = Number(part[1]), unit = part[2];
      if (!n || n > 100000) return null;
      if (/^(ml|kg|l|g)$/.test(unit)) {
        if (size || paper) return null;
        key = unit.endsWith('g') ? '100g' : '100ml';
        size = n * (unit === 'kg' || unit === 'l' ? 1000 : 1);
      } else {
        if (!Number.isInteger(n) || n > 10000) return null;
        const kind = unit.replace(/입$/, '') || '개';
        // Inner sheets/rolls times outer packs are unambiguous. Repeated
        // counts, such as "6개 12개", are not.
        if (count > 1 && n > 1 && !(/^(롤|매|장)$/.test(countKey) && /^(팩|개)$/.test(kind))) return null;
        if (!countKey || count === 1) countKey = kind;
        count *= n;
      }
    }
    if (!/^[)\s]*$/.test(spec.slice(cursor)) || !countKey || count > 100000) return null;
    if (!size && (parts.length > 2 || count < 2)) return null;
    // "과자 200g 10개입" can mean 200g in total. Require multiplication
    // or an individual drink/coffee serving for these inner-pack counts.
    const innerPack = parts.some(p => p[2].endsWith('입') && Number(p[1]) > 1);
    if (size && innerPack && !/[x×*]\s*\d+/.test(spec) &&
        !(key === '100ml' || (size <= 20 && /커피믹스|캡슐커피|콤부차/.test(text)))) return null;
    const quote = size ? unitQuote(key, price * 100 / (count * size)) : unitQuote(countKey, price / count);
    // Package costs always use the actual selling price, never a rounded
    // 100ml/100g quote. A roll or a sheet isn't a saleable pack.
    const each = Math.round(price / count);
    if (!quote || count < 2 || each < 1 || !/^(개|봉|병|캔|팩|포)$/.test(countKey) ||
        parts.some(p => /^(롤|매입?|장)$/.test(p[2]))) return quote;
    return {...quote, packCount:count, eachUnit:countKey, eachPrice:each};
  }

  // A newly collected row may still quote a price from an earlier date.
  // Check both dates in Korea and tolerate month/day-only sources at New Year.
  function recentObservation(row, now) {
    const day = ms => new Date(ms + 32400000).toISOString().slice(0, 10);
    const recent = [day(now), day(now - 86400000)];
    const checked = row.checked_at || row.verified_at || row.collected_at || row.updated_at;
    const stamp = checked ? Date.parse(/^\d{4}-\d\d-\d\d$/.test(checked) ? checked + 'T00:00:00+09:00' : checked) : now;
    if (!Number.isFinite(stamp) || stamp > now || !recent.includes(day(stamp))) return false;
    const date = row.price_as_of || row.source_as_of;
    if (!date) return Boolean(checked);
    const parts = String(date).match(/^(?:(\d{4})[.-]\s*)?(\d{1,2})(?:[.-]|월)\s*(\d{1,2})[.일]?$/);
    if (!parts) {
      const ms = Date.parse(date);
      return Number.isFinite(ms) && ms <= now && recent.includes(day(ms)) && day(ms) <= day(stamp);
    }
    const suffix = '-' + parts[2].padStart(2,'0') + '-' + parts[3].padStart(2,'0');
    return recent.some(d => d <= day(stamp) && d.endsWith(suffix) && (parts[1] ? d.startsWith(parts[1]) : Boolean(checked)));
  }

  // Exact limits for percentages rounded to whole or fractional points.
  function discountRate(price, reference, published) {
    if (!price || !reference || price >= reference || !positive(published) || published >= 100) return null;
    const tolerance = Number.isInteger(published) ? 0.5 : 0.05;
    const rate = 100 * (reference - price) / reference;
    return Math.abs(published - rate) <= tolerance + 1e-10 ? published : null;
  }

  const hosts = {
    coupang: ['coupang.com'],
    naver: ['naver.me', 'naver.com'],
    ali: ['aliexpress.com'],
    toss: ['toss.im', 'toss.shopping'],
    ohou: ['ozip.me', 'ohou.se'],
    klook: ['klook.com']
  };

  function secureLink(value, platform) {
    if (typeof value !== 'string' || !/^https:\/\//i.test(value)) return null;
    try {
      const { hostname, username, password, port } = new URL(value);
      if (!hostname || username || password || port) return null;
      if (platform && !hosts[platform].some(host => hostname === host || hostname.endsWith('.' + host))) return null;
      return value;
    } catch { return null; }
  }

  function photo(value) {
    if (typeof value !== 'string') return null;
    return /^(?:\.\/|\/)?(?:[\w-]+\/)*[\w.-]+\.(?:jpe?g|png|webp|avif|gif)$/i.test(value)
      ? value : secureLink(value);
  }

  function productId(value) {
    const id = value?.id ?? value?.product_id ?? value;
    return typeof id === 'string' || Number.isSafeInteger(id) ? String(id).trim() : '';
  }

  const stalePrice = row => row.source_as_of === 'stale' || !!(row.stale || row.is_stale);
  const suspectPrice = row => !!(row.suspect_price_change || row.suspect);
  const canFeature = p => p && !p.suspect && !p.stale && p.price && p.url;

  // An Ali feed entry replaces the old snapshot by ID. A new price must
  // never inherit the snapshot's old reference price or confirmation date.
  const snapshots = new Map(ali.map((row, i) => [row.product_id, {
    ...row, alias: 'ali' + (i + 1), updated_at: '2026-12-20',
    image: 'assets_aliexpress/prod_' + row.product_id + '.jpg'
  }]));

  function product(row, platform, id, now) {
    const cp = platform === 'coupang';
    const nv = platform === 'naver';
    const isAli = platform === 'ali';
    const fallback = isAli ? snapshots.get(id) : null;
    const name = (isAli && row.title_ko) || row.title || row.name || fallback?.name;
    if (typeof name !== 'string' || !name.trim()) return null;
    const suspect = suspectPrice(row);
    const expiresAt = Date.parse(row.deal_ends_at) || null;
    const expired = expiresAt !== null && expiresAt <= now;
    const stale = expired || stalePrice(row);
    // Toss prices are third-party observations. Don't infer savings or records.
    const estimate = platform === 'toss';
    const compare = !suspect && !stale && !estimate;
    const listed = cp ? row.price_now : row.price ?? (isAli ? row.price_now : null);
    const original = cp ? row.price_ref : row.list_price ?? (isAli ? row.price_orig_krw : null);
    const price = expired ? null : positive(row.price_krw ?? listed);
    // The feed sometimes reconstructs a list price from a rounded percent.
    // This is not an observed reference and cannot support a savings amount.
    const recent = compare && Number.isSafeInteger(price) && recentObservation(row, now);
    const basis = [row.price_ref_basis, row.price_ref_type].join(' ');
    const candidate = row.original_price_krw ?? original;
    const verified = recent && Number.isSafeInteger(candidate) && !/역산|추정|미확인|불명|예상|estimate|unknown/i.test(basis);
    const discount = verified ? discountRate(price, candidate, row.discount_pct) : null;
    const reference = discount ? candidate : null;
    // A reference price is not necessarily a list price or a historical mean.
    const referenceType = ['정가','평균가','최근 30일 최고가'].includes(row.price_ref_type)
      ? row.price_ref_type : platform === 'ohou' ? '정가' : '참고가';
    const savings = reference ? reference - price : 0;
    const count = row.review_count ?? row.reviews;
    const reviews = Number.isSafeInteger(count) && count >= 0 ? count : null;
    const rating = positive(row.rating) && row.rating <= 5 ? row.rating : null;
    const oldLink = cp ? shortsLinks[id] || row.coupang_url : nv ? row.short_url
      : isAli ? row.tracking_link || row.url : row.url;
    const affiliate = secureLink(row.affiliate_url, platform);
    const url = affiliate || secureLink(oldLink, platform) || fallback?.url || null;
    // A short URL alone does not identify the destination as product detail or search.
    const affiliateTarget = cp && affiliate && ['search','product'].includes(row.affiliate_target)
      ? row.affiliate_target : null;
    const image = photo(row.image) || photo(row.image_url) || fallback?.image || null;
    const [category, ...parts] = String(row.category || fallback?.category || '').split('>');
    const subcategory = row.subcategory || parts.join(' · ') || fallback?.subcategory || '';
    const lowest = compare && row.price_history_len !== 0 ? positive(row.lowest_price_krw) : null;
    const highest = positive(row.highest_price_krw);
    const source = estimate && price && ['rankingbox.kr','dealbago.com','jirum-alarm.com','humong.net'].includes(row.price_source)
      ? row.price_source : '';
    let priceNote = row.priceNote || row.price_note || fallback?.priceNote || '';
    if (estimate) priceNote = price ? '외부 가격 추적 서비스의 참고가입니다. 최종 가격은 토스 앱에서 확인하세요.' : '';
    if (stale && price) priceNote = '최근 가격을 확인하지 못해 이전에 확인한 가격을 표시합니다.';
    if (expired) priceNote = '특가가 종료됐습니다. 현재 가격은 판매처에서 확인하세요.';
    const unit = price && compare && !stale && !priceNote ? unitPricing(row, name, price, cp) : null;
    const item = {
      id, platform, name, image, url, affiliateTarget,
      alias: nv && row.no ? 'nv' + row.no : fallback?.alias || '',
      price, reference, previous: compare ? positive(row.price_prev) : null,
      estimate, source, expiresAt, expired, referenceType, savings,
      priceDate: row.price_as_of || row.source_as_of || row.verified_at || '',
      // Some collectors only supply the category path (e.g. 식품 > 음료 > 커피).
      foodGroup: row.main_category || (category.trim() === '식품' ? parts.at(-1)?.trim() : '') || '',
      discount,
      lowest,
      // One observation can equal both extremes. Require a distinct comparison price.
      recordLow: !stale && row.is_record_low === true && lowest !== null && price === lowest && highest > price,
      highest,
      drop: compare && !stale && row.badge_type === 'drop' && row.last_change?.delta_krw < 0 ? -row.last_change.delta_krw : null,
      suspect, stale, rating, reviews,
      reviewsCapped: cp && reviews === 9999,
      category, subcategory, brand: row.brand || '',
      description: fallback?.description || describe({name, unit_text: unit && row.unit_text ? unit.text : ''}, id),
      shipping: row.shipping || '', unit: unit?.text || null, unitKey: unit?.key || null, unitPrice: unit?.amount ?? null,
      packCount: recent ? unit?.packCount ?? null : null,
      eachUnit: recent ? unit?.eachUnit ?? null : null,
      eachPrice: recent ? unit?.eachPrice ?? null : null,
      priceNote,
      observedAt: row.updated_at || row.collected_at || row.checked_at || row.verified_at || null,
      // A Toss listing can be collected without observing a price.
      checkedAt: estimate ? (price && row.price_as_of || null)
        : row.updated_at || row.checked_at || row.verified_at || row.collected_at || null
    };
    item.hotDeal = row.is_hot_deal === true && (row.price_history_len !== 0 || savings > 0) && Boolean(canFeature(item));
    return item;
  }

  const platformKey = key => key === 'aliexpress' ? 'ali' : key;

  function featuredIds(entries, products) {
    const ids = new Set();
    for (const entry of Array.isArray(entries) ? entries : []) {
      const p = products.get(productId(entry));
      if (!canFeature(p) || suspectPrice(entry) || stalePrice(entry)) continue;
      const platform = platformKey(entry.source_platform || entry.platform);
      if (!platform || platform === p.platform) ids.add(p.id);
    }
    // Keep curated IDs first, then alternate stores in their published order.
    const shelves = new Map();
    for (const p of products.values()) {
      if (!p.hotDeal || ids.has(p.id)) continue;
      if (!shelves.has(p.platform)) shelves.set(p.platform, []);
      shelves.get(p.platform).push(p.id);
    }
    const slots = Math.max(0, ...Array.from(shelves.values(), shelf => shelf.length));
    for (let i = 0; i < slots; i++) {
      for (const shelf of shelves.values()) if (i < shelf.length) ids.add(shelf[i]);
    }
    return [...ids];
  }

  // Re-evaluate time-limited offers even when the next feed request is offline.
  let cachedFeed, supplement;
  const rawSource = 'https://raw.githubusercontent.com/abcabc751-bit/coupang-radar/';
  const supplementalURL = rawSource + 'catalog-feed/partner-feed.json';
  const published = ['cheojeogadang.kr','www.cheojeogadang.kr','abcabc751-bit.github.io'].includes(location.hostname);
  async function syncPartners() {
    if (!published) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);
    try {
      const url = supplementalURL + '?v=' + Math.floor(Date.now() / 300000);
      const response = await fetch(url, {signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
      if (!response.ok) return;
      const next = await response.json();
      if (next?.schema === 1 && Array.isArray(next.offers) && Array.isArray(next.backup)) supplement = next;
    } catch {
      // Main catalog works independently if GitHub's raw-content host is unavailable.
    } finally { clearTimeout(timeout); }
  }

  function mergePartners(products, feed, now) {
    if (!supplement) return;
    const add = (row, backup) => {
      const platform = row?.source_platform;
      const id = productId(row);
      if (!id || !Object.hasOwn(hosts, platform)) return;
      const field = platform === 'coupang' ? 'items' : platform;
      if (backup && Object.hasOwn(feed, field)) return;
      const existing = products.get(id);
      if (existing) {
        if (backup || existing.platform !== platform || existing.url !== row.affiliate_url) return;
        if (!(Date.parse(row.updated_at) > Date.parse(existing.observedAt))) return;
      }
      const item = product(row, platform, id, now);
      if (item?.name && item.url && item.image && (item.price || item.expired || (platform === 'toss' && row.price_krw === null))) products.set(id, item);
    };
    for (const row of supplement.backup) add(row, true);
    for (const row of supplement.offers) add(row, false);
  }

  async function readFeed(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(url, {cache:'no-store', signal:controller.signal, credentials:'omit', referrerPolicy:'no-referrer'});
      if (!res.ok) return null;
      const data = await res.json();
      return Array.isArray(data?.items) && data.items.length && Array.isArray(data.naver) &&
        data.naver.length && Number.isFinite(Date.parse(data.updated_at)) ? data : null;
    } catch { return null; }
    finally { clearTimeout(timer); }
  }

  async function latestFeed() {
    const feedPath = location.pathname?.startsWith('/compare/') ? '/data.json?t=' : './data.json?t=';
    const [live] = await Promise.all([readFeed(feedPath + Date.now()), syncPartners()]);
    const confirmed = supplement?.confirmed;
    // The backup is an immutable revision, never a URL supplied in an issue.
    if (/^[0-9a-f]{40}$/.test(confirmed?.revision) &&
        (!live || Date.parse(confirmed.updated_at) > Date.parse(live.updated_at))) {
      const backup = await readFeed(rawSource + confirmed.revision + '/data.json');
      if (backup && backup.updated_at === confirmed.updated_at) return backup;
    }
    if (live) return live;
    if (cachedFeed) return cachedFeed;
    // A CDN can still serve an older overlay during a rollout. A first-time
    // visitor has no in-memory snapshot, so try the publisher's main feed.
    if (published) {
      const original = await readFeed(rawSource + 'main/data.json');
      if (original) return original;
    }
    throw new Error('상품 목록을 불러오지 못했습니다.');
  }

  window.loadCatalog = async function loadCatalog({cached = false} = {}) {
    const feed = cached && cachedFeed ? cachedFeed : await latestFeed();
    const now = Date.now();
    const products = new Map();
    let hasFeed = false;
    for (const section of Object.keys(hosts)) {
      const source = section === 'coupang' ? feed.items : feed[section];
      const rows = section === 'ali' && Array.isArray(source?.items) ? source.items : source;
      for (const row of Array.isArray(rows) ? rows : []) {
        if (!row || typeof row !== 'object') continue;
        const id = productId(row);
        const platform = platformKey(row.source_platform || row.platform || section);
        if (!id || typeof platform !== 'string' || !Object.hasOwn(hosts, platform)) continue;
        // Preserve the existing ?item= identity across platform collisions.
        const owner = snapshots.has(id) ? 'ali' : Object.hasOwn(shortsLinks, id) ? 'coupang'
          : id === '10408470157' ? 'naver' : products.get(id)?.platform;
        if (owner && owner !== platform) continue;
        const item = product(row, platform, id, now);
        if (item) {
          products.set(id, item);
          hasFeed = true;
        }
      }
      if (section === 'ali') {
        for (const [id, row] of snapshots) {
          if (!products.has(id)) products.set(id, product(row, section, id, now));
        }
      }
    }
    if (!hasFeed) throw new Error('상품 목록이 비어 있습니다.');
    cachedFeed = feed;
    mergePartners(products, feed, now);
    const dealItems = [...products.values()].filter(p => p.expiresAt !== null);
    return {
      updatedAt: feed.updated_at,
      items: [...products.values()],
      flashIds: featuredIds(feed.flash_deals, products),
      // 기한 있는 특가(토스·오늘의집)만 센다. 종료된 특가는 가격·배지를 숨기고 목록 끝에 둔다.
      dealCounts: {
        active_deals: dealItems.filter(p => !p.expired).length,
        expired_deals: dealItems.filter(p => p.expired).length
      }
    };
  };
})();
