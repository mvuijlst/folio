// Which lists a book and its copies are on, a copy's mark, and what a scan does to a copy you have (places.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { READING, place, putOn, putLists, moveCopy, changeLists, onList, placesOf, setHave, targetsOf, copyScanned, scanOnto, isStatus, stillThere, changeCopy } from '../places.js';
import * as R from '../reading.js';
import { newWork, addEdition, fillEdition, blankEdition } from '../works.js';

const at = '2026-12-10T08:00:00.000Z', then = '2026-12-22T09:00:00.000Z';
const lists = [
  ...['to-read', 'reading', 'read', 'abandoned'].map((id) => ({ id, group: READING })), { id: 'again', group: READING },
  { id: 'study', group: 'Place' }, { id: 'kitchen', group: 'Place' }, { id: 'lent', group: '' }, { id: 'wish', group: '' },
];
const copy = (id, on = {}, have) => ({ id, format: 'paper', isbn: '9780306406157', ...(Object.keys(on).length && { lists: Object.fromEntries(Object.keys(on).map((l) => [l, { at }])) }), ...(have && { have }) });
const book = (...editions) => ({ id: 'b', v: 2, title: 'T', author: 'A', lists: {}, reads: [], editions });
const onLists = (e) => Object.keys(e.lists || {}).sort();

test('a list of a set takes the copy off the others of that set only', () => {
  const on = place({ study: { at }, lent: { at, note: 'Jan' } }, 'kitchen', { lists, at: then });
  assert.deepEqual(on, { lent: { at, note: 'Jan' }, kitchen: { at: then } });
  assert.deepEqual(place({ study: { at } }, 'study', { lists, at: then }), { study: { at } }, 'where it is already keeps its day');
  assert.deepEqual(place({}, 'nowhere', { lists }), {});
  assert.ok(isStatus('read', []) && isStatus('again', lists) && !isStatus('study', lists));
});

test('a reading list goes on the book, any other on the copy', () => {
  const b = book(copy('e1', { study: 1 }), copy('e2'));
  putOn(b, b.editions[1], 'kitchen', { lists, at });
  putOn(b, b.editions[1], 'read', { lists, at });
  assert.deepEqual([onLists(b.editions[0]), onLists(b.editions[1]), R.readingList(b)], [['study'], ['kitchen'], 'read']);
  putOn(b, null, 'again', { lists, at });
  assert.deepEqual([R.readingList(b) || null, Object.keys(b.lists)], [null, ['again']], 'one of your own in the reading set takes it off Read');
});

test('the lists of a form', () => {
  const b = book(copy('e1', { study: 1 }));
  putLists(b, b.editions[0], { 'to-read': { at }, lent: { at, note: 'Jan' } }, { lists });
  assert.deepEqual([R.readingList(b), b.editions[0].lists], ['to-read', { lent: { at, note: 'Jan' } }]);
  putLists(b, null, {}, { lists });
  assert.deepEqual([R.readingList(b) || null, onLists(b.editions[0])], [null, ['lent']], 'without a copy only the reading status is set');
  putLists(b, b.editions[0], {}, { lists });
  assert.equal('lists' in b.editions[0], false);
});

test('gone, a copy is in no place; the lists that are none stay', () => {
  const e = copy('e1', { study: 1, wish: 1 });
  setHave(e, 'go', { lists });
  assert.deepEqual([e.have, onLists(e)], ['go', ['study', 'wish']]);
  setHave(e, 'gone', { lists });
  assert.deepEqual([e.have, onLists(e)], ['gone', ['wish']]);
  setHave(e, 'keep', { lists });
  assert.equal('have' in e, false);
});

test('scanned onto a place, a copy that was gone is here again', () => {
  const b = book(copy('e1', {}, 'gone'));
  assert.deepEqual(scanOnto(b, b.editions[0], { target: ['study'], lists, at }), { lists: ['study'], have: '', back: true });
  assert.deepEqual([b.editions[0].have, onLists(b.editions[0])], [undefined, ['study']]);
  const lent = book(copy('e1', { lent: 1 }, 'gone'));
  assert.equal(scanOnto(lent, lent.editions[0], { target: ['lent'], lists, at }).back, true, 'on that list already, too');
  assert.deepEqual([lent.editions[0].have, onLists(lent.editions[0])], [undefined, ['lent']]);
  const read = book(copy('e1', {}, 'gone'));
  assert.deepEqual(scanOnto(read, read.editions[0], { target: ['read'], lists, at }), { lists: ['read'], have: '', back: false }, 'a reading list says nothing of the copy');
  assert.equal(read.editions[0].have, 'gone');
});

