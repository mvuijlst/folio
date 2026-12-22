"""Books and their editions (docs/plans/work-edition-plan.md), as the server sees them.

A book on the shelf is one record: the work, with the editions of it you have or read inside
(`editions`). Reading status is the book's, every other list belongs to an edition, and each
read points at the edition it was of (`ed`). The app does the same in works.js; both are tested
against tests/fixtures/works/ at the top of the repository.

Publishing and importing were written against the old shape: one edition's facts at the top
level and each review carrying its edition. `flat` gives them that view of a new record.
"""
import copy
import json
import re
import secrets

from .boeken import fold, tidy_people

# What moved from a book into its editions (v: 2).
MOVED = ('format', 'language', 'publisher', 'date', 'pages', 'duration', 'isbn', 'asin', 'publication',
         'cover', 'coverRatio', 'coverSource', 'coverFull', 'thumb', 'coverPhoto', 'coverOriginal', 'coverCrop', 'people', 'from')
STATUS = ('to-read', 'reading', 'read', 'abandoned')
OPEN = ('to-read', 'reading')
COVER = ('cover', 'coverRatio', 'coverSource', 'coverFull', 'thumb', 'coverPhoto', 'coverOriginal', 'coverCrop')
# The facts of an edition that publishing tracks (boekenState), by how far a state goes.
TRACKED = {
    1: ('publisher', 'date', 'pages', 'isbn', 'cover', 'people'),
    2: ('publisher', 'date', 'pages', 'isbn', 'cover', 'people', 'format', 'duration'),
    3: ('publisher', 'date', 'pages', 'isbn', 'cover', 'people', 'format', 'duration', 'language'),
}


def empty(value):
    return value is None or value == '' or (isinstance(value, list) and not value)


def facts_of(x):
    """The moved fields of `x` that say something, copied."""
    if not isinstance(x, dict):
        return {}
    return {key: copy.deepcopy(x[key]) for key in MOVED if key in x and not empty(x[key])}


def identity(e):
    """What makes two editions one: the same facts, and the same cover picture."""
    v = lambda key: '' if empty(e.get(key)) else e[key]
    people = tidy_people(e.get('people'))
    return json.dumps([v('format'), v('isbn'), v('asin'), v('publisher'), v('date'), v('pages'), v('duration'), v('language'),
                       people or '', v('coverSource') or v('cover') or v('thumb')], ensure_ascii=False)


def status_set(status=None):
    return set(STATUS) | set(status or ())


def is_open(lists):
    return isinstance(lists, dict) and any(lists.get(key) for key in OPEN)


def by_date(reviews):
    """The dated reads, oldest first (in stored order where the day is the same)."""
    dated = [(r, i) for i, r in enumerate(reviews or []) if isinstance(r, dict) and r.get('date')]
    return [r for r, i in sorted(dated, key=lambda ri: (ri[0]['date'], ri[1]))]


def edition_of(data, ed_id):
    return next((e for e in data.get('editions') or [] if isinstance(e, dict) and e.get('id') == ed_id), None)


def latest_read(data, finished=False):
    """The edition of the latest dated read (that wasn't given up, when `finished`), or None
    (works.js latestRead)."""
    # A book with reads, or as kept, with reviews.
    reads = by_date(data['reads'] if isinstance(data.get('reads'), list) else data.get('reviews'))
    for read in reversed([r for r in reads if not (finished and (r.get('dnf') or r.get('state') == 'abandoned'))]):
        edition = edition_of(data, read.get('ed'))
        if edition:
            return edition
    return None


def main_edition(data):
    """`main` when it names an edition, else the edition of the latest dated read, else the first
    under the book's own title (not a translation), else the first."""
    editions = [e for e in data.get('editions') or [] if isinstance(e, dict)]
    own = next((e for e in editions if not e.get('title')), None)
    return edition_of(data, data.get('main')) or latest_read(data) or own or (editions[0] if editions else None)


def next_edition_id(data):
    """An id of its own for an edition added to a book, not the next number: two devices adding an
    edition to one book would take the same one (works.js nextEditionId, review of 3.0.1)."""
    used = {e.get('id') for e in data.get('editions') or [] if isinstance(e, dict)}
    used |= {x['edition'].get('id') for x in data.get('trash') or [] if isinstance(x, dict) and isinstance(x.get('edition'), dict)}
    while True:
        new = f'e{secrets.token_hex(5)}'
        if new not in used:
            return new


