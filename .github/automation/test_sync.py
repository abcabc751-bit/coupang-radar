"""Offline checks for owner identity, precedence and recovery."""
import unittest
from unittest.mock import patch

from sync import OWNER, compile_feed, encode, trusted
from test_partner_rows import BASE, block

PRIMARY = {'items': [{'product_id': '100'}], 'naver': [{'product_id': '200'}],
           'updated_at': '2026-12-21T00:00:00+09:00', 'toss': [BASE]}


@patch('sync.time.time', return_value=1893456000)
class SyncTests(unittest.TestCase):
    def test_only_repository_owner(self, clock):
        owner = {'user': {'id': OWNER}, 'author_association': 'OWNER'}
        self.assertTrue(trusted(owner))
        for changes in ({'user': {'id': OWNER + 1}}, {'author_association': 'MEMBER'},
                        {'pull_request': {'url': 'not-used'}}):
            self.assertFalse(trusted(dict(owner, **changes)))

    def test_new_item_and_idempotence(self, clock):
        row = dict(BASE, id='other', commission_rate_pct=5)
        sources = [(1, block([BASE, row])), (2, block([row]))]
        feed, count, warnings = compile_feed(PRIMARY, sources)
        self.assertEqual((count, warnings), (3, []))
        self.assertEqual(feed['backup'], [BASE])
        self.assertEqual(feed['offers'], [dict(BASE, id='other')])
        self.assertNotIn(b'commission', encode(feed))
        self.assertEqual(compile_feed(PRIMARY, sources, feed)[0], feed)
        self.assertEqual(compile_feed(PRIMARY, [], feed)[0]['offers'], [])

    def test_updates_cannot_swap_platform_or_link(self, clock):
        later = dict(BASE, updated_at='2026-12-20T18:00:00+09:00', price_krw=19000)
        attack = dict(later, affiliate_url='https://toss.shopping/_m/other99')
        self.assertEqual(compile_feed(PRIMARY, [(1, block([later, BASE, attack]))])[0]['offers'], [later])
        invalid = [dict(later, id='100'), dict(later, id='nv10'),
                   dict(later, updated_at='2099-12-20T10:00:00+09:00')]
        self.assertEqual(compile_feed(PRIMARY, [(1, block(invalid))])[0]['offers'], [])

    def test_omitted_and_empty_are_different(self, clock):
        original = compile_feed(PRIMARY, [])[0]
        missing = PRIMARY.copy()
        del missing['toss']
        self.assertEqual(compile_feed(missing, [], original)[0], original)
        cleared = compile_feed(dict(PRIMARY, toss=[]), [(1, block([BASE]))], original)[0]
        self.assertEqual(cleared['backup'] + cleared['offers'], [])
        with self.assertRaises(ValueError):
            compile_feed(dict(PRIMARY, items=[]), [], original)

if __name__ == '__main__':
    unittest.main()