test('put in a place from the selection, a gone copy is here again too; on a loose list it is not', () => {
  const b = book(copy('e1', {}, 'gone'));
  putOn(b, b.editions[0], 'wish', { lists, at });
  assert.equal(b.editions[0].have, 'gone');
  putOn(b, b.editions[0], 'study', { lists, at });
  assert.equal(b.editions[0].have, undefined);
});

test('a copy that can go stays so when it is moved', () => {
  const b = book(copy('e1', { study: 1 }, 'go'));
  assert.deepEqual(scanOnto(b, b.editions[0], { target: ['kitchen'], lists, at }), { lists: ['kitchen'], have: '', back: false });
  assert.deepEqual([b.editions[0].have, onLists(b.editions[0])], ['go', ['kitchen']]);
});

test('scanned as can go or gone', () => {
  const b = book(copy('e1', { study: 1 })), e = b.editions[0];
  assert.deepEqual(scanOnto(b, e, { have: 'go', lists, at }), { lists: [], have: 'go', back: false });
  assert.deepEqual([e.have, onLists(e)], ['go', ['study']], 'it stays where it is');
  assert.deepEqual(scanOnto(b, e, { have: 'go', lists, at }), { lists: [], have: '', back: false }, 'nothing left to do');
  assert.deepEqual(scanOnto(b, e, { have: 'go', target: ['kitchen'], lists, at }).lists, ['kitchen'], 'unless a place is chosen for it as well');
  assert.deepEqual(scanOnto(b, e, { have: 'gone', target: ['study', 'wish'], lists, at }), { lists: ['wish'], have: 'gone', back: false });
  assert.deepEqual([e.have, onLists(e)], ['gone', ['wish']], 'gone, it is in no place');
  assert.equal(scanOnto(b, e, { have: 'keep', lists, at }).have, 'keep');
  assert.equal('have' in e, false);
  const plain = book({ id: 'e1', isbn: 'x' });
  scanOnto(plain, plain.editions[0], { have: 'go', lists, at });
  assert.equal(plain.editions[0].format, 'paper', 'a mark is a paper copy’s');
  assert.deepEqual(targetsOf(['study', 'read', 'lent'], 'gone', lists), ['read', 'lent']);
});

test('which of several copies a barcode is', () => {
  const b = book(copy('gone', { lent: 1 }, 'gone'), copy('a', { study: 1 }), copy('go', { kitchen: 1 }, 'go'));
  const found = b.editions.map((edition) => ({ book: b, edition }));
  const which = (o) => copyScanned(found, { lists, ...o }).edition.id;
  assert.equal(which({ target: ['kitchen'] }), 'go', 'the one that is there already');
  assert.equal(which({ target: ['lent'] }), 'a', 'not the one that is gone');
  assert.equal(which({ target: [] }), 'a');
  assert.equal(which({ have: 'go' }), 'go');
  assert.equal(which({ have: 'gone' }), 'gone');
  assert.equal(copyScanned(found.slice(1), { lists, have: 'gone' }).edition.id, 'go', 'what could go, went');
  assert.equal(copyScanned(found.slice(0, 1), { lists, target: ['study'] }).edition.id, 'gone', 'the only one there is');
  assert.equal(copyScanned([], { lists }), null);
});

test('a book new to the shelf gets its mark on the copy', () => {
  const flat = { id: 'n', title: 'N', author: 'A', format: 'paper', lists: { wish: { at } }, have: 'go' };
  const work = newWork(flat, ['read']);
  assert.deepEqual([work.have, work.editions[0].have], [undefined, 'go']);
  assert.equal(addEdition(work, { ...flat, have: 'gone' }, { status: ['read'] }).have, 'gone');
  assert.equal('have' in addEdition(work, { ...flat, have: undefined }, { status: ['read'] }), false);
  const blank = { id: 'e9', format: 'paper' };
  assert.equal(fillEdition(work, blank, flat, { status: ['read'] }).have, 'go');
  assert.equal(blankEdition({ editions: [{ id: 'e1', format: 'paper', have: 'gone' }] }, 'paper'), undefined, 'a copy found isn’t the one that is gone');
});

