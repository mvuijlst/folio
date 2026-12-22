import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../search.js';
import * as T from '../terms.js';

const guards = {
  title: 'Wacht! Wacht!', author: 'Terry Pratchett', series: 'Discworld', originalTitle: 'Guards! Guards!',
};
const map = T.names([{ kind: 'tag', value: 'young-adult', nl: 'Jeugd', en: 'Young adult', aliases: ['ya-fictie'] }], 'tag');
const of = S.fields(guards, {
  editions: [{ title: 'Wacht! Wacht!', publisher: 'Contact', date: '1991', isbn: '9789025468644', people: [{ name: 'Venugopalan Ittekot', role: 'vertaling' }] }],
  notes: ['Uitgeleend aan Jan'],
  reviews: ['Beter dan Asimov, en grappiger.'],
  tags: [{ slug: 'young-adult', words: T.wordsOf(map, 'young-adult') }, { slug: 'draken', words: T.wordsOf(map, 'draken') }],
  categories: [{ slug: 'fantasy', words: T.wordsOf(T.names([], 'category'), 'fantasy') }],
});
const found = (q) => S.finds(S.asked(q), of);

test('words in any order, wherever they are', () => {
  for (const q of ['pratchett wacht', 'wacht pratchett', 'discworld 1991 contact', 'PRATCHETT  Wacht', 'ittekot wacht', '9789025468644']) assert.ok(found(q), q);
  assert.ok(!found('pratchett hogfather'));
  assert.ok(found(''), 'nothing asked finds everything');
});

test('a phrase between quotes is letter for letter, one still being typed too', () => {
  assert.deepEqual(S.asked('"the last  hero" pratchett'), ['the last hero', 'pratchett']);
  assert.deepEqual(S.asked('“The Last Hero”'), ['the last hero']);
  assert.deepEqual(S.asked('pratchett "the la'), ['pratchett', 'the la']);
  assert.deepEqual(S.asked('"'), []);
  assert.deepEqual(S.asked('12" vinyl'), ['12"', 'vinyl']);
  assert.ok(found('"terry pratchett"'));
  assert.ok(!found('"pratchett terry"'));
});

test('a phrase is found within one fact, never over two (review of 3.27.0, 1.4)', () => {
  const dune = S.fields({ title: 'Dune', author: 'Frank Herbert' }, { reviews: ['Prachtige\nwoestijn.', 'Nog eens.'], editions: [{ publisher: 'Ace', date: '1965' }], tags: [{ slug: 'zand', words: ['zand', 'sand'] }] });
  const finds = (q) => S.finds(S.asked(q), dune);
  for (const q of ['"dune frank"', '"herbert prachtige"', '"woestijn. nog"', '"ace 1965"', '"zand sand"']) assert.ok(!finds(q), q);
  for (const q of ['"frank herbert"', '"prachtige woestijn"', 'woestijn frank', 'dune ace sand', '"frank herbert" "nog eens"']) assert.ok(finds(q), q);
});

test('tags, categories and the original title, in both languages and by a merged name', () => {
  for (const q of ['jeugd', 'young adult', 'young-adult', 'ya-fictie', 'pratchett draken', 'fantasy', 'guards pratchett']) assert.ok(found(q), q);
});

test('curly and straight apostrophes and dashes are one', () => {
  const book = S.fields({ title: 'De wraak van Jommeke’s oom – deel 2' });
  for (const q of ["jommeke's", 'jommeke’s', '"oom - deel"']) assert.ok(S.finds(S.asked(q), book), q);
});

test('why a book was found, only where its row can’t show it', () => {
  const why = (q) => S.why(S.asked(q), of);
  assert.deepEqual(why('pratchett wacht'), []);
  assert.deepEqual(why('jan'), [], 'the note of a list is on the row');
  assert.deepEqual(why('asimov'), [{ kind: 'review' }]);
  assert.deepEqual(why('guards pratchett'), [{ kind: 'original' }]);
  assert.deepEqual(why('jeugd adult asimov'), [{ kind: 'tag', slug: 'young-adult' }, { kind: 'review' }]);
  assert.deepEqual(why('fantasy draken'), [{ kind: 'category', slug: 'fantasy' }, { kind: 'tag', slug: 'draken' }]);
});

test('whatever the old search found, one run of characters, is found still', () => {
  // As it was up to 3.21.5, for the saved searches: the new one may only find more, but for a phrase
  // between quotes that ran from one fact into the next (the title into the author).
  const oldFold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const pieces = ['Jip', 'en', 'Janneke', '“Wat', 'nu?”', "'t", 'Hof', 'l’Été', '12"', 'sci-fi', 'a – b', '"De', 'Zee"', 'Çelik', '«Oui»', '5', '(2)'];
  let seed = 7;
  const pick = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  let hits = 0;
  for (let i = 0; i < 20000; i += 1) {
    const text = Array.from({ length: 4 + pick(6) }, () => pieces[pick(pieces.length)]).join(' ');
    const book = { title: text, author: pieces[pick(pieces.length)] };
    const whole = oldFold(`${book.title} ${book.author}`), from = pick(whole.length), q = whole.slice(from, from + 1 + pick(14));
    if (!whole.includes(q.trim())) continue;
    if (S.asked(q).some((part) => part.includes(' ') && ![book.title, book.author].some((fact) => S.fold(fact).includes(part)))) continue;
    hits += 1;
    assert.ok(S.finds(S.asked(q), S.fields(book)), `“${q}” in “${whole}”`);
  }
  assert.ok(hits > 15000);
});
