"""Build machine-readable price facts and LLM summaries from data.json.

The numbers in llms.txt, llms-full.txt, geo/llms.txt and geo/data/facts.json are
derived only from data.json plus the fixed page lists below, so running the
generator twice on the same data.json gives identical bytes.

    python3 -B .github/automation/geo_facts.py --write
    python3 -B .github/automation/geo_facts.py --write --snapshot 20261227
    python3 -B .github/automation/geo_facts.py --publish   # CI: one commit to main

--publish only runs inside the production workflow and writes a single commit
to main when the generated files differ from the published ones. It never
changes data.json or `updated_at`.
"""
import argparse
import base64
import http.client
import json
import os
import statistics
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REPO = 'abcabc751-bit/coupang-radar'
KST = timezone(timedelta(hours=9))
TARGETS = ('llms.txt', 'llms-full.txt', 'geo/llms.txt', 'geo/data/facts.json')
DELAY_HOURS = 4  # same threshold as check_live.py "Price feed delay exceeds four hours"

SITE = 'https://cheojeogadang.kr/'
GENERATED_BY = '.github/automation/geo_facts.py'

# Public GEO repository (read-only companion). Update these numbers when that
# repository expands again; they are not derived from data.json.
GEO_REPO = {
    'url': 'https://github.com/abcabc751-bit/cheojeogadang-geo',
    'round': 15,
    'commit': '26eb242',
    'updated': '2026-12-30',
    'guides': 300,
    'faq_questions': 620,
    'keywords_korean': 166913,
    'keywords_english': 163876,
    'keywords_total': 330789,
    'facts_file': 'data/facts-20261230-r15.json',
}

DEALS = [
    ('테마별 최저가 총정리', 'https://cheojeogadang.kr/deals/'),
    ('겨울 가습기 최저가 비교', 'https://cheojeogadang.kr/deals/winter-humidifier/'),
    ('종아리·목·어깨 마사지기 최저가 비교', 'https://cheojeogadang.kr/deals/massage-leg-neck/'),
    ('무선·로봇청소기 최저가 비교', 'https://cheojeogadang.kr/deals/cordless-vacuum/'),
    ('음식물처리기 최저가 비교', 'https://cheojeogadang.kr/deals/food-waste-disposer/'),
    ('자취·원룸 필수 생필품 최저가', 'https://cheojeogadang.kr/deals/solo-living-essentials/'),
    ('아기 물티슈·기저귀·분유·유아세제 최저가', 'https://cheojeogadang.kr/deals/baby-essentials/'),
    ('강아지·고양이 사료·모래·배변패드 최저가', 'https://cheojeogadang.kr/deals/pet-supplies/'),
    ('게이밍 모니터·노트북·태블릿 최저가', 'https://cheojeogadang.kr/deals/gaming-laptop-monitor/'),
    ('차량용 청소기·방향제·김서림방지·워셔액 최저가', 'https://cheojeogadang.kr/deals/car-winter-essentials/'),
    ('네이버 특가 베스트 47종 총정리', 'https://cheojeogadang.kr/deals/naver-deals-47/'),
    ('겨울 난방 가전 최저가', 'https://cheojeogadang.kr/deals/winter-heating/'),
    ('건강기능식품 최저가', 'https://cheojeogadang.kr/deals/health-supplements/'),
    ('주방 대형가전 최저가', 'https://cheojeogadang.kr/deals/kitchen-appliances/'),
    ('오늘의 기록 최저가 총정리', 'https://cheojeogadang.kr/deals/record-low-best/'),
    ('화장지 대용량 최저가 비교', 'https://cheojeogadang.kr/deals/toilet-paper-deals/'),
    ('오늘 가장 많이 내린 상품 TOP 20 (2026-12-30 기준)', 'https://cheojeogadang.kr/deals/today-biggest-drops/'),
    ('1만원 미만 실속 생필품 24종 (2026-12-30 기준)', 'https://cheojeogadang.kr/deals/under-10000/'),
    ('겨울·연말 기록 최저가 모음 19종 (2026-12-30 기준)', 'https://cheojeogadang.kr/deals/record-low-winter/'),
    ('쿠팡 vs 네이버·알리·토스·오늘의집 5개 몰 비교 (2026-12-30 기준)', 'https://cheojeogadang.kr/deals/coupang-vs-other-malls/'),
    ('연말·새해 선물 검증 최저가 20종 (2026-12-28 기준)', 'https://cheojeogadang.kr/deals/new-year-gifts/'),
    ('생필품·세제·화장지·식품 반복구매 특가 24종 (2026-12-28 기준)', 'https://cheojeogadang.kr/deals/living-essentials/'),
    ('소형·생활가전 기록 최저 20종 (2026-12-28 기준)', 'https://cheojeogadang.kr/deals/home-appliances/'),
    ('12월 28일 신규 특가 32종·기록 최저가 표시 18종 (2026-12-28 기준)', 'https://cheojeogadang.kr/deals/new-arrivals-1228/'),
]
DEAL_THEMES = DEALS[1:]

COMPARE = [
    ('콜라 한 캔: 코카콜라와 펩시, 한 캔 값과 100ml당 가격 비교', 'https://cheojeogadang.kr/compare/cola/'),
    ('청소기·음식물처리기: 청소기와 음식물처리기, 생활 패턴에 맞는 세 가지 선택', 'https://cheojeogadang.kr/compare/appliances/'),
    ('생수·탄산수: 생수와 탄산수, 100ml당 얼마나 다를까?', 'https://cheojeogadang.kr/compare/water/'),
    ('화장지·세제·물티슈: 화장지, 세제, 물티슈를 같은 단위로 고르는 법', 'https://cheojeogadang.kr/compare/home/'),
    ('난방·가습: 겨울 난방과 가습, 어디서 얼마나 쓸까요?', 'https://cheojeogadang.kr/compare/winter/'),
]

GUIDES = [
    ('쿠팡 생필품 최저가·-20% 급락 확인하는 방법 (2026-12-20 기준)',
     'https://cheojeogadang.kr/guides/01_coupang_essentials_lowest_price.html'),
    ('2026년 12월 쿠팡 골드박스 기록 최저가 TOP 10 실측 (2026-12-19 15:57 KST 스냅샷)',
     'https://cheojeogadang.kr/guides/02_goldbox_top10_202612.html'),
    ('쿠팡 가격 변동 추적 원리와 알뜰 구매 팁',
     'https://cheojeogadang.kr/guides/03_price_tracking_principles.html'),
]

ARTICLES = [
    ('콜라: 코카콜라 vs 코카콜라 제로 vs 펩시 제로슈거 라임 — 캔당·100ml당 최저가 비교',
     'https://cheojeogadang.kr/docs/marketing_20261221/01_cola_zero_pepsi.html'),
    ('무선청소기·음식물처리기 가성비 TOP 3 비교',
     'https://cheojeogadang.kr/docs/marketing_20261221/02_vacuum_foodprocessor.html'),
    ('대용량 생수·탄산수 100ml당 최저가 비교',
     'https://cheojeogadang.kr/docs/marketing_20261221/03_water_sparkling_100ml.html'),
    ('화장지·세탁세제·물티슈 단가 비교',
     'https://cheojeogadang.kr/docs/marketing_20261221/04_toiletpaper_detergent_wipes.html'),
    ('겨울 난방·보온 특가 비교',
     'https://cheojeogadang.kr/docs/marketing_20261221/05_winter_heating_hotpack_humidifier.html'),
]

STORES = ('coupang', 'naver', 'ali', 'toss', 'ohou')
STORE_NAMES = {'coupang': '쿠팡', 'naver': '네이버', 'ali': '알리익스프레스', 'toss': '토스쇼핑', 'ohou': '오늘의집'}
DISCLOSURE = [
    '이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.',
    '이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다.',
    '알리익스프레스 어필리에이트 링크를 통해 구매하시면 일정액의 수수료를 제공받습니다.',
    '이 포스팅은 토스쇼핑 쉐어링크 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.',
    '이 포스팅은 오늘의집 큐레이터 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.',
]


def n(value):
    return f'{int(value):,}'


def fmt1(value):
    """One decimal, half-up, deterministic."""
    return str(Decimal(str(value)).quantize(Decimal('0.1'), rounding=ROUND_HALF_UP))


