// Today's operations on the shape the app keeps (reading.js up to 3.10.0), kept here as the oracle:
// stage 1 of docs/plans/app-on-reads-plan.md does each of them on reads, and through toReads/fromReads
// must give the same book as these did (tests/readops.test.mjs). `at` added to finish and give up, so
// a test can say the time.
import { localDay, mainEdition, editionOf, STATUS } from '../works.js';

/** How far the read going on got: the book's own fields, of that read alone (toReads puts them on it). */
export const PROGRESS = ['progressUnit', 'percentRead', 'pagesRead', 'durationLeft'];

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
  || (book.reviews || []).find((r) => !r.date && !r.dnf && !r.begun && !r.read && r.rating == null && String(r.text ?? '').trim()) || null;

const makeId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/**
 * The read the book's list says ended (Read, Did not finish) when no review stands for it: that read
 * as a review of its own (no text, no rating), so starting the book again does not take it away with
 * the list entry (outside review of 3.7.0, 2.2). Its day is the day the list entry was made when
 * Folio ended the read (the entry says when it started), else not said: never a day made up.
 */
/**
 * Leaving Read or Did not finish, the day the read began, on the list entry, stays with the read it
 * is (as toReads gives it), never a day after it ended (3.15.2).
 */
function startedToRead(book, on) {
  const day = book.lists?.[on]?.started;
  if (typeof day !== 'string' || !day) return;
  const latest = (book.reviews || []).filter((r) => (on === 'abandoned' ? r.dnf : !r.dnf) && (r.date || r.rating != null || r.begun || r.read))
    .sort((x, y) => (String(x.date || '') < String(y.date || '') ? -1 : String(x.date || '') > String(y.date || '') ? 1 : 0)).at(-1);
  if (latest && !latest.started && !(latest.date && day > latest.date)) latest.started = day;
}

export function keepEnded(book, { id = makeId() } = {}) {
  const lists = book.lists || {};
  const on = lists.abandoned ? 'abandoned' : lists.read ? 'read' : null;
  if (!on) return null;
  const reviews = book.reviews || [];
  // Words alone stand for a read where they are one (`read`, not the book's sentence: outside review of 3.14.0, 3.2).
  const entry = lists[on];
  const started = typeof entry?.started === 'string' ? entry.started : '';
  // Begun after the latest of its kind ended, it is a read of its own all the same (3.15.2: a reread ended without a day).
  const stands = (on === 'abandoned' ? reviews.filter((r) => r.dnf) : reviews.filter((r) => !r.dnf && (r.date || r.rating != null || r.begun || r.read)))
    .some((r) => !(started && r.date && started > r.date));
  if (stands) return null;
  const date = started && typeof entry.at === 'string' ? localDay(entry.at) : '';
  // Under the id the read had (3.15.2: a read keeps its id; the one made from the list is `<book>-<list>`).
  const review = { id: `${book.id}-${on}`, date, rating: null, text: '', ...(on === 'abandoned' && { dnf: true }), ...(started && { started }) };
  (book.reviews ||= []).push(review);
  return review;
}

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
export function startedDay(book) {
  const entry = book.lists?.reading;
  return typeof entry?.started === 'string' && entry.started ? entry.started : typeof entry?.at === 'string' ? localDay(entry.at) : '';
}

/**
 * Puts the book on reading list `id`, off the others of `group`. An entry it already has stays as it
 * is (its time, its start day); a read begun keeps the calendar day it began here.
 */
export function moveTo(book, id, { at = new Date().toISOString(), group = STATUS, read = undefined } = {}) {
  // A read that ended stays when another is planned or begins (outside review of 3.14.0, 3.2).
  if (id === 'to-read' || id === 'reading') keepEnded(book, { id: read });
  for (const on of ['read', 'abandoned']) if (on !== id) startedToRead(book, on);
  // Words begun, set aside as a read that ended (Read, Did not finish by the list): with the day it began (3.15.2).
  const begun = (id === 'read' || id === 'abandoned') && draftOf(book);
  if (begun && !begun.started && startedDay(book)) begun.started = startedDay(book);
  // Taken up again, they begin anew, on the day the list says.
  if (id === 'reading' || id === 'to-read') for (const r of book.reviews || []) if (r.begun && !r.date) delete r.started;
  const on = { ...(book.lists || {}) };
  for (const other of group) if (other !== id) delete on[other];
  on[id] ??= { at, ...(id === 'reading' && localDay(at) && { started: localDay(at) }) };
  book.lists = on;
  return book;
}

/**
 * Start reading: a new read, from the beginning (how far an earlier read got is not this one's),
 * of edition `ed` when given, else of the one it was meant to be of. Earlier reads are not touched:
 * this is also how a book is read again (startReread).
 */
