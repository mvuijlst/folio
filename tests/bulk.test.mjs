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
