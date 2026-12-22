// Taking a change to many books back, also when they were changed since (bulk.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { takenBack, partly, same } from '../bulk.js';

const before = () => ({ id: 'b', title: 'Dune', tags: ['sand'], modified: '1', editions: [{ id: 'e1', format: '', lists: { library: { at: 'x' } } }, { id: 'e2', format: 'ebook' }],
  reads: [{ id: 'r', state: 'planned', date: '', listed: { at: 'x' } }] });
const after = () => ({ id: 'b', title: 'Dune', tags: ['sand', 'epic'], series: 'Dune', modified: '2', from: { series: 'you' },
  editions: [{ id: 'e1', format: 'paper', lists: { study: { at: 'y' } } }, { id: 'e2', format: 'ebook' }],
  reads: [{ id: 'r', state: 'reading', date: '', started: '2026-12-22', listed: { at: 'y' } }] });
const undone = (now) => { const back = takenBack(before(), after(), now); return { back, partly: partly(before(), after(), back) }; };

test('nothing changed since: as it was', () => {
  const { back, partly } = undone(after());
  const { modified, ...rest } = back, { modified: _, ...was } = before();
  assert.deepEqual(rest, was);
  assert.equal(modified, '2', 'when it was last changed is not something to put back');
  assert.equal(partly, false);
});

test('something else changed since: that stays, the change goes', () => {
  const now = { ...after(), title: 'Dune!', boeken: 'dune', modified: '3' };
  now.editions[1].pages = 400;
  now.editions.push({ id: 'e3', format: 'audiobook' });
  const { back, partly } = undone(now);
  assert.equal(back.title, 'Dune!');
  assert.equal(back.boeken, 'dune');
  assert.deepEqual(back.tags, ['sand']);
  assert.ok(!('series' in back) && !('from' in back));
  assert.deepEqual(back.editions, [before().editions[0], { id: 'e2', format: 'ebook', pages: 400 }, { id: 'e3', format: 'audiobook' }]);
  assert.deepEqual(back.reads, before().reads);
  assert.equal(partly, false);
});

test('the same thing changed since: as it is now, and said', () => {
  const now = after();
  now.tags = ['sand', 'epic', 'worms'];
  now.editions[0].lists.study.note = 'top shelf';
  const { back, partly } = undone(now);
  assert.deepEqual(back.tags, ['sand', 'epic', 'worms']);
  assert.ok(!('series' in back), 'the rest of the change goes all the same');
  assert.equal(back.editions[0].format, '');
  assert.equal(partly, true);
});

test('a read that went on since stays whole: never half of two states', () => {
  const now = after();
  Object.assign(now.reads[0], { state: 'finished', date: '2026-12-23', review: { text: 'Good.', rating: 8 } });
  const { back, partly } = undone(now);
  assert.deepEqual(back.reads, now.reads);
  assert.equal(partly, true);
});

test('an edition gone since stays gone; what is given is never changed', () => {
  const now = after(), was = structuredClone(now);
  now.editions.shift(); was.editions.shift();
  const { back } = undone(now);
  assert.deepEqual(back.editions.map((e) => e.id), ['e2']);
  assert.deepEqual(now, was);
  back.editions[0].format = 'x';
  assert.equal(now.editions[0].format, 'ebook');
});

test('same: whatever the order of the keys', () => {
  assert.ok(same({ a: 1, b: [{ c: 1, d: 2 }] }, { b: [{ d: 2, c: 1 }], a: 1 }));
  assert.ok(!same({ a: 1 }, { a: 1, b: 0 }) && !same([1], [1, 2]) && !same([], {}));
});

/* Either-or sets (review of 3.27.0, 1.2): where a copy stands is one fact, and so is the reading list. */
const at = { at: 'x' }, groups = [['to-read', 'reading', 'read', 'abandoned', 'shared'], ['home', 'study', 'lent']];
const one = (lists, more = {}) => ({ id: 'b', lists: {}, reads: [], editions: [{ id: 'e1', ...(lists && { lists }), ...more }] });
const undo = (b, a, n) => { const back = takenBack(b, a, n, { groups }); return { back, copy: back.editions[0], left: partly(b, a, back) }; };

