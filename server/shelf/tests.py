import copy
import json
import time
from unittest import mock

from django.contrib.auth import get_user_model
from shelf import works
from django.test import TestCase


def change(uid, modified, title='A book', deleted=False):
    return {'id': uid, 'modified': modified, 'deleted': deleted,
            'book': None if deleted else {'id': uid, 'title': title, 'added': modified}}


def list_change(uid, modified, name='A list', deleted=False, **extra):
    return {'id': uid, 'modified': modified, 'deleted': deleted,
            'list': None if deleted else {'id': uid, 'name': name, 'group': '', 'order': 0, **extra}}


class SyncTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('reader', password='correct horse battery')
        self.client.force_login(self.user)

    def sync(self, since=None, changes=(), lists=(), lists_since=None):
        res = self.client.post('/api/sync', json.dumps({'schema': 5, 'since': since, 'changes': list(changes),
                                                        'listsSince': lists_since, 'lists': list(lists)}),
                               content_type='application/json')
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()

    def test_round_trip_between_devices(self):
        a = self.sync(changes=[change('b1', '2026-11-14T10:00:00Z', 'Dune')])
        self.assertEqual(a['changes'], [])          # no echo of what we just sent
        b = self.sync()                              # second device, first sync
        self.assertEqual([c['book']['title'] for c in b['changes']], ['Dune'])
        again = self.sync(since=a['cursor'])
        self.assertEqual(again['changes'], [])       # device A already has it

    def test_a_refused_change_is_said_and_the_rest_is_kept(self):
        from .views import MAX_BOOK_BYTES
        big = change('big', '2026-12-06T10:00:00Z', 'x' * (MAX_BOOK_BYTES + 1))
        bad = {'id': 'bad', 'modified': 'yesterday', 'book': {'title': 'Bad'}}
        res = self.sync(changes=[change('small', '2026-12-06T10:00:00Z', 'Small'), big, bad],
                        lists=[list_change('l1', '2026-12-06T10:00:00Z', 'x' * (MAX_BOOK_BYTES + 1))])
        self.assertEqual(res['refused']['books'], [{'id': 'big', 'reason': 'too large'}, {'id': 'bad', 'reason': 'not valid'}])
        self.assertEqual(res['refused']['lists'], [{'id': 'l1', 'reason': 'too large'}])
        self.assertEqual(res['refused']['terms'], [])
        other = self.sync()   # a second device gets the small book only
        self.assertEqual([c['id'] for c in other['changes']], ['small'])
        self.assertEqual(self.sync(changes=[change('ok', '2026-12-06T10:00:00Z')])['refused']['books'], [])

    def test_newer_change_wins_and_older_is_answered(self):
        self.sync(changes=[change('b1', '2026-11-14T10:00:00Z', 'New')])
        res = self.sync(since=None, changes=[change('b1', '2026-11-14T09:00:00Z', 'Old')])
        self.assertEqual(res['changes'][0]['book']['title'], 'New')

    def test_a_change_made_on_an_older_copy_is_behind_whatever_its_time(self):
        # Review of 3.0.1: B tags the book first; A, offline on the copy before that, writes later.
        # A's later time must not win over B's tag: the server keeps B's, sends it back, says so.
        self.sync(changes=[change('b1', '2026-12-18T10:00:00Z', 'Base')])
        self.sync(changes=[change('b1', '2026-12-18T10:05:00Z', 'Tagged on B')])
        mine = {**change('b1', '2026-12-18T10:10:00Z', 'Reviewed on A'), 'base': '2026-12-18T10:00:00Z'}
        res = self.sync(changes=[mine])
        self.assertEqual(res['behind'], ['b1'])
        self.assertEqual([(c['id'], c['modified'], c['book']['title']) for c in res['changes']], [('b1', '2026-12-18T10:05:00Z', 'Tagged on B')])
        self.assertEqual(self.sync()['changes'][0]['book']['title'], 'Tagged on B')
        # Made on the copy the server has: kept, said behind of nothing.
        ok = self.sync(changes=[{**change('b1', '2026-12-18T10:11:00Z', 'Both'), 'base': '2026-12-18T10:05:00.000Z'}])
        self.assertEqual((ok['behind'], ok['changes']), ([], []))
        # Without a base (a copy of the app from before), the newer time wins, as it did.
        old = self.sync(changes=[change('b1', '2026-12-18T10:12:00Z', 'Old app')])
        self.assertEqual((old['behind'], old['changes']), ([], []))
        # A new book has no copy on the server to be behind of.
        self.assertEqual(self.sync(changes=[{**change('b2', '2026-12-18T10:00:00Z'), 'base': '2026-12-18T09:00:00Z'}])['behind'], [])

    def test_deletion_reaches_other_devices(self):
        first = self.sync(changes=[change('b1', '2026-11-14T10:00:00Z')])
        other = self.sync()
        self.sync(changes=[change('b1', '2026-11-14T11:00:00Z', deleted=True)])
        res = self.sync(since=other['cursor'])
        self.assertEqual(res['changes'], [{'id': 'b1', 'modified': '2026-11-14T11:00:00Z', 'deleted': True, 'book': None}])
        self.assertEqual(self.sync()['changes'], [])  # fresh devices get no tombstones
        self.assertTrue(first['cursor'])

    def test_a_cover_kept_as_a_file_travels_without_its_copy_inside(self):
        from io import StringIO

        from django.core.management import call_command

        from .models import Book
        pic = 'data:image/jpeg;base64,' + 'A' * 400
        kept = {'id': 'e1', 'cover': 'covers/own/abc-320.webp', 'thumb': pic}
        alone = {'id': 'e1', 'thumb': pic}   # a photo the server has no file of yet: it stays
        book = lambda uid, e: {'id': uid, 'modified': '2026-12-05T10:00:00Z', 'deleted': False,
                               'book': {'id': uid, 'title': uid, 'added': '2026-12-05', 'v': 2, 'lists': {}, 'editions': [dict(e)],
                                        'trash': [{'at': '2026', 'edition': dict(e), 'reviews': []}]}}
        res = self.sync(changes=[book('b1', kept), book('b2', alone)])
        back = {c['id']: c['book'] for c in res['changes']}
        self.assertEqual(list(back), ['b1'])   # the device gets b1 back, slimmer; b2 is as it sent it
        self.assertNotIn('thumb', back['b1']['editions'][0])
        self.assertNotIn('thumb', back['b1']['trash'][0]['edition'])
        self.assertEqual(Book.objects.get(uid='b2').data['editions'][0]['thumb'], pic)
        # Books from before: the command takes theirs out, and leaves `modified` alone.
        row = Book.objects.get(uid='b1')
        row.data = {**row.data, 'editions': [dict(kept)]}
        row.save()
        out = StringIO()
        call_command('drop_thumbs', stdout=out)
        self.assertIn('of 1 books', out.getvalue())
        row.refresh_from_db()
        self.assertNotIn('thumb', row.data['editions'][0])
        self.assertEqual(Book.objects.get(uid='b2').data['editions'][0]['thumb'], pic)

    def test_requires_login(self):
        self.client.logout()
        res = self.client.post('/api/sync', '{}', content_type='application/json')
        self.assertEqual(res.status_code, 401)

    def test_other_users_books_are_private(self):
        self.sync(changes=[change('b1', '2026-11-14T10:00:00Z')])
        other = get_user_model().objects.create_user('someone', password='x')
        self.client.force_login(other)
        self.assertEqual(self.sync()['changes'], [])

    def test_a_copy_of_the_app_from_before_editions_is_told_to_update(self):
        res = self.client.post('/api/sync', json.dumps({'since': None, 'changes': [change('b1', '2026-11-14T10:00:00Z', 'Dune')]}),
                               content_type='application/json')
        self.assertEqual((res.status_code, res.json()['error']), (409, 'This version of Folio is out of date. Close and reopen it to update.'))
        self.assertEqual(self.sync()['changes'], [])   # and nothing it sent was stored

    def test_a_book_in_the_old_shape_is_stored_in_the_new_one(self):
        from shelf.models import Book
        self.sync(changes=[{**change('b1', '2026-11-14T10:00:00Z', 'Dune'), 'book': {
            'id': 'b1', 'title': 'Dune', 'added': '2026-11-14T10:00:00Z', 'publisher': 'Ace', 'format': 'paper',
            'lists': {'library': {'at': '2026-11-14T10:00:00Z'}, 'read': {'at': '2026-11-14T10:00:00Z'}}}}])
        data = Book.objects.get(uid='b1').data
        self.assertEqual((data['v'], data['lists']), (2, {'read': {'at': '2026-11-14T10:00:00Z'}}))
        self.assertEqual(data['editions'], [{'id': 'e1', 'publisher': 'Ace', 'format': 'paper',
                                             'lists': {'library': {'at': '2026-11-14T10:00:00Z'}}, 'added': '2026-11-14T10:00:00Z'}])

    def test_the_lists_a_book_is_on_travel_with_it(self):
        book = change('b1', '2026-11-14T10:00:00Z', 'Dune')
        book['book'].update(v=2, lists={'read': {'at': '2026-11-14T10:00:00Z'}},
                            editions=[{'id': 'e1', 'lists': {'lent': {'at': '2026-11-14T10:00:00Z', 'note': 'Jan'}}}])
        self.sync(changes=[book])
        self.assertEqual(works.as_kept(self.sync()['changes'][0]['book']), book['book'])   # it comes back with reads (schema 4)
        self.assertIn('reads', self.sync()['changes'][0]['book'])

    def test_lists_round_trip_between_devices(self):
        a = self.sync(lists=[list_change('wishlist', '2026-11-14T10:00:00Z', 'Wishlist', group='Buying')])
        self.assertEqual(a['lists'], [])             # no echo of what we just sent
        b = self.sync()
        self.assertEqual([(c['list']['name'], c['list']['group']) for c in b['lists']], [('Wishlist', 'Buying')])
        self.assertEqual(self.sync(lists_since=a['cursor'])['lists'], [])

    def test_newer_list_wins_and_older_is_answered(self):
        self.sync(lists=[list_change('read', '2026-11-14T10:00:00Z', 'Gelezen')])
        res = self.sync(lists=[list_change('read', '1970-01-01T00:00:00.000Z', 'Read')])
        self.assertEqual(res['lists'][0]['list']['name'], 'Gelezen')

    def test_fresh_device_hears_about_deleted_lists(self):
        # Every device starts with the standard lists, so a new one must learn which are gone.
        self.sync(lists=[list_change('lent', '2026-11-14T10:00:00Z', 'Lent out')])
        self.sync(lists=[list_change('lent', '2026-11-14T11:00:00Z', deleted=True)])
        res = self.sync()
        self.assertEqual(res['lists'], [{'id': 'lent', 'modified': '2026-11-14T11:00:00Z', 'deleted': True, 'list': None}])

    def test_other_users_lists_are_private(self):
        self.sync(lists=[list_change('wishlist', '2026-11-14T10:00:00Z')])
        other = get_user_model().objects.create_user('someone', password='x')
        self.client.force_login(other)
        self.assertEqual(self.sync()['lists'], [])

    def test_gone_says_which_records_were_deleted_and_when(self):
        # Restoring a backup asks, so a book deleted on purpose elsewhere is not quietly brought back.
        self.sync(changes=[change('b1', '2026-11-14T10:00:00Z'), change('b2', '2026-11-14T10:00:00Z')],
                  lists=[list_change('x1', '2026-11-14T10:00:00Z')])
        self.sync(changes=[change('b1', '2026-11-15T10:00:00Z', deleted=True)],
                  lists=[list_change('x1', '2026-11-15T11:00:00Z', deleted=True)])
        res = self.client.post('/api/gone', json.dumps({'books': ['b1', 'b2', 'b9'], 'lists': ['x1'], 'terms': []}),
                               content_type='application/json')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json(), {'books': {'b1': '2026-11-15T10:00:00Z'}, 'lists': {'x1': '2026-11-15T11:00:00Z'}, 'terms': {}})
        other = get_user_model().objects.create_user('someone', password='x')
        self.client.force_login(other)
        res = self.client.post('/api/gone', json.dumps({'books': ['b1']}), content_type='application/json')
        self.assertEqual(res.json()['books'], {})
        self.client.logout()
        self.assertEqual(self.client.post('/api/gone', '{}', content_type='application/json').status_code, 401)

    def test_staff_hear_when_the_nightly_copy_last_ran(self):
        import tempfile, os
        from django.test import override_settings
        with tempfile.TemporaryDirectory() as d:
            stamp = os.path.join(d, 'last-copy.json')
            with override_settings(BACKUP_STAMP=stamp):
                self.assertNotIn('backup', self.sync())          # not staff: not said
                self.user.is_staff = True
                self.user.save()
                self.assertIsNone(self.sync()['backup'])         # never ran
                with open(stamp, 'w') as f:
                    json.dump({'made': '2026-11-20T03:30:00Z', 'checked': '2026-11-21T03:31:00Z', 'file': 'x', 'bytes': 1}, f)
                self.assertEqual(self.sync()['backup'], {'made': '2026-11-20T03:30:00Z', 'checked': '2026-11-21T03:31:00Z'})


