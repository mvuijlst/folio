// Stage 1 of docs/plans/app-on-reads-plan.md: the operations work on a book with reads (reading.js),
// and what the app calls goes through toReads/fromReads. Every book of tests/readops-cases.mjs, every
// sequence of up to three steps: the same book, as the sync stores it, as today's operations on the
// shape the app keeps gave (tests/kept-reading.mjs). Then the operations on reads themselves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../reading.js';
import * as K from './kept-reading.mjs';
import { toReads, fromReads } from '../works.js';
import { BOOKS, STEPS, stored, oneName } from './readops-cases.mjs';

process.env.TZ = 'Europe/Brussels';
const norm = (b) => stored(b, { toReads, fromReads });
const names = Object.keys(STEPS);
let compared = 0, skipped = 0;
const sequences = [[]];
for (let n = 0; n < 3; n++) for (const s of sequences.filter((x) => x.length === n)) for (const k of names) sequences.push([...s, k]);

// A read that ended with nothing said and no day is one of the book's reads, and stays one (its list's
// entry says which: works.js fromReads). The shape kept before had it only while a list spoke of it, and
// lost it or took it for another at the next step: not comparable from there on (as readqueries.test.mjs);
// tests/invariants.test.mjs follows it.
const unsaid = (b) => toReads(b).reads.some((r) => !r.date && !r.review && !r.boeken && (r.state === 'finished' || r.state === 'abandoned'));
for (const [name, book] of BOOKS) {
  test(`readops: ${name}, sequences of up to three steps, as before`, () => {
    for (const seq of sequences.filter((s) => s.length)) {
      let kept = structuredClone(book), apart = false;
      const now = structuredClone(book);
      seq.forEach((step, n) => { apart ||= unsaid(now); STEPS[step](K, kept, n); kept = norm(kept); STEPS[step](R, now, n); });
      if (apart) { skipped += 1; continue; }
      compared += 1;
      assert.deepEqual(oneName(norm(now), book.id), oneName(kept, book.id), seq.join(' > '));
    }
  });
}

test('readops: most sequences are compared', () => assert.ok(compared > skipped * 2, `${compared} compared, ${skipped} not`));

const AT = '2026-12-01T08:00:00.000Z';
const planned = () => toReads({ id: 'b2', v: 2, title: 'Light', boeken: 'light', editions: [{ id: 'e1' }], lists: { 'to-read': { at: '2026-03-01T10:00:00.000Z' } },
  reviews: [{ id: 'r1', ed: 'e1', date: '', rating: null, text: 'A violin teacher.', boeken: 'light-post', url: 'u' }] });

test('readops: a planned read that starts is the same read, with its post; the sentence stays the book’s', () => {
  const b = planned();
  const before = R.listedRead(b);
  const read = R.start(b, { at: AT, id: 'x' });
  assert.equal(read, before);
  assert.equal(read.id, 'r1');
  assert.equal(read.state, 'reading');
  assert.equal(read.boeken, 'light-post');
  assert.equal(read.started, '2026-12-01');
  assert.equal(b.synopsis, 'A violin teacher.');
  assert.equal(R.listOf(b), 'reading');
});

test('readops: dropping a plan takes the planned read away and gives the sentence its post back', () => {
  const b = planned();
  R.dropPlan(b);
  assert.equal(R.listOf(b), null);
  assert.deepEqual(b.reads, []);
  assert.equal(b.synopsis, 'A violin teacher.');
  assert.equal(b.synopsisRef.boeken, 'light-post');
  assert.deepEqual(fromReads(b).reviews, [{ id: 'r1', ed: 'e1', date: '', rating: null, text: 'A violin teacher.', boeken: 'light-post', url: 'u' }]);
});

test('readops: read, I don’t know when is a finished read without a day, on Read', () => {
  const b = toReads({ id: 'n', v: 2, title: 'N', editions: [{ id: 'e1' }], lists: {} });
  const read = R.readUndated(b, { at: AT });
  assert.equal(read.state, 'finished');
  assert.equal(read.date, '');
  assert.equal(R.listOf(b), 'read');
  assert.deepEqual(fromReads(b).lists, { read: { at: AT } });
});

