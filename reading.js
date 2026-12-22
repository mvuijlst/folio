// What happens to a read, as operations (the outside review of 3.0.1, section 7): plan one, start one,
// say how far it got, begin its review, finish it, give it up, change it, read the book again, say it
// was read without saying when. Each acts on one read, found by its id, and leaves the others as they
// were; a read keeps its identity from the day it is planned or starts to the day it ends.
//
// The operations work on a book with reads (works.js toReads: `reads`, `synopsis`), the shape the
// server and the sync keep, and since 3.13.0 (stage 3 of docs/plans/app-on-reads-plan.md) the shape
// the app keeps too: what the app calls (startReading, finishReading…, below the operations) acts on
// the book itself. A book still kept as reviews and reading lists (a test, old code) goes in through
// toReads and out through fromReads, and gets what the earlier operations on that shape gave
// (tests/kept-reading.mjs; tests/readops.test.mjs and readqueries.test.mjs hold the two side by side).
// What the app asks of a book (its reviews, reading list, progress) is answered here for both shapes.
// Nothing here saves, draws or asks: app.js does, around these. `group`: the ids of the reading lists, of which a
// book is on one at most (app.js passes its own, which can hold a list put back by ensureFixedLists).
import { localDay, mainEdition, editionOf, STATUS, toReads, fromReads, markReads } from './works.js';

/** How far the read going on got: on that read (`progress`); the book's own fields in the shape the app keeps. */
export const PROGRESS = ['progressUnit', 'percentRead', 'pagesRead', 'durationLeft'];

const STATE_OF_LIST = { 'to-read': 'planned', reading: 'reading', read: 'finished', abandoned: 'abandoned' };
const OPEN = new Set(['planned', 'reading']);
/** What a read has from its post on the booklog. */
const POST = ['boeken', 'url', 'sum'];
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const makeId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const now = () => new Date().toISOString();

/* ------------------------------------------------------------------ on reads */

const readsOf = (book) => (Array.isArray(book.reads) ? book.reads : (book.reads = []));
const hasPost = (read) => POST.some((k) => read[k] != null);
const postOf = (read) => Object.fromEntries(POST.filter((k) => read[k] != null).map((k) => [k, read[k]]));
/** A read that says nothing: no day, no words or rating, no post: one only a reading list spoke of. */
const blank = (read) => !read.date && !read.review && !hasPost(read) && !read.local;
const drop = (book, read) => { const all = readsOf(book); all.splice(all.indexOf(read), 1); };
/** Newest first, reads without a day after those. */
const byDay = (a, b) => (!a.date - !b.date) || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

/** An id for a read made for a list: `<book>-<name>`, as reads made from the lists are called, else `id` where a read has that one already. */
const freeId = (book, name, id = makeId()) => {
  const taken = (x) => readsOf(book).some((r) => r.id === x);
  return !taken(`${book.id}-${name}`) ? `${book.id}-${name}` : !taken(id) ? id : makeId();
};
/** The read with this id. */
export const readById = (book, id) => readsOf(book).find((r) => r.id === id) || null;
/** The read the book's reading list speaks of: the one going on or planned, else the latest ended. */
export const listedRead = (book) => readsOf(book).find((r) => isObj(r.listed)) || null;
/** The read going on, if any. */
export const readGoingOn = (book) => { const read = listedRead(book); return read?.state === 'reading' ? read : null; };
/** The reading list the book is on: 'to-read', 'reading', 'read', 'abandoned', or null. */
export const listOf = (book) => { const read = listedRead(book); return read ? Object.keys(STATE_OF_LIST).find((id) => STATE_OF_LIST[id] === read.state) : null; };

/** The day a read began: as said when it began, else the day of its time on Reading. An entry whose
    `started` is '' says it is not known (setStartDay). */
const startOf = (entry) => (typeof entry?.started === 'string' ? entry.started : typeof entry?.at === 'string' ? localDay(entry.at) : '');

/** The book's `rating`, shown in lists: that of the latest read that gives one. */
export function settle(book) {
  const rated = [...readsOf(book)].sort(byDay).find((r) => r.review?.rating != null);
  if (rated) book.rating = rated.review.rating; else delete book.rating;
  return book;
}

/** Takes the book off the reading lists of `group` that are lists of the book (one put in the group by hand). */
function offGroup(book, keep, group) {
  if (!isObj(book.lists)) return;
  for (const id of group) if (id !== keep) delete book.lists[id];
}

/**
 * The read `read` is no longer the one the list speaks of. The book's sentence, which held the post of a
 * planned or open read, is the book's again, with its post; a read that said nothing goes; one going on
 * that has words begun is a read of its own, undated. How far it got stays as the book's (as kept).
 */
/** Whether the read's start day is the one its list entry says (and so goes with the entry, as kept). */
const startFromList = (read) => {
  const listed = read.listed;
  return !!read.started && isObj(listed) && (listed.started === read.started
    || (read.state === 'reading' && !listed.started && typeof listed.at === 'string' && listed.at.slice(0, 10) === read.started));
};

/** How far a read got is the read going on's; one that is no longer that leaves it with the book (as kept). */
function release(book, read) {
  if (isObj(read.progress)) Object.assign(book, read.progress);
  delete read.progress;
}