test('moved from a selection: only the copy the row shows (review of 3.27.0, 1.1)', () => {
  const set = ['study', 'kitchen'];
  const make = () => { const b = book(copy('e1', { study: 1, lent: 1 }), copy('e2', { kitchen: 1 })); b.editions[1].lists.kitchen.note = 'Jan'; return b; };
  let b = make();
  moveCopy(b, b.editions[0], 'kitchen', set, { lists, at: then });
  assert.deepEqual(b.editions.map((e) => e.lists), [{ lent: { at }, kitchen: { at: then } }, { kitchen: { at, note: 'Jan' } }]);
  b = make();
  moveCopy(b, b.editions[0], '', set, { lists });
  assert.deepEqual(b.editions.map(onLists), [['lent'], ['kitchen']], 'none: that copy only');
  b = make();
  moveCopy(b, b.editions[1], 'kitchen', set, { lists, at: then });
  assert.deepEqual(b.editions, make().editions, 'where it is already: its day and its note stay');
  assert.deepEqual(Object.keys(placesOf(b, b.editions[0], set)), ['study']);
});

test('the e-book shown, a place goes on the paper copy, and comes off the e-book', () => {
  const b = book({ ...copy('e1', { study: 1 }), format: 'ebook' }, copy('e2', {}, 'gone'), copy('e3', { kitchen: 1 }));
  b.editions[0].lists.study.note = 'top';
  assert.deepEqual(Object.keys(placesOf(b, b.editions[0], ['study', 'kitchen'])), ['study']);
  moveCopy(b, b.editions[0], 'study', ['study', 'kitchen'], { lists, at: then });
  assert.deepEqual(b.editions.map((e) => e.lists), [undefined, { study: { at, note: 'top' } }, { kitchen: { at } }]);
  assert.equal(b.editions[1].have, undefined, 'in a place, it is here again');
});

const asks = lists.map((l) => (l.id === 'lent' ? { ...l, noteLabel: 'Lent to' } : l));
const change = (b, i, mode, picked, notes = {}) => { changeLists(b, b.editions[i], ['lent', 'wish'], mode, new Set(picked), { lists: asks, notes, at: then }); return b.editions.map((e) => e.lists); };
const jans = (first = {}) => { const b = book(copy('e1', first), copy('e2', { lent: 1, wish: 1 })); b.editions[1].lists.lent.note = 'Jan'; return b; };
const his = { lent: { at, note: 'Jan' }, wish: { at } };

test('lent from a selection: the copy shown, whatever another copy is on', () => {
  assert.deepEqual(change(jans(), 0, 'add', ['lent'], { lent: 'Piet' }), [{ lent: { at: then, note: 'Piet' } }, his]);
  assert.deepEqual(change(jans(), 0, 'add', ['lent']), [{ lent: { at: then } }, his]);
  assert.deepEqual(change(jans(), 0, 'add', ['wish']), [undefined, his], 'a list that asks nothing already has the book');
  assert.deepEqual(change(jans(), 1, 'add', ['lent'], { lent: 'Piet' })[1].lent, { at, note: 'Piet' }, 'the copy shown is lent already: to someone else now');
});

test('removed or replaced from a selection: of the copy shown only (F-203)', () => {
  const both = { study: 1, lent: 1, wish: 1 }, day = { at };
  assert.deepEqual(change(jans(both), 0, 'remove', ['lent']), [{ study: day, wish: day }, his]);
  assert.deepEqual(change(jans(), 0, 'remove', ['lent', 'wish']), [undefined, his], 'not on it: nothing changes');
  assert.deepEqual(change(jans(both), 0, 'replace', ['wish']), [{ study: day, wish: day }, his], 'a place is no part of it');
  assert.deepEqual(change(jans({ lent: 1 }), 0, 'replace', ['wish']), [{ wish: { at: then } }, his], 'what is chosen is on the copy shown');
  assert.deepEqual(change(jans({ lent: 1 }), 0, 'replace', []), [undefined, his]);
  assert.deepEqual(change(jans(), 1, 'replace', ['lent']), [undefined, { lent: his.lent }], 'kept, with its day and note');
});

test('what is counted beside a list is what the change would find', () => {
  const b = jans(), on = (i, id, mode) => onList(b, b.editions[i], id, mode, { lists: asks });
  assert.deepEqual(['add', 'remove', 'replace'].map((mode) => [on(0, 'lent', mode), on(0, 'wish', mode), on(1, 'lent', mode)]),
    [[false, true, true], [false, false, true], [false, false, true]]);
});

