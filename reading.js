// What happens to a read, as operations (the outside review of 3.0.1, section 7): start one, say how
// far it got, begin its review, finish it, give it up, change it, read the book again. Each acts on
// one read, found by its id, and leaves the others as they were; the read keeps its identity from the
// day it starts (its list entry) to the day it ends (its review, which takes the start day along).
//
// They work on the book in the shape the app keeps (reviews and lists, works.js fromReads), which is
// how app.js and the sync still see it; works.js toReads gives the same book as reads. Nothing here
// saves, draws or asks: app.js does, around these. `group`: the ids of the reading lists, of which a
// book is on one at most (app.js passes its own, which can hold a list put back by ensureFixedLists).
import { localDay, mainEdition, editionOf, STATUS } from './works.js';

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

/** The book's undated review: one begun while reading (`begun`), or its sentence. Finishing the read completes it. */
export const undated = (book) => sortedReviews(book).find((r) => !r.date && !r.dnf) || null;

/** The review begun for the read going on, if any. */
export const draftOf = (book) => (book.lists?.reading ? (book.reviews || []).find((r) => r.begun && !r.date) || null : null);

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
export function moveTo(book, id, { at = new Date().toISOString(), group = STATUS } = {}) {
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
export function startReading(book, { at, ed = null, group } = {}) {
  const meant = editionOf(book, ed) || mainEdition(book);
  for (const key of PROGRESS) delete book[key];
  moveTo(book, 'reading', { at, group });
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
export function endRead(book, id, review = null, { group } = {}) {
  const started = startedDay(book);
  moveTo(book, id, { group });
  if (!started) return book;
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
export function finishReading(book, { review, day = localDay(), group } = {}) {
  const written = review === undefined ? draftOf(book) : review === null ? null : reviewById(book, review);
  if (written) { written.date = day; delete written.begun; }
  endRead(book, 'read', written, { group });
  return settleRating(book);
}

/**
 * Given up: the read going on ends on Did not finish, on `day`. A review begun while reading is
 * this read's, given up that day, as Mark as read finishes one: one read, not a finished one beside
 * it (review of 3.0.1). Without one, the list entry keeps the day it started.
 */
export function abandonReading(book, { day = localDay(), group } = {}) {
  if (!book.lists?.reading) return moveTo(book, 'abandoned', { group });
  const written = draftOf(book);
  if (written) { written.date = day; written.dnf = true; delete written.begun; }
  endRead(book, 'abandoned', written, { group });
  return settleRating(book);
}