function setAside(book, read) {
  release(book, read);
  // A read that stays keeps the day it started, even where its list said it (found by the
  // invariants of the outside review of 3.14.0: given up, then Read, it lost it).
  delete read.listed;
  if (read.sentence) {
    const at = readsOf(book).filter((r) => !blank(r)).indexOf(read);
    book.synopsisRef = { id: read.id, ...(read.ed != null && { ed: read.ed }), at, ...postOf(read) };
    drop(book, read);
  } else if (blank(read)) {
    drop(book, read);
  } else if (OPEN.has(read.state)) read.state = 'finished';
}

/** The book's sentence with its post, as the read planned or going on that holds that post. */
function sentenceRead(book, state) {
  const ref = book.synopsisRef;
  if (!book.synopsis || !isObj(ref) || !POST.some((k) => ref[k] != null)) return null;
  const read = { id: ref.id, ...(ref.ed != null && { ed: ref.ed }), state, date: '', ...postOf(ref), sentence: true };
  readsOf(book).splice(Number.isInteger(ref.at) ? Math.min(ref.at, readsOf(book).length) : readsOf(book).length, 0, read);
  delete book.synopsisRef;
  return read;
}

/**
 * Puts the book on reading list `listId` with the list entry `entry`: a planned or open read (the one
 * there already, else words begun, else the sentence's post, else a new one), or the latest read
 * ended that way, else one of its own. → that read.
 */
function putOn(book, listId, entry, id = makeId()) {
  const state = STATE_OF_LIST[listId];
  let target;
  if (OPEN.has(state)) {
    target = readsOf(book).find((r) => !r.date && r.review?.draft);
    // Words begun taken up again: the read begins anew, on the day its list says (as kept).
    if (target && target.state !== 'reading') delete target.started;
    target ||= sentenceRead(book, state);
    if (!target) readsOf(book).push(target = { id: freeId(book, 'open', id), ...(book.main && { ed: book.main }), state, date: '' });
    target.state = state;
  } else {
    target = readsOf(book).filter((r) => r.state === state).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).at(-1);
    if (!target) readsOf(book).push(target = { id: freeId(book, listId, id), state, date: '' });
  }
  return relist(target, entry);
}

/** `entry` as what the read's list says of it, and the day the read started where the read doesn't say it. → the read. */
function relist(read, entry) {
  read.listed = entry;
  if (!read.started && typeof entry.started === 'string' && entry.started) read.started = entry.started;
  if (read.state === 'reading' && !read.started && entry.started !== '' && typeof entry.at === 'string') read.started = entry.at.slice(0, 10);
  return read;
}

/**
 * On reading list `listId`, off the others of `group`. On it already, it stays as it is (its time, its
 * start day); a read begun keeps the calendar day it began here. → the read the list speaks of.
 */
export function move(book, listId, { at = now(), group = STATUS, id = makeId() } = {}) {
  offGroup(book, listId, group);
  const state = STATE_OF_LIST[listId];
  let current = listedRead(book);
  if (current?.state === state) return current;
  // A read that ended (Read, I don't know when; Did not finish) stays a read when another is planned
  // or begins: that it was read is worth keeping (outside review of 3.14.0, 3.2).
  if (current && !OPEN.has(current.state) && OPEN.has(state)) { keepEnded(book, current); current = listedRead(book); }
  if (current && OPEN.has(current.state) && OPEN.has(state)) {
    // A planned read that starts is that same read: same id, same post (it moves on the booklog).
    if (startFromList(current)) delete current.started;
    current.state = state;
    current.listed = { at, ...(listId === 'reading' && localDay(at) && { started: localDay(at) }) };
    if (state === 'reading' && !current.started && current.listed.started) current.started = current.listed.started;
    return current;
  }
  if (current) setAside(book, current);
  return putOn(book, listId, { at, ...(listId === 'reading' && localDay(at) && { started: localDay(at) }) }, id);
}

/** Off every reading list of `group`: the read the list spoke of stays a read if it says anything (else it goes). */
export function leave(book, { group = STATUS } = {}) {
  offGroup(book, null, group);
  const read = listedRead(book);
  if (read) setAside(book, read);
  return book;
}

/**
 * A reading list put among the book's lists the way books were kept before 3.13.0 (by code written for
 * that shape, a file, a copy): taken off them and put on the reads, its entry as it is (its time, its
 * note, its start day). → the book.
 */
export function adopt(book, { group = STATUS, id: readId = makeId() } = {}) {
  if (!isObj(book.lists)) return book;
  const id = ['reading', 'to-read', 'read', 'abandoned'].find((x) => isObj(book.lists[x]));
  for (const x of Object.keys(STATE_OF_LIST)) if (x !== id) delete book.lists[x];
  if (!id) return book;
  const entry = book.lists[id];
  delete book.lists[id];
  offGroup(book, id, group);
  let current = listedRead(book);
  // As move: a read that ended stays when the book goes on To read or Reading (the book's form).
  if (current && !OPEN.has(current.state) && OPEN.has(STATE_OF_LIST[id])) { keepEnded(book, current); current = listedRead(book); }
  if (current && (current.state === STATE_OF_LIST[id] || (OPEN.has(current.state) && OPEN.has(STATE_OF_LIST[id])))) {
    // The same read, with this entry: its start day as the entry says it, where the old one said it.
    if (startFromList(current)) delete current.started;
    current.state = STATE_OF_LIST[id];
    relist(current, entry);
    return book;
  }
  if (current) setAside(book, current);
  putOn(book, id, entry, readId);
  return book;
}

