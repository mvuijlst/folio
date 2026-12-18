// Reading records (3.0, stage 1): a book as kept now ↔ the same book with reads (works.js toReads,
// fromReads; docs/plans/reading-records-plan.md). The fixtures are shared with server/shelf/test_reads.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { toReads, fromReads, READ_STATES } from '../works.js';

const dir = new URL('./fixtures/reads/', import.meta.url);
// The way back is the book exactly as it was: the server stores reads from 3.0 stage 2 and gives
// every older part of Folio the book as kept now, so nothing may change on the way.

const fixtures = readdirSync(dir).filter((n) => n.endsWith('.json')).map((name) => [name, JSON.parse(readFileSync(new URL(name, dir), 'utf8'))]);

for (const [name, f] of fixtures) {
  test(`reads: ${name}`, () => {
    const before = structuredClone(f.before);
    assert.deepEqual(toReads(f.before), f.after);
    assert.deepEqual(f.before, before);   // the book itself is left as it was
    assert.deepEqual(fromReads(f.after), f.before);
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
  assert.deepEqual(fromReads(v3), book);
});
