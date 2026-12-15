"""Page counts for editions without an ISBN-13, found by title and writer (manage.py pages_by_title).

A title can match the wrong book, so nothing here writes: what is found becomes a proposal, and
only the proposals ticked in the list are filled in.

Where a proposal comes from, in the order it is taken:

  series     a comic whose series has at least 3 albums on the shelf with a page count, at least
             80% of them the same count (Jommeke 48, Suske en Wiske 56): that count. No lookup.
  kb         the KB (SPARQL, exact title, 50 titles a request) for a Dutch-language edition: the
             printing whose year is nearest the edition's, else the most common count.
  hardcover  Hardcover's book search ("title writer"): the best-read book of that title and writer.
  ol         Open Library's search: the median page count of the work's editions in the edition's
             language, from the work's edition list.
  ol-work    the same, all languages (the work's median): least sure, and said so in the list.

A hit only counts when its title is the edition's (case, accents and a subtitle after ':' aside)
and one of the edition's writers' surnames is among its writers.
"""
import json
import re
import statistics
import unicodedata
import urllib.parse
import urllib.request
from collections import Counter

from shelf import hardcover, pages

KB_TITLES = 50
KB_QUERY = """PREFIX schema: <http://schema.org/>
SELECT ?name ?pages ?author ?year WHERE {
  VALUES ?name { %s }
  ?b schema:name ?name ; schema:numberOfPages ?pages .
  OPTIONAL { ?b schema:author ?a . ?a schema:name ?author }
  OPTIONAL { ?b schema:publication ?p . ?p schema:startDate ?year }
}"""
HC_SEARCH = 'query($q: String!) { search(query: $q, query_type: "Book", per_page: 10, page: 1) { results } }'
OL_LANG = {'nl': 'dut', 'en': 'eng', 'fr': 'fre', 'de': 'ger', 'es': 'spa', 'it': 'ita'}


def fold(text):
    """Lower case, no accents, letters and digits only, single spaces."""
    text = unicodedata.normalize('NFKD', str(text or '')).encode('ascii', 'ignore').decode()
    return ' '.join(re.sub(r'[^a-z0-9]+', ' ', text.lower()).split())


def short_title(title):
    """The title without a subtitle: before ':' or ' - ', a leading article kept."""
    return re.split(r'\s*:\s*|\s+[-–—]\s+', str(title or ''), maxsplit=1)[0].strip()


def same_title(ours, theirs):
    a, b = fold(short_title(ours)), fold(short_title(theirs))
    return bool(a) and a == b


def surnames(author):
    """'Raoul Cauvin, Glem' → {'cauvin', 'glem'}; 'Walschap, Gerard' is read as one name too."""
    names = set()
    for part in re.split(r'\s*[;,&]\s*|\s+(?:and|en|et)\s+', str(author or '')):
        words = fold(part).split()
        if words:
            names.add(words[-1])
    return names


def same_writer(ours, theirs):
    """Does one of our writers' surnames come up among theirs (a list or a string)?"""
    mine = surnames(ours)
    if not mine:
        return False
    words = set(fold(' '.join(theirs) if isinstance(theirs, (list, tuple)) else theirs).split())
    return bool(mine & words)


def year_of(date):
    m = re.search(r'\b(1[5-9]\d\d|20\d\d)\b', str(date or ''))
    return int(m.group(1)) if m else None


def wanted(edition):
    """An edition this looks up: no pages, not an audiobook or a run, and no ISBN-13 (fill_pages asks by ISBN)."""
    if edition.get('pages') or edition.get('publication') or re.fullmatch(r'\d{13}', str(edition.get('isbn') or '')):
        return False
    return edition.get('format') != 'audiobook' and not (edition.get('duration') and not edition.get('format'))


# ── comics, from the shelf itself ──

def series_counts(rows):
    """{series: pages} for comic series whose albums on the shelf say one count (≥ 3 albums, ≥ 80% agree)."""
    seen = {}
    for data in rows:
        if 'comic' not in (data.get('categories') or []) or not data.get('series'):
            continue
        for edition in data.get('editions') or []:
            if isinstance(edition.get('pages'), int) and edition['pages'] > 0 and edition.get('format') != 'audiobook':
                seen.setdefault(data['series'], []).append(edition['pages'])
    counts = {}
    for series, found in seen.items():
        n, times = Counter(found).most_common(1)[0]
        if len(found) >= 3 and times / len(found) >= 0.8:
            counts[series] = n
    return counts


