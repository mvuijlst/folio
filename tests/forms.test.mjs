// What a form changed is written on what the record is by now, and nothing else (forms.js; review of 3.27.3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedIn, wordsNow, namesNow, sameLists, bookChanges, editionChanges } from '../forms.js';

test('only what was changed; nothing said is one thing, however it is said', () => {
  assert.deepEqual(changedIn({ title: 'A', series: '', tags: [], pages: null }, { title: 'A', tags: [], pages: undefined }), {});
  assert.deepEqual(changedIn({ title: 'A', series: 'S' }, { title: 'B' }), { title: 'B', series: null }, 'a field emptied is said');
  assert.deepEqual(changedIn({ people: [{ name: 'X', role: '' }] }, { people: [{ role: '', name: 'X' }] }), {}, 'the order of the keys says nothing');
  assert.deepEqual(changedIn({ reference: true }, { reference: false }), { reference: false }, 'a no is not nothing');
});

test('tags and categories: added and taken off, on those there are by now', () => {
  assert.deepEqual(wordsNow(['a', 'new'], ['a', 'b'], ['a', 'b', 'c']), ['a', 'new', 'c'], 'one added elsewhere stays, one taken off elsewhere stays off');
  assert.deepEqual(wordsNow(['a', 'new'], ['a'], []), ['new']);
  assert.deepEqual(wordsNow(undefined, [], ['a']), ['a']);
});

test('a name in two languages: the one changed, and the other as it is by now', () => {
  const opened = { nl: 'stem', en: 'voice' };
  assert.deepEqual(namesNow({ nl: 'stem', en: 'narrator' }, opened, { nl: 'verteller', en: 'voice' }), { nl: 'verteller', en: 'narrator' });
  assert.deepEqual(namesNow({ nl: 'stem', en: 'voice' }, opened, { nl: 'stem', en: '' }), { nl: 'stem', en: '' }, 'emptied is emptied');
  assert.deepEqual(namesNow(undefined, undefined, { nl: 'x', en: '' }), { nl: 'x', en: '' });
});

test('the reading lists of a form: the same ones with the same notes, whenever that was', () => {
  assert.ok(sameLists({ reading: { at: '1' } }, { reading: { at: '2', note: '' } }));
  assert.ok(!sameLists({}, { reading: { at: '1' } }) && !sameLists({ reading: {} }, { read: {} }) && !sameLists({ again: { note: 'x' } }, { again: { note: 'y' } }));
});

test('a book: a title corrected leaves what another tab changed', () => {
  const opened = { title: 'Old', author: 'A', series: 'S', seriesNumber: 1, seriesLabel: '', tags: ['a'], categories: [] };
  const now = { title: 'Old', author: 'A', series: 'T', seriesNumber: 2, tags: ['a', 'theirs'], categories: ['c'], reference: true };
  assert.deepEqual(bookChanges(now, opened, { ...opened, title: 'New' }), { title: 'New' });
  assert.deepEqual(bookChanges(now, opened, { ...opened, tags: ['a', 'mine'] }), { tags: ['a', 'theirs', 'mine'] });
  assert.deepEqual(bookChanges(now, opened, { ...opened, title: 'New', series: 'U' }), { title: 'New', series: 'U' }, 'changed in both: the form’s');
  // The number and its label are one fact: "4/5" gone, the number says it.
  assert.deepEqual(bookChanges(now, { ...opened, seriesNumber: 4, seriesLabel: '4/5' }, { ...opened, seriesNumber: 4 }), { seriesNumber: 4, seriesLabel: '' });
});

test('an edition: the format, the pages and the length go together', () => {
  const opened = { format: 'paper', pages: 300, duration: '', publisher: 'P', isbn: '1' };
  assert.deepEqual(editionChanges({ format: 'paper', pages: 320, publisher: 'P' }, opened, { ...opened, publisher: 'Q' }), { publisher: 'Q' }, 'pages found meanwhile stay');
  assert.deepEqual(editionChanges({ format: 'paper', pages: 320 }, opened, { ...opened, format: 'audiobook', pages: null, duration: '10u' }), { format: 'audiobook', pages: null, duration: '10u' });
  const bare = { format: 'paper', pages: null, duration: '' };
  assert.deepEqual(editionChanges({ format: 'paper', pages: 320 }, bare, { ...bare, format: 'audiobook' }), { format: 'audiobook', pages: null }, 'no pages on an audiobook, found meanwhile or not');
  assert.deepEqual(editionChanges({ format: 'paper', pages: 320 }, bare, { ...bare, format: 'ebook' }), { format: 'ebook', duration: null }, 'the pages found meanwhile stay with an e-book');
  assert.deepEqual(editionChanges({ format: 'audiobook', duration: '9u' }, opened, { ...opened, pages: 310 }), { pages: 310, format: 'paper', duration: null }, 'pages typed here: of paper, as the form said');
  assert.deepEqual(editionChanges({ format: 'audiobook', duration: '9u' }, opened, opened), {}, 'untouched');
});

test('a series and the number in it go together (review of 3.27.4)', () => {
  const opened = { title: 'T', series: 'Hainish', seriesNumber: 4, seriesLabel: '' };
  const off = { title: 'T', series: '', seriesNumber: null, seriesLabel: '' };
  assert.deepEqual(bookChanges(off, opened, { ...opened, seriesNumber: 6 }), { series: 'Hainish', seriesNumber: 6, seriesLabel: '' }, 'taken off elsewhere, numbered here: the form’s, whole');
  assert.deepEqual(bookChanges(off, opened, { ...opened, series: 'Hain' }), { series: 'Hain', seriesNumber: 4, seriesLabel: '' }, 'renamed here: with its number');
  assert.deepEqual(bookChanges(off, opened, { ...opened, seriesNumber: null }), { seriesNumber: null, seriesLabel: '' }, 'the number taken off here: none');
  assert.deepEqual(bookChanges(off, opened, { ...opened, title: 'New' }), { title: 'New' }, 'untouched here: it stays off');
  const bare = { ...opened, seriesNumber: null };
  assert.deepEqual(bookChanges({ ...opened, seriesNumber: 6 }, bare, { ...bare, series: '' }), { series: '', seriesNumber: null, seriesLabel: '' }, 'taken off here: a number given elsewhere goes too');
  assert.deepEqual(bookChanges({ ...opened, series: 'Hainish Cycle' }, opened, { ...opened, seriesNumber: 6 }), { seriesNumber: 6, seriesLabel: '' }, 'another name given elsewhere stays');
  // A number left of no series before: the next series doesn't take it.
  assert.deepEqual(bookChanges({ series: '', seriesNumber: 6 }, off, { ...off, series: 'Other' }), { series: 'Other', seriesNumber: null, seriesLabel: '' });
});
