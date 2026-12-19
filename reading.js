// What happens to a read, as operations (the outside review of 3.0.1, section 7): plan one, start one,
// say how far it got, begin its review, finish it, give it up, change it, read the book again, say it
// was read without saying when. Each acts on one read, found by its id, and leaves the others as they
// were; a read keeps its identity from the day it is planned or starts to the day it ends.
//
// Since stage 1 of docs/plans/app-on-reads-plan.md the operations work on a book with reads (works.js
// toReads: `reads`, `synopsis`), the shape the server and the sync keep. The app still keeps a book as
// reviews and reading lists, so what it calls (startReading, finishReading…, below the operations)
// goes in through toReads and out through fromReads, and gives the book the earlier operations on that
// shape gave (tests/kept-reading.mjs; tests/readops.test.mjs holds the two side by side). Nothing here
// saves, draws or asks: app.js does, around these. `group`: the ids of the reading lists, of which a
// book is on one at most (app.js passes its own, which can hold a list put back by ensureFixedLists).
import { localDay, mainEdition, editionOf, STATUS, toReads, fromReads } from './works.js';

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

/** The read with this id. */
export const readById = (book, id) => readsOf(book).find((r) => r.id === id) || null;
/** The read the book's reading list speaks of: the one going on or planned, else the latest ended. */
export const listedRead = (book) => readsOf(book).find((r) => isObj(r.listed)) || null;
/** The read going on, if any. */
export const readGoingOn = (book) => { const read = listedRead(book); return read?.state === 'reading' ? read : null; };
/** The reading list the book is on: 'to-read', 'reading', 'read', 'abandoned', or null. */
export const listOf = (book) => { const read = listedRead(book); return read ? Object.keys(STATE_OF_LIST).find((id) => STATE_OF_LIST[id] === read.state) : null; };

/** The day a read began: as said when it began, else the day of its time on Reading. */
const startOf = (entry) => (typeof entry?.started === 'string' && entry.started ? entry.started : typeof entry?.at === 'string' ? localDay(entry.at) : '');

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

