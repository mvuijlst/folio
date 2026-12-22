// What looks wrong in series (slips.js, Needs attention), what you have of a book (works.js copiesOf),
// and a translation held as a book of its own (works.js twins).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seriesSlips, slipCount, rightAsIs, oneRecord, seriesNo } from '../slips.js';
import { copiesOf, twins, setApart, combine, withFormat, setPlaces } from '../works.js';

const book = (id, series, no, more = {}) => ({ id, title: `Book ${id}`, author: 'Ann Writer', ...(series && { series }), ...(no != null && { seriesNumber: no }), editions: [{ id: 'e1' }], ...more });
const said = (books, asis) => seriesSlips(books, asis && ((name) => asis[name])).map((x) => [x.kind, x.series, x.number ?? x.names?.map((n) => `${n.name} ${n.n}`).join(' / '), (x.books || []).map((b) => b.id).join('')]);

test('slips: a number two books have, a book without one, a series under two names', () => {
  assert.deepEqual(said([book('a', 'Spawn', 10), book('b', 'Spawn', 10), book('c', 'Spawn', 11), book('d', 'Spawn')]),
    [['same', 'Spawn', '10', 'ab'], ['none', 'Spawn', undefined, 'd']]);
  assert.deepEqual(said([book('a', 'In ’t Wit', 1), book('b', "In 't wit", 2), book('c', "In 't wit", 3)]), [['names', "In 't wit", "In 't wit 2 / In ’t Wit 1", '']]);
  assert.deepEqual(said([book('a', 'The Big Book of', 1), book('b', 'The Big Book of...', 2)]).map((x) => x[0]), ['names']);
});

test('slips: nothing said where nothing is wrong', () => {
  assert.deepEqual(said([book('a', 'Dune', 1), book('b', 'Dune', 2), book('c', 'Loose'), book('d', 'Loose'), book('e'), book('f')]), [], 'a series nobody numbered, books in none');
  assert.deepEqual(said([book('a', '三体', 1), book('b', '银河', 1)]), [], 'names that fold to nothing are not one name');
  assert.deepEqual(said([book('a', 'Set', 4, { seriesLabel: '4/5' }), book('b', 'Set', 4)]), [], '"4/5" is not 4');
});

test('slips: two books on one number that may be one book are said there, not here', () => {
  const pair = [book('a', 'Potter', 4, { title: 'Goblet of Fire' }), book('b', 'Potter', 4, { title: 'De vuurbeker', originalTitle: 'Goblet of Fire' })];
  assert.deepEqual(said(pair), []);
  setApart(...pair);
  assert.deepEqual(said(pair), [['same', 'Potter', '4', 'ab']], 'said to be two books, the number is wrong for one');
});

test('slips: right as it is holds for what was seen, and for nothing more', () => {
  const books = [book('a', 'Spawn', 10), book('b', 'Spawn', 10), book('c', 'Spawn'), book('d', 'Spawn')];
  const asis = {};
  assert.equal(slipCount(seriesSlips(books)), 3);
  for (const x of seriesSlips(books)) asis.Spawn = rightAsIs(asis.Spawn, x);
  assert.deepEqual(said(books, asis), []);
  assert.deepEqual(said([...books, book('e', 'Spawn', 10), book('f', 'Spawn')], asis), [['same', 'Spawn', '10', 'abe'], ['none', 'Spawn', undefined, 'f']]);
  const names = [book('a', 'Go!', 1), book('b', 'Go', 2)], [slip] = seriesSlips(names);
  assert.deepEqual(said(names, { [slip.series]: rightAsIs([], slip) }), []);
});

test('slips: one series again keeps what was known of either', () => {
  const from = { id: 'series:Go!', kind: 'series', value: 'Go!', modified: 'x', total: 9, complete: true, asis: ['-|a'] };
  assert.deepEqual(oneRecord({ id: 'series:Go', kind: 'series', value: 'Go', total: 7, asis: ['-|b'] }, from),
    { id: 'series:Go', kind: 'series', value: 'Go', total: 7, complete: true, asis: ['-|a', '-|b'] });
  assert.deepEqual(oneRecord({}, from), { total: 9, complete: true, asis: ['-|a'] }, 'never the other record’s own name');
});

test('the number shown is the label, else the number', () => {
  assert.deepEqual([{ seriesLabel: '4/5', seriesNumber: 4 }, { seriesNumber: 0 }, { seriesNumber: null }, {}].map(seriesNo), ['4/5', '0', '', '']);
});

