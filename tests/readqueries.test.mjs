// Stage 3 of docs/plans/app-on-reads-plan.md: the app keeps books as reads, and what it asks of a book
// (its reviews, the one begun, what Mark as read and Add review open on, when the read going on began,
// how far it got) comes from the reads. Every case book after every sequence of up to three steps:
// the same answers as the same book kept the way it was before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../reading.js';
import { toReads, fromReads } from '../works.js';
import * as W from '../works.js';
import { BOOKS, STEPS } from './readops-cases.mjs';
import * as K from './kept-reading.mjs';

process.env.TZ = 'Europe/Brussels';
const names = Object.keys(STEPS);
const sequences = [[]];
for (let n = 0; n < 3; n++) for (const s of sequences.filter((x) => x.length === n)) for (const k of names) sequences.push([...s, k]);
const ask = (b) => ({
  sorted: R.sortedReviews(b), undated: R.undated(b), target: R.reviewTarget(b), draft: R.draftOf(b),
  started: R.startedDay(b), progress: R.progressOf(b), rating: R.settleRating(structuredClone(b)).rating ?? null,
  byId: R.sortedReviews(b).map((r) => R.reviewById(b, r.id)),
});

for (const [name, book] of BOOKS) {
  test(`readqueries: ${name}, the same answers from reads`, () => {
    for (const seq of sequences) {
      const reads = toReads(structuredClone(book));
      seq.forEach((step, n) => STEPS[step](R, reads, n));
      const kept = fromReads(reads);
      assert.deepEqual(ask(reads), ask(kept), seq.join(' > ') || 'as it is');
    }
  });
}

// The app's steps on a book kept as reads (reading.js works on it directly) give the same book as the
// same steps on it kept the way it was before, as the sync stores it.
import { stored } from './readops-cases.mjs';
// Reviews compared whatever their order in the book: the kept path makes the reads anew at each step, and an
// undated read may come elsewhere among them; what the app shows of them is sorted (the answers above).
const norm = (b) => { const out = stored(b, { toReads, fromReads }); if (out.reviews) out.reviews.sort((x, y) => (x.id < y.id ? -1 : 1)); return out; };
// A read finished with nothing said and no day, then anything more: on reads it stays a read of its own,
// with the day it began (3.15.2); the shape kept before has only the Read list's entry for it, which the next
// step takes away, or gives to an earlier read where it can't tell them apart. Not comparable from there on;
// tests/invariants.test.mjs follows it on reads.
const unsaid = (seq) => seq.indexOf('Mark as read, nothing said') > -1 && seq.indexOf('Mark as read, nothing said') < seq.length - 1;
// A read only its list spoke of has no id in the shape kept before: it is named after that list there
// (`<book>-read`), while on reads it keeps the one it had (`<book>-open`, 3.15.2). One name for both.
// Nor does it hold the edition of such a read.
const named = (x, id) => JSON.parse(JSON.stringify(x).replaceAll(new RegExp(`"${id}-(open|read|abandoned)"`, 'g'), `"${id}-list"`),
  (k, v) => (v && typeof v === 'object' && v.id === `${id}-list` && !v.text && v.rating == null ? (({ ed, ...rest }) => rest)(v) : v));
for (const [name, book] of BOOKS) {
  test(`readqueries: ${name}, the steps on reads give the same book`, () => {
    for (const seq of sequences.filter((s) => s.length && !unsaid(s))) {
      const kept = structuredClone(book);
      const reads = toReads(structuredClone(book));
      seq.forEach((step, n) => { STEPS[step](R, kept, n); STEPS[step](R, reads, n); });
      assert.deepEqual(named(norm(fromReads(reads)), book.id), named(norm(kept), book.id), seq.join(' > '));
      const answers = (b) => { const a = ask(b); for (const k of ['byId', 'sorted']) a[k].sort((x, y) => (x.id < y.id ? -1 : 1)); return a; };
      assert.deepEqual(named(answers(reads), book.id), named(answers(kept), book.id), `${seq.join(' > ')}: what the app asks`);
    }
  });
}

// A reading list put among a book's lists the way books were kept before (code for that shape, a file):
// adopt puts it on the reads, giving the book that shape would have given.
const ENTRY = { at: '2026-12-15T09:00:00.000Z', note: 'from the shop' };
for (const [name, book] of BOOKS) {
  test(`readqueries: ${name}, a reading list adopted from the book's lists`, () => {
    for (const seq of sequences.filter((s) => s.length < 2)) {
      for (const id of ['to-read', 'reading', 'read', 'abandoned']) {
        const kept = structuredClone(book);
        seq.forEach((step, n) => STEPS[step](R, kept, n));
        const reads = toReads(structuredClone(kept));
        // A read that ended stays when the book goes on To read or Reading (outside review of 3.14.0, 3.2).
        if (id === 'to-read' || id === 'reading') K.keepEnded(kept, { id: 'kept-end' });
        // Words begun, set aside as a read that ended, keep the day it began (3.15.2).
        const begun = (id === 'read' || id === 'abandoned') && K.draftOf(kept);
        if (begun && !begun.started && K.startedDay(kept)) begun.started = K.startedDay(kept);
        // Taken up again, they begin anew (as kept-reading.mjs moveTo).
        if (id === 'to-read' || id === 'reading') for (const r of kept.reviews || []) if (r.begun && !r.date) delete r.started;
        const lists = Object.fromEntries(Object.entries(kept.lists || {}).filter(([x]) => !['to-read', 'reading', 'read', 'abandoned', 'later'].includes(x)));
        kept.lists = { ...lists, [id]: ENTRY };
        reads.lists = { ...(reads.lists || {}), [id]: ENTRY };
        R.adopt(reads, { group: ['to-read', 'reading', 'read', 'abandoned', 'later'], id: 'kept-end' });
        assert.equal(R.readingList(reads), id);
        assert.deepEqual(R.ownLists(reads)[id], ENTRY);
        const shown = (b) => { const a = ask(b); for (const k of ['byId', 'sorted']) a[k].sort((x, y) => (x.id < y.id ? -1 : 1)); delete a.progress; return a; };
        assert.deepEqual(shown(reads), shown(toReads(kept)), `${seq.join(' > ') || 'as it is'}, then ${id}`);
      }
    }
  });
}