def settle(data, status=None):
    """The invariants of a stored book (plan 4.2), enforced in place. → the book"""
    statuses = status_set(status)
    editions = [e for e in data.get('editions') or [] if isinstance(e, dict)] if isinstance(data.get('editions'), list) else []
    if not editions:
        new = upgrade({k: v for k, v in data.items() if k != 'editions'}, status)
        data.clear()
        data.update(new)
        return data
    data['editions'] = editions
    seen, every, n = set(), {e.get('id') for e in editions}, 1
    for e in editions:
        if not e.get('id') or e['id'] in seen:
            while f'e{n}' in every:
                n += 1
            e['id'] = f'e{n}'
            every.add(e['id'])
        seen.add(e['id'])
    if data.get('main') and not edition_of(data, data['main']):
        data.pop('main')
    main = main_edition(data)
    for key in MOVED:
        if key in data:
            value = data.pop(key)
            if empty(value):
                main.pop(key, None)
            else:
                main[key] = value
    own = data.get('lists') if isinstance(data.get('lists'), dict) else {}
    data['lists'] = {}
    for key, entry in own.items():
        if key in statuses:
            data['lists'][key] = entry
        else:
            main.setdefault('lists', {}).setdefault(key, entry)
    for e in editions:
        if not isinstance(e.get('lists'), dict):
            e.pop('lists', None)
            continue
        for key in [k for k in e['lists'] if k in statuses]:
            entry = e['lists'].pop(key)
            if key not in data['lists'] or ((entry or {}).get('at') and entry['at'] < (data['lists'][key] or {}).get('at', '')):
                data['lists'][key] = entry
        if not e['lists']:
            e.pop('lists')
    fallback = main_edition(data)['id']
    if isinstance(data.get('reviews'), list):
        for review in data['reviews']:
            if not isinstance(review, dict):
                continue
            review.pop('edition', None)
            if not edition_of(data, review.get('ed')):
                review['ed'] = fallback
    # A book with reads (as the app keeps it since 3.13.0, works.js settle): so does every read that is
    # one (not one only a reading list speaks of), and the book's sentence; `main` lasts while a read
    # is planned or running.
    planned = False
    if isinstance(data.get('reads'), list):
        own_ids(data['reads'])
        one_for_the_list(data['reads'])
        for r in data['reads']:
            if not isinstance(r, dict):
                continue
            if isinstance(r.get('more'), dict):
                r['more'].pop('edition', None)
                if not r['more']:
                    r.pop('more')
            said = r.get('date') or r.get('review') or r.get('local') or any(r.get(k) is not None for k in READ_POST) or r.get('listed') in (None, False, 0, '')
            if said and not edition_of(data, r.get('ed')):
                r['ed'] = fallback
            if isinstance(r.get('listed'), dict) and r.get('state') in ('planned', 'reading'):
                planned = True
        if isinstance(data.get('synopsisRef'), dict) and not edition_of(data, data['synopsisRef'].get('ed')):
            data['synopsisRef']['ed'] = fallback
    if not is_open(data['lists']) and not planned:
        data.pop('main', None)
    data['v'] = 2
    return data


def upgrade(book, status=None):
    """An old record as a new one (plan 6.4); the same algorithm as works.js. Returns a new dict.
    `versionOf` is left alone."""
    if isinstance(book.get('editions'), list) and book['editions']:
        return settle(copy.deepcopy(book), status)
    statuses = status_set(status)
    own = facts_of(book)
    work = {key: copy.deepcopy(value) for key, value in book.items() if key not in MOVED and key != 'editions'}
    editions, made = [], {}

    def make(facts):
        edition = {'id': f'e{len(editions) + 1}', **facts}
        editions.append(edition)
        return edition

    # 2. Each read's edition, once per edition.
    reviews = None
    if isinstance(book.get('reviews'), list):
        reviews = []
        for review in book['reviews']:
            if not isinstance(review, dict):
                reviews.append(copy.deepcopy(review))
                continue
            rest = {k: copy.deepcopy(v) for k, v in review.items() if k != 'edition'}
            facts = facts_of(review.get('edition'))
            if facts:
                key = identity(facts)
                edition = made.get(key)
                if edition is None:
                    edition = made[key] = make(facts)
                else:
                    for k, v in facts.items():
                        edition.setdefault(k, v)
                rest['ed'] = edition['id']
            reviews.append(rest)
        work['reviews'] = reviews

    # 3. The book's own facts.
    reads = by_date(reviews)
    if not editions:
        home = make(own)
    elif book.get('boekenState'):
        if is_open(book.get('lists')) and reads:
            # Another read planned or running: the facts are those of that read's edition.
            home = made.get(identity(own))
            if home is not None:
                for k, v in own.items():
                    home.setdefault(k, v)
            else:
                home = make(own)
        else:
            # The facts came from the booklog, which has them per read; only what was changed in
            # the app and not published yet (what differs from boekenState) is the app's own.
            home = next((e for e in editions if reads and e['id'] == reads[-1].get('ed')), editions[0])
            state = book['boekenState'] if isinstance(book['boekenState'], dict) else {}
            for key in TRACKED.get(state.get('tracks'), TRACKED[1]):
                now = tidy_people(own.get('people')) if key == 'people' else own.get(key)
                was = state.get(key)
                if (None if empty(now) else now) == (None if empty(was) else was):
                    continue
                for k in (COVER if key == 'cover' else (key,)):
                    if k in own:
                        home[k] = copy.deepcopy(own[k])
                    else:
                        home.pop(k, None)
            for k in ('thumb', 'coverFull', 'coverRatio'):
                if k not in home and k in own:
                    home[k] = own[k]
    else:
        # Only in the app: its facts are the truth. A read's edition of the same format and ISBN
        # is a stale copy of them.
        home = next((e for e in editions if (e.get('format') or '') == (own.get('format') or '')
                     and (e.get('isbn') or '') == (own.get('isbn') or '')), None)
        if home is not None:
            for k in MOVED:
                home.pop(k, None)
            home.update(own)
        else:
            home = make(own)

    # 4. A read that doesn't say which edition was of the book's own.
    for review in reviews or []:
        if isinstance(review, dict) and not review.get('ed'):
            review['ed'] = home['id']

    # 5. Reading status is the book's; every other list is of the copy the book stood for.
    lists = book['lists'] if isinstance(book.get('lists'), dict) else {'library': {'at': book.get('added')}}
    work['lists'] = {}
    for key, entry in lists.items():
        if key in statuses:
            work['lists'][key] = copy.deepcopy(entry)
        else:
            home.setdefault('lists', {})[key] = copy.deepcopy(entry)
    if book.get('added'):
        for edition in editions:
            edition['added'] = book['added']
    work['editions'] = editions
    # 6. `main` while a read of it is planned or running.
    if is_open(work['lists']):
        work['main'] = home['id']
    else:
        work.pop('main', None)
    work['v'] = 2
    return settle(work, status)


