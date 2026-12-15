import csv
import os
import tempfile
from datetime import timedelta
from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import SimpleTestCase, TestCase, override_settings
from django.utils import timezone

from . import titlepages
from .models import Book


class Matching(SimpleTestCase):
    def test_titles(self):
        self.assertTrue(titlepages.same_title('The Lost City of Z: A Tale of Deadly Obsession', 'The Lost City of Z'))
        self.assertTrue(titlepages.same_title('Caitlín', 'CAITLIN'))
        self.assertFalse(titlepages.same_title('Broken Angels', 'Study Guide: Broken Angels'))
        self.assertFalse(titlepages.same_title('', ''))

    def test_writers(self):
        self.assertTrue(titlepages.same_writer('Raoul Cauvin, Glem', ['Glem']))
        self.assertTrue(titlepages.same_writer('Gerard Walschap', 'Gerard Jacob Lodewijk Walschap'))
        self.assertFalse(titlepages.same_writer('Susanna Clarke', ['SuperSummary']))
        self.assertFalse(titlepages.same_writer('', ['Anyone']))

    def test_wanted(self):
        self.assertTrue(titlepages.wanted({'format': 'paper'}))
        self.assertTrue(titlepages.wanted({'format': 'ebook', 'asin': 'B004G60EHS'}))
        self.assertFalse(titlepages.wanted({'format': 'paper', 'isbn': '9780752877327'}))   # fill_pages asks by ISBN
        self.assertFalse(titlepages.wanted({'format': 'paper', 'pages': 48}))
        self.assertFalse(titlepages.wanted({'format': 'audiobook'}))
        self.assertFalse(titlepages.wanted({'format': 'paper', 'publication': '12 issues'}))

    def test_series_counts(self):
        def album(series, n, cat='comic'):
            return {'series': series, 'categories': [cat], 'editions': [{'pages': n}]}
        rows = [album('Jommeke', 48)] * 9 + [album('Jommeke', 32)] \
            + [album('Kort', 48)] * 2 \
            + [album('Gemengd', 48), album('Gemengd', 56), album('Gemengd', 64)] \
            + [album('Roman', 300, 'fantasy')] * 5
        self.assertEqual(titlepages.series_counts(rows), {'Jommeke': 48})

    def test_kb_picks_the_nearest_printing(self):
        printings = [{'pages': 230, 'author': 'Gerard Walschap', 'year': 1981}, {'pages': 345, 'author': 'Gerard Walschap', 'year': 1939},
                     {'pages': 230, 'author': 'Gerard Walschap', 'year': 1993}, {'pages': 99, 'author': 'Someone Else', 'year': 1940}]
        self.assertEqual(titlepages.pick_kb(printings, 'Gerard Walschap', 1941)['pages'], 345)
        self.assertEqual(titlepages.pick_kb(printings, 'Gerard Walschap', None)['pages'], 230)
        self.assertIsNone(titlepages.pick_kb(printings, 'Hugo Claus', None))

    def test_hardcover_search(self):
        results = {'hits': [
            {'document': {'title': 'Study Guide: Jonathan Strange & Mr Norrell', 'author_names': ['SuperSummary'], 'pages': 40}},
            {'document': {'title': 'Jonathan Strange & Mr Norrell', 'author_names': ['Susanna Clarke'], 'pages': 782, 'users_count': 900}},
            {'document': {'title': 'Jonathan Strange & Mr Norrell', 'author_names': ['Susanna Clarke'], 'pages': 1006, 'users_count': 3}},
        ]}
        got = titlepages.from_hardcover_search(results, 'Jonathan Strange & Mr Norrell', 'Susanna Clarke')
        self.assertEqual(got['pages'], 782)
        self.assertIsNone(titlepages.from_hardcover_search(results, 'The Ladies of Grace Adieu', 'Susanna Clarke'))

    def test_open_library_prefers_the_language(self):
        search = {'docs': [{'key': '/works/OL1W', 'title': 'Odysseia', 'author_name': ['Homer'], 'number_of_pages_median': 352}]}
        editions = {'entries': [{'number_of_pages': 400, 'languages': [{'key': '/languages/dut'}]},
                                {'number_of_pages': 420, 'languages': [{'key': '/languages/dut'}]},
                                {'number_of_pages': 352, 'languages': [{'key': '/languages/eng'}]}]}
        with mock.patch.object(titlepages.pages, 'get_json', side_effect=[search, editions]):
            got = titlepages.ol_title('Odysseia', 'Homer', 'nl')
        self.assertEqual((got['pages'], got['source']), (410, 'ol'))
        with mock.patch.object(titlepages.pages, 'get_json', side_effect=[search, {'entries': []}]):
            got = titlepages.ol_title('Odysseia', 'Homer', 'nl')
        self.assertEqual((got['pages'], got['source']), (352, 'ol-work'))


