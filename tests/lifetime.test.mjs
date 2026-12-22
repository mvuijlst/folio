import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../lifetime.js';
import { readsOf, bulkDays } from '../wrapped.js';

// Reads as readsOf gives them, from short descriptions.
let n = 0;
function read({ writer, writers = [writer || `Writer ${++n}`], year = 2020, date, book = `b${++n}`, title = `Book ${n}`, rating = null, comic = false,
  series = '', categories = ['fantasy'], tags = [], format = 'ebook', language = 'en', pages = 300, minutes = 0 } = {}) {
  date ||= `${year}-${String(1 + (n % 12)).padStart(2, '0')}-${String(1 + (n % 28)).padStart(2, '0')}`;
  return { book, key: `${book}|${date}`, title, writers, series, number: null, date, day: 0, year: Number(date.slice(0, 4)), rating, dnf: false,
    format, pages, minutes, language, original: 'en', published: null, tags, categories: comic ? ['comic'] : categories, comic, words: 0, added: '' };
}
// A plain log: `count` reads a year, each by a writer read nowhere else, spread over the months.
const plain = (from, to, count, extra = {}) => {
  const out = [];
  for (let y = from; y <= to; y++) for (let i = 0; i < count; i++) out.push(read({ date: `${y}-${String(1 + (i % 12)).padStart(2, '0')}-${String(1 + ((i * 7) % 28)).padStart(2, '0')}`, ...extra }));
  return out;
};
const find = (reads, kind) => L.findingsOf(reads).find((f) => f.kind === kind);

test('offered: a reading life is 100 finished books over 10 years; comics do not count', () => {
  assert.equal(L.offered(plain(2010, 2019, 10)), true);
  assert.equal(L.offered(plain(2011, 2019, 12)), false, 'nine years');
  assert.equal(L.offered(plain(2010, 2019, 9)), false, '90 books');
  assert.equal(L.offered([...plain(2010, 2019, 5), ...plain(2010, 2019, 5, { comic: true })]), false, 'half of them comics');
});

test('lifeOf counts the books and the comics apart; pages, hours and tens are the books\' only', () => {
  const life = L.lifeOf([read({ year: 1990, rating: 10, pages: 200 }), read({ year: 2020, comic: true, pages: 50, rating: 10, minutes: 30 }), read({ year: 2021, format: 'audiobook', pages: 0, minutes: 600 })]);
  assert.deepEqual(life, { reads: 3, books: 2, comics: 1, first: 1990, last: 2021, pages: 200, minutes: 600, tens: 1 });
});

test('erasOf counts back from now: the latest era is whole, the thin oldest years join the era after them', () => {
  const reads = [...plain(1990, 1999, 1), ...plain(2010, 2015, 20), ...plain(2016, 2018, 40)];
  const eras = L.erasOf(reads, { count: 5, least: 30 });
  assert.deepEqual(eras.map((e) => [e.from, e.to, e.reads.length]), [[1990, 2012, 70], [2013, 2015, 60], [2016, 2018, 120]]);
  assert.equal(eras.reduce((s, e) => s + e.reads.length, 0), reads.length, 'every read in one era');
  // A year is never split, and an era has three years at least.
  assert.deepEqual(L.erasOf(plain(2020, 2025, 100), { count: 6 }).map((e) => [e.from, e.to]), [[2020, 2022], [2023, 2025]]);
});

test('the longest companion: a writer over 15 years and 5 books; not over 14', () => {
  const base = plain(2005, 2025, 6);
  const pal = (from) => [from, from + 3, from + 6, from + 9, 2025].map((year) => read({ writer: 'Old Pal', year }));
  const f = find([...base, ...pal(2010)], 'companion');
  assert.equal(f.writer, 'Old Pal');
  assert.deepEqual([f.first, f.last, f.count, f.years], [2010, 2025, 5, 5]);
  assert.deepEqual(f.timeline.rows[0].years.map(([y]) => y), [2010, 2013, 2016, 2019, 2025]);
  assert.equal(find([...base, ...pal(2011)], 'companion'), undefined);
});