/** The lists the book itself is on, as kept before: its reading list (from the read it speaks of) and any of the group put there by hand. */
export function ownLists(book) {
  if (!isReads(book)) return isObj(book.lists) ? book.lists : {};
  const read = listedRead(book);
  const id = listOf(book);
  return { ...(isObj(book.lists) ? book.lists : {}), ...(read && id && { [id]: read.listed }) };
}

/**
 * Read `id` out of the book (into its trash, say: → a copy of it, without what makes it the read a list
 * speaks of). The book's sentence (its id) goes the same way. Where a reading list spoke of the read, the
 * list stays, on a read that says nothing (as kept: the list is the book's, the review was apart from it).
 */
export function takeOut(book, id) {
  const read = readById(book, id);
  if (!read) {
    const ref = isObj(book.synopsisRef) ? book.synopsisRef : null;
    if (book.synopsis && (!ref || ref.id === id)) {
      const said = { id, ...(ref?.ed != null && { ed: ref.ed }), date: '', rating: null, text: book.synopsis, ...(ref && postOf(ref)) };
      delete book.synopsis; delete book.synopsisRef;
      return said;
    }
    return null;
  }
  const copy = JSON.parse(JSON.stringify(read));
  delete copy.listed; delete copy.progress;
  if (read.listed) {
    const state = read.state;
    const stands = { id: freeId(book, OPEN.has(state) ? 'open' : Object.keys(STATE_OF_LIST).find((k) => STATE_OF_LIST[k] === state)),
      ...(OPEN.has(state) && book.main && { ed: book.main }), state, date: '', listed: read.listed, ...(read.progress && { progress: read.progress }) };
    if (startFromList(read)) stands.started = read.started;
    readsOf(book).splice(readsOf(book).indexOf(read), 1, stands);
  } else drop(book, read);
  if (read.sentence) {
    // An open read that held the sentence's post: the sentence goes with it.
    delete book.synopsis; delete book.synopsisRef;
  }
  settle(book);
  return copy;
}

/**
 * Something taken out of the book back in it: a read (takeOut), or a review as kept before 3.13.0 (an
 * old trash entry): that one as a read, or as the book's sentence where it is one and the book has none.
 */
export function putBackIn(book, x) {
  if (!isObj(x)) return book;
  if (x.state) { readsOf(book).push(JSON.parse(JSON.stringify(x))); return settle(book); }
  const text = String(x.text ?? '');
  if (!x.date && !x.dnf && !x.begun && x.rating == null && text.trim() && !x.local && !x.read && !book.synopsis) {
    book.synopsis = text;
    book.synopsisRef = { id: x.id, ...(x.ed != null && { ed: x.ed }), ...postOf(x) };
    return book;
  }
  const read = { id: x.id, ...(x.ed != null && { ed: x.ed }), state: x.dnf ? 'abandoned' : 'finished', ...(x.started && { started: x.started }), date: x.date || '', ...postOf(x), ...(x.local && { local: true }) };
  if (text.trim() || x.rating != null) read.review = { text, rating: x.rating ?? null, ...(x.begun && !x.date && { draft: true }) };
  readsOf(book).push(read);
  return settle(book);
}

/** To read: a planned read. */
export const plan = (book, { at, group } = {}) => move(book, 'to-read', { at, group });

/** Read, I don't know when: on Read, a read without a day, in no year (docs/plans/app-on-reads-plan.md, case 2). */
export const readUndated = (book, { at, group } = {}) => move(book, 'read', { at, group });

/** Not to read after all: the planned read goes, and the book is on no reading list. */
export function dropPlan(book, { group = STATUS } = {}) {
  offGroup(book, null, group);
  const read = listedRead(book);
  if (read?.state === 'planned') setAside(book, read);
  return book;
}

/**
 * Before a new read starts: the read the list said ended (Read, Did not finish) stays when nothing else
 * stands for it (review of 3.7.0, 2.2), dated the day the list entry was made when Folio ended it (the
 * entry says when it started), else not dated: never a day made up.
 */
function keepEnded(book, read) {
  // One that says something stays as it is (setAside). One only its list spoke of stays too, under its
  // own id, whatever other reads the book has: a reread finished without a day is a read of its own
  // (invariants of the outside review of 3.14.0; it was renamed, or dropped beside an earlier read).
  if (!blank(read)) return;
  const entry = read.listed;
  const started = typeof entry?.started === 'string' ? entry.started : '';
  // One with nothing at all, not even when it began, beside a read of its kind that says something, was
  // only that list's: it goes, never to be opened again as the next read. (One whose start day was said
  // not to be known did begin: its entry says '', setStartDay.)
  if (!started && !read.started && entry?.started !== '' && readsOf(book).some((r) => r !== read && r.state === read.state && !blank(r))) {
    readsOf(book).splice(readsOf(book).indexOf(read), 1);
    return;
  }
  if (!read.date && started && typeof entry.at === 'string') read.date = localDay(entry.at);
  if (!read.started && started) read.started = started;
  delete read.listed;
}