def titled(edition):
    """An edition's facts as a read of it is published: with its own title, when it has one (a translation)."""
    facts = facts_of(edition)
    if isinstance(edition, dict) and not empty(edition.get('title')):
        facts['title'] = edition['title']
    return facts


def flat(data):
    """A new record in the old shape, for publishing: the main edition's facts at the top level,
    `lists` as the union of the book's and its editions', each review with the edition it was
    of (`edition`, next to `ed`). A record without editions is returned as it is. The book's
    `title` stays the book's; the main edition's own title, if it has one, is `editionTitle`."""
    if not isinstance(data.get('editions'), list) or not data['editions']:
        return data
    out = {k: v for k, v in data.items() if k not in ('editions', 'main', 'v')}
    main = main_edition(data) or {}
    out.update(facts_of(main))
    if not empty(main.get('title')):
        out['editionTitle'] = main['title']
    lists = dict(data.get('lists') or {})
    for edition in data['editions']:
        for key, entry in (edition.get('lists') or {}).items():
            if key not in lists or ((entry or {}).get('at') or '') < ((lists[key] or {}).get('at') or ''):
                lists[key] = entry
    out['lists'] = lists
    if isinstance(data.get('reviews'), list):
        out['reviews'] = [{**r, 'edition': titled(edition_of(data, r.get('ed')))} if isinstance(r, dict) else r
                          for r in data['reviews']]
    return out


def status_lists(user):
    """The ids of a user's reading-status lists: the app's, and any of the user's own in that set."""
    from .models import List
    return status_set(l.uid for l in List.objects.filter(user=user, deleted=False) if (l.data or {}).get('group') == 'Reading status')


PROGRESS = ('pagesRead', 'durationLeft', 'percentRead', 'progressUnit')


def main_title(title):
    """A title as it is compared: folded, without what follows a colon or a dash (as works.js)."""
    return fold(re.split(r'\s*[:—–]\s*|\s+-\s+', str(title or ''))[0])


def same_title(a, b):
    fa, fb = fold(a or ''), fold(b or '')
    if not fa or not fb:
        return False
    return fa == fb or main_title(a) == fb or fa == main_title(b)


def tidy_titles(work):
    """An edition's own title is dropped where it is the book's."""
    for edition in work.get('editions') or []:
        if edition.get('title') and fold(edition['title']) == fold(work.get('title') or ''):
            del edition['title']


def series_from(work, other, over=False):
    """The place in a series of `other`, on `work` (in place), as works.js seriesFrom does it: the
    number and the label shown instead of it come from one book, never one of each."""
    def says(book):
        return not empty(book.get('seriesNumber')) or not empty(book.get('seriesLabel'))
    newly = empty(work.get('series')) and not empty(other.get('series'))
    if not empty(other.get('series')) and (over or newly):
        work['series'] = other['series']
    if not newly and not empty(work.get('seriesNumber')) and work['seriesNumber'] == other.get('seriesNumber'):
        if not empty(other.get('seriesLabel')) and (over or empty(work.get('seriesLabel'))):
            work['seriesLabel'] = other['seriesLabel']
    elif newly or (says(other) and (over or not says(work))):
        for key in ('seriesNumber', 'seriesLabel'):
            if empty(other.get(key)):
                work.pop(key, None)
            else:
                work[key] = other[key]
    return work


