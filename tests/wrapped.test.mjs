import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as W from '../wrapped.js';

// A shelf built from short descriptions: one book per entry, each with its reads.
let n = 0;
function book({ title = `Book ${++n}`, author = 'A. Writer', series = '', number, tags = [], categories = ['fantasy'], format = 'ebook',
  pages = 300, duration, date = '2020', added, original = 'en', language = 'en', reads = [] }) {
  const id = `b${++n}`;
  return {
    id, title, author, series, seriesNumber: number, tags, categories, originalLanguage: original, added,
    editions: [{ id: 'e1', format, pages: format === 'audiobook' ? undefined : pages, duration, date, language }],
    reviews: reads.map((r, i) => (typeof r === 'string' ? { id: `r${i}`, ed: 'e1', date: r } : { id: `r${i}`, ed: 'e1', ...r })),
  };
}
// Filler: ordinary reads, one a fortnight, so a year has enough in it for the rules to speak.
const filler = (year, count, extra = {}) => Array.from({ length: count }, (_, i) =>
  book({ author: `Filler ${year}-${i}`, reads: [{ date: `${year}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + (i % 2) * 14).padStart(2, '0')}`, rating: 7 }], ...extra }));
const kinds = (books, year) => W.findings(W.readsOf(books), year).map((c) => c.kind);
const card = (books, year, kind) => W.findings(W.readsOf(books), year).find((c) => c.kind === kind);

test('readsOf: a read takes the facts of its own edition; audiobooks give minutes and no publication year', () => {
  const [r] = W.readsOf([book({ title: 'Heard', format: 'audiobook', duration: '11u 36m', date: '2024', reads: [{ date: '2025-01-05', rating: 8 }] })]);
  assert.equal(r.minutes, 696);
  assert.equal(r.pages, 0);
  assert.equal(r.published, null);
  assert.equal(r.year, 2025);
  assert.equal(W.minutesOf('3h 5m'), 185);
  assert.equal(W.minutesOf('3:05'), 185);
  assert.equal(W.minutesOf('20:27'), 1227);
  assert.equal(W.minutesOf('3:75'), 0);
});

test('readsOf leaves out trashed books and reads without a full date', () => {
  const reads = W.readsOf([{ ...book({ reads: ['2025-01-01'] }), trashed: true }, book({ reads: ['2025', '2025-02-03'] })]);
  assert.deepEqual(reads.map((r) => r.date), ['2025-02-03']);
});

test('to the day: a series picked up again on the day it was left, years later', () => {
  const books = [
    book({ series: 'Malazan', number: 5, reads: ['2015-03-23'] }),
    book({ series: 'Malazan', number: 1, reads: ['2014-09-22', '2025-03-23'] }),
    ...filler(2025, 10),
  ];
  const c = card(books, 2025, 'toTheDay');
  assert.equal(c.thread, 'Malazan');
  assert.equal(c.years, 10);
  assert.equal(c.off, 0);
  assert.equal(W.describe(c, 'nl').big, '10 jaar later, op de dag');
});

test('to the day: a near miss of a week says nothing', () => {
  const books = [book({ series: 'S', reads: ['2015-03-23'] }), book({ series: 'S', reads: ['2025-03-30'] }), ...filler(2025, 10)];
  assert.ok(!kinds(books, 2025).includes('toTheDay'));
});

test('the long wait: a reread after many years', () => {
  const c = card([book({ title: 'Thief of Time', reads: ['2001-11-17', '2025-02-17'] }), ...filler(2025, 10)], 2025, 'longWait');
  assert.equal(c.what, 'reread');
  assert.ok(c.years > 23 && c.years < 24);
});

test('a binge whose ratings fall all the way is a slide', () => {
  const ratings = [7, 6, 6, 6, 4, 2];
  const dates = ['2025-01-26', '2025-01-28', '2025-01-30', '2025-01-31', '2025-02-01', '2025-02-02'];
  const books = [...ratings.map((rating, i) => book({ series: 'Cast in Time', number: i + 1, reads: [{ date: dates[i], rating }] })), ...filler(2025, 10)];
  const c = card(books, 2025, 'slide');
  assert.equal(c.count, 6);
  assert.deepEqual(c.ratings, ratings);
});

test('three books finished on one day are no binge (logged together)', () => {
  const books = [1, 2, 3, 4].map((i) => book({ series: 'Hulk', number: i, categories: ['comic'], reads: ['2022-01-02'] }));
  assert.ok(!kinds([...books, ...filler(2022, 10)], 2022).some((k) => k === 'binge' || k === 'slide'));
});