test('found again: writers back after 10 years or more, but not after 9, and never a comics writer', () => {
  const base = plain(2000, 2025, 5);
  const reads = [...base,
    read({ writer: 'Ten', year: 2005 }), read({ writer: 'Ten', year: 2015 }),
    read({ writer: 'Nine', year: 2005 }), read({ writer: 'Nine', year: 2014 }),
    read({ writer: 'Drawn', year: 2001, comic: true }), read({ writer: 'Drawn', year: 2024, comic: true })];
  const f = find(reads, 'foundAgain');
  assert.deepEqual(f.writers.map((w) => [w.writer, w.before, w.after, w.gap]), [['Ten', 2005, 2015, 10]]);
});

test('found again leaves out the companion, and goes when he was the only one', () => {
  const base = plain(2000, 2025, 5);
  const pal = [2000, 2001, 2002, 2003, 2020].map((year) => read({ writer: 'Pal', year }));
  assert.equal(find([...base, ...pal], 'companion').writer, 'Pal');
  assert.equal(find([...base, ...pal], 'foundAgain'), undefined);
  const other = [read({ writer: 'Other', year: 2001 }), read({ writer: 'Other', year: 2013 })];
  assert.deepEqual(find([...base, ...pal, ...other], 'foundAgain').writers.map((w) => w.writer), ['Other']);
});

test('series picked up again after 5 years, not after 4; comics series not at all', () => {
  const base = plain(2000, 2025, 5);
  const f = find([...base, read({ series: 'Cantos', year: 2001 }), read({ series: 'Cantos', year: 2020 }),
    read({ series: 'Short', year: 2010 }), read({ series: 'Short', year: 2014 }),
    read({ series: 'Strip', year: 2001, comic: true }), read({ series: 'Strip', year: 2024, comic: true })], 'seriesAgain');
  assert.deepEqual(f.series.map((s) => [s.series, s.gap]), [['Cantos', 19]]);
});

test('settling: fewer new writers than the first years, counted once 100 books are behind, bulk days left out', () => {
  // Four early years of all-new writers make 100 books behind; then years of new writers that
  // later return to the same few, with a bulk day of new writers that must not count.
  const reads = [...plain(2000, 2003, 25)];
  const known = ['K1', 'K2', 'K3'];
  for (let y = 2004; y <= 2009; y++) for (let i = 0; i < 12; i++) {
    const fresh = y < 2007 ? i < 9 : i < 2;
    reads.push(read({ writer: fresh ? `New ${y}-${i}` : known[i % 3], date: `${y}-${String(1 + i).padStart(2, '0')}-10` }));
  }
  for (let i = 0; i < 6; i++) reads.push(read({ writer: `Bulk ${i}`, date: '2009-12-24' }));
  const f = find(reads, 'settling');
  assert.equal(f.way, 'settled');
  assert.deepEqual(f.points.map(([y]) => y), [2004, 2005, 2006, 2007, 2008, 2009]);
  assert.ok(Math.abs(f.last - 2 / 12) < 1e-9, 'the bulk day is not in 2009');
  assert.ok(f.first > 0.7);
});

test('rereads: most kept their rating → constant, with the longest; one moved 3 points → changed; fewer than five → nothing', () => {
  const pair = (title, a, b, ya = 2000, yb = 2010) => [read({ book: title, title, year: ya, rating: a }), read({ book: title, title, year: yb, rating: b })];
  const base = plain(2000, 2020, 3);
  const same = [...pair('A', 8, 8, 2001, 2020), ...pair('B', 7, 7), ...pair('C', 9, 9), ...pair('D', 6, 6), ...pair('E', 8, 6)];
  const f = find([...base, ...same], 'rereads');
  assert.deepEqual([f.way, f.same, f.count, f.most, f.longest.title, f.longest.gap], ['constant', 4, 5, 2, 'A', 19]);
  const g = find([...base, ...same, ...pair('F', 5, 9)], 'rereads');
  assert.deepEqual([g.way, g.moved[0].title], ['changed', 'F']);
  assert.equal(find([...base, ...same.slice(0, 8)], 'rereads'), undefined);
});

