// What goes in an export: which books, which lists may be named, and what is said of a review and a
// rating. The same rules for every file (JSON, the Goodreads CSV, the websites); app.js and
// goodreads.js write the files. A backup is not an export: it holds everything. Pure, no DOM.
import { shelves } from './works.js';
import { sortedReviews } from './reading.js';

/**
 * The books an export is of, in the order of the shelf. `scope`: 'all', the whole shelf; 'screen' or
 * 'picked', the books shown now or those selected (`these`); 'lists', those on a list in `picked` (a Set
 * of ids).
 */
export function booksIn(books, scope, { these = [], picked = new Set() } = {}) {
  if (scope === 'all') return books;
  if (scope === 'lists') return books.filter((b) => { const on = shelves(b); return [...picked].some((id) => on[id]); });
  const ids = new Set(these.map((b) => b.id));
  return books.filter((b) => ids.has(b.id));
}

/**
 * The lists an export may name (a Set of ids). A list left out is left out of the file altogether, its
 * name and its notes ("lent to …") too, also for a book that goes in because it is on another list
 * (review of 2.52.2). `named`: whether an export that isn't of chosen lists says which lists a book is on.
 */
export const listsNamed = (scope, lists, { picked = new Set(), named = true } = {}) => (scope === 'lists' ? new Set(picked) : new Set(named ? lists.map((l) => l.id) : []));
/** Whether list `l` may be named; no set given: every list. */
export const exported = (picked) => (l) => !picked || picked.has(l.id);

/**
 * A review begun while reading is still being written: it stays out of every export, its words and
 * its rating, as it stays out of the public library and the booklog, unless `drafts` asks for it
 * (outside review of 3.16.1, 3.3).
 */
export const exportable = (drafts) => (r) => drafts || !r.begun;
/** The book's rating as an export gives it: that of its latest review, a review still being written left out unless asked for. */
export const exportRating = (book, drafts) => (drafts ? book.rating : sortedReviews(book).find((r) => !r.begun && r.rating != null)?.rating) ?? null;
/** The undated review an export may show for a book not read (yet, or again): its sentence, or (asked for) the review begun. */
export const exportNote = (book, drafts) => sortedReviews(book).find((r) => !r.date && r.text?.trim() && exportable(drafts)(r))?.text;
/** The words of read `r` (none: the book as it stands) as an export has them: none when reviews are left out. */
export const exportText = (book, r, { reviews = true, drafts = false } = {}) => (!reviews ? '' : (r ? r.text : exportNote(book, drafts)) || '');
