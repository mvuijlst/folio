// The reading journal and calendar (journal.js): what happened when, and reads side by side in a year.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, byMonth, periodsOf, lanesOf, mostAtOnce, longest, yearsOf, daysBetween } from '../journal.js';

const book = (id, reviews, lists = { read: { at: '2026-12-01T10:00:00.000Z' } }) =>
  ({ id, v: 2, title: id, editions: [{ id: 'e1' }], main: 'e1', reviews, lists });

const spread = book('spread', [{ id: 'r1', ed: 'e1', date: '2026-12-18', rating: 7, text: 'x', started: '2026-12-16' }]);
const fisher = book('fisher', [{ id: 'r2', ed: 'e1', date: '2026-12-15', rating: 8, text: '', started: '2026-12-09' }]);
const gaveUp = book('gave-up', [{ id: 'r3', ed: 'e1', date: '2026-12-07', rating: null, text: '', dnf: true }], { abandoned: { at: '2026-12-07T10:00:00.000Z' } });
const old = book('old', [{ id: 'r4', ed: 'e1', date: '2019', rating: 6, text: '' }]);
const now = book('now', [], { reading: { at: '2026-12-10T08:00:00.000Z', started: '2026-12-10' } });

test('the journal: starts, ends and given-up reads, newest first', () => {
  const events = eventsOf([spread, fisher, gaveUp, old, now]);
  assert.deepEqual(events.map((e) => [e.day, e.kind, e.book.id, e.rating]), [
    ['2026-12-18', 'finished', 'spread', 7],
    ['2026-12-16', 'started', 'spread', null],
    ['2026-12-15', 'finished', 'fisher', 8],
    ['2026-12-10', 'started', 'now', null],
    ['2026-12-09', 'started', 'fisher', null],
    ['2026-12-07', 'abandoned', 'gave-up', null],
    ['2019', 'finished', 'old', 6],
  ]);
  assert.deepEqual(byMonth(events).map((g) => [g.key, g.events.length]), [['2026-12', 6], ['2019', 1]]);
});

test('on one day an end comes before a start', () => {
  const next = book('next', [], { reading: { at: '2026-12-18T20:00:00.000Z', started: '2026-12-18' } });
  assert.deepEqual(eventsOf([next, spread]).slice(0, 2).map((e) => e.kind), ['finished', 'started']);
});

test('the calendar: known periods, marks where only the end is known, a read going on to today', () => {
  const periods = periodsOf([spread, gaveUp, old, now], '2026-12-18');
  assert.deepEqual(periods.map((p) => [p.book.id, p.from, p.to, p.known, p.open]), [
    ['spread', '2026-12-16', '2026-12-18', true, false],
    ['gave-up', null, '2026-12-07', false, false],
    ['now', '2026-12-10', '2026-12-18', true, true],
  ]);   // 'old' says only a year: not in the calendar
  assert.deepEqual(yearsOf(periods), [2026]);
});

test('reads that overlap stand on different lanes; one that follows takes a lane back', () => {
  const p = (id, from, to) => ({ book: { id }, from, to, known: true });
  const { placed, lanes } = lanesOf([p('a', '2026-01-01', '2026-01-20'), p('b', '2026-01-10', '2026-02-01'), p('c', '2026-01-21', '2026-01-30'),
    p('last-year', '2025-12-20', '2026-01-05'), p('elsewhere', '2024-01-01', '2024-02-01')], 2026);
  assert.deepEqual(placed.map((x) => [x.book.id, x.lane]), [['last-year', 0], ['a', 1], ['b', 0], ['c', 1]]);
  assert.equal(lanes, 2);
  // Marks a few days apart need room for their dots: with six days each, they stand on two lanes.
  const m = (id, to) => ({ book: { id }, from: null, to, known: false });
  assert.deepEqual(lanesOf([m('x', '2026-05-01'), m('y', '2026-05-04'), m('z', '2026-05-09')], 2026, 6).placed.map((x) => x.lane), [0, 1, 0]);
  assert.deepEqual(lanesOf([m('x', '2026-05-01'), m('y', '2026-05-04')], 2026).placed.map((x) => x.lane), [0, 0]);
});

test('most at once, the longest, and days between', () => {
  const p = (from, to, extra = {}) => ({ from, to, known: true, ...extra });
  const periods = [p('2026-01-01', '2026-01-10'), p('2026-01-10', '2026-01-12'), p('2026-01-05', '2026-03-01'), { from: null, to: '2026-01-06', known: false }, p('2026-02-01', '2026-12-18', { open: true })];
  assert.deepEqual(mostAtOnce(periods), { n: 3, day: '2026-01-10' });   // the open read is left out
  assert.deepEqual(mostAtOnce([p('2020-01-01', '2026-12-18', { open: true })]), { n: 0, day: null });
  assert.equal(longest(periods).days, 56);   // 5 January to 1 March, both days counted
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2);   // over the change to summer time
});

test('Year read and the filters of a copy hold for single reads, as in the charts (review of 3.7.0, 2.3)', () => {
  const twice = book('twice', [
    { id: 'a', ed: 'e1', date: '2020-05-04', rating: 6, text: '', started: '2020-04-20' },
    { id: 'b', ed: 'e2', date: '2026-03-02', rating: 9, text: '', started: '2026-02-10' },
  ]);
  twice.editions.push({ id: 'e2', format: 'audiobook' });
  const span = [2020, 2020];
  assert.deepEqual(eventsOf([twice], { span }).map((e) => [e.day, e.kind, e.rating]), [
    ['2020-05-04', 'finished', 6], ['2020-04-20', 'started', null],
  ]);
  const periods = periodsOf([twice], '2026-12-18');
  assert.deepEqual(yearsOf(periods, span), [2020]);
  assert.deepEqual(yearsOf(periods), [2026, 2020]);
  const keep = (b, read) => read.ed === 'e2';   // say, Format: audiobook
  assert.deepEqual(eventsOf([twice], { keep }).map((e) => e.read.id), ['b', 'b']);
  assert.deepEqual(periodsOf([twice], '2026-12-18', { keep }).map((p) => p.read.id), ['b']);
});
