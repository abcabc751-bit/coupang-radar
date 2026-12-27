"""Publish a data-only overlay and its status report on the dedicated branch."""
import argparse
import base64
import hashlib
import http.client
import json
import os
import re
import subprocess
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from partner_rows import clean, extract, LINKS

ROOT = Path(__file__).resolve().parents[2]
REPO = 'abcabc751-bit/coupang-radar'
OWNER = 257247341
TARGET = '/contents/partner-feed.json'
STATUS = '/contents/STATUS.md'
BRANCH = 'catalog-feed'
KST = timezone(timedelta(hours=9))
MARKETS = {'coupang': '쿠팡', 'naver': '네이버', 'ali': '알리익스프레스',
           'toss': '토스', 'ohou': '오늘의집', 'klook': '클룩'}


def api(path, payload=None, missing=False):
    # No redirects. Never construct hosts or request paths from issue content.
    headers = {'User-Agent': 'cheojeogadang-catalog', 'Accept': 'application/vnd.github+json'}
    if os.getenv('GH_TOKEN'):
        headers['Authorization'] = 'Bearer ' + os.environ['GH_TOKEN']
    body = None if payload is None else json.dumps(payload).encode()
    if body:
        headers['Content-Type'] = 'application/json'
    for attempt in range(3):
        conn = http.client.HTTPSConnection('api.github.com', timeout=18)
        try:
            conn.request('GET' if body is None else 'PUT', '/repos/' + REPO + path, body, headers)
            response = conn.getresponse()
            if missing and response.status == 404:
                return None
            if response.status in (200, 201):
                return json.loads(response.read())
            if response.status < 500:
                raise RuntimeError(f'GitHub API HTTP {response.status}')
        except (OSError, http.client.HTTPException):
            if attempt == 2:
                raise RuntimeError('GitHub API connection failed') from None
        finally:
            conn.close()
        time.sleep(2 ** attempt)
    raise RuntimeError('GitHub API unavailable')


def records(path):
    for page in range(1, 51):
        entries = api(f'{path}&per_page=100&page={page}')
        yield from entries
        if len(entries) < 100:
            return
    raise RuntimeError('GitHub record limit exceeded, preserving previous feed')


def trusted(item):
    return (item.get('user', {}).get('id') == OWNER and
            item.get('author_association') == 'OWNER' and not item.get('pull_request'))


def submissions(handoffs=None):
    for issue in records('/issues?state=open&creator=abcabc751-bit&sort=created&direction=asc'):
        if not trusted(issue):
            continue
        number = int(issue['number'])
        yield number, issue.get('body') or ''
        for comment in records(f'/issues/{number}/comments?sort=created&direction=asc'):
            if trusted(comment):
                if handoffs is not None:
                    updated = kst(comment.get('updated_at'))
                    cid = comment.get('id')
                    if updated and type(cid) is int and cid > 0:
                        handoffs.append((updated, number, cid))
                yield number, comment.get('body') or ''
    # A publisher can also commit a complete partner file instead of posting a comment.
    for name in sorted(LINKS):
        for file in sorted(ROOT.glob(name + '_products*.json')):
            if file.is_symlink() or not re.fullmatch(r'[a-z]+_products(?:_expanded)?(?:_\d{8})?\.json', file.name):
                continue
            raw = json.loads(file.read_text('utf-8-sig'))
            rows = raw['items'] if isinstance(raw, dict) else raw
            if not isinstance(rows, list) or not all(isinstance(r, dict) and r.get('source_platform') == name for r in rows):
                raise ValueError('Invalid partner file')
            yield 0, '~~~json\n' + json.dumps(rows, ensure_ascii=False) + '\n~~~'


def stamp(row):
    value = row.get('updated_at') or row.get('collected_at') or row.get('checked_at') or row.get('verified_at')
    return datetime.fromisoformat(value).timestamp() if value else 0


def market_rows(primary, store):
    rows = primary.get('items' if store == 'coupang' else store, [])
    return rows['items'] if isinstance(rows, dict) else rows


