// What must always be so of a book's place in a series, over every combination of a few values (review of 3.27.7).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setSeries } from '../works.js';
import { merge3 } from '../merge.js';
import { takenBack } from '../bulk.js';
import { EVERY, pairs, places } from './series-cases.mjs';

const none = (v) => v == null || v === '';
const said = (b) => ['series', 'seriesNumber', 'seriesLabel'].map((key) => (none(b[key]) ? null : b[key]));
const pair = (b) => JSON.stringify(said(b).slice(1));
const orphan = (b) => none(b.series) && pair(b) !== '[null,null]';
const show = (...xs) => xs.map((x) => JSON.stringify(x)).join(' ');
// Places as they are stored: a number, zero too, only in a series.
const STORED = [{ series: '' }, ...places(['Hainish', 'Dune'], [null, 0, 4], ['', '4/5'])];

test('combining: number and label are of one of the two books, and nothing, null and not there are the same', () => {
  const seen = new Map();
  for (const { work, from, over, made } of pairs()) {
    const sameNumber = said(work)[1] !== null && said(work)[1] === said(from)[1];
    assert.ok([pair(work), pair(from)].includes(pair(made)), show(work, from, over, made));
    if (sameNumber && !none(work.series)) assert.equal(said(made)[1], said(work)[1]);
    if (!orphan(work) && !orphan(from)) assert.ok(!orphan(made), show(work, from, over, made));
    const key = JSON.stringify([said(work), said(from), over]);
    if (seen.has(key)) assert.equal(JSON.stringify(said(made)), seen.get(key), show(work, from, over, made));
    seen.set(key, JSON.stringify(said(made)));
  }
});

test('two devices: never a number of no series, nor the number of one with the label of the other', () => {
  for (const base of STORED) for (const mine of STORED) for (const theirs of STORED) for (const prefer of ['mine', 'theirs']) {
    const of = (place) => ({ id: 'b', title: 'T', editions: [], reads: [], ...place });
    const { book } = merge3(of(base), of(mine), of(theirs), { prefer });
    assert.ok(!orphan(book) && [pair(mine), pair(theirs)].includes(pair(book)), show(base, mine, theirs, prefer, book));
  }
});

test('a change taken back: never a number of no series, nor half of a number and its label', () => {
  for (const before of STORED) for (const after of STORED) for (const now of STORED) {
    const back = takenBack({ id: 'b', ...before }, { id: 'b', ...after }, { id: 'b', ...now });
    assert.ok(!orphan(back) && [pair(before), pair(now)].includes(pair(back)), show(before, after, now, back));
  }
});

test('a series taken off takes its number and label along, and a next one starts without', () => {
  for (const place of EVERY) {
    const book = { ...place };
    setSeries(book, '');
    assert.deepEqual(said(book), [null, null, null], show(place));
    setSeries(book, 'Next');
    assert.deepEqual(said(book), ['Next', null, null], show(place));
    const named = { ...place };
    setSeries(named, 'Next');
    assert.equal(pair(named), none(place.series) ? '[null,null]' : pair(place), show(place));
  }
});