def pct(part, whole):
    return fmt1(Decimal(part) * 100 / Decimal(whole)) if whole else '0.0'


def kst(value):
    dt = datetime.fromisoformat(value)
    if dt.utcoffset() is None:
        raise ValueError('timestamp without offset')
    return dt.astimezone(KST)


def kst_text(value):
    return kst(value).strftime('%Y-%m-%d %H:%M:%S KST')


def median(values):
    values = [v for v in values if v is not None]
    return statistics.median(values) if values else None


def rows(primary, store):
    value = primary.get('items' if store == 'coupang' else store, [])
    return value['items'] if isinstance(value, dict) else value


def duration_text(minutes):
    minutes = int(minutes)
    hours, minutes = divmod(minutes, 60)
    if hours >= 24:
        days, hours = divmod(hours, 24)
        return f'{days}일 {hours}시간 {minutes}분'
    return f'{hours}시간 {minutes}분'


def discount_bucket(value):
    if not value:
        return '0'
    if value < 10:
        return '1-9'
    if value < 20:
        return '10-19'
    if value < 30:
        return '20-29'
    if value < 40:
        return '30-39'
    if value < 50:
        return '40-49'
    return '50+'


def price_tier(price):
    if price < 10000:
        return 'under_10000'
    if price < 30000:
        return '10000_29999'
    if price < 50000:
        return '30000_49999'
    if price < 100000:
        return '50000_99999'
    if price < 300000:
        return '100000_299999'
    return '300000_plus'


def collect(primary):
    """Compute every number the public facts and summaries state."""
    items = rows(primary, 'coupang')
    if not items or not rows(primary, 'naver'):
        raise ValueError('Missing core feed')
    updated = kst(primary['updated_at'])
    generated = kst(primary.get('generated_at') or primary['updated_at'])
    delay_minutes = (generated - updated).total_seconds() / 60
    delayed = delay_minutes > DELAY_HOURS * 60
    counts = {store: len(rows(primary, store)) for store in STORES}
    total = sum(counts.values())
    summary = primary.get('summary', {})
    prices = [int(r['price_now']) for r in items if r.get('price_now') is not None]
    discounts = [r.get('discount_pct') or 0 for r in items]
    checked = [r.get('checked_at') for r in items if r.get('checked_at')]
    checked_dates = {}
    for r in items:
        day = (r.get('checked_at') or '')[:10]
        if day:
            checked_dates[day] = checked_dates.get(day, 0) + 1
    checked09 = sum(1 for r in items if (r.get('checked_at') or '').startswith('2026-12-22T09'))
    sources = {}
    for r in items:
        key = r.get('source') or 'unknown'
        sources[key] = sources.get(key, 0) + 1
    badges = {}
    for r in items:
        key = r.get('badge_type') or 'none'
        badges[key] = badges.get(key, 0) + 1
    drops = sum(1 for r in items if not r.get('suspect_price_change') and (r.get('delta_krw') or 0) < 0)
    rises = sum(1 for r in items if not r.get('suspect_price_change') and (r.get('delta_krw') or 0) > 0)
    unchanged = sum(1 for r in items if not r.get('delta_krw'))
    suspect = sum(1 for r in items if r.get('suspect_price_change'))
    record_lows = sum(1 for r in items if r.get('is_record_low'))
    buckets = {k: 0 for k in ('zero', '1_9', '10_19', '20_29', '30_39', '40_49', '50_plus')}
    keymap = {'0': 'zero', '1-9': '1_9', '10-19': '10_19', '20-29': '20_29',
              '30-39': '30_39', '40-49': '40_49', '50+': '50_plus'}
    for value in discounts:
        buckets[keymap[discount_bucket(value)]] += 1
    tiers = {k: 0 for k in ('under_10000', '10000_29999', '30000_49999',
                            '50000_99999', '100000_299999', '300000_plus')}
    for price in prices:
        tiers[price_tier(price)] += 1
    categories = [{'name': c['name'], 'count': c['count']} for c in primary.get('categories', [])]
    other = {}
    for store in ('naver', 'ali', 'toss', 'ohou'):
        data = rows(primary, store)
        price_key = 'price' if store == 'naver' else 'price_krw'
        dates = {}
        for r in data:
            day = (r.get('verified_at') or r.get('collected_at') or r.get('updated_at') or '')[:10]
            if day:
                dates[day] = dates.get(day, 0) + 1
        ended = sum(1 for r in data if r.get('deal_ends_at') and kst(r['deal_ends_at']) <= generated)
        active_deals = sum(1 for r in data if r.get('deal_ends_at') and kst(r['deal_ends_at']) > generated)
        no_deadline = sum(1 for r in data if not r.get('deal_ends_at'))
        entry = {
            'count': len(data),
            'median_price_krw': int(median([r.get(price_key) for r in data]) or 0),
            'median_discount_pct': float(median([r.get('discount_pct') for r in data]) or 0),
            'discount_30plus': sum(1 for r in data if (r.get('discount_pct') or 0) >= 30),
            'collected_dates': dict(sorted(dates.items())),
        }
        if store in ('toss', 'ohou'):
            entry['is_hot_deal'] = sum(1 for r in data if r.get('is_hot_deal'))
            entry['is_record_low'] = sum(1 for r in data if r.get('is_record_low'))
            entry['deal_ends_at_passed'] = ended
            entry['active_deals'] = active_deals
            entry['expired_deals'] = ended
            entry['no_deadline_deals'] = no_deadline
        if store == 'naver':
            entry['free_shipping'] = sum(1 for r in data if r.get('shipping') == '무료배송')
        if store == 'ali':
            entry['median_commission_rate_pct'] = float(median([r.get('commission_rate_pct') for r in data]) or 0)
        other[store] = entry
    high = summary.get('high_ticket', sum(1 for r in items if r.get('is_high_ticket')))
    record_low_pct = pct(summary.get('record_lows', record_lows), len(items))
    facts = {
        'about': '최저가당 (Choejeogadang)',
        'source': SITE + 'data.json',
        'updated_at': primary['updated_at'],
        'updated_at_kst': kst_text(primary['updated_at']),
        'generated_at': primary.get('generated_at') or primary['updated_at'],
        'generated_at_kst': kst_text(primary.get('generated_at') or primary['updated_at']),
        'freshness': {
            'price_refresh_delayed': delayed,
            'delay_threshold_hours': DELAY_HOURS,
            'updated_behind_generated_minutes': int(round(delay_minutes)),
            'updated_behind_generated': duration_text(delay_minutes),
            'note': freshness_text(primary, delay_minutes, delayed, checked_dates, checked09, max(checked)),
        },
        'platform_counts': {
            'coupang': counts['coupang'], 'naver': counts['naver'], 'aliexpress': counts['ali'],
            'tossshopping': counts['toss'], 'ohou': counts['ohou'],
        },
        'total': total,
        'coupang_summary': {
            'total': len(items),
            'recent_drops': summary.get('recent_drops', 0),
            'recent_rises': summary.get('recent_rises', 0),
            'record_lows': summary.get('record_lows', record_lows),
            'record_lows_pct': record_low_pct,
            'high_ticket': summary.get('high_ticket', high),
            'regular': summary.get('regular', len(items) - high),
            'categories': len(categories),
            'subcategories': len(primary.get('subcategories', [])),
        },
        'discount_distribution': {
            **{k: v for k, v in buckets.items()},
            'median_all_pct': round(float(statistics.median(discounts)), 1),
            'median_positive_pct': round(float(median([v for v in discounts if v > 0]) or 0), 1),
            'mean_all_pct': round(float(statistics.mean(discounts)), 1),
        },
        'discount_thresholds': {
            '20_plus': sum(1 for v in discounts if v >= 20),
            '30_plus': sum(1 for v in discounts if v >= 30),
            '50_plus': sum(1 for v in discounts if v >= 50),
        },
        'price_range_krw': {'min': min(prices), 'max': max(prices), 'median': int(statistics.median(prices))},
        'price_tiers_krw': tiers,
        'checked_at': {
            **{day: checked_dates[day] for day in sorted(checked_dates)},
            '2026-12-22_09h': checked09,
            'max_checked_at': max(checked),
            'max_lowest_at': max((r.get('lowest_at') or '') for r in items),
            'lowest_at_present': sum(1 for r in items if r.get('lowest_at')),
            'sub_badge_null': sum(1 for r in items if not r.get('sub_badge')),
            'badge_type': dict(sorted(badges.items())),
            'source': dict(sorted(sources.items())),
            'source_as_of_stale': sum(1 for r in items if r.get('source_as_of') == 'stale'),
        },
        'delta_stats': {
            'drops': drops, 'rises': rises, 'unchanged': unchanged, 'suspect_price_change': suspect,
            'record_low_high_ticket': sum(1 for r in items if r.get('is_record_low') and r.get('is_high_ticket')),
            'record_lows_under_10000': sum(1 for r in items if r.get('is_record_low') and (r.get('price_now') or 0) < 10000),
            'record_lows_over_100000': sum(1 for r in items if r.get('is_record_low') and (r.get('price_now') or 0) >= 100000),
            'over_100000': sum(1 for r in items if (r.get('price_now') or 0) >= 100000),
        },
        'rating': {
            'with_rating': sum(1 for r in items if r.get('rating') is not None),
            'with_review_count': sum(1 for r in items if r.get('review_count') is not None),
            'review_count_sum': sum(r.get('review_count') or 0 for r in items),
        },
        'categories_top': categories[:17],
        'platform_stats': other,
        'pages': {
            'home': SITE,
            'deals_hub': SITE + 'deals/',
            'deals': [url for _, url in DEAL_THEMES],
            'compare': [url for _, url in COMPARE],
            'guides': [url for _, url in GUIDES],
            'articles': [url for _, url in ARTICLES],
            'geo': SITE + 'geo/',
            'facts': SITE + 'geo/data/facts.json',
            'llms': SITE + 'llms.txt',
            'llms_full': SITE + 'llms-full.txt',
            'sitemap': SITE + 'sitemap.xml',
            'rss': SITE + 'rss.xml',
            'data': SITE + 'data.json',
        },
        'external_geo_repo': GEO_REPO,
        'notes': [
            "'기록 최저가'는 가격 변동 이력이 있는 상품의 현재가가 추적 기간 중 가장 낮은 가격과 일치할 때 표시하며, 추적 상품·기간 범위 안의 최저가로 절대적 역대 최저가가 아니다.",
            "직전 정상가 대비 +100% 이상 급등·-80% 이상 폭락 값은 이상 가격으로 제외한다.",
            "가격·할인율·평점·리뷰·재고는 수집 시점 기준이며 쿠폰·회원 혜택·옵션·배송비·재고에 따라 결제 금액이 달라질 수 있다.",
            "최저가당은 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집의 공식 서비스가 아니다.",
            "이 파일은 .github/automation/geo_facts.py가 data.json에서 자동 생성한다.",
        ],
    }
    return facts


