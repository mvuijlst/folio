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
// 54. From the review of 3.27.4: the book deleted for good while its form, an edition's sheet or a review is open. The form says so, and it stays deleted.
// 55. The same for a button on its page, also when this tab wasn't told.
// 56. What brings a book back on purpose still does: Undo of Combine, a restore.
// 57. The number in a series corrected here, the series taken off there: never a number of no series.
// 58. From the review of 3.27.5: the book restored from a backup after that; its form still doesn't save, a review goes on the book restored, and the book opened again can be changed.
// 59. Michel, on what F-207 left: two books combined, or an edition added, take the number in a series and its label from one book.
// 60. From the review of 3.27.7: one book selected, its series taken off; the number stayed, and came back in the next series.
//
// Needs Chrome (CHROME=path, else the usual places): chrome.mjs serves the app and drives it.
import { start, seeding, log, until, check, sleep } from './chrome.mjs';
import { makeBackup } from '../../backup.js';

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
  ...['Details', 'Edition', 'Review', 'Button'].map((what) => book(`gone${what}`, `Gone ${what}`, [paper('e1'), ...(what === 'Edition' ? [paper('e2', { publisher: 'Second Press' })] : [])])),
  ...['Details', 'Edition', 'Review'].map((what) => book(`back${what}`, `Back ${what}`, [paper('e1'), ...(what === 'Edition' ? [paper('e2', { publisher: 'Second Press' })] : [])])),
  book('twin1', 'Twice Here', [paper('e1')]),
  book('twin2', 'Twice Here', [paper('e1', { format: 'ebook', lists: {} })]),
  book('label1', 'Label Here', [paper('e1')], { series: 'Hainish', seriesNumber: 6 }),
  book('label2', 'Label Here', [paper('e1', { format: 'ebook', lists: {} })], { series: 'Hainish', seriesNumber: 4.5, seriesLabel: '4/5' }),
  book('label3', 'Label Only', [paper('e1')], { series: 'Hainish', seriesLabel: 'special' }),
  book('only', 'Only One', [paper('e1')], { series: 'Hainish', seriesNumber: 4.5, seriesLabel: '4/5' }),
  book('hain', 'The Dispossessed', [paper('e1')], { series: 'Hainish', seriesNumber: 4 }),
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

  // 54.
  const settings = async (t, ...rows) => { await t.load(`${ORIGIN}/#/`); await t.click('#settingsBtn'); for (const row of rows) await t.click('#sheet button', row); };
  const forGood = async (id) => {
    await edit(b, id);
    await b.click('#sheet button[aria-label="Delete book"]');
    await stored(id, 'in the Trash', (y) => y.trashed);
    await settings(b, 'Trash');
    await b.click('button[aria-label="Delete for good"]');
    await b.click('.confirm-box button', 'Delete');
    await stored(id, 'deleted for good', (y) => !y);
  };
  const DELETED = 'This book was deleted for good meanwhile.';
  const stays = async (id) => {
    await sleep(300);
    check(!(await a.stored(id)), `[A] ${id} should stay deleted: ${JSON.stringify(await a.stored(id))}`);
    const gone = await a.eval(`!!(JSON.parse(localStorage.getItem('bookscan.syncGone') || '{}').book || {})['${id}'] && !!JSON.parse(localStorage.getItem('bookscan.syncDirty') || '{}')['${id}']`);
    check(gone, `[A] ${id} should still wait to be deleted on the server`);
  };
  const open = {
    goneDetails: async () => { await edit(a, 'goneDetails'); await set(a, 'title', 'Corrected'); },
    goneEdition: async () => { await page(a, 'goneEdition'); await a.click('#sheet .edition-row', 'Second Press'); await set(a, 'edtitle', 'Corrected'); },
    goneReview: async () => { await page(a, 'goneReview'); await a.click('#sheet button', 'Add review'); await a.type('#sheet textarea[name="text"]', 'Words'); },
  };
  for (const [id, form] of Object.entries(open)) {
    await form();
    await forGood(id);
    await a.click('#sheet button[type="submit"]');
    await until(`[A] ${id}: it says so in the form`, () => a.eval(`[...document.querySelectorAll('#sheet .sheet-actions .field-error')].some((x) => !x.hidden && x.innerText.includes('${DELETED}'))`));
    await stays(id);
  }
  await a.load(`${ORIGIN}/#/`);
  check(!/Corrected|Gone (Details|Edition|Review)/.test(await a.text()), '[A] reloaded, none is back');
  log('54. a book deleted for good stays so, whichever form is saved');

  // 55.
  await page(a, 'goneButton');
  await b.eval(`new Promise((ok) => { const q = indexedDB.open('bookscan'); q.onsuccess = () => { const tx = q.result.transaction('books', 'readwrite'); tx.objectStore('books').delete('goneButton'); tx.oncomplete = () => { q.result.close(); ok(); }; }; })`);
  await a.click('#sheet button', 'Start reading');
  await a.see(DELETED);
  await sleep(300);
  check(!(await a.stored('goneButton')), '[A] a button on its page doesn’t bring it back');
  check(!(await a.text()).includes('Started reading'), '[A] nor says it did');
  log('55. a button on the page of a deleted book says so too');

  // 56.
  const restore = async (t, kept) => {
    await settings(t, 'As a file', 'Restore');
    await t.eval(`(() => { const file = new File([${JSON.stringify(JSON.stringify(makeBackup({ books: [kept], lists: [], terms: [], app: 'test', made: at })))}], 'b.json', { type: 'application/json' });
      const to = new DataTransfer(); to.items.add(file); const input = document.querySelector('#sheet input[type="file"]'); input.files = to.files; input.dispatchEvent(new Event('change')); })()`);
    await until(`[${t.name}] the preview`, () => t.eval(`!!document.querySelector('#sheet .restore-sum')`));
    await t.eval(`document.querySelectorAll('#sheet .restore-page input[type="checkbox"]').forEach((x) => { if (!x.checked) x.click(); })`);
    await t.click('#sheet .restore-page .btn-primary', 'Restore');
  };
  await page(a, 'twin1');
  await a.click('#sheet .twin-actions button', 'Combine');
  await until('[A] combined', async () => !(await a.stored('twin1')) !== !(await a.stored('twin2')));
  await a.click('.toast button', 'Undo');
  await until('[A] two books again', async () => (await a.stored('twin1'))?.editions.length === 1 && (await a.stored('twin2'))?.editions.length === 1);
  const kept = await a.stored('twin1');
  await forGood('twin1');
  await restore(a, kept);
  await stored('twin1', 'restored', (y) => y?.title === 'Twice Here');
  log('56. Undo of Combine and a restore bring a book back');

  // 57.
  await edit(a, 'hain');
  await set(a, 'seriesNumber', '6');
  await edit(b, 'hain');
  await set(b, 'series', ' ');
  await save(b);
  await stored('hain', 'no series', (y) => !y.series);
  await save(a);
  await stored('hain', 'the series and its number', (y) => y.series === 'Hainish' && y.seriesNumber === 6);
  await edit(a, 'hain');
  await set(a, 'title', 'Dispossessed');
  await edit(b, 'hain');
  await set(b, 'series', ' ');
  await save(b);
  await save(a);
  await stored('hain', 'the title', (y) => y.title === 'Dispossessed');
  const h = await a.stored('hain');
  check(!h.series && h.seriesNumber == null && !h.seriesLabel, `[A] no series, no number: ${JSON.stringify(h)}`);
  log('57. a series and its number go together');

  // 58.
  for (const [id, form] of Object.entries({
    backDetails: async () => { await edit(a, 'backDetails'); await set(a, 'title', 'Corrected'); },
    backEdition: async () => { await page(a, 'backEdition'); await a.click('#sheet .edition-row', 'Second Press'); await set(a, 'edtitle', 'Corrected'); },
  })) {
    const was = { ...(await a.stored(id)), title: `Restored ${id}`, tags: ['restored'] };
    await form();
    await forGood(id);
    await restore(b, was);
    await stored(id, 'restored', (y) => y?.title === was.title);
    const now = JSON.stringify(await a.stored(id));
    for (let times = 0; times < 2; times += 1) {
      await a.click('#sheet button[type="submit"]');
      await until(`[A] ${id}: it says why`, () => a.eval(`[...document.querySelectorAll('#sheet .sheet-actions .field-error')].some((x) => !x.hidden && x.innerText.includes('brought back meanwhile'))`));
      await sleep(200);
      check(JSON.stringify(await a.stored(id)) === now, `[A] ${id} should be as restored: ${JSON.stringify(await a.stored(id))}`);
    }
  }
  // A review is written by the book's id: the words go on the book restored, and nothing else of the old one.
  const before = { ...(await a.stored('backReview')), title: 'Restored backReview', tags: ['restored'] };
  await page(a, 'backReview');
  await a.click('#sheet button', 'Add review');
  await a.type('#sheet textarea[name="text"]', 'Words typed');
  await forGood('backReview');
  await restore(b, before);
  await stored('backReview', 'restored', (y) => y?.title === before.title);
  await a.click('#sheet button[type="submit"]');
  await stored('backReview', 'the review on the book restored', (y) => y.synopsis === 'Words typed' && y.title === before.title && y.tags[0] === 'restored' && !y.trashed);
  // Left, and opened again: the book restored, which can be changed.
  await edit(a, 'backDetails');
  await set(a, 'title', 'Corrected');
  const was58 = { ...(await a.stored('backDetails')), title: 'Restored twice' };
  await forGood('backDetails');
  await restore(b, was58);
  await a.click('#sheet button[type="submit"]');
  await a.see('brought back meanwhile');
  await a.click('#sheet button[data-cancel]');
  await a.click('.discard-ask button', 'Throw away');
  await until('[A] the page of the book restored', () => a.eval(`document.querySelector('#sheet.open .book-page .sheet-title')?.textContent === 'Restored twice'`));
  await a.click('#sheet button', 'Edit details');
  await set(a, 'title', 'Corrected at last');
  await save(a);
  await stored('backDetails', 'the title', (y) => y.title === 'Corrected at last' && y.tags[0] === 'restored' && !y.trashed);
  await a.click('#sheet button[aria-label="Close"]');
  // Of the shelf alone: the page still has its title while it slides shut.
  const onShelf = () => a.eval(`[...document.querySelectorAll('#library .book-title')].filter((x) => x.textContent === 'Corrected at last').length`);
  await until('[A] the book on the shelf', async () => (await onShelf()) > 0);
  await sleep(400);
  check((await onShelf()) === 1, '[A] it is on the shelf once');
  log('58. a form from before a deletion never writes the book restored since');

  // 59. With other numbers they aren't suggested: through "Combine with another book…".
  await edit(a, 'label1');
  await a.click('#sheet .form-combine .link-btn', 'Combine with another book');
  await a.type('#sheet input[type="search"]', 'Label Here');
  await a.click('#sheet .cand', 'Label Here');
  await until('[A] combined', async () => !(await a.stored('label2')));
  await stored('label1', 'its two editions', (y) => y.editions.length === 2);
  const one = await a.stored('label1');
  check(one.seriesNumber === 6 && !one.seriesLabel, `[A] number and label of one book: ${JSON.stringify([one.seriesNumber, one.seriesLabel])}`);
  // A book found, handed over by a public library, that is another edition of one here.
  await a.eval(`localStorage.setItem('bookscan.handover', JSON.stringify({ at: Date.now(), book: { title: 'Label Only', author: 'Al Tester', series: 'Hainish', seriesNumber: 6, publisher: 'Found Press' } }))`);
  await a.load(`${ORIGIN}/#/`);
  await until('[A] the book found', () => a.eval(`!!document.querySelector('#sheet .proposal')`));
  if (await a.eval(`!document.querySelector('.proposal input').checked`)) await a.click('.proposal input');
  await a.click('.describe-format .chip', 'Audiobook');
  await a.see('Another edition of “Label Only” on your shelf');
  await a.click('.proposals > .btn-primary', 'Add 1 book');
  await stored('label3', 'another edition', (y) => y.editions.length === 2);
  const three = await a.stored('label3');
  check(three.seriesNumber == null && three.seriesLabel === 'special', `[A] the book keeps its label: ${JSON.stringify([three.seriesNumber, three.seriesLabel])}`);
  log('59. two books made one: the number in the series and its label are one book’s');

  // 60.
  const inSeries = async (name) => {
    await a.load(`${ORIGIN}/#/`);
    await a.click('#pickBtn');
    await a.click('#library [data-id="only"]');
    await a.click('#pickBar .btn-primary');
    await until('[A] the sheet for the selection', () => a.eval(`!!document.querySelector('#sheet.open input[list="bulkSeries"]')`));
    if (name) await a.type('#sheet input[list="bulkSeries"]', name, { replace: true });
    else await a.eval(`document.querySelector('#sheet input[list="bulkSeries"]').closest('.bulk-text').querySelector('.bulk-clear').click()`);
    await a.click('#sheet .bulk button[type="submit"]');
    await stored('only', `the series ${name}`, (y) => (y.series || '') === name);
    return a.stored('only');
  };
  const off = await inSeries('');
  check(off.seriesNumber == null && !off.seriesLabel, `[A] no number of no series: ${JSON.stringify([off.seriesNumber, off.seriesLabel])}`);
  const next = await inSeries('Next Series');
  check(next.seriesNumber == null && !next.seriesLabel, `[A] the next series starts without: ${JSON.stringify([next.seriesNumber, next.seriesLabel])}`);
  log('60. one book selected: its series taken off takes the number along');

  for (const t of tabs) check(!t.errors.length, `[${t.name}] page errors: ${t.errors.join(' | ')}`);
  console.log('ok: and what a form didn’t touch stays');
  await finish();
} catch (err) {
  await finish(err);
}