test('bulk days (five or more finished) are left out of rhythm', () => {
  const reads = W.readsOf(Array.from({ length: 6 }, () => book({ reads: ['2011-08-04'] })));
  assert.ok(W.bulkDays(reads).has('2011-08-04'));
});

test('a thread runs through separate books; one series alone is not a thread', () => {
  const time = ['Thief of Time', 'Somewhere in Time', 'The Ministry of Time', 'Time and Again'].map((title, i) => book({ title, reads: [{ date: `2025-05-0${i + 1}`, rating: 7 }] }));
  const c = card([...time, ...filler(2025, 12)], 2025, 'thread');
  assert.equal(c.theme, 'time');
  assert.equal(c.groups, 4);
  const one = [1, 2, 3, 4, 5].map((i) => book({ title: `Time Patrol ${i}`, series: 'Time Patrol', reads: [`2025-03-0${i}`] }));
  assert.ok(!kinds([...one, ...filler(2025, 12)], 2025).includes('thread'));
});

test('the lowest ratings meet in the year\'s thread', () => {
  const books = [
    book({ title: 'Duke', series: 'Cast in Time', reads: [{ date: '2025-02-02', rating: 2 }] }),
    book({ title: 'Somewhere in Time', reads: [{ date: '2025-05-05', rating: 2 }] }),
    ...['Thief of Time', 'Time and Again', 'The Ministry of Time'].map((title, i) => book({ title, reads: [{ date: `2025-06-0${i + 1}`, rating: 8 }] })),
    ...filler(2025, 10),
  ];
  const c = card(books, 2025, 'lowest');
  assert.equal(c.theme, 'time');
  assert.equal(c.rating, 2);
});

test('no paper: a streak of years, said only when paper was read before', () => {
  const years = (y, format) => filler(y, 8, { format });
  assert.equal(card([...years(2022, 'paper'), ...years(2023, 'ebook'), ...years(2024, 'ebook'), ...years(2025, 'ebook')], 2025, 'noPaper').streak, 3);
  assert.ok(!kinds([...years(2024, 'ebook'), ...years(2025, 'ebook')], 2025).includes('noPaper'));
});

test('languages: editions without a language are not a change of language', () => {
  const usual = [2022, 2023, 2024].flatMap((y) => filler(y, 10, { language: 'en' }));
  const gappy = [...filler(2025, 6, { language: 'en' }), ...filler(2025, 6, { language: '' })];
  assert.ok(!kinds([...usual, ...gappy], 2025).includes('languages'));
  const french = [...filler(2025, 3, { language: 'en' }), ...filler(2025, 9, { language: 'fr' })];
  assert.equal(card([...usual, ...french], 2025, 'languages').language, 'fr');
});

test('kind or strict: only the kindest or the hardest year of all', () => {
  const year = (y, rating) => filler(y, 10).map((b) => ({ ...b, reviews: b.reviews.map((r) => ({ ...r, rating })) }));
  const others = [...year(2021, 6), ...year(2022, 7), ...year(2023, 8)];
  assert.equal(card([...others, ...year(2025, 9)], 2025, 'kinder').way, 'kindest');
  assert.equal(card([...others, ...year(2025, 5)], 2025, 'kinder').way, 'hardest');
  assert.ok(!kinds([...others, ...year(2025, 7.5)], 2025).includes('kinder'));   // in between: nothing
});

test('where the hours went: one series with most of the listening', () => {
  const heard = [1, 2, 3].map((i) => book({ series: 'Malazan', number: i, format: 'audiobook', duration: '30u', reads: [`2025-0${i + 2}-10`] }));
  const other = book({ format: 'audiobook', duration: '5u', reads: ['2025-09-01'] });
  const c = card([...heard, other, ...filler(2025, 8)], 2025, 'hours');
  assert.equal(c.thread, 'Malazan');
  assert.equal(Math.round(c.share * 100), 95);
});

test('comics are counted apart: a summary of both, and no share or sprint made of comics', () => {
  const comics = Array.from({ length: 12 }, (_, i) => book({ categories: ['comic'], author: `Comic ${i}`, reads: [`2025-03-${String(1 + i).padStart(2, '0')}`] }));
  const books = [...comics, ...filler(2025, 14)];
  assert.deepEqual(W.summary(W.readsOf(books), 2025), { books: 14, comics: 12, pages: 14 * 300, minutes: 0 });
  // Twelve comics in March would be a sprint of 12 of 26; among the books alone there is none.
  assert.ok(!W.findings(W.readsOf(books), 2025).some((c) => c.kind === 'rhythm' && c.way === 'burst'));
});