/**
 * Start reading: a new read, from the beginning (how far an earlier read got is not this one's), of
 * edition `ed` when given, else of the one it was meant to be of. A planned read is the one that starts.
 * Earlier reads are not touched: this is also how a book is read again.
 */
export function start(book, { at = now(), ed = null, group = STATUS, id = makeId() } = {}) {
  const meant = editionOf(book, ed) || mainEdition(book);
  const current = listedRead(book);
  if (current && !OPEN.has(current.state)) keepEnded(book, current);
  for (const read of readsOf(book)) delete read.progress;
  for (const key of PROGRESS) delete book[key];
  if (meant && (book.editions || []).length > 1) book.main = meant.id;
  const read = move(book, 'reading', { at, group, id });
  // The read is of the edition being read: a planned read that starts, the audiobook taken up before
  // anything was written (outside review of 3.14.0, 3.3). Words begun keep the edition they were
  // written of, the book's sentence its own.
  if (book.main && !read.sentence && !read.review) read.ed = book.main;
  return read;
}

/**
 * Another edition is being read: the audiobook taken up halfway, or the wrong one said at the start.
 * The read going on is of `ed` from now on, words begun with it, and it is the book's main edition, so
 * the edition shown as being read is the one the read ends with (outside review of 3.16.1, 3.4). A read
 * that holds the book's post is of the main edition already.
 */
export function readEdition(book, ed) {
  // The read going on, or the one planned: a planned read keeps the edition it will be read in.
  const open = listedRead(book);
  book.main = ed;
  if (open && (open.state === 'reading' || open.state === 'planned') && !open.sentence) open.ed = ed;
  return book;
}

/** The id of the edition the read going on is of: its own, else the book's main one. */
export const editionReading = (book) => {
  const going = isReads(book) ? readGoingOn(book) : null;
  return going && !going.sentence && going.ed != null ? going.ed : book.main ?? null;
};

/**
 * How far the read going on got: `percent` (0–100), else `pages` or `left` (an audiobook's time left,
 * as the app writes it). A percentage keeps what it comes to in pages or time when that is known.
 */
export function progress(book, { percent = null, pages = null, left = null } = {}) {
  const listed = listedRead(book);
  const read = listed && OPEN.has(listed.state) ? listed : null;
  if (read) {
    // What the book still says of how far it got is this read's (as kept: the book's, until it moves to the read going on).
    read.progress = { ...Object.fromEntries(PROGRESS.filter((k) => book[k] != null).map((k) => [k, book[k]])), ...read.progress };
    for (const k of PROGRESS) delete book[k];
  }
  const said = read ? read.progress : book;
  if (percent != null) {
    said.progressUnit = 'percent';
    said.percentRead = percent;
    if (left != null) said.durationLeft = left;
    else if (pages != null) said.pagesRead = pages;
  } else {
    if (left != null) said.durationLeft = left;
    if (pages != null) said.pagesRead = pages;
    delete said.progressUnit;
    delete said.percentRead;
  }
  if (read && !Object.keys(read.progress).length) delete read.progress;
  return book;
}

/** The read edited as `id`: that read, the book's sentence (which becomes a read), or a new one. */
function readFor(book, id) {
  const read = readById(book, id);
  if (read) {
    if (read.sentence) { delete read.sentence; delete book.synopsis; }
    return read;
  }
  const ref = book.synopsisRef;
  if (isObj(ref) && ref.id === id && book.synopsis) {
    const text = book.synopsis;
    const made = { id, ...(ref.ed != null && { ed: ref.ed }), state: 'finished', date: '', review: { text, rating: null }, ...postOf(ref) };
    readsOf(book).splice(Number.isInteger(ref.at) ? Math.min(ref.at, readsOf(book).length) : readsOf(book).length, 0, made);
    delete book.synopsis;
    delete book.synopsisRef;
    return made;
  }
  const made = { id, state: 'finished', date: '' };
  readsOf(book).push(made);
  return made;
}

/**
 * Words with no day and no rating are the book's note (docs/using.md: "a note of yours without a
 * date") where they are written into the note itself, or as a new review on a book that has no note:
 * as the app showed them before 3.13.0, when the shape could not tell the two apart. Written into a
 * read (Read, not when; its pencil), they are that read's review. → whether they went to the note.
 */
function asNote(book, id, fields, midway) {
  const text = String(fields.text ?? '');
  if (midway || fields.date || fields.started || fields.rating != null || !text.trim()) return false;
  const ref = isObj(book.synopsisRef) ? book.synopsisRef : null;
  const sentenceRead = readsOf(book).find((r) => r.sentence && r.id === id);
  const isNote = book.synopsis && (ref ? ref.id === id : sentenceRead || id === `${book.id}-sentence`);
  if (isNote) {
    book.synopsis = text;
    if (ref && 'ed' in fields && fields.ed != null) ref.ed = fields.ed;
    return true;
  }
  if (book.synopsis || readById(book, id)) return false;
  book.synopsis = text;
  book.synopsisRef = { id, ...(fields.ed != null && { ed: fields.ed }), at: 0 };
  return true;
}

/**
 * Writes `fields` (text, date, rating, ed; the day it started: setStartDay) into read `id`, or into a new one with that id. Saved undated
 * while the book is being read (`midway`), it is the words begun for the read going on, which finishing
 * it completes (draft); dated, it is a read of its own. → the read.
 */