class PublishedWhileEditedTests(TestCase):
    """A book is published while a device, not knowing yet, changes it."""
    setUp, sync = SyncTests.setUp, SyncTests.sync

    def test_the_post_is_not_forgotten(self):
        from shelf.models import Book
        book = {'id': 'b1', 'title': 'Fire & Blood', 'boekenWanted': True, 'lists': {'read': {'at': '2026-11-15T16:51:00Z'}},
                'reviews': [{'id': 'r1', 'date': '', 'text': ''}]}
        self.sync(changes=[{'id': 'b1', 'modified': '2026-11-15T16:51:00Z', 'deleted': False, 'book': book}])
        row = Book.objects.get(uid='b1')   # what publishing does
        row.data = {**{k: v for k, v in row.data.items() if k != 'boekenWanted'}, 'boeken': 'fire-blood-herlezing',
                    'url': 'https://x/fire-blood-herlezing/', 'boekenState': {'list': 'read'},
                    'reviews': [{'id': 'r1', 'date': '', 'text': '', 'boeken': 'fire-blood-herlezing', 'sum': 's'}]}
        row.save()
        edited = {**book, 'rating': 8, 'reviews': [{'id': 'r1', 'date': '2026-04-06', 'text': ''}, {'id': 'r2', 'date': '2026-11-01'}]}
        res = self.sync(since='2026-11-15T16:52:00Z', changes=[{'id': 'b1', 'modified': '2026-11-15T16:55:00Z', 'deleted': False, 'book': edited}])
        self.assertEqual([c['book']['boeken'] for c in res['changes']], ['fire-blood-herlezing'])   # the device hears of its post
        data = Book.objects.get(uid='b1').data
        self.assertEqual((data['boeken'], data['rating'], 'boekenWanted' in data), ('fire-blood-herlezing', 8, False))
        self.assertEqual(data['boekenState'], {'list': 'read'})
        self.assertEqual([(r['id'], r['date'], r.get('boeken')) for r in data['reviews']],
                         [('r1', '2026-04-06', 'fire-blood-herlezing'), ('r2', '2026-11-01', None)])

    def test_a_book_taken_off_the_booklog_on_purpose_is_left_alone(self):
        from shelf.models import Book
        self.sync(changes=[{'id': 'b1', 'modified': '2026-11-15T16:51:00Z', 'deleted': False, 'book': {'id': 'b1', 'title': 'X'}}])
        Book.objects.filter(uid='b1').update(data={'id': 'b1', 'title': 'X', 'boeken': 'x'})
        self.sync(changes=[{'id': 'b1', 'modified': '2026-11-15T16:55:00Z', 'deleted': False, 'book': {'id': 'b1', 'title': 'Y'}}])
        self.assertNotIn('boeken', Book.objects.get(uid='b1').data)   # no boekenWanted: not a stale copy