def combine(survivor, absorbed, title='mine'):
    """`absorbed`'s editions and reads in `survivor` (in place; → survivor), as works.js does it:
    with different titles (a translation) each edition keeps its book's title, and the combined
    book goes by the survivor's title, or with title='theirs' by the absorbed book's."""
    ids = {}
    differ = bool(absorbed.get('title')) and not same_title(survivor.get('title'), absorbed.get('title'))
    if differ and title == 'theirs':
        for edition in survivor['editions']:
            edition.setdefault('title', survivor.get('title'))
        survivor['title'] = absorbed['title']
        if not empty(absorbed.get('olid')):
            survivor['olid'] = absorbed['olid']
        series_from(survivor, absorbed, over=True)
    for edition in absorbed.get('editions') or []:
        new = copy.deepcopy(edition)
        if edition_of(survivor, edition['id']) or edition['id'] in ids.values():
            new['id'] = next_edition_id(survivor)
        if differ and not new.get('title'):
            new['title'] = absorbed['title']
        ids[edition['id']] = new['id']
        survivor['editions'].append(new)
    tidy_titles(survivor)
    for review in absorbed.get('reviews') or []:
        if isinstance(review, dict):
            survivor.setdefault('reviews', []).append({**copy.deepcopy(review), 'ed': ids.get(review.get('ed')) or main_edition(survivor)['id']})
    theirs = absorbed.get('lists') if isinstance(absorbed.get('lists'), dict) else {}
    mine = survivor.get('lists') if isinstance(survivor.get('lists'), dict) else {}
    if (is_open(theirs) and not is_open(mine)) or (not mine and theirs):
        survivor['lists'] = copy.deepcopy(theirs)
        main = main_edition(absorbed)
        if is_open(theirs) and main:
            survivor['main'] = ids[main['id']]
        for key in PROGRESS:
            if key in absorbed:
                survivor[key] = copy.deepcopy(absorbed[key])
            else:
                survivor.pop(key, None)
    series_from(survivor, absorbed)
    for key in ('olid', 'issues', 'originalLanguage', 'originalTitle'):
        if empty(survivor.get(key)) and not empty(absorbed.get(key)):
            survivor[key] = copy.deepcopy(absorbed[key])
    for key in ('categories', 'tags'):
        every = [*(survivor.get(key) or []), *(absorbed.get(key) or [])]
        if every:
            seen = set()
            survivor[key] = [v for v in every if not (fold(v) in seen or seen.add(fold(v)))]
    if absorbed.get('dropReads'):
        survivor['dropReads'] = list(dict.fromkeys([*(survivor.get('dropReads') or []), *absorbed['dropReads']]))
    # What either was said not to be (works.js setApart), the combined book is not either.
    apart = [i for i in dict.fromkeys([*(survivor.get('apart') or []), *(absorbed.get('apart') or [])])
             if i not in (survivor.get('id'), absorbed.get('id'))]
    if apart:
        survivor['apart'] = apart
    else:
        survivor.pop('apart', None)
    return survivor


# ───────────────────────── Reading records (3.0, stage 1) ─────────────────────────
#
# docs/plans/reading-records-plan.md, and works.js toReads/fromReads, which these follow line by
# line: a book's reviews and reading lists ↔ `reads` (each with a state, its edition, dates,
# progress, its post and an optional review) and the book's `synopsis`. Nothing uses them yet;
# manage.py check_reads runs a whole shelf there and back.

READ_STATES = ('planned', 'reading', 'finished', 'abandoned')
LIST_OF_STATE = {'planned': 'to-read', 'reading': 'reading', 'finished': 'read', 'abandoned': 'abandoned'}
STATE_OF_LIST = {v: k for k, v in LIST_OF_STATE.items()}
READ_POST = ('boeken', 'url', 'sum')
def _after(started, date):
    """A start day after the day a read ended is not that read's."""
    return bool(date) and isinstance(date, str) and started[:10] > date[:10]


REVIEW_KEYS = {'id', 'ed', 'date', 'rating', 'text', 'dnf', 'begun', 'boeken', 'url', 'sum', 'local', 'started', 'read'}   # what a read holds


def _text(r):
    return '' if not isinstance(r, dict) or r.get('text') is None else str(r.get('text'))


def _guessed_id(book, status, reviews):
    """The id of a read only a reading list speaks of, where its entry doesn't say it (works.js guessedId)."""
    taken = {r.get('id') for r in reviews if isinstance(r, dict)}
    name = f"{book.get('id')}-{'open' if status in ('reading', 'to-read') else status}"
    read_id, n = name, 2
    while read_id in taken:
        read_id, n = f'{name}-{n}', n + 1
    return read_id


def _latest_ended(reads, entry):
    """The read of those that ended a list entry speaks of, where it doesn't say which (works.js latestEnded)."""
    ended = sorted(reads, key=lambda r: str(r.get('date') or ''))
    begun = entry.get('started') if isinstance(entry, dict) else None
    return None if not ended or (isinstance(begun, str) and _after(begun, ended[-1].get('date'))) else ended[-1]


