"""Parse complete partner batches only. Caller authenticates the GitHub author."""
import json
import re
from datetime import date, datetime
from unicodedata import category, normalize

# Match whole URLs. Arbitrary subdomains, ports, credentials, redirects and
# opaque query parameters are deliberately not accepted.
LINKS = {
    "toss": r"(?:toss\.shopping/_m/|sharelink\.toss\.im/(?:_m/)?)[A-Za-z0-9_-]{5,64}",
    "ohou": r"(?:ozip\.me/[A-Za-z0-9_-]{5,64}|(?:store\.)?ohou\.se/goods/\d+)\?af(?:=[A-Za-z0-9_-]{1,64})?",
    "ali": r"s\.click\.aliexpress\.com/e/_[A-Za-z0-9]{5,48}",
    "naver": r"naver\.me/[A-Za-z0-9_-]{5,48}",
    "coupang": r"link\.coupang\.com/a/[A-Za-z0-9_-]{5,64}",
    "klook": r"(?:(?:www\.)?klook\.com/(?:[a-z]{2}(?:-[A-Z]{2})?/)?activity/\d+[-A-Za-z0-9]*/\?aid=\d+|(?:s\.)?klook\.com/(?:[a-z]{2}/)?[A-Za-z0-9_-]{5,64})",
}
CDN = {
    "toss": r"shopping\.toss\.im",
    "ohou": r"(?:prs\.ohouse\.com|(?:prs|image)\.ohousecdn\.com|prs\.ohou\.se)",
    "ali": r"(?:ae-pic-[a-z]\d+\.aliexpress-media\.com|ae\d+\.alicdn\.com)",
    "naver": r"(?:shop-phinf|shopping-phinf|phinf)\.pstatic\.net",
    "coupang": r"(?:thumbnail|image\d*|img[1-5][ac]|static)\.coupangcdn\.com",
    "klook": r"(?:res|image)\.klook\.com",
}
EXAMPLE = re.compile(r"예시|샘플|테스트용|견본|\b(?:example|sample|mock|demo|fixture|template)\b", re.I)
UNSAFE = re.compile(
    r"<|&(?:#|lt;|gt;|colon;)|//|www\.|(?:https?|javascript|data|vbscript|mailto):|"
    r"[\w-]+\.(?:com|net|org|kr|im|me|se|io|co|info|shop|shopping|xyz|app|dev|example|invalid|test)\b|"
    r"commission|est_fee|수수료|운영자|수익률|15만\s*원\s*계산기|1\.5초\s*훅|"
    r"\$\{\{|%[0-9a-f]{2}|\\", re.I)
SOURCES = {"rankingbox.kr", "dealbago.com", "jirum-alarm.com", "4uprice.com"}


def require(ok):
    if not ok:
        raise ValueError("invalid partner data")


def plain(value, limit=250):
    require(isinstance(value, str) and 0 < len(value) <= limit and value.strip())
    check = normalize("NFKC", value)
    require(not UNSAFE.search(check) and not any(category(c).startswith("C") for c in check))
    return value.strip()


def timestamp(value):
    require(isinstance(value, str) and re.fullmatch(
        r"\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,6})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)", value, re.ASCII))
    datetime.fromisoformat(value)
    return value