test('phases: a category, or two together, that belongs to a few years; not one that only follows a big year', () => {
  const base = plain(2000, 2020, 6);
  const horror = [2012, 2012, 2013, 2013, 2014, 2014, 2015, 2015].map((year) => read({ year, categories: ['horror'] }));
  const f = find([...base, ...horror], 'phases');
  assert.deepEqual(f.rows.map((r) => [r.name, r.from, r.to, r.going]), [['horror', 2012, 2015, false]]);
  // Two categories together: fantasy + romance in a few years, while each alone runs through the log.
  const pair = [2016, 2016, 2017, 2017, 2018, 2018, 2019, 2019].map((year) => read({ year, categories: ['fantasy', 'romance'] }));
  const loose = [2001, 2004, 2007, 2010, 2013, 2016, 2018, 2020].map((year) => read({ year, categories: ['romance'] }));
  const g = find([...base, ...pair, ...loose], 'phases');
  assert.deepEqual(g.rows.map((r) => [r.parts, r.from, r.to]), [[['fantasy', 'romance'], 2016, 2019]]);
  assert.match(L.describe(g, 'nl', { romance: 'romantiek' }).big, /fantasy \+ romantiek/);
  // The same category spread over the years says nothing.
  assert.equal(find([...base, ...[2001, 2004, 2007, 2010, 2013, 2016, 2018, 2020].map((year) => read({ year, categories: ['horror'] }))], 'phases'), undefined);
  // Eight reads in a year that holds most of the log are no era of their own.
  const big = [...plain(2000, 2015, 1), ...plain(2016, 2016, 80), ...[0, 1, 2, 3, 4, 5, 6, 7].map(() => read({ year: 2016, categories: ['horror'] }))];
  assert.equal(find(big, 'phases'), undefined);
});

test('phases never speak from tags: a word first used this year is not a new taste', () => {
  const base = plain(2000, 2026, 6);
  const tagged = [0, 1, 2, 3, 4, 5, 6, 7].map(() => read({ year: 2026, categories: ['fantasy', 'romance'], tags: ['romantasy'] }));
  const before = [2005, 2009, 2013, 2017, 2021, 2023].map((year) => read({ year, categories: ['fantasy', 'romance'] }));
  assert.equal(find([...base, ...tagged, ...before], 'phases'), undefined);
});

test('shares, ratings, formats and languages compare the eras', () => {
  const then = plain(1990, 2009, 10, { categories: ['literatuur'], format: 'paper', rating: 6, language: 'nl' });
  const now = plain(2010, 2026, 12, { categories: ['science-fiction'], format: 'ebook', rating: 8 });
  const reads = [...then, ...now];
  const shares = find(reads, 'shares');
  assert.equal(shares.moved[0].first - shares.moved[0].last !== 0, true);
  assert.ok(['literatuur', 'science-fiction'].includes(shares.moved[0].category));
  const ratings = find(reads, 'ratingsOver');
  assert.ok(ratings.now > ratings.then);
  // Said as what it is, with the books each side rests on (review of 3.14.0: not "Kinder").
  const said = L.describe(ratings, 'en');
  assert.equal(said.kicker, 'Higher ratings');
  assert.match(said.text, new RegExp(`^on average(?: for [a-z-]+)?: ${ratings.n[0]} books before ${ratings.since}, ${ratings.n[1]} since\\.$`));
  assert.equal(L.describe(ratings, 'nl').kicker, 'Hogere scores');
  assert.equal(L.describe({ ...ratings, now: ratings.then - 1 }, 'en').kicker, 'Lower ratings');
  assert.deepEqual(find(reads, 'formats').path.map((p) => p.format), ['paper', 'ebook']);
  const lang = find(reads, 'languages');
  assert.equal(lang.language, 'en');
  assert.equal(lang.era.others[0].language, 'nl');
  // One language throughout: nothing to say.
  assert.equal(find(now, 'languages'), undefined);
});

test('keptFrom: the year after a thin start (under a tenth of the reads, comics too, at under a third of the rate since)', () => {
  const reads = [...plain(1985, 1999, 1), ...plain(2011, 2015, 30, { comic: true }), ...plain(2016, 2020, 10)];
  assert.equal(L.keptFrom(reads), 2011);
  assert.equal(L.keptFrom(plain(2000, 2025, 10)), 2000, 'a log kept evenly is kept from its first year');
  assert.equal(L.keptFrom([...plain(2000, 2004, 4), ...plain(2005, 2025, 10)]), 2000, 'a slower start is no thin one');
  assert.equal(L.keptFrom([]), null);
});