def to_reads(book):
    """A book as kept now → a copy with `reads` and `synopsis` (works.js toReads)."""
    out = copy.deepcopy(book)
    reviews = [r for r in out.get('reviews') or [] if isinstance(r, dict)] if isinstance(out.get('reviews'), list) else []
    lists = out['lists'] if isinstance(out.get('lists'), dict) else {}
    status = next((s for s in ('reading', 'to-read', 'read', 'abandoned') if lists.get(s) not in (None, False, 0, '')), None)   # as JS reads it: {} is there
    is_open_ = status in ('reading', 'to-read')
    reads, synopsis, open_read = [], '', None

    def spoken_of():
        # The read the list's entry alone speaks of: by the id the entry says (from_reads), if no other has it.
        said = lists[status].get('read') if isinstance(lists[status], dict) else None
        return said if isinstance(said, str) and said and all(r.get('id') != said for r in reviews) else _guessed_id(out, status, reviews)

    def post(r):
        return {k: r[k] for k in READ_POST if r.get(k) is not None}

    def make(r, state, draft=False):
        read = {'id': r.get('id'), **({'ed': r['ed']} if r.get('ed') is not None else {}), 'state': state,
                **({'started': r['started']} if r.get('started') else {}),
                'date': r.get('date') or '', **post(r), **({'local': True} if r.get('local') else {})}
        if _text(r).strip() or r.get('rating') is not None:
            read['review'] = {**({'text': _text(r)} if 'text' in r else {}), 'rating': r.get('rating'), **({'draft': True} if draft else {})}
        more = [k for k in r if k not in REVIEW_KEYS]   # as works.js: kept for the way back
        if more:
            read['more'] = {k: copy.deepcopy(r[k]) for k in more}
        absent = [k for k in ('text', 'rating') if k not in r]
        if absent:
            read['absent'] = absent
        return read

    # The review begun while reading is the open read's, even after a sentence with a post (works.js).
    draft = next((r for r in reviews if not r.get('date') and r.get('begun')), None) if is_open_ else None
    for r in reviews:
        if r.get('date'):
            reads.append(make(r, 'abandoned' if r.get('dnf') else 'finished'))
            continue
        if r.get('begun'):
            if r is draft:
                open_read = make(r, STATE_OF_LIST[status], True)
                reads.append(open_read)
            else:
                reads.append(make(r, 'finished', True))
            continue
        if _text(r).strip() and r.get('rating') is None and not synopsis and not r.get('local') and not r.get('read'):
            synopsis = _text(r)
            if any(r.get(k) is not None for k in READ_POST) and is_open_ and open_read is None and draft is None:
                open_read = {**make({**r, 'text': '', 'rating': None}, STATE_OF_LIST[status]), 'sentence': True}
                reads.append(open_read)
            else:
                out['synopsisRef'] = {'id': r.get('id'), **({'ed': r['ed']} if r.get('ed') is not None else {}), 'at': reviews.index(r), **post(r)}
            continue
        reads.append(make(r, 'abandoned' if r.get('dnf') else 'finished'))

    if is_open_ and open_read is None:
        open_read = {'id': spoken_of(), **({'ed': out['main']} if out.get('main') else {}), 'state': STATE_OF_LIST[status], 'date': ''}
        reads.append(open_read)
    current = open_read
    if current is None and status:
        ended = [r for r in reads if r['state'] == STATE_OF_LIST[status]]
        current = _latest_ended(ended, lists[status])
        # The read the entry names, where no day says it is another: one of these, or one it alone speaks of.
        says = lists[status].get('read') if isinstance(lists[status], dict) else None
        if not (current or {}).get('date') and says:
            current = next((r for r in ended if r.get('id') == says), None)
        if current is None:
            current = {'id': spoken_of(), 'state': STATE_OF_LIST[status], 'date': ''}
            reads.append(current)
    if current is not None:
        current['listed'] = copy.deepcopy(lists[status])
        if isinstance(current['listed'], dict):
            current['listed'].pop('read', None)   # the read's id, said for the way back
        if not current.get('started') and isinstance((current['listed'] or {}).get('started') if isinstance(current['listed'], dict) else None, str) \
                and current['listed']['started'] and not _after(current['listed']['started'], current.get('date')):   # never a day after the read ended (3.15.2)
            current['started'] = current['listed']['started']   # a read finished without a review keeps it on its list entry
        del lists[status]
    # Not where the entry says it isn't known (`started: ''`, reading.js setStartDay).
    if open_read is not None and open_read['state'] == 'reading' and not open_read.get('started') and (open_read.get('listed') or {}).get('started') != '' and isinstance((open_read.get('listed') or {}).get('at'), str):
        open_read['started'] = open_read['listed']['at'][:10]
    if open_read is not None:
        progress = {k: out[k] for k in PROGRESS if out.get(k) is not None}
        if progress:
            open_read['progress'] = progress
        for k in PROGRESS:
            out.pop(k, None)
    if not (isinstance(out.get('reviews'), list) and not out['reviews']):
        out.pop('reviews', None)
    out['reads'] = reads
    if synopsis:
        out['synopsis'] = synopsis
    return out