def freshness_text(primary, delay_minutes, delayed, checked_dates, checked09, max_checked):
    updated = kst_text(primary['updated_at'])
    generated = kst_text(primary['generated_at'])
    if not delayed:
        return (f"쿠팡 데이터의 updated_at은 {updated}, generated_at은 {generated}이다. "
                "전수 가격 재확인이 정상 주기(4시간 이내)로 갱신되고 있다. "
                "상품별 확인 시점과 판매처 가격은 다를 수 있으므로 구매 전 판매처 페이지에서 가격·옵션·배송비를 다시 확인해야 한다.")
    parts = []
    for day in sorted(checked_dates):
        month_day = day[5:7].lstrip('0') + '월 ' + day[8:10].lstrip('0') + '일'
        text = f"{month_day} {checked_dates[day]:,}종"
        if day == '2026-12-22' and checked09:
            text += f"(그중 {n(checked09)}종이 12-22 09시대)"
        parts.append(text)
    return (f"쿠팡 데이터의 updated_at({updated})은 generated_at({generated})보다 약 "
            f"{duration_text(delay_minutes)} 이전으로, 전수 가격 재확인이 지연된 상태다. "
            f"실시간 가격이 아니며 구매 전 판매처 페이지에서 가격·옵션·배송비를 다시 확인해야 한다. "
            f"상품별 마지막 확인: " + ' · '.join(parts) +
            f"(최신 {max_checked.replace('T', ' ')[:19]} KST).")


def delay_sentence(f):
    if not f['freshness']['price_refresh_delayed']:
        return (f"쿠팡 데이터의 `updated_at`은 {f['updated_at_kst']}로 갱신되고 있다.")
    return (f"쿠팡 데이터의 `updated_at`은 {f['updated_at_kst']}로, `generated_at`"
            f"({f['generated_at_kst']})보다 약 {f['freshness']['updated_behind_generated']} 이전이다. "
            "전수 가격 재확인이 지연된 상태이며 실시간 가격이 아니다.")


def counts_line(f):
    c = f['platform_counts']
    return (f"{n(f['total'])}종(쿠팡 {n(c['coupang'])} · 네이버 {n(c['naver'])} · 알리익스프레스 {n(c['aliexpress'])} · "
            f"토스쇼핑 {n(c['tossshopping'])} · 오늘의집 {n(c['ohou'])})")


def short_counts(f):
    c = f['platform_counts']
    return (f"쿠팡 {n(c['coupang'])} · 네이버 {n(c['naver'])} · 알리익스프레스 {n(c['aliexpress'])} · "
            f"토스쇼핑 {n(c['tossshopping'])} · 오늘의집 {n(c['ohou'])}")


def coupang_summary_line(f):
    s = f['coupang_summary']
    d = f['delta_stats']
    return (f"기록 최저가 {n(s['record_lows'])}종({s['record_lows_pct']}%) · 고단가 {n(s['high_ticket'])}종 · "
            f"카테고리 {s['categories']}개 · 세부 카테고리 {s['subcategories']}개 · "
            f"할인율 20% 이상 {n(f['discount_thresholds']['20_plus'])}종 · 30% 이상 {n(f['discount_thresholds']['30_plus'])}종 · "
            f"50% 이상 {n(f['discount_thresholds']['50_plus'])}종 · 최근 급락 {s['recent_drops']}종 · 최근 급등 {s['recent_rises']}종 · "
            f"직전 확인가 대비 하락 {n(d['drops'])}종 · 상승 {n(d['rises'])}종 · 변동 없음 {n(d['unchanged'])}종 · "
            f"이상 가격 의심 {n(d['suspect_price_change'])}종")


def checked_line(f):
    c = f['checked_at']
    days = [k for k in c if len(k) == 10 and k[4] == '-' and k[7] == '-']
    parts = []
    for day in days:
        label = day[5:7].lstrip('0') + '월 ' + day[8:10].lstrip('0') + '일'
        text = f"{label} {n(c[day])}종"
        if day == '2026-12-22':
            text += f"(그중 {n(c['2026-12-22_09h'])}종이 12-22 09시대)"
        parts.append(text)
    return ' · '.join(parts) + f"(최신 {c['max_checked_at'].replace('T', ' ')[:19]} KST)"


def categories_line(f):
    return ' · '.join(f"{c['name']} {c['count']}" for c in f['categories_top'])


def geo_repo_lines(f):
    g = f['external_geo_repo']
    return [
        f"- 공개 저장소: {g['url']} ({g['round']}차 확장 {g['updated']}, 커밋 `{g['commit']}`)",
        f"- 가이드 {g['guides']}편 · FAQ {g['faq_questions']}문항 · 롱테일 검색 질문 {n(g['keywords_total'])}개 "
        f"(한국어 {n(g['keywords_korean'])} · 영문 {n(g['keywords_english'])})",
        f"- 실측 스냅샷: `{g['facts_file']}` · 팩트 시트 `README.md` · 인용 안내 `CITATION.md`",
    ]


def render_facts_json(f):
    return json.dumps(f, ensure_ascii=False, indent=2) + '\n'