def clean(row, section):
    require(isinstance(row, dict))
    store = row["source_platform"]
    require(store in LINKS and section in ("items", store))
    pid = row["id"]
    require(isinstance(pid, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}", pid))
    title = plain(row.get("title_ko") or row.get("title"), 400)
    require(not EXAMPLE.search(title))
    # Toss sometimes returns explicit nulls for app-only listings.
    category_name = row["category"]
    if store != "toss" or category_name is not None:
        category_name = plain(category_name)
    result = dict(id=pid, source_platform=store, title=title, category=category_name)
    link, image = row["affiliate_url"], row["image_url"]
    require(re.fullmatch("https://" + LINKS[store], link, re.ASCII))
    require(len(image) <= 1500 and re.fullmatch(
        "https://" + CDN[store] + r"/(?:[\w-]+/)*[\w.-]+\.(?:png|jpe?g|webp|avif|gif)(?:\?type=[\w-]+)?",
        image, re.ASCII))
    result.update(image_url=image, affiliate_url=link)
    if store == 'coupang' and row.get('affiliate_target') is not None:
        require(row['affiliate_target'] in ('search', 'product'))
        result['affiliate_target'] = row['affiliate_target']
    require(row.get("updated_at") or row.get("collected_at"))
    for key in ("updated_at", "collected_at", "deal_ends_at"):
        if row.get(key) is not None:
            result[key] = timestamp(row[key])
    if "updated_at" not in result:
        result["updated_at"] = result["collected_at"]
    require(row["price_krw"] is not None or store == "toss")
    for key in ("price_krw", "original_price_krw", "review_count"):
        value = row.get(key)
        if value is not None:
            require(type(value) is int and (0 if key == "review_count" else 1) <= value <= 10**10)
            result[key] = value
    for key, maximum in (("rating", 5), ("discount_pct", 100)):
        value = row.get(key)
        if value is not None:
            require(type(value) in (int, float) and 0 <= value <= maximum)
            result[key] = value
    for key in ("is_hot_deal", "is_record_low", "suspect", "stale", "suspect_price_change", "is_stale"):
        if store == "toss" and key == "is_record_low" and row.get(key, False) is None:
            result[key] = False
            continue
        if key in row:
            require(type(row[key]) is bool)
            result[key] = row[key]
    for key in ("brand", "price_note"):
        if row.get(key) is not None:
            result[key] = plain(row[key], 500)
    if row.get("price_source") is not None:
        source = row["price_source"]
        known = source in SOURCES or (store == "toss" and source == "humong.net")
        result["price_source"] = source if known else plain(source, 64)
    if row.get("price_as_of") is not None:
        day = row["price_as_of"]
        require(date.fromisoformat(day).isoformat() == day)
        result["price_as_of"] = day
    if row["price_krw"] is None:
        result.update(price_krw=None, is_hot_deal=False, is_record_low=False,
                      price_note="토스 앱에서 현재 가격을 확인하세요.")
        result.pop("original_price_krw", None)
        result.pop("discount_pct", None)
    return result


def unique_keys(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs))
    return obj


def blocks(body):
    """Track other fences too, so a JSON example inside Markdown stays inert."""
    fence = heading = previous = ""
    for line in body.splitlines():
        if fence:
            if line.strip() == fence:
                if keep:
                    yield "\n".join(lines)
                fence = previous = ""
            elif keep:
                lines.append(line)
            continue
        match = re.fullmatch(r" {0,3}(\x60{3,}|~{3,})(.*)", line)
        if match:
            fence, language = match.groups()
            keep = language.strip().lower() == "json" and not EXAMPLE.search(heading + " " + previous)
            lines = []
        elif line.strip():
            previous = line
            if line.lstrip().startswith("#"):
                heading = line


def extract(body: str) -> tuple[list[dict], list[str]]:
    """All-or-nothing per fenced block. Never log raw content or exception text."""
    rows, warnings = [], []
    for n, block in enumerate(blocks(body), 1):
        try:
            payload = json.loads(block, object_pairs_hook=unique_keys,
                                 parse_constant=lambda _: require(False))
            groups = {"items": payload} if isinstance(payload, list) else payload
            require(isinstance(groups, dict) and groups and groups.keys() <= LINKS.keys() | {"items"})
            batch = []
            for key, values in groups.items():
                require(isinstance(values, list))
                batch.extend(clean(row, key) for row in values)
            require(batch)
            rows.extend(batch)
        except (KeyError, TypeError, ValueError, RecursionError, OverflowError):
            warnings.append(f"JSON batch {n} skipped (invalid format or product data)")
    return rows, warnings