test('a gap before the log was kept says nothing: the writer was read, just not logged', () => {
  const reads = [...plain(1985, 2010, 1), ...plain(2011, 2026, 20),
    read({ writer: 'King', year: 1989 }), read({ writer: 'King', year: 2011 }),
    read({ writer: 'Simmons', year: 2012 }), read({ writer: 'Simmons', year: 2023 }),
    read({ series: 'Cantos', year: 1990 }), read({ series: 'Cantos', year: 2023 })];
  assert.equal(L.keptFrom(reads), 2011);
  assert.deepEqual(find(reads, 'foundAgain').writers.map((w) => [w.writer, w.gap]), [['Simmons', 11]]);
  assert.equal(find(reads, 'seriesAgain'), undefined);
  // A filter narrows the reads, the kept year comes from the whole log.
  const fantasy = reads.filter((r) => r.writers[0] === 'King');
  assert.equal(L.findingsOf(fantasy, { kept: 2011 }).find((f) => f.kind === 'foundAgain'), undefined);
});

test('how he rates comes first, then the strongest', () => {
  const pair = (t, y) => [read({ book: t, title: t, year: 2000, rating: 7 }), read({ book: t, title: t, year: y, rating: 7 })];
  const pal = [2000, 2005, 2010, 2015, 2025].map((year) => read({ writer: 'Pal', year }));
  const reads = [...plain(2000, 2025, 6), ...pal, ...['A', 'B', 'C', 'D', 'E'].flatMap((t) => pair(t, 2020))];
  const kinds = L.findingsOf(reads).map((f) => f.kind);
  assert.equal(kinds[0], 'rereads');
  assert.ok(kinds.includes('companion'));
  assert.ok(!kinds.includes('seasons'), 'no months: left out');
});

test('comics are kept out of every discovery', () => {
  const comics = [];
  for (let y = 2000; y <= 2025; y++) for (let i = 0; i < 6; i++) comics.push(read({ year: y, comic: true, writer: 'Drawn', series: 'Strip', tags: ['capes'], rating: 7 }));
  assert.deepEqual(L.findingsOf(comics), []);
});

test('the reads of a shelf, through readsOf', () => {
  const book = (id, author, dates) => ({ id, title: id, author, categories: ['fantasy'], editions: [{ id: 'e1', format: 'ebook', pages: 300, language: 'en' }], reviews: dates.map((date, i) => ({ id: `r${i}`, ed: 'e1', date, rating: 7 })) });
  const shelf = [book('Hogfather', 'Terry Pratchett', ['1990-01-02']), book('Snuff', 'Terry Pratchett', ['2001-01-02', '2011-04-04']),
    ...['Mort', 'Eric', 'Jingo'].map((title, i) => book(title, 'Terry Pratchett', [`${2002 + i}-02-02`]))];
  for (let y = 1990; y <= 2011; y++) for (let i = 0; i < 5; i++) shelf.push(book(`f${y}-${i}`, `Filler ${y}-${i}`, [`${y}-0${1 + i}-15`]));
  const f = L.findingsOf(readsOf(shelf)).find((x) => x.kind === 'companion');
  assert.deepEqual([f.writer, f.first, f.last, f.count], ['Terry Pratchett', 1990, 2011, 5], 'five books, one of them read twice');
});

test('describe: every finding has words in Dutch and English, with nothing left undefined', () => {
  const base = [...plain(1990, 2009, 10, { categories: ['literatuur'], format: 'paper', rating: 6, language: 'nl' }), ...plain(2010, 2025, 12, { categories: ['science-fiction'], rating: 8 })];
  const pal = [1990, 1995, 2000, 2010, 2025].map((year) => read({ writer: 'Pal', year, series: 'Long', tags: ['war'] }));
  const back = [read({ writer: 'Back', year: 1991 }), read({ writer: 'Back', year: 2015 })];
  const re = ['A', 'B', 'C', 'D', 'E'].flatMap((t) => [read({ book: t, title: t, year: 2000, rating: 7 }), read({ book: t, title: t, year: 2020, rating: 7 })]);
  const findings = L.findingsOf([...base, ...pal, ...back, ...re]);
  assert.ok(findings.length >= 6, findings.map((f) => f.kind).join());
  for (const f of [...findings, { kind: 'life', ...L.lifeOf(base) }]) for (const lang of ['nl', 'en']) {
    const d = L.describe(f, lang, { 'science-fiction': 'sciencefiction' });
    assert.ok(d.kicker && d.text, `${f.kind} ${lang}`);
    assert.doesNotMatch(`${d.kicker} ${d.big} ${d.text}`, /undefined|NaN/, `${f.kind} ${lang}`);
  }
});

