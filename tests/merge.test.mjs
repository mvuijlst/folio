// Putting together what two devices changed in one book (merge.js): the cases of the outside
// review of 2.52.2 and those around them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merge3, comesBack } from '../merge.js';

const STATUS = ['to-read', 'reading', 'read', 'abandoned'];
const base = {
  id: 'b1', title: 'Spread Me', author: 'Sarah Gailey', modified: '2026-12-17T10:00:00.000Z',
  lists: { reading: { at: '2026-12-01' } }, tags: ['horror'], categories: ['fictie'],
  editions: [{ id: 'e1', format: 'paper', pages: 300, lists: { library: { at: '2026-11-01' } } }],
  reviews: [{ id: 'r0', date: '2020-01-01', rating: 6, text: 'First read', ed: 'e1' }],
};
const copy = (x) => structuredClone(x);
const merge = (mine, theirs, opts) => merge3(base, mine, theirs, { groups: [STATUS], ...opts });

test('a review here and a tag there: both kept, nothing asked (the review’s own case)', () => {
  const mine = copy(base);
  mine.reviews.push({ id: 'r1', date: '', text: 'Halfway, and', ed: 'e1', begun: true });
  const theirs = copy(base);
  theirs.tags.push('queer');
  theirs.modified = '2026-12-17T11:00:00.000Z';
  const { book, conflicts } = merge(mine, theirs);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(book.tags, ['horror', 'queer']);
  assert.deepEqual(book.reviews.map((r) => r.id), ['r0', 'r1']);
  assert.equal(book.modified, theirs.modified);
});

test('different fields of the same review combine; the same field is a conflict', () => {
  const mine = copy(base), theirs = copy(base);
  mine.reviews[0].text = 'Better the second time';
  theirs.reviews[0].rating = 8;
  assert.deepEqual(merge(mine, theirs).conflicts, []);
  assert.deepEqual(merge(mine, theirs).book.reviews[0], { id: 'r0', date: '2020-01-01', rating: 8, text: 'Better the second time', ed: 'e1' });

  theirs.reviews[0].text = 'Worse the second time';
  const theirsWins = merge(mine, theirs);
  assert.deepEqual(theirsWins.conflicts, ['reviews.r0.text']);
  assert.equal(theirsWins.book.reviews[0].text, 'Worse the second time');
  assert.equal(merge(mine, theirs, { prefer: 'mine' }).book.reviews[0].text, 'Better the second time');
});

test('a review deleted on one device and left alone on the other is gone; deleted and edited is kept', () => {
  const mine = copy(base), theirs = copy(base);
  mine.reviews = [];
  theirs.title = 'Spread Me (Tor)';
  assert.deepEqual(merge(mine, theirs).book.reviews, []);
  theirs.reviews[0].text = 'Edited meanwhile';
  const { book, conflicts } = merge(mine, theirs);
  assert.deepEqual(conflicts, []);
  assert.equal(book.reviews[0].text, 'Edited meanwhile');
});

test('tags and categories: what either added, less what either took away', () => {
  const mine = copy(base), theirs = copy(base);
  mine.tags = ['queer'];                    // took horror away, added queer
  theirs.tags = ['horror', 'novella'];      // added novella
  theirs.categories = ['fictie', 'sf'];
  const { book, conflicts } = merge(mine, theirs);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(book.tags, ['novella', 'queer']);
  assert.deepEqual(book.categories, ['fictie', 'sf']);
});

test('a reading status set on both devices keeps one, and says so', () => {
  const mine = copy(base), theirs = copy(base);
  mine.lists = { read: { at: '2026-12-17' } };
  theirs.lists = { abandoned: { at: '2026-12-16' } };
  const { book, conflicts } = merge(mine, theirs, { prefer: 'mine' });
  assert.deepEqual(conflicts, ['lists']);
  assert.deepEqual(book.lists, { read: { at: '2026-12-17' } });
  // Only one device moved it: that move holds, no question.
  const moved = merge(mine, copy(base));
  assert.deepEqual([moved.book.lists, moved.conflicts], [{ read: { at: '2026-12-17' } }, []]);
});