test('a binge of comics says comics, in Dutch too', () => {
  const days = ['2021-10-29', '2021-10-30', '2021-10-31', '2021-11-01', '2021-11-01'];
  const run = days.map((date, i) => book({ series: 'Paper Girls', number: i + 1, categories: ['comic'], reads: [date] }));
  const c = card([...run, ...filler(2021, 10)], 2021, 'binge');
  assert.equal(c.comic, true);
  assert.match(W.describe(c, 'nl').big, /^5 comics in 4 dagen$/);
});

test('the deck: the year, the findings, the best, the whole year; nothing for an empty year', () => {
  const best = book({ title: 'The Devils', reads: [{ date: '2025-11-09', rating: 10 }] });
  const strip = book({ title: 'Paper Girls 1', categories: ['comic'], reads: [{ date: '2025-04-01', rating: 9 }] });
  const books = [best, strip, ...filler(2025, 12), ...filler(2024, 10)];
  const s = W.slides(W.readsOf(books), 2025);
  assert.equal(s[0].kind, 'open');
  assert.deepEqual([s[0].books, s[0].comics], [13, 1]);
  assert.equal(s.at(-1).kind, 'close');
  assert.equal(s.at(-2).kind, 'best');
  const reads = W.readsOf(books);
  assert.deepEqual(s.at(-2).books.map((k) => reads.find((r) => r.key === k).title), ['The Devils']);   // a comic is not among the best books
  assert.equal(s.at(-1).best.length + s.at(-1).rest.length, 14);                                          // the whole year, comics too
  assert.ok(s.slice(1, -2).every((x) => x.kind === 'finding'));
  assert.deepEqual(W.slides(reads, 2019), []);
  for (const slide of s) for (const lang of ['nl', 'en']) assert.ok(!/undefined|NaN/.test(JSON.stringify(W.describe(slide, lang))), `${slide.kind} ${lang}`);
});

test('the lowest ratings come after the thread they meet in', () => {
  const books = [
    book({ title: 'Duke', series: 'Cast in Time', reads: [{ date: '2025-02-02', rating: 2 }] }),
    book({ title: 'Somewhere in Time', reads: [{ date: '2025-05-05', rating: 2 }] }),
    ...['Thief of Time', 'Time and Again', 'The Ministry of Time'].map((title, i) => book({ title, reads: [{ date: `2025-06-0${i + 1}`, rating: 8 }] })),
    ...filler(2025, 10),
  ];
  const kindsInOrder = W.slides(W.readsOf(books), 2025).map((x) => x.card?.kind).filter(Boolean);
  if (kindsInOrder.includes('thread') && kindsInOrder.includes('lowest')) assert.ok(kindsInOrder.indexOf('thread') < kindsInOrder.indexOf('lowest'), kindsInOrder.join());
});

test('read out of order and waited on the shelf are left out', () => {
  const books = [
    book({ series: 'M', number: 6, reads: ['2025-10-09'] }), book({ series: 'M', number: 4, reads: ['2025-11-21'] }),
    book({ title: 'Patient', added: '2015-06-01T10:00:00Z', reads: ['2025-06-01'] }), ...filler(2025, 10),
  ];
  assert.ok(!kinds(books, 2025).some((k) => k === 'outOfOrder' || k === 'waitedOnShelf'));
});

test('an empty year has no cards, and a thin one no filler', () => {
  assert.deepEqual(W.findings(W.readsOf(filler(2024, 10)), 2025), []);
  assert.ok(W.deck(W.findings(W.readsOf(filler(2025, 3)), 2025)).length <= 2);
});

test('the deck: above the floor, at most ten (seven asked), never two of one family in a row', () => {
  const cards = [
    { kind: 'a', family: 'time', score: 1 }, { kind: 'b', family: 'time', score: 0.9 }, { kind: 'c', family: 'pace', score: 0.8 },
    { kind: 'd', family: 'time', score: 0.7 }, { kind: 'e', family: 'years', score: 0.6 }, { kind: 'f', family: 'books', score: 0.55 },
    { kind: 'g', family: 'books', score: 0.52 }, { kind: 'h', family: 'pace', score: 0.51 }, { kind: 'i', family: 'years', score: 0.3 },
  ];
  const deck = W.deck(cards, { most: 7 });
  assert.equal(deck.length, 7);
  // Ten at most by default (Michel, 2026-12-18: "I'm fine with up to 10").
  const many = Array.from({ length: 14 }, (_, i) => ({ kind: `k${i}`, family: ['time', 'pace', 'years', 'books'][i % 4], score: 1 - i / 100 }));
  assert.equal(W.deck(many).length, 10);
  assert.ok(!deck.some((c) => c.kind === 'i'));
  for (let i = 1; i < deck.length; i++) assert.notEqual(deck[i].family, deck[i - 1].family, `${deck[i - 1].kind} then ${deck[i].kind}`);
});

