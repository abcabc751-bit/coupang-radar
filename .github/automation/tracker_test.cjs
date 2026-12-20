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

function session({ ip = '192.0.2.20', noself = false, webdriver = false, userAgent = 'Mock' } = {}) {
  const calls = [];
  const listeners = {};
  let now = 1_800_000_000_000;
  const cache = new Map([['cr_client_ip', JSON.stringify({ ip })]]);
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
    async fetch(url) {
      calls.push(url);
      return { ok: true, json: async () => ({ value: 1 }) };
    }
  };
  source.runInNewContext({ window, document: window.document, Date: { now: () => now } });
  function click(host, platform) {
    const attrs = { href: 'https://' + host + '/product' };
    if (platform) Object.assign(attrs, { 'data-cr-click': '1', 'data-cr-platform': platform });
    const anchor = { getAttribute: key => attrs[key] ?? null, hasAttribute: key => key in attrs };
    listeners.click?.({ target: { nodeType: 1, closest: () => anchor } });
  }
  return { calls, tracker: window.CRVisitorTracker, click, advance(ms) { now += ms; } };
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

function visitTwice(tracker) {
  for (let i = 0; i < 2; i++) {
    tracker.trackVisit();
    tracker.trackItemLanding('test');
  }
}
const visitor = session();
visitTwice(visitor.tracker);
assert.deepEqual(visitor.calls, [base + 'visit', base + 'src-youtube', base + 'item-landing']);

const excluded = ['34.216.77.246', '54.245.185.117', '44.249.152.228'];
for (const options of [{ noself: true }, { webdriver: true }, { userAgent: 'Googlebot' },
  ...excluded.map(ip => ({ ip }))]) {
  const page = session(options);
  page.click('sharelink.toss.shopping');
  page.tracker.trackClick('ohou');
  visitTwice(page.tracker);
  assert.deepEqual(page.calls, [], 'exclusion ' + JSON.stringify(options));
}

console.log('Tracker checks passed offline for ' + Object.keys(domains).length + ' platforms, ' +
  Object.values(domains).flat().length + ' hosts, click debounce, visit cooldowns and exclusions.');
