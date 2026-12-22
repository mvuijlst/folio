// Books and their editions (docs/plans/work-edition-plan.md). A book on the shelf is one record: the
// work you know by its title and writers, with the editions of it you have or read inside
// (`editions`: the paperback, the audiobook, the translation). Reading status is the book's;
// every other list says where a copy is, and belongs to an edition. A read is of one edition.
//
// Pure functions only, no DOM: the app imports them, and so do the tests (node --test tests/).
// The server has the same in server/shelf/works.py; tests/fixtures/works/ holds old records
// and what each must become, and both sides are tested against them.

/** What moved from a book into its editions in the new shape (v: 2). */
export const MOVED = ['format', 'language', 'publisher', 'date', 'pages', 'duration', 'isbn', 'asin', 'publication',
  'cover', 'coverRatio', 'coverSource', 'coverFull', 'thumb', 'coverPhoto', 'coverOriginal', 'coverCrop', 'people', 'from'];
/* Where details came from: an edition says it of these in `from` ({pages: "kb"}), a book of its
   own in `workFrom`. "you": set, or taken away, by hand; then nothing fills it again until it is
   unlocked (server/shelf/sources.py says the same for the server's jobs). */
export const SOURCED = ['publisher', 'date', 'pages', 'language'];
export const WORK_SOURCED = ['originalLanguage', 'categories'];
export const YOU = 'you';
/** Whether a lookup may fill `key` of `x` (an edition; a book with field 'workFrom'): empty, and not left empty by hand. */
/**
 * The calendar day of a moment (an ISO time, a Date, now) where you are: 'YYYY-MM-DD'. Not the first
 * ten characters of the ISO time, which is the day in UTC: a book started at half past midnight in
 * Belgium would have started the day before (review of 3.0.1).
 */