def from_reads(book, share=False, told=None):
    """A book with `reads` and `synopsis` → as kept now (works.js fromReads). With `share`, what the
    two have alike (the editions, the other lists…) is the same object in both, not a copy: for
    models.Book, which reads a whole shelf at a time and stores what it is given anew. `told`, a
    dict, is told the id of the review that is the book's sentence (`sentence`), if there is one."""
    out = dict(book) if share else copy.deepcopy(book)
    if share and isinstance(out.get('lists'), dict):
        out['lists'] = dict(out['lists'])
    reads = [r for r in out.get('reads') or [] if isinstance(r, dict)]
    reviews, spoken, written, said, sentence = [], [], [], False, None
    for read in reads:
        if read.get('listed') is not None:
            if not isinstance(out.get('lists'), dict):
                out['lists'] = {}   # only where a read was on one: a deleted book's {} stays {}
            out['lists'][LIST_OF_STATE.get(read.get('state'), 'read')] = copy.deepcopy(read['listed'])
        if read.get('progress') is not None:
            out.update(copy.deepcopy(read['progress']))
        has_post = any(read.get(k) is not None for k in READ_POST)
        # One a reading list speaks of is that list's alone, no review; one no list speaks of is a
        # read all the same (given up, when not known: reading.js, stage 1 of the app-on-reads plan).
        if not read.get('date') and not read.get('review') and not has_post and not read.get('local') and read.get('listed'):
            spoken.append(read)
            continue
        review = read.get('review')
        r = {'id': read.get('id'), **({'ed': read['ed']} if read.get('ed') is not None else {}), 'date': read.get('date') or '',
             'rating': (review or {}).get('rating'), **({'text': _text(review) if review else ''} if not review or 'text' in review else {})}
        if read.get('sentence') or (not review and not read.get('date') and has_post and read.get('state') in ('planned', 'reading')):
            r['text'] = out.get('synopsis') or ''
            said = True
            sentence = r
        for k in READ_POST:
            if read.get(k) is not None:
                r[k] = read[k]
        if read.get('state') == 'abandoned':
            r['dnf'] = True
        if (review or {}).get('draft'):
            r['begun'] = True
        if read.get('local'):
            r['local'] = True
        listed = read['listed'] if isinstance(read.get('listed'), dict) else {}
        from_list = listed.get('started') == read.get('started') or (
            read.get('state') == 'reading' and not listed.get('started') and isinstance(listed.get('at'), str) and listed['at'][:10] == read.get('started'))
        if read.get('started') and not from_list:
            r['started'] = read['started']   # the day it started, on the review where its list entry doesn't say it
        if r is not sentence:
            written.append(read)
        if isinstance(read.get('more'), dict):
            r.update(copy.deepcopy(read['more']))
        for k in read.get('absent') or []:
            r.pop(k, None)
        reviews.append(r)
    if out.get('synopsis') and not said:
        ref = out['synopsisRef'] if isinstance(out.get('synopsisRef'), dict) else {'id': f"{out.get('id')}-sentence", **({'ed': out['main']} if out.get('main') else {})}
        said_ = {'id': ref.get('id'), **({'ed': ref['ed']} if ref.get('ed') is not None else {}), 'date': '', 'rating': None, 'text': out['synopsis'],
                 **{k: ref[k] for k in READ_POST if ref.get(k) is not None}}   # its post, where the open read was a draft
        at = ref.get('at')
        reviews.insert(min(at, len(reviews)) if isinstance(at, int) and not isinstance(at, bool) else len(reviews), said_)
        sentence = said_
    # The entry says which read it speaks of, where to_reads would take it for another or name it anew:
    # a reread keeps its id (works.js fromReads).
    for read in reads:
        if not isinstance(read.get('listed'), dict) or not read.get('id'):
            continue
        status, alone = LIST_OF_STATE.get(read.get('state'), 'read'), any(r is read for r in spoken)
        ended = status in ('read', 'abandoned')
        if not alone and not ended:
            continue   # words begun, or the sentence's post: known by themselves
        latest = _latest_ended([r for r in written if r.get('state') == read.get('state')], read['listed']) if ended else None
        guess = (latest or {}).get('id') or _guessed_id(out, status, reviews)
        if read['id'] != guess and not (alone and any(r.get('id') == read['id'] for r in reviews)):
            out['lists'][status]['read'] = read['id']
    mark_reads(reviews, sentence)
    if told is not None and sentence is not None:
        told['sentence'] = sentence.get('id')
    out.pop('reads', None)
    out.pop('synopsis', None)
    out.pop('synopsisRef', None)
    if reviews or isinstance(book.get('reviews'), list):
        out['reviews'] = reviews
    return out


