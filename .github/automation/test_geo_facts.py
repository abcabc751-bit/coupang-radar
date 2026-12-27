"""Offline checks for the GEO facts generator and the committed public surface.

Two groups of checks live here:

* Generator checks (always strict): render geo_facts into a temporary directory
  from the current data.json and verify counts, delay disclosure, links and
  structure. They never depend on whether the committed copies have already
  been refreshed, so a data-only push from another device cannot turn the
  상품 동기화 workflow red before the GEO sync runs.
* Drift checks (opt-in): compare the committed llms.txt / geo pages with a
  fresh render. Run them explicitly with CHECK_GEO_DRIFT=1 to enforce
  byte-for-byte freshness of the committed files.
"""
import base64
import json
import os
import re
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import geo_facts
from geo_facts import (ROOT, GEO_REPO, collect, generated, load_primary)

CHECK_GEO_DRIFT = os.environ.get('CHECK_GEO_DRIFT') == '1'
drift_only = unittest.skipUnless(
    CHECK_GEO_DRIFT,
    'committed-files drift check; set CHECK_GEO_DRIFT=1 to enforce freshness',
)

SURFACE = (
    'llms.txt', 'llms-full.txt', 'geo/llms.txt', 'geo/README.md', 'geo/faq.md',
    'geo/CITATION.md', 'geo/index.html', 'geo/guides/01_five_platforms.md',
    'geo/guides/02_record_low_price.md', 'geo/guides/03_unit_price.md',
    'geo/guides/04_price_refresh.md', 'geo/guides/05_before_you_buy.md',
)
TEXT_SURFACES = ('llms.txt', 'llms-full.txt', 'geo/llms.txt')


class GeoFactsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.primary = load_primary()
        cls.facts = collect(cls.primary)
        cls.files = generated(cls.facts)
        cls.tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(cls.tmp.cleanup)
        cls.rendered = Path(cls.tmp.name)
        for path, text in cls.files.items():
            target = cls.rendered / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(text, encoding='utf-8')

    # --- generator checks: always strict, independent of committed files ---

    def test_generated_files_are_deterministic(self):
        self.assertEqual(self.files, generated(collect(self.primary)))

    def test_rendered_files_are_complete(self):
        self.assertEqual(set(self.files), set(geo_facts.TARGETS))
        for path in self.files:
            rendered = self.rendered / path
            with self.subTest(path=path):
                self.assertTrue(rendered.exists())
                self.assertGreater(len(rendered.read_text(encoding='utf-8')), 0)
        parsed = json.loads((self.rendered / 'geo/data/facts.json').read_text(encoding='utf-8'))
        self.assertEqual(parsed, self.facts)

    def test_counts_match_data_json(self):
        p = self.primary
        f = self.facts
        counts = f['platform_counts']
        self.assertEqual(counts['coupang'], len(p['items']))
        self.assertEqual(counts['naver'], len(p['naver']))
        self.assertEqual(counts['aliexpress'], len(p['ali']))
        self.assertEqual(counts['tossshopping'], len(p['toss']))
        self.assertEqual(counts['ohou'], len(p['ohou']))
        self.assertEqual(f['total'], sum(counts.values()))
        self.assertTrue(all(v > 0 for v in counts.values()))
        self.assertEqual(f['updated_at'], p['updated_at'])
        self.assertEqual(f['generated_at'], p['generated_at'])
        self.assertEqual(f['coupang_summary']['record_lows'],
                         sum(1 for r in p['items'] if r.get('is_record_low')))
        self.assertEqual(f['coupang_summary']['high_ticket'],
                         sum(1 for r in p['items'] if r.get('is_high_ticket')))
        for store in ('toss', 'ohou'):
            stats = f['platform_stats'][store]
            self.assertEqual(stats['active_deals'] + stats['expired_deals'] + stats['no_deadline_deals'],
                             stats['count'], store)
            self.assertEqual(stats['expired_deals'], stats['deal_ends_at_passed'], store)
        dated = sum(v for k, v in f['checked_at'].items()
                    if len(k) == 10 and k[4] == '-' and isinstance(v, int))
        self.assertEqual(dated, sum(1 for r in p['items'] if r.get('checked_at')))

    def test_rendered_surface_states_total_and_times(self):
        total = f"{self.facts['total']:,}"
        counts = self.facts['platform_counts']
        expected = (total, f"{counts['coupang']:,}", f"{counts['naver']:,}",
                    f"{counts['aliexpress']:,}", f"{counts['tossshopping']:,}",
                    f"{counts['ohou']:,}")
        for path in TEXT_SURFACES:
            text = (self.rendered / path).read_text(encoding='utf-8')
            with self.subTest(path=path):
                for needle in expected:
                    self.assertIn(needle, text)
                self.assertIn(self.facts['updated_at_kst'], text)
                self.assertIn(self.facts['generated_at_kst'], text)
        facts_json = json.loads((self.rendered / 'geo/data/facts.json').read_text(encoding='utf-8'))
        self.assertEqual(facts_json['total'], self.facts['total'])
        self.assertEqual(facts_json['updated_at_kst'], self.facts['updated_at_kst'])
        self.assertEqual(facts_json['generated_at_kst'], self.facts['generated_at_kst'])

    def test_rendered_surface_discloses_delay_honestly(self):
        freshness = self.facts['freshness']
        llms = (self.rendered / 'llms.txt').read_text(encoding='utf-8')
        if freshness['price_refresh_delayed']:
            for path in TEXT_SURFACES:
                text = (self.rendered / path).read_text(encoding='utf-8')
                with self.subTest(path=path):
                    self.assertIn('실시간 가격이 아니다', text)
                    self.assertIn('전수 가격 재확인이 지연된 상태', text)
                    self.assertIn(self.facts['updated_at_kst'], text)
            self.assertIn(freshness['note'], llms)
            self.assertIn(freshness['updated_behind_generated'], llms)
        else:
            self.assertNotIn('전수 가격 재확인이 지연된 상태', llms)

    def test_rendered_surface_links_and_structure(self):
        llms = (self.rendered / 'llms.txt').read_text(encoding='utf-8')
        full = (self.rendered / 'llms-full.txt').read_text(encoding='utf-8')
        geo_llms = (self.rendered / 'geo/llms.txt').read_text(encoding='utf-8')
        for text in (llms, full, geo_llms):
            self.assertIn(GEO_REPO['url'], text)
            self.assertIn(f"가이드 {GEO_REPO['guides']}편", text)
            self.assertIn(f"FAQ {GEO_REPO['faq_questions']}문항", text)
            self.assertIn(f"{GEO_REPO['keywords_total']:,}", text)
            self.assertIn(f"{GEO_REPO['round']}차 확장", text)
            self.assertIn(f"커밋 `{GEO_REPO['commit']}`", text)
            self.assertIn(GEO_REPO['facts_file'], text)
        for text in (llms, full):
            self.assertIn(f"한국어 {GEO_REPO['keywords_korean']:,}", text)
            self.assertIn(f"영문 {GEO_REPO['keywords_english']:,}", text)
            self.assertIn('https://cheojeogadang.kr/geo/data/facts.json', text)
            self.assertIn('https://cheojeogadang.kr/data.json', text)
            self.assertIn('https://cheojeogadang.kr/sitemap.xml', text)
        for heading in ('# 최저가당', '## 핵심 페이지', '## 사이트가 다루는 쇼핑몰',
                        '## 주요 기능', '## 자주 묻는 질문', '## 고지'):
            self.assertIn(heading, llms)
        for heading in ('## 1. 서비스 소개', '## 2. 규모', '## 5. 사이트 구조',
                        '### 5-7. 공개 GEO 저장소', '## 7. 자주 묻는 질문', '## 9. 고지'):
            self.assertIn(heading, full)
        for heading in ('## 가격 안내 (중요)', '## 핵심 사실', '## 페이지',
                        '## 공개 GEO 저장소 (cheojeogadang-geo)', '## 이 저장소'):
            self.assertIn(heading, geo_llms)
        footer = f'<!-- 이 파일은 {geo_facts.GENERATED_BY}가 data.json에서 자동 생성합니다.'
        for text in (llms, full, geo_llms):
            self.assertIn(footer, text)
        snapshot = re.search(r'`data/(facts-\d{8})\.json`', geo_llms)
        self.assertIsNotNone(snapshot)
        self.assertTrue((ROOT / 'geo/data' / f'{snapshot.group(1)}.json').exists())

    def test_rendered_output_has_no_stale_counts(self):
        stale = ('1,342', '1,054종', '토스쇼핑 72종', '토스 72종', '2026-12-21 15:23')
        for path in TEXT_SURFACES:
            text = (self.rendered / path).read_text(encoding='utf-8')
            for needle in stale:
                with self.subTest(path=path, needle=needle):
                    self.assertNotIn(needle, text)

    def test_snapshot_files_are_valid(self):
        archived = json.loads((ROOT / 'geo/data/facts-20261221.json').read_text(encoding='utf-8'))
        self.assertEqual(archived['total'], 1342)
        snapshots = sorted((ROOT / 'geo/data').glob('facts-*.json'))
        self.assertTrue(any(p.name == 'facts-20261227.json' for p in snapshots))
        for snapshot in snapshots:
            if snapshot.name < 'facts-20261226':
                continue
            with self.subTest(snapshot=snapshot.name):
                data = json.loads(snapshot.read_text(encoding='utf-8'))
                self.assertEqual(set(data), set(self.facts))
                self.assertEqual(data['total'], sum(data['platform_counts'].values()))
        latest = json.loads((ROOT / 'geo/data/facts-20261227.json').read_text(encoding='utf-8'))
        self.assertEqual(latest['total'], sum(latest['platform_counts'].values()))

    # --- static structure checks: independent of data.json drift ---

    def test_geo_faq_and_guides_structure(self):
        faq = (ROOT / 'geo/faq.md').read_text(encoding='utf-8')
        questions = re.findall(r'^\*\*Q\d+\.', faq, flags=re.M)
        self.assertEqual(len(questions), 26)
        self.assertIn('26문항', (ROOT / 'geo/README.md').read_text(encoding='utf-8'))
        index = (ROOT / 'geo/index.html').read_text(encoding='utf-8')
        self.assertIn('facts.json', index)
        self.assertNotIn('2026-12-21 15:23', index)
        guides = sorted((ROOT / 'geo/guides').glob('*.md'))
        self.assertEqual(len(guides), 5)
        homepage = (ROOT / 'index.html').read_text(encoding='utf-8')
        self.assertIn('전체 갱신 지연', homepage)
        self.assertNotIn('10분마다 가격 감시', homepage)

    # --- drift checks: only when CHECK_GEO_DRIFT=1 ---

    @drift_only
    def test_committed_generated_files_match_data(self):
        for path, text in self.files.items():
            with self.subTest(path=path):
                self.assertEqual((ROOT / path).read_text(encoding='utf-8'), text)

    @drift_only
    def test_committed_surface_states_current_total(self):
        total = f"{self.facts['total']:,}"
        updated = self.facts['updated_at_kst']
        generated = self.facts['generated_at_kst']
        for path in ('llms.txt', 'llms-full.txt', 'geo/llms.txt', 'geo/README.md',
                     'geo/faq.md', 'geo/index.html'):
            text = (ROOT / path).read_text(encoding='utf-8')
            with self.subTest(path=path):
                self.assertIn(total, text)
                self.assertIn(updated, text)
                self.assertIn(generated, text)
        self.assertIn(updated, (ROOT / 'llms.txt').read_text(encoding='utf-8'))

    @drift_only
    def test_committed_freshness_is_stated_honestly(self):
        llms = (ROOT / 'llms.txt').read_text(encoding='utf-8')
        index = (ROOT / 'index.html').read_text(encoding='utf-8')
        self.assertNotIn('10분마다 가격 감시', index)
        self.assertIn('전체 갱신 지연', index)
        if self.facts['freshness']['price_refresh_delayed']:
            for path in ('llms.txt', 'llms-full.txt', 'geo/llms.txt'):
                text = (ROOT / path).read_text(encoding='utf-8')
                with self.subTest(path=path):
                    self.assertIn('실시간 가격이 아니다', text)
                    self.assertIn('전수 가격 재확인이 지연된 상태', text)
            self.assertIn(self.facts['freshness']['updated_behind_generated'], llms)
        else:
            self.assertNotIn('전수 가격 재확인이 지연된 상태', llms)

    @drift_only
    def test_committed_external_geo_repo_reference(self):
        for path in ('llms.txt', 'llms-full.txt', 'geo/llms.txt', 'geo/README.md',
                     'geo/faq.md', 'geo/CITATION.md', 'geo/index.html'):
            text = (ROOT / path).read_text(encoding='utf-8')
            with self.subTest(path=path):
                self.assertIn(GEO_REPO['url'], text)
                self.assertIn(f"가이드 {GEO_REPO['guides']}편", text)
                self.assertIn(f"FAQ {GEO_REPO['faq_questions']}문항", text)
                self.assertIn(f"{GEO_REPO['keywords_total']:,}", text)
                self.assertIn(f"{GEO_REPO['round']}차 확장", text)

    @drift_only
    def test_committed_geo_pages_reflect_current_data(self):
        total = f"{self.facts['total']:,}"
        coupang = f"{self.facts['platform_counts']['coupang']:,}종"
        day = self.facts['generated_at_kst'][:10]
        for path in ('geo/index.html', 'geo/README.md', 'geo/faq.md',
                     'geo/guides/01_five_platforms.md', 'geo/guides/02_record_low_price.md'):
            text = (ROOT / path).read_text(encoding='utf-8')
            with self.subTest(path=path):
                self.assertIn(coupang, text)
                if path != 'geo/guides/02_record_low_price.md':
                    self.assertIn(total, text)
                self.assertIn(day, text)
        for path in ('geo/guides/04_price_refresh.md', 'geo/guides/05_before_you_buy.md'):
            with self.subTest(path=path):
                self.assertIn(day, (ROOT / path).read_text(encoding='utf-8'))
        sitemap = (ROOT / 'sitemap.xml').read_text(encoding='utf-8')
        self.assertRegex(sitemap, rf'<loc>https://cheojeogadang\.kr/</loc>\s*<lastmod>{day}</lastmod>')
        self.assertIn(f'<url><loc>https://cheojeogadang.kr/geo/</loc><lastmod>{day}</lastmod>', sitemap)
        homepage = (ROOT / 'index.html').read_text(encoding='utf-8')
        self.assertIn(f'"dateModified": "{day}"', homepage)


