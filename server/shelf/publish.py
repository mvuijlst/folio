"""Publishes what was changed in the app back to the booklog (mvuijlst/boeken).

The booklog is a git repository of Markdown posts, one per read of a book; pushing to it
rebuilds boeken.tsuk.org. This module works in a clone of its own (settings.BOEKEN_REPO):
for every book that was changed in the app since it was last in step with the booklog, it
edits the posts concerned, checks them with the booklog's own linter, and commits, one
commit per book, worded as the booklog's commits always were ("Uitgelezen: …").

What counts as changed is decided per book, by comparing with what the import (or the last
publish) left behind: `boekenState` for the book's own facts and the list it is on, and
`sum` on each review. Nothing else is ever written, so a post nobody touched in the app
stays byte for byte as it was, and so does every line of a touched post that didn't change.

What a change in the app means in the booklog:

  a review of a read is edited       its post gets the new text, rating and reading date
  the book moves To read → Reading   the post's status, with progress started
  a book being read moves to Read    the post is finished: no status, the date of reading,
                                       the rating and the text
  a review written while the book    nothing yet: it is the read in progress, and goes along
    is still on Reading                when the book is marked as read
  a read book gets another dated     a new post, a reread of the first (rereadOf)
    review, or moves back to Reading
  the page reached changes           pagesRead and a line in progressLog
  title, series, publisher, year,    the post's (for title and series: every read's) front matter
    pages, ISBN change
  the cover is replaced              the picture goes into media/ and the post points at it
  a book that is not in the booklog  a new post, with its cover and whatever author, tag and
    is added to it (`boekenWanted`)    series pages do not exist yet (see plan_new)
  a read book goes back to To read   a new post, a reread of the first, with the facts and cover
    or Reading                         of the edition that read is of (the audiobook, say)
  a book is deleted, and the app      its posts are deleted, with their covers and the author,
    is asked to delete it from the     tag and series pages nothing else uses (see plan_drop)
    booklog too (`drop`)
  a read is deleted (`dropReads`)    its post is deleted (see plan_reads_gone)
  a book is taken off every reading  its post to be read or being read is deleted, as a
    list                               deleted read's (see left_open_posts)
  a book or a read is taken off the  its posts are deleted; the book and the reads stay in the
    booklog in the app (`unpublish`)   app, those reads marked `local` (never published again)
  a book on To read is dropped and   its posts are deleted while it is in the Trash; put back,
    goes to the Trash (`dropped`)      it is published again (see run)

When a post goes that other posts are rereads of, the earliest of those that stays becomes
the first read, and the others rereads of it (see reroot).

The front-matter editing is boeggn's (apps/core/services/books.py), which wrote these posts
before: changes are made line by line, never by re-serialising the YAML.

A book on the shelf is a work with its editions (shelf/works.py), and its reads. Everything here
reads it as a flat view (`for_booklog`, works.booklog_view): the main edition's facts at the top
level, each read as a review with the edition it was of, and with what it is in the reads (the
book's note, words begun on the read going on, a read and its state), so nothing is guessed
from dates and lists. What publishing changes (a read's post, the book's state) is written onto
the reads by id (save_row, works.onto_reads): the rest stays as the app stored it.
"""
import copy
import re
import subprocess
import sys
import unicodedata
from dataclasses import dataclass, field
from datetime import datetime, time, timedelta
from pathlib import Path

from django.conf import settings
from django.utils import timezone

from . import boeken, covers, works
from .boeken import BRUSSELS

FRONT = re.compile(r'\A---\r?\n(.*?)\r?\n---\r?\n?', re.S)

# ───────────────────────── Front matter, line by line (after boeggn) ─────────────────────────

CANON_ORDER = [
    'title', 'series', 'series_number', 'series_number_label', 'date', 'started', 'slug',
    'rereadOf', 'wpId', 'rating', 'review', 'publisher', 'year', 'year_until', 'format',
    'pages', 'pagesRead', 'duration', 'durationLeft', 'progressLog', 'isbn',
    'olid', 'language', 'issues', 'publication', 'roles', 'cover', 'status', 'categories',
    'tags', 'authors', 'draft', 'aliases',
]
QUOTED_KEYS = {'title', 'publisher', 'duration', 'durationLeft', 'series_number_label', 'status',
               'cover', 'slug', 'isbn', 'olid', 'rereadOf', 'language', 'format', 'publication'}
LIST_KEYS = {'categories', 'tags', 'authors', 'series', 'aliases'}
# What a reread copies from the read before it: the facts of the book and of the edition.
BOOK_FACTS = ('title', 'series', 'series_number', 'series_number_label', 'publisher', 'year', 'format', 'pages',
              'duration', 'isbn', 'olid', 'language', 'issues', 'publication', 'roles', 'cover', 'categories', 'tags', 'authors')
# The facts of a book that are its edition's: a post about another edition must not get them.
EDITION_KEYS = {'publisher', 'date', 'pages', 'isbn', 'language', 'people', 'format', 'duration', 'cover', 'publication'}


def quote(value):
    return '"' + str(value).replace('\\', '\\\\').replace('"', '\\"') + '"'


def render_lines(key, value):
    """A front-matter entry as one or more lines."""
    if key == 'roles':
        return ['roles:'] + [f'  {slug}: {quote(role)}' for slug, role in value.items()]
    if key == 'progressLog':
        return ['progressLog:'] + [f'  - {quote(v)}' for v in value]
    if key in LIST_KEYS:
        return [f'{key}: [{", ".join(quote(v) for v in value)}]']
    if key in QUOTED_KEYS:
        return [f'{key}: {quote(value)}']
    if isinstance(value, bool):
        return [f'{key}: {"true" if value else "false"}']
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return [f'{key}: {value}']   # numbers, the date


def apply_front_matter(text, changes):
    """Apply {key: value} to a post's front matter; None removes the key.

    Lines that don't change stay byte-identical; a new key goes where the booklog's posts
    have it. Returns the whole new file text.
    """
    match = FRONT.match(text)
    if not match:
        raise ValueError('The post has no front matter.')
    lines = match.group(1).split('\n')

    def spans():
        found, i = {}, 0
        while i < len(lines):
            key = re.match(r'^([A-Za-z_][A-Za-z0-9_]*):', lines[i])
            j = i + 1
            while j < len(lines) and lines[j].startswith((' ', '\t')):
                j += 1
            if key:
                found[key.group(1)] = (i, j)
                i = j
            else:
                i += 1
        return found

    rank = lambda key: CANON_ORDER.index(key) if key in CANON_ORDER else len(CANON_ORDER)
    for key, value in changes.items():
        where = spans()
        new = render_lines(key, value) if value is not None else []
        if key in where:
            start, end = where[key]
            lines[start:end] = new
        elif new:
            at = next((s for other, (s, e) in sorted(where.items(), key=lambda kv: kv[1][0]) if rank(other) > rank(key)), len(lines))
            lines[at:at] = new
    return '---\n' + '\n'.join(lines) + '\n---\n' + text[match.end():]


def new_post_text(fields, body):
    lines = []
    for key in CANON_ORDER:
        if fields.get(key) not in (None, '', [], {}):
            lines += render_lines(key, fields[key])
    body = body.strip()
    return '---\n' + '\n'.join(lines) + '\n---\n' + (body + '\n' if body else '')


def slugify(value):
    """As Hugo (and the booklog's linter) turns a series name into its address."""
    s = unicodedata.normalize('NFKD', str(value))
    s = ''.join(c for c in s if not unicodedata.combining(c))
    s = s.replace("'", '').replace('’', '')
    return re.sub(r'[^a-zA-Z0-9]+', '-', s).strip('-').lower()


def parse_duration(text):
    """Minutes from the booklog's "43u 57m", "3u" or "45m"; None if it isn't one."""
    match = re.fullmatch(r'(?:(\d+)\s*u)?\s*(?:(\d+)\s*m)?', str(text or '').strip())
    if not match or (match.group(1) is None and match.group(2) is None):
        return None
    return int(match.group(1) or 0) * 60 + int(match.group(2) or 0)


def format_duration(minutes):
    hours, rest = divmod(max(0, int(minutes)), 60)
    return f'{hours}u {rest}m' if hours and rest else f'{hours}u' if hours else f'{rest}m'


# ───────────────────────── What a book's changes come to ─────────────────────────

@dataclass
class Plan:
    """What publishing one book would do."""
    message: str = ''
    files: dict = field(default_factory=dict)      # path → new text (posts, term pages)
    removals: list = field(default_factory=list)   # paths to delete (a dropped book's post and what only it used)
    forget: list = field(default_factory=list)     # ids of reviews another review has taken the place of
    pictures: dict = field(default_factory=dict)   # path → bytes (a new cover)
    slugs: set = field(default_factory=set)        # posts to run the linter on
    links: list = field(default_factory=list)      # (review id, post slug, post address): these are now in step
    deferred: set = field(default_factory=set)     # changes that can't be published yet (a cover still on its way)
    notes: list = field(default_factory=list)      # what it does, in words
    url: str = ''                                  # for a book new to the booklog: where its post will be
    rekey: str = None                              # the book's first post is gone: the post that is now ('' for none)

    @property
    def writes(self):
        return bool(self.files or self.pictures or self.removals)


def local(moment):
    """A moment as the booklog writes dates: Brussels time, to the second, with its offset."""
    return moment.astimezone(BRUSSELS).replace(microsecond=0).isoformat()


def on_day(day, at):
    """Day "2026-11-14" at the time of day `at` (a time), in Brussels."""
    year, month, date = (int(part) for part in day.split('-'))
    return datetime(year, month, date, at.hour, at.minute, at.second, tzinfo=BRUSSELS).isoformat()