def own_ids(reads):
    """No two reads of a book have one id: the first keeps it, a later one gets `-2`, `-3`… (works.js ownIds)."""
    every, seen = {r.get('id') for r in reads if isinstance(r, dict)}, set()
    for r in reads:
        if not isinstance(r, dict) or not r.get('id'):
            continue
        name, n = r['id'], 2
        while r['id'] in seen:
            if f'{name}-{n}' not in every:
                r['id'] = f'{name}-{n}'
            n += 1
        seen.add(r['id'])
        every.add(r['id'])


def one_for_the_list(reads):
    """The list of a read that ended (Read, Did not finish) speaks of the latest read of that kind, as
    to_reads makes it (works.js oneForTheList): a review given a day on a book read once, not when, is
    that read, not a reread. A read only the entry spoke of goes with it."""
    listed = next((r for r in reads if isinstance(r, dict) and isinstance(r.get('listed'), dict)), None)
    if listed is None or listed.get('state') not in ('finished', 'abandoned'):
        return
    latest = sorted((r for r in reads if isinstance(r, dict) and r.get('state') == listed['state']), key=lambda r: str(r.get('date') or ''))[-1]
    if latest is listed:
        return
    if isinstance(listed['listed'].get('started'), str) and _after(listed['listed']['started'], latest.get('date')):
        return   # a reread of its own (to_reads)
    entry = listed.pop('listed')
    if listed.get('started') and listed['started'] == entry.get('started'):
        listed.pop('started')   # the day was the entry's
    latest['listed'] = entry
    if not latest.get('started') and isinstance(entry.get('started'), str) and entry['started'] and not _after(entry['started'], latest.get('date')):
        latest['started'] = entry['started']
    says = (listed.get('date') or listed.get('review') or listed.get('local') or listed.get('sentence') or listed.get('started')
            or listed.get('progress') or isinstance(listed.get('more'), dict) or listed.get('absent') or any(listed.get(k) is not None for k in READ_POST))
    if not says:
        del reads[next(i for i, r in enumerate(reads) if r is listed)]


def mark_reads(reviews, sentence):
    """Words with no day and no rating are, as kept, what the book's sentence is: to_reads takes the
    first such review for it. A read finished with words and nothing else (3.13.0) is marked a read
    (`read`) wherever to_reads would take it for the sentence: before the sentence, or with none
    (works.js markReads). Books kept before 3.13.0 come back as they were."""
    for r in reviews:
        if r is sentence:
            break
        if not r.get('date') and not r.get('begun') and _text(r).strip() and r.get('rating') is None and not r.get('local'):
            r['read'] = True
    return reviews


def as_reads(data):
    """What the server stores for a book (3.0 stage 2): its reads. Data that has them already (a 3.0
    copy of the app, a copy stored before) is left as it is."""
    return data if not isinstance(data, dict) or 'reads' in data else to_reads(data)


def as_kept(data, share=False):
    """A stored book as every older part of Folio knows it: reviews and reading lists. Data without
    reads (from before stage 2) is left as it is."""
    return from_reads(data, share) if isinstance(data, dict) and 'reads' in data else data


# ───────────────────────── The booklog on reads (stage 5 of docs/plans/app-on-reads-plan.md) ─────────────────────────

def onto_stored(stored, after):
    """What the server stores for a book whose `data` (as kept) is `after` now, `stored` what it had.
    Where nothing was changed about the reading (a cover, a tag, a category, an edition), the reads
    stay exactly as the device stored them, not made again from the reviews and reading lists: that
    is a job's change to something else. Else, or where that wouldn't read back as `after`, the
    whole book converted (as_reads). → the book to store"""
    if not isinstance(after, dict) or 'reads' in after or not isinstance(stored, dict) or not isinstance(stored.get('reads'), list):
        return as_reads(after)
    out = {k: v for k, v in after.items() if k not in NOT_READING}
    out.update({k: copy.deepcopy(stored[k]) for k in ('reads', 'synopsis', 'synopsisRef', *PROGRESS) if k in stored})
    if 'reviews' in after and (after['reviews'] == [] or stored.get('reviews') == []):
        out['reviews'] = []   # an empty list stays one (to_reads)
    if 'lists' in after:
        spoken = {LIST_OF_STATE.get(r.get('state'), 'read') for r in stored['reads'] if isinstance(r, dict) and r.get('listed') is not None}
        lists = after['lists']
        out['lists'] = {k: v for k, v in lists.items() if k not in spoken} if isinstance(lists, dict) else lists
    if from_reads(out) == after:
        # In the order it was stored: the same book again is the same text, and no version of its own.
        return copy.deepcopy({k: out[k] for k in [*(k for k in stored if k in out), *(k for k in out if k not in stored)]})
    new = as_reads(after)
    # A read only its list speaks of has no edition as kept: the one it was stored with, if it is still there.
    editions = {r.get('id'): r['ed'] for r in stored['reads'] if isinstance(r, dict) and r.get('ed') is not None}
    for r in new['reads']:
        if 'ed' not in r and edition_of(new, editions.get(r.get('id'))):
            r['ed'] = editions[r['id']]
    return new


