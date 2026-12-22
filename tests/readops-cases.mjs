// The books and steps tests/readops.test.mjs runs both ways: today's operations on the shape the app
// keeps (tests/kept-reading.mjs) and the operations on reads (reading.js), through toReads/fromReads.
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('./fixtures/reads/', import.meta.url);
const AT = '2026-12-01T08:00:00.000Z', LATER = '2026-12-18T19:00:00.000Z';
const two = [{ id: 'e1', format: 'paper' }, { id: 'e2', format: 'audiobook' }];
// A book the shape kept before can't follow once something is done to it (a reread with nothing said yet, or
// ended without a day: only the list's entry stands for it there; a start day said not to be known) is a fixture for toReads and fromReads, not a case here.
export const NOT_KEPT = new Set(['reread-without-a-day.json', 'reread-id-kept.json', 'two-reads-without-a-day.json', 'reread-rated-without-a-day.json', 'start-not-known.json']);
export const BOOKS = [
  ...readdirSync(dir).filter((n) => n.endsWith('.json') && !NOT_KEPT.has(n)).map((name) => [name, JSON.parse(readFileSync(new URL(name, dir), 'utf8')).before]),
  ['nothing', { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} }],
  ['no lists at all', { id: 'm', v: 2, title: 'M', editions: [{ id: 'e1' }] }],
  ['read once, dated', { id: 'b', v: 2, title: 'Spread Me', editions: two, main: 'e1', rating: 8, lists: { read: { at: '2023-04-02T18:00:00.000Z' } },
    reviews: [{ id: 'r2023', ed: 'e1', date: '2023-04-02', rating: 8, text: 'The first time.', started: '2023-03-20', boeken: 'post-2023' }] }],
  ['to read, sentence without post', { id: 't', v: 2, title: 'T', editions: two, main: 'e2', lists: { 'to-read': { at: '2026-11-01T10:00:00.000Z' } },
    reviews: [{ id: 's', ed: 'e2', date: '', rating: null, text: 'What it is about.' }] }],
  ['read, sentence with a post', { id: 'p', v: 2, title: 'P', editions: [{ id: 'e1' }], lists: { read: { at: '2025-01-01T10:00:00.000Z' } },
    reviews: [{ id: 's', ed: 'e1', date: '', rating: null, text: 'About it.', boeken: 'p-post' }, { id: 'r1', ed: 'e1', date: '2025-01-01', rating: 6, text: '' }] }],
  ['given up, nothing written', { id: 'g', v: 2, title: 'G', editions: [{ id: 'e1' }], lists: { abandoned: { at: '2026-10-01T10:00:00.000Z', started: '2026-09-20' } } }],
  ['on a reading list of his own too', { id: 'c', v: 2, title: 'C', editions: [{ id: 'e1' }], lists: { 'to-read': { at: '2026-11-01T10:00:00.000Z' }, kitchen: { at: 'x' }, later: { at: 'y' } } }],
  ['reading with progress', { id: 'q', v: 2, title: 'Q', editions: [{ id: 'e1', pages: 300 }], lists: { reading: { at: '2026-11-20T10:00:00.000Z', started: '2026-11-20' } }, pagesRead: 90 }],
];
export const GROUP = ['to-read', 'reading', 'read', 'abandoned', 'later'];

// Each step as the app takes it (app.js: bookActions, finishRead, openReviewForm, the progress form);
// `n`, the step's place in its sequence, makes the ids a new read is given new each time, as the app's are.
/** Whether the book is being read: asked of reading.js where it can say (a book as reads), else of the lists as kept. */
const reading = (M, b) => (M.readingList ? M.readingList(b) === 'reading' : !!b.lists?.reading);
export const STEPS = {
  start: (M, b, n) => M.startReading(b, { at: AT, id: `k${n}`, group: GROUP }),
  'start the audiobook': (M, b, n) => M.startReading(b, { at: AT, ed: 'e2', id: `k${n}`, group: GROUP }),
  'progress in percent': (M, b) => M.updateProgress(b, { percent: 40, pages: 120 }),
  'progress in pages': (M, b) => M.updateProgress(b, { pages: 50 }),
  'Add review midway': (M, b, n) => { const target = M.reviewTarget(b); M.editReading(b, target?.id || `w${n}`, { date: '', rating: 7, text: 'Begun.', ed: 'e1' }, { midway: reading(M, b) }); },
  'Mark as read': (M, b, n) => {
    const w = M.undated(b);
    if (w?.begun && reading(M, b)) return M.finishReading(b, { review: w.id, group: GROUP, at: LATER });
    const id = w?.id || `w${n}`;
    M.editReading(b, id, { date: '2026-12-18', rating: 8, text: w?.text || 'Done.', ed: 'e1' });
    M.finishReading(b, { review: id, day: '2026-12-18', group: GROUP, at: LATER });
  },
  // Nothing said and no day (the form left empty, its date cleared): the app's only finish without a review.
  'Mark as read, nothing said': (M, b, n) => M.finishReading(b, { review: null, day: '', group: GROUP, at: LATER, id: `d${n}` }),
  'Did not finish': (M, b, n) => M.abandonReading(b, { day: '2026-12-12', id: `g${n}`, group: GROUP, at: LATER }),
  'edit the latest read': (M, b) => { const r = M.sortedReviews(b).find((x) => x.date); if (r) M.editReading(b, r.id, { date: r.date, rating: 3, text: 'Edited.', ed: r.ed }); },
  'back on Read': (M, b) => M.moveTo(b, 'read', { at: LATER, group: GROUP }),
  'on To read': (M, b, n) => M.moveTo(b, 'to-read', { at: LATER, group: GROUP, ...(M.readingList ? { id: `m${n}` } : { read: `m${n}` }) }),
};

/** `x` with one name for the read of book `id` that only its list spoke of: the operations on the shape
 *  kept before call it after the list it is on now (`<book>-read`), those on reads leave it the id it had, so
 *  the read begun after it (`k1`, STEPS) finds `<book>-open` taken. */
export const oneName = (x, id) => JSON.parse(JSON.stringify(x).replaceAll(new RegExp(`"(${id}-(open|read|abandoned)|k\\d)"`, 'g'), `"${id}-list"`));

/** A book as the sync stores it (reads), back in the shape the app keeps; no reviews and an empty list of them are the same.
 *  Nor which read an entry speaks of (`read`, fromReads): the operations on the shape kept before never said it. */
export function stored(book, { toReads, fromReads }) {
  const out = fromReads(toReads(book));
  for (const entry of Object.values(out.lists || {})) delete entry.read;
  if (Array.isArray(out.reviews) && !out.reviews.length) delete out.reviews;
  return out;
}
