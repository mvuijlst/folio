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


plain = works.plain_reviews


class ReadsTests(SimpleTestCase):
    def test_every_fixture_becomes_what_the_app_makes_of_it_and_back(self):
        found = {p.stem: json.loads(p.read_text(encoding='utf-8')) for p in sorted(FIXTURES.glob('*.json'))}
        self.assertGreaterEqual(len(found), 8)
        for name, f in found.items():
            with self.subTest(name):
                before = copy.deepcopy(f['before'])
                self.assertEqual(works.to_reads(f['before']), f['after'])
                self.assertEqual(f['before'], before)
                self.assertEqual(plain(works.from_reads(f['after'])), plain(f['before']))


class CheckReadsTests(TestCase):
    def test_says_which_books_would_not_come_back_the_same(self):
        user = get_user_model().objects.create_user('reader')
        t = timezone.now()
        for f in sorted(FIXTURES.glob('*.json')):
            data = json.loads(f.read_text(encoding='utf-8'))['before']
            Book.objects.create(user=user, uid=data['id'], title=data.get('title', ''), modified=t, changed=t, data=data)
        out = StringIO()
        call_command('check_reads', '--user', 'reader', stdout=out)
        self.assertIn('8 books: 8 come back the same', out.getvalue())