def changed_keys(data):
    """Which of the book's own facts (and the list it is on) differ from the booklog's."""
    if 'boekenState' not in data:
        return set()
    before, now = data['boekenState'] or {}, boeken.state_of(data)
    tracked = boeken.TRACKED.get(before.get('tracks'), boeken.TRACKED[1])   # as far as that state went
    changed = {key for key in (*tracked, 'list') if before.get(key) != now.get(key)}
    # The booklog had no publication lines before states tracked them (one old post aside): one
    # said in the app is a change even where the state is older.
    if 'publication' not in tracked and now.get('publication') and now.get('publication') != before.get('publication'):
        changed.add('publication')
    # Nor start days before 3.0 (tracks 5): reads that have one get it published once.
    if 'starts' not in tracked and now.get('starts'):
        changed.add('starts')
    return changed


YEAR_ONLY = re.compile(r'\d{4}')


def for_booklog(data):
    """A book (as stored, with its reads) as publishing sees it: the flat view (works.booklog_view),
    without the reads that stay in the app (`local`: taken off the booklog on purpose, so never
    published again)."""
    flat = works.booklog_view(data)
    if isinstance(flat.get('reviews'), list):
        # Kept in Folio only: a read marked local, and a read that says only its year (remembered
        # by it, docs/plans/app-on-reads-plan.md): the booklog's posts are reads of a day.
        flat['reviews'] = [r for r in flat['reviews'] if not (isinstance(r, dict) and (r.get('local') or YEAR_ONLY.fullmatch(str(r.get('date') or ''))))]
    return flat


def unpublished_reads(data):
    """The reviews with a reading date that aren't on the booklog yet, oldest first. While the book
    is still on Reading (or To read) the newest of them is the read in progress, a review begun
    before the book is finished: it stays in the app until the book is marked as read."""
    reviews = [r for r in data.get('reviews') or [] if isinstance(r, dict) and r.get('_kind') != 'draft']
    fresh = sorted((r for r in reviews if not r.get('boeken') and r.get('date')), key=lambda r: r['date'])
    if fresh and boeken.state_of(data).get('list') in ('to-read', 'reading'):
        fresh.pop()
    return fresh


def is_pending(data):
    reviews = [r for r in data.get('reviews') or [] if isinstance(r, dict)]
    return bool(changed_keys(data)
                or data.get('regroup')
                or data.get('dropReads')
                or data.get('unpublish')
                or unpublished_reads(data)
                or any(r.get('boeken') and r.get('sum') and not boeken.in_step(r) for r in reviews))


def known_authors(repo):
    """Every way a name may be written → the slug of that author's page in the booklog."""
    from .intake import name_key   # "Hamilton, Peter F." is "Peter F. Hamilton" is hamilton-peter-f
    known = {}
    for slug, display in boeken.author_names(repo).items():
        known[name_key(display.split())] = slug
        known.setdefault(name_key(slug.split('-')), slug)
    return known


def people_front(repo, people, plan, known=None):
    """People as the app has them → (authors, roles) as a post has them. Someone the booklog
    doesn't know yet gets an author page, added to the plan."""
    from .intake import name_key
    known = known_authors(repo) if known is None else known
    authors, roles = [], {}
    for person in boeken.tidy_people(people):
        slug = known.get(name_key(person['name'].split()))
        if not slug:
            slug, filed = author_slug(person['name'])
            page = Path(repo, 'site', 'content', 'authors', slug, '_index.md')
            if not page.exists():
                plan.files[page] = f'---\ntitle: {quote(person["name"])}\nslug: {quote(slug)}\nwpName: {quote(filed)}\n---\n'
            known[name_key(person['name'].split())] = slug
        if slug not in authors:
            authors.append(slug)
            if person['role']:
                roles[slug] = person['role']
    return authors, roles


