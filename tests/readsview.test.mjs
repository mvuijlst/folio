// Stage 2 of docs/plans/app-on-reads-plan.md: what looks at a book's history does it on reads
// (works.js readsView), and gives what it gave when it looked at reviews and reading lists. Every book
// of tests/readops-cases.mjs after every sequence of up to two app steps: the reading lists (shelves),
// the year deck's reads (wrapped.js readsOf), the journal's (journal.js eventsOf) as the kept shape
// gave them. Then the view itself: the same object while nothing changed, a new one after a change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../reading.js';
import * as W from '../works.js';
import { readsOf } from '../wrapped.js';
import { BOOKS, STEPS } from './readops-cases.mjs';

process.env.TZ = 'Europe/Brussels';

/* What shelves gave before 3.12.0, on reviews and the reading lists as kept. */
const isOpen = (lists) => !!(lists && (lists['to-read'] || lists.reading));
function oldShelves(work) {
  const on = {};
  const add = (id, entry) => {
    const at = entry?.at || work.added || '';
    if (!on[id]) { on[id] = { ...entry, at }; delete on[id].read; return; }   // which read it is (fromReads): no part of a shelf
    if (at && at < on[id].at) on[id].at = at;
    if (entry?.note) on[id].note = on[id].note ? `${on[id].note}; ${entry.note}` : entry.note;
  };
  for (const [id, entry] of Object.entries(work.lists || {})) add(id, entry);
  for (const e of work.editions || []) for (const [id, entry] of Object.entries(e.lists || {})) add(id, entry);
  if (!on.read && isOpen(work.lists)) {
    const read = [...(work.reviews || [])].filter((r) => r.date && !r.dnf).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)).pop();
    if (read) on.read = { at: `${read.date}T12:00:00.000Z`, again: true };
  }
  return on;
}
const oldYears = (b) => [...new Set((b.reviews || []).map((r) => String(r.date || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort();
const newYears = (b) => [...new Set(W.readsOfBook(b).map((r) => String(r.date || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))].sort();

const names = Object.keys(STEPS);
const sequences = [[]];
for (let n = 0; n < 2; n++) for (const s of sequences.filter((x) => x.length === n)) for (const k of names) sequences.push([...s, k]);

for (const [name, book] of BOOKS) {
  test(`readsview: ${name}, lists and years as the kept shape gave them`, () => {
    for (const seq of sequences) {
      const b = structuredClone(book);
      seq.forEach((step, n) => STEPS[step](R, b, n));
      const what = seq.join(' > ') || 'as it is';
      assert.deepEqual(W.shelves(b), oldShelves(b), `shelves: ${what}`);
      assert.deepEqual(newYears(b), oldYears(b), `years: ${what}`);
      assert.equal(W.readsOfBook(b).some((r) => r.review?.draft), (b.reviews || []).some((r) => r.begun), `begun: ${what}`);
    }
  });
}

test('readsview: the year deck counts the same reads from a book kept and from the same book as reads', () => {
  const books = BOOKS.map(([, b]) => structuredClone(b));
  assert.deepEqual(readsOf(books.map((b) => W.toReads(b))), readsOf(books));
  assert.deepEqual(readsOf(books.map((b) => W.toReads(b)), { years: true }), readsOf(books, { years: true }));
});

test('readsview: one view per version of a book', () => {
  const book = { id: 'b', title: 'T', editions: [{ id: 'e1' }], lists: { read: { at: '2026-01-02T10:00:00.000Z' } },
    reviews: [{ id: 'r1', ed: 'e1', date: '2026-01-02', rating: 7, text: 'Good.' }] };
  const v = W.readsView(book);
  assert.equal(W.readsView(book), v, 'nothing changed: the same view');
  book.reviews[0].rating = 9;                       // changed in place, as the forms do
  const v2 = W.readsView(book);
  assert.notEqual(v2, v);
  assert.equal(v2.reads[0].review.rating, 9);
  book.reviews.push({ id: 'r2', ed: 'e1', date: '2026-06-01', rating: 8, text: '' });
  assert.equal(W.readsOfBook(book).length, 2);
  book.lists = { reading: { at: '2026-07-01T10:00:00.000Z' } };
  assert.equal(W.statusOf(book), 'reading');
  book.reviews[0].text = 'Very good.';
  assert.equal(W.readsOfBook(book).find((r) => r.id === 'r1').review.text, 'Very good.');
  const asReads = W.toReads(book);
  assert.equal(W.readsView(asReads), asReads, 'a book with reads is its own view');
});