export function startReading(book, { at, ed = null, group, id } = {}) {
  const meant = editionOf(book, ed) || mainEdition(book);
  for (const key of PROGRESS) delete book[key];
  moveTo(book, 'reading', { at, group, read: id });   // keeps the read that ended
  if (meant && (book.editions || []).length > 1) book.main = meant.id;
  return book;
}

/** Read again: a book read before starts a read of its own; its earlier reads keep their reviews and days. */
export const startReread = startReading;

/**
 * How far the read going on got: `percent` (0–100), else `pages` or `left` (an audiobook's time left,
 * as the app writes it). A percentage keeps what it comes to in pages or time when that is known.
 */
export function updateProgress(book, { percent = null, pages = null, left = null } = {}) {
  if (percent != null) {
    book.progressUnit = 'percent';
    book.percentRead = percent;
    if (left != null) book.durationLeft = left;
    else if (pages != null) book.pagesRead = pages;
    return book;
  }
  if (left != null) book.durationLeft = left;
  if (pages != null) book.pagesRead = pages;
  delete book.progressUnit;
  delete book.percentRead;
  return book;
}

/**
 * The read ends on `id` (read, abandoned): the book goes there, and the day it started stays with the
 * read, on its review when it has one, else on the list entry (works.js toReads reads both).
 */
export function endRead(book, id, review = null, { group, at, keep = false } = {}) {
  const started = startedDay(book);
  moveTo(book, id, { group, ...(at && { at }) });
  if (!started || keep) return book;
  if (review) review.started = started; else book.lists[id] = { ...book.lists[id], started };
  return book;
}

/**
 * Writes `fields` (text, date, rating, ed) into review `id` of the book, or into a new one with that
 * id. Saved undated while the book is being read (`midway`), it is the review begun for that read,
 * which finishing it completes (saveDraft); dated, it is a read of its own. → the review.
 */
export function editReading(book, id, fields, { midway = false } = {}) {
  const reviews = (book.reviews ||= []);
  // The first words begun for the read going on are that read's, under the id it has (3.15.2).
  // (Not where the book's sentence holds the read's post: the words are a read of their own beside it.)
  const sentenceHolds = reviews.some((r) => !r.date && !r.begun && !r.read && r.rating == null && (r.boeken || r.url));
  const going = midway && book.lists?.reading && !reviewById(book, id) && !draftOf(book) && !sentenceHolds;
  if (going && !reviewById(book, `${book.id}-open`)) id = `${book.id}-open`;
  let review = reviewById(book, id);
  if (!review) reviews.push(review = { id });
  Object.assign(review, fields);
  if (midway && !review.date) review.begun = true; else delete review.begun;
  settleRating(book);
  return review;
}

/** Begin (or go on with) the review of the read going on: undated until the read ends. */
export function saveDraft(book, id, fields) {
  const { date, ...rest } = fields;
  return editReading(book, id, { ...rest, date: '' }, { midway: true });
}

/**
 * Finished: the read going on ends on Read, on `day` (today, here). Its review is `review` (an id; null:
 * none), else the one begun for it; it gets the day and the day the read started.
 */
export function finishReading(book, { review, day = localDay(), group, at } = {}) {
  const written = review === undefined ? draftOf(book) : review === null ? null : reviewById(book, review);
  if (written) { written.date = day; delete written.begun; }
  // Nothing said while words were begun: they stay as they are, with the day the read began (3.15.2).
  const begun = !written && draftOf(book);
  if (begun) { const started = startedDay(book); if (started) begun.started = started; endRead(book, 'read', null, { group, at, keep: true }); return settleRating(book); }
  endRead(book, 'read', written, { group, at });
  return settleRating(book);
}

/**
 * Given up: the read going on ends on Did not finish, on `day`. A review begun while reading is
 * this read's, given up that day, as Mark as read finishes one: one read, not a finished one beside
 * it (review of 3.0.1). Without one, the read is a review of its own all the same, with no text and
 * no rating: given up that day, kept when the book is started again (outside review of 3.7.0, 2.2).
 */
export function abandonReading(book, { day = localDay(), group, id = makeId(), at } = {}) {
  if (!book.lists?.reading) return moveTo(book, 'abandoned', { group, at });
  // Of the edition it was read in (outside review of 3.14.0, 3.3).
  const written = draftOf(book) || editReading(book, id, { date: day, rating: null, text: '', ...(book.main && { ed: book.main }) });
  written.date = day; written.dnf = true; delete written.begun;
  endRead(book, 'abandoned', written, { group, at });
  return settleRating(book);
}
