"""Check public search metadata against the visible catalog and guide links offline."""
import json
import unittest
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit


ROOT = Path(__file__).resolve().parents[2]
SITE = 'https://cheojeogadang.kr/'


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.url = urljoin(SITE, path.relative_to(ROOT).as_posix().removesuffix('index.html'))
        self.links, self.types = set(), set()
        self.cards, self.schemas = [], []
        self.card = None
        self.in_name = self.in_schema = False
        self.feed(path.read_text(encoding='utf-8'))
        self.close()

    def record_types(self, node):
        kind = node.get('@type', [])
        self.types.update([kind] if isinstance(kind, str) else kind)
        return node

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        classes = attrs.get('class', '').split()
        if tag == 'script':
            self.in_schema = attrs.get('type') == 'application/ld+json'
        elif tag == 'a' and attrs.get('href'):
            target = urlsplit(urljoin(self.url, attrs['href']))
            self.links.add(target._replace(query='', fragment='').geturl())
        elif tag == 'article' and 'card' in classes:
            self.card = {'url': SITE + '?item=' + attrs['data-product-id'], 'name': ''}
            self.cards.append(self.card)
        elif self.card and tag == 'img':
            self.card['image'] = urljoin(self.url, attrs['src'])
        elif self.card and tag == 'h3' and 'name' in classes:
            self.in_name = True

    def handle_data(self, text):
        if self.in_schema:
            self.schemas.append(json.loads(text, object_hook=self.record_types))
        elif self.in_name:
            self.card['name'] += text

    def handle_endtag(self, tag):
        if tag == 'script':
            self.in_schema = False
        elif tag == 'h3':
            self.in_name = False
        elif tag == 'article':
            self.card = None

    def schema(self, kind):
        node, = (s for s in self.schemas if s.get('@type') == kind)
        return node


class SearchMarkupTests(unittest.TestCase):
    def test_dataset(self):
        dataset = Page(ROOT / 'index.html').schema('Dataset')
        self.assertTrue(50 <= len(dataset['description'].strip()) <= 5000)
        self.assertEqual(dataset['creator']['@type'], 'Organization')
        self.assertTrue(dataset['creator']['name'].strip())

    def test_deal_lists(self):
        for path in ROOT.glob('deals/*/index.html'):
            with self.subTest(page=path.parent.name):
                page = Page(path)
                self.assertFalse(page.types & {'Product', 'Offer'})
                listing = page.schema('ItemList')
                items = listing['itemListElement']
                self.assertTrue(page.cards)
                self.assertEqual(listing['numberOfItems'], len(page.cards))
                self.assertEqual(len(items), len(page.cards))
                for pos, (item, card) in enumerate(zip(items, page.cards), 1):
                    self.assertEqual(item['@type'], 'ListItem')
                    self.assertEqual(item['position'], pos)
                    self.assertEqual(item['url'], card['url'])
                    self.assertEqual(item['image'], card['image'])
                    self.assertEqual(item['name'], card['name'].strip())

    def test_guide_links(self):
        home = Page(ROOT / 'index.html')
        sitemap = {loc.text for loc in ET.parse(ROOT / 'sitemap.xml').iterfind('.//{*}loc')}
        articles = {p.url: p for p in map(Page, ROOT.glob('docs/marketing_20261221/*.html'))}
        used = set()
        for path in ROOT.glob('compare/*/index.html'):
            with self.subTest(guide=path.parent.name):
                guide = Page(path)
                matches = guide.links & articles.keys()
                self.assertEqual(len(matches), 1)
                article = matches.pop()
                self.assertNotIn(article, used)
                used.add(article)
                self.assertIn(guide.url, articles[article].links)
                for url in (guide.url, article):
                    self.assertIn(url, home.links)
                    self.assertIn(url, sitemap)
        self.assertTrue(used)
