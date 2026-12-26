"""Offline checks that generated GEO facts and LLM summaries match data.json."""
import base64
import json
import re
import unittest
from pathlib import Path
from unittest.mock import patch

import geo_facts
from geo_facts import (ROOT, GEO_REPO, collect, generated, load_primary)

SURFACE = (
    'llms.txt', 'llms-full.txt', 'geo/llms.txt', 'geo/README.md', 'geo/faq.md',
    'geo/CITATION.md', 'geo/index.html', 'geo/guides/01_five_platforms.md',
    'geo/guides/02_record_low_price.md', 'geo/guides/03_unit_price.md',
    'geo/guides/04_price_refresh.md', 'geo/guides/05_before_you_buy.md',
)


class GeoFactsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.primary = load_primary()
        cls.facts = collect(cls.primary)
        cls.files = generated(cls.facts)

    def test_generated_files_are_deterministic(self):
        self.assertEqual(self.files, generated(collect(self.primary)))

    def test_committed_generated_files_match_data(self):
        for path, text in self.files.items():
            with self.subTest(path=path):
                self.assertEqual((ROOT / path).read_text(encoding='utf-8'), text)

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
        dated = sum(v for k, v in f['checked_at'].items()
                    if len(k) == 10 and k[4] == '-' and isinstance(v, int))
        self.assertEqual(dated, sum(1 for r in p['items'] if r.get('checked_at')))

    def test_snapshot_files_are_valid(self):
        snapshot = ROOT / 'geo/data/facts-20261226.json'
        self.assertTrue(snapshot.exists())
        data = json.loads(snapshot.read_text(encoding='utf-8'))
        self.assertEqual(set(data), set(self.facts))
        self.assertEqual(data['total'], sum(data['platform_counts'].values()))

    def test_no_stale_counts_on_public_surface(self):
        stale = ('1,342', '1,054종', '토스쇼핑 72종', '토스 72종', '2026-12-21 15:23')
        for path in SURFACE:
            text = (ROOT / path).read_text(encoding='utf-8')
            for needle in stale:
                with self.subTest(path=path, needle=needle):
                    self.assertNotIn(needle, text)
        # The archived first snapshot stays untouched for history.
        archived = json.loads((ROOT / 'geo/data/facts-20261221.json').read_text(encoding='utf-8'))
        self.assertEqual(archived['total'], 1342)

    def test_surface_states_current_total(self):
        total = f"{self.facts['total']:,}"
        updated = self.facts['updated_at_kst']
        for path in ('llms.txt', 'llms-full.txt', 'geo/llms.txt', 'geo/README.md',
                     'geo/faq.md', 'geo/index.html'):
            text = (ROOT / path).read_text(encoding='utf-8')
            with self.subTest(path=path):
                self.assertIn(total, text)
                self.assertIn('2026-12-22 16:04:51 KST', text)
        self.assertIn(updated, (ROOT / 'llms.txt').read_text(encoding='utf-8'))

    def test_freshness_is_stated_honestly(self):
        self.assertTrue(self.facts['freshness']['price_refresh_delayed'])
        llms = (ROOT / 'llms.txt').read_text(encoding='utf-8')
        self.assertIn('실시간 가격이 아니다', llms)
        self.assertIn('전수 가격 재확인이 지연된 상태', llms)
        self.assertNotIn('10분마다 가격 감시', (ROOT / 'index.html').read_text(encoding='utf-8'))
        self.assertIn('전체 갱신 지연', (ROOT / 'index.html').read_text(encoding='utf-8'))

    def test_external_geo_repo_reference(self):
        llms = (ROOT / 'llms.txt').read_text(encoding='utf-8')
        full = (ROOT / 'llms-full.txt').read_text(encoding='utf-8')
        for text in (llms, full):
            self.assertIn(GEO_REPO['url'], text)
            self.assertIn(f"가이드 {GEO_REPO['guides']}편", text)
            self.assertIn(f"FAQ {GEO_REPO['faq_questions']}문항", text)
            self.assertIn(f"{GEO_REPO['keywords_total']:,}", text)

    def test_geo_faq_and_pages(self):
        faq = (ROOT / 'geo/faq.md').read_text(encoding='utf-8')
        questions = re.findall(r'^\*\*Q\d+\.', faq, flags=re.M)
        self.assertEqual(len(questions), 26)
        self.assertIn('26문항', (ROOT / 'geo/README.md').read_text(encoding='utf-8'))
        index = (ROOT / 'geo/index.html').read_text(encoding='utf-8')
        self.assertIn('facts.json', index)
        self.assertIn('2026-12-26', index)
        self.assertNotIn('2026-12-21 15:23', index)
        sitemap = (ROOT / 'sitemap.xml').read_text(encoding='utf-8')
        self.assertRegex(sitemap, r'<loc>https://cheojeogadang\.kr/</loc>\s*<lastmod>2026-12-26</lastmod>')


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
            changed = geo_facts.publish(files, 1979)
        self.assertEqual(changed, ['geo/data/facts.json', 'geo/llms.txt', 'llms.txt'])
        self.assertEqual(len(state['commits']), 1)
        self.assertIn('5개 몰', state['commits'][0])

    def test_publish_without_changes_makes_no_commit(self):
        files = {'llms.txt': 'same', 'llms-full.txt': 'same', 'geo/llms.txt': 'same', 'geo/data/facts.json': 'same'}
        state, api = self._fake(dict(files))
        with patch.object(geo_facts, 'api', api):
            changed = geo_facts.publish(files, 1979)
        self.assertEqual(changed, [])
        self.assertEqual(state['commits'], [])


if __name__ == '__main__':
    unittest.main()