test('companion counts a writer\'s books once, however often read, and needs five books', () => {
  const twice = [1990, 2008].map((year) => read({ writer: 'A', book: 'h', year }));
  const more = [1995, 2000, 2005, 2010].map((year, i) => read({ writer: 'A', book: `a${i}`, year }));
  assert.equal(L.findingsOf([...twice, ...more, ...plain(1990, 2010, 5)]).find((f) => f.kind === 'companion').count, 5);
  const once = [1990, 1995, 2000, 2005, 2010].map((year) => read({ writer: 'B', book: 'one', year }));
  assert.equal(L.findingsOf([...once, ...plain(1990, 2010, 5)]).find((f) => f.kind === 'companion'), undefined, 'one book read five times is no companion');
});

test('a read remembered by its year counts in Over the years, never on a day or in the year deck', () => {
  const book = { id: 'y', title: 'Y', author: 'A', categories: ['fantasy'], editions: [{ id: 'e1', format: 'paper', pages: 100 }],
    reviews: [{ id: 'r1', ed: 'e1', date: '1995', rating: 7 }, { id: 'r2', ed: 'e1', date: '2020-03-04', rating: 8 }, { id: 'r3', ed: 'e1', date: '' }] };
  assert.deepEqual(readsOf([book]).map((r) => r.date), ['2020-03-04'], 'the year deck takes days only');
  const life = L.readsOf([book]);
  assert.deepEqual(life.map((r) => [r.date, r.year, !!r.yearOnly]), [['1995', 1995, true], ['2020-03-04', 2020, false]]);
  const many = Array.from({ length: 6 }, (_, i) => ({ ...book, id: `y${i}`, reviews: [{ id: 'r', ed: 'e1', date: '1995' }] }));
  assert.deepEqual([...bulkDays(L.readsOf(many))], [], 'six reads of 1995 are no bulk day');
});

test('evidence: every discovery holds the reads behind it, grouped as it speaks of them (review of 3.14.0)', () => {
  const pair = (title, a, b, ya = 2000, yb = 2010) => [read({ book: title, title, year: ya, rating: a }), read({ book: title, title, year: yb, rating: b })];
  const base = plain(2000, 2020, 3);
  const same = [...pair('A', 8, 8, 2001, 2020), ...pair('B', 7, 7), ...pair('C', 9, 9), ...pair('D', 6, 6), ...pair('E', 8, 6)];
  // Rereads: the same rating first, all five books with both reads each, in the order read.
  const f = find([...base, ...same], 'rereads');
  const groups = L.evidenceOf(f);
  assert.deepEqual(groups.map((g) => [g.about, g.n, [...new Set(g.reads.map((r) => r.book))]]), [['same', 4, ['A', 'B', 'C', 'D']], ['other', 1, ['E']]]);
  assert.deepEqual(groups[1].reads.map((r) => [r.year, r.rating]), [[2000, 8], [2010, 6]]);
  assert.equal(L.booksIn(groups), 5);
  assert.equal(L.evidenceTitle(groups[0], 'en'), 'The same rating (4)');
  assert.equal(L.evidenceTitle(groups[1], 'nl'), 'Een andere score (1)');
  // A book that moved: the books that changed come first.
  assert.deepEqual(L.evidenceOf(find([...base, ...same, ...pair('F', 5, 9)], 'rereads')).map((g) => g.about), ['other', 'same']);

  // Writers found again: each writer's reads, the gap in the title; the companion's alone, no title.
  const found = find([...plain(2000, 2020, 6), read({ writer: 'Ten', year: 2005 }), read({ writer: 'Ten', year: 2015 })], 'foundAgain');
  const [ten] = L.evidenceOf(found);
  assert.deepEqual([ten.reads.length, L.evidenceTitle(ten, 'en')], [2, 'Ten: 2005 → 2015']);
  const pal = [1990, 1995, 2000, 2005, 2010].map((year) => read({ writer: 'Pal', year }));
  const comp = find([...plain(1990, 2012, 5), ...pal], 'companion');
  assert.deepEqual([L.evidenceOf(comp)[0].reads.length, L.evidenceTitle(L.evidenceOf(comp)[0], 'en')], [5, null]);

  // Eras: the ratings before and since with their counts and averages; the shares' category in both eras;
  // the formats of every era with all its reads; the books not in the usual language.
  const then = plain(1990, 2009, 10, { categories: ['literatuur'], format: 'paper', rating: 6, language: 'nl' });
  const now = plain(2010, 2026, 12, { categories: ['science-fiction'], format: 'ebook', rating: 8 });
  const reads = [...then, ...now];
  const ratings = L.evidenceOf(find(reads, 'ratingsOver'));
  assert.deepEqual(ratings.map((g) => g.about), ['before', 'since']);
  assert.equal(ratings[0].reads.length + ratings[1].reads.length, reads.length);
  assert.ok(ratings[1].reads.every((r) => r.year >= ratings[1].since));
  assert.match(L.evidenceTitle(ratings[1], 'nl'), /^Sinds \d{4}: \d+ boeken, gemiddeld ★ 8,0$/);
  const shares = L.evidenceOf(find(reads, 'shares'));
  assert.equal(shares.length, 2);
  assert.ok(shares.every((g) => g.reads.every((r) => r.categories.includes(g.category)) && g.reads.length <= g.n));
  const formats = L.evidenceOf(find(reads, 'formats'));
  assert.equal(formats.reduce((n, g) => n + g.reads.length, 0), reads.length);
  assert.match(L.evidenceTitle(formats[0], 'en'), /^1990–\d{4}: \d+ on paper$/);
  const [away] = L.evidenceOf(find(reads, 'languages'));
  assert.ok(away.reads.length > 0 && away.reads.every((r) => r.language === 'nl'));
  assert.equal(away.show, 'language');
});