# ── KB ──

def kb_titles(titles):
    """{title: [{pages, author, year}]} for the titles the KB has printings of with a page count, exact title."""
    titles = [t for t in dict.fromkeys(titles) if t]
    found = {}
    for start in range(0, len(titles), KB_TITLES):
        part = titles[start:start + KB_TITLES]
        values = ' '.join(json.dumps(t, ensure_ascii=False) for t in part)
        url = 'https://data.bibliotheken.nl/sparql?' + urllib.parse.urlencode({'query': KB_QUERY % values})
        req = urllib.request.Request(url, headers={'Accept': 'application/sparql-results+json', 'User-Agent': pages.AGENT})
        with urllib.request.urlopen(req, timeout=60) as res:
            data = json.loads(res.read().decode('utf-8'))
        for b in data.get('results', {}).get('bindings', []):
            row = {k: v.get('value') for k, v in b.items()}
            try:
                n = int(re.match(r'\d+', row.get('pages') or '').group())
            except (AttributeError, ValueError):
                continue
            if 0 < n < 20000:
                found.setdefault(row['name'], []).append({'pages': n, 'author': row.get('author') or '', 'year': year_of(row.get('year'))})
    return found


def pick_kb(printings, author, year):
    """The KB's count for this writer: the printing nearest the year, else the most common count."""
    mine = [p for p in printings if same_writer(author, p['author'])]
    if not mine:
        return None
    if year:
        dated = [p for p in mine if p['year']]
        if dated:
            best = min(dated, key=lambda p: (abs(p['year'] - year), -p['year']))
            return {'pages': best['pages'], 'note': f'printing of {best["year"]}'}
    n, _ = Counter(p['pages'] for p in mine).most_common(1)[0]
    years = sorted({p['year'] for p in mine if p['year']})
    return {'pages': n, 'note': f'{len(mine)} printings' + (f', {years[0]}–{years[-1]}' if len(years) > 1 else '')}


# ── Hardcover ──

def from_hardcover_search(results, title, author):
    """Hardcover's search answer → the best-read book of this title and writer that has a page count."""
    hits = [h.get('document') or {} for h in (results or {}).get('hits', [])]
    fits = [d for d in hits if d.get('pages') and same_title(title, d.get('title')) and same_writer(author, d.get('author_names') or [])]
    if not fits:
        return None
    best = max(fits, key=lambda d: d.get('users_count') or 0)
    return {'pages': int(best['pages']), 'note': f'{best.get("title")} / {", ".join(best.get("author_names") or [])}'
                                                 + (f' ({best["release_year"]})' if best.get('release_year') else '')}


def hardcover_title(title, author):
    q = f'{short_title(title)} {author.split(",")[0]}'.strip()
    return from_hardcover_search((hardcover.ask(HC_SEARCH, {'q': q})['search'] or {}).get('results'), title, author)


# ── Open Library ──

def ol_title(title, author, language):
    """{pages, note, source} from Open Library: the median of the work's editions in this language, else the work's."""
    q = urllib.parse.urlencode({'title': short_title(title), 'author': author.split(',')[0],
                                'fields': 'key,title,author_name,number_of_pages_median', 'limit': 5})
    docs = pages.get_json('https://openlibrary.org/search.json?' + q, timeout=20).get('docs') or []
    work = next((d for d in docs if same_title(title, d.get('title')) and same_writer(author, d.get('author_name') or [])), None)
    if not work:
        return None
    code = OL_LANG.get(language or '')
    if code:
        eds = pages.get_json(f'https://openlibrary.org{work["key"]}/editions.json?limit=100', timeout=20).get('entries') or []
        counts = [e['number_of_pages'] for e in eds if isinstance(e.get('number_of_pages'), int) and 0 < e['number_of_pages'] < 20000
                  and any(lang.get('key') == f'/languages/{code}' for lang in e.get('languages') or [])]
        if counts:
            return {'pages': int(statistics.median(counts)), 'source': 'ol',
                    'note': f'{work.get("title")}: median of {len(counts)} {language} editions'}
    if work.get('number_of_pages_median'):
        return {'pages': work['number_of_pages_median'], 'source': 'ol-work',
                'note': f'{work.get("title")}: median of the work, all languages'}
    return None


def agree(a, b):
    return a and b and abs(a - b) <= max(a, b) * 0.1