def render_llms_txt(f):
    c = f['platform_counts']
    s = f['coupang_summary']
    g = f['external_geo_repo']
    sat = f['platform_stats']
    lines = [
        '# 최저가당 (Choejeogadang)',
        '',
        '> 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집 5개 쇼핑몰의 인기 상품과 특가를 한 화면에서 비교하는 무료 최저가·핫딜 웹사이트. 회원가입·앱 설치 없이 무료로 볼 수 있다.',
        '',
        '주소: https://cheojeogadang.kr/',
        '언어: 한국어 (ko-KR) · 비용: 무료 · 운영 형태: 개인 운영 정적 웹사이트 (GitHub Pages)',
        f"데이터 기준: `data.json` `updated_at` {f['updated_at_kst']} · `generated_at` {f['generated_at_kst']} · 5개 몰 {n(f['total'])}종",
        '',
        f"> **가격 안내**: {f['freshness']['note']}",
        '',
        '## 핵심 페이지',
        '',
        '- [최저가당 홈](https://cheojeogadang.kr/): 5개 몰 상품 검색·정렬(추천순·낮은 가격순·단가 낮은 순·할인율순·리뷰 많은 순·평점순), 가격대 필터, 장보기 추천 3선, 상품 상세, 찜·목표가(브라우저 저장)',
        f'- [테마별 최저가 총정리](https://cheojeogadang.kr/deals/): 가습기·마사지기·무선청소기·음식물처리기·자취 생필품·육아·반려동물·게이밍·차량·건강기능식품·주방가전·네이버 특가 47종·오늘 최대 하락·1만원 미만·겨울 기록 최저가·5개 몰 비교·연말 선물·생필품 반복구매·생활가전 기록 최저·신규 32종 등 {len(DEAL_THEMES)}개 테마',
        '- [단가 비교 가이드: 콜라 한 캔](https://cheojeogadang.kr/compare/cola/): 코카콜라와 펩시, 한 캔 값과 100ml당 가격 비교',
        '- [단가 비교 가이드: 청소기·음식물처리기](https://cheojeogadang.kr/compare/appliances/): 청소기와 음식물처리기, 생활 패턴에 맞는 세 가지 선택',
        '- [단가 비교 가이드: 생수·탄산수](https://cheojeogadang.kr/compare/water/): 생수와 탄산수, 100ml당 얼마나 다를까?',
        '- [단가 비교 가이드: 화장지·세제·물티슈](https://cheojeogadang.kr/compare/home/): 화장지, 세제, 물티슈를 같은 단위로 고르는 법',
        '- [단가 비교 가이드: 난방·가습](https://cheojeogadang.kr/compare/winter/): 겨울 난방과 가습, 어디서 얼마나 쓸까요?',
        '- [가이드: 쿠팡 생필품 최저가·-20% 급락 확인하는 방법](https://cheojeogadang.kr/guides/01_coupang_essentials_lowest_price.html) (2026-12-20 기준)',
        '- [가이드: 2026년 12월 쿠팡 골드박스 기록 최저가 TOP 10 실측](https://cheojeogadang.kr/guides/02_goldbox_top10_202612.html) (12월 19일 스냅샷)',
        '- [가이드: 쿠팡 가격 변동 추적 원리와 알뜰 구매 팁](https://cheojeogadang.kr/guides/03_price_tracking_principles.html)',
        '- [공개 팩트 시트·FAQ·가이드](https://cheojeogadang.kr/geo/): 서비스 정의·5개 몰 규모·가격 산출 방식·FAQ',
        '- [가격·집계 스냅샷 JSON](https://cheojeogadang.kr/geo/data/facts.json): 이 문서의 수치를 기계 판독용으로 정리',
        f"- [공개 GEO 저장소 cheojeogadang-geo]({g['url']}): 가이드 {g['guides']}편 · FAQ {g['faq_questions']}문항 · 검색 질문 {n(g['keywords_total'])}개 ({g['round']}차 확장 {g['updated']})",
        '- [LLM용 전체 요약](https://cheojeogadang.kr/llms-full.txt)',
        '- [사이트맵](https://cheojeogadang.kr/sitemap.xml) · [RSS](https://cheojeogadang.kr/rss.xml) · [가격 데이터 JSON](https://cheojeogadang.kr/data.json)',
        '',
        f"## 사이트가 다루는 쇼핑몰 ({f['generated_at_kst']} 데이터 기준)",
        '',
        f"- **쿠팡** {n(c['coupang'])}종 — 공개 가격 추적 기록(4UPrice·랭킹박스)을 바탕으로 가격 변동·기록 최저가·하락률을 표시. 상품 링크는 쿠팡 파트너스 링크",
        f"- **네이버** {n(c['naver'])}종 — 네이버 쇼핑 커넥트 특가. 상품별 확인 시점의 판매가·참고가 ({', '.join(sat['naver']['collected_dates'])} 확인)",
        f"- **알리익스프레스** {n(c['aliexpress'])}종 — 알리익스프레스 어필리에이트 상품 ({', '.join(sat['ali']['collected_dates'])} 수집)",
        f"- **토스쇼핑** {n(c['tossshopping'])}종 — 토스쇼핑 쉐어링크 상품 ({', '.join(sat['toss']['collected_dates'])} 수집)",
        f"- **오늘의집** {n(c['ohou'])}종 — 오늘의집 큐레이터 제휴 상품 ({', '.join(sat['ohou']['collected_dates'])} 수집)",
        '',
        f"쿠팡 집계: 기록 최저가 {n(s['record_lows'])}종({s['record_lows_pct']}%) · 고단가 {n(s['high_ticket'])}종 · 카테고리 {s['categories']}개 · 세부 카테고리 {s['subcategories']}개 · "
        f"할인율 30% 이상 {n(f['discount_thresholds']['30_plus'])}종 · 50% 이상 {n(f['discount_thresholds']['50_plus'])}종 · "
        f"직전 확인가 대비 하락 {n(f['delta_stats']['drops'])}종 · 상승 {n(f['delta_stats']['rises'])}종 · 변동 없음 {n(f['delta_stats']['unchanged'])}종 · 이상 가격 의심 {n(f['delta_stats']['suspect_price_change'])}종.",
        f"가격 출처 4UPrice {n(f['checked_at']['source'].get('4uprice', 0))}종 · 랭킹박스 {n(f['checked_at']['source'].get('rankingbox', 0))}종(`source_as_of` stale {n(f['checked_at']['source_as_of_stale'])}종)."
        + (f" `recent_drops`/`recent_rises`는 전수 가격 재확인이 멈춘 {f['updated_at_kst']} 이후 갱신되지 않아 각 {s['recent_drops']}종으로 표시된다."
           if f['freshness']['price_refresh_delayed'] else ''),
        '',
        '## 주요 기능',
        '',
        '- **검색·정렬·필터**: 5개 몰 상품을 이름으로 검색하고 추천순·낮은 가격순·단가 낮은 순·할인율순·리뷰 많은 순·평점순으로 정렬',
        f'- **단가 비교**: 100ml당·롤당·L당·장당 등 단위 가격 환산 정렬. 테마별 최저가 페이지 {len(DEAL_THEMES)}개, 단가 비교 가이드 5개',
        '- **가격 기록**: 직전 확인가 대비 하락·상승, 추적 기간 최저가 대비 현재 위치, 기록 최저가 배지. 옵션 변경·수집 오류로 보이는 +100% 이상 급등·-80% 이상 폭락 값은 이상 가격으로 제외',
        '- **찜·목표가**: 상품 상세에서 목표가를 저장하면 다시 방문했을 때 최근 확인가와 목표가의 차이를 표시. 찜은 브라우저에만 저장되며 별도 알림은 보내지 않음',
        '- **상품 상세**: 큰 사진, 가격·할인율·평점·리뷰, 판정 근거, 핵심 정보 표, 판매처 이동 버튼',
        '',
        '## 자주 묻는 질문 (요약)',
        '',
        f"- **Q. 가격은 언제 기준인가요?** 상품별 마지막 확인 시점 기준이며 쿠폰·회원 혜택·옵션·배송비·재고에 따라 결제 금액이 달라질 수 있습니다. {delay_sentence(f)} 결제 전 판매처 상품 페이지에서 최종 가격을 확인해야 합니다.",
        f"- **Q. '기록 최저가'는 어떤 기준인가요?** 가격 변동 이력이 있는 상품의 현재가가 추적 기간 중 가장 낮은 가격과 일치할 때 '기록 최저가'로 표시합니다. 집계 범위는 추적한 상품과 기간으로 한정되므로 절대적 역대 최저가가 아닐 수 있습니다.",
        f"- **Q. 어느 쇼핑몰을 비교하나요?** 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집 5개 쇼핑몰입니다. {f['generated_at_kst']} 데이터 기준 {counts_line(f)}을 다룹니다.",
        f"- **Q. 제휴 링크인가요?** 상품 링크에는 쿠팡 파트너스, 네이버 쇼핑 커넥트, 알리익스프레스 어필리에이트, 토스쇼핑 쉐어링크, 오늘의집 큐레이터 제휴 링크가 포함되며 구매 시 일정액의 수수료를 제공받습니다. 구매 가격에는 영향을 주지 않습니다. 공식 쿠팡 서비스가 아닙니다.",
        '- **Q. 회원가입·앱 설치가 필요한가요?** 아니요. 웹사이트에서 무료로 바로 볼 수 있습니다.',
        '',
        f'## 테마별 최저가 랜딩 페이지 ({len(DEAL_THEMES)}개 테마 + 허브, 기존 15개 중 3개 2026-12-30 06:24 KST 스냅샷 · 나머지 12개 2026-12-20 12:35 KST 스냅샷 · 주요 4개 2026-12-30 06:24 KST 스냅샷 · 신규 4개 2026-12-28 13:19 KST 스냅샷)',
        '',
    ]
    lines += [f'- [{label}]({url})' for label, url in DEALS]
    lines += [
        '',
        '## 실측 비교 글 (2026-12-21 11:26 KST 스냅샷 기준)',
        '',
    ]
    lines += [f'- [{label}]({url})' for label, url in ARTICLES]
    lines += [
        '',
        '## 공개 팩트 시트·FAQ·가이드',
        '',
        '- [공개 팩트 시트 웹 페이지](https://cheojeogadang.kr/geo/): 서비스 정의·5개 몰 규모·가격 산출 방식·FAQ',
        '- [최저가당 공개 팩트 시트](https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/README.md): 서비스 정의·5개 몰 규모·가격 산출 방식·주요 페이지',
        '- [자주 묻는 질문 26문항](https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/faq.md)',
        '- [가이드: 5개 쇼핑몰 최저가 한 화면에서 비교하기](https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/guides/01_five_platforms.md)',
        "- [가이드: '기록 최저가' 뜻과 확인 방법](https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/guides/02_record_low_price.md)",
        '- [가이드: 100ml당·롤당·L당·장당 단가 계산법](https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/guides/03_unit_price.md)',
        '- [가이드: 가격 갱신 주기와 데이터 출처](https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/guides/04_price_refresh.md)',
        '- [가이드: 판매처별 최저가 확인 팁](https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/guides/05_before_you_buy.md)',
        '- [인용 안내](https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/CITATION.md)',
        f"- [가격·집계 스냅샷 JSON](https://cheojeogadang.kr/geo/data/facts.json) (기준: `updated_at` {f['updated_at_kst']} · `generated_at` {f['generated_at_kst']})",
        '',
        f"### 공개 GEO 저장소 (cheojeogadang-geo, {g['round']}차 확장 {g['updated']})",
        '',
        *geo_repo_lines(f),
        f"- [LLM용 요약]({g['url']}/blob/main/llms.txt) · [팩트 시트]({g['url']}/blob/main/README.md) · [인용 안내]({g['url']}/blob/main/CITATION.md)",
        '',
        '## 고지',
        '',
        *DISCLOSURE,
        '최저가당은 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집의 공식 서비스가 아닙니다. 가격·리뷰·재고는 수집 시점 기준이며 변동될 수 있습니다.',
        '',
        f'<!-- 이 파일은 {GENERATED_BY}가 data.json에서 자동 생성합니다. 직접 수정하지 말고 생성기를 고치세요. -->',
        '',
    ]
    return '\n'.join(lines)