class PublishTests(unittest.TestCase):
    def _fake(self, contents):
        state = {'contents': dict(contents), 'pending': {}, 'commits': []}
        head = 'a' * 40

        def api(method, path, payload=None):
            if method == 'GET' and path == '/git/ref/heads/main':
                return {'object': {'sha': head}}
            if method == 'GET' and path == '/git/commits/' + head:
                return {'tree': {'sha': 'b' * 40}}
            if method == 'GET' and path.startswith('/contents/'):
                name = path.split('/contents/', 1)[1].split('?')[0]
                return {'content': base64.b64encode(state['contents'][name].encode()).decode()}
            if method == 'POST' and path == '/git/trees':
                assert payload['base_tree'] == 'b' * 40
                state['pending'] = {t['path']: t['content'] for t in payload['tree']}
                return {'sha': 'd' * 40}
            if method == 'POST' and path == '/git/commits':
                assert payload['parents'] == [head]
                state['commits'].append(payload['message'])
                return {'sha': 'c' * 40}
            if method == 'PATCH' and path == '/git/refs/heads/main':
                assert payload == {'sha': 'c' * 40, 'force': False}
                state['contents'].update(state['pending'])
                return {}
            raise AssertionError((method, path))
        return state, api

    def test_publish_picks_only_changed_files(self):
        files = {'llms.txt': 'new', 'llms-full.txt': 'same', 'geo/llms.txt': 'new', 'geo/data/facts.json': 'new'}
        state, api = self._fake({'llms.txt': 'old', 'llms-full.txt': 'same',
                                 'geo/llms.txt': 'old', 'geo/data/facts.json': 'old'})
        with patch.object(geo_facts, 'api', api):
            changed = geo_facts.publish(files, 1987)
        self.assertEqual(changed, ['geo/data/facts.json', 'geo/llms.txt', 'llms.txt'])
        self.assertEqual(len(state['commits']), 1)
        self.assertIn('5개 몰', state['commits'][0])

    def test_publish_without_changes_makes_no_commit(self):
        files = {'llms.txt': 'same', 'llms-full.txt': 'same', 'geo/llms.txt': 'same', 'geo/data/facts.json': 'same'}
        state, api = self._fake(dict(files))
        with patch.object(geo_facts, 'api', api):
            changed = geo_facts.publish(files, 1987)
        self.assertEqual(changed, [])
        self.assertEqual(state['commits'], [])


if __name__ == '__main__':
    unittest.main()
