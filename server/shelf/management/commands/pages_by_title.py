"""Proposes page counts for editions without an ISBN-13, by title and writer (shelf/titlepages.py),
and fills in the proposals that were ticked.

    manage.py pages_by_title --user NAME --out FILE [--pause SECONDS]
    manage.py pages_by_title --user NAME --apply FILE [--write]

--out asks and writes a list (CSV, UTF-8) of what it found, one edition a row: keep, book, edition,
title, writer, language, year, pages, source, found, others. It changes nothing. A row is ticked
(keep = x) already when its count comes from the comic's series, or when two places agree on it
within 10%; untick what is wrong, tick what is right, change a count if you know better.

--apply fills in the ticked rows: the page count of that edition, only if it still has none.
Without --write it only says what it would do. Books on the booklog are filled too (their pages
are published again). A changed book keeps its `modified` (an edit made on a device since still
wins) and gets a new `changed`, so every device fetches it.
"""
import csv
import time

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.utils import timezone

from shelf import pages, titlepages
from shelf.sources import came_from, may_fill
from shelf.models import Book

COLUMNS = ['keep', 'book', 'edition', 'title', 'writer', 'language', 'year', 'pages', 'source', 'found', 'others']


def propose(found):
    """The proposal from what each place said ({source: {pages, note}}): (pages, source, note, ticked)."""
    for source in ('series', 'kb', 'hardcover', 'ol', 'ol-work'):
        if found.get(source):
            first = found[source]
            others = [s for s, f in found.items() if s != source and f]
            ticked = source == 'series' or any(titlepages.agree(first['pages'], found[s]['pages']) for s in others)
            return first['pages'], source, first.get('note', ''), ticked
    return None