test('runs: four books or more of one series, at most two days apart, said when there are eight; bunched or always', () => {
  const run = (series, start, count, step = 1, extra = {}) => Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.parse(`${start}T00:00:00Z`) + i * step * 86400000).toISOString().slice(0, 10);
    return read({ series, date: d, ...extra });
  });
  const base = plain(2000, 2025, 6);
  // Eight runs, seven since 2022: bunched, going on.
  const late = [...base, ...run('Old', '2005-03-01', 4), ...[2022, 2023, 2024, 2025].flatMap((y, i) => [...run(`A${i}`, `${y}-02-01`, 4), ...run(`B${i}`, `${y}-06-01`, 5)]).slice(0, 7 * 4 + 3)];
  const f = find(late, 'runs');
  assert.ok(f, 'found');
  assert.equal(f.way, 'since');
  assert.equal(f.count, 8);
  assert.equal(f.within, 7);
  assert.equal(L.evidenceOf(f).length, 8);
  assert.match(L.describe(f, 'nl').text, /vielen sinds 2022\. De enige eerdere keer was in 2005\. Het verst ging je met /);
  assert.match(L.describe(f, 'en').text, /were since 2022\. The only earlier time was in 2005\. You went furthest with /);
  // Three days apart is no run; three books is no run; comics are no run.
  const loose = [...base, ...Array.from({ length: 8 }, (_, i) => run(`L${i}`, `${2002 + i * 3}-05-01`, 4, 3)).flat()];
  assert.equal(find(loose, 'runs'), undefined);
  const short = [...base, ...Array.from({ length: 8 }, (_, i) => run(`S${i}`, `${2002 + i * 3}-05-01`, 3)).flat()];
  assert.equal(find(short, 'runs'), undefined);
  const comics = [...base, ...Array.from({ length: 8 }, (_, i) => run(`C${i}`, `${2002 + i * 3}-05-01`, 5, 1, { comic: true })).flat()];
  assert.equal(find(comics, 'runs'), undefined);
  // Spread evenly over the years: a habit of long standing.
  const even = [...base, ...Array.from({ length: 9 }, (_, i) => run(`E${i}`, `${2001 + i * 3}-05-01`, 4)).flat()];
  const g = find(even, 'runs');
  assert.equal(g?.way, 'always');
  assert.equal(L.describe(g, 'en').big, '9×');
  // Five books finished on one bulk day are not a run of reading.
  const bulk = [...base, ...Array.from({ length: 8 }, (_, i) => [...run(`K${i}`, `${2002 + i * 3}-05-01`, 4, 0), ...plain(2002 + i * 3, 2002 + i * 3, 1).map((r) => ({ ...r, date: `${2002 + i * 3}-05-01`, key: r.key + 'x' }))]).flat()];
  assert.equal(find(bulk, 'runs'), undefined);
});

