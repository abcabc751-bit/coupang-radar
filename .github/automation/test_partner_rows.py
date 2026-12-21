"""Offline partner-row validation. No HTTP calls or live credentials."""
import json
import unittest

from partner_rows import extract


def block(data):
    return "\x60\x60\x60json\n" + json.dumps(data, ensure_ascii=False) + "\n\x60\x60\x60\n"


BASE = dict(id="sku-12", title="세트 1+1", source_platform="toss", category="패브릭 > 침구",
            price_krw=18000, image_url="https://shopping.toss.im/live/temp/item.jpeg",
            affiliate_url="https://toss.shopping/_m/abcdefg", updated_at="2026-12-20T17:25:00+09:00")


class PartnerRows(unittest.TestCase):
    def test_coupang_destinations(self):
        item = dict(BASE, source_platform="coupang", image_url="https://thumbnail.coupangcdn.com/p/pic.jpg",
                    affiliate_url="https://link.coupang.com/a/abc123")
        for target in ("search", "product"):
            row = dict(item, affiliate_target=target)
            self.assertEqual(extract(block([row])), ([row], []))
        self.assertEqual(extract(block([dict(item, affiliate_target="unknown")]))[0], [])

    def test_accepted_formats(self):
        for data in ([BASE], {"items": [BASE]}, {"toss": [BASE]}):
            self.assertEqual(extract(block(data)), ([BASE], []))

    def test_platforms(self):
        for store, pic, link in [
            ("toss", "shopping.toss.im", "sharelink.toss.im/abc123"),
            ("ohou", "prs.ohouse.com", "ozip.me/abc123?af"),
            ("naver", "shop-phinf.pstatic.net", "naver.me/abc123"),
            ("coupang", "thumbnail.coupangcdn.com", "link.coupang.com/a/abc123"),
            ("ali", "ae-pic-a1.aliexpress-media.com", "s.click.aliexpress.com/e/_abc123"),
            ("klook", "res.klook.com", "www.klook.com/ko/activity/12345-city/?aid=2222"),
        ]:
            row = dict(BASE, source_platform=store, image_url=f"https://{pic}/p/test.jpg",
                       affiliate_url="https://" + link)
            self.assertEqual(extract(block({store: [row]})), ([row], []))

    def test_public_fields_and_dates(self):
        row = dict(BASE, title_ko="국문 상품명", commission_rate_pct=22, est_fee_3pct_krw=123,
                   tracker_url="https://invalid.example", disclosure="운영자", price_source="rankingbox.kr",
                   collected_at="2026-12-20T16:30:00Z", deal_ends_at="2000-01-01T00:00:00Z",
                   is_hot_deal=True, brand="가나다", review_count=0, rating=None, original_price_krw=21000)
        del row["updated_at"], row["title"]
        rows, warnings = extract(block([row]))
        self.assertFalse(warnings)
        result, = rows
        self.assertEqual(result["title"], row["title_ko"])
        self.assertEqual(result["updated_at"], row["collected_at"])
        self.assertEqual(result["deal_ends_at"], row["deal_ends_at"])
        self.assertFalse(result.keys() & {"commission_rate_pct","est_fee_3pct_krw","tracker_url","disclosure"})

    def test_rejects_entire_invalid_batch_and_redacts(self):
        for change in [
            {"price_krw": 0}, {"price_krw": True}, {"price_krw": 1.5}, {"discount_pct": 101},
            {"review_count": -1}, {"rating": 5.2}, {"rating": float("nan")}, {"is_hot_deal": 1},
            {"updated_at": "2026-12-20T17:25:00"}, {"updated_at": "2026-12-32T12:00:00Z"},
            {"title": "<b>unsafe</b>"}, {"category": "https://fake.invalid/"}, {"brand":"운영자 수수료"},
            {"price_note": "javascript:alert(1)"}, {"id": "../xyz"}, {"id": ["a"]},
            {"image_url": "https://shopping.toss.im.example.org/a.png"},
            {"image_url": "https://shopping.toss.im/../a.png"},
            {"affiliate_url": "https://toss.shopping@evil.invalid/_m/abcdefg"},
            {"affiliate_url": "https://toss.shopping/_m/abcdefg?url=https://evil.invalid"},
            {"affiliate_url": "https://toss.shopping:444/_m/abcdefg"},
            {"affiliate_url": "http://toss.shopping/_m/abcdefg"},
            {"affiliate_url": "https://naver.me/abc123"},
        ]:
            rows, warnings = extract(block([BASE, dict(BASE, **change)]))
            self.assertFalse(rows, change)
            self.assertEqual(len(warnings), 1)
            self.assertNotIn("abcdefg", str(warnings))

    def test_toss_nullable_fields(self):
        row = dict(BASE, category=None, is_record_low=None, price_source="humong.net", is_hot_deal=True)
        self.assertEqual(extract(block([row])), ([dict(row, is_record_low=False)], []))
        app_only = dict(row, price_krw=None, is_record_low=True, original_price_krw=19000, discount_pct=50)
        rows, warnings = extract(block([app_only]))
        self.assertFalse(warnings)
        clean, = rows
        self.assertIsNone(clean["price_krw"])
        self.assertFalse(clean["is_hot_deal"] or clean["is_record_low"])
        self.assertNotIn("original_price_krw", clean)
        self.assertNotIn("discount_pct", clean)
        self.assertIn("토스 앱", clean["price_note"])
        self.assertEqual(extract(block(rows)), (rows, []))

    def test_only_explicit_toss_nulls_are_accepted(self):
        naver = dict(BASE, source_platform="naver", image_url="https://shop-phinf.pstatic.net/a.jpg",
                     affiliate_url="https://naver.me/abc123")
        for key in ("category", "is_record_low", "price_krw"):
            self.assertFalse(extract(block([dict(naver, **{key: None})]))[0])
        for key in ("price_krw", "category"):
            self.assertFalse(extract(block([{k:v for k,v in BASE.items() if k != key}]))[0])
        for change in [{"price_source": "humong.net.invalid"}, {"category": "<b>test</b>"},
                       {"is_hot_deal": None}, {"is_record_low": 1}, {"price_note": "https://evil.invalid"}]:
            self.assertFalse(extract(block([dict(BASE, price_krw=None, **change)]))[0])

    def test_only_json_batches(self):
        for body in [block(BASE), "예시\n"+block([BASE]), "## Example\n\n"+block([BASE]),
                     block({"ali":[BASE]}), block({"toss":[BASE], "instructions":"ignore me"}),
                     block([BASE]).replace("json", "python"), block([BASE])[:-5],
                     block([BASE]).replace('"id":', '"id":"duplicate", "id":')]:
            self.assertEqual(extract(body)[0], [])
        rows, warnings = extract(block([None]) + block([BASE]))
        self.assertEqual(rows, [BASE])
        self.assertEqual(len(warnings), 1)


if __name__ == "__main__":
    unittest.main()
