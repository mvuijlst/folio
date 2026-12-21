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