test('readops: progress is the read going on’s, and a new read starts from the beginning', () => {
  const b = toReads({ id: 'q', v: 2, title: 'Q', editions: [{ id: 'e1', pages: 300 }], lists: {} });
  R.start(b, { at: AT });
  R.progress(b, { percent: 40, pages: 120 });
  assert.deepEqual(R.readGoingOn(b).progress, { progressUnit: 'percent', percentRead: 40, pagesRead: 120 });
  R.progress(b, { pages: 150 });
  assert.deepEqual(R.readGoingOn(b).progress, { pagesRead: 150 });
  R.giveUp(b, { day: '2026-12-05', id: 'g', at: '2026-12-05T20:00:00.000Z' });
  R.start(b, { at: '2026-12-10T08:00:00.000Z', id: 'k' });
  assert.equal(R.readGoingOn(b).progress, undefined);
  assert.deepEqual(b.reads.map((r) => [r.id, r.state, r.date, r.started]), [['g', 'abandoned', '2026-12-05', '2026-12-01'], ['q-open', 'reading', '', '2026-12-10']]);
});

test('readops: words begun, then finished, are one read with both days; editing it by id changes only it', () => {
  const b = toReads({ id: 'b', v: 2, title: 'B', editions: [{ id: 'e1' }], main: 'e1', lists: { read: { at: '2023-04-02T18:00:00.000Z' } },
    reviews: [{ id: 'old', ed: 'e1', date: '2023-04-02', rating: 8, text: 'First.' }] });
  R.start(b, { at: AT, id: 'k' });
  const going = R.readGoingOn(b).id;
  // The first words go into the read going on, which keeps its id (3.15.2: they were a new read in its place).
  assert.equal(R.draft(b, 'new', { text: 'Second time.', rating: 9, ed: 'e1' }).id, going);
  assert.equal(R.readGoingOn(b).id, going);
  assert.equal(R.readById(b, 'new'), null);
  assert.equal(b.rating, 8);   // undated, the words begun don't give the book its rating yet
  R.finish(b, { day: '2026-12-18', at: '2026-12-18T20:00:00.000Z' });
  assert.deepEqual(b.reads.map((r) => [r.id, r.state, r.started, r.date, r.review?.rating]), [['old', 'finished', undefined, '2023-04-02', 8], [going, 'finished', '2026-12-01', '2026-12-18', 9]]);
  assert.equal(b.rating, 9);
  R.edit(b, 'old', { rating: 7 });
  assert.deepEqual(R.readById(b, 'old').review, { text: 'First.', rating: 7 });
  assert.equal(R.readById(b, going).review.rating, 9);
  assert.equal(b.rating, 9);
});

test('readops: a reread starts from the edition last read', () => {
  const b = toReads({ id: 'd', v: 2, title: 'Dune', editions: [{ id: 'e1' }, { id: 'e2' }], lists: { read: { at: '2024-05-01T00:00:00.000Z' } },
    reviews: [{ id: 'r1', ed: 'e1', date: '1998-07-01', rating: 9, text: '' }, { id: 'r2', ed: 'e2', date: '2024-05-01', rating: 8, text: '' }] });
  R.start(b, { at: AT });
  assert.equal(b.main, 'e2');
});

/* The review form's Save (reading.js reviewProblem, saveReview), with the day the read started. */

const TODAY = '2026-12-22';
const words = (x = {}) => ({ text: '', date: '', rating: null, ed: 'e1', started: '', ...x });
const underWay = (listed = {}) => ({ id: 'b', v: 2, title: 'B', main: 'e1', lists: {}, editions: [{ id: 'e1' }],
  reads: [{ id: 'b-open', ed: 'e1', state: 'reading', date: '', started: '2026-12-10', listed: { at: '2026-12-10T08:00:00.000Z', ...listed } }] });
/** As the server stores it and gives it back through the shape a book was kept in before. */
const thereAndBack = (b) => toReads(fromReads(b));

test('the review form: what is wrong with what it says', () => {
  const wrong = (said, opening = {}, how = {}) => R.reviewProblem(words(said), words(opening), { today: TODAY, ...how })?.problem ?? null;
  assert.equal(wrong({ rating: 11 }), 'rating');
  assert.equal(wrong({ date: '20' }, {}, { yearOnly: true }), 'year');
  assert.equal(wrong({ started: '2026-12-10', date: '2026-12-09' }), 'order');
  assert.equal(wrong({ started: '2026-12-10', date: '2026-12-10' }), null);
  assert.equal(wrong({ started: '2026-12-23', text: 'x' }), 'ahead');
  assert.equal(wrong({ started: '2026-12-10', date: '2026-12-09', text: 'new words' }, { started: '2026-12-10', date: '2026-12-09' }), null, 'stored so before: the words can be corrected');
  assert.equal(wrong({}), 'nothing');
  assert.equal(wrong({}, {}, { finish: true }), null);
  assert.equal(wrong({ started: '2026-12-01' }, {}, { isNew: true }), 'nothing', 'a new review of nothing but a start day');
  assert.equal(wrong({ started: '2026-12-01' }, {}, { isNew: true, midway: true }), null);
  assert.equal(wrong({}, { started: '2026-12-01' }), null, 'taken off a read that is there');
});