export function edit(book, id, fields, { midway = false } = {}) {
  if (asNote(book, id, fields, midway)) return null;
  // The first words begun for the read going on are that read's: it keeps its id, its start day and
  // its edition (invariants of the outside review of 3.14.0; it used to be a new read in its place).
  const going = listedRead(book);
  const fresh = midway && !readById(book, id) && !(isObj(book.synopsisRef) && book.synopsisRef.id === id)
    && going && OPEN.has(going.state) && !going.sentence && !going.review;
  const read = fresh ? going : readFor(book, id);
  if ('date' in fields) read.date = fields.date || '';
  if ('ed' in fields) { if (fields.ed != null) read.ed = fields.ed; else delete read.ed; }
  const text = 'text' in fields ? String(fields.text ?? '') : String(read.review?.text ?? '');
  const rating = 'rating' in fields ? fields.rating ?? null : read.review?.rating ?? null;
  const draft = midway && !read.date;
  if (text.trim() || rating != null) read.review = { text, rating, ...(draft && { draft: true }) };
  else delete read.review;
  if (Array.isArray(read.absent)) {
    read.absent = read.absent.filter((k) => !(k in fields));
    if (!read.absent.length) delete read.absent;
  }
  const open = listedRead(book);
  if (read.date) {
    // A read with a day is one that ended; the list's read going on, if it was this one, is a new one.
    if (read === open && OPEN.has(read.state)) {
      const { listed, progress: got } = read;
      delete read.listed; delete read.progress;
      const next = { id: freeId(book, 'open'), ...(book.main && { ed: book.main }), state: read.state, date: '', listed, ...(got && { progress: got }) };
      if (read.state === 'reading' && typeof listed.started === 'string' && listed.started) next.started = listed.started;
      readsOf(book).push(next);
    }
    if (read.state !== 'abandoned') read.state = 'finished';
  } else if (draft && open && OPEN.has(open.state) && open !== read && !open.review?.draft) {
    // Words begun for the read going on: this read is that one.
    read.state = open.state;
    read.listed = open.listed;
    if (open.progress) read.progress = open.progress;
    if (open.started && !read.started) read.started = open.started;
    if (open.sentence) {
      delete open.progress;
      setAside(book, open);
    } else {
      delete open.listed; delete open.progress;
      if (blank(open)) drop(book, open); else if (OPEN.has(open.state)) open.state = 'finished';
    }
  } else if (!OPEN.has(read.state) && read.state !== 'abandoned') read.state = 'finished';
  settle(book);
  return read;
}

/**
 * The day read `id` started, said, corrected or ('') not known. A read going on has it on its list
 * entry as well, which says '' where it isn't known: the day the book went to Reading would stand in
 * for it otherwise. So has one that ended with nothing said, not even when. Any other read says it
 * itself, and its list entry no more: what one of the two still said would come back at the next
 * sync or import. → the read, or null when there is none.
 */
export function setStartDay(book, id, day) {
  const read = readById(book, id);
  if (!read) return null;
  if (day) read.started = day; else delete read.started;
  if (isObj(read.listed)) {
    if (read.state === 'reading' || blank(read)) read.listed.started = day || '';
    else delete read.listed.started;
  }
  return read;
}

/** Begin (or go on with) the words of the read going on: undated until the read ends. */
export function draft(book, id, fields) {
  const { date, ...rest } = fields;
  return edit(book, id, { ...rest, date: '' }, { midway: true });
}

/**
 * Ends the read going on on list `listId` (read, abandoned) with `written` as its read: the day, and the
 * day it started on the read, or on the list's entry when nothing was written. A book on that list
 * already keeps its entry there.
 */
function end(book, listId, written, { day, at, started, group }) {
  const going = readGoingOn(book);
  const notKnown = !started && going?.listed.started === '';
  if (written) {
    if (listId === 'abandoned') written.state = 'abandoned';
    else if (written.state !== 'abandoned') written.state = 'finished';
    written.date = day;
    if (written.review) delete written.review.draft;
    if (started) written.started = started;
  }
  if (going && going !== written) setAside(book, going);
  else if (going) { release(book, going); delete going.listed; }
  // The read that ended is the one the list speaks of, not the latest by its day (an undated one
  // came after an earlier dated read, which was given the list's entry).
  let target;
  const there = new Set(readsOf(book));
  // One with nothing said keeps its start day on the entry as well, where the shape kept before 3.13.0 has it.
  if (written && !listedRead(book)) { offGroup(book, listId, group); target = relist(written, { at, ...(blank(written) && (written.started || notKnown) && { started: written.started || '' }) }); }
  else target = move(book, listId, { at, group });
  // The day the read began goes to a read made for the list now, never to one that was there before.
  // (Not where the read going on stays, words begun in it: the day is that read's.)
  if (!written && started && !there.has(target) && !(going && readsOf(book).includes(going))) {
    target.listed = { ...target.listed, started };
    if (!target.started) target.started = started;
  }
  return settle(book);
}

/**
 * Finished: the read going on ends on Read, on `day` (today, here). Its read is `review` (an id; null:
 * none), else the one with words begun; it gets the day and the day the read started.
 */
