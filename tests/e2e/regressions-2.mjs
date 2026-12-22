// What was wrong and stays right, in a real browser: goes on from regressions.mjs, with a shelf of its
// own, so that the two can run side by side.
//
//   node tests/e2e/regressions-2.mjs
//
// 20. Statistics isn't remembered as how the shelf opens; the page of all series has no order button.
// 21. A review with a day puts a book on no reading list on Read.
// 22. A change to several books is taken back after its message went; what was changed since stays.
// 23. A book found that says no format is asked for one; those without are under Needs attention.
// 24. By hand after a scan no catalogue knew has the language and the format.
// 25. The cover page says so when there is no other cover.
// 26. A public library doesn't speak to a visitor as to its owner.
//
// Needs Chrome (CHROME=path, else the usual places): chrome.mjs serves the app and drives it.
import { start, seeding, log, until, check } from './chrome.mjs';

const at = '2026-12-10T08:00:00.000Z';
// A public library: four books read in one year, one of them being read again now.
const LIBRARY = { library: { slug: 'visit', title: { en: 'A library', nl: 'Een bibliotheek' }, about: {} }, terms: [],
  lists: [{ id: 'read', name: 'Read', group: 'Reading status', public: true }, { id: 'reading', name: 'Reading', group: 'Reading status', public: true }],
  books: [1, 2, 3, 4].map((n) => ({ id: `v${n}`, v: 2, title: `Shown ${n}`, author: 'Vi Tester', added: '2025-01-01T10:00:00.000Z', lists: n === 1 ? { reading: { at } } : { read: { at } }, main: 'e1',
    editions: [{ id: 'e1', format: n === 4 ? 'ebook' : 'paper', language: 'en', pages: 200 }, ...(n === 1 ? [{ id: 'e2', format: 'ebook', language: 'en' }] : [])],
    reviews: [{ id: `r${n}`, ed: 'e1', date: `2025-0${n}-10`, rating: 7, text: '' }] })) };
const { ORIGIN, tab, tabs, finish } = await start('folio-regress2-', { ms: 120000, libraries: { visit: LIBRARY } });

const BOOKS = [
  { id: 'progress', v: 2, title: 'Progress Book', author: 'Bea Tester', added: '2026-12-03T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Plain Press', pages: 342, added: '2026-12-03T10:00:00.000Z' }],
    reads: [{ id: 'going', ed: 'e1', state: 'reading', started: '2026-12-10', date: '', listed: { at }, progress: { pagesRead: 91 } }] },
  { id: 'reread', v: 2, title: 'Twice Read', author: 'Cy Tester', added: '2013-05-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Again Press', pages: 200, added: '2013-05-01T10:00:00.000Z' }],
    reads: [{ id: 'first', ed: 'e1', state: 'finished', date: '2013-05-10', review: { text: 'Good the first time.', rating: 7 } },
      { id: 'second', ed: 'e1', state: 'finished', date: '2024-02-01', review: { text: 'Better again.', rating: 8 } }] },
  ...[['wit1', 1], ['wit2', 2]].map(([id, seriesNumber]) => ({
    id, v: 2, title: `Volume ${id}`, author: 'Nel Tester', series: 'In Wit', seriesNumber, added: '2012-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', language: 'en', publisher: 'Row Press', pages: 60, added: '2012-12-01T10:00:00.000Z' }], reads: [] })),
  // On no reading list, and in no format said (21, 23).
  { id: 'loose', v: 2, title: 'Loose Book', author: 'Quin Tester', added: '2012-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', language: 'en', pages: 60, isbn: '9780140449136', added: '2012-12-01T10:00:00.000Z' }], reads: [] },
];