def plan_book(repo, data, group, taken, now):
    """→ the Plan for one book, or None when the booklog already has everything.

    `group` is the book's posts in the booklog, oldest first; `taken` every slug in use
    (new posts are added to it).
    """
    plan = Plan()
    edits = {}      # slug → {'post', 'front': {...}, 'body': str | None}
    kinds = []      # what happened, for the commit message
    by_slug = {post['slug']: post for post in group}
    root = group[0].get('rereadOf') or group[0]['slug']
    latest = group[-1]
    status = str(latest.get('status') or 'read')
    reviews = [r for r in data.get('reviews') or [] if isinstance(r, dict)]
    state, changed = boeken.state_of(data), changed_keys(data)
    today = now.astimezone(BRUSSELS).date().isoformat()
    title = str(data.get('title') or latest['title'])
    # A post is titled as the edition it is of, when that has a title of its own (a translation), else as the book.
    by_post = {str(r['boeken']): r for r in reviews if r.get('boeken')}

    def title_of(post):
        review = by_post.get(post['slug'])
        if review is not None:
            return str((review.get('edition') or {}).get('title') or title)
        return str(data.get('editionTitle') or title) if post is latest else title

    def edit(post):
        return edits.setdefault(post['slug'], {'post': post, 'front': {}, 'body': None})

    def set_text(post, text):
        old = post['_body']
        body = boeken.body_text(text, boeken.site_links(old))
        if boeken.review_text(old) == boeken.review_text(body):
            return   # the same words: leave the post's own spacing alone
        lead = old[:len(old) - len(old.lstrip('\n'))]
        edit(post)['body'] = lead + (body + '\n' if body else '')

    def set_rating(post, rating):
        if rating != (post['rating'] if isinstance(post.get('rating'), int) else None):
            edit(post)['front']['rating'] = rating

    def edition_fields(edition):
        """An edition as front matter: {key: value}, None where the edition doesn't say."""
        years = re.fullmatch(r'(\d{4})(?:\s*[–-]\s*(\d{4}))?', str(edition.get('date') or '').strip())
        # An audiobook has a length and no pages; anything else pages and no length.
        audio = edition.get('format') == 'audiobook' or (not edition.get('format') and bool(edition.get('duration')))
        return {
            'publisher': str(edition.get('publisher') or '').strip() or None,
            'year': int(years.group(1)) if years else None,
            'year_until': int(years.group(2)) if years and years.group(2) else None,
            'pages': edition['pages'] if isinstance(edition.get('pages'), int) and not audio else None,
            'duration': (str(edition.get('duration') or '').strip() or None) if audio else None,
            'isbn': str(edition.get('isbn') or '').strip() or None,
            'language': str(edition.get('language') or '').strip() or None,
            'publication': ' '.join(str(edition.get('publication') or '').split()) or None,
        }

    def file_picture(picture, slug, day):
        """A picture ((bytes, '.jpg')) filed in the booklog's media folder. → its address there"""
        # The same picture as one of the book's posts has already (a device's copy from before
        # it was published still names it as the app's own) is named again, not filed twice.
        for post in group:
            cover = str(post.get('cover') or '')
            there = Path(repo, 'media', cover.lstrip('/'))
            if cover.startswith('/wp-content/') and there.is_file() and there.read_bytes() == picture[0]:
                return cover
        folder = f'wp-content/uploads/{str(day)[:4]}/{str(day)[5:7]}'
        # Unique whatever the case: the old covers are named Bone.jpg, and a bone.jpg beside it
        # can't be checked out on Windows or a Mac (the same file there).
        there = Path(repo, 'media', folder)
        taken_names = {p.name.lower() for p in there.iterdir()} if there.is_dir() else set()
        taken_names |= {p.name.lower() for p in plan.pictures if p.parent == there}
        name, n = f'{slug}{picture[1]}', 1
        while name.lower() in taken_names:
            n += 1
            name = f'{slug}-{n}{picture[1]}'
        plan.pictures[Path(repo, 'media', folder, name)] = picture[0]
        plan.notes.append('new cover')
        return f'/{folder}/{name}'

    filed = {}   # a picture filed once in this plan is named again, not filed twice

    def edition_picture(edition, slug, day):
        """A cover the user gave this edition, filed in the booklog's media folder. → its address there, or None"""
        picture = Path(settings.COVERS_DIR).parent / str(edition.get('coverFull') or '-')
        if not edition.get('coverFull') or not picture.is_file():
            return None
        if picture not in filed:
            filed[picture] = file_picture((picture.read_bytes(), '.jpg'), slug, day)
        return filed[picture]

    def booklog_cover(edition):
        """The address in the booklog of an edition's cover, when it is one of the booklog's own (another read's). → '/wp-content/…' or None"""
        source = str(edition.get('coverSource') or edition.get('cover') or '')
        return source[len(boeken.SITE):] if source.startswith(boeken.SITE + '/') else None

    def cover_front(edition, slug, day):
        """An edition's cover as a post names it. → (address or None, whether it is still on its way)
        The booklog's own picture of another read is named again; one the user gave, or a
        catalogue's (fetched once more at its full size), goes into the media folder."""
        own = booklog_cover(edition)
        if own:
            return own, False
        cover = str(edition.get('cover') or '')
        if cover.startswith('covers/boeken/'):
            return None, False   # the booklog's own, from before it said where from: nothing to publish
        picture = edition_picture(edition, slug, day)
        if picture:
            return picture, False
        if cover.startswith(('covers/web/', 'https://')):
            if cover not in filed:
                found = covers.original(edition)
                filed[cover] = found and file_picture(found, slug, day)
            if filed[cover]:
                return filed[cover], False
        return None, True   # the larger picture hasn't reached the server yet

    def set_people(post, people):
        """Who made the book as that post has it: its authors, and the role of each who has one."""
        people = boeken.tidy_people(people)
        names = boeken.author_names(repo)
        if not people or people == boeken.tidy_people(boeken.people_of(post.get('authors'), post.get('roles'), names)):
            return False
        authors, roles = people_front(repo, people, plan, known_with(post, names))
        edit(post)['front'].update(authors=authors, roles=roles or None)
        return True

    def known_with(post, names):
        """The booklog's authors, where the people this post already names keep the page they have
        (a few authors have two pages, and a name alone doesn't say which)."""
        from .intake import name_key
        known = known_authors(repo)
        for slug in post.get('authors') or []:
            known[name_key(str(names.get(str(slug), slug)).split())] = str(slug)
        return known

    def set_format(post, wanted):
        """What that read was read as. Said in the post only where it differs from what the post
        already amounts to. (The booklog's audiobook and kindle categories said this once; `format` replaced them.)"""
        wanted = wanted if wanted in boeken.FORMATS else ''
        if wanted == boeken.format_of(post):
            return False
        edit(post)['front']['format'] = wanted or None
        return True

    def set_started(post, review):
        """The day that read started (3.0), on its post as `started`."""
        want = boeken.start_day(review.get('started'), review.get('date')) or None
        if want != (boeken.start_day(post.get('started')) or None):
            edit(post)['front']['started'] = want
            return True
        return False

    def set_edition(post, review):
        """The edition read that time, on that read's own post (and the day it started)."""
        set_started(post, review)
        if not isinstance(review.get('edition'), dict):
            return   # a review from before reviews had editions
        for key, value in edition_fields(review['edition']).items():
            if value != (post.get(key) or None):
                edit(post)['front'][key] = value
        if 'people' in review['edition']:
            set_people(post, review['edition']['people'])
        set_format(post, review['edition'].get('format'))
        # A cover that is the booklog's own picture (one never replaced in the app: choosing a cover
        # there sets coverSource anew) is named where it is. Filing the server's copy of it again
        # would move the post's cover to a duplicate, as with every edition change (2.48.4's languages).
        cover = booklog_cover(review['edition']) or edition_picture(review['edition'], post['slug'], post['_day'])
        if cover and cover != post.get('cover'):
            edit(post)['front']['cover'] = cover
        want = str(review['edition'].get('title') or title)
        if want != str(post.get('title') or ''):
            edit(post)['front']['title'] = want

    def move_date(post, day):
        """A read was on another day than the post says. The post's address has its month in it,
        so when that changes the old address is kept as an alias."""
        written = re.search(r'^date:\s*["\']?\d{4}-\d{2}-\d{2}[T ](\d{2}):(\d{2})(?::(\d{2}))?', post['_raw'], re.M)
        at = time(*(int(part or 0) for part in written.groups())) if written else time(20)
        front = edit(post)['front']
        front['date'] = on_day(day, at)
        if day[:7] != post['_day'][:7]:
            old = f'/{post["_day"][:4]}/{post["_day"][5:7]}/{post["slug"]}/'
            front['aliases'] = list(dict.fromkeys([*(post.get('aliases') or []), old]))

    def address(slug, day):
        return f'{boeken.SITE}/{day[:4]}/{day[5:7]}/{slug}/'

    def reread(review=None, shelf=None):
        """A new post for another read of the book: finished (with its review) or just begun.
        It is of the edition that review says, or, for a read just begun, of the book's main
        edition (the audiobook you are about to listen to, after the e-book you read)."""
        slug, n = f'{slugify(root)}-herlezing', 1
        while slug in taken:
            n += 1
            slug = f'{slugify(root)}-herlezing-{n}'
        taken.add(slug)
        fields = {k: latest.get(k) for k in BOOK_FACTS}
        fields.update(slug=slug, rereadOf=root)
        text = ''
        edition = review.get('edition') if review else {k: data[k] for k in works.MOVED if k in data}
        own_title = (review.get('edition') or {}).get('title') if review else data.get('editionTitle')
        fields['title'] = str(own_title or title)
        if isinstance(edition, dict) and edition:
            # Read in this edition: its own publisher, length, format, people and cover.
            own = edition_fields(edition)
            if any(own.values()):
                fields.update(own)
                fields['format'] = edition.get('format') if edition.get('format') in boeken.FORMATS else None
            if boeken.tidy_people(edition.get('people')):
                authors, roles = people_front(repo, edition['people'], plan, known_with(latest, boeken.author_names(repo)))
                fields.update(authors=authors, roles=roles or None)
            fields['cover'] = cover_front(edition, slug, review['date'] if review else today)[0] or fields.get('cover')
        if review:
            day = review['date']
            fields['date'] = local(now) if day == today else on_day(day, time(20))
            fields['rating'] = review.get('rating')
            fields['started'] = boeken.start_day(review.get('started'), day) or None
            text = boeken.body_text(review.get('text') or '')
            fields['review'] = len(text.strip()) > 200 or None
            plan.links.append((review.get('id'), slug, address(slug, day)))
        else:
            day = today
            fields.update(date=local(now), status=shelf)
            if shelf == 'reading':
                minutes = parse_duration(fields.get('duration'))
                if minutes:
                    fields['durationLeft'] = format_duration(minutes - 1)
                else:
                    fields['pagesRead'] = 1
        plan.files[Path(repo, 'site', 'content', 'posts', f'{slug}.md')] = new_post_text(fields, text)
        plan.slugs.add(slug)
        plan.notes.append(f'new post {slug} (a reread)')
        kinds.append('reread')

    # 1. Reviews that belong to a post and were edited. Words begun on the read going on stay in
    #    the app until it ends, whatever post they find themselves on.
    for review in reviews:
        post = by_slug.get(review.get('boeken'))
        if not post or not review.get('sum') or boeken.in_step(review) or review.get('_kind') == 'draft':
            continue
        set_text(post, review.get('text') or '')
        set_rating(post, review.get('rating'))
        set_edition(post, review)
        if review.get('date') and review['date'] != post['_day'] and str(post.get('status') or 'read') in ('read', 'abandoned'):
            move_date(post, review['date'])
        plan.links.append((review.get('id'), post['slug'], None))
        kinds.append('edit')

    # 2. Reviews written in the app, and the list the book is on.
    fresh = unpublished_reads(data)   # without a review written while still reading
    target = state.get('list') if 'list' in changed else None
    if status in ('to-read', 'reading'):
        # A review closes the read only once the book has left Reading (marked as read).
        closing = fresh[-1] if fresh and state.get('list') not in ('to-read', 'reading') else None
        if closing or target == 'read':
            front = edit(latest)['front']
            front.update(status=None, pagesRead=None, durationLeft=None)
            # Without a new review, the read is the one the post already has (its note on To read,
            # made the review): its reading date, not the day this runs (Light from Uncommon Stars).
            own = next((r for r in reviews if r.get('boeken') == latest['slug'] and r.get('date')), None)
            day = (closing or own or {}).get('date') or today
            front['date'] = local(now) if day == today else on_day(day, time(20))
            if day[:7] != latest['_day'][:7]:   # the address has the month in it: keep the old one
                old = f'/{latest["_day"][:4]}/{latest["_day"][5:7]}/{latest["slug"]}/'
                front['aliases'] = list(dict.fromkeys([*(latest.get('aliases') or []), old]))
            if own and not closing and day != latest['_day']:
                plan.links.append((own.get('id'), latest['slug'], address(latest['slug'], day)))
            if closing:
                set_text(latest, closing.get('text') or '')
                set_rating(latest, closing.get('rating'))
                set_edition(latest, closing)
                plan.links.append((closing.get('id'), latest['slug'], address(latest['slug'], day)))
            kinds.append('read')
        elif target == 'abandoned':
            edit(latest)['front']['status'] = 'abandoned'
            kinds.append('abandoned')
        elif target in ('to-read', 'reading') and target != status:
            front = edit(latest)['front']
            front['status'] = target
            if target == 'reading' and not latest.get('pagesRead') and not latest.get('durationLeft'):
                minutes = parse_duration(latest.get('duration'))
                if minutes:
                    front['durationLeft'] = format_duration(minutes - 1)
                else:
                    front['pagesRead'] = 1
            kinds.append(target)
    else:
        # Marked as read first and reviewed later: the latest read has nothing but its date yet,
        # so the review is of that read, not of another one.
        mine = next((r for r in reviews if r.get('boeken') == latest['slug']), None)
        bare = not latest['_text'] and not isinstance(latest.get('rating'), int)
        if fresh and status == 'read' and bare and (mine is None or (not mine.get('text') and mine.get('rating') is None)):
            first = fresh.pop(0)
            set_text(latest, first.get('text') or '')
            set_rating(latest, first.get('rating'))
            set_edition(latest, first)
            if first['date'] != latest['_day']:
                move_date(latest, first['date'])
            plan.links.append((first.get('id'), latest['slug'], None))
            if mine is not None:
                plan.forget.append(mine.get('id'))
            kinds.append('edit')
        for review in fresh:
            reread(review=review)
        if not fresh and target in ('to-read', 'reading'):
            reread(shelf=target)
        if 'reread' in kinds:
            # The new post has its edition's facts (the main edition is that of the read last, or
            # of the one to come); the reads before keep their own.
            changed -= EDITION_KEYS

    # A start day set or changed in the app, on a read the booklog already has.
    if 'starts' in changed:
        for review in reviews:
            post = by_slug.get(review.get('boeken'))
            if post and not review.get('local') and set_started(post, review):
                kinds.append('edit')

    # 3. How far along: only for a book that is (still) being read.
    current = edits.get(latest['slug'], {}).get('front', {})
    reading = current.get('status', status) == 'reading' and 'date' not in current
    log = list(latest.get('progressLog') or [])
    if reading and 'pagesRead' in changed and isinstance(state.get('pagesRead'), int) and state['pagesRead'] > 0:
        edit(latest)['front'].update(pagesRead=state['pagesRead'], progressLog=log + [f'{today} p{state["pagesRead"]}'])
        kinds.append('progress')
        plan.notes.append(f'p. {state["pagesRead"]}')
    elif reading and 'durationLeft' in changed and parse_duration(state.get('durationLeft')) is not None:
        left = format_duration(parse_duration(state['durationLeft']))
        edit(latest)['front'].update(durationLeft=left, progressLog=log + [f'{today} {left} te gaan'])
        kinds.append('progress')
        plan.notes.append(f'{left} te gaan')

    # 4. The book's own facts. Title and series are the book's, so every read says the same;
    #    publisher, year, pages and ISBN are the edition's, and go on the latest read.
    for post in group:
        # Every post as the book, or as its own edition when that has a title of its own.
        if ('title' in changed and state.get('title')) or title_of(post) != title:
            want = title_of(post)
            if want != str(post.get('title') or ''):
                edit(post)['front']['title'] = want
    if changed & {'series', 'seriesNumber', 'seriesLabel'}:
        name = state.get('series')
        for post in group:
            edit(post)['front'].update(series=[name] if name else None,
                                       series_number=state.get('seriesNumber') if name else None,
                                       series_number_label=(state.get('seriesLabel') or None) if name else None)
        term = Path(repo, 'site', 'content', 'series', slugify(name or ''), '_index.md')
        if name and not term.exists():
            plan.files[term] = f'---\ntitle: {quote(name)}\nslug: {quote(slugify(name))}\n---\n'
    if 'publisher' in changed:
        edit(latest)['front']['publisher'] = state.get('publisher')
    # The language is the edition's, so the latest read's. Categories and tags are the book's:
    # every read that names any gets them, and the latest always (the import takes the latest
    # read that names any, so one left behind would come back).
    if 'language' in changed and state.get('language'):
        edit(latest)['front']['language'] = state['language']
    if 'categories' in changed:
        wanted = [str(c) for c in state.get('categories') or []]
        for category in wanted:
            if not Path(repo, 'site', 'content', 'categories', category, '_index.md').exists():
                raise ValueError(f'The booklog has no category "{category}".')
        for post in group:
            if (post.get('categories') or post is latest) and list(post.get('categories') or []) != wanted:
                edit(post)['front']['categories'] = wanted or None
    if 'tags' in changed:
        wanted = []
        for tag in state.get('tags') or []:
            tag_slug = slugify(tag)
            if tag_slug and tag_slug not in wanted:
                wanted.append(tag_slug)
                page = Path(repo, 'site', 'content', 'tags', tag_slug, '_index.md')
                if not page.exists():
                    plan.files[page] = f'---\ntitle: {quote(str(tag).strip())}\nslug: {quote(tag_slug)}\n---\n'
        for post in group:
            if (post.get('tags') or post is latest) and list(post.get('tags') or []) != wanted:
                edit(post)['front']['tags'] = wanted or None
    if 'pages' in changed and (state.get('pages') is None or isinstance(state.get('pages'), int)):
        edit(latest)['front']['pages'] = state.get('pages')
    if 'isbn' in changed:
        edit(latest)['front']['isbn'] = state.get('isbn')
    if 'publication' in changed:
        edit(latest)['front']['publication'] = ' '.join(str(state.get('publication') or '').split()) or None
    if 'date' in changed:
        years = re.fullmatch(r'(\d{4})(?:\s*[–-]\s*(\d{4}))?', str(state.get('date') or ''))
        if years:
            edit(latest)['front'].update(year=int(years.group(1)), year_until=int(years.group(2)) if years.group(2) else None)
    if 'people' in changed and set_people(latest, state.get('people')):
        kinds.append('edit')
    if 'format' in changed and set_format(latest, state.get('format')):
        kinds.append('edit')
    if 'duration' in changed:
        # The app keeps the two apart: an audiobook has a length and no pages, anything else pages.
        minutes = parse_duration(state.get('duration'))
        if minutes != parse_duration(latest.get('duration')):
            edit(latest)['front']['duration'] = format_duration(minutes) if minutes is not None else None
            kinds.append('edit')
    if changed & {'title', 'series', 'seriesNumber', 'seriesLabel', 'publisher', 'pages', 'isbn', 'date', 'language', 'categories', 'tags', 'publication'}:
        kinds.append('edit')

    # 5. A new cover: the picture the server kept goes into the booklog's media folder (a
    #    catalogue's, which the server keeps small, is fetched once more at its full size).
    if 'cover' in changed:
        cover, coming = cover_front(data, latest['slug'], current.get('date') or latest['_day'])
        if coming:
            plan.deferred.add('cover')
        elif cover and cover != latest.get('cover'):
            edit(latest)['front']['cover'] = cover
            kinds.append('edit')

    # Turn the edits into file texts.
    for slug, change in edits.items():
        post, front, body = change['post'], dict(change['front']), change['body']
        text = post['_file']
        final_status = front.get('status', post.get('status')) or 'read'
        if final_status == 'read' and (body is not None or 'status' in front):
            # The booklog flags a read as reviewed when it has a real text: more than 200
            # characters sets the flag; a flag that is there (set by hand, for a short review)
            # only goes when no text is left at all.
            words = (body if body is not None else post['_body']).strip()
            if len(words) > 200 and not post.get('review'):
                front['review'] = True
            elif not words and post.get('review'):
                front['review'] = None
        front = {k: v for k, v in front.items() if not (v is None and k not in post)}
        if front:
            text = apply_front_matter(text, front)
        if body is not None:
            text = text[:FRONT.match(text).end()] + body
        if text != post['_file']:
            plan.files[post['_path']] = text
            plan.slugs.add(slug)

    if not plan.writes:
        # Nothing for the booklog, but the app's changes are dealt with (a list it doesn't know, say).
        return plan if (changed - plan.deferred or plan.links) else None

    if 'reread' in kinds:
        plan.message = f'Herlezen: {title}'
    elif 'read' in kinds:
        plan.message = f'Uitgelezen: {title}'
    elif 'abandoned' in kinds:
        plan.message = f'Niet uit: {title}'
    elif 'reading' in kinds:
        plan.message = f'Lezende: {title}'
    elif 'to-read' in kinds:
        plan.message = f'Te lezen: {title}'
    elif kinds and all(kind == 'progress' for kind in kinds):
        plan.message = f'Voortgang {title} ({plan.notes[-1]})'
    else:
        plan.message = f'Bewerkt: {title}'
    return plan