export function finish(book, { review, day = localDay(), group = STATUS, at = now(), id = makeId() } = {}) {
  const going = readGoingOn(book);
  // Nothing said: the read going on is the one that ended, with its id, its start day and its edition
  // (invariants of the outside review of 3.14.0: a read made for the list took its place, and on a
  // reread an earlier read took its start day).
  // Where the book's note stood in for it (its post on the booklog), a read of its own, of the edition read.
  let nothing = going && !going.review && !going.sentence ? going : null;
  if (review === null && going?.sentence) readsOf(book).push(nothing = { id: freeId(book, 'read', id), ...(book.main && { ed: book.main }), state: 'finished', date: '' });
  const written = review === undefined ? (going?.review?.draft ? going : null) : review === null ? nothing : readById(book, review);
  return end(book, 'read', written, { day, at, group, started: startOf(going?.listed) });
}

/**
 * Given up: the read going on ends on Did not finish, on `day`. Words begun while reading are this
 * read's, given up that day (review of 3.0.1); without them it is a read all the same, with no words,
 * given up that day, kept when the book is started again (outside review of 3.7.0, 2.2).
 */
export function giveUp(book, { day = localDay(), group = STATUS, id = makeId(), at = now() } = {}) {
  const going = readGoingOn(book);
  if (!going) { move(book, 'abandoned', { at, group }); return book; }
  let written = going.review?.draft ? going : null;
  if (!written && blank(going) && !going.sentence) {
    written = going;   // of the edition it was read in, then and later (outside review of 3.14.0, 3.3)
    written.id = id;
  } else if (!written) {
    // The read going on held the book's sentence (its post): the edition is the one being read, not the sentence's.
    const ed = going.sentence ? book.main : going.ed;
    readsOf(book).push(written = { id, ...(ed != null && { ed }), state: 'abandoned', date: day });
  }
  return end(book, 'abandoned', written, { day, at, group, started: startOf(going.listed) });
}

/* ------------------------------------------- what the app asks of a book */

// Since 3.13.0 the app keeps a book as reads (stage 3 of docs/plans/app-on-reads-plan.md). What it
// asks of a book's reads it gets as reviews, the words it has always used: {id, ed, date, rating,
// text, dnf, begun, boeken, url, sum, local, started}, made from a read (or from the book's sentence)
// each time it is asked, never to be changed: what changes a read is one of the operations above,
// by the read's id. A book as kept before (an old file, an old copy, the tests) is asked as it is.
const isReads = (book) => Array.isArray(book?.reads);

/**
 * A read as a review: what it says, made new each time (changing it changes nothing). An open read
 * that holds the book's post and has no words of its own says the book's sentence (`synopsis`), as
 * the booklog's to-read and reading posts do.
 */
export function reviewOf(read, synopsis = '') {
  const r = { id: read.id, ...(read.ed != null && { ed: read.ed }), date: read.date || '',
    rating: read.review?.rating ?? null, ...(!read.review || 'text' in read.review ? { text: read.review ? String(read.review.text ?? '') : '' } : {}) };
  if (read.sentence || (!read.review && !read.date && hasPost(read) && OPEN.has(read.state))) r.text = synopsis || '';
  for (const k of POST) if (read[k] != null) r[k] = read[k];
  if (read.state === 'abandoned') r.dnf = true;
  if (read.review?.draft) r.begun = true;
  if (read.local) r.local = true;
  if (read.started && !startFromList(read)) r.started = read.started;   // where its list entry doesn't say it
  if (isObj(read.more)) Object.assign(r, JSON.parse(JSON.stringify(read.more)));
  for (const k of Array.isArray(read.absent) ? read.absent : []) delete r[k];
  return r;
}

/** The book's reviews: each read with something in it (not one only a reading list spoke of), and its sentence where it stood. */
export function reviewsOf(book) {
  if (!isReads(book)) return book.reviews || [];
  const out = [];
  let said = null;
  for (const read of readsOf(book)) {
    if (!isObj(read) || (blank(read) && read.listed)) continue;
    const r = reviewOf(read, book.synopsis);
    if (read.sentence || (!read.review && !read.date && hasPost(read) && OPEN.has(read.state))) said = r;
    out.push(r);
  }
  if (book.synopsis && !said) {
    const ref = isObj(book.synopsisRef) ? book.synopsisRef : { id: `${book.id}-sentence`, ...(book.main && { ed: book.main }) };
    const r = { id: ref.id, ...(ref.ed != null && { ed: ref.ed }), date: '', rating: null, text: book.synopsis };
    for (const k of POST) if (ref[k] != null) r[k] = ref[k];
    out.splice(Number.isInteger(ref.at) ? Math.min(ref.at, out.length) : out.length, 0, r);
    said = r;
  }
  return markReads(out, said);   // as fromReads: a read with words alone is not taken for the sentence
}