ON_A_READ = READ_POST + ('local',)   # what publishing writes on a read (or on the book's sentence)
NOT_READING = ('reviews', 'lists', 'reads', 'synopsis', 'synopsisRef', *PROGRESS)


def booklog_view(stored):
    """A stored book as publishing reads it: the flat view of it as kept (flat, from_reads), each
    review saying what it is in the reads (`_kind`: 'note' for the book's sentence, 'draft' for
    words begun on the read going on, else 'read'; `_state`: that read's state), so publishing
    never has to guess between rows the kept shape makes look alike. → the view (a new dict)"""
    said = {}
    view = flat(from_reads(stored, told=said)) if isinstance(stored, dict) and 'reads' in stored else flat(copy.deepcopy(stored))
    reads = {r.get('id'): r for r in (stored.get('reads') or []) if isinstance(r, dict)} if isinstance(stored, dict) else {}
    for r in view.get('reviews') or []:
        if not isinstance(r, dict):
            continue
        read = reads.get(r.get('id'))
        if 'sentence' in said and r.get('id') == said['sentence'] and (read is None or read.get('sentence') or not read.get('review')):
            r['_kind'] = 'note'
        elif read is not None and (read.get('review') or {}).get('draft'):
            r['_kind'] = 'draft'
        else:
            r['_kind'] = 'read'
        if read is not None:
            r['_state'] = read.get('state')
    return view


def _changed(a, b, key):
    return a.get(key, _GONE) != b.get(key, _GONE)


_GONE = object()


def onto_reads(stored, before, after):
    """What one of the booklog's jobs changed in a book as kept (`before` → `after`), written onto
    the book as stored, read by read (by id), leaving the rest as the device stored it: no read
    renamed, no progress moved (as converting the whole book back would). Publishing changes only
    what the booklog has: the book's own keys (its post, its state, what it was asked), a read's
    post (`boeken`, `url`, `sum`) or `local`, and a read taken away. Anything else, or a result
    that wouldn't read back as `after`, is the whole book converted back, as before.
    → the book to store (a new dict)"""
    if not isinstance(stored, dict) or 'reads' not in stored or not isinstance(after, dict):
        return as_reads(after)
    out = copy.deepcopy(stored)
    for key in set(before) | set(after):
        if key in NOT_READING or not _changed(before, after, key):
            continue
        if key in after:
            out[key] = copy.deepcopy(after[key])
        else:
            out.pop(key, None)
    if _changed(before, after, 'lists') or any(_changed(before, after, k) for k in PROGRESS):
        return as_reads(after)
    said = {}
    from_reads(stored, told=said)
    sentence = said.get('sentence')
    was = {r.get('id'): r for r in before.get('reviews') or [] if isinstance(r, dict)}
    now = {r.get('id'): r for r in after.get('reviews') or [] if isinstance(r, dict)}
    if set(now) - set(was) or len(was) != len([r for r in before.get('reviews') or [] if isinstance(r, dict)]):
        return as_reads(after)   # a read added (publishing never does), or two with one id
    reads = out['reads']
    ref = out.get('synopsisRef') if isinstance(out.get('synopsisRef'), dict) else None

    def where(rid):
        """The read (or the sentence's reference) that review `rid` is, and whether it is the sentence."""
        read = next((r for r in reads if isinstance(r, dict) and r.get('id') == rid), None)
        if rid == sentence and (read is None or read.get('sentence') or not read.get('review')):
            if read is not None and read.get('sentence'):
                return read, True
            if ref is None and out.get('synopsis'):
                out['synopsisRef'] = {'id': rid, **({'ed': out['main']} if out.get('main') else {})}
                return out['synopsisRef'], True
            return ref, True
        return read, False

    for rid, old in was.items():
        new = now.get(rid)
        place, is_sentence = where(rid)
        if place is None:
            return as_reads(after)
        if new is None:
            # A read whose post went (and with it the read): gone. The sentence goes with its post, as kept.
            if is_sentence:
                out.pop('synopsis', None)
                out.pop('synopsisRef', None)
                if place.get('sentence'):
                    place.pop('sentence')
                    for k in READ_POST:
                        place.pop(k, None)
            else:
                reads.remove(place)
            continue
        if any(_changed(old, new, k) for k in set(old) | set(new) if k not in ON_A_READ):
            return as_reads(after)   # words, a day, an edition: not publishing's
        for k in ON_A_READ:
            if not _changed(old, new, k):
                continue
            if k == 'local' and is_sentence:
                return as_reads(after)
            if k in new:
                place[k] = copy.deepcopy(new[k])
            else:
                place.pop(k, None)
    if 'reviews' not in after and out.get('reviews') == []:
        out.pop('reviews')   # the last read gone: as kept, no reviews at all
    if from_reads(out) != after:
        return as_reads(after)
    return out