class JobsTogetherTests(TestCase):
    """Two of the server's own jobs read the same copy of a book: neither writes over the other (review of 2.52.2)."""
    setUp, sync = SyncTests.setUp, SyncTests.sync

    def stored(self):
        from shelf.models import Book
        self.sync(changes=[change('b1', '2026-12-18T10:00:00Z', title='Dune')])
        return Book.objects.get(uid='b1')

    def test_a_job_that_read_an_older_copy_waits(self):
        from shelf.models import Book
        row = self.stored()
        covers = Book.objects.get(pk=row.pk)   # a cover job reads the book, then takes its time
        published = Book.objects.get(pk=row.pk)
        self.assertTrue(published.store_unedited(data={**published.data, 'boeken': 'dune'}))
        self.assertFalse(covers.store_unedited(data={**covers.data, 'cover': 'covers/dune.jpg'}))
        data = Book.objects.get(pk=row.pk).data
        self.assertEqual((data.get('boeken'), 'cover' in data), ('dune', False))

    def test_publishing_lays_its_post_over_what_a_job_stored_meanwhile(self):
        from shelf import publish
        from shelf.models import Book
        row = self.stored()
        publishing = Book.objects.get(pk=row.pk)
        job = Book.objects.get(pk=row.pk)
        self.assertTrue(job.store_unedited(data={**job.data, 'cover': 'covers/dune.jpg'}))
        publish.save_row(publishing, {**publishing.data, 'boeken': 'dune', 'url': 'https://x/dune/'})
        stored = Book.objects.get(pk=row.pk)
        self.assertEqual((stored.data.get('boeken'), stored.data.get('cover')), ('dune', 'covers/dune.jpg'))
        self.assertEqual(stored.modified, row.modified)