test('readqueries: off the reading lists, a read that says nothing goes, one with a review stays', () => {
  const b = toReads({ id: 'b', editions: [{ id: 'e1' }], lists: { read: { at: '2026-01-01T10:00:00.000Z' } }, reviews: [{ id: 'r', ed: 'e1', date: '2026-01-01', rating: 6, text: '' }] });
  R.leave(b);
  assert.equal(R.readingList(b), null);
  assert.equal(b.reads.length, 1);
  const c = toReads({ id: 'c', editions: [{ id: 'e1' }], lists: { 'to-read': { at: '2026-01-01T10:00:00.000Z' } } });
  R.leave(c);
  assert.deepEqual(c.reads, []);
});

test('readqueries: a read binned and put back; a review binned before 3.13.0 put back; the sentence', () => {
  const b = toReads({ id: 'b', editions: [{ id: 'e1' }], lists: { read: { at: '2026-01-01T10:00:00.000Z' } },
    reviews: [{ id: 's', ed: 'e1', date: '', rating: null, text: 'About a house.' }, { id: 'r', ed: 'e1', date: '2026-01-01', rating: 6, text: 'Good.' }] });
  const before = structuredClone(b);
  const out = R.takeOut(b, 'r');
  assert.equal(out.listed, undefined);
  assert.equal(R.readingList(b), 'read', 'the book stays on Read');
  assert.equal(R.reviewById(b, 'r'), null);
  R.putBackIn(b, out);
  assert.deepEqual(R.reviewById(b, 'r'), R.reviewById(before, 'r'));
  const said = R.takeOut(b, 's');
  assert.equal(said.text, 'About a house.');
  assert.equal(b.synopsis, undefined);
  R.putBackIn(b, said);
  assert.equal(b.synopsis, 'About a house.');
  R.putBackIn(b, { id: 'old', ed: 'e1', date: '2020-05-05', rating: 9, text: 'Once.', dnf: true });
  assert.deepEqual(R.reviewById(b, 'old'), { id: 'old', ed: 'e1', date: '2020-05-05', rating: 9, text: 'Once.', dnf: true });
});

test('readqueries: a review given its day on a book read once, not when, is that read (not a reread), as kept', () => {
  const kept = { id: 'k', v: 2, editions: [{ id: 'e1' }], lists: { read: { at: '2026-11-16T18:24:35.185Z' } } };
  const b = toReads(structuredClone(kept));
  R.editReading(b, 'r', { date: '2019-06-01', rating: 7, text: 'Once.' });
  W.settle(b);
  const k2 = structuredClone(kept);
  R.editReading(k2, 'r', { date: '2019-06-01', rating: 7, text: 'Once.' });
  W.settle(k2);
  assert.deepEqual(b.reads, toReads(k2).reads);
  assert.equal(b.reads.length, 1);
});

test('readqueries: words with no day and no rating are the note where 3.12 showed them so, a read where written into one', () => {
  // The Note edited: it stays the note.
  const a = toReads({ id: 'a', v: 2, editions: [{ id: 'e1' }], lists: {}, reviews: [{ id: 's', ed: 'e1', date: '', rating: null, text: 'The assistant’s sentence.' }] });
  R.editReading(a, 's', { date: '', rating: null, text: 'My own words.', ed: 'e1' });
  assert.deepEqual([a.reads, a.synopsis, a.synopsisRef.id], [[], 'My own words.', 's']);
  // Given a rating, the note becomes a read (Mark as read opens it to be the review).
  R.editReading(a, 's', { date: '', rating: 7, text: 'My own words.', ed: 'e1' });
  assert.deepEqual([a.reads.map((r) => [r.id, r.state, r.review.rating]), a.synopsis], [[['s', 'finished', 7]], undefined]);
  // A new review, words alone, on a book with no note: the note.
  const b = toReads({ id: 'b', v: 2, editions: [{ id: 'e1' }], lists: {} });
  R.editReading(b, 'x', { date: '', rating: null, text: 'Words, no day.', ed: 'e1' });
  assert.deepEqual([b.reads, b.synopsis], [[], 'Words, no day.']);
  // Written into the read of a book on Read, not when: that read's review, not the note.
  const c = toReads({ id: 'c', v: 2, editions: [{ id: 'e1' }], lists: { read: { at: '2026-01-01T00:00:00.000Z' } } });
  R.editReading(c, 'c-read', { date: '', rating: null, text: 'Read long ago.', ed: 'e1' });
  assert.deepEqual([c.reads.map((r) => [r.id, r.state, !!r.listed, r.review.text]), c.synopsis], [[['c-read', 'finished', true, 'Read long ago.']], undefined]);
  // And it survives the shape kept before (the sync's server jobs, the booklog): marked a read there.
  assert.deepEqual(toReads(fromReads(c)).reads, c.reads);
});
