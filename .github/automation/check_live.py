"""Read-only GitHub Pages probe. Never evaluates scripts, follows links or requests images."""
import argparse
import http.client
import json
import math
import os
import re
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from partner_rows import LINKS

ROOT = Path(__file__).resolve().parents[2]
HOST = 'cheojeogadang.kr'
CODE = ('index.html', 'assets/catalog.js', 'assets/shop.js', 'assets/visitor_tracker.js')
SEO = ('deals/', 'sitemap.xml', 'rss.xml', 'robots.txt', 'llms.txt', 'llms-full.txt')
FILES = (*CODE, 'data.json', *SEO)
DOMAINS = {
    'coupang': ('coupang.com',),
    'naver': ('naver.me', 'naver.com'),
    'ali': ('aliexpress.com',),
    'toss': ('toss.shopping', 'toss.im'),
    'ohou': ('ohou.se', 'ozip.me'),
    'klook': ('klook.com',),
}


def fetch(path):
    # HTTPSConnection deliberately does not follow redirects or load subresources.
    conn = http.client.HTTPSConnection(HOST, timeout=12)
    try:
        route = '/' if path == 'index.html' else '/' + path
        conn.request('GET', f'{route}?noself=1&check={time.time_ns()}',
                     headers={'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'})
        response = conn.getresponse()
        if response.status != 200:
            return None
        limit = 12 * 1024 * 1024
        raw = response.read(limit + 1)
        if len(raw) > limit or response.length:
            return None
        return raw.decode('utf-8-sig').replace('\r\n', '\n')
    except (OSError, http.client.HTTPException, UnicodeError):
        return None
    finally:
        conn.close()


def valid_link(value, platform):
    if not isinstance(value, str) or re.search(r'[\s\\\x00-\x1f]', value):
        return False
    try:
        u = urlsplit(value)
        host = u.hostname or ''
        return (u.scheme == 'https' and not u.username and not u.password
                and '@' not in u.netloc and u.port in (None, 443)
                and bool(u.path.strip('/') or u.query)
                and any(host == root or host.endswith('.' + root) for root in DOMAINS[platform]))
    except ValueError:
        return False


def stamp(data):
    date = datetime.fromisoformat(data['updated_at'])
    if date.utcoffset() is None:
        raise ValueError
    return date.astimezone(timezone.utc)


def check_feed(raw, revision, report, warnings, errors):
    feed = json.loads(raw)
    updated = stamp(feed)
    age = (datetime.now(timezone.utc) - updated).total_seconds()
    report.append(f'Feed age in minutes: {int(age / 60)}')
    if age > 14400:
        warnings.append('Price feed delay exceeds four hours. Check the collection schedule and account.')
    elif age > 120 * 60:
        warnings.append('Price feed is more than two hours old. Check the external collector.')
    if age < -300:
        warnings.append('Feed timestamp is in the future.')
    if revision:
        local = json.loads((ROOT / 'data.json').read_text(encoding='utf-8-sig'))
        # Concurrent price pushes are normal. Reject only a deployment behind the checkout.
        if updated < stamp(local):
            errors.append('Published data.json predates the checked-out feed.')

    seen = set()
    affiliate_summary = ''
    report.extend(['', '| Feed | Rows | Missing prices | Missing photos | Duplicate IDs | Invalid rows | Bad links |',
                   '|---|---:|---:|---:|---:|---:|---:|'])
    for platform in DOMAINS:
        rows = feed.get('items' if platform == 'coupang' else platform, [])
        if platform == 'ali' and isinstance(rows, dict):
            rows = rows.get('items')
        if not isinstance(rows, list):
            errors.append(f'{platform} feed has an invalid format.')
            continue
        if not rows and platform != 'klook':
            errors.append(f'{platform} feed is missing or empty.')
        counts = Counter()
        shortcuts = set()
        for row in rows:
            if not isinstance(row, dict):
                counts['invalid'] += 1
                continue
            key = row.get('id')
            if key is None:
                key = row.get('product_id')
            identity = str(key).strip() if type(key) in (int, str) else ''
            title = row.get('title_ko') or row.get('title') or row.get('name')
            source = row.get('source_platform') or row.get('platform') or platform
            if source == 'aliexpress':
                source = 'ali'
            if not identity or not isinstance(title, str) or not title.strip() or source != platform:
                counts['invalid'] += 1
            if identity and identity in seen:
                counts['dup'] += 1
            if identity:
                seen.add(identity)
            price = next((row.get(k) for k in ('price_krw', 'price_now', 'price') if row.get(k) is not None), None)
            if type(price) not in (int, float) or not math.isfinite(price) or price <= 0:
                counts['price'] += 1
            if not (row.get('image') or row.get('image_url')):
                counts['photo'] += 1
            legacy = {'coupang': 'coupang_url', 'naver': 'short_url', 'ali': 'tracking_link'}
            link = row.get('affiliate_url') or row.get(legacy.get(platform, 'url')) or row.get('url')
            if not valid_link(link, platform):
                counts['link'] += 1
            if platform == 'coupang':
                affiliate = row.get('affiliate_url')
                if isinstance(affiliate, str) and re.fullmatch('https://' + LINKS['coupang'], affiliate, re.ASCII):
                    shortcuts.add(affiliate)
                    counts['affiliate'] += 1
                    target = row.get('affiliate_target')
                    if target in ('product', 'search'):
                        counts[target] += 1
        report.append(f"| {platform} | {len(rows)} | {counts['price']} | {counts['photo']} | "
                      f"{counts['dup']} | {counts['invalid']} | {counts['link']} |")
        if counts['dup'] or counts['invalid'] or counts['link']:
            errors.append(f'{platform} has duplicate IDs, malformed products or invalid purchase links.')
        if rows and counts['price'] == len(rows):
            errors.append(f'{platform} has no valid prices.')
        elif counts['price'] or counts['photo']:
            warnings.append(f'{platform} has incomplete price or photo data.')
        if platform == 'coupang':
            unclassified = counts['affiliate'] - counts['product'] - counts['search']
            affiliate_summary = (f"Coupang affiliate links: {counts['affiliate']}/{len(rows)} "
                                 f"(product: {counts['product']}, search: {counts['search']}, unknown: {unclassified})")
            if len(shortcuts) < len(rows):
                warnings.append('Coupang affiliate links are missing, malformed or duplicated.')
            if counts['search']:
                warnings.append(f"{counts['search']} Coupang links lead to search results.")
    report.append(f'\nUnique feed IDs: {len(seen)} (excludes static Ali snapshots).')
    if affiliate_summary:
        report.append(affiliate_summary)


