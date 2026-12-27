"""Offline checks for owner identity, precedence, recovery and status publishing."""
import base64
import hashlib
import json
import unittest
from datetime import datetime
from unittest.mock import patch

from sync import (BRANCH, OWNER, REPO, STATUS, TARGET, compile_feed, encode, main,
                  publish_file, render_status, submissions, trusted)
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

class StatusTests(unittest.TestCase):
    revision = 'c' * 40

    @patch('sync.Path.glob')
    @patch('sync.records')
    def test_report_links_only_latest_owner_comment(self, records, files):
        files.return_value = []
        owner = {'user': {'id': OWNER}, 'author_association': 'OWNER'}
        issue = dict(owner, number=1)
        comment = dict(owner, id=77, updated_at='2026-12-21T05:48:18Z', body='private text')
        records.side_effect = [[issue], [comment, dict(comment, id=76, updated_at='2026-12-20T05:00:00Z'),
                                         dict(comment, id=78, user={'id': 0}),
                                         dict(comment, id='untrusted')]]
        refs = []
        list(submissions(refs))
        status = render_status(PRIMARY, {'offers': [], 'backup': []}, [], self.revision,
                               datetime.fromisoformat(PRIMARY['updated_at']), refs).decode()
        self.assertIn('issues/1#issuecomment-77)', status)
        self.assertIn('14:48:18 KST', status)
        self.assertNotIn('private text', status)
        self.assertEqual(len(refs), 2)

    def test_expiry_boundaries_and_public_fields(self):
        rows = [{'deal_ends_at': d} for d in ['2026-12-21T00:00:00+09:00',
                '2026-12-21T14:59:59+00:00', None, 'invalid']]
        primary = dict(PRIMARY, ohou=rows, ali={'items': [{'title': 'secret'}]},
                       updated_at='2026-12-20T15:00:00+00:00')
        overlay = {'offers': [BASE], 'backup': [BASE, BASE]}

        def report(at):
            return render_status(primary, overlay, ['secret'], self.revision, datetime.fromisoformat(at)).decode()

        first = report('2026-12-21T00:00:00+09:00')
        self.assertIn('종료 전 1건, 종료 1건, 미확인 2건', first)
        self.assertIn('토스쇼핑 특가 기한은 동기화 당시 기준으로 종료 전 0건, 종료 0건, 기한 없음 1건입니다.', first)
        self.assertIn('2026-12-21 00:00:00 KST', first)
        self.assertIn('보완 목록 1건 · 백업 2건 · 검증 경고 1건', first)
        self.assertIn('| **합계** | **8** |', first)
        self.assertNotIn('secret', first)
        self.assertNotIn(BASE['affiliate_url'], first)
        self.assertEqual(first, report('2026-12-21T23:59:58+09:00'))
        self.assertIn('종료 전 0건, 종료 2건, 미확인 2건', report('2026-12-21T23:59:59+09:00'))
        with self.assertRaises(ValueError):
            render_status(primary, overlay, [], 'untrusted', datetime.now())

    def test_toss_deadline_counts(self):
        primary = dict(PRIMARY, toss=[{'deal_ends_at': '2026-12-21T00:00:00+09:00'}, {'deal_ends_at': None}, {}])
        status = render_status(primary, {'offers': [], 'backup': []}, [], self.revision,
                               datetime.fromisoformat('2026-12-21T00:00:00+09:00')).decode()
        self.assertIn('토스쇼핑 특가 기한은 동기화 당시 기준으로 종료 전 0건, 종료 1건, 기한 없음 2건입니다.', status)

    @patch('sync.api')
    def test_publish_verifies_content_and_limits_paths(self, remote):
        old = {'sha': 'prior', 'content': base64.b64encode(b'old')}
        publish_file(STATUS, b'old', old, 'same')
        remote.assert_not_called()
        with self.assertRaises(ValueError):
            publish_file('/contents/index.html', b'x', old, 'invalid')
        remote.side_effect = [{'content': {'path': 'STATUS.md'}, 'commit': {'sha': 'updated'}}, old]
        with self.assertRaisesRegex(RuntimeError, 'differs'):
            publish_file(STATUS, b'new', old, 'update')
        self.assertEqual(remote.call_args_list[0].args[1]['sha'], 'prior')

    @patch.dict('os.environ', {'GITHUB_REPOSITORY': REPO, 'GITHUB_REF': 'refs/heads/main',
                               'GH_TOKEN': 'offline-only', 'GITHUB_STEP_SUMMARY': ''})
    @patch('sys.argv', ['sync.py', '--publish'])
    @patch('sync.subprocess.check_output', return_value=revision)
    @patch('sync.submissions', return_value=[])
    @patch('sync.Path.read_text', return_value=json.dumps(PRIMARY))
    @patch('sync.sync_geo_facts')
    @patch('sync.api')
    def test_code_only_push_updates_report_once(self, remote, geo, *_):
        feed = compile_feed(PRIMARY, [])[0]
        feed['confirmed'] = {'revision': 'a' * 40, 'updated_at': PRIMARY['updated_at'],
                             'digest': hashlib.sha256(encode(PRIMARY)).hexdigest()}
        overlay = {'content': base64.b64encode(encode(feed))}
        report = {'content': base64.b64encode(render_status(PRIMARY, feed, [], self.revision, datetime.now()))}
        remote.side_effect = [overlay, None, {'content': {'path': 'STATUS.md'}, 'commit': {'sha': 'written'}},
                              report, overlay, report]
        main()
        main()
        requests = remote.call_args_list
        self.assertEqual([c.args[0] for c in requests], [
            TARGET+'?ref='+BRANCH, STATUS+'?ref='+BRANCH, STATUS, STATUS+'?ref=written',
            TARGET+'?ref='+BRANCH, STATUS+'?ref='+BRANCH])
        payload = requests[2].args[1]
        self.assertEqual(payload['branch'], BRANCH)
        self.assertEqual(base64.b64decode(payload['content']), base64.b64decode(report['content']))
        self.assertEqual(geo.call_count, 2)


if __name__ == '__main__':
    unittest.main()