@override_settings(HARDCOVER_API_TOKEN='abc')
class PagesByTitle(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('reader')
        self.t = timezone.now() - timedelta(days=1)
        self.dir = tempfile.mkdtemp()
        self.csv = os.path.join(self.dir, 'pages.csv')
        for i in range(3):
            self.book(f'jom{i}', {'id': 'e1', 'format': 'paper', 'pages': 48}, series='Jommeke', categories=['comic'])
        self.album = self.book('album', {'id': 'e1', 'format': 'paper'}, series='Jommeke', categories=['comic'])
        self.novel = self.book('novel', {'id': 'e1', 'format': 'ebook', 'asin': 'B0', 'language': 'en'}, author='Richard K. Morgan',
                               title='Broken Angels')
        self.odd = self.book('odd', {'id': 'e1', 'format': 'paper', 'language': 'en'}, author='Nobody', title='Unknown')
        self.isbn = self.book('isbn', {'id': 'e1', 'format': 'paper', 'isbn': '9780752877327'}, author='A B', title='Has One')

    def tearDown(self):
        for name in os.listdir(self.dir):
            os.remove(os.path.join(self.dir, name))
        os.rmdir(self.dir)

    def book(self, uid, edition, **extra):
        data = {'id': uid, 'title': uid, 'v': 2, 'lists': {}, 'editions': [edition], **extra}
        return Book.objects.create(user=self.user, uid=uid, title=data['title'], modified=self.t, changed=self.t, data=data)

    def ask(self):
        def hc(title, author):
            return {'pages': 386, 'note': 'Broken Angels / Richard K. Morgan'} if title == 'Broken Angels' else None

        def ol(title, author, language):
            return {'pages': 380, 'source': 'ol', 'note': 'x'} if title == 'Broken Angels' else None
        out = StringIO()
        with mock.patch.object(titlepages, 'hardcover_title', side_effect=hc) as asked_hc, \
             mock.patch.object(titlepages, 'ol_title', side_effect=ol), mock.patch('time.sleep'):
            call_command('pages_by_title', '--user', 'reader', '--out', self.csv, stdout=out, stderr=StringIO())
        self.asked = [c.args[0] for c in asked_hc.call_args_list]
        with open(self.csv, encoding='utf-8-sig', newline='') as f:
            return out.getvalue(), list(csv.DictReader(f))

    def test_proposals(self):
        said, rows = self.ask()
        self.assertIn('3 editions without pages or an ISBN-13.', said)
        self.assertIn('Proposed 2 of 3', said)
        by = {r['book']: r for r in rows}
        self.assertEqual((by['album']['pages'], by['album']['source'], by['album']['keep']), ('48', 'series', 'x'))
        self.assertEqual((by['novel']['pages'], by['novel']['source'], by['novel']['keep']), ('386', 'hardcover', 'x'))  # OL agrees
        self.assertEqual(by['novel']['others'], 'ol 380')
        self.assertNotIn('album', self.asked)          # a comic from its series asks nobody
        self.assertNotIn('Has One', self.asked)        # has an ISBN-13
        self.album.refresh_from_db()
        self.assertNotIn('pages', self.album.data['editions'][0])

    def test_apply_only_the_ticked(self):
        _, rows = self.ask()
        rows[[r['book'] for r in rows].index('novel')]['keep'] = ''
        with open(self.csv, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)
        out = StringIO()
        call_command('pages_by_title', '--user', 'reader', '--apply', self.csv, stdout=out)
        self.assertIn('Would fill the pages of 1 editions, in 1 books.', out.getvalue())
        self.album.refresh_from_db()
        self.assertNotIn('pages', self.album.data['editions'][0])
        call_command('pages_by_title', '--user', 'reader', '--apply', self.csv, '--write', stdout=StringIO())
        self.album.refresh_from_db()
        self.novel.refresh_from_db()
        self.assertEqual(self.album.data['editions'][0]['pages'], 48)
        self.assertGreater(self.album.changed, self.album.modified)
        self.assertNotIn('pages', self.novel.data['editions'][0])
