"""Reading records (3.0, stage 1): works.py to_reads/from_reads against the fixtures the app's
works.js is tested with (tests/fixtures/reads/), and manage.py check_reads."""
import copy
import json
from io import StringIO
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from shelf import works
from shelf.models import Book

FIXTURES = Path(__file__).resolve().parents[2] / 'tests' / 'fixtures' / 'reads'


class ReadsTests(SimpleTestCase):
    def test_every_fixture_becomes_what_the_app_makes_of_it_and_back(self):
        found = {p.stem: json.loads(p.read_text(encoding='utf-8')) for p in sorted(FIXTURES.glob('*.json'))}
        self.assertGreaterEqual(len(found), 8)
        for name, f in found.items():
            with self.subTest(name):
                before = copy.deepcopy(f['before'])
                self.assertEqual(works.to_reads(f['before']), f['after'])
                self.assertEqual(f['before'], before)
                self.assertEqual(works.from_reads(f['after']), f['before'])

    def test_a_read_that_says_nothing_is_a_review_only_where_no_list_speaks_of_it(self):
        # Given up, the day not known (the app's reading.js, 3.11.0): a review all the same. The read a
        # reading list alone made (on Read, nothing written) is that list's, no review. As works.js.
        book = {'id': 'g', 'lists': {}, 'reads': [
            {'id': 'kept', 'state': 'abandoned', 'date': ''},
            {'id': 'g-read', 'state': 'finished', 'date': '', 'listed': {'at': '2026-12-01T08:00:00.000Z'}}]}
        kept = works.from_reads(book)
        self.assertEqual(kept['reviews'], [{'id': 'kept', 'date': '', 'rating': None, 'text': '', 'dnf': True}])
        self.assertEqual(kept['lists'], {'read': {'at': '2026-12-01T08:00:00.000Z'}})


class CheckReadsTests(TestCase):
    def test_says_which_books_would_not_come_back_the_same(self):
        user = get_user_model().objects.create_user('reader')
        t = timezone.now()
        for f in sorted(FIXTURES.glob('*.json')):
            data = json.loads(f.read_text(encoding='utf-8'))['before']
            Book.objects.create(user=user, uid=data['id'], title=data.get('title', ''), modified=t, changed=t, data=data)
        out = StringIO()
        call_command('check_reads', '--user', 'reader', stdout=out)
        n = len(list(FIXTURES.glob('*.json')))
        self.assertIn(f'{n} books: {n} come back the same', out.getvalue())


class StoredAsReadsTests(TestCase):
    """3.0 stage 2: Book stores reads, and `data` is the book as kept before, both ways exactly."""

    def setUp(self):
        self.user = get_user_model().objects.create_user('reader')
        self.t = timezone.now()
        f = json.loads((FIXTURES / 'read-with-sentence.json').read_text(encoding='utf-8'))
        self.kept, self.reads = f['before'], f['after']

    def make(self, data=None):
        return Book.objects.create(user=self.user, uid='b', title='X', modified=self.t, changed=self.t,
                                   data=copy.deepcopy(data or self.kept))

    def stored(self):
        return Book.objects.values_list('stored', flat=True).get(uid='b')

    def test_a_book_is_stored_with_reads_and_given_back_as_it_was(self):
        self.make()
        self.assertEqual(self.stored(), self.reads)
        row = Book.objects.get(uid='b')
        self.assertEqual(row.data, self.kept)
        self.assertEqual(row.as_change()['book'], self.reads)   # sync gives it out with its reads (schema 4)

    def test_a_change_made_in_data_is_stored_by_save(self):
        self.make()
        row = Book.objects.get(uid='b')
        row.data['reviews'][0]['text'] = 'Changed.'
        row.data['tags'] = ['new']
        row.save()
        row = Book.objects.get(uid='b')
        self.assertEqual(row.data['reviews'][0]['text'], 'Changed.')
        self.assertEqual(row.data['tags'], ['new'])
        self.assertIn('reads', self.stored())
        self.assertNotIn('reviews', self.stored())

    def test_an_update_and_store_unedited_store_reads_too(self):
        row = self.make()
        Book.objects.filter(pk=row.pk).update(data={**self.kept, 'tags': ['a']})
        self.assertEqual(self.stored(), {**self.reads, 'tags': ['a']})
        row = Book.objects.get(uid='b')
        self.assertTrue(row.store_unedited(data={**row.data, 'tags': ['b']}))
        self.assertEqual(self.stored(), {**self.reads, 'tags': ['b']})
        self.assertEqual(row.data['tags'], ['b'])
        self.assertEqual(Book.objects.get(uid='b').data, {**self.kept, 'tags': ['b']})

    def test_data_that_has_reads_already_is_stored_as_given(self):
        row = self.make(self.reads)
        self.assertEqual(self.stored(), self.reads)
        self.assertEqual(row.data, self.kept)

    def test_a_reload_reads_what_is_stored_now(self):
        row = self.make()
        Book.objects.filter(pk=row.pk).update(data={**self.kept, 'tags': ['other']})
        row.refresh_from_db()
        self.assertEqual(row.data['tags'], ['other'])

    def test_a_query_on_a_key_of_the_book_still_finds_it(self):
        self.make({**self.kept, 'boeken': 'post', 'trashed': '2026-12-18T00:00:00Z'})
        self.assertTrue(Book.objects.filter(stored__boeken='post').exists())
        self.assertFalse(Book.shelf(self.user).exists())
        self.assertTrue(Book.kept(self.user).exists())

    def test_history_gives_earlier_copies_as_kept_before(self):
        row = self.make()
        row.data = {**self.kept, 'tags': ['later']}
        row.save()
        self.client.force_login(self.user)
        res = self.client.post('/api/history', json.dumps({'id': 'b'}), content_type='application/json').json()
        self.assertEqual([v['book'] for v in res['versions']], [self.kept])
        res = self.client.post('/api/history', json.dumps({'id': 'b', 'at': self.t.isoformat()}), content_type='application/json').json()
        self.assertEqual(res['book'], self.kept)


