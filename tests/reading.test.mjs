// What happens to a read (reading.js): each operation acts on one read and leaves the others as they
// were. Seen through works.js toReads, the shape the sync and the server keep.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../reading.js';
import { toReads, fromReads } from '../works.js';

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
  // The first words are the read going on's, under its id (3.15.2: they were a new read in its place).
  const going = R.saveDraft(b, 'r-new', { text: 'Better the second time.', rating: 9, ed: 'e1' }).id;
  assert.equal(going, 'b-open');
  assert.equal(R.reviewTarget(b).id, going);
  assert.deepEqual(reviewOf(b, 'r2023'), readBefore);
  assert.equal(b.rating, 8);   // undated, the draft comes after the dated reads: the book keeps its rating until the read ends
  R.finishReading(b, { day: '2026-12-18' });
  assert.deepEqual(reads(b), [
    { id: 'r2023', state: 'finished', started: '2023-03-20', date: '2023-04-02', rating: 8, draft: false },
    { id: going, state: 'finished', started: '2026-12-10', date: '2026-12-18', rating: 9, draft: false },
  ]);
  assert.equal(b.rating, 9);
  assert.deepEqual(reviewOf(b, 'r2023'), readBefore);
});
const reviewOf = (b, id) => b.reviews.find((r) => r.id === id);

test('Did not finish with a review begun is one read, given up, with its start day (finding 4)', () => {
  const b = book();
  R.startReread(b, { at: '2026-12-01T08:00:00.000Z' });
  const going = R.saveDraft(b, 'r-new', { text: 'Not this time.', rating: 5 }).id;
  R.abandonReading(b, { day: '2026-12-18' });
  assert.deepEqual(reads(b), [
    { id: 'r2023', state: 'finished', started: '2023-03-20', date: '2023-04-02', rating: 8, draft: false },
    { id: going, state: 'abandoned', started: '2026-12-01', date: '2026-12-18', rating: 5, draft: false },
  ]);
  assert.equal(Object.keys(b.lists).join(), 'abandoned');
  assert.equal(reviewOf(b, going).begun, undefined);
});

test('Did not finish without a review is a read of its own, given up that day (review of 3.7.0, 2.2)', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} };
  R.startReading(b, { at: '2026-12-10T08:00:00.000Z' });
  R.abandonReading(b, { day: '2026-12-12', id: 'gave-up' });
  assert.deepEqual(reviewOf(b, 'gave-up'), { id: 'gave-up', date: '2026-12-12', rating: null, text: '', dnf: true, started: '2026-12-10' });
  assert.deepEqual(reads(b), [{ id: 'gave-up', state: 'abandoned', started: '2026-12-10', date: '2026-12-12', rating: null, draft: false }]);
  // Started again: the attempt given up stays, beside the read going on.
  R.startReading(b, { at: '2026-12-15T08:00:00.000Z' });
  assert.deepEqual(reads(b).map((r) => [r.id, r.state, r.started, r.date]), [
    ['gave-up', 'abandoned', '2026-12-10', '2026-12-12'],
    ['n-open', 'reading', '2026-12-15', ''],
  ]);
});

test('starting again a book given up before 3.7.1, without a review, keeps that read (review of 3.7.0, 2.2)', () => {
  // Given up in Folio: its list entry says when it started, so when it was made is the day it ended.
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], reviews: [{ id: 's', date: '', rating: null, text: 'What it is about.' }],
    lists: { abandoned: { at: '2026-12-12T09:00:00.000Z', started: '2026-12-10' } } };
  // Under the id it has as a read, the one its list gives it (3.15.2: a read keeps its id).
  R.startReading(b, { at: '2026-12-15T08:00:00.000Z', id: 'kept' });
  assert.deepEqual(reviewOf(b, 'n-abandoned'), { id: 'n-abandoned', date: '2026-12-12', rating: null, text: '', dnf: true, started: '2026-12-10' });
  // Put there some other way (an import): when it ended is not known, and not made up.
  const c = { id: 'c', v: 2, title: 'C', editions: [{ id: 'e1' }], lists: { abandoned: { at: '2020-01-01T09:00:00.000Z' } } };
  R.startReading(c, { at: '2026-12-15T08:00:00.000Z', id: 'kept' });
  assert.deepEqual(reviewOf(c, 'c-abandoned'), { id: 'c-abandoned', date: '', rating: null, text: '', dnf: true });
  // A read that has its review already gets no second one.
  const d = book();
  R.startReread(d, { at: '2026-12-15T08:00:00.000Z' });
  assert.deepEqual(d.reviews, [readBefore]);
});