test('every card the rules can make has words in both languages', () => {
  const books = [
    book({ series: 'Malazan', number: 5, reads: ['2015-03-23'] }),
    book({ title: 'Gardens of the Moon', series: 'Malazan', number: 1, format: 'audiobook', duration: '26u', reads: ['2014-09-22', '2025-03-23'] }),
    book({ title: 'Thief of Time', reads: ['2001-11-17', '2025-02-17'] }),
    ...filler(2023, 10, { format: 'paper' }), ...filler(2024, 10), ...filler(2025, 12),
  ];
  for (const c of W.findings(W.readsOf(books), 2025)) {
    for (const lang of ['nl', 'en']) {
      const d = W.describe(c, lang);
      assert.ok(d.kicker && d.text && !/undefined|NaN/.test(`${d.big} ${d.text}`), `${c.kind} in ${lang}: ${JSON.stringify(d)}`);
    }
  }
});

/* ───────────── The pictures (docs/plans/year-visuals-plan.md) ───────────── */

test('timelineOf: each year with a read up to the year, how many, and the named years', () => {
  const books = [book({ author: 'Terry Pratchett', reads: ['1988-05-01', '1988-09-01', '2001-11-17', '2025-02-17', '2026-01-03'] })];
  const tl = W.timelineOf(W.readsOf(books), [{ name: 'Terry Pratchett', of: (r) => r.writers.includes('Terry Pratchett') }], 2025, [2001, 2025, 1950]);
  assert.deepEqual(tl.rows[0].years, [[1988, 2], [2001, 1], [2025, 1]]);   // 2026 is after the year
  assert.deepEqual([tl.from, tl.to, tl.marks], [1988, 2025, [2001, 2025]]);
});

test('the long wait carries its picture: a reread with its writer\'s years beside it', () => {
  const books = [
    book({ title: 'Thief of Time', author: 'Terry Pratchett', reads: ['2001-11-17', '2025-02-17'] }),
    book({ author: 'Terry Pratchett', reads: ['1988-05-01'] }), book({ author: 'Terry Pratchett', reads: ['2012-05-01'] }),
    ...filler(2025, 10),
  ];
  const c = card(books, 2025, 'longWait');
  assert.equal(c.what, 'reread');
  assert.deepEqual(c.timeline.rows.map((r) => r.name), ['Thief of Time', 'Terry Pratchett']);
  assert.deepEqual(c.timeline.rows[0].years, [[2001, 1], [2025, 1]]);
  assert.deepEqual(c.timeline.marks, [2001, 2025]);
});

test('the long wait for a writer, and to the day, draw that writer\'s or series\' years', () => {
  const back = card([book({ author: 'Alastair Reynolds', reads: ['2009-03-01'] }), book({ author: 'Alastair Reynolds', reads: ['2026-04-01'] }), ...filler(2026, 10)], 2026, 'longWait');
  assert.deepEqual(back.timeline.rows, [{ name: 'Alastair Reynolds', years: [[2009, 1], [2026, 1]] }]);
  const books = [book({ series: 'Malazan', number: 5, reads: ['2015-03-23'] }), book({ series: 'Malazan', number: 1, reads: ['2014-09-22', '2025-03-23'] }), ...filler(2025, 10)];
  const day = card(books, 2025, 'toTheDay');
  assert.deepEqual(day.timeline.rows[0].years, [[2014, 1], [2015, 1], [2025, 1]]);
  assert.deepEqual(day.timeline.marks, [2015, 2025]);
});