test('editions: a new one here, pages fixed there', () => {
  const mine = copy(base), theirs = copy(base);
  mine.editions.push({ id: 'e2', format: 'audiobook' });
  theirs.editions[0].pages = 320;
  const { book, conflicts } = merge(mine, theirs);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(book.editions.map((e) => [e.id, e.pages]), [['e1', 320], ['e2', undefined]]);
});

test('what the booklog and the server keep comes from the newer copy, never from mine', () => {
  const mine = copy(base), theirs = copy(base);
  mine.boeken = 'old-slug';
  mine.rating = 9;
  theirs.boeken = 'spread-me';
  theirs.url = 'https://boeken.example/spread-me/';
  const { book, conflicts } = merge(mine, theirs, { prefer: 'mine' });
  assert.deepEqual(conflicts, []);
  assert.deepEqual([book.boeken, book.url, book.rating], ['spread-me', 'https://boeken.example/spread-me/', undefined]);
});

test('a note added on both devices, differently, is a conflict of its own', () => {
  const mine = copy(base), theirs = copy(base);
  mine.editions[0].lists.lent = { at: '2026-12-01', note: 'Anna' };
  theirs.editions[0].lists.lent = { at: '2026-12-02', note: 'Bert' };
  const { conflicts } = merge(mine, theirs);
  assert.deepEqual(conflicts, ['editions.e1.lists.lent.at', 'editions.e1.lists.lent.note']);
});

test('merge3: two copies kept as reads, on Reading here and on Read there: one reading list, the side preferred', async () => {
  const { merge3 } = await import('../merge.js');
  const base = { id: 'b', reads: [{ id: 'r1', state: 'finished', date: '2025-01-01', listed: { at: '2025-01-01T10:00:00.000Z' } }] };
  const mine = { id: 'b', reads: [{ id: 'r1', state: 'finished', date: '2025-01-01' }, { id: 'b-open', state: 'reading', date: '', listed: { at: '2026-12-01T10:00:00.000Z' } }] };
  const theirs = { id: 'b', reads: [{ id: 'r1', state: 'finished', date: '2025-01-01', listed: { at: '2025-02-01T10:00:00.000Z' } }] };
  const groups = [['to-read', 'reading', 'read', 'abandoned']];
  const { book, conflicts } = merge3(base, mine, theirs, { prefer: 'theirs', groups });
  assert.deepEqual(book.reads.filter((r) => r.listed).map((r) => r.id), ['r1']);
  assert.ok(!book.reads.some((r) => r.id === 'b-open'), 'the read only Reading spoke of goes');
  assert.ok(conflicts.includes('lists'));
  const kept = merge3(base, mine, theirs, { prefer: 'mine', groups }).book;
  assert.deepEqual(kept.reads.filter((r) => r.listed).map((r) => r.id), ['b-open']);
});

// The outside review of 3.14.0, 3.1: words begun, finished on one device while they went on on the other.
test('merge3: a review begun, finished on one device and changed on the other, is a conflict both ways', async () => {
  const R = await import('../reading.js');
  const begun = { id: 'b', editions: [{ id: 'e1' }], main: 'e1', reads: [] };
  R.startReading(begun, { at: '2026-12-01T10:00:00.000Z' });
  const id = R.readGoingOn(begun).id;
  R.saveDraft(begun, id, { text: 'Begun.', rating: 6 });
  const wrote = structuredClone(begun), finished = structuredClone(begun);
  R.saveDraft(wrote, id, { text: 'Begun, and more.', rating: 8 });
  R.finishReading(finished, { day: '2026-12-10', at: '2026-12-10T10:00:00.000Z' });
  for (const [mine, theirs] of [[wrote, finished], [finished, wrote]]) {
    const { book, conflicts } = merge3(begun, mine, theirs, { groups: [STATUS] });
    assert.deepEqual(conflicts, [`reads.${id}.review`]);
    assert.deepEqual(book.reads.find((r) => r.id === id), theirs.reads.find((r) => r.id === id), 'the newer copy’s read, whole');
    const kept = merge3(begun, mine, theirs, { prefer: 'mine', groups: [STATUS] }).book;
    assert.deepEqual(kept.reads.find((r) => r.id === id), mine.reads.find((r) => r.id === id), 'Use mine: yours, whole');
    for (const b of [book, kept]) {
      const read = b.reads.find((r) => r.id === id);
      assert.ok(!(read.date && read.review?.text === 'Begun, and more.'), 'never the new words finished');
    }
  }
  // Finished on one, left alone on the other: no conflict.
  assert.deepEqual(merge3(begun, begun, finished, { groups: [STATUS] }).conflicts, []);
});