test('Mark as read finishes the review begun, not the sentence before it (review of 3.7.0, 2.1)', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {},
    reviews: [{ id: 's', date: '', rating: null, text: 'A novel about a lighthouse.', boeken: 'n', url: '/n/' }] };
  assert.equal(R.undated(b).id, 's');   // not reading, nothing begun: the sentence
  R.startReading(b, { at: '2026-12-10T08:00:00.000Z' });
  R.saveDraft(b, 'mine', { text: 'I loved the keeper.', rating: 8 });
  assert.equal(R.undated(b).id, 'mine');
  // As reads: the draft is the read going on; the sentence stays the book's, with its post.
  const kept = toReads(b);
  assert.deepEqual(kept.reads.map((r) => [r.id, r.state, !!r.review?.draft]), [['mine', 'reading', true]]);
  assert.equal(kept.synopsis, 'A novel about a lighthouse.');
  assert.deepEqual(fromReads(kept), b);
  R.finishReading(b, { day: '2026-12-18' });
  assert.deepEqual(reads(b).map((r) => [r.id, r.state, r.date, r.rating]), [['mine', 'finished', '2026-12-18', 8]]);
  assert.equal(reviewOf(b, 's').text, 'A novel about a lighthouse.');
});

test('the sentence is what Mark as read opens on, never an earlier read kept without words', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: { reading: { at: 'x', started: '2026-12-01' } },
    reviews: [{ id: 'old', date: '', rating: 6, text: '' }, { id: 'kept', date: '', rating: null, text: '' }] };
  assert.equal(R.undated(b), null);
});