export function localDay(when = new Date()) {
  const d = new Date(when);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const mayFill = (x, key, field = 'from') => empty(x?.[key]) && x?.[field]?.[key] !== YOU;
/** Notes that `key` of `x` now holds what `source` said (nothing when no source is known). */
export function cameFrom(x, key, source, field = 'from') {
  if (!x || !source) return;
  x[field] = { ...(isObj(x[field]) ? x[field] : {}), [key]: source };
}
/** Marks as set by hand each of `keys` that differs between `before` and `after` (`after` is changed). */
export function byHand(before, after, keys, field = 'from') {
  const same = (a, b) => JSON.stringify(empty(a) ? null : a) === JSON.stringify(empty(b) ? null : b);
  for (const key of keys) if (!same(before?.[key], after?.[key])) cameFrom(after, key, YOU, field);
}
/** The lists of the app's reading-status set; a user's own lists in that set come on top. */
export const STATUS = ['to-read', 'reading', 'read', 'abandoned'];
/** A read that is planned or running: the book is on one of these. */
export const OPEN = ['to-read', 'reading'];
export const COVER = ['cover', 'coverRatio', 'coverSource', 'coverFull', 'thumb', 'coverPhoto', 'coverOriginal', 'coverCrop'];
// The facts of an edition that publishing tracks (boekenState), by how far a state goes.
const TRACKED = {
  1: ['publisher', 'date', 'pages', 'isbn', 'cover', 'people'],
  2: ['publisher', 'date', 'pages', 'isbn', 'cover', 'people', 'format', 'duration'],
  3: ['publisher', 'date', 'pages', 'isbn', 'cover', 'people', 'format', 'duration', 'language'],
};

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
const clone = (x) => (x === undefined ? x : JSON.parse(JSON.stringify(x)));

/** For comparing names and titles: no case, no accents, no punctuation (as boeken.fold on the server). */
export const fold = (s) => (String(s ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) || []).join(' ');

/** People as they are compared: names and roles as plain text, nobody twice or nameless. */
export function tidyPeople(people) {
  const out = [], seen = new Set();
  for (const person of Array.isArray(people) ? people : []) {
    if (!isObj(person)) continue;
    const name = String(person.name ?? '').split(/\s+/).filter(Boolean).join(' ');
    if (!name || seen.has(fold(name))) continue;
    seen.add(fold(name));
    out.push({ name, role: String(person.role ?? '').split(/\s+/).filter(Boolean).join(' ') });
  }
  return out;
}

/** The moved fields of `x` that say something, copied. */
export function factsOf(x) {
  const out = {};
  if (!isObj(x)) return out;
  for (const key of MOVED) if (!empty(x[key])) out[key] = clone(x[key]);
  return out;
}

/**
 * What a new edition filled in by hand starts with, beside the edition `from`: its format and its
 * language. Never its ISBN, publisher, year or length: those are what makes it another edition, and
 * left standing they were saved as typed by you, on an edition they are not of, where no lookup
 * would correct them (`byHand`).
 */
export const alike = (from) => Object.fromEntries(['format', 'language'].filter((key) => !empty(from?.[key])).map((key) => [key, from[key]]));

/** What makes two editions one: the same facts, and the same cover picture. */
function identity(e) {
  const v = (key) => (empty(e[key]) ? '' : e[key]);
  const people = tidyPeople(e.people);
  return JSON.stringify([v('format'), v('isbn'), v('asin'), v('publisher'), v('date'), v('pages'), v('duration'), v('language'),
    people.length ? people : '', v('coverSource') || v('cover') || v('thumb')]);
}

const statusSet = (status) => new Set([...STATUS, ...(status || [])]);
const isOpen = (lists) => OPEN.some((id) => isObj(lists) && lists[id]);
const byDate = (reviews) => reviews.map((r, i) => [r, i]).filter(([r]) => isObj(r) && r.date)
  .sort(([a, i], [b, j]) => (a.date < b.date ? -1 : a.date > b.date ? 1 : i - j)).map(([r]) => r);

/** The edition a review points at, or undefined. */
export const editionOf = (work, id) => (work.editions || []).find((e) => e.id === id);

/** The edition of the latest dated read (that wasn't given up, when `finished`), or undefined. */
export function latestRead(work, { finished = false } = {}) {
  // A book with reads (reading.js works on those) or as kept, with reviews.
  const reads = byDate((Array.isArray(work.reads) ? work.reads : work.reviews) || []).filter((r) => !finished || !(r.dnf || r.state === 'abandoned'));
  for (let i = reads.length - 1; i >= 0; i--) { const e = editionOf(work, reads[i].ed); if (e) return e; }
  return undefined;
}

/**
 * The edition the reading status and progress are about, the one a new read starts from, and
 * the face of the book where nothing else decides: `main` when it names one, else the edition
 * of the latest dated read, else the first under the book's own title (not a translation), else
 * the first.
 */
export function mainEdition(work) {
  const editions = work.editions || [];
  return editionOf(work, work.main) || latestRead(work) || editions.find((e) => !e.title) || editions[0];
}

/**
 * When a book came out, as far as its editions tell: the earliest edition's date as YYYY-MM-DD
 * (a part not known is 00), or '' when none says. A later reprint is all some books know of.
 */
export function firstOut(work) {
  let first = '';
  for (const e of work.editions || []) {
    const m = String(e?.date || '').match(/(?:^|\D)(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/);
    if (!m) continue;
    const day = `${m[1]}-${(m[2] || '0').padStart(2, '0')}-${(m[3] || '0').padStart(2, '0')}`;
    if (!first || day < first) first = day;
  }
  return first;
}

/**
 * The categories a book new to the shelf (`candidate`: its author and, where known, its series)
 * would have, going by the books that are there: those of its series, else those the other
 * books of its first writer agree on (at least `least` of them, `share` of those the same).
 * A writer of both fantasy and history says nothing. → an array of its own, or null when the
 * shelf doesn't say. Measured on a shelf of 3,400: right for 98% by series, 97% by writer.
 */
export function categoriesLike(candidate, books, { least = 3, share = 0.75 } = {}) {
  const others = books.filter((b) => b !== candidate && (!candidate.id || b.id !== candidate.id) && !b.pending && b.categories?.length);
  const commonest = (rows) => {
    const sets = new Map();
    for (const b of rows) {
      const key = [...b.categories].sort().join(' ');
      const set = sets.get(key) || sets.set(key, { categories: b.categories, n: 0 }).get(key);
      set.n++;
    }
    return [...sets.values()].sort((a, b) => b.n - a.n)[0];
  };
  const series = fold(candidate.series);
  if (series) {
    const best = commonest(others.filter((b) => fold(b.series) === series));
    if (best) return [...best.categories];
  }
  const first = (b) => fold(String(b.author || '').split(',')[0]);
  const writer = first(candidate);
  if (!writer) return null;
  const theirs = others.filter((b) => first(b) === writer);
  const best = commonest(theirs);
  return best && theirs.length >= least && best.n / theirs.length >= share ? [...best.categories] : null;
}

/**
 * One writer's books in the order of their work: each series together and in its own order, the
 * series by when their first book came out, and the books on their own by when they came out,
 * except that one that came out while a series was still running waits until that series is done
 * (and any series running on when it is). → Map(book → a key that sorts so, as a string).
 */
export function writerOrder(works) {
  const NEVER = '9999-99-99';
  const runs = new Map();   // series → [first, last]: when it began and when its last book came out
  for (const w of works) {
    const day = firstOut(w);
    if (!w.series || !day) continue;
    const run = runs.get(fold(w.series));
    if (!run) runs.set(fold(w.series), [day, day]);
    else { if (day < run[0]) run[0] = day; if (day > run[1]) run[1] = day; }
  }
  const number = (w) => { const n = parseFloat(w.seriesNumber); return String(Number.isFinite(n) ? Math.round(n * 100) : 99999999).padStart(8, '0'); };
  const out = new Map();
  for (const w of works) {
    const day = firstOut(w) || NEVER;
    if (w.series) {
      const begun = runs.get(fold(w.series))?.[0] || NEVER;
      out.set(w, `${begun} 0 ${fold(w.series)} ${number(w)} ${day}`);
      continue;
    }
    let at = day;
    for (let moved = true; moved && at !== NEVER;) {
      moved = false;
      for (const [begun, done] of runs.values()) if (begun <= at && at < done) { at = done; moved = true; }
    }
    out.set(w, `${at} 1 ${day}`);
  }
  return out;
}

/**
 * The edition a row shows. Among the editions on `list` (when it is a list of where a copy is)
 * that pass `test`: the main one if it is among them, else the first; null when none is, and
 * the book is not in that place. On Read and Did not finish the latest read's edition comes
 * first instead: a book finished as an e-book shows the e-book there.
 */
export function faceEdition(work, { list = null, test = null, status } = {}) {
  const statuses = statusSet(status);
  const editions = work.editions || [];
  const here = list && !statuses.has(list) ? editions.filter((e) => isObj(e.lists) && e.lists[list]) : editions;
  const passing = test ? here.filter((e) => test(e)) : here;
  if (!passing.length) return null;
  const done = list && statuses.has(list) && !OPEN.includes(list);
  const start = (done && latestRead(work)) || mainEdition(work);
  return passing.includes(start) ? start : passing[0];
}

/**
 * {listId: {at, note}}: the lists the book is on, its own (reading status) and its editions'
 * (where a copy is), the earliest `at` of each, the notes of several editions joined. A book you
 * have finished and now plan or do another read of is under Read as well (`at`: that read's day).
 */
export function shelves(work) {
  const on = {};
  const add = (id, entry) => {
    const at = entry?.at || work.added || '';
    if (!on[id]) { on[id] = { ...entry, at }; return; }
    if (at && at < on[id].at) on[id].at = at;
    if (entry?.note) on[id].note = on[id].note ? `${on[id].note}; ${entry.note}` : entry.note;
  };
  // The reading list from the book's reads (the read it speaks of), the others as they are kept.
  const view = readsView(work);
  for (const [id, entry] of Object.entries(isObj(view.lists) ? view.lists : {})) add(id, entry);
  const listed = (view.reads || []).find((r) => isObj(r.listed));
  if (listed) add(LIST_OF_READ[listed.state] || 'read', listed.listed);
  for (const e of work.editions || []) for (const [id, entry] of Object.entries(isObj(e.lists) ? e.lists : {})) add(id, entry);
  if (!on.read && (['planned', 'reading'].includes(listed?.state) || isOpen(view.lists))) {
    const read = byDate(view.reads || []).filter((r) => r.state !== 'abandoned').pop();
    if (read) on.read = { at: `${read.date}T12:00:00.000Z`, again: true };
  }
  return on;
}

/**
 * An id for an edition added to a book: one of its own, not the next number (e2, e3, …), because
 * two devices adding an edition to the same book would both take the same next number, and putting
 * their changes together (merge.js) would make one edition of the two (review of 3.0.1). A book's
 * first edition is e1, and ids given before stay as they are.
 */
export function nextEditionId(work) {
  // An edition in the book's own trash keeps its id: it may be put back, with its reads.
  const used = new Set([...(work.editions || []), ...(work.trash || []).map((x) => x?.edition).filter(Boolean)].map((e) => e.id));
  const random = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID().replace(/-/g, '') : Math.random().toString(36).slice(2) + Date.now().toString(36)).slice(0, 10);
  let id;
  do id = `e${random()}`; while (used.has(id));
  return id;
}

/**
 * The invariants of a stored book (plan 4.2), enforced in place; → the book. A moved field
 * found on the work goes to the main edition, a list found at the wrong level to the right one.
 */
export function settle(work, status) {
  const statuses = statusSet(status);
  work.editions = Array.isArray(work.editions) ? work.editions.filter(isObj) : [];
  if (!work.editions.length) {
    const up = upgrade({ ...work, editions: undefined }, status);
    for (const key of Object.keys(work)) delete work[key];
    return Object.assign(work, up);
  }
  // Unique ids.
  const seen = new Set(), all = new Set(work.editions.map((e) => e.id));
  let n = 1;
  for (const e of work.editions) {
    if (!e.id || seen.has(e.id)) {
      while (all.has(`e${n}`)) n += 1;
      e.id = `e${n}`;
      all.add(e.id);
    }
    seen.add(e.id);
  }
  if (work.main && !editionOf(work, work.main)) delete work.main;
  // Moved fields at the top level belong to the main edition.
  const main = mainEdition(work);
  for (const key of MOVED) {
    if (!Object.hasOwn(work, key)) continue;   // own fields only (a guard may watch the rest: app.js)
    if (!empty(work[key])) main[key] = work[key]; else delete main[key];
    delete work[key];
  }
  // Lists at the level they belong to.
  const own = isObj(work.lists) ? work.lists : {};
  work.lists = {};
  for (const [id, entry] of Object.entries(own)) {
    if (statuses.has(id)) work.lists[id] = entry;
    else (main.lists ||= {})[id] ??= entry;
  }
  for (const e of work.editions) {
    if (!isObj(e.lists)) { delete e.lists; continue; }
    for (const id of Object.keys(e.lists)) {
      if (!statuses.has(id)) continue;
      if (!work.lists[id] || (e.lists[id]?.at && e.lists[id].at < work.lists[id].at)) work.lists[id] = e.lists[id];
      delete e.lists[id];
    }
    if (!Object.keys(e.lists).length) delete e.lists;
  }
  // Every review points at an edition, and carries none itself.
  const fallback = mainEdition(work).id;
  if (Array.isArray(work.reviews)) {
    for (const r of work.reviews) {
      if (!isObj(r)) continue;
      delete r.edition;
      if (!editionOf(work, r.ed)) r.ed = fallback;
    }
  }
  // So does every read that is one (not one only a reading list spoke of), and the book's sentence.
  const planned = Array.isArray(work.reads) && work.reads.some((r) => isObj(r?.listed) && (r.state === 'planned' || r.state === 'reading'));
  if (Array.isArray(work.reads)) {
    ownIds(work.reads);
    oneForTheList(work.reads);
    for (const r of work.reads) {
      if (!isObj(r)) continue;
      if (isObj(r.more)) { delete r.more.edition; if (!Object.keys(r.more).length) delete r.more; }
      const said = r.date || r.review || r.local || POST.some((k) => r[k] != null) || !r.listed;
      if (said && !editionOf(work, r.ed)) r.ed = fallback;
    }
    if (isObj(work.synopsisRef) && !editionOf(work, work.synopsisRef.ed)) work.synopsisRef.ed = fallback;
  }
  // `main` lasts as long as the read it is about is planned or running.
  if (!isOpen(work.lists) && !planned) delete work.main;
  work.v = 2;
  return work;
}

/** No two reads of a book have one id: the first keeps it, a later one gets `-2`, `-3`… */
function ownIds(reads) {
  const all = new Set(reads.filter(isObj).map((r) => r.id)), seen = new Set();
  for (const r of reads) {
    if (!isObj(r) || !r.id) continue;
    const name = r.id;
    for (let n = 2; seen.has(r.id); n += 1) if (!all.has(`${name}-${n}`)) r.id = `${name}-${n}`;
    seen.add(r.id);
    all.add(r.id);
  }
}

/**
 * `book` (in memory, perhaps held by an open form) becomes `row`, keeping its own objects for the
 * editions and reads that stay, by id. Each is handed out once: two rows with one id never become
 * one object, the second written over the first.
 */
export function intoPlace(book, row) {
  const copy = structuredClone(row);
  for (const key of ['editions', 'reads']) {
    if (!Array.isArray(copy[key])) continue;
    const mine = new Map((book[key] || []).filter((x) => x && x.id).map((x) => [x.id, x]));
    copy[key] = copy[key].map((x) => {
      const kept = x && mine.get(x.id);
      if (!kept) return x;
      mine.delete(x.id);
      for (const k of Object.keys(kept)) delete kept[k];
      return Object.assign(kept, x);
    });
  }
  for (const k of Object.keys(book)) delete book[k];
  return Object.assign(book, copy);
}

/**
 * The list of a read that ended (Read, Did not finish) speaks of the latest read of that kind, as toReads
 * makes it: a review added to a book read once, not when (its day, words), is that read, not a reread.
 * The entry goes to the latest one (with the day it started where that one has none), and a read that
 * only the entry spoke of goes with it.
 */
/** A start day after the day a read ended is not that read's. */
const after = (started, date) => !!date && typeof date === 'string' && started.slice(0, 10) > date.slice(0, 10);

function oneForTheList(reads) {
  const listed = reads.find((r) => isObj(r?.listed));
  if (!listed || (listed.state !== 'finished' && listed.state !== 'abandoned')) return;
  const latest = reads.filter((r) => isObj(r) && r.state === listed.state)
    .sort((a, b) => (String(a.date || '') < String(b.date || '') ? -1 : String(a.date || '') > String(b.date || '') ? 1 : 0)).at(-1);
  if (latest === listed) return;
  const entry = listed.listed;
  if (typeof entry.started === 'string' && after(entry.started, latest.date)) return;   // a reread of its own (toReads)
  delete listed.listed;
  if (listed.started && listed.started === entry.started) delete listed.started;   // the day was the entry's
  latest.listed = entry;
  if (!latest.started && typeof entry.started === 'string' && entry.started && !after(entry.started, latest.date)) latest.started = entry.started;
  const says = listed.date || listed.review || listed.local || listed.sentence || listed.started || listed.progress
    || isObj(listed.more) || listed.absent || POST.some((k) => listed[k] != null);
  if (!says) reads.splice(reads.indexOf(listed), 1);
}

/**
 * An old record (one edition's facts at the top level, each read carrying its edition) as a
 * new one (plan 6.4). Deterministic, because a device and the server each upgrade the same
 * record and reviews point at editions by id. Returns a new object; `versionOf` is left for
 * the server to merge.
 */
export function upgrade(book, status) {
  if (Array.isArray(book.editions) && book.editions.length) return settle(clone(book), status);
  const statuses = statusSet(status);
  const own = factsOf(book);
  const work = {};
  for (const [key, value] of Object.entries(book)) if (!MOVED.includes(key) && key !== 'editions') work[key] = clone(value);
  const editions = [];
  const made = new Map();
  const make = (facts) => { const e = { id: `e${editions.length + 1}`, ...facts }; editions.push(e); return e; };

  // 2. Each read's edition, once per edition.
  const reviews = Array.isArray(book.reviews) ? book.reviews.map((r) => {
    if (!isObj(r)) return clone(r);
    const { edition, ...rest } = clone(r);
    const facts = factsOf(edition);
    if (!Object.keys(facts).length) return rest;
    const key = identity(facts);
    let e = made.get(key);
    if (!e) made.set(key, e = make(facts));
    else for (const [k, v] of Object.entries(facts)) if (!(k in e)) e[k] = v;
    return { ...rest, ed: e.id };
  }) : null;
  if (reviews) work.reviews = reviews;

  // 3. The book's own facts.
  let home;
  const reads = byDate(reviews || []);
  if (!editions.length) home = make(own);
  else if (book.boekenState) {
    if (isOpen(book.lists) && reads.length) {
      // Another read planned or running: the facts are those of the edition of that read.
      home = made.get(identity(own));
      if (home) { for (const [k, v] of Object.entries(own)) if (!(k in home)) home[k] = v; }
      else home = make(own);
    } else {
      // The facts came from the booklog, which has them per read; only what was changed here
      // and not published yet (what differs from boekenState) is the app's own.
      home = editions.find((e) => e.id === reads.at(-1)?.ed) || editions[0];
      const state = isObj(book.boekenState) ? book.boekenState : {};
      for (const key of TRACKED[state.tracks] || TRACKED[1]) {
        const now = key === 'people' ? tidyPeople(own.people) : own[key];
        const was = state[key];
        if (JSON.stringify(empty(now) ? null : now) === JSON.stringify(empty(was) ? null : was)) continue;
        for (const k of key === 'cover' ? COVER : [key]) { if (k in own) home[k] = clone(own[k]); else delete home[k]; }
      }
      for (const k of ['thumb', 'coverFull', 'coverRatio']) if (!(k in home) && k in own) home[k] = own[k];
    }
  } else {
    // Only in the app: the book's facts are the truth. A read's edition of the same format and
    // ISBN is a stale copy of them.
    home = editions.find((e) => (e.format || '') === (own.format || '') && (e.isbn || '') === (own.isbn || ''));
    if (home) { for (const k of MOVED) delete home[k]; Object.assign(home, own); }
    else home = make(own);
  }

  // 4. A read that doesn't say which edition was of the book's own.
  if (reviews) for (const r of reviews) if (isObj(r) && !r.ed) r.ed = home.id;

  // 5. Reading status is the book's; every other list is of the copy the book stood for.
  const lists = isObj(book.lists) ? book.lists : { library: { at: book.added } };
  work.lists = {};
  for (const [id, entry] of Object.entries(lists)) {
    if (statuses.has(id)) work.lists[id] = clone(entry);
    else (home.lists ||= {})[id] = clone(entry);
  }
  if (book.added) for (const e of editions) e.added = book.added;
  work.editions = editions;
  // 6. `main` while a read of it is planned or running.
  if (isOpen(work.lists)) work.main = home.id; else delete work.main;
  delete work.v;
  work.v = 2;
  return settle(work, status);
}

/** `book` itself, made to hold what `other` holds (the same object: what the app holds of it stays right). */
function replaceWith(book, other) {
  for (const key of Object.keys(book)) delete book[key];
  return Object.assign(book, other);
}

/** What a copy can be marked (places.js): it can go, or is gone. */
const MARKS = ['go', 'gone'];

/** A flat proposal (from a lookup, the assistant, a form) as a new book with one edition. */
export function newWork(flat, status) {
  const statuses = statusSet(status);
  const work = {}, edition = { id: 'e1', ...factsOf(flat) };
  for (const [key, value] of Object.entries(flat)) if (!MOVED.includes(key) && key !== 'lists' && key !== 'have') work[key] = clone(value);
  if (MARKS.includes(flat.have)) edition.have = flat.have;
  work.lists = {};
  for (const [id, entry] of Object.entries(isObj(flat.lists) ? flat.lists : {})) {
    if (statuses.has(id)) work.lists[id] = entry; else (edition.lists ||= {})[id] = entry;
  }
  if (work.added) edition.added = work.added;
  work.editions = [edition];
  work.v = 2;
  return work;
}

/**
 * A flat proposal as another edition of `work`, on the lists of where a copy is that it names.
 * Its reading-status lists are left to the caller. → the new edition (the work is changed).
 */
export function addEdition(work, flat, { status, added } = {}) {
  const edition = fillEdition(work, { id: nextEditionId(work) }, flat, { status });
  if (added) edition.added = added;
  work.editions.push(edition);
  return edition;
}

/**
 * What was found (`flat`) written into `edition` of `work`: the facts it doesn't say yet (a cover
 * only where it has none), its own title where it differs from the book's, and the lists of where
 * a copy is that it names (on top of those the edition is on). → the edition.
 */
export function fillEdition(work, edition, flat, { status } = {}) {
  const statuses = statusSet(status);
  const covered = COVER.some((key) => !empty(edition[key]));
  for (const [key, value] of Object.entries(factsOf(flat))) {
    if (empty(edition[key]) && !(covered && COVER.includes(key))) edition[key] = value;
  }
  if (!edition.title && !empty(flat.title) && fold(flat.title) !== fold(work.title)) edition.title = String(flat.title);
  for (const [id, entry] of Object.entries(isObj(flat.lists) ? flat.lists : {})) if (!statuses.has(id)) (edition.lists ||= {})[id] ??= entry;
  if (MARKS.includes(flat.have)) edition.have = flat.have;
  return edition;
}

/** Where edition `e` is, as chosen in a form: `on` ({listId: {at, note}}), a note without loose spaces, a day for a list it is new on. On none, it says nothing. */
export function setPlaces(e, on, now = new Date().toISOString()) {
  const lists = Object.fromEntries(Object.entries(on || {}).map(([id, entry]) => {
    const note = String(entry.note || '').replace(/\s+/g, ' ').trim();
    return [id, { at: entry.at || now, ...(note && { note }) }];
  }));
  if (Object.keys(lists).length) e.lists = lists; else delete e.lists;
  return e;
}

/**
 * `found` (a book as a lookup or the assistant has it) in the format said for it, where it says none
 * itself: an audiobook has a length and no pages, the others pages and no length.
 */
export function withFormat(found, format) {
  if (found.format || !format) return found;
  const out = { ...found, format };
  delete out[format === 'audiobook' ? 'pages' : 'duration'];
  return out;
}

/**
 * An edition of `format` that no scan or catalogue has said the ISBN of (one added as "the
 * paperback, bought", or by hand): the copy found in that format fills it in instead of being
 * added beside it. Not one with a title of its own (a translation), nor one that is gone. → the edition, or undefined.
 */
export function blankEdition(work, format) {
  if (empty(format)) return undefined;
  return (work.editions || []).find((e) => e.format === format && !e.title && empty(e.isbn) && empty(e.asin) && e.have !== 'gone');
}

/**
 * The edition a list of where a copy is goes on, when `shown` is the one in view: that one,
 * unless it is an e-book or audiobook and the book has a paper copy (a shelf holds paper).
 */
export function placeEdition(work, shown) {
  if (!['ebook', 'audiobook'].includes(shown?.format)) return shown;
  return (work.editions || []).find((e) => e.format === 'paper') || shown;
}

/** A title without what is in brackets ("Wit'ch Fire (Banned & the Banished)", "Dune (Dune #1)"). */
const bare = (title) => String(title || '').replace(/\s*[([{][^)\]}]*[)\]}]\s*/g, ' ');
/** A title as it is compared: folded, and without what follows a colon or a dash (the subtitle). */
const mainTitle = (title) => fold(bare(title).split(/\s*[:—–]\s*|\s+-\s+/)[0]);
/** Whether two titles are one book's: the same, or one is the other without its subtitle or
 *  what is in brackets. Two subtitles of one title ("Dune: Messiah", "Dune: Children") aren't. */