# ───────────────────────── A book the booklog doesn't have yet ─────────────────────────

PARTICLES = {'van', 'de', 'der', 'den', 'ter', 'ten', 'te', 'von', 'zu', 'du', 'des', 'le', 'la', 'di', 'da', 'del', 'della', 'el', 'al'}


def author_slug(name):
    """"Rebecca Yarros" → ("yarros-rebecca", "Yarros - Rebecca"): the booklog files authors by surname.

    The surname is the last word, with the particles before it ("Ursula K. Le Guin" →
    le-guin-ursula-k); a single name stays as it is.
    """
    words = str(name).split()
    if len(words) < 2:
        return slugify(name), str(name).strip()
    cut = len(words) - 1
    while cut > 1 and words[cut - 1].lower() in PARTICLES:
        cut -= 1
    first, last = ' '.join(words[:cut]), ' '.join(words[cut:])
    return slugify(f'{last} {first}'), f'{last} - {first}'


def needs(data):
    """What a book still lacks before it can be a post in the booklog; empty when it is ready."""
    lacking = []
    if not str(data.get('title') or '').strip():
        lacking.append('a title')
    if not str(data.get('author') or '').strip():
        lacking.append('an author')
    if not boeken.state_of(data).get('list'):
        lacking.append('a place on To read, Reading or Read')
    if not re.fullmatch(r'[a-z]{2}', str(data.get('language') or '')):
        lacking.append('a language')
    if not data.get('categories'):
        lacking.append('a category')
    return lacking


