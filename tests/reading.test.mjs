// What happens to a read (reading.js): each operation acts on one read and leaves the others as they
// were. Seen through works.js toReads, the shape the sync and the server keep.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../reading.js';
import { toReads } from '../works.js';

process.env.TZ = 'Europe/Brussels';
const readBefore = { id: 'r2023', ed: 'e1', date: '2023-04-02', rating: 8, text: 'The first time.', started: '2023-03-20', boeken: 'post-2023' };
const book = (extra = {}) => ({
  id: 'b', v: 2, title: 'Spread Me', editions: [{ id: 'e1' }, { id: 'e2', format: 'audiobook' }], main: 'e1',
  reviews: [structuredClone(readBefore)], rating: 8, lists: { read: { at: '2023-04-02T18:00:00.000Z' } }, ...extra,
});
const reads = (b) => toReads(b).reads.map((r) => ({ id: r.id, state: r.state, started: r.started, date: r.date, rating: r.review?.rating ?? null, draft: !!r.review?.draft }));

test('a reread starts a read of its own, from the beginning, on its local day; the earlier one is untouched', () => {
  const b = book({ pagesRead: 312 });
  R.startReread(b, { at: '2026-12-17T23:30:00.000Z', ed: 'e2' });   // half past midnight in Brussels
  assert.deepEqual(b.lists, { reading: { at: '2026-12-17T23:30:00.000Z', started: '2026-12-18' } });
  assert.equal(b.pagesRead, undefined);
  assert.equal(b.main, 'e2');
  assert.deepEqual(b.reviews, [readBefore]);
  assert.equal(R.startedDay(b), '2026-12-18');
});

test('Add review during a reread is for the read going on, never the earlier one (finding 3)', () => {
  const b = book();
  R.startReread(b, { at: '2026-12-10T08:00:00.000Z' });
  assert.equal(R.reviewTarget(b), null);   // a new review, not r2023
  R.saveDraft(b, 'r-new', { text: 'Better the second time.', rating: 9, ed: 'e1' });
  assert.equal(R.reviewTarget(b).id, 'r-new');
  assert.deepEqual(reviewOf(b, 'r2023'), readBefore);
  assert.equal(b.rating, 8);   // undated, the draft comes after the dated reads: the book keeps its rating until the read ends
  R.finishReading(b, { day: '2026-12-18' });
  assert.deepEqual(reads(b), [
    { id: 'r2023', state: 'finished', started: '2023-03-20', date: '2023-04-02', rating: 8, draft: false },
    { id: 'r-new', state: 'finished', started: '2026-12-10', date: '2026-12-18', rating: 9, draft: false },
  ]);
  assert.equal(b.rating, 9);
  assert.deepEqual(reviewOf(b, 'r2023'), readBefore);
});
const reviewOf = (b, id) => b.reviews.find((r) => r.id === id);

test('Did not finish with a review begun is one read, given up, with its start day (finding 4)', () => {
  const b = book();
  R.startReread(b, { at: '2026-12-01T08:00:00.000Z' });
  R.saveDraft(b, 'r-new', { text: 'Not this time.', rating: 5 });
  R.abandonReading(b, { day: '2026-12-18' });
  assert.deepEqual(reads(b), [
    { id: 'r2023', state: 'finished', started: '2023-03-20', date: '2023-04-02', rating: 8, draft: false },
    { id: 'r-new', state: 'abandoned', started: '2026-12-01', date: '2026-12-18', rating: 5, draft: false },
  ]);
  assert.equal(Object.keys(b.lists).join(), 'abandoned');
  assert.equal(reviewOf(b, 'r-new').begun, undefined);
});

test('Did not finish without a review keeps the start day on the list entry', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} };
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z' });
  R.abandonReading(b, { day: '2026-12-18' });
  assert.equal(b.lists.abandoned.started, '2026-12-01');
  assert.deepEqual(reads(b).map((r) => [r.state, r.started]), [['abandoned', '2026-12-01']]);
});

test('a review begun while reading is a draft of that read until it ends', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} };
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z' });
  R.saveDraft(b, 'd', { text: 'So far…', rating: 7, date: '2026-12-02' });   // a draft has no day yet
  assert.equal(reviewOf(b, 'd').date, '');
  assert.equal(reviewOf(b, 'd').begun, true);
  assert.deepEqual(reads(b).map((r) => [r.state, r.draft]), [['reading', true]]);
  R.finishReading(b, { day: '2026-12-05' });
  assert.deepEqual(reads(b), [{ id: 'd', state: 'finished', started: '2026-12-01', date: '2026-12-05', rating: 7, draft: false }]);
});

test('finishing with a review written then (Mark as read in the form) gives it the start day', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} };
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z' });
  R.editReading(b, 'f', { text: 'Done.', date: '2026-12-04', rating: 6 });
  R.finishReading(b, { review: 'f', day: '2026-12-04' });
  assert.deepEqual(reads(b), [{ id: 'f', state: 'finished', started: '2026-12-01', date: '2026-12-04', rating: 6, draft: false }]);
});

test('finishing with no review leaves a review begun alone when told so', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} };
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z' });
  R.saveDraft(b, 'd', { text: 'So far…' });
  R.finishReading(b, { review: null, day: '2026-12-05' });
  assert.equal(reviewOf(b, 'd').begun, true);
  assert.equal(b.lists.read.started, '2026-12-01');
});

test('editing a read changes that read only, found by its id', () => {
  const b = book();
  R.editReading(b, 'r2023', { rating: 9 });
  assert.equal(reviewOf(b, 'r2023').rating, 9);
  assert.equal(reviewOf(b, 'r2023').text, 'The first time.');
  assert.equal(b.rating, 9);
});

test('progress belongs to the read going on: a percentage, or pages, or time left', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} };
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z' });
  R.updateProgress(b, { percent: 40, pages: 120 });
  assert.deepEqual([b.progressUnit, b.percentRead, b.pagesRead], ['percent', 40, 120]);
  R.updateProgress(b, { pages: 150 });
  assert.deepEqual([b.progressUnit, b.percentRead, b.pagesRead], [undefined, undefined, 150]);
  R.startReading(b, { at: '2026-12-10T08:00:00.000Z' });   // already reading: same read, but from the start
  assert.equal(b.lists.reading.at, '2026-12-01T08:00:00.000Z');
});

test('a book is on one reading list at most, of the group given', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: { 'to-read': { at: 'x' }, kitchen: { at: 'y' } } };
  R.moveTo(b, 'reading', { at: '2026-12-01T08:00:00.000Z' });
  assert.deepEqual(Object.keys(b.lists).sort(), ['kitchen', 'reading']);
});