export function sameTitle(a, b) {
  const fa = fold(bare(a)) || fold(a), fb = fold(bare(b)) || fold(b);
  if (!fa || !fb) return false;
  return fa === fb || mainTitle(a) === fb || fa === mainTitle(b);
}
/**
 * How alike two titles look, 0 to 1: the letter pairs they share (Dice), without spaces and
 * what is in brackets, with or without the subtitle, whichever is closer. "Witch Fire" and
 * "Wit'ch Fire" are 1; "Wit'ch Fire" and "Wit'ch Storm" under 0.5.
 */
export function titleLikeness(a, b) {
  const pairs = (s) => { const out = new Map(); for (let i = 0; i < s.length - 1; i++) { const p = s.slice(i, i + 2); out.set(p, (out.get(p) || 0) + 1); } return out; };
  const dice = (x, y) => {
    x = x.replace(/ /g, ''); y = y.replace(/ /g, '');
    if (!x || !y) return 0;
    if (x === y) return 1;
    const px = pairs(x), py = pairs(y);
    let common = 0;
    for (const [p, n] of px) common += Math.min(n, py.get(p) || 0);
    return (2 * common) / (Math.max(1, x.length - 1) + Math.max(1, y.length - 1));
  };
  const ways = (s) => [fold(bare(s)) || fold(s), mainTitle(s)];
  // Different numbers in them ("De Kiekeboes 12", "13") are different books, however alike.
  const digits = (s) => (fold(bare(s)).match(/\d+/g) || []).map(Number).join(' ');
  if (digits(a) !== digits(b)) return 0;
  return Math.max(...ways(a).flatMap((x) => ways(b).map((y) => dice(x, y))));
}
/** An edition's own title is dropped where it is the book's (it says nothing then). */
function tidyTitles(work) {
  for (const e of work.editions || []) if (e.title && fold(e.title) === fold(work.title)) delete e.title;
}
const firstWriter = (author) => fold(String(author || '').split(',')[0]);
const number = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  een: 1, twee: 2, drie: 3, vier: 4, vijf: 5, zes: 6, zeven: 7, acht: 8, negen: 9, tien: 10 };
const ROMAN = { i: 1, v: 5, x: 10 };
const VOLUME = new RegExp(`\\b(?:vol|volume|deel|dl|band|bd|tome|tomo|book|boek|part)\\s+(\\d+|[ivx]+|${Object.keys(WORDS).join('|')})\\b`);
/** The volume a title says it is ("History of the Art of War, Volume II", "Vol. 4", "Deel 3", "Book One"), or null. */
export function volumeOf(title) {
  const said = fold(title).match(VOLUME)?.[1];
  if (!said) return null;
  if (/^\d+$/.test(said)) return Number(said);
  if (WORDS[said]) return WORDS[said];
  if (!/^x{0,3}(ix|iv|v?i{0,3})$/.test(said)) return null;
  let n = 0;
  for (let i = 0; i < said.length; i++) n += ROMAN[said[i]] < (ROMAN[said[i + 1]] || 0) ? -ROMAN[said[i]] : ROMAN[said[i]];
  return n || null;
}
/** Where a book stands in its series or set: its series number, else the volume its title says. */
const placeOf = (b, title = b.title) => number(b.seriesNumber) ?? volumeOf(title);
/** Two places that both say something and differ: two volumes, never one book. */
const otherVolume = (n, m) => n != null && m != null && n !== m;