def plan_new(repo, data, posts, taken, now):
    """The Plan that adds a book to the booklog: its post, its cover, and the author, tag and
    series pages that don't exist yet. → (plan, slug of the post it is or becomes)

    If the booklog already has the book (the same ISBN, or the same title by the same
    author), nothing is added: the book is tied to that post instead, and what differs is
    then a change like any other. (`data` is the book in the old shape: works.flat.)
    """
    lacking = needs(data)
    if lacking:
        raise ValueError('It needs ' + ', '.join(lacking) + '.')
    plan = Plan()
    content = Path(repo, 'site', 'content')
    title = str(data['title']).strip()
    # Everyone who made it, with what each did; for a book that only names its writers, those.
    people = boeken.tidy_people(data.get('people')) or [
        {'name': name.strip(), 'role': ''} for name in re.split(r',| & | and | en ', str(data['author'])) if name.strip()]
    authors, roles = people_front(repo, people, plan)

    # Already there?
    isbn = str(data.get('isbn') or '')
    for post in posts:
        same_isbn = isbn and str(post.get('isbn') or '') == isbn
        same_book = boeken.fold(post['title']) == boeken.fold(title) and set(post.get('authors') or []) & set(authors)
        if same_isbn or same_book:
            plan.files.clear()
            plan.notes.append(f'already in the booklog as {post["slug"]}')
            return plan, str(post.get('rereadOf') or post['slug'])

    state = boeken.state_of(data)
    shelf = state['list']
    today = now.astimezone(BRUSSELS).date().isoformat()
    reviews = [r for r in data.get('reviews') or [] if isinstance(r, dict) and not r.get('boeken') and r.get('_kind') != 'draft']
    dated = sorted((r for r in reviews if r.get('date')), key=lambda r: r['date'])
    # A read book's post is its first read; a book not read yet can carry its note (never words
    # begun on the read going on: those wait for it to end).
    undated = [r for r in reviews if not r.get('date')]
    review = dated[0] if shelf in ('read', 'abandoned') and dated else next((r for r in undated if r.get('_kind') == 'note'), None) or next(iter(undated), None)
    day = review['date'] if review and review.get('date') else today

    base = slugify(title) or 'boek'
    slug, n = slugify(title), 1
    while slug in taken or not slug:
        n += 1
        slug = f'{base}-{n}'
    taken.add(slug)

    categories = [str(c) for c in data['categories']]
    for category in categories:
        if not (content / 'categories' / category / '_index.md').exists():
            raise ValueError(f'The booklog has no category "{category}".')
    tags = []
    for tag in data.get('tags') or []:
        tag_slug = slugify(tag)
        if not tag_slug:
            continue
        tags.append(tag_slug)
        page = content / 'tags' / tag_slug / '_index.md'
        if not page.exists():
            plan.files[page] = f'---\ntitle: {quote(str(tag).strip())}\nslug: {quote(tag_slug)}\n---\n'
    series = str(data.get('series') or '').strip()
    if series:
        page = content / 'series' / slugify(series) / '_index.md'
        if not page.exists():
            plan.files[page] = f'---\ntitle: {quote(series)}\nslug: {quote(slugify(series))}\n---\n'

    years = re.fullmatch(r'(\d{4})(?:\s*[–-]\s*(\d{4}))?', str(data.get('date') or '').strip())
    text = boeken.body_text(review.get('text') or '') if review else ''
    # The post is titled as the edition read (a translation has its own title), else as the book.
    fields = {
        'title': str(((review or {}).get('edition') or {}).get('title') or data.get('editionTitle') or title),
        'series': [series] if series else None,
        'series_number': data.get('seriesNumber') if series else None,
        'series_number_label': (data.get('seriesLabel') or None) if series else None,
        'date': local(now) if day == today else on_day(day, time(20)),
        'slug': slug,
        'rating': review.get('rating') if review and shelf in ('read', 'abandoned') else None,
        'started': boeken.start_day(review.get('started'), day) if review and shelf in ('read', 'abandoned') else None,
        'review': (shelf == 'read' and len(text) > 200) or None,
        'publisher': str(data.get('publisher') or '').strip(),
        'year': int(years.group(1)) if years else None,
        'year_until': int(years.group(2)) if years and years.group(2) else None,
        'format': data.get('format') if data.get('format') in boeken.FORMATS else None,
        'pages': data.get('pages') if isinstance(data.get('pages'), int) and data.get('format') != 'audiobook' else None,
        'duration': format_duration(parse_duration(data['duration'])) if data.get('format') == 'audiobook' and parse_duration(data.get('duration')) is not None else None,
        'isbn': isbn if re.fullmatch(r'\d{9}[\dXx]|\d{13}', isbn) else None,
        'language': data['language'],
        'roles': roles or None,
        'status': None if shelf == 'read' else shelf,
        'categories': categories,
        'tags': tags,
        'authors': authors,
    }
    if shelf == 'reading' and fields['duration']:
        # Listening: how much is left, as an audiobook's progress is said.
        left = parse_duration(data.get('durationLeft'))
        fields['durationLeft'] = format_duration(left if left is not None else parse_duration(fields['duration']) - 1)
    elif shelf == 'reading':
        page = data.get('pagesRead')
        fields['pagesRead'] = page if isinstance(page, int) and page > 0 else 1

    picture = covers.original(data)
    if picture:
        folder = f'wp-content/uploads/{day[:4]}/{day[5:7]}'
        name, n = f'{slug}{picture[1]}', 1
        while Path(repo, 'media', folder, name).exists():
            n += 1
            name = f'{slug}-{n}{picture[1]}'
        plan.pictures[Path(repo, 'media', folder, name)] = picture[0]
        fields['cover'] = f'/{folder}/{name}'

    plan.files[content / 'posts' / f'{slug}.md'] = new_post_text(fields, text)
    plan.slugs.add(slug)
    if review:
        plan.links.append((review.get('id'), slug, f'{boeken.SITE}/{day[:4]}/{day[5:7]}/{slug}/'))
    plan.url = f'{boeken.SITE}/{day[:4]}/{day[5:7]}/{slug}/'
    plan.message = {'to-read': 'Te lezen', 'reading': 'Lezende', 'abandoned': 'Niet uit'}.get(shelf, 'Uitgelezen') + f': {title}'
    plan.notes.append('new in the booklog')
    return plan, slug


# ───────────────────────── Posts that are deleted ─────────────────────────

def reroot(gone, posts, change, prefer=()):
    """Posts that are rereads of a post in `gone` become rereads of another: the first of
    `prefer` that is among them (the book's own earliest read that stays), else the earliest.
    That one is the first read from then on. `change(post, front)` makes the edit.
    → {old first post: new first post}"""
    moved = {}
    for root in sorted(gone):
        left = sorted((p for p in posts if str(p.get('rereadOf') or '') == root and p['slug'] not in gone),
                      key=lambda p: p['_when'])
        if not left:
            continue
        head = next((p for p in prefer if p in left), left[0])
        change(head, {'rereadOf': None})
        for post in left:
            if post is not head:
                change(post, {'rereadOf': head['slug']})
        moved[root] = head['slug']
    return moved


def leftovers(repo, gone, others):
    """What only the posts in `gone` used: their cover pictures, and author, tag and series pages."""
    paths = []
    for cover in dict.fromkeys(str(p.get('cover') or '') for p in gone):
        picture = Path(repo, 'media', cover.lstrip('/'))
        if cover.startswith('/') and picture.is_file() and not any(str(p.get('cover') or '') == cover for p in others):
            paths.append(picture)
    content = Path(repo, 'site', 'content')
    for kind, own, used in (
        ('authors', {a for p in gone for a in p.get('authors') or []}, {a for p in others for a in p.get('authors') or []}),
        ('tags', {t for p in gone for t in p.get('tags') or []}, {t for p in others for t in p.get('tags') or []}),
        ('series', {slugify(x) for p in gone for x in p.get('series') or []}, {slugify(x) for p in others for x in p.get('series') or []}),
    ):
        for term in sorted(own - used):
            page = content / kind / str(term) / '_index.md'
            if page.is_file():
                paths.append(page)
    return paths


def plan_removal(repo, gone, every, prefer=()):
    """The Plan that deletes the posts `gone` (and what only they used) from the booklog, with
    their rereads re-pointed (reroot). → (plan, {old first post: new first post})"""
    names = {p['slug'] for p in gone}
    others = [p for p in every if p['slug'] not in names]
    plan = Plan()
    plan.removals.extend(p['_path'] for p in gone)
    fronts = {}
    moved = reroot(names, others, lambda post, front: fronts.setdefault(post['slug'], (post, {}))[1].update(front), prefer)
    for post, front in fronts.values():
        plan.files[post['_path']] = apply_front_matter(post['_file'], front)
        plan.slugs.add(post['slug'])
    plan.removals.extend(leftovers(repo, gone, others))
    return plan, moved


def plan_drop(repo, drop, groups):
    """The Plan that takes a deleted book out of the booklog: its posts (`drop['posts']`, and
    whatever else is in its group), their covers, and the author, tag and series pages nothing
    else uses. None when the booklog no longer has any of them."""
    every = [p for g in groups.values() for p in g]
    wanted = {str(x) for x in drop.get('posts') or []} | {p['slug'] for p in groups.get(str(drop.get('boeken'))) or []}
    gone = sorted((p for p in every if p['slug'] in wanted), key=lambda p: p['_when'])
    if not gone:
        return None   # not in the booklog (any more)
    plan, moved = plan_removal(repo, gone, every)
    plan.message = f'Verwijderd: {gone[-1]["title"]}'
    plan.notes.append('removed from the booklog' + (f', {len(gone)} posts' if len(gone) > 1 else ''))
    plan.notes.extend(f'{new} is now the first read' for new in moved.values())
    return plan


def left_open_posts(data, group):
    """The posts still saying the book is to be read or being read, once the book is on no reading
    list in the app (Michel, 2026-12-20: unticked, Reading came back from the post)."""
    if boeken.state_of(data).get('list') or (data.get('boekenState') or {}).get('list') not in ('to-read', 'reading'):
        return []
    return [p['slug'] for p in group or [] if str(p.get('status') or 'read') in ('to-read', 'reading')]


def plan_reads_gone(repo, data, group, every, key='dropReads'):
    """The Plan that deletes the posts of reads that were deleted in the app (`dropReads`), or
    taken off the booklog there (`unpublish`, as `key`). When the book's first post goes, `rekey`
    says which post is the book's now ('' when none is left)."""
    names = {str(x) for x in data.get(key) or []}
    gone = [p for p in group if p['slug'] in names]
    kept = [p for p in group if p['slug'] not in names]
    title = str(data.get('title') or group[-1]['title'])
    if not gone:
        return Plan(message=f'Bewerkt: {title}')
    plan, moved = plan_removal(repo, gone, every, prefer=kept)
    plan.message = f'Verwijderd: {title}' + (f' ({len(gone)} lezingen)' if len(gone) > 1 else ' (een lezing)')
    plan.notes.append(f'{len(gone)} post(s) removed')
    plan.notes.extend(f'{new} is now the first read' for new in moved.values())
    plan.forget = [boeken.uid_for(p['slug']) for p in gone]
    key = str(data.get('boeken') or '')
    if key in names:
        plan.rekey = kept[0]['slug'] if kept else ''
    if kept:
        plan.url = kept[-1]['_url']
    return plan