test('shelfOf: books in the order read, an audiobook as wide as its hours, comics apart', () => {
  const books = [
    book({ title: 'Long', pages: 1330, reads: [{ date: '2025-01-04', rating: 9 }] }),
    book({ title: 'Heard', format: 'audiobook', duration: '10u 0m', reads: ['2025-02-01'] }),
    book({ title: 'Unknown', pages: 0, reads: ['2025-03-01'] }),
    book({ title: 'Strip', categories: ['comic'], reads: ['2025-03-02'] }),
    book({ title: 'Dropped', reads: [{ date: '2025-03-03', dnf: true }] }),
  ];
  const shelf = W.shelfOf(W.readsOf(books), 2025);
  assert.deepEqual(shelf.spines.map((s) => s.title), ['Long', 'Heard', 'Unknown']);
  assert.equal(shelf.spines[1].units, 10 * W.PAGES_AN_HOUR);
  assert.equal(shelf.spines[1].audio, true);
  assert.equal(shelf.spines[2].units, 1330);              // no length: the year's middle one
  assert.deepEqual(shelf.spines.map((s) => s.best), [true, false, false]);
  assert.deepEqual(shelf.spines.map((s) => s.month), [1, 2, 3]);
  assert.equal(shelf.comics, 1);
});

test('shelve: every spine once, in order, inside the shelf; the pile last; larger books with more room', () => {
  const spines = Array.from({ length: 60 }, (_, i) => ({ units: 200 + (i * 97) % 900, tall: 1, month: 1 + Math.floor(i / 5) }));
  const shelf = { spines, comics: 12 };
  const small = W.shelve(shelf, 888, 1200), large = W.shelve(shelf, 888, 3000);
  for (const layout of [small, large]) {
    const placed = layout.rows.flatMap((r) => r.spines);
    assert.deepEqual(placed.map((s) => s.i), spines.map((_, i) => i));
    for (const s of placed) assert.ok(s.x >= 0 && s.x + s.w <= 888, `spine ${s.i} at ${s.x}+${s.w}`);
    assert.ok(layout.width <= 888);
    assert.equal(layout.pile.base, layout.rows.at(-1).base);
    assert.ok(layout.pile.x > Math.max(...layout.rows.at(-1).spines.map((s) => s.x)));
    assert.ok(layout.rows.at(-1).base <= (layout === small ? 1200 : 3000));
  }
  assert.ok(large.height > small.height);
  assert.ok(large.height <= 360);   // never larger than a book would be on the card
  // The shelves about equally full: the last not left nearly empty.
  const ends = small.rows.map((r) => Math.max(...r.spines.map((s) => s.x + s.w)));
  assert.ok(Math.min(...ends.slice(0, -1)) > 0.6 * small.width);
});

test('the close carries the year as a shelf, and short month names in both languages', () => {
  const books = [...filler(2025, 12), book({ title: 'Strip', categories: ['comic'], reads: ['2025-04-01'] })];
  const close = W.slides(W.readsOf(books), 2025).at(-1);
  assert.equal(close.kind, 'close');
  assert.equal(close.shelf.spines.length, 12);
  assert.equal(close.shelf.comics, 1);
  assert.equal(W.describe(close, 'nl').months[2], 'mrt');
  assert.equal(W.describe(close, 'en').months[2], 'Mar');
});

/* ───────────── The rhythm card and its curve ───────────── */

// Six ordinary years to measure against, sixteen books each, spread over the year.
const usualYears = () => [2015, 2016, 2017, 2018, 2019, 2020].flatMap((y) => filler(y, 16));
// A year with most of its books by early March, and the rest spread to December.
const early = (year) => [
  ...Array.from({ length: 12 }, (_, i) => book({ author: `Early ${i}`, reads: [{ date: `${year}-0${1 + Math.floor(i / 5)}-${String(2 + (i % 5) * 5).padStart(2, '0')}`, rating: 7 }] })),
  ...['06', '08', '10', '12'].map((m) => book({ author: `Late ${m}`, reads: [{ date: `${year}-${m}-10`, rating: 7 }] })),
];

test('curveOf: the share of the year finished by each day, one step a day', () => {
  const reads = W.readsOf([book({ reads: ['2025-01-01', '2025-01-01', '2025-07-02', '2025-12-31'] })]);
  assert.deepEqual(W.curveOf(reads, 2025), [[0, 0.5], [182, 0.75], [364, 1]]);
  assert.equal(W.shareAt(W.curveOf(reads, 2025), 100), 0.5);
});

test('rhythm: ahead of every other year, said against the usual share, with the curve to draw', () => {
  const c = card([...usualYears(), ...early(2025)], 2025, 'rhythm');
  assert.equal(c.way, 'ahead');
  assert.ok(c.share - c.usual >= 0.25);
  assert.equal(c.curve.others.length, 6);
  assert.equal(c.curve.line.at(-1)[1], 1);
  assert.ok(c.mark.day >= 29 && c.mark.day <= 303);
  assert.match(W.describe(c, 'nl').text, /^van je boeken had je al uit op \d+ \w+\. Meestal is dat dan \d+%\.$/);
  assert.equal(W.describe(c, 'nl').months.length, 12);
});

