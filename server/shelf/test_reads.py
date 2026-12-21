"""Reading records (3.0, stage 1): works.py to_reads/from_reads against the fixtures the app's
works.js is tested with (tests/fixtures/reads/), and manage.py check_reads."""
import copy
import json
from io import StringIO
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from django.utils import timezone

from shelf import covers, works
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


class ReadsKeepTheirIdsTests(TestCase):
    """Stage 0 of docs/plans/fresh-look-plan.md: every read has an id of its own and keeps it, and what
    a job does to a cover, a tag, a category or an edition leaves the reads exactly as they were. Until
    3.21.2 a reread came out of any such job with the first read's id, and the devices then wrote it
    over the first read's review."""

    LISTED = {'at': '2026-12-18T19:00:00.000Z'}
    FIRST = {'id': 'b-open', 'ed': 'e1', 'state': 'finished', 'started': '2026-11-01', 'date': '2026-11-20', 'review': {'text': 'The first time.', 'rating': 8}}
    HISTORIES = {
        'a reread, nothing written yet': [FIRST, {'id': 's2', 'ed': 'e1', 'state': 'reading', 'date': '', 'started': '2026-12-18', 'listed': LISTED, 'progress': {'pagesRead': 40}}],
        'a reread with its review begun': [FIRST, {'id': 's2', 'ed': 'e1', 'state': 'reading', 'date': '', 'started': '2026-12-18', 'listed': LISTED, 'review': {'text': 'Again', 'rating': None, 'draft': True}}],
        'back on To read': [FIRST, {'id': 's2', 'ed': 'e2', 'state': 'planned', 'date': '', 'listed': LISTED}],
        'read for the first time': [{'id': 's2', 'ed': 'e1', 'state': 'reading', 'date': '', 'started': '2026-12-18', 'listed': LISTED}],
        'read twice, no day known': [{'id': 'b-read', 'ed': 'e1', 'state': 'finished', 'date': ''}, {'id': 'b-open', 'ed': 'e2', 'state': 'finished', 'date': '', 'started': '2026-12-01', 'listed': {**LISTED, 'started': '2026-12-01'}}],
    }

    def setUp(self):
        self.user = get_user_model().objects.create_user('reader')

    def make(self, reads):
        t = timezone.now()
        Book.objects.all().delete()
        Book.objects.create(user=self.user, uid='b', title='X', modified=t, changed=t, data={
            'id': 'b', 'v': 2, 'title': 'X', **({'main': reads[-1]['ed']} if reads[-1]['state'] in ('reading', 'planned') else {}), 'lists': {}, 'synopsis': 'What it is about.', 'synopsisRef': {'id': 'b-sentence', 'ed': 'e1', 'at': 0}, 'reads': copy.deepcopy(reads),
            'editions': [{'id': 'e1', 'format': 'paper', 'cover': 'https://covers.openlibrary.org/b/id/1-L.jpg'}, {'id': 'e2', 'format': 'ebook'}]})
        return Book.objects.get(uid='b')

    def stored(self):
        return Book.objects.values_list('stored', flat=True).get(uid='b')

    def test_a_job_that_changes_something_else_leaves_the_reads_as_they_were(self):
        def in_place(row):   # fill_pages, fill_languages, fill_from_national
            row.data['editions'][0]['pages'] = 300
            row.save(update_fields=['data', 'changed'])

        def tagged(row):     # add_tags, set_categories, apply_fixes, fill_original
            self.assertTrue(row.store_unedited(data={**copy.deepcopy(row.data), 'tags': ['new'], 'categories': ['fiction']}))

        def settled(row):
            row.data = works.settle(copy.deepcopy(row.data))
            row.data['tags'] = ['new']
            row.save()

        def covered(row):
            with mock.patch('shelf.covers.keep', return_value=('covers/x.webp', 0.66, None)):
                self.assertEqual(len(covers.adopt(self.user)), 1)
        for name, reads in self.HISTORIES.items():
            for job in (in_place, tagged, settled, covered):
                with self.subTest(name, job=job.__name__):
                    row = self.make(reads)
                    before = copy.deepcopy(self.stored())
                    job(row)
                    after = self.stored()
                    self.assertNotEqual(after, before)
                    self.assertEqual(after['reads'], reads)
                    self.assertEqual(after['synopsis'], before['synopsis'])
                    self.assertEqual([k for k in after if k in before], [k for k in before if k in after])   # no new text for the same
                    self.assertEqual(works.from_reads(after), Book.objects.get(uid='b').data)

    def test_a_job_that_changes_the_reading_renames_no_read(self):
        for name, reads in self.HISTORIES.items():
            with self.subTest(name):
                row = self.make(reads)
                data = copy.deepcopy(row.data)
                data.setdefault('reviews', []).append({'id': 'old', 'ed': 'e1', 'date': '2001-01-01', 'rating': 6, 'text': ''})
                self.assertTrue(row.store_unedited(data=data))
                stored = self.stored()['reads']
                self.assertEqual(len(stored), len(reads) + 1)
                found = {r['id']: (r['ed'], r['state'], r['date'], r.get('review'), r.get('listed')) for r in stored}
                for r in reads:
                    self.assertEqual(found[r['id']], (r['ed'], r['state'], r['date'], r.get('review'), r.get('listed')))

    def test_a_second_read_with_a_taken_id_gets_its_own(self):
        book = works.settle({'id': 'b', 'v': 2, 'lists': {}, 'editions': [{'id': 'e1'}], 'reads': copy.deepcopy(
            [self.FIRST, {'id': 'b-open', 'ed': 'e1', 'state': 'reading', 'date': '', 'listed': self.LISTED}, {'id': 'b-open-2', 'ed': 'e1', 'state': 'finished', 'date': '2025-01-01'}])})
        self.assertEqual([r['id'] for r in book['reads']], ['b-open', 'b-open-3', 'b-open-2'])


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
