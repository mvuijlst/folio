"""manage.py fill_languages: every edition gets a language, from the catalogues, the ISBN or the book's original language."""
from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase
from django.utils.dateparse import parse_datetime

from shelf import works
from shelf.management.commands import fill_languages
from shelf.models import Book

WHEN = parse_datetime('2026-11-15T10:00:00Z')


class FillLanguagesTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user('reader', password='x')

    def put(self, uid, **data):
        book = works.upgrade({'id': uid, 'added': '2026-11-15T10:00:00.000Z', 'title': uid, **data})
        return Book.objects.create(user=self.user, uid=uid, data=book, title=uid, modified=WHEN, changed=WHEN)

    def run_it(self, *args):
        answers = {'9789022309032': {'languages': [{'key': '/languages/dut'}]}, '9780330450867': {}, '9782070331000': {},
                   '9789021015996': {}, '9790000000001': {}, '9788804452478': {}, '9781471194436': {}}
        google = {'9780330450867': {'items': [{'volumeInfo': {'language': 'en'}}]}, '9782070331000': {}, '9789021015996': {}, '9790000000001': {},
                  '9788804452478': {}, '9781471194436': {}}

        def fetch(url):
            isbn = url.rsplit('/', 1)[-1].removesuffix('.json') if 'openlibrary' in url else url.split('isbn%3A')[1].split('&')[0]
            return (answers if 'openlibrary' in url else google)[isbn]
        out = StringIO()
        with mock.patch.object(fill_languages, 'fetch', side_effect=fetch):
            call_command('fill_languages', '--user', 'reader', '--pause', '0', *args, stdout=out)
        return out.getvalue()

    def test_every_edition_gets_its_language_booklog_books_too(self):
        self.put('troost', isbn='9789022309032', format='paper')
        self.put('pillars', isbn='9780330450867', format='paper')
        self.put('prince', isbn='9782070331000', format='paper')
        self.put('known', isbn='9780000000001', language='fr')
        Book.objects.create(user=self.user, uid='boeken-x', title='x', modified=WHEN, changed=WHEN,
                            data={**works.upgrade({'id': 'boeken-x', 'title': 'x', 'isbn': '9789022309032'}), 'boeken': 'x'})
        self.put('unlisted', isbn='9789021015996')   # no catalogue says; 978-90 is Dutch
        self.put('nowhere', isbn='9790000000001')
        self.assertIn('Would be: 5 books given a language (3 nl, 1 en, 1 fr)', self.run_it('--dry-run'))
        self.assertNotIn('language', Book.objects.get(uid='troost').data['editions'][0])
        said = self.run_it()
        self.assertIn('not known: nowhere (9790000000001)', said)
        self.assertIn('1 of the books are in the booklog', said)
        langs = {b.uid: b.data['editions'][0].get('language') for b in Book.objects.all()}
        self.assertEqual(langs, {'troost': 'nl', 'pillars': 'en', 'prince': 'fr', 'known': 'fr', 'boeken-x': 'nl',
                                 'unlisted': 'nl', 'nowhere': None})
        row = Book.objects.get(uid='troost')
        self.assertEqual((row.modified, row.changed > WHEN), (WHEN, True))   # devices fetch it; an edit made since still wins
        self.assertIn('Done: 0 books', self.run_it())

    def test_without_an_isbn_an_edition_under_its_original_title_has_the_original_language(self):
        self.put('Ove', originalLanguage='sv', originalTitle='En man som heter Ove')   # a translation: not known
        self.put('Yellowface', originalLanguage='en', format='ebook')
        self.run_it()
        langs = {b.uid: b.data['editions'][0].get('language') for b in Book.objects.all()}
        self.assertEqual(langs, {'Ove': None, 'Yellowface': 'en'})

    def test_a_foreign_isbn_under_the_original_title_gives_way_to_the_title(self):
        self.put('Enemy of God', originalLanguage='en', isbn='9788804452478')            # an Italian ISBN, borrowed
        self.put('Things from the Flood', originalLanguage='sv', originalTitle='Ur varselklotet', isbn='9781471194436')
        said = self.run_it()
        self.assertIn('ISBN of another edition?: Enemy of God (9788804452478): the ISBN says it, the title says en', said)
        langs = {b.uid: b.data['editions'][0].get('language') for b in Book.objects.all()}
        self.assertEqual(langs, {'Enemy of God': 'en', 'Things from the Flood': 'en'})   # the translation keeps its ISBN's