test('rhythm: not ahead when another year was further ahead on every such day', () => {
  // 2017 was just as front-loaded (and not a leap year, so its days fall the same): 2025 is not the most of anything.
  const books = [...usualYears().filter((b) => !b.reviews[0].date.startsWith('2017')), ...early(2017), ...early(2025)];
  const c = card(books, 2025, 'rhythm');
  assert.ok(!c || c.way !== 'ahead');
});

test('rhythm: silent before December of its year, for a year logged in part, and from bulk days', () => {
  const books = [...usualYears(), ...early(2025)];
  assert.ok(!W.findings(W.readsOf(books), 2025, { today: '2025-11-30' }).some((c) => c.kind === 'rhythm'));
  assert.ok(W.findings(W.readsOf(books), 2025, { today: '2025-12-01' }).some((c) => c.kind === 'rhythm'));
  // Sixteen books, all in April and May: the rest of the year was not logged.
  const part = Array.from({ length: 16 }, (_, i) => book({ author: `Part ${i}`, reads: [`2025-0${4 + (i % 2)}-${String(1 + i).padStart(2, '0')}`] }));
  assert.equal(card([...usualYears(), ...part], 2025, 'rhythm'), undefined);
  // Twelve books logged on two evenings in January are no early year.
  const bulk = [...Array.from({ length: 12 }, (_, i) => book({ author: `Bulk ${i}`, reads: [`2025-01-${i < 6 ? '05' : '06'}`] })), ...filler(2025, 14)];
  const c = card([...usualYears(), ...bulk], 2025, 'rhythm');
  assert.ok(!c || c.way !== 'ahead');
});

test('rhythm: a sprint of six weeks, and the silence, when nothing else is stronger', () => {
  const sprint = [...Array.from({ length: 8 }, (_, i) => book({ author: `Sprint ${i}`, reads: [`2025-05-${String(1 + i * 4).padStart(2, '0')}`] })), ...filler(2025, 12)];
  const c = W.findings(W.readsOf([...usualYears(), ...sprint]), 2025).find((x) => x.kind === 'rhythm');
  assert.ok(c);
  assert.ok([c.way, ...c.also].includes('burst'));
  const words = W.describe({ ...c, way: 'burst', count: 8, of: 20, from: '2025-05-01', to: '2025-05-29' }, 'nl');
  assert.equal(words.big, '8 van 20');
  assert.equal(W.describe({ ...c, way: 'silence', days: 59, after: 'A', afterDate: '2025-07-19', until: 'B', untilDate: '2025-09-16' }, 'en').big, '59 days');
});


/* ───────────── Old friends ───────────── */

// A writer first read in `first`, again in 2020 (so no long wait), and in 2025.
const friend = (author, first) => [first, 2020, 2025].map((y) => book({ author, reads: [`${y}-03-0${1 + (y % 5)}`] }));

test('oldFriends: writers of the year first read ten years or more before, the oldest first, with their timelines', () => {
  const books = [...friend('Terry Pratchett', 1988), ...friend('Joe Abercrombie', 2009), ...friend('Ann Leckie', 2015), ...filler(2025, 10)];
  const c = card(books, 2025, 'oldFriends');
  assert.equal(c.count, 3);
  assert.equal(c.first, 'Terry Pratchett');
  assert.equal(c.since, 1988);
  assert.deepEqual(c.timeline.rows.map((r) => r.name), ['Terry Pratchett', 'Joe Abercrombie', 'Ann Leckie']);
  assert.equal(W.describe(c, 'nl').text, 'van dit jaar las je al vóór 2016. Terry Pratchett al sinds 1988.');
  assert.equal(W.describe(c, 'en').big, '3 writers');
});

test('oldFriends: nine years is not ten, and two are not enough', () => {
  const books = [...friend('Terry Pratchett', 1988), ...friend('Joe Abercrombie', 2009), ...friend('Ann Leckie', 2016), ...filler(2025, 10)];
  assert.equal(card(books, 2025, 'oldFriends'), undefined);
});