test('twins: a translation is found by its original title, and combines', () => {
  const pair = (a, b) => twins([{ id: 'a', author: 'Ann Writer', ...a }, { id: 'b', author: 'Ann Writer, Tom Voice', ...b }]).size === 2;
  assert.ok(pair({ title: 'The Silmarillion' }, { title: 'De Silmarillion', originalTitle: 'The Silmarillion' }));
  assert.ok(pair({ title: 'Rood alarm', originalTitle: 'Rouge total' }, { title: 'Red alert', originalTitle: 'Rouge total' }), 'two translations of one book');
  assert.ok(!pair({ title: '三体', originalTitle: '三体' }, { title: 'The Dark Forest', originalTitle: '黑暗森林' }), 'an original title that folds to nothing');
  assert.ok(!pair({ title: 'Saga (1-3)', originalTitle: 'Saga' }, { title: 'Saga (4-6)', originalTitle: 'Saga' }), 'other numbers in the titles');
  assert.ok(!pair({ title: 'Isis, Vol. I', originalTitle: 'Isis' }, { title: 'Isis, Vol. II', originalTitle: 'Isis' }), 'other volumes');
  assert.ok(!pair({ title: 'Voice', seriesNumber: 3 }, { title: 'Godin', originalTitle: 'Voice', seriesNumber: 2 }), 'other numbers in the series');
  assert.ok(!pair({ title: 'Voice' }, { title: 'Godin', originalTitle: 'Voice', author: 'Else Writer' }), 'another writer');
  const a = { id: 'a', title: 'Voice', author: 'Ann Writer' }, b = { id: 'b', title: 'Godin', originalTitle: 'Voice', author: 'Ann Writer' };
  setApart(a, b);
  assert.equal(twins([a, b]).size, 0, 'said to be two books');
  const one = combine({ id: 'a', title: 'Voice', author: 'Ann Writer', editions: [{ id: 'e1' }] }, { id: 'b', title: 'Godin', author: 'Ann Writer', editions: [{ id: 'e1' }] });
  assert.deepEqual(one.editions.map((e) => e.title), [undefined, 'Godin']);
});

test('copiesOf: a paper copy is one where something says so, an e-book by itself', () => {
  const has = (...editions) => copiesOf({ editions }, { format: (e) => e.format || '', isStatus: (id) => id === 'to-read' }).map((c) => [c.format, c.lists.join(), c.have]);
  assert.deepEqual(has({ format: 'paper' }), [], 'wanted, or read once: not known');
  assert.deepEqual(has({ format: 'paper', lists: { 'to-read': {} } }), [], 'a reading status is no place');
  assert.deepEqual(has({ format: 'paper', lists: { library: {}, study: {} } }, { format: 'ebook' }), [['paper', 'library,study', 'keep'], ['ebook', '', 'keep']]);
  assert.deepEqual(has({ format: 'paper', have: 'go', lists: { library: {} } }, { format: 'paper', have: 'gone' }), [['paper', 'library', 'go'], ['paper', '', 'gone']]);
  assert.deepEqual(has({ format: 'ebook', have: 'gone' }, {}), [['ebook', '', 'keep']], 'an e-book is never gone; no format is no copy');
});

test('a copy whose format isn’t said is one where a list says where it is', () => {
  const has = (...editions) => copiesOf({ editions }, { format: (e) => e.format || '', isStatus: (id) => id === 'to-read' }).map((c) => [c.format, c.lists.join()]);
  assert.deepEqual(has({ lists: { library: {} } }), [['', 'library']]);
  assert.deepEqual(has({}, { lists: { 'to-read': {} } }), []);
});

test('where a copy is, as a form says it', () => {
  const now = '2026-12-22T10:00:00.000Z', then = '2020-01-01T10:00:00.000Z';
  const e = { id: 'e1', lists: { library: { at: then } } };
  assert.deepEqual(setPlaces(e, { desk: {}, lent: { at: then, note: '  Jan   J. ' } }, now).lists, { desk: { at: now }, lent: { at: then, note: 'Jan J.' } });
  assert.deepEqual(setPlaces(e, { library: { at: then, note: ' ' } }, now).lists, { library: { at: then } }, 'an empty note is none');
  assert.equal('lists' in setPlaces(e, {}, now), false, 'nowhere: nothing said');
});

test('a format said for a book found that says none', () => {
  const found = { title: 'Dune', pages: 400, duration: '21h' };
  assert.deepEqual(withFormat(found, 'paper'), { title: 'Dune', pages: 400, format: 'paper' });
  assert.deepEqual(withFormat(found, 'audiobook'), { title: 'Dune', duration: '21h', format: 'audiobook' });
  assert.equal(withFormat(found, ''), found, 'nothing said: as it was found');
  const says = { ...found, format: 'ebook' };
  assert.equal(withFormat(says, 'paper'), says, 'what it says itself wins');
});