test('no discovery speaks to a visitor of the public library as the one who read the books', () => {
  const r = (more) => ({ before: 1990, after: 2015, gap: 25, ...more });
  const run = { series: 'Dune', n: 6, days: 9, from: '2005-01-01', to: '2005-01-09' };
  const pair = { title: 'Dune', gap: 20, first: { year: 2000, rating: 7 }, last: { year: 2020, rating: 7 } };
  const samples = [
    { kind: 'companion', writer: 'A', first: 1990, last: 2020, count: 9, years: 8 }, { kind: 'foundAgain', writers: [r({ writer: 'A' })] }, { kind: 'foundAgain', writers: [r({ writer: 'A' }), r({ writer: 'B' }), r({ writer: 'C' })] },
    { kind: 'seriesAgain', series: [r({ series: 'S' }), r({ series: 'T' })] }, { kind: 'settling', way: 'settled', first: 0.7, last: 0.2, from: [1990, 1995], to: [2020, 2025] }, { kind: 'settling', way: 'exploring', first: 0.2, last: 0.7, from: [1990, 1995], to: [2020, 2025] },
    { kind: 'rereads', way: 'changed', moved: [pair] }, { kind: 'rereads', way: 'constant', same: 5, count: 7, most: 1, longest: pair },
    { kind: 'phases', rows: [{ parts: ['war'], from: 1990, to: 1995, count: 9, share: 0.8 }] }, { kind: 'shares', moved: [{ category: 'fantasy', first: 0.2, last: 0.6 }], then: { from: 1990, to: 2000 }, now: { from: 2010, to: 2020 } },
    { kind: 'ratingsOver', then: 6, now: 8, since: 2010, n: [90, 80] }, { kind: 'ratingsOver', then: 6, now: 8, since: 2010, n: [90, 80], category: 'fantasy' },
    { kind: 'formats', listened: 0.8, path: [{ format: 'paper', to: 2010 }, { format: 'ebook', to: 2018 }, { format: 'audiobook' }], eras: [] }, { kind: 'formats', listened: 0.8, path: [{ format: 'audiobook' }], eras: [{ to: 2010, shares: { audiobook: 0.1 } }] },
    { kind: 'formats', listened: 0.8, path: [{ format: 'audiobook', to: 2010 }, { format: 'paper' }], eras: [] },
    { kind: 'languages', language: 'en', usual: 0.9, era: { from: 1990, to: 2000, share: 0.5, others: [{ language: 'nl', share: 0.5 }] } },
    ...['always', 'since', 'within'].map((way) => ({ kind: 'runs', way, count: 9, within: 7, from: 2020, to: 2022, first: 2000, last: 2022, others: [2005, 2010], most: run })), { kind: 'life', first: 1990, reads: 900, books: 800, comics: 3, pages: 9000, minutes: 900, tens: 4 },
  ];
  const source = readFileSync(new URL('../lifetime.js', import.meta.url), 'utf8');
  const words = source.slice(source.indexOf('export function describe'), source.indexOf('export function evidenceOf'));
  assert.deepEqual([...words.matchAll(/case '(\w+)'/g)].map((m) => m[1]).filter((kind) => !samples.some((f) => f.kind === kind)), []);
  const you = /\b(je|jij|jou|jouw|you|your)\b/i;
  let toYou = 0;
  for (const f of samples) for (const lang of ['nl', 'en']) {
    const said = (guest) => { const d = L.describe(f, lang, null, { guest }); return `${d.kicker} | ${d.big} | ${d.text}`; };
    if (you.test(said(false))) toYou += 1;
    assert.doesNotMatch(said(true), you, `${f.kind} ${f.way || ''} ${lang}`);
    assert.doesNotMatch(said(true), /undefined|NaN/, `${f.kind} ${f.way || ''} ${lang}`);
  }
  assert.ok(toYou > 18, `to the reader it still says you (${toYou})`);
  for (const lang of ['nl', 'en']) for (const g of [{ about: 'new', from: 1990, to: 2000, n: 9, reads: [] }, { about: 'formats', from: 1990, to: 2000, counts: { paper: 2, audiobook: 3 }, reads: [] }])
    assert.doesNotMatch(L.evidenceTitle(g, lang, null, { guest: true }), you);
});
