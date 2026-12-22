// What goes in an export (exports.js): which books, which lists are named, and what is said of reviews.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { booksIn, listsNamed, exported, exportable, exportRating, exportNote, exportText } from '../exports.js';

const at = '2026-12-10T08:00:00.000Z';
const book = (id, on = {}, reads = [], more = {}) => ({ id, v: 2, title: id, author: 'A', lists: {}, editions: [{ id: 'e1', lists: Object.fromEntries(Object.keys(on).map((l) => [l, { at }])) }], reads, ...more });
const lists = [{ id: 'study' }, { id: 'lent' }, { id: 'read' }];
const shelf = [book('a', { study: 1 }), book('b', { lent: 1 }), book('c'), book('d', {}, [{ id: 'r', state: 'finished', date: '2026-01-02', listed: { at } }])];
const ids = (found) => found.map((b) => b.id).join('');

test('which books', () => {
  assert.equal(ids(booksIn(shelf, 'all')), 'abcd', 'books on no list too');
  assert.equal(ids(booksIn(shelf, 'lists', { picked: new Set(['study', 'read']) })), 'ad');
  assert.equal(ids(booksIn(shelf, 'lists', {})), '');
  assert.equal(ids(booksIn(shelf, 'screen', { these: [shelf[2], shelf[0]] })), 'ac', 'in the order of the shelf');
  assert.equal(ids(booksIn(shelf, 'picked', { these: [shelf[1], { id: 'not here' }] })), 'b');
});

test('which lists are named', () => {
  assert.deepEqual([...listsNamed('lists', lists, { picked: new Set(['study']), named: false })], ['study'], 'the ones chosen, and no other');
  for (const scope of ['all', 'screen', 'picked']) {
    assert.deepEqual([...listsNamed(scope, lists, { picked: new Set(['study']) })], ['study', 'lent', 'read'], scope);
    assert.deepEqual([...listsNamed(scope, lists, { named: false })], [], scope);
  }
  assert.ok(exported(null)(lists[0]) && exported(new Set(['study']))(lists[0]) && !exported(new Set())(lists[0]));
});

// The review: finished with a day, or begun and still being written.
const finished = { id: 'f', state: 'finished', date: '2026-01-02', review: { text: 'Done', rating: 8 } };
const begun = { id: 'g', state: 'reading', review: { text: 'So far', rating: 3, draft: true } };
const withReads = (...reads) => book('x', {}, structuredClone(reads), { rating: reads.at(-1)?.review.rating ?? null });

test('a review still being written stays out unless asked for: rating, note and text', () => {
  const both = withReads(finished, begun), only = withReads(begun);
  assert.deepEqual([exportRating(both, false), exportRating(both, true)], [8, 3]);
  assert.deepEqual([exportRating(only, false), exportRating(only, true)], [null, 3]);
  assert.deepEqual([exportNote(only, false), exportNote(only, true)], [undefined, 'So far']);
  assert.deepEqual([exportable(false)({ begun: true }), exportable(true)({ begun: true }), exportable(false)({})], [false, true, true]);
  // reviews on or off × drafts on or off, for the book as it stands
  assert.deepEqual([[true, false], [true, true], [false, false], [false, true]].map(([reviews, drafts]) => exportText(only, null, { reviews, drafts })), ['', 'So far', '', '']);
});

test('the words of a read, and of a book not read', () => {
  assert.equal(exportText(withReads(finished), { text: 'Done' }), 'Done');
  assert.equal(exportText(withReads(finished), { text: 'Done' }, { reviews: false }), '');
  assert.equal(exportText(withReads(finished), {}), '');
});