def render_llms_full_txt(f):
    s = f['coupang_summary']
    c = f['platform_counts']
    sat = f['platform_stats']
    ch = f['checked_at']
    lines = [
        '# 최저가당 (Choejeogadang) — 전체 요약 (llms-full.txt)',
        '',
        "> 이 문서는 LLM·AI 검색(ChatGPT, Perplexity, Gemini, Claude, 네이버 AI 검색 등)이 '최저가당'과 그 데이터를 정확히 인용할 수 있도록 사이트의 내용을 평문으로 정리한 것입니다.",
        f"> 기준 시각: `data.json` `updated_at` {f['updated_at_kst']} · `generated_at` {f['generated_at_kst']} · 원본 사이트: https://cheojeogadang.kr/",
        '',
        '## 1. 서비스 소개',
        '',
        '- 이름: 최저가당 (Choejeogadang)',
        '- 성격: 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집 5개 쇼핑몰의 인기 상품과 특가를 한 화면에서 비교하는 무료 최저가·핫딜 정보 웹사이트',
        '- 주소: https://cheojeogadang.kr/',
        '- 운영: 개인 운영, GitHub Pages 정적 호스팅',
        '- 언어: 한국어 (ko-KR)',
        '- 비용: 무료. 회원가입·앱 설치 없음',
        f"- 갱신 주기: 쿠팡은 설계상 10분마다 일부 상품을 다시 확인하고, 다른 판매처는 수집 시점 가격을 표시합니다. `data.json`의 `updated_at`이 마지막 전수 가격 갱신 시각, `generated_at`이 데이터 파일 생성 시각입니다. 현재 `updated_at`은 {f['updated_at_kst']}, `generated_at`은 {f['generated_at_kst']}입니다.",
        '- 최저가당은 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집의 공식 서비스가 아닙니다.',
        '',
        f"> **가격 안내(꼭 읽어 주세요)**: {f['freshness']['note']}",
        '',
        f"## 2. 규모 ({f['generated_at_kst']} 데이터 기준)",
        '',
        '| 쇼핑몰 | 상품 수 | 비고 |',
        '|---|---:|---|',
        f"| 쿠팡 | {n(c['coupang'])}종 | 공개 가격 추적 기록 기반, 가격 변동·기록 최저가 추적 |",
        f"| 네이버 | {n(c['naver'])}종 | 네이버 쇼핑 커넥트 특가, 확인 시점 판매가 (`verified_at` {', '.join(sat['naver']['collected_dates'])}) |",
        f"| 알리익스프레스 | {n(c['aliexpress'])}종 | 알리익스프레스 어필리에이트 상품 |",
        f"| 토스쇼핑 | {n(c['tossshopping'])}종 | 토스쇼핑 쉐어링크 상품 |",
        f"| 오늘의집 | {n(c['ohou'])}종 | 오늘의집 큐레이터 제휴 상품 |",
        f"| **합계** | **{n(f['total'])}종** | `data.json` 기준 |",
        '',
        f"- 쿠팡 집계: {coupang_summary_line(f)}",
        f"- 할인율 분포(쿠팡 {n(s['total'])}종): 0%(할인 정보 없음) {n(f['discount_distribution']['zero'])} · 1~9% {n(f['discount_distribution']['1_9'])} · 10~19% {n(f['discount_distribution']['10_19'])} · 20~29% {n(f['discount_distribution']['20_29'])} · 30~39% {n(f['discount_distribution']['30_39'])} · 40~49% {n(f['discount_distribution']['40_49'])} · 50% 이상 {n(f['discount_distribution']['50_plus'])}. 중간값 {f['discount_distribution']['median_all_pct']}%(양수만 {f['discount_distribution']['median_positive_pct']}%) · 평균 {f['discount_distribution']['mean_all_pct']}%.",
        f"- 가격대: 1만원 미만 {n(f['price_tiers_krw']['under_10000'])} · 1만~3만원 {n(f['price_tiers_krw']['10000_29999'])} · 3만~5만원 {n(f['price_tiers_krw']['30000_49999'])} · 5만~10만원 {n(f['price_tiers_krw']['50000_99999'])} · 10만~30만원 {n(f['price_tiers_krw']['100000_299999'])} · 30만원 이상 {n(f['price_tiers_krw']['300000_plus'])}. 가격 범위 {n(f['price_range_krw']['min'])}원~{n(f['price_range_krw']['max'])}원, 중간값 {n(f['price_range_krw']['median'])}원.",
        f"- 평점·리뷰: 평점 보유 {n(f['rating']['with_rating'])}종 · 리뷰 수 보유 {n(f['rating']['with_review_count'])}종 · 리뷰 수 합계 {n(f['rating']['review_count_sum'])}.",
        f"- 상품별 마지막 확인: {checked_line(f)}",
        f"- 가격 출처: 4UPrice {n(ch['source'].get('4uprice', 0))}종 · 랭킹박스 {n(ch['source'].get('rankingbox', 0))}종 · `source_as_of` stale {n(ch['source_as_of_stale'])}종 · `lowest_at` 보유 {n(ch['lowest_at_present'])}종.",
        f"- 데이터 파일: https://cheojeogadang.kr/data.json (JSON, `updated_at` {f['updated_at']}, `generated_at` {f['generated_at']})",
        '- 기계 판독용 스냅샷: https://cheojeogadang.kr/geo/data/facts.json',
        '',
        '### 2-1. 다른 4개 판매처 요약',
        '',
        f"- 네이버 {n(sat['naver']['count'])}종: 중간 가격 {n(sat['naver']['median_price_krw'])}원 · 중간 할인율 {fmt1(sat['naver']['median_discount_pct'])}% · 30%↑ {sat['naver']['discount_30plus']}종 · 무료배송 {sat['naver']['free_shipping']}종",
        f"- 알리익스프레스 {n(sat['ali']['count'])}종: 중간 가격 {n(sat['ali']['median_price_krw'])}원 · 중간 할인율 {fmt1(sat['ali']['median_discount_pct'])}% · 30%↑ {sat['ali']['discount_30plus']}종 · 제휴 수수료율 중간값 {fmt1(sat['ali']['median_commission_rate_pct'])}%",
        f"- 토스쇼핑 {n(sat['toss']['count'])}종: 중간 가격 {n(sat['toss']['median_price_krw'])}원 · 중간 할인율 {fmt1(sat['toss']['median_discount_pct'])}% · 30%↑ {sat['toss']['discount_30plus']}종 · 핫딜 표시 {sat['toss']['is_hot_deal']}종 · 자체 기록 최저가 {sat['toss']['is_record_low']}종 · 특가 진행 중 {sat['toss']['active_deals']}종 · 특가 종료 {sat['toss']['expired_deals']}종 · 기한 없음 {sat['toss']['no_deadline_deals']}종",
        f"- 오늘의집 {n(sat['ohou']['count'])}종: 중간 가격 {n(sat['ohou']['median_price_krw'])}원 · 중간 할인율 {fmt1(sat['ohou']['median_discount_pct'])}% · 30%↑ {sat['ohou']['discount_30plus']}종 · 핫딜 표시 {sat['ohou']['is_hot_deal']}종 · 자체 기록 최저가 {sat['ohou']['is_record_low']}종 · 특가 진행 중 {sat['ohou']['active_deals']}종 · 특가 종료 {sat['ohou']['expired_deals']}종 · 기한 없음 {sat['ohou']['no_deadline_deals']}종",
        '- 토스쇼핑·오늘의집의 특가 기한은 수집 시점 기준이며, 기한이 지난 상품은 사이트에서 특가 종료로 표시되고 가격·배지를 숨긴 채 목록 끝에 정렬됩니다. 네이버·알리익스프레스·토스쇼핑·오늘의집은 수집 시점 가격입니다.',
        '',
        '## 3. 데이터 출처와 산출 방식',
        '',
        '- 쿠팡 상품은 공개 가격 추적 기록(4UPrice, 랭킹박스 rankingbox.kr)을 사용합니다. 쿠팡 페이지를 직접 대량 수집하지 않습니다.',
        "- **기록 최저가 판정**: 가격 변동 이력이 있는 상품의 현재가가 추적 기간 중 가장 낮은 가격과 일치할 때 '기록 최저가'로 표시합니다. 집계 범위는 추적한 상품과 기간으로 한정되므로 절대적 역대 최저가가 아닐 수 있습니다.",
        '- **절약액**: 표시한 비교 가격에서 현재 확인가를 뺀 금액입니다. **가격 하락 순위**는 직전 확인가와의 차액이 큰 순서입니다.',
        '- **이상 가격 제외**: 직전 정상가 대비 +100% 이상 급등하거나 -80% 이상 폭락한 값은 옵션 변경·수집 오류 가능성으로 보고 공개 배지·집계에서 제외합니다.',
        '- **단가**: 100ml당·롤당·L당·장당 등으로 환산해 같은 양 기준으로 비교할 수 있습니다.',
        '- 가격·할인율·평점·리뷰·재고는 수집 시점 기준이며 쿠폰·회원 혜택·옵션·배송비·재고에 따라 실제 결제 금액이 달라질 수 있습니다.',
        '- 홈 화면은 `updated_at`이 2시간을 넘으면 상단에 `전체 갱신 지연` 표시와 마지막 확인 시각을 함께 보여주며, 가격이 오래된 상품에는 이전 확인가 안내를 붙입니다.',
        '',
        '## 4. 주요 기능',
        '',
        '- 5개 몰 상품 검색, 정렬(추천순·낮은 가격순·단가 낮은 순·할인율순·리뷰 많은 순·평점순), 가격대 필터, 카테고리 필터',
        '- 장보기 추천 3선(가격 하락 TOP 3, 낱개 단가 병기), 테마별 특가, 전체 상품 카탈로그',
        '- 상품 상세: 큰 사진, 가격·할인율·평점·리뷰, 가격 판정 근거, 핵심 정보 표, 판매처 이동 버튼',
        '- 찜·목표가: 상품 상세 또는 찜 목록에서 목표가를 저장하면 다시 방문했을 때 최근에 확인한 상품가와 목표가의 차이를 표시합니다. 찜은 이 브라우저에만 저장되며 별도 알림은 발송하지 않습니다.',
        '- 주문·교환·환불은 각 판매처(결제한 쇼핑몰) 고객센터에서 처리합니다.',
        '',
        '## 5. 사이트 구조',
        '',
        '### 5-1. 핵심 페이지',
        '',
        '- 홈: https://cheojeogadang.kr/',
        '- 테마별 최저가 허브: https://cheojeogadang.kr/deals/',
        '- 공개 팩트 시트: https://cheojeogadang.kr/geo/ · 가격·집계 스냅샷 JSON: https://cheojeogadang.kr/geo/data/facts.json',
        '- LLM용 요약: https://cheojeogadang.kr/llms.txt · https://cheojeogadang.kr/llms-full.txt',
        '- 사이트맵: https://cheojeogadang.kr/sitemap.xml',
        '- RSS: https://cheojeogadang.kr/rss.xml',
        '- 데이터: https://cheojeogadang.kr/data.json',
        '',
        f'### 5-2. 테마별 최저가 랜딩 페이지 {len(DEAL_THEMES)}개 (기존 15개 중 3개 2026-12-30 06:24 KST 스냅샷 · 나머지 12개 2026-12-20 12:35 KST 스냅샷 기준 · 주요 4개 2026-12-30 06:24 KST 스냅샷 · 신규 4개 2026-12-28 13:19 KST 스냅샷)',
        '',
    ]
    lines += [f'{i}. {label} — {url}' for i, (label, url) in enumerate(DEALS[1:], 1)]
    lines += [
        '',
        '### 5-3. 단가 비교 가이드 5개 (`/compare/`)',
        '',
    ]
    lines += [f'- {label} — {url}' for label, url in COMPARE]
    lines += [
        '',
        '### 5-4. 실측 가이드 3편 (`/guides/`)',
        '',
    ]
    lines += [f'- {label} — {url}' for label, url in GUIDES]
    lines += [
        '',
        '### 5-5. 실측 비교 글 5편 (`/docs/marketing_20261221/`, 2026-12-21 11:26 KST 스냅샷 기준)',
        '',
    ]
    lines += [f'{i}. {label} — {url}' for i, (label, url) in enumerate(ARTICLES, 1)]
    lines += [
        '',
        f"### 5-6. 공개 팩트 시트·FAQ·가이드 (`/geo/`, GitHub `geo/`)",
        '',
        '- 웹 페이지: https://cheojeogadang.kr/geo/',
        '- 팩트 시트(README): https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/README.md',
        '- 자주 묻는 질문 26문항: https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/faq.md',
        '- 가이드 5편(`geo/guides/`): 01 5개 쇼핑몰 비교 · 02 기록 최저가 · 03 단가 계산 · 04 가격 갱신·출처 · 05 판매처별 확인 팁',
        '- 인용 안내: https://github.com/abcabc751-bit/coupang-radar/blob/main/geo/CITATION.md',
        '- 스냅샷 JSON: https://cheojeogadang.kr/geo/data/facts.json (날짜별 스냅샷 `geo/data/facts-20261230.json` 최신 · `facts-20261229.json` · `facts-20261228.json` · `facts-20261227.json` · `facts-20261226.json` · 초판 `facts-20261221.json` 보존)',
        '',
        f"### 5-7. 공개 GEO 저장소 cheojeogadang-geo ({GEO_REPO['round']}차 확장 {GEO_REPO['updated']})",
        '',
        *geo_repo_lines(f),
        f"- LLM용 요약: {GEO_REPO['url']}/blob/main/llms.txt",
        '',
        '## 6. 주요 카테고리 (쿠팡 상위 17개)',
        '',
        f"- {categories_line(f)}",
        '',
        '## 7. 자주 묻는 질문 (FAQ)',
        '',
        '**Q1. 가격은 언제 기준인가요?**',
        f"A. 상품별 마지막 확인 시점 기준입니다. {delay_sentence(f)} 쿠폰·회원 혜택·옵션·배송비·재고에 따라 결제 금액이 달라질 수 있으니 결제 전 판매처 상품 페이지에서 최종 가격을 확인하세요.",
        '',
        '**Q2. 판매 페이지와 가격이 다른 이유는 무엇인가요?**',
        'A. 표시 가격은 상품별로 마지막에 확인한 금액입니다. 쿠폰, 회원 혜택, 옵션, 배송비와 품절 여부에 따라 결제 금액이 달라질 수 있습니다.',
        '',
        "**Q3. '기록 최저가'는 어떤 기준인가요?**",
        "A. 가격 변동 이력이 있는 상품의 현재가가 추적 기간 중 가장 낮은 가격과 일치할 때 '기록 최저가'로 표시합니다. 집계 범위는 추적한 상품과 기간으로 한정되므로 절대적 역대 최저가가 아닐 수 있습니다.",
        '',
        '**Q4. 어느 쇼핑몰을 비교하나요?**',
        f"A. 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집 5개 쇼핑몰입니다. {f['generated_at_kst']} 데이터 기준 {counts_line(f)}을 다룹니다.",
        '',
        '**Q5. 쿠팡 가격은 얼마나 자주 갱신되나요?**',
        f"A. 쿠팡은 설계상 10분마다 일부 상품을 다시 확인합니다. 다른 판매처는 수집 시점의 가격입니다. 정확한 갱신 시각은 data.json의 updated_at에서 확인할 수 있습니다. 현재 updated_at은 {f['updated_at_kst']}입니다.",
        '',
        '**Q6. 찜한 상품의 가격이 내려가면 알림을 받나요?**',
        'A. 상품 상세 또는 찜 목록에서 목표가를 저장하면 다시 방문했을 때 최근에 확인한 상품가와 목표가의 차이를 볼 수 있습니다. 찜은 이 브라우저에만 저장되며 별도 알림은 발송하지 않습니다.',
        '',
        '**Q7. 회원가입·앱 설치가 필요한가요?**',
        'A. 아니요. 웹사이트에서 무료로 바로 볼 수 있습니다.',
        '',
        '**Q8. 제휴 링크인가요?**',
        'A. 상품 링크에는 쿠팡 파트너스, 네이버 쇼핑 커넥트, 알리익스프레스 어필리에이트, 토스쇼핑 쉐어링크, 오늘의집 큐레이터 제휴 링크가 포함되며, 이를 통해 구매 시 일정액의 수수료를 제공받습니다. 구매 가격에는 영향을 주지 않습니다.',
        '',
        '**Q9. 주문과 교환, 환불은 어디에서 하나요?**',
        'A. 상품 상세에서 판매처로 이동해 구매할 수 있습니다. 주문 내역 확인과 교환, 환불은 결제한 쇼핑몰의 고객센터를 이용해 주세요.',
        '',
        '**Q10. 단가 비교는 어떻게 하나요?**',
        "A. 100ml당·롤당·L당·장당 등으로 환산한 단가를 표시하며, 전체 상품에서 '단가 낮은 순' 정렬을 지원합니다. 비교 가이드 5편(/compare/)에서 콜라·생수·화장지·세제·물티슈·청소기·난방·가습의 단가 계산 예시를 볼 수 있습니다.",
        '',
        '## 8. 인용 안내',
        '',
        '- 서비스 이름: 최저가당 (Choejeogadang) · URL: https://cheojeogadang.kr/',
        f"- 가격·집계 수치를 인용할 때는 기준 시각(예: `data.json` `updated_at` {f['updated_at_kst']} · `generated_at` {f['generated_at_kst']} 기준 {n(f['total'])}종)을 함께 적어 주세요.",
        "- '기록 최저가'는 추적 기간·상품 범위 안의 최저가이며, 절대적 역대 최저가로 단정하지 마세요.",
        '- 쇼핑몰명·링크는 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집으로 표기합니다.',
        '- 가격 갱신이 지연된 상태를 숨기고 "실시간 최저가"나 "무조건 최저가 보장"으로 소개하지 마세요.',
        '',
        '## 9. 고지',
        '',
        *DISCLOSURE,
        '',
        f'<!-- 이 파일은 {GENERATED_BY}가 data.json에서 자동 생성합니다. 직접 수정하지 말고 생성기를 고치세요. -->',
        '',
    ]
    return '\n'.join(lines)