class FillStartedTests(TestCase):
    """manage.py fill_started: a past read's start day from the booklog's git history."""

    def test_the_first_commit_that_put_the_post_on_reading_is_the_day_it_started(self):
        import os
        import subprocess
        import tempfile
        user = get_user_model().objects.create_user('reader')
        t = timezone.now()
        with tempfile.TemporaryDirectory() as repo:
            posts = Path(repo, 'site', 'content', 'posts')
            posts.mkdir(parents=True)

            def commit(subject, status, day):
                (posts / 'dune.md').write_text(f'---\ntitle: Dune\nstatus: {status}\n---\n{subject}\n', encoding='utf-8')
                env = {**os.environ, 'GIT_AUTHOR_DATE': f'{day}T12:00:00', 'GIT_COMMITTER_DATE': f'{day}T12:00:00',
                       'GIT_AUTHOR_NAME': 't', 'GIT_AUTHOR_EMAIL': 't@t', 'GIT_COMMITTER_NAME': 't', 'GIT_COMMITTER_EMAIL': 't@t'}
                subprocess.run(['git', '-C', repo, 'add', '-A'], check=True, env=env)
                subprocess.run(['git', '-C', repo, 'commit', '-qm', subject], check=True, env=env)

            subprocess.run(['git', '-C', repo, 'init', '-q'], check=True)
            commit('Te lezen: Dune', 'to-read', '2026-08-01')
            commit('Lezende: Dune', 'reading', '2026-08-03')
            commit('Voortgang Dune (p. 40)', 'reading', '2026-08-05')
            commit('Uitgelezen: Dune', 'read', '2026-08-20')
            Book.objects.create(user=user, uid='b', title='Dune', modified=t, changed=t, data={
                'id': 'b', 'v': 2, 'title': 'Dune', 'boeken': 'dune', 'lists': {'read': {'at': '2026-08-20T20:00:00.000Z'}},
                'reviews': [{'id': 'r', 'date': '2026-08-20', 'rating': 8, 'text': 'Sand.', 'boeken': 'dune'}]})
            out = StringIO()
            call_command('fill_started', '--user', 'reader', '--repo', repo, stdout=out)
        self.assertIn('1 reads of 1 books', out.getvalue())
        row = Book.objects.get(uid='b')
        self.assertEqual(row.data['reviews'][0]['started'], '2026-08-03')
        self.assertEqual(row.stored['reads'][0]['started'], '2026-08-03')
        self.assertEqual(row.modified, t)   # not an edit of yours