/**
 * The book on the shelf that `candidate` (a flat proposal) is another edition of, or undefined:
 * the same Open Library work, or the same title by the same first writer, unless both say where
 * they stand in a series (or which volume they are) and that differs: Open Library has works
 * that hold every volume of a set. Two different olids are two books, even with one title:
 * catalogues give the volumes of a set a bare title of the set. Open Library's duplicate works
 * then stay apart, to be combined (twins still finds them). Translations are never found this way.
 */
export function findWork(candidate, books) {
  const olid = String(candidate.olid || '');
  const n = placeOf(candidate);
  const byOlid = olid && books.find((b) => b.olid && b.olid === olid && !otherVolume(n, placeOf(b)));
  if (byOlid) return byOlid;
  const writer = firstWriter(candidate.author);
  if (!writer || !fold(candidate.title)) return undefined;
  return books.find((b) => {
    if (firstWriter(b.author) !== writer || (olid && b.olid && b.olid !== olid)) return false;
    return [b.title, ...(b.editions || []).map((e) => e.title)].some((title) => title && sameTitle(title, candidate.title)
      && !otherVolume(n, placeOf(b, title)));
  });
}

/** Whether `a` and `b` were said to be two books (`apart`: the ids of the books a book is not). */
export const keptApart = (a, b) => (a.apart || []).includes(b.id) || (b.apart || []).includes(a.id);