// The outside review of 3.27.0, 1.3: the start of a read corrected here and its end there.
test('merge3: the two days of a read never end before it began', () => {
  const read = (more) => ({ id: 'b', reads: [{ id: 'r', state: 'finished', started: '2026-03-01', date: '2026-03-14', review: { text: 'Good.', rating: 8 }, ...more }] });
  const base = read(), start = read({ started: '2026-03-11' }), end = read({ date: '2026-03-06', review: { text: 'Better.', rating: 8 } });
  for (const [mine, theirs] of [[start, end], [end, start]]) for (const prefer of ['mine', 'theirs']) {
    const { book: { reads: [r] }, conflicts } = merge3(base, mine, theirs, { prefer });
    const [side] = (prefer === 'mine' ? mine : theirs).reads;
    assert.deepEqual([r.started, r.date, r.review.text], [side.started, side.date, 'Better.']);
    assert.deepEqual(conflicts, ['reads.r.date']);
  }
  // Both fit: put together, nothing asked.
  const fits = merge3(base, read({ started: '2026-03-03' }), end);
  assert.deepEqual([fits.book.reads[0].started, fits.book.reads[0].date, fits.conflicts], ['2026-03-03', '2026-03-06', []]);
  // Still going on where it is preferred: the days of the side that ended it.
  const going = { id: 'b', reads: [{ id: 'r', state: 'reading', started: '2026-03-01', date: '' }] };
  const later = structuredClone(going); later.reads[0].started = '2026-03-10';
  const ended = structuredClone(going); Object.assign(ended.reads[0], { state: 'finished', date: '2026-03-06' });
  const { started, date, state } = merge3(going, later, ended, { prefer: 'mine' }).book.reads[0];
  assert.deepEqual([started, date, state], ['2026-03-01', '2026-03-06', 'finished']);
  // Stored so before: a tag is no reason to change it.
  const odd = read({ started: '2026-04-01' });
  assert.deepEqual(merge3(odd, { ...odd, tags: ['a'] }, { ...odd, tags: ['b'] }).conflicts, []);
});

// The outside review of 3.27.2, 3: a copy moved here and gone there.
test('merge3: a copy is never gone and in a place at once', () => {
  const PLACES = ['study', 'kitchen', 'out'], groups = [STATUS, PLACES], day = { at: '2026-12-01' };
  const make = (on, have) => ({ id: 'b', editions: [{ id: 'e1', format: 'paper', ...(on && { lists: on }), ...(have && { have }) }] });
  const start = make({ study: day }), moved = make({ kitchen: day }), gone = make(null, 'gone');
  for (const [mine, theirs] of [[moved, gone], [gone, moved]]) for (const prefer of ['mine', 'theirs']) {
    const { book, conflicts } = merge3(start, mine, theirs, { prefer, groups });
    assert.deepEqual(book, prefer === 'mine' ? mine : theirs, 'one side’s, whole');
    assert.deepEqual(conflicts, ['editions.e1.have'], 'and you choose');
  }
  // Only one of them said where it is: nothing to ask, and a list in no set stays.
  const wished = make({ study: day, wish: day });
  for (const [mine, theirs] of [[wished, gone], [gone, wished]]) {
    assert.deepEqual(merge3(start, mine, theirs, { groups }), { book: make({ wish: day }, 'gone'), conflicts: [] });
  }
  // Every pair of changes, from every start.
  const states = [start, moved, gone, wished, make(), make({ study: day }, 'go'), make({ out: { ...day, note: 'Jan' } }), make({ wish: day }, 'gone'), make(null, 'go')];
  for (const from of states) for (const mine of states) for (const theirs of states) for (const prefer of ['mine', 'theirs']) {
    const [e] = merge3(from, mine, theirs, { prefer, groups }).book.editions;
    const on = PLACES.filter((id) => e.lists?.[id]);
    assert.ok(on.length <= 1 && !(e.have === 'gone' && on.length), JSON.stringify({ from, mine, theirs, prefer, e }));
  }
  // Stored so before: a tag is no reason to change it.
  const odd = make({ study: day }, 'gone');
  assert.deepEqual(merge3(odd, { ...odd, tags: ['a'] }, { ...odd, tags: ['b'] }, { groups }).conflicts, []);
});

