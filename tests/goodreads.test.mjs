// The Goodreads layout of the export (goodreads.js): his stars by halves, a row per read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLUMNS, starsOf, rowOf, csvOf, lastFirst, toIsbn10, shelfOf } from '../goodreads.js';

const facts = { title: 'Tehanu', series: 'Earthsea', number: '4', writers: ['Ursula K. Le Guin'], others: ['Jenny Sterlin'], isbn13: '9780689845338', rating: 7,
  publisher: 'Atheneum', format: 'audiobook', year: '1990', date: '2024-05-06', added: '2024-01-02T10:00:00Z', lists: [{ name: 'Mijn café', note: 'lent to Jan' }], status: 'read', read: true, text: ' Good, "really". ', owned: true };
const named = (row) => Object.fromEntries(COLUMNS.map((name, i) => [name, row[i]]));

test('goodreads: ratings are stars by halves', () => {
  assert.deepEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(starsOf), [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5]);
  assert.equal(starsOf(0), 0.5, 'a 0 is a rating; 0 stars says there is none');
  assert.deepEqual([null, undefined, ''].map(starsOf), [0, 0, 0]);
});

test('goodreads: a row for a read', () => {
  const row = named(rowOf(facts));
  assert.equal(rowOf(facts).length, COLUMNS.length);
  assert.deepEqual([row.Title, row['Author l-f'], row['Additional Authors'], row.ISBN, row.ISBN13], ['Tehanu (Earthsea, #4)', 'Le Guin, Ursula K.', 'Jenny Sterlin', '="0689845332"', '="9780689845338"']);
  assert.deepEqual([row['My Rating'], row.Binding, row['Date Read'], row['Date Added'], row['Exclusive Shelf'], row['Read Count'], row['Owned Copies']], [3.5, 'Audiobook', '2024/05/06', '2024/01/02', 'read', 1, 1]);
  assert.deepEqual([row.Bookshelves, row['Private Notes'], row['My Review']], ['mijn-cafe', 'Mijn café: lent to Jan', 'Good, "really".']);
  assert.equal(named(rowOf({ ...facts, dnf: true }))['Exclusive Shelf'], 'did-not-finish');
});

test('goodreads: a book not read is where it stands', () => {
  const row = named(rowOf({ ...facts, read: false, date: '', rating: null, status: 'reading', owned: false }));
  assert.deepEqual([row['Exclusive Shelf'], row['My Rating'], row['Date Read'], row['Read Count'], row['Owned Copies']], ['currently-reading', 0, '', 0, 0]);
  assert.equal(shelfOf(undefined), 'to-read');
});

test('goodreads: the file quotes what needs it', () => {
  const lines = csvOf([rowOf(facts)]).split('\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].includes(',3.5,') && lines[1].includes('"Good, ""really""."') && lines[1].includes('"=""9780689845338"""'), lines[1]);
});

test('goodreads: names and ISBN-10', () => {
  assert.deepEqual(['Vincent van Gogh', 'Plato', 'Ursula K. Le Guin'].map(lastFirst), ['van Gogh, Vincent', 'Plato', 'Le Guin, Ursula K.']);
  assert.deepEqual(['9780306406157', '9791032305560', ''].map(toIsbn10), ['0306406152', '', '']);
});