# ───────────────────────── Books combined or split in the app ─────────────────────────

def plan_regroup(repo, data, every, claimed, now):
    """The Plan that brings the booklog's groups in line with a book that was combined with
    another or had an edition split off in the app (`regroup`). → plan, or None when the
    booklog already is that way.

    The book owns the posts its reads name, the group of its own first post (`boeken`) and the
    groups of the books combined into it (`joined`), except what another book on the shelf
    claims (`claimed`: the posts other books' reads name, and their first posts). Its earliest
    post is the first read, every other post a reread of it; posts another group lost its first
    post to are re-rooted (reroot). At most one post is a read not done yet: the book's own, or
    else the latest; it comes last, and the others go. `plan.rekey` is the book's first post
    now, `plan.url` its latest; `plan.forget` the reads of posts that went.
    """
    by_slug = {p['slug']: p for p in every}
    reviews = [r for r in data.get('reviews') or [] if isinstance(r, dict)]
    named = {str(r['boeken']) for r in reviews if r.get('boeken') and str(r['boeken']) in by_slug}
    keys = [str(k) for k in [data.get('boeken'), *(data.get('joined') or [])] if k]
    owned = set(named)
    for key in keys:
        owned |= {p['slug'] for p in every if str(p.get('rereadOf') or p['slug']) == key and p['slug'] not in claimed}
    if not owned:
        return None
    posts = sorted((by_slug[s] for s in owned), key=lambda p: p['_when'])
    plan = Plan()
    fronts = {}

    def change(post, front):
        fronts.setdefault(post['slug'], (post, {}))[1].update(front)

    # One read not done yet at most: the one of the book's own group, else the latest.
    is_open = lambda p: str(p.get('status') or 'read') in ('to-read', 'reading')
    opens = [p for p in posts if is_open(p)]
    own = str(data.get('boeken') or '')
    keep = next((p for p in reversed(opens) if str(p.get('rereadOf') or p['slug']) == own), opens[-1] if opens else None)
    gone = [p for p in opens if p is not keep]
    if gone:
        plan.removals.extend(p['_path'] for p in gone)
        plan.forget = [r.get('id') for r in reviews if str(r.get('boeken') or '') in {p['slug'] for p in gone}]
        posts = [p for p in posts if p not in gone]
        plan.notes.append(f'{len(gone)} post(s) of a read not done yet removed')
    # The read not done yet is the latest post: it is what the book's status is said by.
    moved = bool(keep and posts[-1] is not keep)
    if moved:
        old = f'/{keep["_day"][:4]}/{keep["_day"][5:7]}/{keep["slug"]}/'
        today = now.astimezone(BRUSSELS).date().isoformat()
        change(keep, {'date': local(now)})
        if today[:7] != keep['_day'][:7]:
            change(keep, {'aliases': list(dict.fromkeys([*(keep.get('aliases') or []), old]))})
        posts = [p for p in posts if p is not keep] + [keep]
    root = min((p for p in posts if not (moved and p is keep)), key=lambda p: p['_when'], default=posts[0])
    for post in posts:
        want = None if post is root else root['slug']
        if (post.get('rereadOf') or None) != want:
            change(post, {'rereadOf': want})
    # Groups that lost their first post to this book: the earliest post left is theirs now.
    left = [p for p in every if p['slug'] not in owned]
    reroot({p['slug'] for p in posts} | {p['slug'] for p in gone}, left, change)
    for post, front in fronts.values():
        if post['slug'] in {p['slug'] for p in gone}:
            continue
        front = {k: v for k, v in front.items() if not (v is None and k not in post)}
        if front:
            plan.files[post['_path']] = apply_front_matter(post['_file'], front)
            plan.slugs.add(post['slug'])
    if gone:
        plan.removals.extend(leftovers(repo, gone, [p for p in every if p not in gone]))
    plan.rekey = root['slug']
    latest = posts[-1]
    day = now.astimezone(BRUSSELS).date().isoformat() if moved and latest is keep else latest['_day']
    plan.url = f'{boeken.SITE}/{day[:4]}/{day[5:7]}/{latest["slug"]}/'
    if not plan.writes:
        return plan   # nothing to write: the book only needs to know which posts are its own
    title = str(data.get('title') or root['title'])
    plan.message = f'Samengevoegd: {title}' if data.get('joined') else f'Gesplitst: {title}'
    return plan


def settle_regroup(data, plan, now=None):
    """The book once its posts are regrouped: its first post, its address, the reads that went.
    Its booklog state stays what it was (what else waits is published next); a book that was
    not in the booklog before (split off) is in step with it from here."""
    data = dict(data)
    for key in ('regroup', 'joined'):
        data.pop(key, None)
    # When, so a device's copy from before (still asking for it) is recognised (views.kept_from_publishing).
    data['regrouped'] = (now or timezone.now()).isoformat()
    if plan.forget:
        data['reviews'] = [r for r in data.get('reviews') or [] if not (isinstance(r, dict) and r.get('id') in plan.forget)]
        if not data['reviews']:
            data.pop('reviews')
    if plan.rekey:
        data['boeken'] = plan.rekey
        data['url'] = plan.url
        if 'boekenState' not in data:
            data['boekenState'] = boeken.state_of(works.flat(data))
    return data


# ───────────────────────── Git ─────────────────────────

class RepoError(Exception):
    pass


def git(repo, *args, check=True):
    done = subprocess.run(['git', *args], cwd=repo, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if check and done.returncode != 0:
        raise RepoError(f'git {" ".join(args)} failed:\n{done.stdout}{done.stderr}'.strip())
    return done.stdout


def is_clean(repo):
    return not git(repo, 'status', '--porcelain', '--untracked-files=no').strip()


def pull(repo):
    try:
        git(repo, 'pull', '--rebase', 'origin', 'main')
    except RepoError:
        git(repo, 'rebase', '--abort', check=False)   # never leave the clone mid-rebase
        raise


def ahead(repo):
    """Commits made here that the booklog doesn't have yet."""
    try:
        return int(git(repo, 'rev-list', '--count', 'origin/main..HEAD', check=False).strip() or 0)
    except ValueError:
        return 0


def push(repo):
    try:
        git(repo, 'push', 'origin', 'HEAD:main')
    except RepoError:
        pull(repo)   # someone else (boeggn, a desk) pushed in between
        git(repo, 'push', 'origin', 'HEAD:main')


def lint(repo, slug):
    """The booklog's own check of one post. → (fine?, what it said)"""
    script = Path(repo, 'scripts', 'check_books.py')
    if not script.is_file():
        return True, ''
    done = subprocess.run([sys.executable, str(script), '--post', slug], cwd=repo,
                          capture_output=True, text=True, encoding='utf-8', errors='replace')
    return done.returncode == 0, (done.stdout + done.stderr).strip()


def commit(repo, plan):
    """Write a plan's files, have them checked, and commit. Leaves no trace if anything fails."""
    before = {path: (path.read_bytes() if path.exists() else None) for path in [*plan.files, *plan.pictures, *plan.removals]}

    def undo():
        for path, content in before.items():
            if content is None:
                path.unlink(missing_ok=True)
            else:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(content)

    try:
        for path, text in plan.files.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding='utf-8', newline='')
        for path, picture in plan.pictures.items():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(picture)
        for path in plan.removals:
            path.unlink()
            if path.name == '_index.md' and not any(path.parent.iterdir()):
                path.parent.rmdir()   # a term page lives in a folder of its own
        for slug in sorted(plan.slugs):
            fine, said = lint(repo, slug)
            if not fine:
                raise RepoError(f'The booklog\'s check turned it down:\n{said}')
        relative = [str(path.relative_to(repo)) for path in before]
        git(repo, 'add', '--all', '--', *relative)
        name, _, email = settings.BOEKEN_GIT_AUTHOR.partition('<')
        git(repo, '-c', f'user.name={name.strip()}', '-c', f'user.email={email.strip(" >")}', 'commit', '-m', plan.message)
    except Exception:
        git(repo, 'reset', '--quiet', '--', *[str(path.relative_to(repo)) for path in before], check=False)
        undo()
        raise


# ───────────────────────── Names of categories and tags ─────────────────────────

# What the app calls a category or a tag in Dutch is the title of its page here; a tag merged
# into another in the app (its slug is among the other's `aliases`) loses its page once no post
# has it any more, and its address goes to the other's page (Hugo `aliases`), as D-053 and D-055
# did for categories by hand. All of it in one commit.
TERM_DIRS = {'category': ('categories', '/category/'), 'tag': ('tags', '/tag/')}