/** `a` and `b` are two books, not one: each says so of the other (in place). */
export function setApart(a, b) {
  if (!a?.id || !b?.id || a.id === b.id) return;
  for (const [x, y] of [[a, b], [b, a]]) if (!(x.apart || []).includes(y.id)) x.apart = [...(x.apart || []), y.id];
}

/** Two titles that each say a number, and not the same ones. */
const otherNumbers = (a, b) => {
  const said = (s) => (fold(s).match(/\d+/g) || []).map(Number).join(' ');
  return !!said(a) && !!said(b) && said(a) !== said(b);
};

/**
 * The copies you have of `book`, or had: [{edition, format, lists, have}]. An e-book or an audiobook is one by
 * itself; a paper copy, and one whose format isn't said, where something says so: a list of where it is, or
 * that it can go or is gone. One nothing says that of (a book on To read, one read long ago) is no copy: it
 * isn't known.
 * `format(edition)`: its format; `isStatus(id)`: whether a list is a reading status, which says nothing of a copy.
 */
export function copiesOf(book, { format, isStatus }) {
  return (book.editions || []).flatMap((edition) => {
    const kind = format(edition), lists = Object.keys(edition.lists || {}).filter((id) => !isStatus(id));
    const have = kind === 'paper' && ['go', 'gone'].includes(edition.have) ? edition.have : 'keep';
    const known = ['ebook', 'audiobook'].includes(kind) || lists.length > 0 || have !== 'keep';
    return known ? [{ edition, format: kind, lists, have }] : [];
  });
}

/** The books that `book` may be the same book as (twins), the ones it was said not to be left out. */
export function twinsOf(book, books) {
  return books.filter((b) => b !== book && twins([b, book]).size > 0);
}

/**
 * Books that may be the same book as another on the shelf (the same olid, or title and first
 * writer; the title it was first published under counts too, for a translation held as a book of its
 * own), unless the two were said to be two books (setApart). → Set of ids
 */
export function twins(books) {
  const out = new Set();
  const index = new Map();
  const put = (key, b) => { if (key) (index.get(key) || index.set(key, []).get(key)).push(b); };
  const titles = (b) => [b.title, ...(b.editions || []).map((e) => e.title)].filter(Boolean);
  // Each book under its olid and under each of its titles, whole; then each title is looked up
  // whole and without its subtitle (one may be the other with a subtitle after it).
  for (const b of books) {
    put(b.olid && `olid:${b.olid}`, b);
    const writer = firstWriter(b.author);
    if (writer) for (const title of titles(b)) put(fold(title) && `t:${fold(title)}|${writer}`, b);
    if (writer) put(fold(b.originalTitle) && `o:${fold(b.originalTitle)}|${writer}`, b);
  }
  const pair = (a, b) => {
    if (a === b || otherVolume(placeOf(a), placeOf(b)) || keptApart(a, b)) return;
    out.add(a.id); out.add(b.id);
  };
  for (const b of books) {
    for (const other of index.get(b.olid && `olid:${b.olid}`) || []) pair(b, other);
    const writer = firstWriter(b.author);
    if (!writer) continue;
    for (const title of titles(b)) for (const key of new Set([fold(title), mainTitle(title)])) for (const other of index.get(key && `t:${key}|${writer}`) || []) pair(b, other);
    // A translation and what it is of, or two translations of one book: by the original title. Never by one
    // that folds to nothing (三体), nor where the titles say other numbers ("Saga (1-3)", "Saga (4-6)").
    const original = fold(b.originalTitle);
    if (original) for (const other of [...(index.get(`t:${original}|${writer}`) || []), ...(index.get(`o:${original}|${writer}`) || [])]) if (!otherNumbers(b.title, other.title)) pair(b, other);
  }
  return out;
}

const PROGRESS = ['pagesRead', 'durationLeft', 'percentRead', 'progressUnit'];

/**
 * `book` in the series `name`, or in none (''). The number and the label go with the series: those of the one taken
 * off, or left of one before, are not the next one's. Another name for the series it is in leaves them.
 */
export function setSeries(book, name) {
  if (!name || empty(book.series)) {
    if (!empty(book.seriesNumber)) book.seriesNumber = null;
    if (!empty(book.seriesLabel)) book.seriesLabel = '';
  }
  book.series = name;
}

/**
 * The place in a series of `from`, on `work` (in place) where it says none itself, or `over` what it says. The number
 * sorts the book and the label is shown instead of it ("4/5"): the two come from one book, never one of each. A label
 * of the same number does come along. A number left of no series goes when the series comes. As works.py series_from.
 */
