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
const browser = {
  window:{}, location:{hostname:'cheojeogadang.kr'}, URL, AbortController, setTimeout, clearTimeout,
  Date: class extends Date { static now() { return now; } },
  fetch: async (url, options) => {
    if (url.startsWith('./data.json?')) return {ok:!primaryDown, json:async()=>primary};
    if (url.endsWith('/main/data.json')) return {ok:true, json:async()=>primary};
    if (url.endsWith('/data.json')) return {ok:true, json:async()=>({...primary,items:[{product_id:'BACKUP',name:'Saved'}]})};
    if (offline) throw Error('offline');
    return {ok:true, json:async()=>supplement};
  }
};
vm.runInNewContext(fs.readFileSync('assets/catalog.js','utf8'), browser);
async function check() {
  const load = browser.window.loadCatalog;
  const lookup = (catalog) => catalog.items.find(p=>p.id===row.id);
  const sample = {name:'Price', price_now:1500, price_ref:2000, price_ref_type:'평균가',
    discount_pct:25, is_record_low:true, lowest_price_krw:1500, highest_price_krw:2000};
  for (const [id, fields] of Object.entries({
    MATCH:{}, MISMATCH:{discount_pct:72}, GUESSED:{price_ref_basis:'할인율에서 역산'},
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
  assert.equal(prices.get('PATH').foodGroup,'차');
  assert.equal(prices.get('GROUP').foodGroup,'커피·차');
  assert.equal(prices.get('SEARCH').affiliateTarget,'search');
  assert.equal(prices.get('PRODUCT').affiliateTarget,'product');
  for (const id of ['UNVERIFIED','REJECTED']) assert.equal(prices.get(id).affiliateTarget,null);
  for (const id of ['MISMATCH','GUESSED','SUSPECT','STALE']) assert.equal(prices.get(id).savings,0);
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
  now += 1000;
  result = await load({cached:true});
  assert.equal(lookup(result).price,null);
  assert(!result.flashIds.includes(row.id));
  supplement.confirmed = {updated_at:row.updated_at, revision:'a'.repeat(40)};
  primaryDown=true;
  assert((await load()).items.some(p=>p.id==='BACKUP'));
  primaryDown=false;
  offline=true;
  assert((await load()).items.some(p=>p.id==='BASE'));
  console.log('Catalog merge, backup, expiration, and offline checks passed.');
}
check().catch(error=>{console.error(error);process.exitCode=1;});