def plan_words(repo, terms, used_tags):
    """Your names and merges (`terms`: the user's category and tag records) → a Plan, or None."""
    plan = Plan(message='Woorden uit Folio')
    renamed, merged, dropped = [], [], []
    for term in terms:
        kind, slug = term.get('kind'), str(term.get('value') or '')
        if kind not in TERM_DIRS or not slug or slugify(slug) != slug:
            continue
        folder, base = TERM_DIRS[kind]
        page = Path(repo, 'site', 'content', folder, slug, '_index.md')
        text = plan.files.get(page) or (page.read_text(encoding='utf-8') if page.exists() else None)
        front = {}
        if text is not None:
            match = FRONT.match(text)
            front = (boeken.load_yaml(match.group(1)) if match else None) or {}
        if kind == 'tag' and term.get('gone'):
            # Taken off every book in the app: its page goes once no post has it.
            if slug not in used_tags and page.exists() and page not in plan.removals:
                plan.removals.append(page)
                dropped.append(slug)
            continue
        changes = {}
        title = ' '.join(str(term.get('nl') or '').split())
        if title and text is not None and str(front.get('title') or '') != title:
            changes['title'] = title
            renamed.append(slug)
        if kind == 'tag':
            aliases = list(front.get('aliases') or [])
            for old in term.get('aliases') or []:
                old = str(old)
                gone = Path(repo, 'site', 'content', folder, old, '_index.md')
                if old == slug or old in used_tags or not gone.exists():
                    continue
                match = FRONT.match(gone.read_text(encoding='utf-8'))
                its = (boeken.load_yaml(match.group(1)) if match else None) or {}
                aliases = list(dict.fromkeys([*aliases, *(its.get('aliases') or []), f'{base}{old}/']))
                plan.removals.append(gone)
                merged.append(f'{old} → {slug}')
            if aliases != list(front.get('aliases') or []):
                if text is None:
                    text = f'---\ntitle: {quote(title or slug.replace("-", " "))}\nslug: {quote(slug)}\n---\n'
                changes['aliases'] = aliases
        if changes:
            plan.files[page] = apply_front_matter(text, changes)
    if not plan.writes:
        return None
    if renamed:
        plan.notes.append('namen: ' + ', '.join(renamed))
    if merged:
        plan.notes.append('samengevoegd: ' + ', '.join(merged))
    if dropped:
        plan.notes.append('weg: ' + ', '.join(dropped))
    plan.message = 'Woorden uit Folio: ' + '; '.join(plan.notes)
    return plan


# ───────────────────────── All of a shelf ─────────────────────────

def stamp(data, plan):
    """The book (as it is stored) once its plan is published: its reviews and facts are in step again."""
    data = copy.deepcopy(data)
    links = {review_id: (slug, url) for review_id, slug, url in plan.links}
    reviews, linked = [], set()
    for review in data.get('reviews') or []:
        if isinstance(review, dict) and review.get('id') in plan.forget:
            continue
        if isinstance(review, dict) and review.get('id') in links:
            slug, url = links[review['id']]
            review = {**review, 'boeken': slug, **({'url': url} if url else {})}
            linked.add(review['id'])
            # The picture is in the booklog now; the import brings its thumbnail.
            edition = works.edition_of(data, review.get('ed')) if data.get('editions') else review.get('edition')
            if isinstance(edition, dict):
                edition.pop('coverFull', None)
        reviews.append(review)
    if reviews:
        data['reviews'] = reviews
    for review, seen in zip(data.get('reviews') or [], works.flat(data).get('reviews') or []):
        if isinstance(review, dict) and review.get('id') in linked:
            review['sum'] = boeken.review_sum(seen)
    state, before = boeken.state_of(works.flat(data)), data.get('boekenState') or {}
    for key in plan.deferred:   # still to come: keep saying it differs
        state.pop(key, None)
        if key in before:
            state[key] = before[key]
    data['boekenState'] = state
    data.pop('boekenError', None)
    return data


PUBLISHED_REVIEW_KEYS = ('boeken', 'url', 'sum')   # what a read has from its post (views.py has the same)


_NONE = object()


def laid_over(base, published, mine):
    """What publishing did to a book, laid over a newer copy of it. `base`: the book as this run
    read it; `published`: what publishing made of that; `mine`: the book as the app has saved it
    since (a review saved while the run was busy, say). → `mine`, with publishing's changes on it:
    its links, sums and boekenState say what the booklog has, so the app's newer change still
    differs from them and is published on the next run."""
    out = copy.deepcopy(mine)
    for key in set(base) | set(published):
        was, now = base.get(key, _NONE), published.get(key, _NONE)
        if was == now:
            continue
        if key in ('reviews', 'reads', 'editions') and isinstance(now, list) and isinstance(mine.get(key), list):
            out[key] = _by_id(was if isinstance(was, list) else [], now, mine[key])
        elif key in ('dropReads', 'unpublish') and now is _NONE and isinstance(mine.get(key), list) and isinstance(was, list):
            # Done with what this run was asked; anything asked meanwhile still waits.
            left = [slug for slug in mine[key] if slug not in was]
            if left:
                out[key] = left
            else:
                out.pop(key, None)
        elif now is _NONE:
            out.pop(key, None)
        else:
            out[key] = copy.deepcopy(now)
    return out


def _by_id(base, published, mine):
    """laid_over for a list of reads (or reviews) or editions, item by item (by id)."""
    keyed = lambda items: {x['id']: x for x in items if isinstance(x, dict) and x.get('id')}
    was, now = keyed(base), keyed(published)
    out, seen = [], set()
    for item in mine:
        key = item.get('id') if isinstance(item, dict) else None
        if key in was and key not in now:
            continue   # publishing took it away (a deleted read's post is gone)
        if key in now:
            item = laid_over(was.get(key, {}), now[key], item)
            seen.add(key)
        out.append(item)
    out += [copy.deepcopy(x) for key, x in now.items() if key not in was and key not in seen]
    return out


def forget_drop(row):
    """A dropped book's page is gone: its tombstone keeps nothing. Only if it is still that
    tombstone: a book put back meanwhile (synced again, not deleted) keeps what it holds."""
    from .models import Book
    Book.objects.filter(pk=row.pk, modified=row.modified, deleted=True).update(data={})


def save_row(row, data):
    """Store what publishing made of a book (`data`, from `row.data` as this run read it), written
    onto its reads by id (works.onto_reads), so what the app stored stays as it was. The app
    may have saved the book since (a review finished while the run was busy committing): then
    publishing's changes are laid over that newer copy, so nothing typed is lost; so are they over
    what another of the server's jobs stored since (the same `modified`, a later `changed`), which
    publishing would otherwise write over (review of 2.52.2). Only `data` and `changed` are written;
    `modified` stays, as nobody edited the book.
    → True when the book had changed meanwhile (it waits for the next run)."""
    from .models import Book
    base, moved = row.stored, False
    data = works.onto_reads(base, row.data, data)
    for _ in range(10):
        when = timezone.now()
        if Book.kept(row.user_id).filter(pk=row.pk, modified=row.modified, changed=row.changed).update(stored=data, changed=when):
            row.stored, row.changed = data, when
            return moved
        fresh = Book.objects.filter(pk=row.pk).first()
        if fresh is None or fresh.deleted:
            return True
        moved = True
        data = laid_over(base, data, works.as_reads(fresh.stored))
        base, row.modified, row.changed = fresh.stored, fresh.modified, fresh.changed
    raise RuntimeError('the book kept changing while it was published')


def unlinked(data):
    """A book with nothing of the booklog left on it: of the shelf alone."""
    data = {k: v for k, v in data.items() if k not in ('boeken', 'url', 'boekenState', 'boekenError', 'boekenWanted')}
    if isinstance(data.get('reviews'), list):
        data['reviews'] = [{k: v for k, v in r.items() if k not in PUBLISHED_REVIEW_KEYS} if isinstance(r, dict) else r for r in data['reviews']]
    return data


def settle_unpublished(data, plan):
    """The book once the posts it took off the booklog are gone (`unpublish`): those reads stay,
    unlinked and marked `local`, so they are not published again."""
    data = dict(data)
    gone = {str(slug) for slug in data.pop('unpublish', None) or []}
    if isinstance(data.get('reviews'), list):
        data['reviews'] = [{**{k: v for k, v in r.items() if k not in PUBLISHED_REVIEW_KEYS}, 'local': True}
                           if isinstance(r, dict) and (r.get('id') in plan.forget or str(r.get('boeken') or '') in gone) else r
                           for r in data['reviews']]
    if plan.rekey == '':
        return unlinked(data)
    if plan.rekey:
        data['boeken'] = plan.rekey
    if plan.url:
        data['url'] = plan.url
    return data


def settle_reads_gone(data, plan):
    """The book once the posts of its deleted reads are gone (plan_reads_gone). Anything else
    that waits to be published still does."""
    data = dict(data)
    gone = {str(slug) for slug in data.pop('dropReads', None) or []}
    reviews = [r for r in data.get('reviews') or []
               if not (isinstance(r, dict) and (r.get('id') in plan.forget or str(r.get('boeken') or '') in gone))]
    if reviews:
        data['reviews'] = reviews
    else:
        data.pop('reviews', None)
    if plan.rekey == '':
        # Nothing of it is left in the booklog: it is a book of the shelf alone now.
        for key in ('boeken', 'url', 'boekenState', 'boekenError'):
            data.pop(key, None)
        return data
    if plan.rekey:
        data['boeken'] = plan.rekey   # the book goes by the post that is its first read now
    if plan.url:
        data['url'] = plan.url
    return data