export function seriesFrom(work, from, { over = false } = {}) {
  const says = (b) => !empty(b.seriesNumber) || !empty(b.seriesLabel);
  const newly = empty(work.series) && !empty(from.series);
  if (!empty(from.series) && (over || newly)) work.series = clone(from.series);
  const n = number(work.seriesNumber);   // null where it says none, which is not number 0
  if (!newly && n != null && n === number(from.seriesNumber)) {
    if (!empty(from.seriesLabel) && (over || empty(work.seriesLabel))) work.seriesLabel = clone(from.seriesLabel);
  } else if (newly || (says(from) && (over || !says(work)))) {
    for (const key of ['seriesNumber', 'seriesLabel']) if (empty(from[key])) delete work[key]; else work[key] = clone(from[key]);
  }
  return work;
}

/**
 * `absorbed`'s editions and reads in `survivor` (both changed in place; → survivor). The
 * reading status of the absorbed book wins when a read of it is planned or running and none of
 * the survivor is; its edition is then the one being read.
 *
 * Two books with different titles (a translation): each edition keeps the title of the book it
 * came from, and the combined book goes by the survivor's title, or with `title: 'theirs'` by the
 * absorbed book's (with its place in a series).
 */
export function combine(survivor, absorbed, { title = 'mine' } = {}) {
  // Books kept as reads (3.13.0) are put together as kept before, which this is the rule of, and
  // made reads again: two books' reads, lists and sentences rearranged exactly as they always were.
  if (Array.isArray(survivor.reads) || Array.isArray(absorbed.reads)) {
    const kept = asKept(survivor);
    combine(kept, asKept(absorbed), { title });
    return replaceWith(survivor, toReads(kept));
  }
  const ids = new Map();
  const differ = !!absorbed.title && !sameTitle(survivor.title, absorbed.title);
  if (differ && title === 'theirs') {
    for (const e of survivor.editions) if (!e.title) e.title = survivor.title;
    survivor.title = absorbed.title;
    if (!empty(absorbed.olid)) survivor.olid = clone(absorbed.olid);
    seriesFrom(survivor, absorbed, { over: true });
  }
  for (const e of absorbed.editions || []) {
    const copy = clone(e);
    copy.id = editionOf(survivor, e.id) || [...ids.values()].includes(e.id) ? nextEditionId(survivor) : e.id;
    if (differ && !copy.title) copy.title = absorbed.title;
    ids.set(e.id, copy.id);
    survivor.editions.push(copy);
  }
  tidyTitles(survivor);
  for (const r of absorbed.reviews || []) {
    if (!isObj(r)) continue;
    (survivor.reviews ||= []).push({ ...clone(r), ed: ids.get(r.ed) || mainEdition(survivor).id });
  }
  const theirs = isObj(absorbed.lists) ? absorbed.lists : {};
  const mine = isObj(survivor.lists) ? survivor.lists : {};
  if ((isOpen(theirs) && !isOpen(mine)) || (!Object.keys(mine).length && Object.keys(theirs).length)) {
    survivor.lists = clone(theirs);
    const main = mainEdition(absorbed);
    if (isOpen(theirs) && main) survivor.main = ids.get(main.id);
    for (const key of PROGRESS) { if (key in absorbed) survivor[key] = clone(absorbed[key]); else delete survivor[key]; }
  }
  seriesFrom(survivor, absorbed);
  for (const key of ['olid', 'issues', 'originalLanguage', 'originalTitle']) if (empty(survivor[key]) && !empty(absorbed[key])) survivor[key] = clone(absorbed[key]);
  for (const key of ['categories', 'tags']) {
    const all = [...(survivor[key] || []), ...(absorbed[key] || [])];
    const seen = new Set();
    if (all.length) survivor[key] = all.filter((v) => !seen.has(fold(v)) && seen.add(fold(v)));
  }
  if (absorbed.dropReads?.length) survivor.dropReads = [...new Set([...(survivor.dropReads || []), ...absorbed.dropReads])];
  // What either was said not to be, the combined book is not either (but it is itself).
  const apart = [...new Set([...(survivor.apart || []), ...(absorbed.apart || [])])].filter((id) => id !== survivor.id && id !== absorbed.id);
  if (apart.length) survivor.apart = apart; else delete survivor.apart;
  return survivor;
}

/**
 * Edition `edId` of `work`, with its reads, as a book of its own (`id`, `added`). → {work, piece}
 * (work changed in place). A read of it that was planned or running goes along with it.
 */
export function split(work, edId, { id, added, status } = {}) {
  // As combine: books kept as reads are split as kept before, and made reads again.
  if (Array.isArray(work.reads)) {
    const kept = asKept(work);
    const { piece } = split(kept, edId, { id, added, status });
    return { work: replaceWith(work, toReads(kept)), piece: toReads(piece) };
  }
  const edition = editionOf(work, edId);
  const reading = isOpen(work.lists) && mainEdition(work) === edition;
  const piece = { id, added };
  for (const key of ['title', 'author', 'series', 'seriesNumber', 'seriesLabel', 'categories', 'tags', 'olid']) if (!empty(work[key])) piece[key] = clone(work[key]);
  if (edition.title) { piece.title = edition.title; }
  const mine = (work.reviews || []).filter((r) => isObj(r) && r.ed === edId);
  work.reviews = (work.reviews || []).filter((r) => !mine.includes(r));
  if (!work.reviews.length) delete work.reviews;
  work.editions = work.editions.filter((e) => e !== edition);
  const moved = { ...clone(edition), id: 'e1' };
  delete moved.title;
  piece.editions = [moved];
  if (mine.length) piece.reviews = mine.map((r) => ({ ...clone(r), ed: 'e1' }));
  const rated = byDate(piece.reviews || []).filter((r) => r.rating != null).pop();
  if (rated) piece.rating = rated.rating;
  piece.lists = {};
  if (reading) {
    piece.lists = clone(work.lists);
    piece.main = 'e1';
    for (const key of PROGRESS) if (key in work) { piece[key] = work[key]; delete work[key]; }
    work.lists = {};
    delete work.main;
  }
  const done = (w) => byDate(w.reviews || []).filter((r) => !r.dnf).pop();
  for (const w of [work, piece]) {
    if (!Object.keys(w.lists).length && done(w)) w.lists = { read: { at: `${done(w).date}T12:00:00.000Z` } };
  }
  const rest = byDate(work.reviews || []).filter((r) => r.rating != null).pop();
  if (rest) work.rating = rest.rating; else delete work.rating;
  // What is left goes by its editions' own title when they all have the same one (the
  // translation that was split off took the book's title along).
  const left = new Set(work.editions.map((e) => e.title || ''));
  if (left.size === 1 && [...left][0]) work.title = [...left][0];
  tidyTitles(work);
  piece.v = 2;
  settle(work, status);
  settle(piece, status);
  return { work, piece };
}

/**
 * A book as the old shape had it (for showing and exporting): the edition's facts at the top
 * level, `lists` as the union. Never stored.
 */
export function flatView(work, edition = mainEdition(work)) {
  const out = { ...work, ...factsOf(edition || {}) };
  delete out.editions;
  if (edition?.title) out.title = edition.title;
  if (edition?.have) out.have = edition.have;   // whether that copy is still here (app.js: haveOf)
  return out;
}

