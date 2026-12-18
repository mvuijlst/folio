// Reading records (3.0, stage 1): a book as kept now ↔ the same book with reads (works.js toReads,
// fromReads; docs/plans/reading-records-plan.md). The fixtures are shared with server/shelf/test_reads.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { toReads, fromReads, READ_STATES } from '../works.js';

const dir = new URL('./fixtures/reads/', import.meta.url);
// The way back is the book again, but for two things nothing depends on: a sentence without a post
// comes back under an id and edition of its own, and an empty list of reviews as none.
const sentence = (r) => !r.date && !r.boeken && !r.begun && !r.local && r.rating == null && String(r.text || '').trim();
const plain = (b) => {
  const x = structuredClone(b);
  if (Array.isArray(x.reviews)) {
    x.reviews = x.reviews.map((r) => (sentence(r) ? { ...r, id: '(sentence)', ed: '(any)' } : r)).sort((a, c) => (a.id + a.text < c.id + c.text ? -1 : 1));
    if (!x.reviews.length) delete x.reviews;
  }
  return x;
};

const fixtures = readdirSync(dir).filter((n) => n.endsWith('.json')).map((name) => [name, JSON.parse(readFileSync(new URL(name, dir), 'utf8'))]);

for (const [name, f] of fixtures) {
  test(`reads: ${name}`, () => {
    const before = structuredClone(f.before);
    assert.deepEqual(toReads(f.before), f.after);
    assert.deepEqual(f.before, before);   // the book itself is left as it was
    assert.deepEqual(plain(fromReads(f.after)), plain(f.before));
    for (const read of f.after.reads) assert.ok(READ_STATES.includes(read.state));
  });
}

test('reads: a book on more than one shelf of the shelf keeps the others where they are', () => {
  const book = { id: 'b', lists: { reading: { at: '2026-12-01T00:00:00.000Z' }, kitchen: { at: 'x' } }, reviews: [] };
  const v3 = toReads(book);
  assert.deepEqual(v3.lists, { kitchen: { at: 'x' } });
  assert.deepEqual(fromReads(v3).lists, book.lists);
});

test('reads: a second sentence on a book (two books combined) is kept, as an undated read', () => {
  const book = { id: 'b', lists: {}, reviews: [{ id: 'a', ed: 'e1', date: '', rating: null, text: 'One.' }, { id: 'c', ed: 'e2', date: '', rating: null, text: 'Two.' }] };
  const v3 = toReads(book);
  assert.equal(v3.synopsis, 'One.');
  assert.deepEqual(v3.reads.map((r) => [r.id, r.state, r.review?.text]), [['c', 'finished', 'Two.']]);
  assert.deepEqual(fromReads(v3).reviews.map((r) => r.text).sort(), ['One.', 'Two.']);
});