class HistoryTests(TestCase):
    """Every write that changes a book keeps the copy it replaced, whoever writes it."""
    setUp, sync = SyncTests.setUp, SyncTests.sync

    def history(self, uid='b1'):
        res = self.client.post('/api/history', data=json.dumps({'id': uid}), content_type='application/json')
        self.assertEqual(res.status_code, 200)
        return res.json()['versions']

    def test_a_review_written_over_can_be_found_again(self):
        from shelf.models import Book
        book = {'id': 'b1', 'title': 'Spread Me', 'reviews': [{'id': 'r1', 'date': '2026-12-17', 'rating': 8, 'text': 'Typed on the phone'}]}
        self.sync(changes=[{'id': 'b1', 'modified': '2026-12-17T10:00:00Z', 'deleted': False, 'book': {'id': 'b1', 'title': 'Spread Me'}}])
        self.sync(changes=[{'id': 'b1', 'modified': '2026-12-17T10:05:00Z', 'deleted': False, 'book': book}])
        row = Book.objects.get(uid='b1')
        # A job of the server's own then stores an older copy over it (the Spread Me afternoon).
        Book.objects.filter(pk=row.pk).update(data={'id': 'b1', 'title': 'Spread Me', 'boeken': 'spread-me'})
        versions = self.history()
        self.assertEqual([v['book']['reviews'][0]['text'] if v['book'].get('reviews') else None for v in versions],
                         ['Typed on the phone', None])
        self.assertEqual(versions[0]['by'], 'device')

    def test_the_same_data_again_is_no_new_version(self):
        from shelf.models import Book
        self.sync(changes=[change('b1', '2026-12-17T10:00:00Z', title='Dune')])
        row = Book.objects.get(uid='b1')
        Book.objects.filter(pk=row.pk).update(changed=row.changed)
        Book.objects.filter(pk=row.pk).update(data=row.data)
        self.assertEqual(self.history(), [])
        self.assertEqual(row.versions.count(), 0)

    def test_old_versions_go_but_the_last_twenty_stay(self):
        from datetime import timedelta
        from django.utils import timezone
        from shelf.models import Book, BookVersion
        self.sync(changes=[change('b1', '2026-12-17T10:00:00Z', title='v0')])
        row = Book.objects.get(uid='b1')
        for i in range(1, 26):
            Book.objects.filter(pk=row.pk).update(data={'id': 'b1', 'title': f'v{i}'})
        self.assertEqual(row.versions.count(), 25)   # all younger than 30 days
        BookVersion.objects.filter(book=row).update(at=timezone.now() - timedelta(days=40))
        Book.objects.filter(pk=row.pk).update(data={'id': 'b1', 'title': 'v26'})
        self.assertEqual([v.data['title'] for v in row.versions.all()][:3], ['v25', 'v24', 'v23'])
        self.assertEqual(row.versions.count(), 20)

    def test_the_copy_a_device_started_from(self):
        from shelf.models import Book
        self.sync(changes=[change('b1', '2026-12-17T10:00:00Z', title='Dune')])
        row = Book.objects.get(uid='b1')
        Book.objects.filter(pk=row.pk).update(data={**row.data, 'boeken': 'dune'})          # a job
        self.sync(changes=[change('b1', '2026-12-17T11:00:00Z', title='Dune (Ace)')])       # another device
        ask = lambda at: self.client.post('/api/history', data=json.dumps({'id': 'b1', 'at': at}), content_type='application/json').json()['book']
        self.assertEqual(ask('2026-12-17T10:00:00.000Z'), row.data)    # the first of that time: before the job
        self.assertEqual(ask('2026-12-17T11:00:00Z')['title'], 'Dune (Ace)')   # what it is now
        self.assertIsNone(ask('2026-12-17T09:00:00Z'))

    def test_only_your_own_books(self):
        from django.contrib.auth import get_user_model
        self.sync(changes=[change('b1', '2026-12-17T10:00:00Z', title='Mine')])
        self.sync(changes=[change('b1', '2026-12-17T10:01:00Z', title='Mine, again')])
        other = get_user_model().objects.create_user('other', password='x-other-test')
        self.client.force_login(other)
        self.assertEqual(self.history(), [])
        self.client.logout()
        res = self.client.post('/api/history', data=json.dumps({'id': 'b1'}), content_type='application/json')
        self.assertEqual(res.status_code, 401)


