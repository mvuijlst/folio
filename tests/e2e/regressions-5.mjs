// What was wrong and stays right, in a real browser: goes on from regressions-4.mjs, with a shelf of its
// own, so that the five can run side by side. From the review of 3.27.3: a form saves only what was changed in it.
//
//   node tests/e2e/regressions-5.mjs
//
// 47. A title corrected while the book is begun in another tab: the read, its day and its page stay.
// 48. A title corrected while the read ends in another tab: it stays ended, and no other read begins.
// 49. A tag, a place and the pages changed in one form, the title and the publisher in the other: all of it is there.
// 50. The same with the sheet of one edition, also when the book gets another title; and one that is deleted meanwhile is said to be.
// 51. The reading status changed in the form still is, and emptied fields are.
// 52. A list's form: a name in the other language, and the rest as it was.
// 53. Adding a book to the booklog: the status, a tag and the language another tab gave it stay.
//
// Needs Chrome (CHROME=path, else the usual places): chrome.mjs serves the app and drives it.
import { start, seeding, log, until, check } from './chrome.mjs';

const at = '2026-12-10T08:00:00.000Z';
const { ORIGIN, tab, tabs, finish } = await start('folio-regress5-', { ms: 100000 });
const LISTS = [['home', 'Home'], ['study', 'Study']].map(([id, name], i) => ({ id, name, group: 'Where', order: 10 + i, ...(id === 'study' && { noteLabel: 'Shelf' }) }));
const paper = (id, more = {}) => ({ id, format: 'paper', language: 'en', publisher: 'Old Press', pages: 300, added: at, lists: { home: { at } }, ...more });
const book = (id, title, editions, more = {}) => ({ id, v: 2, title, author: 'Al Tester', added: at, modified: at, lists: {}, editions, reads: [], ...more });
const reading = () => [{ id: 'r', ed: 'e1', state: 'reading', started: '2026-12-01', listed: { at, started: '2026-12-01' } }];
const BOOKS = [
  book('begun', 'Begn Elsewhere', [paper('e1')]),
  book('ended', 'Endd Elsewhere', [paper('e1')], { reads: reading() }),
  book('both', 'Bth Forms', [paper('e1')], { tags: ['old'], series: 'A Series', seriesNumber: 2 }),
  book('eds', 'Two Editions', [paper('e1'), paper('e2', { publisher: 'Second Press' })]),
  book('there', 'On the Booklog', [paper('e1')], { boeken: 'there', url: 'https://booklog.test/there/', categories: ['fiction'], reads: [{ id: 'r', ed: 'e1', state: 'finished', date: '2026-11-01', listed: { at } }] }),
  book('wanted', 'Wanted There', [paper('e1')], { tags: ['old'], categories: ['fiction'], reads: reading() }),
  book('status', 'Status Changed', [paper('e1')], { tags: ['old'], series: 'A Series', seriesNumber: 3, reads: reading() }),
];