test('oldFriends gives way to the long wait for the writer it is about', () => {
  // Iain Banks: 2010, then nothing until 2025: the long wait's writer.
  const banks = [2010, 2025].map((y) => book({ author: 'Iain Banks', reads: [`${y}-05-01`] }));
  const books = [...friend('Terry Pratchett', 1988), ...friend('Joe Abercrombie', 2009), ...friend('Ann Leckie', 2015), ...banks, ...filler(2025, 10)];
  assert.equal(card(books, 2025, 'longWait').writer, 'Iain Banks');
  const c = card(books, 2025, 'oldFriends');
  assert.ok(!c.writers.includes('Iain Banks'));
  assert.equal(c.count, 3);
  assert.ok(!c.timeline.rows.some((r) => r.name === 'Iain Banks'));
  // With only two others left, there is no old-friends card at all.
  const fewer = [...friend('Terry Pratchett', 1988), ...friend('Joe Abercrombie', 2009), ...banks, ...filler(2025, 10)];
  assert.equal(card(fewer, 2025, 'oldFriends'), undefined);
});

/* ───────────── Ups and downs ───────────── */

// One book a week from 6 January, each by a writer of its own, with these ratings.
const rated = (ratings, year = 2025) => ratings.map((rating, i) => {
  const d = new Date(Date.UTC(year, 0, 6 + i * 7)).toISOString().slice(0, 10);
  return book({ author: `Rated ${year}-${i}`, reads: [{ date: d, rating }] });
});

test('ratings: a run of books at 8 or more, the longest of any year, with every point to draw', () => {
  const c = card(rated([5, 6, 5, 6, 5, 6, 9, 8, 9, 8, 9, 8, 9, 8, 9, 6, 5]), 2025, 'ratings');
  assert.equal(c.way, 'goodRun');
  assert.equal(c.count, 9);
  assert.equal(c.record, true);
  assert.deepEqual(c.mark, { from: 6, to: 14 });
  assert.equal(c.points.length, 17);
  const words = W.describe(c, 'nl');
  assert.equal(words.big, '9 op rij');
  assert.match(words.text, /^boeken kregen een 8 of meer, van \d+ \w+ tot \d+ \w+\. Zo lang nog nooit\.$/);
  assert.equal(words.months.length, 12);
  assert.match(words.level, /^★ \d,\d$/);
});

test('ratings: seven in a row is no run; a run well short of another year\'s is not said', () => {
  assert.equal(card(rated([5, 6, 5, 6, 5, 6, 9, 8, 9, 8, 9, 8, 9, 6, 5, 6]), 2025, 'ratings'), undefined);
  const books = [...rated(Array(16).fill(9), 2024), ...rated([5, 6, 5, 6, 5, 6, 9, 8, 9, 8, 9, 8, 9, 8, 9, 6, 5])];
  assert.equal(card(books, 2025, 'ratings'), undefined);
});

test('ratings: a jump of eight from one book to the next, and the year that turned', () => {
  const jump = card(rated([7, 6, 7, 6, 7, 1, 9, 7, 6, 7, 6, 7]), 2025, 'ratings');
  assert.equal(jump.way, 'jump');
  assert.deepEqual([jump.from, jump.to], [1, 9]);
  assert.deepEqual(jump.mark, { at: [5, 6] });
  assert.equal(W.describe(jump, 'nl').big, '★ 1 → ★ 9');
  // Ten books at 5 to 6 in the first half, ten at 7 to 8 in the second.
  const halves = [...rated([5, 6, 5, 6, 5, 6, 5, 6, 5, 6]), ...rated([7, 8, 7, 8, 7, 8, 7, 8, 7, 7], 2025).map((b, i) => ({ ...b, reviews: [{ ...b.reviews[0], date: `2025-${String(7 + Math.floor(i / 2)).padStart(2, '0')}-${10 + (i % 2) * 10}` }] }))];
  const turn = card(halves, 2025, 'ratings');
  assert.ok([turn.way, ...turn.also].includes('turn'));
});

test('ratings: silent beside a slide of the same books, and with fewer than 12 rated', () => {
  // A series read in a week, falling from 10 to 1: a slide, which already tells it.
  const slide = [10, 3, 3, 3, 2, 1].map((rating, i) => book({ series: 'Cast in Time', number: i + 1, reads: [{ date: `2025-03-0${2 + i}`, rating }] }));
  const books = [...rated([7, 6, 7, 6, 7, 6, 7, 6]), ...slide];
  assert.ok(card(books, 2025, 'slide'));
  assert.equal(card(books, 2025, 'ratings'), undefined);
  assert.equal(card(rated([7, 6, 7, 1, 9, 7, 6, 7, 6, 7, 6]), 2025, 'ratings'), undefined);
});

/* ───────────── For a visitor of the public library ───────────── */