class LoginTests(TestCase):
    def setUp(self):
        get_user_model().objects.create_user('reader', password='correct horse battery')

    def post(self, path, data):
        return self.client.post(path, json.dumps(data), content_type='application/json')

    def test_login_and_logout(self):
        self.assertIsNone(self.client.get('/api/session').json()['user'])
        res = self.post('/api/login', {'username': 'reader', 'password': 'correct horse battery'})
        self.assertEqual(res.json(), {'user': 'reader'})
        self.assertEqual(self.client.get('/api/session').json()['user'], 'reader')
        self.post('/api/logout', {})
        self.assertIsNone(self.client.get('/api/session').json()['user'])

    def test_wrong_password_and_lockout(self):
        for _ in range(10):
            self.assertEqual(self.post('/api/login', {'username': 'reader', 'password': 'nope'}).status_code, 401)
        res = self.post('/api/login', {'username': 'reader', 'password': 'correct horse battery'})
        self.assertEqual(res.status_code, 429)

    def test_the_lockout_lifts_a_quarter_of_an_hour_after_the_first_failure(self):
        start = time.time()
        with mock.patch('shelf.views.time.time', return_value=start):
            for _ in range(10):
                self.post('/api/login', {'username': 'reader', 'password': 'nope'})
        with mock.patch('shelf.views.time.time', return_value=start + 14 * 60):
            self.assertEqual(self.post('/api/login', {'username': 'reader', 'password': 'nope'}).status_code, 429)
        with mock.patch('shelf.views.time.time', return_value=start + 15 * 60 + 1):
            res = self.post('/api/login', {'username': 'reader', 'password': 'correct horse battery'})
            self.assertEqual(res.status_code, 200)

    def test_csrf_is_enforced(self):
        client = self.client_class(enforce_csrf_checks=True)
        res = client.post('/api/login', json.dumps({'username': 'reader', 'password': 'correct horse battery'}),
                          content_type='application/json')
        self.assertEqual(res.status_code, 403)


