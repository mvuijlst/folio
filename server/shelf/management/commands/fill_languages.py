"""Gives every edition that has no language one. A book always has a language.

    manage.py fill_languages --user NAME [--dry-run] [--pause SECONDS]

For each edition with no language, of any book (one in the booklog too: its post then gets the
language with the next publish):
- with an ISBN, Open Library's record of that edition is asked, and where it says none, Google
  Books; where neither does, the ISBN's registration group (where the edition was published:
  978-90 is Dutch, 978-0 English);
- without one, or where all of those are silent, the book's original language, when the edition
  is under the book's own title (not a translation under another title).
What one of them says becomes the edition's language. A changed
book keeps its `modified` (an edit made on a device since still wins) and gets a new `changed`,
so every device fetches it. Repeatable: what has a language is not asked again, and what no
catalogue knows is reported.
"""
import json
import time
import urllib.parse
import urllib.request

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from shelf.models import Book
from shelf.sources import came_from, may_fill

# Open Library names a language by its MARC code; the shelf, like the booklog, by two letters.
MARC = {'eng': 'en', 'dut': 'nl', 'fre': 'fr', 'ger': 'de', 'spa': 'es', 'ita': 'it', 'por': 'pt', 'swe': 'sv', 'dan': 'da',
        'nor': 'no', 'fin': 'fi', 'pol': 'pl', 'rus': 'ru', 'lat': 'la', 'gre': 'el', 'jpn': 'ja', 'chi': 'zh', 'afr': 'af', 'fry': 'fy'}
AGENT = {'User-Agent': 'Folio/2 (language of a scanned book)'}


def fetch(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=10) as res:
        return json.loads(res.read().decode('utf-8'))


def from_open_library(isbn):
    try:
        data = fetch(f'https://openlibrary.org/isbn/{isbn}.json')
    except Exception:
        return ''
    key = str(((data.get('languages') or [{}])[0] or {}).get('key') or '').rsplit('/', 1)[-1]
    return MARC.get(key, '')


def from_google(isbn):
    query = urllib.parse.urlencode({'q': f'isbn:{isbn}', 'maxResults': 1, 'fields': 'items(volumeInfo(language))'})
    try:
        data = fetch(f'https://www.googleapis.com/books/v1/volumes?{query}')
    except Exception:
        return ''
    code = str((((data.get('items') or [{}])[0] or {}).get('volumeInfo') or {}).get('language') or '')
    return code if len(code) == 2 and code.isalpha() and code.islower() else ''


# ISBN registration groups that publish in one language, after 978 (979-10 is French too).
GROUPS = [('0', 'en'), ('1', 'en'), ('2', 'fr'), ('3', 'de'), ('90', 'nl'), ('94', 'nl'), ('84', 'es'), ('88', 'it'),
          ('85', 'pt'), ('972', 'pt'), ('989', 'pt'), ('91', 'sv'), ('87', 'da'), ('82', 'no'), ('951', 'fi'), ('952', 'fi'),
          ('83', 'pl'), ('5', 'ru')]


def from_group(isbn):
    if isbn.startswith('97910'):
        return 'fr'
    if not isbn.startswith('978'):
        return ''
    return next((code for prefix, code in sorted(GROUPS, key=lambda g: -len(g[0])) if isbn[3:].startswith(prefix)), '')


def language_of(isbn):
    """→ (language, where it was found: 'catalogue' or 'isbn'), or ('', '')"""
    code = from_open_library(isbn) or from_google(isbn)
    if code:
        return code, 'catalogue'
    code = from_group(isbn)
    return (code, 'isbn') if code else ('', '')


def fold(text):
    return ' '.join(''.join(c if c.isalnum() else ' ' for c in str(text or '').lower()).split())


def from_original(book, edition):
    """The book's original language, for an edition under the book's own title, which is then
    the original's: not for a translation (an edition titled otherwise, or a book whose title is
    not its original title)."""
    original = str(book.get('originalLanguage') or '')
    if len(original) != 2:
        return ''
    title = fold(book.get('title'))
    if edition.get('title') and fold(edition['title']) != title:
        return ''
    if book.get('originalTitle') and fold(book['originalTitle']) != title:
        return ''
    return original


class Command(BaseCommand):
    help = 'Fill in the language of scanned editions that have none, from Open Library or Google Books (repeatable).'

    def add_arguments(self, parser):
        parser.add_argument('--user', required=True, help='whose shelf')
        parser.add_argument('--dry-run', action='store_true', help='look the languages up and say what would change; change nothing')
        parser.add_argument('--pause', type=float, default=0.5, help='seconds between lookups (default 0.5), to be kind to the catalogues')

    def handle(self, user, dry_run, pause, **options):
        try:
            account = get_user_model().objects.get(username=user)
        except get_user_model().DoesNotExist:
            raise CommandError(f'There is no user "{user}".')
        found, unknown, unlike, suspect, books, by_group, by_original, booklog = {}, [], [], [], 0, 0, 0, 0
        for row in Book.shelf(account).order_by('pk'):
            data = row.data
            if not isinstance(data.get('editions'), list):
                continue
            changed = False
            for edition in data['editions']:
                isbn = str(edition.get('isbn') or '')
                if not may_fill(edition, 'language'):
                    continue
                code, source = '', ''
                if isbn:
                    code, source = language_of(isbn)
                    if pause:
                        time.sleep(pause)
                # An edition under the book's own, original title is in the original's language. Where
                # its ISBN says otherwise, the ISBN is most likely another edition's (a borrowed one).
                own = from_original(data, edition)
                if own and code and code != own:
                    suspect.append(f'{row.title} ({isbn}): the ISBN says {code}, the title says {own}')
                    code = ''
                if not code:
                    code = own
                    source = 'original' if code else ''
                by_group += source == 'isbn'
                by_original += source == 'original'
                if not code:
                    unknown.append(f'{row.title or isbn} ({isbn or "no ISBN"}{", in the booklog" if data.get("boeken") else ""})')
                    continue
                edition['language'] = code
                came_from(edition, 'language', source)
                found[code] = found.get(code, 0) + 1
                if code != data.get('originalLanguage'):
                    # Not the original's language: a translation, or a catalogue that is wrong. Say which, to check.
                    unlike.append(f'{row.title} ({isbn or "no ISBN"}): {code} from {source}, written in {data.get("originalLanguage") or "?"}')
                changed = True
            if changed:
                books += 1
                booklog += bool(data.get('boeken'))
                if not dry_run:
                    # The record as it is now, in case a device saved it while the lookups ran.
                    fresh = Book.objects.get(pk=row.pk)
                    if fresh.deleted or fresh.modified != row.modified:
                        continue
                    fresh.data = data
                    fresh.changed = timezone.now()
                    fresh.save(update_fields=['data', 'changed'])
        said = ', '.join(f'{n} {code}' for code, n in sorted(found.items(), key=lambda kv: -kv[1])) or 'none'
        self.stdout.write(('Would be: ' if dry_run else 'Done: ') + f'{books} books given a language ({said}); '
                          f"{by_group} editions only by the ISBN's registration group, {by_original} from the book's original language; "
                          f'{booklog} of the books are in the booklog (their posts get the language with the next publish); '
                          f'{len(unknown)} editions whose language is not known')
        for line in suspect:
            self.stdout.write(f'  ISBN of another edition?: {line}')
        for line in unlike:
            self.stdout.write(f'  not the original language: {line}')
        for line in unknown:
            self.stdout.write(f'  not known: {line}')