/* ───────────────────────── Reading records (3.0, stage 1) ─────────────────────────

   docs/plans/reading-records-plan.md. Today a book's `reviews` stand for finished reads, given-up
   ones, a review begun while reading, the book's one sentence and the text of a to-read or
   reading post, and which read is open is said by the book's reading lists. In 3.0 a book has
   `reads`, each with a `state` (planned, reading, finished, abandoned), its edition, dates,
   progress, its post on the booklog and an optional `review` ({text, rating, draft}), and the
   sentence is the book's `synopsis`. `toReads` gives that shape of a book as it is kept now,
   `fromReads` the way back (for the booklog's import and publishing, old exports, old copies),
   and fromReads(toReads(book)) is the book again: tested on tests/fixtures/reads/ and on whole
   shelves (manage.py check_reads). Nothing uses them yet. works.py has the same. */
export const READ_STATES = ['planned', 'reading', 'finished', 'abandoned'];
const LIST_OF_STATE = { planned: 'to-read', reading: 'reading', finished: 'read', abandoned: 'abandoned' };
const STATE_OF_LIST = { 'to-read': 'planned', reading: 'reading', read: 'finished', abandoned: 'abandoned' };
// PROGRESS (above): what a book says of the read in progress; it belongs to that read.
/** What a read has from its post on the booklog. */
const POST = ['boeken', 'url', 'sum'];
const textOf = (r) => String(r?.text ?? '');
const hasWords = (r) => textOf(r).trim() !== '';

/** A book as kept now → the same book with `reads` and `synopsis` (a new object; `book` is left as it is). */
// What a review has that a read holds; anything else on a review is kept on the read as `more`.
const REVIEW_KEYS = new Set(['id', 'ed', 'date', 'rating', 'text', 'dnf', 'begun', 'boeken', 'url', 'sum', 'local', 'started', 'read']);

/**
 * The id of a read only a reading list speaks of, where its entry doesn't say it: `<book>-open`, or
 * `<book>-<list>` for one that ended; `-2`, `-3`… behind it where a review has that id (a read
 * finished keeps the `<book>-open` it began with). The same each time: both ways count on it.
 */
const guessedId = (book, list, reviews) => {
  const taken = new Set(reviews.filter(isObj).map((r) => r.id));
  const name = `${book.id}-${list === 'reading' || list === 'to-read' ? 'open' : list}`;
  let id = name;
  for (let n = 2; taken.has(id); n += 1) id = `${name}-${n}`;
  return id;
};

/**
 * The read of those that ended (`reads`, of one state) a list entry speaks of, where the entry doesn't
 * say which: the latest. Not where the entry began after that one ended: a reread, ended without a
 * day (3.15.2), → undefined.
 */
const latestEnded = (reads, entry) => {
  const latest = [...reads].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).at(-1);
  return latest && typeof entry?.started === 'string' && after(entry.started, latest.date) ? undefined : latest;
};

export function toReads(book) {
  const out = clone(book);
  const reviews = Array.isArray(out.reviews) ? out.reviews.filter(isObj) : [];
  const lists = isObj(out.lists) ? out.lists : {};
  const status = ['reading', 'to-read', 'read', 'abandoned'].find((id) => lists[id]);
  const open = status === 'reading' || status === 'to-read';
  const reads = [];
  // The read the list's entry alone speaks of: by the id the entry says (fromReads), if no other has it.
  const spokenOf = () => {
    const id = lists[status]?.read;
    return typeof id === 'string' && id && !reviews.some((r) => r.id === id) ? id : guessedId(out, status, reviews);
  };
  let synopsis = '', openRead = null;
  const post = (r) => Object.fromEntries(POST.filter((k) => r[k] != null).map((k) => [k, r[k]]));
  const opinion = (r, draft) => (hasWords(r) || r.rating != null ? { ...('text' in r && { text: textOf(r) }), rating: r.rating ?? null, ...(draft && { draft: true }) } : null);
  const make = (r, state, draft = false) => {
    const read = { id: r.id, ...(r.ed != null && { ed: r.ed }), state, ...(r.started && { started: r.started }), date: r.date || '', ...post(r), ...(r.local && { local: true }) };
    const review = opinion(r, draft);
    if (review) read.review = review;
    // What the review has that a read doesn't know (a v1 review's edition), and which of its text
    // and rating it didn't have at all: kept, so the way back gives it exactly as it was.
    const more = Object.keys(r).filter((k) => !REVIEW_KEYS.has(k));
    if (more.length) read.more = Object.fromEntries(more.map((k) => [k, clone(r[k])]));
    const absent = ['text', 'rating'].filter((k) => !(k in r));
    if (absent.length) read.absent = absent;
    return read;
  };
  // The review begun while reading is the open read's, even where the sentence (with the open read's
  // post) comes before it among the reviews (outside review of 3.7.0, 2.1).
  const draft = open ? reviews.find((r) => !r.date && r.begun) : null;
  for (const r of reviews) {
    if (r.date) { reads.push(make(r, r.dnf ? 'abandoned' : 'finished')); continue; }
    if (r.begun) {
      // A review begun while reading: the open read's draft (the open read is this one).
      if (r === draft) { openRead = make(r, STATE_OF_LIST[status], true); reads.push(openRead); } else reads.push(make(r, 'finished', true));
      continue;
    }
    if (hasWords(r) && r.rating == null && !synopsis && !r.local && !r.read) {
      // The book's sentence. Its post, if it has one, is the open read's (a to-read or reading post);
      // else the review it was keeps its id and edition for the way back (synopsisRef).
      synopsis = textOf(r);
      if (POST.some((k) => r[k] != null) && open && !openRead && !draft) {
        openRead = { ...make({ ...r, text: '', rating: null }, STATE_OF_LIST[status]), sentence: true };
        reads.push(openRead);
      } else out.synopsisRef = { id: r.id, ...(r.ed != null && { ed: r.ed }), at: reviews.indexOf(r), ...post(r) };
      continue;
    }
    // Words with a rating, or a second undated text: an opinion without a date.
    reads.push(make(r, r.dnf ? 'abandoned' : 'finished'));
  }
  // The read the reading lists speak of: the open one, else the latest finished or given up.
  if (open && !openRead) { openRead = { id: spokenOf(), ...(out.main && { ed: out.main }), state: STATE_OF_LIST[status], date: '' }; reads.push(openRead); }
  let current = openRead;
  if (!current && status) {
    const ended = reads.filter((r) => r.state === STATE_OF_LIST[status]), says = lists[status]?.read;
    current = latestEnded(ended, lists[status]);
    // The read the entry names, where no day says it is another: one of these, or one it alone speaks of.
    if (!current?.date && says) current = ended.find((r) => r.id === says);
    current ||= (reads.push({ id: spokenOf(), state: STATE_OF_LIST[status], date: '' }), reads.at(-1));
  }
  if (current) {
    current.listed = clone(lists[status]);
    if (isObj(current.listed)) delete current.listed.read;   // the read's id, said for the way back
    delete lists[status];
    // A read finished without a review keeps the day it started on its list entry (app.js finishRead).
    // Never a day after the read ended: that one began later, a read the entry alone speaks of (3.15.2).
    if (!current.started && typeof current.listed?.started === 'string' && current.listed.started && !after(current.listed.started, current.date)) current.started = current.listed.started;
  }
  // The day a read began: when it went to Reading (the booklog's reading post has it too), unless the
  // entry says it isn't known (`started: ''`, reading.js setStartDay).
  if (openRead?.state === 'reading' && !openRead.started && openRead.listed?.started !== '' && typeof openRead.listed?.at === 'string') openRead.started = openRead.listed.at.slice(0, 10);
  if (openRead) {
    const progress = Object.fromEntries(PROGRESS.filter((k) => out[k] != null).map((k) => [k, out[k]]));
    if (Object.keys(progress).length) openRead.progress = progress;
    for (const k of PROGRESS) delete out[k];
  }
  // An empty list of reviews stays one, so the way back gives the book exactly as it was.
  if (!(Array.isArray(out.reviews) && !out.reviews.length)) delete out.reviews;
  out.reads = reads;
  if (synopsis) out.synopsis = synopsis;
  return out;
}