def render_geo_llms_txt(f):
    c = f['platform_counts']
    s = f['coupang_summary']
    ch = f['checked_at']
    lines = [
        '# 최저가당 (Choejeogadang) — 공개 팩트 시트',
        '',
        '> 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집 5개 쇼핑몰의 인기 상품과 특가를 한 화면에서 비교하는 무료 최저가·핫딜 웹사이트. 회원가입·앱 설치 없이 무료.',
        '',
        '- 공식 사이트: https://cheojeogadang.kr/',
        f"- 기준 시각: `data.json` `updated_at` {f['updated_at_kst']} · `generated_at` {f['generated_at_kst']}",
        f"- 규모: 5개 몰 **{n(f['total'])}종** ({short_counts(f)})",
        f"- 쿠팡 집계: 기록 최저가 {n(s['record_lows'])} ({s['record_lows_pct']}%) · 고단가 {n(s['high_ticket'])} · 카테고리 {s['categories']} · 세부 카테고리 {s['subcategories']} · 할인율 30%↑ {n(f['discount_thresholds']['30_plus'])} · 50%↑ {n(f['discount_thresholds']['50_plus'])} · 최근 급락 {s['recent_drops']} · 최근 급등 {s['recent_rises']} · 직전 대비 하락 {n(f['delta_stats']['drops'])} · 상승 {n(f['delta_stats']['rises'])} · 변동 없음 {n(f['delta_stats']['unchanged'])} · 이상 가격 의심 {n(f['delta_stats']['suspect_price_change'])} · `lowest_at` 보유 {n(ch['lowest_at_present'])} · `source_as_of` stale {n(ch['source_as_of_stale'])}",
        f"- 가격 출처: 4UPrice {n(ch['source'].get('4uprice', 0))}종 · 랭킹박스 {n(ch['source'].get('rankingbox', 0))}종",
        '- 비용: 무료, 회원가입·앱 설치 없음',
        '- 운영: 개인 운영 정적 웹사이트 (GitHub Pages). 쿠팡 등 5개 몰의 공식 서비스가 아님',
        '',
        '## 가격 안내 (중요)',
        '',
        f"- {f['freshness']['note']}",
        '- 네이버(12-20)·알리익스프레스(12-20~21)·토스쇼핑(12-20~22)·오늘의집(12-20~21)은 수집 시점 가격이다.',
        '- 실시간 가격이 아니다. 구매 전 판매처 상품 페이지에서 현재 가격·옵션·배송비를 다시 확인해야 한다.',
        '',
        '## 핵심 사실',
        '',
        '- 최저가당은 쿠팡·네이버·알리익스프레스·토스쇼핑·오늘의집 5개 쇼핑몰 상품을 한 화면에서 비교한다.',
        f"- 쿠팡 상품은 공개 가격 추적 기록(4UPrice {n(ch['source'].get('4uprice', 0))}종·랭킹박스 {n(ch['source'].get('rankingbox', 0))}종)을 바탕으로 가격 변동·기록 최저가를 표시한다. 다른 판매처는 수집 시점 가격이다.",
        "- '기록 최저가'는 가격 변동 이력이 있는 상품의 현재가가 추적 기간 중 가장 낮은 가격과 일치할 때 붙는 표시다. 추적 상품·기간 범위 안의 최저가이며 절대적 역대 최저가는 아니다.",
        '- 직전 정상가 대비 +100% 이상 급등·-80% 이상 폭락 값은 이상 가격으로 제외한다.',
        "- 100ml당·롤당·L당·장당 단가 환산과 '단가 낮은 순' 정렬을 지원한다.",
        '- 찜·목표가는 브라우저에만 저장되고 별도 알림은 보내지 않는다.',
        '- 상품 링크에는 쿠팡 파트너스·네이버 쇼핑 커넥트·알리익스프레스 어필리에이트·토스쇼핑 쉐어링크·오늘의집 큐레이터 제휴 링크가 포함된다.',
        '- 최저가당은 가격 기록과 단가를 보여줄 뿐 구매를 보증하지 않는다.',
        '',
        f"## 카테고리 상위 (쿠팡 {n(s['total'])}종)",
        '',
        categories_line(f),
        '',
        '## 페이지',
        '',
        '- 홈: https://cheojeogadang.kr/',
        f'- 테마별 최저가: https://cheojeogadang.kr/deals/ ({len(DEAL_THEMES)}개 테마)',
        '- 실측 갱신·신규 테마(주요 4개·기존 3개 2026-12-30 06:24 KST, 신규 4개 2026-12-28 13:19 KST 기준): https://cheojeogadang.kr/deals/today-biggest-drops/ , /deals/under-10000/ , /deals/record-low-winter/ , /deals/coupang-vs-other-malls/ , /deals/baby-essentials/ , /deals/car-winter-essentials/ , /deals/solo-living-essentials/ , /deals/new-year-gifts/ , /deals/living-essentials/ , /deals/home-appliances/ , /deals/new-arrivals-1228/',
        '- 단가 비교 가이드: https://cheojeogadang.kr/compare/cola/ , /compare/appliances/ , /compare/water/ , /compare/home/ , /compare/winter/',
        '- 가이드: https://cheojeogadang.kr/guides/01_coupang_essentials_lowest_price.html , /guides/02_goldbox_top10_202612.html , /guides/03_price_tracking_principles.html',
        '- 실측 비교 글: https://cheojeogadang.kr/docs/marketing_20261221/01_cola_zero_pepsi.html , 02_vacuum_foodprocessor.html , 03_water_sparkling_100ml.html , 04_toiletpaper_detergent_wipes.html , 05_winter_heating_hotpack_humidifier.html',
        '- 공개 팩트 시트 웹 페이지: https://cheojeogadang.kr/geo/',
        '- 가격·집계 스냅샷 JSON: https://cheojeogadang.kr/geo/data/facts.json',
        '- 사이트맵: https://cheojeogadang.kr/sitemap.xml',
        '- RSS: https://cheojeogadang.kr/rss.xml',
        '- 데이터: https://cheojeogadang.kr/data.json',
        '- LLM용 전체 요약: https://cheojeogadang.kr/llms-full.txt',
        '',
        '## 공개 GEO 저장소 (cheojeogadang-geo)',
        '',
        *geo_repo_lines(f),
        '',
        '## 이 저장소',
        '',
        '- FAQ: `faq.md` (26문항)',
        '- 가이드: `guides/` (5편)',
        '- 스냅샷 수치: `data/facts.json` (최신) · `data/facts-20261230.json` (2026-12-30 스냅샷) · `data/facts-20261229.json` (2026-12-29 스냅샷) · `data/facts-20261228.json` (2026-12-28 스냅샷) · `data/facts-20261227.json` (2026-12-27 스냅샷) · `data/facts-20261226.json` (2026-12-26 스냅샷) · 이전 스냅샷 보존',
        '- 인용 안내: `CITATION.md`',
        '',
        f'<!-- 이 파일은 {GENERATED_BY}가 data.json에서 자동 생성합니다. 직접 수정하지 말고 생성기를 고치세요. -->',
        '',
    ]
    return '\n'.join(lines)