/** Newest read first; reviews without a reading date after those. */
export function sortedReviews(book) {
  return [...reviewsOf(book)].sort((a, b) => (!a.date - !b.date) || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** The book's `rating`, shown in lists: that of the latest review that gives one. */
export function settleRating(book) {
  if (isReads(book)) return settle(book);
  const rated = sortedReviews(book).find((r) => r.rating != null);
  if (rated) book.rating = rated.rating; else delete book.rating;
  return book;
}

/** The review with this id, as the book now has it (never a copy handed out earlier: the lost Fisherman review). */
export const reviewById = (book, id) => reviewsOf(book).find((r) => r.id === id) || null;

/** The reading list a book is on, of the four ('to-read', 'reading', 'read', 'abandoned', or null): as reads say it, or (as kept) its lists. */
export const readingList = (book) => (isReads(book) ? listOf(book) : ['reading', 'to-read', 'read', 'abandoned'].find((id) => book.lists?.[id]) || null);

/** The review begun for the read going on, if any. */
export const draftOf = (book) => (readingList(book) === 'reading' ? reviewsOf(book).find((r) => r.begun && !r.date) || null : null);

/**
 * What Mark as read opens on: the review begun for the read going on, else the book's undated one
 * (its sentence). The draft first: a sentence that came earlier in the book's reviews is what the book
 * is about, not what you wrote about this read (outside review of 3.7.0, 2.1). Never an earlier read
 * that has words and no day (`read`): those are that read's, and finishing would give them this
 * read's day (outside review of 3.14.0, 3.2).
 */
export const undated = (book) => draftOf(book)
  || reviewsOf(book).find((r) => !r.date && !r.dnf && !r.begun && !r.read && r.rating == null && String(r.text ?? '').trim()) || null;

/**
 * The review Add review is for. While a book is being read (again), the read going on: the review
 * begun for it, else a new one (null), never an earlier read (review of 3.0.1: a reread's review
 * went to the read of 2023, and would have been published to that post). Otherwise the latest read
 * that has only its date (marked as read, nothing said), else a new one.
 */
export function reviewTarget(book) {
  if (readingList(book) === 'reading') return draftOf(book);
  return sortedReviews(book).find((r) => r.date && !r.text && r.rating == null) || null;
}

/** The day the read going on began: as said when it began, else (begun before 3.2) the day of its time here. */
export const startedDay = (book) => (isReads(book) ? (readGoingOn(book) ? startOf(readGoingOn(book).listed) : '') : startOf(book.lists?.reading));

/** How far the read going on got ({progressUnit, percentRead, pagesRead, durationLeft}): on that read, else on the book. */
export function progressOf(book) {
  const from = { ...book };
  if (isReads(book)) for (const read of readsOf(book)) if (isObj(read.progress)) Object.assign(from, read.progress);
  return Object.fromEntries(PROGRESS.filter((k) => from[k] != null).map((k) => [k, from[k]]));
}

/** Does `op` on the book: on its reads (since 3.13.0, as the app keeps it), or, as kept before, as reads and back into `book` itself (never a copy: the Fisherman review). */
function onReads(book, op) {
  if (isReads(book)) return op(book);
  const reads = toReads(book);
  const result = op(reads);
  const kept = fromReads(reads);
  for (const key of Object.keys(book)) delete book[key];
  Object.assign(book, kept);
  return result;
}

/** On reading list `id`, off the others of `group` (move, on the book as kept). */
export const moveTo = (book, listId, { at = now(), group = STATUS, id = makeId() } = {}) => (onReads(book, (b) => move(b, listId, { at, group, id })), book);
/** Start reading, or read again (start). */
export const startReading = (book, { at = now(), ed = null, group = STATUS, id = makeId() } = {}) => (onReads(book, (b) => start(b, { at, ed, group, id })), book);
export const startReread = startReading;
/** Read, I don't know when (readUndated). */
export const markReadUndated = (book, { at = now(), group = STATUS } = {}) => (onReads(book, (b) => readUndated(b, { at, group })), book);
/** Another edition is being read (readEdition). */
export const switchEdition = (book, ed) => (onReads(book, (b) => readEdition(b, ed)), book);
/** How far the read going on got (progress). */
export const updateProgress = (book, said = {}) => (onReads(book, (b) => progress(b, said)), book);
/** Writes `fields` into review `id` (edit). → the review, in the book as it now is. */
export function editReading(book, id, fields, { midway = false } = {}) {
  const read = onReads(book, (b) => edit(b, id, fields, { midway }));
  return reviewById(book, read?.id ?? id);
}
/** What the review form shows as the day the read started: of read `id`, else (`going`) of the read going on. */
export const startShown = (book, id, { going = false } = {}) => (id && isReads(book) && readById(book, id)?.started) || (going && startedDay(book)) || '';

/**
 * What is wrong with what the review form says, as {field, problem}, or null. `said`: {text, date,
 * rating, ed, started}, `opening` the same as the form opened. A start day after the end is only wrong
 * where one of the two was changed: one stored so before must not stand in the way of a correction
 * of the words. `finish`: the read ends with this, whatever it says.
 */
export function reviewProblem(said, opening, { today = localDay(), yearOnly = false, finish = false, midway = false, isNew = false } = {}) {
  const changed = (f) => (said[f] ?? '') !== (opening[f] ?? '');
  if (said.rating != null && !(said.rating >= 0 && said.rating <= 10)) return { field: 'rating', problem: 'rating' };
  if (yearOnly && said.date && !(/^\d{4}$/.test(said.date) && said.date >= '1900' && said.date <= today.slice(0, 4))) return { field: 'year', problem: 'year' };
  if (said.started && (changed('started') || changed('date'))) {
    if (said.started > today) return { field: 'started', problem: 'ahead' };
    if (/^\d{4}-\d\d-\d\d$/.test(said.date || '') && said.started > said.date) return { field: 'started', problem: 'order' };
  }
  // Only a start day says enough of a read that is there (the one going on, one edited), not of a new one.
  if (!said.text && !said.date && said.rating == null && !finish && !(changed('started') && (midway || !isNew))) return { field: 'text', problem: 'nothing' };
  return null;
}

/**
 * Whether what the form says fits the read as it is stored now, where that was changed since the form opened
 * (another tab): saveReview keeps the day that wasn't changed here as it is there, and the two together may be
 * a read that ended before it began (review of 3.27.0, 1.3). → null, or {started, date, ended}: the days it
 * would get, and whether the day it ended is the stored one (else the day it started is).
 */
export function datesClash(book, said, opening, { review = null, goingId = null, midway = false, finish = false } = {}) {
  const changed = (f) => (said[f] ?? '') !== (opening[f] ?? '');
  const going = goingId ? readById(book, goingId) : null;
  const ended = going && !OPEN.has(going.state) ? going : null;
  const read = ended || (review && readById(book, review.id)) || (finish ? readGoingOn(book) : null);
  if (!read || (midway && !ended) || !(finish || changed('started') || changed('date'))) return null;
  const theirEnd = !!ended || !(finish || changed('date'));
  const started = (changed('started') ? said.started : read.started) || '', date = (theirEnd ? read.date : said.date) || '';
  return /^\d{4}-\d\d-\d\d$/.test(date) && started.slice(0, 10) > date ? { started, date, ended: theirEnd } : null;
}

/**
 * Save in the review form: what it says, into the book (one with reads, as the app keeps it).
 * `review`: the one edited, as the form got it, or null for a new one; `goingId`: the read going on as
 * the form opened. → {target, read, ended}: the review as the book now has it (null when nothing was
 * said), the read it is of, and the read `goingId` where that ended elsewhere meanwhile (another tab
 * marked the book as read): the words are then a finished review of it, with the day it ended.
 */
export function saveReview(book, said, opening, { review = null, goingId = null, midway = false, finish = false, dateless = false, group = STATUS, id = makeId() } = {}) {
  const going = goingId ? readById(book, goingId) : null;
  const ended = going && !OPEN.has(going.state) ? going : null;
  const midwayNow = midway && !ended;
  // One gone from the shelf meanwhile (deleted on another device) comes back as it was, then changed.
  if (review && !reviewById(book, review.id)) putBackIn(book, { ...review });
  // Read, not when (only its list said it): what is given here is that read's, words alone too.
  const notWhen = dateless && readsOf(book).find((r) => r.listed && r.state === 'finished' && !r.date && !r.review);
  const nothing = !said.text && !said.date && said.rating == null;
  const into = ended ? ended.id : review?.id || notWhen?.id || (nothing ? null : id);
  // A read that was there when the form opened gets only what was changed in the form: the edition,
  // rating, day or words changed elsewhere meanwhile (another tab) stay as they are now, and what
  // was changed here wins over the same thing changed there (review of 3.19.0, 4.1). It also keeps
  // the day a read ended elsewhere meanwhile. A new read gets everything the form says.
  const changed = Object.fromEntries(Object.entries(said).filter(([f, v]) => (v ?? null) !== (opening[f] ?? null)));
  const starts = 'started' in changed;
  const { started, ...fields } = review || ended ? changed : said;
  // Saved undated while reading: the review begun for this read, which Mark as read finishes as it is.
  const target = into && !(midwayNow && nothing && !review)
    ? editReading(book, into, { ...fields, ...(starts && said.started && { started: said.started }) }, { midway: midwayNow }) : null;
  if (finish) finishReading(book, { review: target?.id ?? null, day: said.date, group });
  // A day it was read, given now, to a book on no reading list: it is a book you have read (or gave
  // up). Only for a day given now, so that correcting an old review leaves a book taken off Read alone.
  const day = target && readById(book, target.id);
  if (day?.date && said.date && said.date !== (review?.date || '') && !listedRead(book) && !group.some((x) => book.lists?.[x])) {
    onReads(book, (b) => move(b, day.state === 'abandoned' ? 'abandoned' : 'read', { group }));
  }
  const read = (target && readById(book, target.id)) || (midwayNow ? readGoingOn(book) : listedRead(book));
  if (starts && read && !(said.started && read.date && said.started.slice(0, 10) > read.date)) setStartDay(book, read.id, said.started);
  return { target: target && reviewById(book, target.id), read, ended, fields: review || ended ? fields : said };
}

/** Begin (or go on with) the review of the read going on (draft). → the review. */
export function saveDraft(book, id, fields) {
  const read = onReads(book, (b) => draft(b, id, fields));
  return reviewById(book, read?.id ?? id);
}
/** Finished (finish). */
export const finishReading = (book, { review, day = localDay(), group = STATUS, at = now(), id = makeId() } = {}) => (onReads(book, (b) => finish(b, { review, day, group, at, id })), book);
/** Given up (giveUp). */
export const abandonReading = (book, { day = localDay(), group = STATUS, id = makeId(), at = now() } = {}) => (onReads(book, (b) => giveUp(b, { day, group, id, at })), book);