test('the series taken off here and its number corrected there: one side’s, never a number of no series (review of 3.27.4)', () => {
  const was = { ...copy(base), series: 'Hainish', seriesNumber: 4 };
  const off = { ...copy(was), series: '', seriesNumber: null, seriesLabel: '' }, six = { ...copy(was), seriesNumber: 6 };
  for (const [mine, theirs] of [[off, six], [six, off]]) for (const prefer of ['mine', 'theirs']) {
    const { book, conflicts } = merge3(was, mine, theirs, { groups: [STATUS], prefer });
    const side = prefer === 'mine' ? mine : theirs;
    assert.deepEqual([book.series, book.seriesNumber], [side.series, side.seriesNumber]);
    assert.ok(conflicts.some((path) => path.startsWith('series')), 'both changed it: asked');
  }
  const renamed = merge3(was, six, { ...copy(was), series: 'Hainish Cycle' }, { groups: [STATUS] });
  assert.deepEqual([renamed.book.series, renamed.book.seriesNumber, renamed.conflicts], ['Hainish Cycle', 6, []], 'a name and a number: both');
});

test('a book deleted for good comes back only on purpose (review of 3.27.4)', () => {
  const row = { id: 'b1' };
  assert.ok(comesBack(undefined, { known: true }) && comesBack(undefined, { erased: true }));
  assert.ok(!comesBack(undefined), 'a new book');
  assert.ok(!comesBack(row, { known: true }) && !comesBack(row, { erased: true }), 'it is there');
  assert.ok(!comesBack(undefined, { known: true, erased: true, back: true }), 'a restore, a sync');
});

test('the number in a series and the label shown instead of it: both one side’s (review of 3.27.5)', () => {
  const was = { ...copy(base), series: 'Hainish', seriesNumber: 4 };
  const six = { ...copy(was), seriesNumber: 6 }, label = { ...copy(was), seriesLabel: '4/5' };
  for (const [mine, theirs] of [[six, label], [label, six]]) for (const prefer of ['mine', 'theirs']) {
    const { book, conflicts } = merge3(was, mine, theirs, { groups: [STATUS], prefer });
    const side = prefer === 'mine' ? mine : theirs;
    assert.deepEqual([book.series, book.seriesNumber, book.seriesLabel || ''], ['Hainish', side.seriesNumber, side.seriesLabel || '']);
    assert.deepEqual(conflicts, ['seriesNumber'], 'asked');
  }
  const { book, conflicts } = merge3(was, { ...copy(was), seriesNumber: 4.5, seriesLabel: '4/5' }, { ...copy(was), tags: ['x'] }, { groups: [STATUS] });
  assert.deepEqual([book.seriesNumber, book.seriesLabel, conflicts], [4.5, '4/5', []], 'changed on one side only: nothing to ask');
});

test('the book as it was before it was deleted for good is never written again, restored or not (review of 3.27.5)', () => {
  assert.ok(comesBack({ id: 'b1' }, { left: true }) && comesBack(undefined, { left: true }));
  assert.ok(!comesBack({ id: 'b1' }, { left: true, back: true }), 'brought back on purpose');
});