try {
  const a = await tab('A');
  await a.load(`${ORIGIN}/`);
  await a.eval(seeding({ bookscan: BOOKS }));
  await a.eval(`localStorage.setItem('bookscan.lang', '"en"')`);

  // 20. Statistics is where you are, not how the shelf opens next time; the series have no order to choose.
  const shows = () => until('[A] the shelf drawn', () => a.eval(`document.getElementById('count').textContent && document.querySelector('#viewSeg [aria-pressed="true"]')?.dataset.view`));
  await a.load(`${ORIGIN}/#/`);
  await a.click('#viewSeg [data-view="covers"]');
  await a.click('#viewSeg [data-view="stats"]');
  await a.click('.nav-item', 'To read');
  await until('[A] another place', () => a.eval(`location.hash === '#/list/to-read'`));
  check((await shows()) === 'stats', '[A] another place should stay in Statistics');
  await a.load(`${ORIGIN}/#/`);
  check((await shows()) === 'covers', `[A] a fresh start should show the covers, shows ${await shows()}`);
  await a.load(`${ORIGIN}/#/?at=reread%7Cfirst`);
  await until('[A] an address that names the journal opens it', () => a.eval(`!!document.querySelector('.stats-head') && document.body.innerText.includes('Twice Read')`));
  await a.load(`${ORIGIN}/#/`);
  check((await shows()) === 'covers', '[A] and that isn’t remembered either');
  check(await a.eval(`!document.getElementById('sortBtn').hidden`), '[A] all books can be ordered');
  await a.click('#viewSeg [data-view="list"]');
  await a.load(`${ORIGIN}/#/series`);
  await shows();
  check(await a.eval(`document.getElementById('sortBtn').hidden`), '[A] the page of all series should have no order button');
  log('20. Statistics is not remembered, and the series have no order button');

  // 21. A day it was read, for a book on no reading list: it is on Read.
  await a.load(`${ORIGIN}/#/?book=loose`);
  await a.click('#sheet button', 'Add review');
  await a.eval(`(() => { const d = document.querySelector('#sheet input[name="date"]'); d.value = '2020-05-06'; d.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await a.type('#sheet input[name="rating"]', '8');
  await a.click('#sheet button[type="submit"]', 'Save');
  await until('[A] the book on Read, with that read', async () => {
    const [read, ...more] = (await a.stored('loose')).reads;
    return !more.length && read?.date === '2020-05-06' && read.state === 'finished' && read.review?.rating === 8 && !!read.listed;
  });
  await until('[A] Start reading not offered any more', () => a.eval(`!!document.querySelector('#sheet .reads') && ![...document.querySelectorAll('#sheet .book-actions button')].some((b) => b.textContent.trim() === 'Start reading')`));
  log('21. a review with a day put the book on Read');

  // 22. A change to several books, taken back long after its message went; what was changed since stays.
  await a.load(`${ORIGIN}/#/`);
  await a.click('#pickBtn');
  check(await a.eval(`!document.querySelector('.pick-undo')`), '[A] nothing to undo yet');
  for (const id of ['wit1', 'wit2']) await a.click(`#library [data-id="${id}"]`);
  await a.click('#pickBar .btn-primary');
  await a.type('#sheet input[list="bulkTags"]', 'later');
  await a.click('#sheet .bulk button[type="submit"]');
  const tags = async (id) => ((await a.stored(id)).tags || []).join();
  await until('[A] the tag on both', async () => (await tags('wit1')) === 'later' && (await tags('wit2')) === 'later');
  await until('[A] the sheet closed', () => a.eval(`!document.querySelector('#sheet.open')`));
  await a.click('#library [data-id="wit2"]');
  await a.click('#sheet button', 'Edit details');
  await a.type('#sheet input[name="tags"]', 'later, mine', { replace: true });
  await a.type('#sheet textarea[name="title"]', 'Renamed', { replace: true });
  await a.click('#sheet button[type="submit"]', 'Save');
  await until('[A] one changed since', async () => (await tags('wit2')) === 'later,mine' && (await a.stored('wit2')).title === 'Renamed');
  await a.click('#sheetClose, #sheet .sheet-close, #sheet button[aria-label="Close"]');
  await until('[A] the page closed', () => a.eval(`!document.querySelector('#sheet.open')`));
  await a.click('#pickBtn');
  await a.click('.pick-undo');
  await until('[A] the tag gone from the one', async () => (await tags('wit1')) === '');
  await a.see('What was changed since stays: 1 book');
  check((await tags('wit2')) === 'later,mine' && (await a.stored('wit2')).title === 'Renamed', '[A] what was changed since should stay');
  check(await a.eval(`!document.querySelector('.pick-undo')`), '[A] undone once');
  log('22. a change to two books was taken back after its message had gone');

  // 23. The format of a book found that says none: another edition of the paper one there.
  const handed = async (book) => {
    await a.eval(`localStorage.setItem('bookscan.handover', JSON.stringify({ at: Date.now(), book: ${JSON.stringify(book)} }))`);
    await a.load(`${ORIGIN}/#/`);
    await until('[A] the book found', () => a.eval(`!!document.querySelector('#sheet .proposal')`));
  };
  await handed({ title: 'Progress Book', author: 'Bea Tester', pages: 342 });
  check(await a.eval(`!document.querySelector('.proposal input').checked && !document.querySelector('.describe-format')`), '[A] there already: nothing to say about it');
  await a.click('.proposal input');
  await a.click('.describe-format .chip', 'Audiobook');
  await a.see('Another edition of “Progress Book” on your shelf');
  await a.click('.proposals > .btn-primary', 'Add 1 book');
  await until('[A] the audiobook an edition of it', async () => { const e = (await a.stored('progress')).editions; return e.length === 2 && e[1].format === 'audiobook' && !e[1].pages; });
  await a.load(`${ORIGIN}/#/`);
  await a.click('#settingsBtn');
  await a.click('.nav-row .list-name', 'Needs attention');
  await until('[A] the book without a format', () => a.eval(`[...document.querySelectorAll('.attention-row')].some((r) => r.textContent.includes('Without a format') && r.querySelector('.attention-count').textContent === '1')`));
  await a.click('.attention-row .list-name', 'Without a format');
  await until('[A] that book', () => a.eval(`[...document.querySelectorAll('#library [data-id]')].map((e) => e.dataset.id).join() === 'loose'`));
  log('23. the format was asked for, and a book without one is under Needs attention');

  // 24. By hand after a scan no catalogue knew: what the ISBN says is there. (The catalogues answer: nothing.)
  await a.load(`${ORIGIN}/#/`);
  await a.eval(`window.fetch = async () => new Response('{}', { status: 200 })`);
  await a.click('button', 'Add a book');
  await a.click('.way', 'Type the ISBN');
  await a.type('input[name="isbn"]', '9789000000005');
  await a.click('#sheet button[type="submit"]', 'Look up');
  await a.click('#scanCard button', 'By hand');
  await until('[A] the form', () => a.eval(`!!document.querySelector('#sheet textarea[name="title"]')`));
  const pressed = await a.eval(`[...document.querySelectorAll('#sheet .chip[aria-pressed="true"]')].map((e) => e.textContent)`);
  check(pressed.includes('Paper') && pressed.includes('Dutch'), `[A] by hand: ${pressed}`);
  await a.type('#sheet textarea[name="title"]', 'Onbekend boek');
  await a.click('#sheet button[type="submit"]', 'Add to shelf');
  const added = await until('[A] the book added', () => a.eval(`new Promise((ok) => { const q = indexedDB.open('bookscan'); q.onsuccess = () => { const r = q.result.transaction('books').objectStore('books').getAll(); r.onsuccess = () => { q.result.close(); ok(r.result.find((b) => b.title === 'Onbekend boek') || null); }; }; })`));
  check(added.editions[0].format === 'paper' && added.editions[0].language === 'nl' && added.editions[0].from?.language === 'isbn', `[A] as it was added: ${JSON.stringify(added.editions[0])}`);
  log('24. by hand after a failed scan had the language and the format');

  // 25. The cover page, where no cover the catalogues have can be shown.
  await a.load(`${ORIGIN}/#/?book=loose`);
  await a.click('#sheet .sheet-head .cover, #sheet .book-cover, #sheet .cover');
  await until('[A] the cover page', () => a.eval(`!!document.querySelector('.cover-room .room-note')`));
  await until('[A] no covers found, said', () => a.eval(`[...document.querySelectorAll('.cover-room .room-note')].some((n) => !n.hidden && n.textContent === 'The catalogues have no other covers of it.')`));
  log('25. the cover page said there are no other covers');

  // 26. A public library, read by someone else.
  const v = await tab('V', { own: true });
  await v.load(`${ORIGIN}/u/visit#/?year=2025`);
  await until('[V] the library', () => v.eval(`document.querySelectorAll('#library [data-id]').length === 4`));
  await v.click('#filterBtn');
  await until('[V] the filters', () => v.eval(`!!document.querySelector('#sheet.open .facet')`));
  const names = await v.eval(`[...document.querySelectorAll('#sheet .facet h3')].map((e) => e.textContent)`);
  check(names.includes('Format') && !names.includes('This copy'), `[V] the filters: ${names}`);
  await v.key('Escape');
  await until('[V] the filters closed', () => v.eval(`!document.querySelector('#sheet.open')`));
  await v.click('#viewSeg [data-view="stats"]');
  await v.click('.stat-year button', '2025 in books');
  await until('[V] the year', () => v.eval(`history.state?.layer > 0`));
  await v.key('Escape');
  await v.click('#viewSeg [data-view="list"]');
  await v.click('#library [data-id="v1"]');
  await v.see('being read');
  check(!/\b(you|your)\b/i.test(await v.text()), '[V] the page of a book should not speak to its owner');
  log('26. a visitor’s page doesn’t speak to the owner');

  for (const t of tabs) check(!t.errors.length, `[${t.name}] page errors: ${t.errors.join(' | ')}`);
  console.log('ok: these stay right as well');
  await finish();
} catch (err) {
  await finish(err);
}