test('the e-book shown is on a list: off it there, and on the paper copy when it is lent to someone', () => {
  const make = () => { const b = book({ ...copy('e1', { lent: 1 }), format: 'ebook' }, copy('e2'), copy('e3', { lent: 1 })); return b; };
  const day = { lent: { at } };
  assert.deepEqual(change(make(), 0, 'remove', ['lent']), [undefined, undefined, day]);
  assert.deepEqual(change(make(), 0, 'add', ['lent'], { lent: 'Piet' }), [undefined, { lent: { at, note: 'Piet' } }, day]);
  assert.deepEqual(change(make(), 0, 'add', ['lent']), [day, undefined, day], 'as it is');
});

test('the e-book shown: taking off and replacing never touch the paper copy (review of 3.27.2, 2)', () => {
  const make = () => { const b = book(copy('e1', { lent: 1, wish: 1 }), { ...copy('e2', { wish: 1 }), format: 'ebook' }); b.editions[0].lists.lent.note = 'Jan'; return b; };
  assert.deepEqual(change(make(), 1, 'remove', ['wish']), [his, undefined]);
  assert.deepEqual(change(make(), 1, 'remove', ['lent']), [his, { wish: { at } }]);
  assert.deepEqual(change(make(), 1, 'replace', ['lent']), [his, { lent: { at: then } }], 'what is chosen is on the copy shown, in the paper copy’s stead nothing');
  assert.deepEqual(change(make(), 1, 'replace', []), [his, undefined]);
  assert.deepEqual(change(make(), 1, 'replace', ['wish']), [his, { wish: { at } }], 'on it already: its day stays');
  const b = make(), on = (id, mode) => onList(b, b.editions[1], id, mode, { lists: asks });
  assert.deepEqual(['add', 'remove', 'replace'].map((mode) => on('lent', mode)), [true, false, false], 'and that is what is counted');
});

test('a selection is of the copies selected: one that is no longer there is left alone (review of 3.27.2, 1)', () => {
  const a = { ...book(copy('e1'), copy('e2')), id: 'a' }, b = { ...book(copy('e1')), id: 'b' };
  const picks = new Map([['a', 'e2'], ['b', 'e1'], ['deleted', 'e1']]);
  assert.deepEqual(stillThere(picks, [b, a]), { there: [a, b], lost: ['deleted'] }, 'in the order selected');
  a.editions.pop();
  assert.deepEqual(stillThere(picks, [b, a]), { there: [b], lost: ['a', 'deleted'] }, 'never its other copy instead');
});

test('a form writes what was changed in it, on what the copy is by now (review of 3.27.2, 3)', () => {
  const day = { at }, was = { on: { study: day, lent: { at, note: 'Jan' } } };
  const save = (e, is, from = was) => [changeCopy(e, from, is, { lists, at: then }), e.have, e.lists];
  const gone = () => copy('e1', { wish: 1 }, 'gone');
  // Marked gone in another tab while the form was open.
  assert.deepEqual(save(gone(), { on: { kitchen: day, lent: was.on.lent } }), [true, undefined, { wish: day, kitchen: day }], 'put in a place: here again');
  assert.deepEqual(save(gone(), was), [false, 'gone', { wish: day }], 'nothing changed in the form: gone it stays, in no place');
  assert.deepEqual(save(gone(), { on: { study: day, lent: { at, note: 'Piet' } } }), [false, 'gone', { wish: day, lent: { at, note: 'Piet' } }], 'only a list in no set changed');
  // Moved in another tab.
  assert.deepEqual(save(copy('e1', { kitchen: 1 }), { on: { study: day } })[2], { kitchen: day }, 'lent no longer; where it stands by now stays');
  assert.deepEqual(save(copy('e1', { kitchen: 1 }), { on: {} })[2], undefined, 'in no place, said in the form');
  // The mark is asked in the same form.
  const marked = (e, from, to, on = was.on) => save(e, { on, have: to }, { ...was, have: from });
  assert.deepEqual(marked(copy('e1', { kitchen: 1 }), 'keep', 'gone'), [false, 'gone', undefined], 'gone, wherever it stands by now');
  assert.deepEqual(marked(gone(), 'keep', 'keep'), [false, 'gone', { wish: day }], 'the mark of another tab stays');
  assert.deepEqual(marked(copy('e1', { study: 1 }), 'keep', 'gone', { kitchen: day }), [false, 'gone', undefined], 'both in one form: gone');
  assert.deepEqual(save(gone(), { on: { kitchen: day }, have: 'gone' }, { on: {}, have: 'gone' }), [true, undefined, { wish: day, kitchen: day }], 'a gone copy put in a place is here again');
});