class ReadsAsTheyComeTests(TestCase):
    """3.13.0 (schema 5): the app keeps books with their reads, and the server stores them as they come."""

    def setUp(self):
        self.user = get_user_model().objects.create_user('reader', password='correct horse battery')
        self.client.force_login(self.user)

    def sync(self, changes=()):
        res = self.client.post('/api/sync', json.dumps({'schema': 5, 'since': None, 'changes': list(changes)}), content_type='application/json')
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()

    BOOK = {'id': 'b1', 'v': 2, 'title': 'Coalescent', 'lists': {}, 'editions': [{'id': 'e1', 'format': 'paper'}],
            'synopsis': 'Een roman over een verborgen gemeenschap.', 'synopsisRef': {'id': 's1', 'ed': 'e1', 'at': 1},
            'reads': [
                # Read once, not when, with words alone (Add review with no day): not the sentence.
                {'id': 'r1', 'ed': 'e1', 'state': 'finished', 'date': '', 'review': {'text': 'The hive stayed with me.', 'rating': None}},
                # Back on To read: a read only its list speaks of, with the id the device gave it.
                {'id': 'k1', 'ed': 'e1', 'state': 'planned', 'date': '', 'listed': {'at': '2026-12-19T10:00:00.000Z'}}],
            'main': 'e1'}

    def test_a_book_with_reads_is_stored_and_given_out_as_it_came(self):
        from shelf.models import Book
        sent = {'id': 'b1', 'modified': '2026-12-19T10:00:00Z', 'deleted': False, 'book': copy.deepcopy(self.BOOK)}
        self.assertEqual(self.sync([sent])['changes'], [])   # kept as sent: nothing comes back
        row = Book.objects.get(uid='b1')
        self.assertEqual({k: v for k, v in row.stored.items() if k != 'id'}, {k: v for k, v in self.BOOK.items() if k != 'id'})
        given = self.sync()['changes'][0]['book']
        self.assertEqual(given['reads'], self.BOOK['reads'])
        self.assertEqual(given['main'], 'e1')   # a planned read keeps the edition it is meant to be of
        # As kept, the read with words alone is marked a read, and comes back as one.
        kept = row.data
        self.assertEqual([r.get('read') for r in kept['reviews']], [True, None])
        self.assertEqual(works.to_reads(kept)['reads'][0], self.BOOK['reads'][0])

    def test_a_post_published_meanwhile_stays_on_its_read(self):
        from shelf.models import Book
        from django.utils import timezone
        t = timezone.now()
        stored = copy.deepcopy(self.BOOK)
        stored.update(boeken='coalescent', url='https://boeken.example/coalescent/')
        stored['reads'][0].update(boeken='coalescent', url='https://boeken.example/coalescent/', sum='4:abc')
        Book.objects.create(user=self.user, uid='b1', title='Coalescent', modified=t, changed=t, data=stored)
        mine = copy.deepcopy(self.BOOK)
        mine['reads'][0]['review']['text'] = 'Changed on a device that had not heard of the post.'
        mine['boekenWanted'] = True
        self.sync([{'id': 'b1', 'modified': '2099-01-01T00:00:00Z', 'deleted': False, 'book': mine}])
        row = Book.objects.get(uid='b1')
        read = row.stored['reads'][0]
        self.assertEqual((read['boeken'], read['sum'], read['review']['text']), ('coalescent', '4:abc', 'Changed on a device that had not heard of the post.'))
        self.assertEqual(row.stored['boeken'], 'coalescent')
        self.assertNotIn('boekenWanted', row.stored)

    def test_settle_on_reads_as_the_app(self):
        book = copy.deepcopy(self.BOOK)
        book['reads'][1].update(state='finished', listed={'at': '2026-12-19T10:00:00.000Z'})
        book['reads'][1].pop('ed')
        book['reads'].insert(0, {'id': 'r0', 'ed': 'gone', 'state': 'finished', 'date': '2019-06-01', 'review': {'text': '', 'rating': 7}})
        works.settle(book, works.STATUS)
        # Read lists the latest read finished; the read only it spoke of goes; no read planned, no main.
        self.assertEqual([(r['id'], 'listed' in r) for r in book['reads']], [('r0', True), ('r1', False)])
        self.assertEqual(book['reads'][0]['ed'], 'e1')
        self.assertNotIn('main', book)