function setAside(book, read) {
  if (startFromList(read)) delete read.started;
  delete read.listed;
  if (read.sentence) {
    const at = readsOf(book).filter((r) => !blank(r)).indexOf(read);
    book.synopsisRef = { id: read.id, ...(read.ed != null && { ed: read.ed }), at, ...postOf(read) };
    if (read.progress) Object.assign(book, read.progress);
    drop(book, read);
  } else if (blank(read)) {
    if (read.progress) Object.assign(book, read.progress);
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
function putOn(book, listId, entry) {
  const state = STATE_OF_LIST[listId];
  let target;
  if (OPEN.has(state)) {
    target = readsOf(book).find((r) => !r.date && r.review?.draft) || sentenceRead(book, state);
    if (!target) readsOf(book).push(target = { id: `${book.id}-open`, ...(book.main && { ed: book.main }), state, date: '' });
    target.state = state;
  } else {
    target = readsOf(book).filter((r) => r.state === state).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).at(-1);
    if (!target) readsOf(book).push(target = { id: `${book.id}-${listId}`, state, date: '' });
  }
  target.listed = entry;
  if (!target.started && typeof entry.started === 'string') target.started = entry.started;
  if (state === 'reading' && !target.started && typeof entry.at === 'string') target.started = entry.at.slice(0, 10);
  return target;
}

/**
 * On reading list `listId`, off the others of `group`. On it already, it stays as it is (its time, its
 * start day); a read begun keeps the calendar day it began here. → the read the list speaks of.
 */
export function move(book, listId, { at = now(), group = STATUS } = {}) {
  offGroup(book, listId, group);
  const state = STATE_OF_LIST[listId];
  const current = listedRead(book);
  if (current?.state === state) return current;
  if (current && OPEN.has(current.state) && OPEN.has(state)) {
    // A planned read that starts is that same read: same id, same post (it moves on the booklog).
    if (startFromList(current)) delete current.started;
    current.state = state;
    current.listed = { at, ...(listId === 'reading' && localDay(at) && { started: localDay(at) }) };
    if (state === 'reading' && !current.started && current.listed.started) current.started = current.listed.started;
    return current;
  }
  if (current) setAside(book, current);
  return putOn(book, listId, { at, ...(listId === 'reading' && localDay(at) && { started: localDay(at) }) });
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
function keepEnded(book, read, id) {
  const entry = read.listed;
  const stands = read.state === 'abandoned'
    ? readsOf(book).some((r) => r.state === 'abandoned' && !blank(r))
    : readsOf(book).some((r) => r.state === 'finished' && (r.date || r.review?.rating != null || r.review?.draft));
  if (stands) return;
  const started = typeof entry?.started === 'string' ? entry.started : '';
  const date = started && typeof entry.at === 'string' ? localDay(entry.at) : '';
  if (blank(read)) {
    Object.assign(read, { id, date });
    delete read.ed;
    delete read.listed;
    if (started) read.started = started; else delete read.started;
  } else readsOf(book).push({ id, state: read.state, ...(started && { started }), date });
}

/**
 * Start reading: a new read, from the beginning (how far an earlier read got is not this one's), of
 * edition `ed` when given, else of the one it was meant to be of. A planned read is the one that starts.
 * Earlier reads are not touched: this is also how a book is read again.
 */
export function start(book, { at = now(), ed = null, group = STATUS, id = makeId() } = {}) {
  const meant = editionOf(book, ed) || mainEdition(book);
  const current = listedRead(book);
  if (current && !OPEN.has(current.state)) keepEnded(book, current, id);
  for (const read of readsOf(book)) delete read.progress;
  for (const key of PROGRESS) delete book[key];
  if (meant && (book.editions || []).length > 1) book.main = meant.id;
  return move(book, 'reading', { at, group });
}

/**
 * How far the read going on got: `percent` (0–100), else `pages` or `left` (an audiobook's time left,
 * as the app writes it). A percentage keeps what it comes to in pages or time when that is known.
 */
export function progress(book, { percent = null, pages = null, left = null } = {}) {
  const listed = listedRead(book);
  const read = listed && OPEN.has(listed.state) ? listed : null;
  const said = read ? (read.progress ||= {}) : book;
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
 * Writes `fields` (text, date, rating, ed) into read `id`, or into a new one with that id. Saved undated
 * while the book is being read (`midway`), it is the words begun for the read going on, which finishing
 * it completes (draft); dated, it is a read of its own. → the read.
 */
export function edit(book, id, fields, { midway = false } = {}) {
  const read = readFor(book, id);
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
      const next = { id: `${book.id}-open`, ...(book.main && { ed: book.main }), state: read.state, date: '', listed, ...(got && { progress: got }) };
      if (read.state === 'reading' && typeof listed.started === 'string') next.started = listed.started;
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
  if (written) {
    if (listId === 'abandoned') written.state = 'abandoned';
    else if (written.state !== 'abandoned') written.state = 'finished';
    written.date = day;
    if (written.review) delete written.review.draft;
    if (started) written.started = started;
  }
  if (going && going !== written) setAside(book, going);
  else if (going) delete going.listed;
  const target = move(book, listId, { at, group });
  if (!written && started) {
    target.listed = { ...target.listed, started };
    if (!target.started) target.started = started;
  }
  return settle(book);
}

/**
 * Finished: the read going on ends on Read, on `day` (today, here). Its read is `review` (an id; null:
 * none), else the one with words begun; it gets the day and the day the read started.
 */
export function finish(book, { review, day = localDay(), group = STATUS, at = now() } = {}) {
  const going = readGoingOn(book);
  const written = review === undefined ? (going?.review?.draft ? going : null) : review === null ? null : readById(book, review);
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
    written = going;
    written.id = id;
    delete written.ed;
  } else if (!written) {
    readsOf(book).push(written = { id, state: 'abandoned', date: day });
  }
  return end(book, 'abandoned', written, { day, at, group, started: startOf(going.listed) });
}

/* --------------------------------------------- the shape the app keeps */

/** Does `op` on the book as reads and puts the result back into `book` itself (never a copy: the Fisherman review). */
function onReads(book, op) {
  const reads = toReads(book);
  const result = op(reads);
  const kept = fromReads(reads);
  for (const key of Object.keys(book)) delete book[key];
  Object.assign(book, kept);
  return result;
}

/** Newest read first; reviews without a reading date after those. */
export function sortedReviews(book) {
  return [...(book.reviews || [])].sort((a, b) => (!a.date - !b.date) || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** The book's `rating`, shown in lists: that of the latest review that gives one. */
export function settleRating(book) {
  const rated = sortedReviews(book).find((r) => r.rating != null);
  if (rated) book.rating = rated.rating; else delete book.rating;
  return book;
}

/** The review with this id, in the book as it is (never a copy handed out earlier: the lost Fisherman review). */
export const reviewById = (book, id) => (book.reviews || []).find((r) => r.id === id) || null;

/** The review begun for the read going on, if any. */
export const draftOf = (book) => (book.lists?.reading ? (book.reviews || []).find((r) => r.begun && !r.date) || null : null);

/**
 * What Mark as read opens on: the review begun for the read going on, else the book's undated one
 * (its sentence). The draft first: a sentence that came earlier in the book's reviews is what the book
 * is about, not what you wrote about this read (outside review of 3.7.0, 2.1).
 */
export const undated = (book) => draftOf(book)
  || (book.reviews || []).find((r) => !r.date && !r.dnf && !r.begun && r.rating == null && String(r.text ?? '').trim()) || null;

/**
 * The review Add review is for. While a book is being read (again), the read going on: the review
 * begun for it, else a new one (null), never an earlier read (review of 3.0.1: a reread's review
 * went to the read of 2023, and would have been published to that post). Otherwise the latest read
 * that has only its date (marked as read, nothing said), else a new one.
 */
export function reviewTarget(book) {
  if (book.lists?.reading) return draftOf(book);
  return sortedReviews(book).find((r) => r.date && !r.text && r.rating == null) || null;
}

/** The day the read going on began: as said when it began, else (begun before 3.2) the day of its time here. */
export const startedDay = (book) => startOf(book.lists?.reading);

/** On reading list `id`, off the others of `group` (move, on the book as kept). */
export const moveTo = (book, id, { at = now(), group = STATUS } = {}) => (onReads(book, (b) => move(b, id, { at, group })), book);
/** Start reading, or read again (start). */
export const startReading = (book, { at = now(), ed = null, group = STATUS, id = makeId() } = {}) => (onReads(book, (b) => start(b, { at, ed, group, id })), book);
export const startReread = startReading;
/** Read, I don't know when (readUndated). */
export const markReadUndated = (book, { at = now(), group = STATUS } = {}) => (onReads(book, (b) => readUndated(b, { at, group })), book);
/** How far the read going on got (progress). */
export const updateProgress = (book, said = {}) => (onReads(book, (b) => progress(b, said)), book);
/** Writes `fields` into review `id` (edit). → the review, in the book as it now is. */
export function editReading(book, id, fields, { midway = false } = {}) {
  onReads(book, (b) => edit(b, id, fields, { midway }));
  return reviewById(book, id);
}
/** Begin (or go on with) the review of the read going on (draft). → the review. */
export function saveDraft(book, id, fields) {
  onReads(book, (b) => draft(b, id, fields));
  return reviewById(book, id);
}
/** Finished (finish). */
export const finishReading = (book, { review, day = localDay(), group = STATUS, at = now() } = {}) => (onReads(book, (b) => finish(b, { review, day, group, at })), book);
/** Given up (giveUp). */
export const abandonReading = (book, { day = localDay(), group = STATUS, id = makeId(), at = now() } = {}) => (onReads(book, (b) => giveUp(b, { day, group, id, at })), book);