def check_code(pages, errors):
    home, catalog, shop, tracker = (pages[key] for key in CODE)
    if not all(key in home for key in (*CODE[1:], 'naver-site-verification', 'color-scheme')):
        errors.append('Home page lacks essential scripts or metadata.')
    if not all(key in shop for key in ('data-cr-click="1"', 'data-cr-platform=')):
        errors.append('Purchase tracking attributes missing.')
    if not all(key in tracker for key in ('abcabc751-bit.github.io', 'noself', 'data-cr-click', 'onDocClick')):
        errors.append('Tracker namespace, exclusion or click listener missing.')
    # Static wiring check only. Do not submit test events to the production counters.
    simplified = tracker.replace(r'\.', '.')
    for platform, roots in DOMAINS.items():
        lines = [line for line in simplified.splitlines() if f"return '{platform}'" in line]
        for root in roots:
            prefix, suffix = root.split('.')
            supported = any(root in line or (prefix + '.(' in line and suffix in line) for line in lines)
            if root not in catalog or not supported or 'coupang-radar-click-' + platform not in tracker:
                errors.append(f'Catalog or click tracking support missing for {root}.')


def probe(revision):
    errors, warnings, report = [], [], []
    with ThreadPoolExecutor(max_workers=4) as pool:
        pages = dict(zip(FILES, pool.map(fetch, FILES)))
    for path, body in pages.items():
        if not body or not body.strip():
            errors.append(f'{path} is unavailable, empty or invalid.')
        elif revision and path in CODE:
            try:
                if body != (ROOT / path).read_text(encoding='utf-8-sig'):
                    errors.append(f'{path} differs from the checkout.')
            except (OSError, UnicodeError):
                errors.append(f'Cannot read checked-out {path}.')
    report.append(f'Available endpoints: {sum(bool(v) for v in pages.values())}/{len(FILES)}')
    if all(pages[k] for k in CODE):
        check_code(pages, errors)
    if pages['data.json']:
        try:
            check_feed(pages['data.json'], revision, report, warnings, errors)
        except (ValueError, TypeError, KeyError, OSError, OverflowError, RecursionError, AttributeError):
            errors.append('Malformed live or checked-out data.json or missing timestamp.')
    return errors, warnings, report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--revision', nargs='?', const=True, help='Compare with the current checkout, optionally passing its SHA')
    parser.add_argument('--wait', type=int, default=0, help='Retry failed checks for up to N seconds')
    args = parser.parse_args()
    deadline = time.monotonic() + max(args.wait, 0)
    while True:
        errors, warnings, report = probe(bool(args.revision))
        remaining = deadline - time.monotonic()
        if not errors or remaining <= 0:
            break
        print('Waiting for GitHub Pages propagation.', flush=True)
        time.sleep(min(12, remaining))
    # Use only fixed strings, trusted resource names and numeric aggregates in Actions output.
    print('\n'.join(report))
    for message in warnings:
        print('::warning::' + message)
    for message in errors:
        print('::error::' + message)
    status = 'Failed' if errors else 'Passed'
    summary = os.environ.get('GITHUB_STEP_SUMMARY')
    if summary:
        try:
            with open(summary, 'a', encoding='utf-8') as stream:
                stream.write(f'## Live site check · {status}\n\n' + '\n'.join(report) + '\n\n')
                for message in errors + warnings:
                    stream.write('- ' + message + '\n')
        except OSError:
            print('::warning::Cannot write the job summary.')
    return int(bool(errors))


if __name__ == '__main__':
    raise SystemExit(main())