def run(user, repo, *, delay=120, dry_run=False, now=None, say=lambda line: None):
    """Publish every book of `user` that was changed in the app. → {'published', 'settled', 'failed', 'waiting'}

    A book is left for the next run while it was changed less than `delay` seconds ago: a
    tap on the wrong list should be undoable before the world sees it.
    """
    from .models import Book

    now = now or timezone.now()
    def load():
        """The booklog's posts by book, oldest first, and every slug in use."""
        groups, taken = {}, set()
        for post in boeken.read_posts(repo):
            groups.setdefault(str(post.get('rereadOf') or post['slug']), []).append(post)
            taken.add(post['slug'])
        for group in groups.values():
            group.sort(key=lambda p: p['_when'])
        return groups, taken

    groups, taken = load()
    stale = False   # the booklog was written to since (or a dry run left posts out): read it again

    def write(plan):
        nonlocal stale
        stale = True
        commit(repo, plan)

    counts = {'published': 0, 'settled': 0, 'failed': 0, 'waiting': 0}

    def failed(row, err):
        counts['failed'] += 1
        message = str(err).strip()[:500] or err.__class__.__name__
        say(f'NOT published: {row.title}: {message}')
        if not dry_run and row.data.get('boekenError') != message:
            save_row(row, {**row.data, 'boekenError': message})

    # Books that were dropped: their page in the booklog goes too.
    for row in Book.objects.filter(user=user, deleted=True, stored__drop__isnull=False):
        if row.modified > now - timedelta(seconds=delay):
            counts['waiting'] += 1
            continue
        try:
            plan = plan_drop(repo, row.data['drop'], groups)
            if plan:
                say(f'{plan.message}  [{", ".join(plan.notes)}]')
                for path in plan.removals:
                    say(f'    {path.relative_to(repo).as_posix()}')
                counts['published'] += 1
                if dry_run:
                    groups.pop(str(row.data['drop'].get('boeken')), None)
                    stale = True
                else:
                    write(plan)
                    groups, taken = load()   # rereads of what went may have a new first read
            if not dry_run:
                forget_drop(row)
        except Exception as err:
            counts['failed'] += 1
            say(f'NOT removed: {row.data["drop"].get("title")}: {str(err).strip()[:300]}')
            if not dry_run:
                forget_drop(row)   # said once; the book is gone from the shelf either way

    # Books on To read dropped into the Trash: their posts go now, and the book is unlinked. It
    # stays in the Trash; put back, the app asks for it to be published again.
    for row in Book.kept(user).filter(stored__has_key='trashed', stored__dropped=True, stored__boeken__isnull=False):
        if row.modified > now - timedelta(seconds=delay):
            counts['waiting'] += 1
            continue
        try:
            posts = [row.data['boeken'], *(r['boeken'] for r in row.data.get('reviews') or [] if isinstance(r, dict) and r.get('boeken'))]
            plan = plan_drop(repo, {'boeken': row.data['boeken'], 'title': row.title, 'posts': list(dict.fromkeys(posts))}, groups)
            if plan:
                say(f'{plan.message}  [{", ".join(plan.notes)}]')
                for path in plan.removals:
                    say(f'    {path.relative_to(repo).as_posix()}')
                counts['published'] += 1
                if dry_run:
                    continue
                write(plan)
                groups, taken = load()
            elif dry_run:
                continue
            save_row(row, unlinked(row.data))
        except Exception as err:
            failed(row, err)

    # Books combined with another, or with an edition split off, in the app: their posts become
    # their own first (plan_regroup), so whatever else changed is published to the right posts.
    for row in Book.shelf(user).filter(stored__regroup=True):
        if row.modified > now - timedelta(seconds=delay):
            counts['waiting'] += 1
            continue
        try:
            claimed = set()
            for other in Book.kept(user).exclude(pk=row.pk).only('stored'):
                if other.data.get('boeken'):
                    claimed.add(str(other.data['boeken']))
                claimed |= {str(r['boeken']) for r in other.data.get('reviews') or [] if isinstance(r, dict) and r.get('boeken')}
            plan = plan_regroup(repo, row.data, [p for g in groups.values() for p in g], claimed, now)
            if plan and plan.writes:
                say(f'{plan.message}  [{", ".join(plan.notes) or "groups put right"}]')
                for path in [*plan.files, *plan.removals]:
                    say(f'    {path.relative_to(repo).as_posix()}')
                if not dry_run:
                    write(plan)
                    groups, taken = load()
            counts['published' if plan and plan.writes else 'settled'] += 1
            if not dry_run:
                save_row(row, settle_regroup(row.data, plan or Plan(), now))
        except Exception as err:
            failed(row, err)

    # Books that are to be added to the booklog.
    every = [post for group in groups.values() for post in group]
    for row in Book.shelf(user).filter(stored__boekenWanted=True):
        if row.data.get('boeken'):
            continue
        if row.modified > now - timedelta(seconds=delay):
            counts['waiting'] += 1
            continue
        try:
            plan, key = plan_new(repo, for_booklog(row.stored), every, taken, now)
            twin = None if plan.writes else Book.kept(user).filter(stored__boeken=key).exclude(pk=row.pk).first()
            if twin:
                # The booklog has this book and so does the shelf, as another book: adding it
                # again would make two of one book (combine them in the app). Say so once, and stop asking.
                counts['failed'] += 1
                message = f'The booklog already has this book: it is "{twin.title}" on your shelf.'
                say(f'NOT added: {row.title}: {message}')
                if not dry_run:
                    save_row(row, {**{k: v for k, v in row.data.items() if k != 'boekenWanted'}, 'boekenError': message})
                continue
            say((plan.message or f'{row.title}:') + f'  [{", ".join(plan.notes)}]')
            for path in [*plan.files, *plan.pictures]:
                say(f'    {path.relative_to(repo).as_posix()}')
            if plan.writes and not dry_run:
                write(plan)
            counts['published' if plan.writes else 'settled'] += 1
            if not dry_run:
                data = {k: v for k, v in row.data.items() if k not in ('boekenWanted', 'boekenError')}
                data['boeken'] = key
                if plan.writes:
                    data['url'] = plan.url
                    data = stamp(data, plan)
                else:
                    # Tied to a post that was there already. What the booklog says about it comes
                    # with the import; the list the app has it on counts as a change to publish.
                    there = groups.get(key, [{}])[-1]
                    data['url'] = there.get('_url', '')
                    data['boekenState'] = {**boeken.state_of(works.flat(data)), 'list': boeken.STATUS_LISTS.get(str(there.get('status') or 'read'))}
                save_row(row, data)
        except Exception as err:
            failed(row, err)

    for row in Book.shelf(user).filter(stored__boeken__isnull=False):
        if row.data.get('regroup'):
            continue   # not regrouped yet (it waits, or failed): its posts aren't its own yet
        group = groups.get(str(row.data.get('boeken')))
        if not group or not is_pending(for_booklog(row.stored)):
            continue
        if row.modified > now - timedelta(seconds=delay):
            counts['waiting'] += 1
            continue
        try:
            if row.data.get('unpublish'):
                # Posts taken off the booklog in the app: they go, the reads stay (marked local).
                plan = plan_reads_gone(repo, for_booklog(row.stored), group, [p for g in groups.values() for p in g], key='unpublish')
                if plan.writes:
                    say(f'{plan.message}  [{", ".join(plan.notes)}]')
                    for path in plan.removals:
                        say(f'    {path.relative_to(repo).as_posix()}')
                counts['published' if plan.writes else 'settled'] += 1
                if dry_run:
                    continue
                if plan.writes:
                    write(plan)
                    groups, taken = load()
                if save_row(row, settle_unpublished(row.data, plan)):
                    continue   # changed in the app meanwhile: the rest waits for the next run
                group = groups.get(str(row.data.get('boeken')))
                if not group or not is_pending(for_booklog(row.stored)):
                    continue
            left = left_open_posts(for_booklog(row.stored), group)
            if left:
                # Taken off every reading list: the post that said it was to be read or being read
                # goes (else the import would put the book back on that list), as a read deleted.
                row.data = {**row.data, 'dropReads': list(dict.fromkeys([*(row.data.get('dropReads') or []), *left]))}
            if row.data.get('dropReads'):
                # Reads deleted in the app: their posts go first, then whatever else changed.
                plan = plan_reads_gone(repo, for_booklog(row.stored), group, [p for g in groups.values() for p in g])
                if plan.writes:
                    say(f'{plan.message}  [{", ".join(plan.notes)}]')
                    for path in plan.removals:
                        say(f'    {path.relative_to(repo).as_posix()}')
                counts['published' if plan.writes else 'settled'] += 1
                if dry_run:
                    continue
                if plan.writes:
                    write(plan)
                    groups, taken = load()
                if save_row(row, settle_reads_gone(row.data, plan)):
                    continue
                group = groups.get(str(row.data.get('boeken')))
                if not group or not is_pending(for_booklog(row.stored)):
                    continue
            plan = plan_book(repo, for_booklog(row.stored), group, taken, now)
            if plan is None:
                continue
            if plan.writes:
                say(f'{plan.message}' + (f'  [{", ".join(plan.notes)}]' if plan.notes else ''))
                for path in [*plan.files, *plan.pictures]:
                    say(f'    {path.relative_to(repo).as_posix()}')
                if not dry_run:
                    write(plan)
            counts['published' if plan.writes else 'settled'] += 1
            if not dry_run:
                save_row(row, stamp(row.data, plan))   # `modified` stays: nobody edited the book
        except Exception as err:   # one book that can't be published doesn't stop the others
            failed(row, err)

    # The names of categories and tags, and tags merged in the app (plan_words).
    from .models import Term
    terms = [t.data for t in Term.objects.filter(user=user, deleted=False) if t.data.get('kind') in TERM_DIRS]
    if terms:
        if stale:
            groups, taken = load()
        used_tags = {str(tag) for group in groups.values() for post in group for tag in post.get('tags') or []}
        try:
            plan = plan_words(repo, terms, used_tags)
            if plan:
                say(plan.message)
                for path in [*plan.files, *plan.removals]:
                    say(f'    {path.relative_to(repo).as_posix()}')
                if not dry_run:
                    write(plan)
                counts['published'] += 1
        except Exception as err:
            counts['failed'] += 1
            say(f'NOT published: names of categories and tags: {str(err).strip()[:300]}')
    return counts