def compile_feed(primary, sources, previous=None):
    if not primary.get('items') or not primary.get('naver'):
        raise ValueError('Missing core feed, preserving previous snapshot')
    main, backup, selected, warnings = {}, {}, {}, []
    for store in sorted(LINKS):
        for row in market_rows(primary, store):
            key = str(row.get('id') or row.get('product_id'))
            if key in main:
                raise ValueError('Duplicate primary ID')
            main[key] = (store, row)
            if store not in ('coupang', 'naver'):
                try:
                    backup[key] = clean(row, store)
                except (ValueError, KeyError, TypeError):
                    warnings.append(f'{store} backup row rejected')
    # Preserve the last partner snapshot if an older collector omits a whole section.
    # An explicit empty array in data.json intentionally clears that store's backup.
    for row in (previous or {}).get('backup', []):
        store = row['source_platform']
        if store not in primary and row['id'] not in main:
            backup[row['id']] = clean(row, store)

    accepted = 0
    for number, body in sources:
        if number and not re.search(r'"affiliate_url"\s*:', body):
            continue
        rows, problems = extract(body)
        warnings.extend(f'Issue {number}: {s}' if number else s for s in problems)
        for row in rows:
            key = row['id']
            store = row['source_platform']
            if stamp(row) > time.time() + 300:
                warnings.append(f'Issue {number}: future timestamp')
                continue
            accepted += 1
            # Never redirect an existing product, including the old Shorts aliases.
            known = main.get(key)
            if known:
                if known[0] != store:
                    warnings.append(f'Issue {number}: ID belongs to another platform')
                    continue
                # Accept a newer observation only when the same original link is preserved.
                if (known[1].get('affiliate_url') != row['affiliate_url'] or
                        stamp(row) <= stamp(known[1])):
                    continue
            if not known and primary.get(store) == [] and stamp(row) <= stamp(primary):
                continue
            if (key in backup and not known) or re.fullmatch(r'(?:ali|nv)\d+', key):
                continue
            old = selected.get(key)
            if old and old['source_platform'] != store:
                warnings.append(f'Issue {number}: ambiguous ID')
                continue
            if not old or stamp(row) >= stamp(old):
                selected[key] = row
    result = {'schema': 1, 'offers': list(selected.values()), 'backup': list(backup.values())}
    return result, accepted, warnings


def encode(feed):
    return (json.dumps(feed, ensure_ascii=False, sort_keys=True, separators=(',', ':')) + '\n').encode()


def kst(value):
    try:
        dt = datetime.fromisoformat(value)
        return dt.astimezone(KST) if dt.tzinfo else None
    except (ValueError, TypeError, OverflowError):
        return None


def deadline_summary(rows, now):
    """(진행 중, 종료, 기한 없음) — deal_ends_at 이 있는 행만 기한을 판정한다."""
    deadlines = [kst(r.get('deal_ends_at')) for r in rows]
    ended = sum(d is not None and d <= now for d in deadlines)
    unknown = deadlines.count(None)
    return len(deadlines) - ended - unknown, ended, unknown


def render_status(primary, result, warnings, revision, now, handoffs=()):
    """Use only counts, normalized dates and a validated commit ID in public Markdown."""
    if not re.fullmatch('[0-9a-f]{40}', revision):
        raise ValueError('Invalid main revision')
    base = 'https://github.com/' + REPO
    updated = kst(primary.get('updated_at'))
    when = updated.strftime('%Y-%m-%d %H:%M:%S KST') if updated else '시각 미확인'
    counts = {key: len(market_rows(primary, key)) for key in MARKETS}
    active, ended, unknown = deadline_summary(market_rows(primary, 'ohou'), now)
    t_active, t_ended, t_unknown = deadline_summary(market_rows(primary, 'toss'), now)
    rows = ['# 최저가당 상품 동기화 현황', '',
            f'- 확인한 main 커밋 [{revision[:7]}]({base}/commit/{revision})',
            f'- 상품 데이터 갱신 시각 {when}',
            f'- 보완 목록 {len(result["offers"]):,}건 · 백업 {len(result["backup"]):,}건 · 검증 경고 {len(warnings):,}건']
    if handoffs:
        at, number, cid = max(handoffs)
        rows.append(f'- 최근 소유자 댓글 [이슈 #{number:d}]({base}/issues/{number:d}#issuecomment-{cid:d})'
                    f' · {at:%Y-%m-%d %H:%M:%S} KST')
    rows.extend(['', '## data.json 기준 상품 수', '', '| 판매처 | 상품 수 |', '|---|---:|'])
    rows.extend(f'| {name} | {counts[key]:,} |' for key, name in MARKETS.items())
    rows.extend([f'| **합계** | **{sum(counts.values()):,}** |', '',
                 f'오늘의집 특가 기한은 동기화 당시 기준으로 종료 전 {active:,}건, 종료 {ended:,}건, 미확인 {unknown:,}건입니다.',
                 f'토스쇼핑 특가 기한은 동기화 당시 기준으로 종료 전 {t_active:,}건, 종료 {t_ended:,}건, 기한 없음 {t_unknown:,}건입니다.',
                 '', '운영 배포 결과는 GitHub Actions의 Pages 실행 내역에 표시됩니다.', '',
                 f'[GitHub Actions]({base}/actions) · [쇼츠 상품](https://cheojeogadang.kr/#shorts) · '
                 f'[기록 이력]({base}/commits/{BRANCH}/STATUS.md)', ''])
    return '\n'.join(rows).encode()