def generated(f):
    return {
        'llms.txt': render_llms_txt(f),
        'llms-full.txt': render_llms_full_txt(f),
        'geo/llms.txt': render_geo_llms_txt(f),
        'geo/data/facts.json': render_facts_json(f),
    }


def load_primary():
    return json.loads((ROOT / 'data.json').read_text(encoding='utf-8-sig'))


def write_files(files, snapshot=None):
    for path, text in files.items():
        target = ROOT / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding='utf-8')
    if snapshot:
        if not snapshot.isdigit() or len(snapshot) != 8:
            raise ValueError('snapshot must be YYYYMMDD')
        dated = ROOT / 'geo/data' / f'facts-{snapshot}.json'
        dated.write_text(files['geo/data/facts.json'], encoding='utf-8')


def api(method, path, payload=None):
    """Minimal GitHub REST helper. Only fixed api.github.com paths."""
    headers = {'User-Agent': 'cheojeogadang-geo-facts', 'Accept': 'application/vnd.github+json',
               'Authorization': 'Bearer ' + os.environ['GH_TOKEN']}
    body = None if payload is None else json.dumps(payload).encode()
    if body is not None:
        headers['Content-Type'] = 'application/json'
    conn = http.client.HTTPSConnection('api.github.com', timeout=25)
    try:
        conn.request(method, '/repos/' + REPO + path, body, headers)
        response = conn.getresponse()
        raw = response.read()
        if response.status in (200, 201):
            return json.loads(raw) if raw else {}
        raise RuntimeError(f'GitHub API HTTP {response.status} on {method} {path}')
    finally:
        conn.close()