class Command(BaseCommand):
    help = 'Propose page counts by title for editions without an ISBN-13, and fill in the ticked proposals.'

    def add_arguments(self, parser):
        parser.add_argument('--user', required=True, help='whose shelf')
        parser.add_argument('--out', help='ask, and write the proposals to this CSV file')
        parser.add_argument('--apply', help='fill in the ticked rows of this CSV file')
        parser.add_argument('--write', action='store_true', help='with --apply: change the shelf')
        parser.add_argument('--pause', type=float, default=1.0, help='seconds between requests (default 1)')

    def say(self, line):
        self.stdout.write(line)
        self.stdout.flush()

    def handle(self, user, out, apply, write, pause, **options):
        try:
            account = get_user_model().objects.get(username=user)
        except get_user_model().DoesNotExist:
            raise CommandError(f'There is no user "{user}".')
        if bool(out) == bool(apply):
            raise CommandError('Give either --out FILE (ask) or --apply FILE (fill in).')
        if out:
            self.ask(account, out, pause)
        else:
            self.fill(account, apply, write)

    def ask(self, account, out, pause):
        rows = list(Book.shelf(account).order_by('pk'))
        series = titlepages.series_counts(r.data for r in rows)
        todo = []
        for row in rows:
            for edition in row.data.get('editions') or []:
                if titlepages.wanted(edition):
                    todo.append({'row': row, 'edition': edition, 'title': edition.get('title') or row.data.get('title') or '',
                                 'author': row.data.get('author') or '', 'language': edition.get('language') or row.data.get('language') or '',
                                 'year': titlepages.year_of(edition.get('date')), 'found': {}})
        self.say(f'{len(todo)} editions without pages or an ISBN-13.')

        for t in todo:
            data = t['row'].data
            if 'comic' in (data.get('categories') or []) and data.get('series') in series:
                t['found']['series'] = {'pages': series[data['series']], 'note': f'albums of {data["series"]}'}

        asked = [t for t in todo if 'series' not in t['found'] and t['title'] and t['author']]
        dutch = [t for t in asked if t['language'] == 'nl']
        if dutch:
            self.say(f'Asking the KB about {len(dutch)} Dutch titles…')
            try:
                kb = titlepages.kb_titles([v for t in dutch for v in {t['title'], titlepages.short_title(t['title'])}])
                for t in dutch:
                    printings = kb.get(t['title']) or kb.get(titlepages.short_title(t['title'])) or []
                    if (hit := titlepages.pick_kb(printings, t['author'], t['year'])):
                        t['found']['kb'] = hit
            except Exception as err:
                self.stderr.write(f'The KB did not answer: {err}')

        self.say(f'Asking Hardcover and Open Library about {len(asked)}, one at a time (about {round(len(asked) * 3 * (pause + 0.5) / 60) or 1} min)…')
        hc = bool(pages.token())
        if not hc:
            self.stderr.write('No HARDCOVER_API_TOKEN: Hardcover is not asked.')
        for n, t in enumerate(asked, 1):
            if hc:
                try:
                    if (hit := titlepages.hardcover_title(t['title'], t['author'])):
                        t['found']['hardcover'] = hit
                except Exception as err:
                    self.stderr.write(f'Hardcover did not answer for {t["title"]}: {err}')
                time.sleep(pause)
            try:
                if (hit := titlepages.ol_title(t['title'], t['author'], t['language'])):
                    t['found'][hit.pop('source')] = hit
            except Exception as err:
                self.stderr.write(f'Open Library did not answer for {t["title"]}: {err}')
            time.sleep(pause)
            if n % 20 == 0 or n == len(asked):
                self.say(f'  {n} of {len(asked)} asked, {sum(1 for x in asked[:n] if x["found"])} found')

        made, ticked, by = 0, 0, {}
        with open(out, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.writer(f)
            w.writerow(COLUMNS)
            for t in todo:
                got = propose(t['found'])
                if not got:
                    continue
                n, source, note, tick = got
                others = '; '.join(f'{s} {f["pages"]}' for s, f in t['found'].items() if s != source)
                w.writerow(['x' if tick else '', t['row'].uid, t['edition'].get('id') or '', t['title'], t['author'], t['language'],
                            t['year'] or '', n, source, note, others])
                made += 1
                ticked += tick
                by[source] = by.get(source, 0) + 1
        self.stdout.write(f'Proposed {made} of {len(todo)} ({", ".join(f"{s} {k}" for s, k in by.items()) or "none"}); '
                          f'{ticked} ticked already. Written to {out}. Nothing on the shelf was changed.')

    def fill(self, account, path, write):
        with open(path, encoding='utf-8-sig', newline='') as f:
            rows = [r for r in csv.DictReader(f) if (r.get('keep') or '').strip()]
        changed, filled, skipped, bad = {}, 0, 0, 0
        for r in rows:
            try:
                n = int(str(r['pages']).strip())
            except ValueError:
                bad += 1
                continue
            row = changed.get(r['book']) or Book.shelf(account).filter(uid=r['book']).first()
            edition = next((e for e in (row.data.get('editions') or []) if e.get('id') == r['edition']), None) if row else None
            if not (0 < n < 20000) or edition is None:
                bad += 1
                continue
            if not may_fill(edition, 'pages'):
                skipped += 1
                continue
            edition['pages'] = n
            came_from(edition, 'pages', {'series': 'series'}.get(r.get('source'), 'title'))
            changed[r['book']] = row
            filled += 1
        written = 0
        if write:
            for row in changed.values():
                fresh = Book.objects.get(pk=row.pk)
                if fresh.deleted or fresh.modified != row.modified:
                    continue   # changed on a device meanwhile: left for another run
                fresh.data = row.data
                fresh.changed = timezone.now()
                fresh.save(update_fields=['data', 'changed'])
                written += 1
        verb = 'Filled' if write else 'Would fill'
        self.stdout.write(f'{len(rows)} rows ticked. {verb} the pages of {filled} editions, in {len(changed)} books'
                          + (f' ({written} written)' if write else '') + '.')
        if skipped:
            self.stdout.write(f'{skipped} have a page count already (left as they are).')
        if bad:
            self.stdout.write(f'{bad} rows name no edition on the shelf or no page count.')
        if not write:
            self.stdout.write('Nothing was changed. Run again with --write.')