test('a copy moved again since stays where it is, and that is said', () => {
  let { copy, left } = undo(one({ home: at }), one({ study: at }), one({ lent: { ...at, note: 'Jan' } }));
  assert.deepEqual([copy.lists, left], [{ lent: { ...at, note: 'Jan' } }, true]);
  ({ copy, left } = undo(one({ home: at }), one({ study: at }), one({ study: { ...at, note: 'top' } })));
  assert.deepEqual([copy.lists, left], [{ study: { ...at, note: 'top' } }, true]);
  ({ copy, left } = undo(one({ home: at }), one({ study: at }), one({ study: at })));
  assert.deepEqual([copy.lists, left], [{ home: at }, false]);
});

test('put on another list since: that stays, the place goes back', () => {
  for (const [was, made] of [[undefined, { study: at }], [{ home: at }, undefined], [{ home: at }, { study: at }]]) {
    const { copy, left } = undo(one(was), one(made), one({ ...made, wish: at }));
    assert.deepEqual([copy.lists, left], [{ ...was, wish: at }, false]);
  }
  assert.ok(!('lists' in undo(one(), one({ study: at }), one({ study: at })).copy), 'none before: none again');
});

test('never gone and in a place at once', () => {
  const gone = { have: 'gone' };
  // Gone, put in a place by the change, moved since.
  assert.deepEqual(undo(one(null, gone), one({ study: at }), one({ lent: at })).copy, { id: 'e1', lists: { lent: at } });
  // Marked gone by the change, back in a place since.
  assert.deepEqual(undo(one({ home: at }), one(null, gone), one({ lent: at })).copy, { id: 'e1', lists: { lent: at } });
  // Taken off its place by the change, gone since.
  assert.deepEqual(undo(one({ home: at }), one(), one(null, gone)).copy, { id: 'e1', have: 'gone' });
  // Nothing since: as it was, both ways.
  assert.deepEqual(undo(one(null, gone), one({ study: at }), one({ study: at })).copy, { id: 'e1', have: 'gone' });
  assert.deepEqual(undo(one({ home: at }), one(null, gone), one(null, gone)).copy, { id: 'e1', lists: { home: at } });
});

test('one reading list at most: one of your own, or the one its reads speak of', () => {
  const book = (lists, ...reads) => ({ id: 'b', lists, reads, editions: [{ id: 'e1' }] });
  const read = (id, state, listed = true) => ({ id, state, date: '', ...(listed && { listed: at }) });
  const on = (b) => [...Object.keys(b.lists || {}), ...b.reads.filter((r) => r.listed).map((r) => r.state)];
  const own = book({ shared: at }), finished = book({}, read('r', 'finished'));
  assert.deepEqual(on(undo(own, finished, book({}, read('r2', 'reading'))).back), ['reading']);
  const reviewed = structuredClone(finished); reviewed.reads[0].review = { text: 'Good.' };
  assert.deepEqual(on(undo(own, finished, reviewed).back), ['finished']);
  assert.deepEqual(on(undo(finished, book({ shared: at }, read('r', 'finished', false)), book({ shared: { at: 'y' } }, read('r', 'finished', false))).back), ['shared']);
  assert.deepEqual(on(undo(own, finished, finished).back), ['shared']);
  assert.deepEqual(on(undo(finished, own, own).back), ['finished']);
});

test('a series given to many, and numbered since by hand: it stays with its number (review of 3.27.4)', () => {
  const was = { id: 'b', title: 'T', series: '', seriesNumber: null }, made = { ...was, series: 'Dune' }, now = { ...made, seriesNumber: 5 };
  const back = takenBack(was, made, now);
  assert.deepEqual([back.series, back.seriesNumber], ['Dune', 5]);
  assert.ok(partly(was, made, back));
  assert.equal(takenBack(was, made, { ...made, title: 'U' }).series, '');
});

test('books numbered, and one given another number or label since: the two stay together (review of 3.27.5)', () => {
  const was = { id: 'b', series: 'Dune', seriesNumber: 4, seriesLabel: '4/5' }, made = { ...was, seriesNumber: 1, seriesLabel: '' };
  const number = (now) => { const back = takenBack(was, made, now); return [back.series, back.seriesNumber, back.seriesLabel, partly(was, made, back)]; };
  assert.deepEqual(number({ ...made, seriesNumber: 6 }), ['Dune', 6, '', true]);
  assert.deepEqual(number({ ...made, seriesLabel: '1/2' }), ['Dune', 1, '1/2', true]);
  assert.deepEqual(number({ ...made, title: 'T' }), ['Dune', 4, '4/5', false]);
});