test('a day changed elsewhere while the form was open, and one here that doesn’t go with it (review of 3.27.0, 1.3)', () => {
  const stored = (started, date) => ({ id: 'b', v: 2, title: 'B', main: 'e1', lists: {}, editions: [{ id: 'e1' }],
    reads: [{ id: 'r', ed: 'e1', state: 'finished', started, date, listed: { at: AT }, review: { text: 'Good.', rating: 8 } }] });
  const opening = words({ text: 'Good.', rating: 8, started: '2026-03-01', date: '2026-03-14' });
  const clash = (b, said, from = opening, how = { review: { id: 'r' } }) => R.datesClash(b, { ...from, ...said }, from, how);
  assert.deepEqual(clash(stored('2026-03-01', '2026-03-06'), { started: '2026-03-11' }), { started: '2026-03-11', date: '2026-03-06', ended: true });
  assert.deepEqual(clash(stored('2026-03-11', '2026-03-14'), { date: '2026-03-06' }), { started: '2026-03-11', date: '2026-03-06', ended: false });
  assert.equal(clash(stored('2026-03-01', '2026-03-06'), { started: '2026-03-05' }), null);
  assert.equal(clash(stored('2026-03-11', '2026-03-14'), { started: '2026-03-02', date: '2026-03-06' }), null, 'both given here');
  assert.equal(clash(stored('2026-03-11', '2026-03-06'), { text: 'Better.' }), null, 'stored so before: the words can be corrected');
  assert.equal(clash(stored('2026-03-11', '2026-03-14'), { date: '2026' }), null, 'a year says too little');
  // The read going on, started later on another tab: finished here before that day, or ended there before the start given here.
  const going = underWay(), now = words({ started: '2026-12-01' });
  assert.deepEqual(clash(going, { date: '2026-12-05' }, now, { finish: true }), { started: '2026-12-10', date: '2026-12-05', ended: false });
  assert.equal(clash(going, { started: '2026-12-12' }, now, { midway: true, goingId: 'b-open' }), null);
  R.finishReading(going, { review: null, day: '2026-12-11' });
  assert.deepEqual(clash(going, { started: '2026-12-12' }, now, { midway: true, goingId: 'b-open' }), { started: '2026-12-12', date: '2026-12-11', ended: true });
});

test('the start day of the read going on: corrected, taken off, and so when it ends', () => {
  for (const day of ['2026-12-05', '']) {
    const b = underWay();
    const opening = words({ started: R.startShown(b, null, { going: true }) });
    assert.equal(opening.started, '2026-12-10');
    const { target, read } = R.saveReview(b, words({ started: day }), opening, { midway: true, goingId: 'b-open' });
    assert.equal(target, null);   // nothing written: no review made for it
    assert.equal(read.id, 'b-open');
    assert.equal(R.startedDay(b), day);
    assert.deepEqual(thereAndBack(b), b);
    // Mark as read from there, with the form as it opens then.
    const then = words({ started: R.startShown(b, null, { going: true }) });
    assert.equal(then.started, day);
    R.saveReview(b, { ...then, date: TODAY, text: 'Good.', rating: 8 }, { ...then, date: TODAY }, { finish: true, id: 'new' });
    const ended = b.reads.filter((r) => r.state === 'finished');
    assert.deepEqual(ended.map((r) => [r.started ?? '', r.date, r.review.text]), [[day, TODAY, 'Good.']]);
    assert.deepEqual(thereAndBack(b).reads.map((r) => r.started ?? ''), [day]);
  }
});

test('the start day given while finishing wins over the one the read had', () => {
  for (const day of ['2026-12-01', '']) for (const review of [null, 'said']) {
    const b = underWay();
    const opening = words({ started: '2026-12-10', date: TODAY });
    R.saveReview(b, words({ started: day, date: TODAY, ...(review && { text: 'Good.' }) }), opening, { finish: true });
    assert.deepEqual(thereAndBack(b).reads.map((r) => [r.state, r.started ?? '', r.date]), [['finished', day, TODAY]]);
  }
});

