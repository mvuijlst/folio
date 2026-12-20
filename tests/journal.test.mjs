// The reading journal and calendar (journal.js): what happened when, and reads side by side in a year.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { eventsOf, byMonth, periodsOf, lanesOf, mostAtOnce, longest, yearsOf, daysBetween, whenKnown, bulkDays, bulkCounts, onThisDay, nextMonthDay, quickOf, loggedOn } from '../journal.js';
import { readsView } from '../works.js';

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

/* What is known of when, and On this date (docs/plans/marginalia-and-on-this-date-plan.md). */

const readsOfAll = (books) => books.flatMap((b) => readsView(b).reads);

test('what a read says of when: a span, a day, a month, a year, a logged day, nothing', () => {
  const bulk = new Set(['2012-05-01']);
  const of = (r) => whenKnown({ state: 'finished', ...r }, bulk);
  assert.equal(of({ date: '2004-03-17', started: '2004-03-02' }), 'span');
  assert.equal(of({ date: '2004-03-17' }), 'day');
  assert.equal(of({ date: '2004-03-17', started: '2004-04-01' }), 'day');   // a start after the end says nothing
  assert.equal(of({ date: '2004-03' }), 'month');
  assert.equal(of({ date: '2004' }), 'year');
  assert.equal(of({ date: '2012-05-01', started: '2012-04-20' }), 'logged');
  assert.equal(of({ date: '' }), 'undated');
  assert.equal(whenKnown({ state: 'reading', started: '2026-12-10' }), 'span');
  assert.equal(whenKnown({ state: 'reading' }), 'undated');
  assert.equal(whenKnown({ state: 'planned' }), 'undated');
});

test('bulk days: five reads finished on one day, given-up and year-only reads not counted', () => {
  const five = Array.from({ length: 5 }, (_, i) => ({ date: '2012-05-01', state: 'finished', id: i }));
  assert.deepEqual([...bulkDays(five)], ['2012-05-01']);
  assert.deepEqual([...bulkDays([...five.slice(1), { date: '2012-05-01', state: 'abandoned' }])], []);
  // As wrapped.js makes them too.
  assert.deepEqual([...bulkDays(five.map((r) => ({ date: r.date, dnf: false })))], ['2012-05-01']);
  assert.deepEqual([...bulkDays(five.map((r) => ({ date: '2012', yearOnly: true })))], []);
});

const fires = book('fires', [{ id: 'f', ed: 'e1', date: '2013-12-20', rating: 8, text: 'Weer een dikke.' }]);
const outlaw = book('outlaw', [{ id: 'o', ed: 'e1', date: '2021-12-20', rating: 5, text: '', started: '2021-12-12' }]);
const long = book('long', [{ id: 'l', ed: 'e1', date: '2019-01-10', rating: 7, text: '', started: '2018-12-01' }]);
const yearOnly = book('year-only', [{ id: 'y', ed: 'e1', date: '2015', rating: 6, text: '' }]);
const left = book('left', [{ id: 'd', ed: 'e1', date: '2016-12-20', rating: null, text: '', dnf: true }], { abandoned: { at: '2016-12-20T10:00:00.000Z' } });
const begun = book('begun', [{ id: 'b', ed: 'e1', date: '2022-12-25', rating: 7, text: '', started: '2022-12-20' }]);
const leap = book('leap', [{ id: 'p', ed: 'e1', date: '2020-02-29', rating: 7, text: '' }]);
const going = book('going', [], { reading: { at: '2025-11-01T08:00:00.000Z', started: '2025-11-01' } });

test('On this date: finished, given up, started and going on through the day, newest year first', () => {
  const shelf = [fires, outlaw, long, yearOnly, left, begun, going];
  const days = onThisDay(shelf, '12-20', { today: '2026-12-20' });
  assert.deepEqual(days.map((d) => [d.year, d.events.map((e) => `${e.kind} ${e.book.id}`)]), [
    [2022, ['started begun']],
    [2021, ['finished outlaw']],
    [2018, ['reading long']],
    [2016, ['abandoned left']],
    [2013, ['finished fires']],
  ]);   // a year-only read is on no day; a read still going on stands on no day but the one it began
  assert.equal(days[1].events[0].rating, 5);
  assert.deepEqual([days[2].events[0].from, days[2].events[0].to], ['2018-12-01', '2019-01-10']);
});

test('On this date: a read going on stands on the days between its start and its end only', () => {
  assert.deepEqual(onThisDay([outlaw], '12-12', { today: '2026-12-20' }).map((d) => d.events.map((e) => e.kind)), [['started']]);
  assert.deepEqual(onThisDay([outlaw], '12-15', { today: '2026-12-20' }).map((d) => d.events.map((e) => e.kind)), [['reading']]);
  assert.deepEqual(onThisDay([outlaw], '12-21', { today: '2026-12-20' }), []);
  // Across the new year: 2018 on 1 December's anniversary, 2019 on 5 January's.
  assert.deepEqual(onThisDay([long], '01-05', { today: '2026-12-20' }).map((d) => [d.year, d.events[0].kind]), [[2019, 'reading']]);
});