def publish_file(path, raw, current, message):
    if path not in (TARGET, STATUS):
        raise ValueError('Unexpected output path')
    if current and base64.b64decode(current['content']) == raw:
        return
    payload = {'message': message, 'branch': BRANCH, 'content': base64.b64encode(raw).decode()}
    if current:
        payload['sha'] = current['sha']
    written = api(path, payload)
    if written['content']['path'] != path.split('/')[-1]:
        raise RuntimeError('Unexpected output path')
    verified = api(path + '?ref=' + written['commit']['sha'])
    if base64.b64decode(verified['content']) != raw:
        raise RuntimeError('Published file differs from the checked content')


def sync_geo_facts():
    """Keep llms.txt and geo/data/facts.json derived from data.json on every publish.

    Reuses the workflow token; failures are reported as a warning so the catalog
    overlay publish is never blocked by the GEO summary step.
    """
    try:
        import geo_facts
        facts = geo_facts.collect(geo_facts.load_primary())
        changed = geo_facts.publish(geo_facts.generated(facts), facts['total'])
        print('GEO facts: ' + (', '.join(changed) if changed else 'no changes'))
    except Exception as error:  # noqa: BLE001 - catalog publishing must continue
        print('::warning::GEO facts sync skipped: ' + type(error).__name__)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--publish', action='store_true')
    args = parser.parse_args()
    if args.publish and (os.getenv('GITHUB_REPOSITORY') != REPO or
                         os.getenv('GITHUB_REF') != 'refs/heads/main' or not os.getenv('GH_TOKEN')):
        raise RuntimeError('Publishing requires the production workflow')
    current = api(TARGET + '?ref=' + BRANCH, missing=True)
    previous = json.loads(base64.b64decode(current['content'])) if current else None
    primary = json.loads((ROOT / 'data.json').read_text('utf-8-sig'))
    handoffs = []
    result, accepted, warnings = compile_feed(primary, submissions(handoffs), previous)
    # Point to a previously published Git blob. Do not duplicate the raw feed.
    digest = hashlib.sha256(encode(primary)).hexdigest()
    confirmed = (previous or {}).get('confirmed', {})
    if args.publish or digest != confirmed.get('digest'):
        revision = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip()
    if digest != confirmed.get('digest'):
        for field in ('items', 'naver'):
            if not all(row.get('product_id') or row.get('id') for row in primary[field]):
                raise ValueError('Incomplete core dataset, preserving prior revision')
        if not stamp(primary):
            raise ValueError('Missing feed timestamp')
        confirmed = {'revision': revision, 'updated_at': primary['updated_at'], 'digest': digest}
    result['confirmed'] = confirmed
    raw = encode(result)
    if len(raw) > 950_000:
        raise ValueError('Overlay too large, previous version retained')
    changed = result != previous
    if args.publish:
        if changed:
            publish_file(TARGET, raw, current, '검증된 제휴 상품 목록 자동 갱신')
        # A main code push or elapsed deadline can change only the report.
        report = render_status(primary, result, warnings, revision, datetime.now(KST), handoffs)
        existing = api(STATUS + '?ref=' + BRANCH, missing=True)
        publish_file(STATUS, report, existing, '상품 동기화 현황 자동 기록')
        sync_geo_facts()
    status = 'Updated' if changed and args.publish else 'Dry run' if not args.publish else 'No changes'
    summary = (f"{status} | valid input rows {accepted} | new items {len(result['offers'])} | "
               f"backup {len(result['backup'])} | warnings {len(warnings)}")
    print(summary)
    for warning in sorted(set(warnings))[:20]:
        print('::warning::' + warning)
    if os.getenv('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as out:
            print('## Partner catalog\n\n' + summary, file=out)


if __name__ == '__main__':
    main()