test('no sentence of the deck speaks to a visitor as the one who read the books', () => {
  const D = '2025-03-04', x = { from: D, to: '2025-04-05', years: 12, count: 5, of: 20, share: 0.4, usual: 0.2, title: 'Dune', writer: 'Herbert', thread: 'Dune', theme: 'sand', date: D };
  const samples = [
    { kind: 'toTheDay', left: D, back: D, leftNumber: 2, backTitle: 'Dune' }, { kind: 'longWait', what: 'reread', then: D, now: D }, { kind: 'longWait', what: 'writer' },
    { kind: 'binge', span: 4, series: true }, { kind: 'binge', span: 4 }, { kind: 'slide', span: 9, ratings: [8, 7, 5] }, { kind: 'silence', days: 50, after: 'A', afterDate: D, until: 'B', untilDate: D },
    { kind: 'rhythm', way: 'ahead' }, { kind: 'rhythm', way: 'behind' }, { kind: 'rhythm', way: 'burst' }, { kind: 'rhythm', way: 'silence', days: 50, after: 'A', afterDate: D, until: 'B', untilDate: D },
    { kind: 'oldFriends', before: 2015, first: 'Pratchett', since: 1988 }, { kind: 'ratings', way: 'goodRun', average: 7, record: true }, { kind: 'ratings', way: 'badRun', average: 5 },
    { kind: 'ratings', way: 'jump', average: 6, from: 1, to: 9, before: 'A', after: 'B' }, { kind: 'ratings', way: 'halves', average: 6, first: 5, second: 8 }, { kind: 'ratingsWords', way: 'halves', first: 5, second: 8 },
    { kind: 'burst' }, { kind: 'weekday', weekday: 1 }, { kind: 'thread', close: 3 }, { kind: 'lowest', rating: 3, titles: ['A', 'B'] }, { kind: 'noPaper', streak: 3, ebook: 5, audio: 6 }, { kind: 'noPaper', streak: 1, ebook: 5, audio: 6 },
    { kind: 'mostListened' }, { kind: 'kinder', way: 'kindest', average: 8 }, { kind: 'kinder', way: 'hardest', average: 4 }, { kind: 'newVoices', way: 'most' }, { kind: 'newVoices', way: 'least' },
    { kind: 'languages', language: 'nl' }, { kind: 'ofItsTime', best: 'Dune', bestRating: 9 }, { kind: 'oldest', published: 1810 }, { kind: 'longest', pages: 900, way: 'letDown', rating: 4 }, { kind: 'longest', pages: 900 },
    { kind: 'hours', minutes: 900 }, { kind: 'wrote', words: 9000, rank: 1, most: 'Dune' }, { kind: 'open', year: 2025, books: 9, times: 2 }, { kind: 'close', year: 2025, books: 9 }, { kind: 'best' }, { kind: 'finding', card: { kind: 'weekday', ...x, weekday: 2 } },
  ].map((c) => ({ ...x, ...c }));
  // Every kind describe() knows is among them: a new card comes with its words for a visitor.
  const source = readFileSync(new URL('../wrapped.js', import.meta.url), 'utf8');
  const known = [...source.slice(source.indexOf('export function describe')).matchAll(/case '(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(known.filter((kind) => !samples.some((c) => c.kind === kind)), []);
  const said = (c, lang, guest) => { const d = W.describe(c, lang, { guest }); return `${d.kicker} | ${d.big} | ${d.text}`; };
  let toYou = 0;
  for (const c of samples) for (const lang of ['nl', 'en']) {
    if (/\b(je|jij|jou|jouw|you|your)\b/i.test(said(c, lang))) toYou += 1;
    assert.doesNotMatch(said(c, lang, true), /\b(je|jij|jou|jouw|you|your)\b|undefined|NaN/i, `${c.kind} ${c.way || ''} ${lang}`);
  }
  assert.ok(toYou > 40, `to the reader it still says you (${toYou})`);
});

test('the latest year worth a deck: five books finished, or else the latest with any', () => {
  const some = (year, n, more = {}) => Array.from({ length: n }, (_, i) => ({ book: `${year}-${i}`, year, dnf: false, ...more }));
  assert.equal(W.latestYear([]), null);
  assert.equal(W.latestYear([...some(2025, 12), ...some(2026, 5)]), 2026);
  assert.equal(W.latestYear([...some(2025, 12), ...some(2026, 4)]), 2025, 'in January: last year');
  assert.equal(W.latestYear([...some(2024, 2), ...some(2025, 3)]), 2025);
  // The same book again, one given up and one of which only the year is known count for nothing.
  assert.equal(W.latestYear([...some(2025, 6), ...some(2026, 4), ...some(2026, 1), ...some(2026, 3, { dnf: true }), ...some(2026, 3, { yearOnly: true })]), 2025);
});