test('On this date: never a bulk day, never today, a filter and a span narrow it', () => {
  const caughtUp = Array.from({ length: 5 }, (_, i) => book(`c${i}`, [{ id: `c${i}`, ed: 'e1', date: '2012-12-20', rating: 6, text: '' }]));
  const shelf = [fires, outlaw, ...caughtUp];
  const bulk = bulkDays(readsOfAll(shelf));
  assert.deepEqual([...bulk], ['2012-12-20']);
  assert.deepEqual(onThisDay(shelf, '12-20', { today: '2026-12-20', bulk }).map((d) => d.year), [2021, 2013]);
  assert.equal(onThisDay(shelf, '12-20', { today: '2026-12-20' }).some((d) => d.year === 2012), true);   // without the bulk days, it would
  // Something finished today is the journal's, not an earlier year's.
  const todayToo = book('today', [{ id: 't', ed: 'e1', date: '2026-12-20', rating: 9, text: '' }]);
  assert.deepEqual(onThisDay([todayToo, fires], '12-20', { today: '2026-12-20' }).map((d) => d.year), [2013]);
  // Earlier this year counts as another year would.
  assert.deepEqual(onThisDay([todayToo], '12-20', { today: '2026-12-21' }).map((d) => d.year), [2026]);
  assert.deepEqual(onThisDay(shelf, '12-20', { today: '2026-12-20', bulk, span: [2014, 2025] }).map((d) => d.year), [2021]);
  assert.deepEqual(onThisDay(shelf, '12-20', { today: '2026-12-20', bulk, keep: (b) => b.id !== 'outlaw' }).map((d) => d.year), [2013]);
  assert.deepEqual(onThisDay([outlaw, begun], '12-20', { today: '2026-12-20', kinds: ['finished'] }).map((d) => d.year), [2021]);
});

test('On this date: 29 February only on 29 February; the days go round the year', () => {
  assert.deepEqual(onThisDay([leap], '02-29', { today: '2026-12-20' }).map((d) => d.year), [2020]);
  assert.deepEqual(onThisDay([leap], '02-28', { today: '2026-12-20' }), []);
  assert.deepEqual(onThisDay([leap], '03-01', { today: '2026-12-20' }), []);
  // A read going on across the end of February in a year without a 29th has no 29th (review of 3.18.0, 3.1).
  const across = book('across', [{ id: 'a', ed: 'e1', date: '2023-03-02', rating: 7, text: '', started: '2023-02-25' }]);
  assert.deepEqual(onThisDay([across], '02-29', { today: '2026-12-20' }), []);
  assert.deepEqual(onThisDay([across], '02-28', { today: '2026-12-20' }).map((d) => [d.year, d.events[0].kind]), [[2023, 'reading']]);
  const leapAcross = book('leap-across', [{ id: 'q', ed: 'e1', date: '2024-03-02', rating: 7, text: '', started: '2024-02-25' }]);
  assert.deepEqual(onThisDay([leapAcross], '02-29', { today: '2026-12-20' }).map((d) => d.year), [2024]);
  assert.equal(nextMonthDay('02-28', 1), '02-29');
  assert.equal(nextMonthDay('02-29', 1), '03-01');
  assert.equal(nextMonthDay('12-31', 1), '01-01');
  assert.equal(nextMonthDay('01-01', -1), '12-31');
});

test('On this date: a read begun and ended on the day is one entry, under either kind (review of 3.19.0, 3)', () => {
  const oneDay = book('one-day', [{ id: 'd1', ed: 'e1', date: '2023-04-04', rating: 9, text: '', started: '2023-04-04' }]);
  const [day] = onThisDay([oneDay], '04-04', { today: '2026-12-20' });
  assert.deepEqual(day.events.map((e) => [e.kind, !!e.begun]), [['finished', true]]);
  assert.equal(onThisDay([oneDay], '04-04', { today: '2026-12-20', kinds: ['started'] })[0].events.length, 1);
  assert.equal(onThisDay([oneDay], '04-04', { today: '2026-12-20', kinds: ['abandoned'] }).length, 0);
});

test('Bulk counts: the days with five or more finished reads, each with how many (review of 3.19.0)', () => {
  const reads = [...Array(7)].map((_, i) => ({ state: 'finished', date: '2011-12-24' }))
    .concat([...Array(4)].map(() => ({ state: 'finished', date: '2012-01-02' })), [{ state: 'abandoned', date: '2011-12-24' }]);
  assert.deepEqual([...bulkCounts(reads)], [['2011-12-24', 7]]);
  assert.deepEqual([...bulkDays(reads)], ['2011-12-24']);
});

test('A comic or a book under 150 pages is read in a day: no bulk day of its own, never logged (Michel, 2026-12-20)', () => {
  const comic = { id: 'c', categories: ['comic'], editions: [{ id: 'e1', pages: 400 }] };
  const short = { id: 's', editions: [{ id: 'e1', pages: 120 }] };
  const run = { id: 'r', editions: [{ id: 'e1', pages: 30, issues: 6 }] };
  const audio = { id: 'a', editions: [{ id: 'e1', format: 'audiobook', pages: 90 }] };
  const unknown = { id: 'u', editions: [{ id: 'e1' }] };
  assert.deepEqual([comic, short, run, audio, unknown].map((b) => quickOf(b, { ed: 'e1' })), [true, true, false, false, false]);
  const day = '2011-12-24';
  const reads = [...Array(5)].map(() => ({ state: 'finished', date: day, quick: true })).concat([...Array(4)].map(() => ({ state: 'finished', date: day })));
  assert.equal(bulkDays(reads).size, 0);   // four that count: no bulk day
  const bulk = bulkDays(reads.concat([{ state: 'finished', date: day }]));
  assert.ok(bulk.has(day));
  assert.equal(whenKnown({ state: 'finished', date: day }, bulk), 'logged');
  assert.equal(whenKnown({ state: 'finished', date: day, quick: true }, bulk), 'day');
  assert.equal(whenKnown({ state: 'finished', date: day, comic: true }, bulk), 'day');
  assert.equal(whenKnown({ state: 'finished', date: day, pages: 120 }, bulk), 'day');
  assert.equal(loggedOn({ date: day, pages: 300 }, bulk), true);
  assert.equal(loggedOn({ date: day, pages: 100 }, bulk), false);
});