test('the start day of a read that ended: given, corrected, taken off, the rest as it was', () => {
  const b = toReads({ id: 'b', v: 2, title: 'B', main: 'e1', editions: [{ id: 'e1' }], lists: { read: { at: '2024-05-01T10:00:00.000Z', started: '2024-04-01' } },
    reviews: [{ id: 'r1', ed: 'e1', date: '2024-05-01', rating: 7, text: 'Fine.' }] });
  assert.equal(R.startShown(b, 'r1'), '2024-04-01');
  let opening = words({ text: 'Fine.', date: '2024-05-01', rating: 7, started: '2024-04-01' });
  for (const day of ['2024-04-11', '', '2024-03-02']) {
    const said = { ...opening, started: day };
    R.saveReview(b, said, opening, { review: R.reviewById(b, 'r1') });
    assert.deepEqual(thereAndBack(b).reads.map((r) => [r.id, r.started ?? '', r.date, r.review]), [['r1', day, '2024-05-01', { text: 'Fine.', rating: 7 }]]);
    // On the review itself, so publishing puts it on the post (or takes it off).
    assert.equal(fromReads(b).reviews[0].started ?? '', day);
    opening = said;
  }
});

test('words with a start day and no end are a read, not the book’s note', () => {
  const b = { id: 'b', v: 2, title: 'B', main: 'e1', lists: {}, editions: [{ id: 'e1' }], reads: [] };
  R.saveReview(b, words({ text: 'In bits.', started: '2024-01-02' }), words(), { id: 'n' });
  assert.equal(b.synopsis, undefined);
  assert.deepEqual(thereAndBack(b).reads.map((r) => [r.id, r.started, r.review.text]), [['n', '2024-01-02', 'In bits.']]);
});

test('ended elsewhere while the form was open: the words are that read’s, and its day stays', () => {
  const b = underWay();
  R.finishReading(b, { review: null, day: '2026-12-20' });
  const opening = words({ started: '2026-12-10' });
  const { ended, target } = R.saveReview(b, { ...opening, text: 'Good.' }, opening, { midway: true, goingId: 'b-open' });
  assert.equal(ended.id, 'b-open');
  assert.deepEqual([target.id, target.date, target.text, !!target.begun], ['b-open', '2026-12-20', 'Good.', false]);
});

test('a day it was read, given to a book on no reading list, puts it on Read', () => {
  const book = (more = {}) => ({ id: 'b', v: 2, title: 'B', main: 'e1', lists: {}, editions: [{ id: 'e1' }], reads: [], ...more });
  const said = words({ date: '2024-03-02', rating: 8, text: 'Good.' });
  let b = book();
  R.saveReview(b, said, words(), { id: 'n' });
  assert.equal(R.readingList(b), 'read');
  assert.deepEqual(b.reads.map((r) => [r.id, r.state, r.date, r.review.rating, !!r.listed]), [['n', 'finished', '2024-03-02', 8, true]]);
  assert.deepEqual(thereAndBack(b), b);
  // The form can open with the day filled in: it is given all the same.
  R.saveReview(b = book(), said, words({ date: '2024-03-02' }), { id: 'n' });
  assert.equal(R.readingList(b), 'read');
  // A second one, earlier: the list stays with the later read.
  R.saveReview(b, words({ date: '2010-01-01' }), words(), { id: 'o' });
  assert.deepEqual(b.reads.filter((r) => r.listed).map((r) => r.id), ['n']);
});

test('a review without a day, one corrected, and a book on a list leave the reading list alone', () => {
  const book = (more = {}) => ({ id: 'b', v: 2, title: 'B', main: 'e1', lists: {}, editions: [{ id: 'e1' }], reads: [], ...more });
  let b = book();
  R.saveReview(b, words({ rating: 8, text: 'Good.' }), words(), { id: 'n' });
  assert.equal(R.readingList(b) || '', '', 'when it was read is not said');
  // Taken off Read by hand, then a word in its review corrected.
  const opening = words({ date: '2024-03-02', text: 'Goood.' });
  b = book({ reads: [{ id: 'r', ed: 'e1', state: 'finished', date: '2024-03-02', review: { text: 'Goood.', rating: null } }] });
  R.saveReview(b, { ...opening, text: 'Good.' }, opening, { review: R.reviewById(b, 'r') });
  assert.equal(R.readingList(b) || '', '');
  // To read again: a read of years ago doesn't take it off.
  b = book({ reads: [{ id: 'p', ed: 'e1', state: 'planned', date: '', listed: { at: AT } }] });
  R.saveReview(b, words({ date: '2010-01-01', rating: 7 }), words(), { id: 'n' });
  assert.equal(R.readingList(b), 'to-read');
  // On a list of his own among the reading lists: that is its reading status.
  b = book({ lists: { shared: { at: AT } } });
  R.saveReview(b, words({ date: '2010-01-01' }), words(), { id: 'n', group: ['to-read', 'reading', 'read', 'abandoned', 'shared'] });
  assert.deepEqual([Object.keys(b.lists), R.listedRead(b)], [['shared'], null]);
});