test('a review begun while reading is a draft of that read until it ends', () => {
  const b = { id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} };
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z' });
  const d = R.saveDraft(b, 'd', { text: 'So far…', rating: 7, date: '2026-12-02' }).id;   // a draft has no day yet
  assert.equal(reviewOf(b, d).date, '');
  assert.equal(reviewOf(b, d).begun, true);
  assert.deepEqual(reads(b).map((r) => [r.state, r.draft]), [['reading', true]]);
  R.finishReading(b, { day: '2026-12-05' });
  assert.deepEqual(reads(b), [{ id: d, state: 'finished', started: '2026-12-01', date: '2026-12-05', rating: 7, draft: false }]);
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
  const d = R.saveDraft(b, 'd', { text: 'So far…' }).id;
  R.finishReading(b, { review: null, day: '2026-12-05' });
  assert.equal(reviewOf(b, d).begun, true);
  // The words stay as they were begun, with the day that read began (3.15.2: it was on the list's entry only).
  assert.equal(reviewOf(b, d).started, '2026-12-01');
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

// The outside review of 3.14.0, section 3: a read recorded stays that read, of its edition.
const onReads = (extra = {}) => ({ id: 'u', v: 2, title: 'U', editions: [{ id: 'en' }, { id: 'nl', format: 'ebook' }], main: 'en', reads: [], ...extra });

test('3.14.0 review, 3.2: read without a day, then To read, then read again: the undated read stays', () => {
  for (const toRead of [(b) => R.moveTo(b, 'to-read', { at: '2026-12-02T10:00:00.000Z' }),
    (b) => { b.lists = { 'to-read': { at: '2026-12-02T10:00:00.000Z' } }; R.adopt(b); }]) {   // the book's form
    const b = onReads();
    R.markReadUndated(b, { at: '2026-12-01T10:00:00.000Z' });
    toRead(b);
    R.startReading(b, { at: '2026-12-03T10:00:00.000Z', id: 'again' });
    assert.deepEqual(b.reads.map((r) => [r.state, r.date, !!r.listed]), [['finished', '', false], ['reading', '', true]]);
    assert.equal(R.reviewsOf(b).filter((r) => !r.begun && r.date === '').length, 1, 'shown as Read, not when');
  }
});

test('3.14.0 review, 3.2: words given to an undated read stay that read’s; finishing a reread doesn’t take them', () => {
  const b = onReads();
  R.markReadUndated(b, { at: '2026-12-01T10:00:00.000Z' });
  const first = R.listedRead(b).id;
  R.editReading(b, first, { text: 'Loved it.' });
  R.startReading(b, { at: '2026-12-03T10:00:00.000Z', id: 'again' });
  assert.equal(R.undated(b), null, 'Mark as read opens on nothing of the first read');
  assert.equal(b.reads.length, 2, 'no empty read beside it');
  R.finishReading(b, { review: null, day: '2026-12-10', at: '2026-12-10T10:00:00.000Z' });
  assert.deepEqual(R.readById(b, first).review, { text: 'Loved it.', rating: null });
  assert.equal(R.readById(b, first).date, '');
});

test('3.14.0 review, 3.3: a read given up keeps its edition when another is started', () => {
  const b = onReads();
  R.startReading(b, { at: '2026-12-01T10:00:00.000Z', ed: 'en' });
  R.abandonReading(b, { day: '2026-12-02', id: 'gave', at: '2026-12-02T10:00:00.000Z' });
  R.startReading(b, { at: '2026-12-03T10:00:00.000Z', ed: 'nl' });
  assert.equal(R.readById(b, 'gave').ed, 'en');
  assert.equal(R.readGoingOn(b).ed, 'nl');
});

test('3.14.0 review, 3.3: a planned read that starts is of the edition started', () => {
  const b = onReads();
  R.moveTo(b, 'to-read', { at: '2026-12-01T10:00:00.000Z' });
  R.startReading(b, { at: '2026-12-03T10:00:00.000Z', ed: 'nl' });
  assert.equal(R.readGoingOn(b).ed, 'nl');
  R.abandonReading(b, { day: '2026-12-04', id: 'gave', at: '2026-12-04T10:00:00.000Z' });
  assert.equal(R.readById(b, 'gave').ed, 'nl');
});

test('Another one: the read going on is of the edition chosen, and ends with it (outside review of 3.16.1, 3.4)', () => {
  const b = toReads(book({ reviews: [], rating: undefined, lists: {} }));
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z', ed: 'e1' });
  R.updateProgress(b, { pages: 91 });
  R.saveDraft(b, 'r-new', { text: 'Halfway.', ed: 'e1' });
  assert.equal(R.editionReading(b), 'e1');
  R.switchEdition(b, 'e2');
  assert.equal(b.main, 'e2');
  assert.equal(R.editionReading(b), 'e2');
  R.finishReading(b, { day: '2026-12-20' });
  const done = b.reads.find((r) => r.state === 'finished');
  assert.equal(done.ed, 'e2');
  assert.equal(done.review.text, 'Halfway.');
});

test('Another one before anything is written: the read is of the edition chosen', () => {
  const b = toReads(book({ reviews: [], rating: undefined, lists: {} }));
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z' });
  R.switchEdition(b, 'e2');
  assert.equal(R.editionReading(b), 'e2');
  R.finishReading(b, { review: null, day: '2026-12-20' });
  assert.equal(b.reads.find((r) => r.state === 'finished').ed, 'e2');
});

test('Words begun, written into the read after it ended elsewhere: its day kept, no longer a draft (review of 3.18.0, 2.1)', () => {
  const b = toReads(book({ reviews: [], rating: undefined, lists: {} }));
  R.startReading(b, { at: '2026-12-01T08:00:00.000Z', ed: 'e1' });
  const begun = R.saveDraft(b, 'r-new', { text: 'DraftXYZ', rating: 6, ed: 'e1' });
  R.finishReading(b, { day: '2026-12-20' });   // in the other tab
  const ended = R.readById(b, begun.id);
  assert.equal(ended.state, 'finished');
  R.editReading(b, ended.id, { text: 'DraftXYZ NEWWORDS', rating: 6, date: ended.date, ed: 'e1' }, { midway: false });
  const now = R.readById(b, begun.id);
  assert.deepEqual([now.state, now.date, now.review.text, !!now.review.draft], ['finished', '2026-12-20', 'DraftXYZ NEWWORDS', false]);
  assert.equal(b.reads.filter((r) => r.state === 'finished').length, 1);
});

test('An edition chosen for a book on To read is the one it is read in when started (review of 3.18.0, 2.3)', () => {
  const b = toReads(book({ reviews: [], rating: undefined, lists: {} }));
  R.moveTo(b, 'to-read', { at: '2026-12-01T10:00:00.000Z' });
  R.switchEdition(b, 'e2');
  assert.equal(R.listedRead(b).ed, 'e2');
  R.startReading(b, { at: '2026-12-03T10:00:00.000Z' });
  assert.equal(R.editionReading(b), 'e2');
  R.finishReading(b, { review: null, day: '2026-12-20' });
  assert.equal(b.reads.find((r) => r.state === 'finished').ed, 'e2');
});