/** A book with `reads` and `synopsis` → as kept now: `reviews`, the reading lists, the progress. */
export function fromReads(book) {
  const out = clone(book);
  const reads = Array.isArray(out.reads) ? out.reads.filter(isObj) : [];
  const reviews = [], spoken = [], said = [];
  let synopsisSaid = false, sentence = null;
  for (const read of reads) {
    if (read.listed) {
      if (!isObj(out.lists)) out.lists = {};   // only where a read was on one: a deleted book's {} stays {}
      out.lists[LIST_OF_STATE[read.state] || 'read'] = clone(read.listed);
    }
    if (read.progress) Object.assign(out, clone(read.progress));
    const hasPost = POST.some((k) => read[k] != null);
    // A read without a date, a review or a post that a reading list speaks of is that list's alone, no
    // review; one no list speaks of is a read all the same (given up, when not known: reading.js).
    if (!read.date && !read.review && !hasPost && !read.local && read.listed) { spoken.push(read); continue; }
    const r = { id: read.id, ...(read.ed != null && { ed: read.ed }), date: read.date || '',
      rating: read.review?.rating ?? null, ...(!read.review || 'text' in read.review ? { text: read.review ? textOf(read.review) : '' } : {}) };
    if (read.sentence || (!read.review && !read.date && hasPost && (read.state === 'planned' || read.state === 'reading'))) {
      r.text = out.synopsis || '';   // an open post's text is the book's sentence
      synopsisSaid = true;
      sentence = r;
    }
    for (const k of POST) if (read[k] != null) r[k] = read[k];
    if (read.state === 'abandoned') r.dnf = true;
    if (read.review?.draft) r.begun = true;
    if (read.local) r.local = true;
    // The day it started, on the review where its list entry doesn't say it.
    const listed = isObj(read.listed) ? read.listed : {};
    const fromList = listed.started === read.started || (read.state === 'reading' && !listed.started && typeof listed.at === 'string' && listed.at.slice(0, 10) === read.started);
    if (read.started && !fromList) r.started = read.started;
    if (r !== sentence) said.push(read);
    if (isObj(read.more)) Object.assign(r, clone(read.more));
    for (const k of Array.isArray(read.absent) ? read.absent : []) delete r[k];
    reviews.push(r);
  }
  if (out.synopsis && !synopsisSaid) {
    const ref = isObj(out.synopsisRef) ? out.synopsisRef : { id: `${out.id}-sentence`, ...(out.main && { ed: out.main }) };
    const said = { id: ref.id, ...(ref.ed != null && { ed: ref.ed }), date: '', rating: null, text: out.synopsis };
    for (const k of POST) if (ref[k] != null) said[k] = ref[k];   // its post, where the open read was a draft
    reviews.splice(Number.isInteger(ref.at) ? Math.min(ref.at, reviews.length) : reviews.length, 0, said);
    sentence = said;
  }
  // The entry says which read it speaks of, where toReads would take it for another or name it anew: a
  // reread keeps its id.
  for (const read of reads.filter((r) => isObj(r.listed) && r.id)) {
    const list = LIST_OF_STATE[read.state] || 'read', ended = list === 'read' || list === 'abandoned';
    if (!spoken.includes(read) && !ended) continue;   // words begun, or the sentence's post: known by themselves
    const guess = (ended && latestEnded(said.filter((r) => r.state === read.state), read.listed)?.id) || guessedId(out, list, reviews);
    if (read.id !== guess && !(spoken.includes(read) && reviews.some((r) => r.id === read.id))) out.lists[list].read = read.id;
  }
  markReads(reviews, sentence);
  delete out.reads;
  delete out.synopsis;
  delete out.synopsisRef;
  if (reviews.length || Array.isArray(book.reviews)) out.reviews = reviews;
  return out;
}

/**
 * Words with no day and no rating are, in this shape, what the book's sentence is: toReads takes the
 * first such review for it. A read finished with words and nothing else (since 3.13.0: Add review
 * with no day) is marked a read (`read: true`) wherever toReads would take it for the sentence,
 * before the sentence or with none; one after it needs no mark (a second such text is a read), so
 * every book kept before 3.13.0 comes back as it was. `sentence`: the review that is the sentence.
 */
export function markReads(reviews, sentence) {
  for (const r of reviews) {
    if (r === sentence) return reviews;
    if (!r.date && !r.begun && hasWords(r) && r.rating == null && !r.local) r.read = true;
  }
  return reviews;
}

/** A book as sync carries it from 3.0 (schema 4): with its reads. One that has them already is left as it is. */
export const asReads = (book) => (isObj(book) && !('reads' in book) ? toReads(book) : book);
/** A book with reads as the app keeps it: reviews and reading lists. One without reads is left as it is. */
export const asKept = (book) => (isObj(book) && 'reads' in book ? fromReads(book) : book);

/*
 * A book as reads, for everything that looks at its history (stage 2 of docs/plans/app-on-reads-plan.md):
 * the reading lists, Year read and the filters, the charts, the year deck, Over the years, the journal,
 * the calendar, the book's page, the exports. The app still keeps a book as reviews and reading lists,
 * so this is toReads, worked out once per version of the book: the same object again while nothing it
 * is made of has changed. A book that has reads already is its own view. Never changed by those who
 * read it (it is shared); what changes a read is reading.js.
 */
const views = new WeakMap();
const versionOf = (book) => {
  const lists = isObj(book.lists) ? book.lists : {};
  const reviews = Array.isArray(book.reviews) ? book.reviews : [];
  return [book.modified, book.main, book.synopsis, ...PROGRESS.map((k) => book[k]),
    Object.entries(lists).map(([id, e]) => `${id}:${e?.at}:${e?.started}:${e?.read}`).join(),
    reviews.map((r) => (isObj(r) ? [r.id, r.ed, r.date, r.rating, r.dnf, r.begun, r.started, r.local, r.boeken, r.url, r.sum, String(r.text ?? '').length, r.text == null].join('~') : '')).join('|')].join('¦');
};
export function readsView(book) {
  if (!isObj(book) || 'reads' in book) return book;
  const version = versionOf(book);
  const cached = views.get(book);
  if (cached && cached.version === version) return cached.view;
  const view = toReads(book);
  views.set(book, { version, view });
  return view;
}
/** The reads of a book (as kept or as reads). */
export const readsOfBook = (book) => readsView(book)?.reads || [];
/** The read the book's reading list speaks of, if any. */
export const listedReadOf = (book) => readsOfBook(book).find((r) => isObj(r.listed)) || null;
const LIST_OF_READ = { planned: 'to-read', reading: 'reading', finished: 'read', abandoned: 'abandoned' };
/** The reading list a book is on ('to-read', 'reading', 'read', 'abandoned'), or null: from its reads. */
export const statusOf = (book) => { const read = listedReadOf(book); return read ? LIST_OF_READ[read.state] || null : null; };