try {
  const a = await tab('A');
  await a.load(`${ORIGIN}/`);
  await a.eval(seeding({ bookscan: BOOKS, 'bookscan-lists': LISTS }));
  await a.eval(`localStorage.setItem('bookscan.lang', '"en"')`);
  const b = await tab('B');
  const page = async (t, id) => { await t.load(`${ORIGIN}/#/?book=${id}`); await until(`[${t.name}] the page of ${id}`, () => t.eval(`!!document.querySelector('#sheet.open .book-page')`)); };
  const edit = async (t, id) => { await page(t, id); await t.click('#sheet button', 'Edit details'); await until(`[${t.name}] the form`, () => t.eval(`!!document.querySelector('#sheet.open [name="title"]')`)); };
  const set = (t, field, text) => t.type(`#sheet [name="${field}"]`, text, { replace: true });
  const save = async (t) => { await t.click('#sheet button[type="submit"]', 'Save'); await until(`[${t.name}] back on the page`, () => t.eval(`!!document.querySelector('#sheet.open .book-page')`)); };
  const stored = (id, what, test) => until(`[A] ${what}`, async () => test(await a.stored(id)));
  const readOf = async (id) => (await a.stored(id)).reads;

  // 47.
  await edit(a, 'begun');
  await set(a, 'title', 'Begun Elsewhere');
  await page(b, 'begun');
  await b.click('#sheet button', 'Start reading');
  await b.type('#sheet input[name="page"]', '91');
  await b.click('#sheet .progress-form button[type="submit"]');
  await stored('begun', 'page 91', (x) => x.reads[0]?.progress?.pagesRead === 91);
  const [was] = await readOf('begun');
  await save(a);
  await stored('begun', 'the title', (x) => x.title === 'Begun Elsewhere');
  check(JSON.stringify(await readOf('begun')) === JSON.stringify([was]) && was.state === 'reading' && was.started, `[A] the read is as it was: ${JSON.stringify(await readOf('begun'))}`);
  log('47. a read begun in another tab stays');

  // 48.
  await edit(a, 'ended');
  await set(a, 'title', 'Ended Elsewhere');
  await page(b, 'ended');
  await b.click('#sheet button', 'Mark as read');
  await until('[B] ended', async () => {
    if ((await b.stored('ended')).reads[0].state === 'finished') return true;
    if (await b.eval(`!!document.querySelector('#sheet.open textarea[name="text"]')`)) await b.click('#sheet button[type="submit"]', 'Save');
    return false;
  });
  await save(a);
  await stored('ended', 'the title', (x) => x.title === 'Ended Elsewhere');
  const reads = await readOf('ended');
  check(reads.length === 1 && reads[0].state === 'finished' && reads[0].started === '2026-12-01', `[A] one read, ended: ${JSON.stringify(reads)}`);
  log('48. a read ended in another tab stays ended');

  // 49.
  await edit(a, 'both');
  await edit(b, 'both');
  await set(b, 'tags', 'old, new');
  await set(b, 'pages', '320');
  await b.click('#sheet .list-picker .chip', 'Study');
  await save(b);
  await set(a, 'title', 'Both Forms');
  await set(a, 'publisher', 'New Press');
  await set(a, 'tags', 'old, mine');
  await save(a);
  await stored('both', 'the title', (x) => x.title === 'Both Forms');
  const x = await a.stored('both'), [e] = x.editions;
  check(JSON.stringify([[...x.tags].sort(), e.pages, e.publisher, Object.keys(e.lists), x.series, x.seriesNumber]) === JSON.stringify([['mine', 'new', 'old'], 320, 'New Press', ['study'], 'A Series', 2]), `[A] all of both: ${JSON.stringify(x)}`);
  log('49. what two forms changed is all there');

  // 50.
  const second = async (t) => { await page(t, 'eds'); await t.click('#sheet .edition-row', 'Second Press'); await until(`[${t.name}] the edition`, () => t.eval(`!!document.querySelector('#sheet.open [name="edtitle"]')`)); };
  await second(a);
  await second(b);
  await set(b, 'pages', '320');
  await save(b);
  await b.click('#sheet button', 'Edit details');
  await set(b, 'title', 'Two of Them');
  await save(b);
  await stored('eds', 'the title of the book', (y) => y.title === 'Two of Them');
  await set(a, 'date', '1999');
  await save(a);
  await stored('eds', 'the edition’s year', ({ editions: [, two] }) => String(two.date) === '1999' && two.pages === 320 && two.publisher === 'Second Press' && !two.title);
  await page(b, 'eds');
  await a.click('#sheet .edition-row', 'Second Press');
  await set(a, 'publisher', 'Third Press');
  await b.click('#sheet .edition-row', 'Second Press');
  await b.click('#sheet button[aria-label="Delete edition"]');
  await stored('eds', 'the edition deleted', (y) => y.editions.length === 1);
  await a.click('#sheet button[type="submit"]', 'Save');
  await a.see('This edition isn’t there any more');
  check((await a.stored('eds')).editions[0].publisher === 'Old Press', '[A] nothing was written on the other edition');
  log('50. the sheet of an edition too');

  // 51.
  await edit(a, 'status');
  await a.click('#sheet .list-picker .chip', 'To read');
  await set(a, 'tags', ' ');
  await set(a, 'series', ' ');
  await set(a, 'pages', ' ');
  await save(a);
  await stored('status', 'on To read', (y) => y.reads.some((r) => r.state === 'planned' && r.listed));
  const y = await a.stored('status');
  check(!y.tags.length && !y.series && y.seriesNumber == null && y.editions[0].pages == null && y.editions[0].publisher === 'Old Press', `[A] what was emptied is empty: ${JSON.stringify(y)}`);
  log('51. what is changed in the form is written');

  // 52.
  await a.load(`${ORIGIN}/#/`);
  await a.click('#settingsBtn');
  await a.click('#sheet button', 'Words');
  await a.click('#sheet button', 'Lists');
  await a.click('#sheet .list-name', 'Study');
  await a.type('#sheet input[name="Name-nl"]', 'Bureau', { replace: true });
  await a.click('#sheet button[type="submit"]', 'Save');
  await a.see('Tap a list to rename it');
  const row = (name, key) => a.eval(`new Promise((ok) => { const q = indexedDB.open('${name}'); q.onsuccess = () => { const s = [...q.result.objectStoreNames][0], r = q.result.transaction(s).objectStore(s).get('${key}'); r.onsuccess = () => { q.result.close(); ok(r.result); }; }; })`);
  const list = await row('bookscan-lists', 'study'), word = await row('bookscan-terms', 'list:Study');
  check(list.name === 'Study' && list.group === 'Where' && list.noteLabel === 'Shelf', `[A] the list is as it was: ${JSON.stringify(list)}`);
  check(word?.nl === 'Bureau' && word.en === 'Study', `[A] its Dutch name: ${JSON.stringify(word)}`);
  log('52. a list’s form keeps the rest of it');

  // 53.
  await page(a, 'wanted');
  await a.click('#sheet button', 'Add to booklog.test');
  await until('[A] the booklog form', () => a.eval(`!!document.querySelector('#sheet.open .booklog-note')`));
  await edit(b, 'wanted');
  await set(b, 'tags', 'old, new');
  await b.click('#sheet .language .chip, #sheet .chip', 'Dutch');
  await save(b);
  await b.click('#sheet button', 'Did not finish');
  await stored('wanted', 'given up', (z) => z.reads[0].state === 'abandoned');
  const given = (await a.stored('wanted')).reads;
  await a.click('#sheet button[type="submit"]');
  await stored('wanted', 'wanted there', (z) => z.boekenWanted);
  const z = await a.stored('wanted');
  check(JSON.stringify([z.reads, z.tags, z.editions[0].language, z.categories]) === JSON.stringify([given, ['old', 'new'], 'nl', ['fiction']]), `[A] it is as the other tab left it: ${JSON.stringify(z)}`);
  log('53. added to the booklog as it is by now');

  for (const t of tabs) check(!t.errors.length, `[${t.name}] page errors: ${t.errors.join(' | ')}`);
  console.log('ok: and what a form didn’t touch stays');
  await finish();
} catch (err) {
  await finish(err);
}
