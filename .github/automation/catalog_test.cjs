// Exercise the real storefront with in-memory API responses. No external requests.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const row = {
  id: 'TEST-1', title: 'Fixture', source_platform: 'toss',
  image_url: 'https://shopping.toss.im/live/temp/fixture.jpg',
  affiliate_url: 'https://toss.shopping/_m/fixture', price_krw: 123,
  updated_at: '2026-12-20T17:00:00+09:00', is_hot_deal: true, is_record_low: true,
  deal_ends_at: '2026-12-21T00:00:00+09:00'
};
let now = Date.parse(row.deal_ends_at) - 1000;
const primary = {updated_at:row.updated_at, naver:[{product_id:'NAVER',name:'Naver',price:20}], items: [{product_id:'BASE',name:'Base',price_now:10}]};
const supplement = {schema:1, backup:[row], offers:[]};
let offline = false, primaryDown = false;
let requestedFeed;
const browser = {
  window:{}, location:{hostname:'cheojeogadang.kr'}, URL, AbortController, setTimeout, clearTimeout,
  Date: class extends Date { static now() { return now; } },
  fetch: async (url, options) => {
    if (/^\.?\/data\.json\?t=/.test(url)) {
      requestedFeed = url;
      return {ok:!primaryDown, json:async()=>primary};
    }
    if (url.endsWith('/main/data.json')) return {ok:true, json:async()=>primary};
    if (url.endsWith('/data.json')) return {ok:true, json:async()=>({...primary,items:[{product_id:'BACKUP',name:'Saved'}]})};
    if (offline) throw Error('offline');
    return {ok:true, json:async()=>supplement};
  }
};
vm.runInNewContext(fs.readFileSync('assets/catalog.js','utf8'), browser);
async function checkUnits(load) {
  const cases = [
    // [name, price, key, unrounded unit cost, display, extra feed fields]
    ['천연사이다 제로, 1.5L, 12개', 16710, '100ml', 16710/180, '100ml당 93원'],
    ['생수 500㎖ × 24병', 12700, '100ml', 12700/120, '100ml당 106원'],
    ['생수 500ml x 24', 12900, '100ml', 107.5, '100ml당 108원'],
    ['두유, 48개, 190ml', 13990, '100ml', 13990*100/(48*190), '100ml당 153원'],
    ['우고래빗 하루견과, 20g, 100개', 72900, '100g', 3645, '100g당 3,645원'],
    ['자연다움 퀵 오트밀, 1.8kg, 1개', 8980, '100g', 8980/18, '100g당 499원'],
    ['코멧 화장지, 1개, 16롤', 35900, '롤', 35900/16, '1롤당 2,244원'],
    ['아기물티슈 80매 × 10팩', 15000, '매', 18.75, '1매당 19원'],
    ['하루견과 50개', 29790, '개', 595.8, '1개당 596원'],
    ['주스 12팩', 12000, '팩', 1000, '1팩당 1,000원'],
    ['공급 단가', 18000, '10ml', 1500, '10ml당 1,500원', {unit_text:'10ml당 1,500원'}],
    ['공급 단가', 12000, '개', 600, '1개당 600원', {unit_note:'1개당 600원'}]
  ];
  const excluded = [
    ['포장 수 미상 사발면 85g'], ['샘플 1개'], ['생수 0ml 24개'], ['생수 500ml 1.5병'],
    ['세트 생수 500ml 12개'], ['주스 200ml 10개 + 300ml 20개'], ['사이다 500ml 6개 12개'],
    ['초콜릿 145g 3개, 145g, 3개'], ['무라벨 생수 옵션 선택 500ml 24개'],
    ['생수 300~500ml 24병'], ['과자 12개', {price_note:'구성별 가격 상이'}],
    ['과자 200g 10개입'], ['생수 2x500ml 24개'], ['기저귀 30매 2팩 3팩'],
    ['생수 정수기 2L 2개'], ['커피머신 1.5L, 2개'], ['종이컵 185ml 100개', {category:'주방·살림'}],
    ['생수 2L 24개', {suspect_price_change:true}], ['생수 2L 24개', {source_as_of:'stale'}],
    ['생수 2L 24개', {price_now:0}], ['생수 2L 24개', {deal_ends_at:'2025-01-01'}],
    ['생수 2L 24개', {unit_note:'약 100ml당 200원'}], ['복합', {unit_text:'0개당 300원'}]
  ];
  const start = primary.items.length;
  const add = (name, price_now, extra) => primary.items.push({
    name, price_now, product_id:'U'+primary.items.length, category:'식품', checked_at:row.updated_at, ...extra
  });
  for (const entry of cases) add(entry[0], entry[1], entry[5]);
  for (const [name, extra] of excluded) add(name, 12000, extra);
  const units = new Map((await load()).items.map(p=>[p.id,p]));
  cases.forEach(([name,,key,amount,text],i)=>{
    const p = units.get('U'+(start+i));
    assert.equal(p.unitKey,key,name);
    assert(Math.abs(p.unitPrice - amount) < 1e-8,name);
    assert.equal(p.unit,text,name);
  });
  const packet = p => [p.packCount,p.eachUnit,p.eachPrice];
  const noPacket = [null,null,null];
  for (const [i, expected] of [
    [0,[12,'개',1393]], [1,[24,'병',529]], [2,[24,'개',538]], [3,[48,'개',291]],
    [5,noPacket], [6,noPacket], [7,noPacket], [8,[50,'개',596]], [9,[12,'팩',1000]],
    [10,noPacket], [11,noPacket]
  ]) assert.deepEqual(packet(units.get('U'+(start+i))),expected,cases[i][0]);
  excluded.forEach(([name],i)=>{
    const p = units.get('U'+(start+cases.length+i));
    assert.deepEqual([p.unit,p.unitKey,p.unitPrice],[null,null,null],name);
    assert.deepEqual(packet(p),noPacket,name);
  });
  primary.items.length = start;
  console.log('Unit pricing checks passed:', cases.length, 'quotes,', excluded.length, 'excluded.');
}

