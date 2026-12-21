// Reading records (3.0, stage 1): a book as kept now ↔ the same book with reads (works.js toReads,
// fromReads; docs/plans/reading-records-plan.md). The fixtures are shared with server/shelf/test_reads.py.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { toReads, fromReads, intoPlace, settle, READ_STATES } from '../works.js';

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

/* Stage 0 of docs/plans/fresh-look-plan.md: every read has an id of its own, and keeps it through
   the shape a book was kept in before, there and back. */

const EDITIONS = [{ id: 'e1', format: 'paper' }];
const FINISHED = { id: 'b-open', ed: 'e1', state: 'finished', started: '2026-11-01', date: '2026-11-20', review: { text: 'The first time.', rating: 8 } };
const LISTED = { at: '2026-12-18T19:00:00.000Z' };
/** Books whose reads the way back has to name again: the read a reading list alone speaks of is no review there. */
const REREADS = {
  'a reread with no review yet': [FINISHED, { id: 's2', ed: 'e1', state: 'reading', date: '', listed: LISTED, started: '2026-12-18' }],
  'a reread whose review is begun': [FINISHED, { id: 's2', ed: 'e1', state: 'reading', date: '', review: { text: 'Again', rating: null, draft: true }, listed: LISTED, started: '2026-12-18' }],
  'back on To read after a finished read': [FINISHED, { id: 's2', ed: 'e1', state: 'planned', date: '', listed: LISTED }],
  'read for the first time under an id of its own': [{ id: 's2', ed: 'e1', state: 'reading', date: '', listed: LISTED, started: '2026-12-18' }],
  'finished without a day or a word, begun in the app': [{ id: 'b-open', state: 'finished', date: '', listed: LISTED }],
};
for (const [name, list] of Object.entries(REREADS)) {
  test(`reads: ids survive the way back: ${name}`, () => {
    const book = { id: 'b', v: 2, title: 'X', main: 'e1', lists: {}, editions: EDITIONS, reads: list };
    const kept = fromReads(book);
    assert.deepEqual(toReads(kept), book);
    assert.deepEqual(fromReads(toReads(kept)), kept);
  });
}

test('reads: a book kept before with its first read under `<book>-open` gets another name for the next', () => {
  // As a server of 3.21.2 kept it: the list's entry does not say the read's id.
  const kept = { id: 'b', v: 2, main: 'e1', editions: EDITIONS, lists: { reading: LISTED },
    reviews: [{ id: 'b-open', ed: 'e1', date: '2026-11-20', rating: 8, text: 'The first time.', started: '2026-11-01' }] };
  const v3 = toReads(kept);
  assert.deepEqual(v3.reads.map((r) => r.id), ['b-open', 'b-open-2']);
  assert.deepEqual(toReads(kept), v3);   // the same name each time
  assert.deepEqual(fromReads(v3), kept);
});

test('intoPlace: a book in memory takes a row over, its editions and reads staying the objects a form holds', () => {
  const book = { id: 'b', title: 'Old', tags: ['x'], editions: [{ id: 'e1', format: 'paper', pages: 3 }], reads: [{ id: 'r1', state: 'reading', date: '' }] };
  const [edition] = book.editions, [read] = book.reads;
  const row = { id: 'b', title: 'New', editions: [{ id: 'e2' }, { id: 'e1', format: 'ebook' }], reads: [{ id: 'r1', state: 'finished', date: '2026-12-01' }] };
  assert.equal(intoPlace(book, row), book);
  assert.deepEqual(book, row);
  assert.equal(book.editions[1], edition);
  assert.equal(book.reads[0], read);
  book.reads[0].date = '';
  assert.equal(row.reads[0].date, '2026-12-01');   // the row is not shared
});

test('intoPlace: two reads with one id never become one object (the finished review was lost under the reread)', () => {
  // What a server up to 3.21.2 sent after a job rewrote a reread.
  const finished = { id: 'b-open', state: 'finished', date: '2026-11-20', review: { text: 'The first time.', rating: 8 } };
  const book = { id: 'b', reads: [structuredClone(finished), { id: 's2', state: 'reading', date: '', listed: LISTED }] };
  const row = { id: 'b', reads: [finished, { id: 'b-open', state: 'reading', date: '', listed: LISTED }] };
  intoPlace(book, row);
  assert.notEqual(book.reads[0], book.reads[1]);
  assert.deepEqual(book, row);
});

test('settle: a later read with an id that is taken gets one of its own', () => {
  const book = settle({ id: 'b', v: 2, main: 'e1', lists: {}, editions: [{ id: 'e1' }],
    reads: [FINISHED, { id: 'b-open', ed: 'e1', state: 'reading', date: '', listed: LISTED }, { id: 'b-open-2', ed: 'e1', state: 'finished', date: '2025-01-01' }] });
  assert.deepEqual(book.reads.map((r) => [r.id, r.state, r.date]), [['b-open', 'finished', '2026-11-20'], ['b-open-3', 'reading', ''], ['b-open-2', 'finished', '2025-01-01']]);
  assert.equal(book.reads[0].review.text, 'The first time.');
});
