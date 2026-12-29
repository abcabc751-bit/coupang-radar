'use strict';

// Run with node .github/automation/tracker_test.cjs. The tracker only sees a mock fetch.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');

const file = join(__dirname, '../../assets/visitor_tracker.js');
const source = new Script(readFileSync(file, 'utf8'), { filename: file });
const base = 'https://abacus.jasoncameron.dev/hit/abcabc751-bit.github.io/coupang-radar-';
const domains = {
  coupang: ['coupang.com', 'link.coupang.com'],
  naver: ['naver.me', 'naver.com', 'brand.naver.com'],
  ali: ['aliexpress.com', 's.click.aliexpress.com'],
  toss: ['toss.im', 'sharelink.toss.im', 'toss.shopping', 'sharelink.toss.shopping', 'm.toss.shopping'],
  ohou: ['ohou.se', 'm.ohou.se', 'ozip.me', 'go.ozip.me'],
  klook: ['klook.com', 'www.klook.com']
};

function session({ ip = '192.0.2.20', noself = false, webdriver = false, userAgent = 'Mock', pendingIp = false } = {}) {
  const calls = [];
  const events = [];
  const listeners = {};
  let now = 1_800_000_000_000;
  let resolveIp;
  const cache = new Map();
  if (!pendingIp) cache.set('cr_client_ip', JSON.stringify({ ip }));
  const storage = {
    getItem: key => cache.get(key) ?? null,
    setItem: (key, value) => cache.set(key, value),
    removeItem: key => cache.delete(key)
  };
  const window = {
    URL, URLSearchParams, localStorage: storage, sessionStorage: storage,
    location: new URL('https://example.invalid/?item=test&ref=youtube' + (noself ? '&noself=1' : '')),
    navigator: { webdriver, userAgent },
    document: { readyState: 'loading', addEventListener(type, handler) { listeners[type] = handler; } },
    addEventListener() {},
    gtag(...args) { events.push(args); },
    setTimeout() { return 1; },
    clearTimeout() {},
    async fetch(url) {
      if (url === 'https://api.ipify.org?format=json') {
        return new Promise(resolve => { resolveIp = resolve; });
      }
      calls.push(url);
      return { ok: true, json: async () => ({ value: 1 }) };
    }
  };
  source.runInNewContext({ window, document: window.document, Date: { now: () => now } });
  function click(host, platform, placement, itemId) {
    const attrs = { href: 'https://' + host + '/product' };
    if (platform) Object.assign(attrs, { 'data-cr-click': '1', 'data-cr-platform': platform });
    if (placement) attrs['data-cr-placement'] = placement;
    if (itemId) attrs['data-cp-id'] = itemId;
    const anchor = { getAttribute: key => attrs[key] ?? null, hasAttribute: key => key in attrs };
    listeners.click?.({ target: { nodeType: 1, closest: () => anchor } });
  }
  async function finishIpCheck() {
    resolveIp({ ok: true, json: async () => ({ ip }) });
    await new Promise(setImmediate);
  }
  return { calls, events, tracker: window.CRVisitorTracker, click, finishIpCheck, advance(ms) { now += ms; } };
}

for (const [platform, hosts] of Object.entries(domains)) {
  const expected = [base + 'click', base + 'click-' + platform];
  for (const host of hosts) {
    const page = session();
    page.click(host);
    assert.deepEqual(page.calls, expected, host);
    page.advance(799);
    page.click(host);
    assert.deepEqual(page.calls, expected, 'duplicate ' + host);
    page.advance(1);
    page.click(host);
    assert.deepEqual(page.calls, [...expected, ...expected], 'debounce expiry ' + host);

    const unrelated = session();
    unrelated.click(host + '.example.invalid');
    unrelated.click('fake' + host.split('.').slice(-2).join('.'));
    assert.deepEqual(unrelated.calls, [], 'lookalike ' + host);
  }
  const tagged = session();
  tagged.click('example.invalid', platform);
  assert.deepEqual(tagged.calls, expected, 'data-cr-platform=' + platform);
}

// GA4 partner_click event carries platform, placement and product id (only via the same exclusion rules).
{
  const ga = session();
  ga.click('link.coupang.com', 'coupang', 'home_top1', '12345');
  assert.equal(JSON.stringify(ga.events[0]), JSON.stringify(['event', 'partner_click',
    { platform: 'coupang', placement: 'home_top1', item_id: '12345' }]));
  ga.advance(800);
  ga.click('naver.me', 'naver');
  assert.equal(JSON.stringify(ga.events[1]), JSON.stringify(['event', 'partner_click',
    { platform: 'naver', placement: 'other', item_id: '' }]));
  const silent = session({ noself: true });
  silent.click('link.coupang.com', 'coupang', 'home_top1', '12345');
  assert.deepEqual(silent.events, [], 'excluded visitor must not send GA events');
}

function visitTwice(tracker) {
  for (let i = 0; i < 2; i++) {
    tracker.trackVisit();
    tracker.trackItemLanding('test');
  }
}
const visitor = session();
visitTwice(visitor.tracker);
assert.deepEqual(visitor.calls, [base + 'visit', base + 'src-youtube', base + 'item-landing']);

const ordinary = [base + 'click', base + 'click-coupang'];
const featured = [...ordinary, base + 'click-home_top1'];
const home = session();
home.click('example.invalid', null, 'home_top1');
home.click('link.coupang.com', 'coupang', 'home_top1');
home.advance(799);
home.click('link.coupang.com', 'coupang', 'home_top1');
assert.deepEqual(home.calls, featured);
home.advance(1);
home.click('link.coupang.com', 'coupang');
home.advance(800);
home.click('link.coupang.com', 'coupang', 'unknown');
home.advance(800);
home.click('naver.me', 'naver', 'home_top1');
assert.deepEqual(home.calls, [...featured, ...ordinary, ...ordinary, base + 'click', base + 'click-naver']);
assert.equal(home.tracker.detectSource(), 'youtube');

const excluded = ['34.216.77.246', '54.245.185.117', '44.249.152.228'];
for (const options of [{ noself: true }, { webdriver: true }, { userAgent: 'Googlebot' },
  ...excluded.map(ip => ({ ip }))]) {
  const page = session(options);
  page.click('link.coupang.com', 'coupang', 'home_top1');
  page.click('sharelink.toss.shopping');
  page.tracker.trackClick('ohou');
  visitTwice(page.tracker);
  assert.deepEqual(page.calls, [], 'exclusion ' + JSON.stringify(options));
}

async function checkQueuedClicks() {
  for (const ip of ['192.0.2.20', ...excluded]) {
    const page = session({ ip, pendingIp: true });
    page.click('link.coupang.com', 'coupang', 'home_top1');
    page.advance(800);
    page.click('link.coupang.com', 'coupang');
    assert.deepEqual(page.calls, []);
    await page.finishIpCheck();
    assert.deepEqual(page.calls, excluded.includes(ip) ? [] : [...featured, ...ordinary]);
  }
}

checkQueuedClicks().then(() => {
  console.log('Tracker checks passed offline for ' + Object.keys(domains).length + ' platforms, ' +
    Object.values(domains).flat().length + ' hosts, home_top1, queued clicks, debounce, visit cooldowns and exclusions.');
}).catch(error => { console.error(error); process.exitCode = 1; });