async function check() {
  const load = browser.window.loadCatalog;
  await checkUnits(load);
  assert.equal(requestedFeed,'./data.json?t='+now);
  browser.location.pathname = '/compare/example/';
  await load();
  assert.equal(requestedFeed,'/data.json?t='+now);
  browser.location.pathname = '/';
  const lookup = (catalog) => catalog.items.find(p=>p.id===row.id);
  const sample = {name:'Price', price_now:1500, price_ref:2000, price_ref_type:'평균가',
    checked_at:row.updated_at, discount_pct:25, is_record_low:true, lowest_price_krw:1500, highest_price_krw:2000};
  for (const [id, fields] of Object.entries({
    MATCH:{}, MISMATCH:{discount_pct:72}, GUESSED:{price_ref_basis:'할인율에서 역산'},
    WHOLE:{price_now:1510}, BAD_WHOLE:{price_now:1511},
    TENTH:{price_now:1499,discount_pct:25.1}, BAD_TENTH:{discount_pct:25.1},
    NO_REF:{price_ref:null,price_prev:3000}, NO_RATE:{discount_pct:null},
    ZERO_RATE:{discount_pct:0}, BAD_REF:{price_ref_type:'미확인'},
    NO_DATE:{checked_at:null}, FUTURE:{checked_at:'2026-12-21T09:00:00+09:00'},
    YESTERDAY:{source_as_of:'12월 19일',name:'컵라면 90g 12봉',price_now:8990},
    OLD:{source_as_of:'2026. 12. 18.',name:'컵라면 90g 12봉'},
    OLD_CHECK:{checked_at:'2026-12-18T23:59:59+09:00'},
    REVIEW:{rating:4.5,review_count:9999}, REVIEW_HIGH:{rating:5,review_count:10000},
    BAD_REVIEW:{rating:5.1,review_count:1.5}, BAD_COUNT:{rating:0,review_count:-1},
    SUSPECT:{suspect_price_change:true}, STALE:{source_as_of:'stale'},
    FIRST:{price_history_len:0}, NOTLOW:{lowest_price_krw:1200},
    FLAT:{highest_price_krw:1500}, NOHIGH:{highest_price_krw:null},
    SEARCH:{affiliate_url:'https://link.coupang.com/a/abc123',affiliate_target:'search'},
    PRODUCT:{affiliate_url:'https://link.coupang.com/a/def123',affiliate_target:'product'},
    UNVERIFIED:{affiliate_url:'https://link.coupang.com/a/ghi123'},
    REJECTED:{affiliate_url:'https://invalid.example/a/xyz123',affiliate_target:'search'},
    PATH:{category:'식품 > 음료 > 차'}, GROUP:{category:'식품 > 음료 > 차', main_category:'커피·차'}
  })) primary.items.push({...sample,product_id:id,...fields});
  const prices = new Map((await load()).items.map(p=>[p.id,p]));
  assert.equal(prices.get('MATCH').savings,500);
  assert.equal(prices.get('MATCH').referenceType,'평균가');
  assert(prices.get('MATCH').recordLow);
  assert.equal(prices.get('WHOLE').discount,25);
  assert.equal(prices.get('TENTH').discount,25.1);
  assert.equal(prices.get('NO_REF').previous,3000);
  assert.equal(prices.get('YESTERDAY').eachUnit,'봉');
  assert.equal(prices.get('YESTERDAY').eachPrice,749);
  assert.equal(prices.get('OLD').unit,'100g당 139원');
  assert.equal(prices.get('OLD').eachPrice,null);
  assert.equal(prices.get('REVIEW').reviews,9999);
  assert.equal(prices.get('REVIEW').rating,4.5);
  assert(prices.get('REVIEW').reviewsCapped);
  assert(!prices.get('REVIEW_HIGH').reviewsCapped);
  for (const id of ['BAD_REVIEW','BAD_COUNT']) {
    assert.equal(prices.get(id).rating,null);
    assert.equal(prices.get(id).reviews,null);
  }
  assert.equal(prices.get('PATH').foodGroup,'차');
  assert.equal(prices.get('GROUP').foodGroup,'커피·차');
  assert.equal(prices.get('SEARCH').affiliateTarget,'search');
  assert.equal(prices.get('PRODUCT').affiliateTarget,'product');
  for (const id of ['UNVERIFIED','REJECTED']) assert.equal(prices.get(id).affiliateTarget,null);
  for (const id of ['MISMATCH','GUESSED','SUSPECT','STALE','BAD_WHOLE','BAD_TENTH',
      'NO_REF','NO_RATE','ZERO_RATE','BAD_REF','NO_DATE','FUTURE','OLD','OLD_CHECK']) {
    const p = prices.get(id);
    assert.equal(p.savings,0,id);
    assert.equal(p.discount,null,id);
    assert.equal(p.reference,null,id);
    assert(p.price > 0,id);
  }
  for (const id of ['FIRST','NOTLOW','SUSPECT','STALE','FLAT','NOHIGH']) assert(!prices.get(id).recordLow);
  primaryDown=true;
  assert((await load()).items.some(p=>p.id==='BASE'));
  primaryDown=false;
  assert.equal(lookup(await load()).price,123);
  primary.toss = [];
  assert.equal(lookup(await load()),undefined);
  primary.toss = [{...row, price_krw:null, price_source:'rankingbox.kr', price_as_of:'2026-12-20'}];
  const unpriced = await load();
  const missing = lookup(unpriced);
  assert.equal(missing.checkedAt,null);
  assert.equal(missing.source,'');
  assert.equal(missing.priceNote,'');
  assert.equal(missing.discount,null);
  assert(!unpriced.flashIds.includes(row.id));
  primary.toss = [{...row, price_as_of:'2026-12-19'}];
  assert.equal(lookup(await load()).checkedAt,'2026-12-19');
  primary.toss = [];
  supplement.backup = [];
  supplement.offers = [row];
  assert.equal(lookup(await load()).url,row.affiliate_url);
  primary.toss = [{...row, price_krw:321, updated_at:'2026-12-20T17:30:00+09:00'}];
  assert.equal(lookup(await load()).price,321);
  supplement.offers = [{...row, updated_at:'2026-12-20T18:00:00+09:00'}];
  let result = await load();
  assert.equal(result.items.filter(p=>p.id===row.id).length,1);
  assert.equal(lookup(result).price,123);
  assert.equal(lookup(result).recordLow,false);
  assert(result.flashIds.includes(row.id));
  assert.equal(result.dealCounts.active_deals,1); assert.equal(result.dealCounts.expired_deals,0);
  now += 1000;
  result = await load({cached:true});
  assert.equal(lookup(result).price,null);
  assert(!result.flashIds.includes(row.id));
  assert.equal(result.dealCounts.active_deals,0); assert.equal(result.dealCounts.expired_deals,1);
  supplement.confirmed = {updated_at:row.updated_at, revision:'a'.repeat(40)};
  primaryDown=true;
  assert((await load()).items.some(p=>p.id==='BACKUP'));
  primaryDown=false;
  offline=true;
  assert((await load()).items.some(p=>p.id==='BASE'));
  console.log('Catalog merge, backup, expiration, and offline checks passed.');
}
check().catch(error=>{console.error(error);process.exitCode=1;});