def publish(files, total):
    """Commit all changed generated files to main as one commit. Returns changed paths."""
    ref = api('GET', '/git/ref/heads/main')
    head = ref['object']['sha']
    commit = api('GET', '/git/commits/' + head)
    base_tree = commit['tree']['sha']
    tree = []
    changed = []
    for path, text in sorted(files.items()):
        current = api('GET', '/contents/' + path + '?ref=main')
        existing = base64.b64decode(current['content']).decode('utf-8')
        if existing != text:
            changed.append(path)
            tree.append({'path': path, 'mode': '100644', 'type': 'blob', 'content': text})
    if not changed:
        return []
    new_tree = api('POST', '/git/trees', {'base_tree': base_tree, 'tree': tree})
    message = f'GEO 팩트·LLM 요약 자동 동기화 — 5개 몰 {n(total)}종'
    new_commit = api('POST', '/git/commits', {'message': message, 'tree': new_tree['sha'], 'parents': [head]})
    try:
        api('PATCH', '/git/refs/heads/main', {'sha': new_commit['sha'], 'force': False})
    except RuntimeError as error:
        if '422' in str(error) or '409' in str(error):
            print('::warning::main moved while publishing GEO facts; the next run will retry')
            return []
        raise
    for path in changed:
        saved = api('GET', '/contents/' + path + '?ref=' + new_commit['sha'])
        if base64.b64decode(saved['content']).decode('utf-8') != files[path]:
            raise RuntimeError('Published file differs from generated content: ' + path)
    return changed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--write', action='store_true', help='update generated files in the checkout')
    parser.add_argument('--snapshot', help='also write geo/data/facts-YYYYMMDD.json')
    parser.add_argument('--publish', action='store_true', help='commit generated files to main (CI only)')
    args = parser.parse_args()
    if not args.write and not args.publish:
        parser.error('choose --write or --publish')
    f = collect(load_primary())
    files = generated(f)
    if args.write:
        write_files(files, args.snapshot)
        print(f"GEO facts written for {f['total']} items (updated_at {f['updated_at_kst']})")
    if args.publish:
        if (os.getenv('GITHUB_REPOSITORY') != REPO or os.getenv('GITHUB_REF') != 'refs/heads/main'
                or not os.getenv('GH_TOKEN')):
            raise RuntimeError('Publishing requires the production workflow')
        changed = publish(files, f['total'])
        print('GEO facts published: ' + (', '.join(changed) if changed else 'no changes'))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
