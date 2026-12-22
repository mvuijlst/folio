// What the outside review of 3.18.0 found, in a real browser, signed out (review of 3.18.0, 5):
// the scenarios that only a page with its storage, two tabs and the browser's history can show.
//
//   node tests/e2e/regressions.mjs
//
// 1. The second way to choose the edition being read (Editions → an edition → I'm reading this
//    one) changes the read too, and Mark as read records that edition (2.3).
// 2. A review being edited in one tab while another marks the book as read: saved, it keeps the
//    day the read ended and is no longer a draft (2.1).
// 3. A save the device's storage refuses says so, not "Progress saved"; what is shown and what
//    waits to sync are as stored, and a reload shows the same (2.2).
// 4. Back from Type the ISBN leaves no empty scanner behind (2.4).
// (5–9 below; 10: an audiobook's lengths in English, and the time left typed as h:mm.)
// (20 and on: regressions-2.mjs, which runs beside this one.)
// (18–19: Needs attention’s page for series; what the scanner says you have.)
// (15–17: the start day corrected and taken off, focus in sheets, another edition by hand.)
//
// Needs Chrome (CHROME=path, else the usual places): chrome.mjs serves the app and drives it.
import { start, seeding, log, sleep, until, check } from './chrome.mjs';


const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const at = '2026-12-10T08:00:00.000Z';
const { ORIGIN, tab, tabs, finish } = await start('folio-regress-', { ms: 120000 });
const BOOKS = [
  { id: 'two-eds', v: 2, title: 'Two Editions', author: 'Ada Tester', added: '2026-12-01T10:00:00.000Z', main: 'blue', lists: {}, modified: at,
    editions: [{ id: 'blue', format: 'paper', publisher: 'Blue Press', pages: 342, added: '2026-12-01T10:00:00.000Z' },
      { id: 'green', format: 'paper', publisher: 'Green Press', pages: 540, added: '2026-12-02T10:00:00.000Z' }],
    reads: [{ id: 'open', ed: 'blue', state: 'reading', started: '2026-12-10', date: '', listed: { at }, progress: { pagesRead: 91 },
      review: { text: 'DraftXYZ', rating: 6, draft: true } }] },
  { id: 'progress', v: 2, title: 'Progress Book', author: 'Bea Tester', added: '2026-12-03T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Plain Press', pages: 342, added: '2026-12-03T10:00:00.000Z' }],
    reads: [{ id: 'going', ed: 'e1', state: 'reading', started: '2026-12-10', date: '', listed: { at }, progress: { pagesRead: 91 } }] },
  // Read twice, with a book finished between: Around this date (3.19.0).
  { id: 'reread', v: 2, title: 'Twice Read', author: 'Cy Tester', added: '2013-05-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Again Press', pages: 200, added: '2013-05-01T10:00:00.000Z' }],
    reads: [{ id: 'first', ed: 'e1', state: 'finished', date: '2013-05-10', review: { text: 'Good the first time.', rating: 7 } },
      { id: 'second', ed: 'e1', state: 'finished', date: '2024-02-01', review: { text: 'Better again.', rating: 8 } }] },
  { id: 'between', v: 2, title: 'Read Alongside', author: 'Di Tester', added: '2013-05-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Side Press', pages: 150, added: '2013-05-01T10:00:00.000Z' }],
    reads: [{ id: 'side', ed: 'e1', state: 'finished', date: '2013-05-12' }] },
  // Review of 3.19.0: an edition switched while the review is open elsewhere (6), a book in the
  // Trash whose deletion the storage refuses (7), a read begun and ended on one day (8).
  { id: 'switch', v: 2, title: 'Switched Edition', author: 'Ed Tester', added: '2026-12-01T10:00:00.000Z', main: 'red', lists: {}, modified: at,
    editions: [{ id: 'red', format: 'paper', publisher: 'Red Press', pages: 300, added: '2026-12-01T10:00:00.000Z' },
      { id: 'grey', format: 'paper', publisher: 'Grey Press', pages: 320, added: '2026-12-02T10:00:00.000Z' }],
    reads: [{ id: 'sw', ed: 'red', state: 'reading', started: '2026-12-10', date: '', listed: { at },
      review: { text: 'BeganHere', rating: 5, draft: true } }] },
  { id: 'planned', v: 2, title: 'Planned Book', author: 'Jo Tester', originalTitle: 'Het Voornemen', tags: ['small-dragons'], categories: ['fantasy'], added: '2026-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Later Press', pages: 210, added: '2026-12-01T10:00:00.000Z' }],
    reads: [{ id: 'pl', ed: 'e1', state: 'planned', date: '', listed: { at } }] },
  { id: 'binned', v: 2, title: 'Binned Book', author: 'Fay Tester', added: '2026-12-01T10:00:00.000Z', lists: {}, modified: at, trashed: '2026-12-15T10:00:00.000Z',
    editions: [{ id: 'e1', format: 'paper', publisher: 'Bin Press', pages: 100, added: '2026-12-01T10:00:00.000Z' }], reads: [] },
  { id: 'oneday', v: 2, title: 'One Day Book', author: 'Gil Tester', added: '2023-04-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Day Press', pages: 90, added: '2023-04-01T10:00:00.000Z' }],
    reads: [{ id: 'od', ed: 'e1', state: 'finished', started: '2023-04-04', date: '2023-04-04', review: { text: 'Quick.', rating: 6 } }] },
  { id: 'spanned', v: 2, title: 'Spanned Book', author: 'Hal Tester', added: '2023-02-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Span Press', pages: 400, added: '2023-02-01T10:00:00.000Z' }],
    reads: [{ id: 'sp', ed: 'e1', state: 'finished', started: '2023-02-20', date: '2023-04-04', review: { text: 'Long.', rating: 7 } }] },
  // Five marked as read on one day, and one on a day of its own: hollow dots and a solid one; a
  // comic and a short book on the same day stay solid and don't count toward it (9).
  ...[1, 2, 3, 4, 5].map((n) => ({ id: `bulk${n}`, v: 2, title: `Caught Up ${n}`, author: 'Ike Tester', added: '2011-12-24T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Log Press', pages: 300, added: '2011-12-24T10:00:00.000Z' }],
    reads: [{ id: 'b', ed: 'e1', state: 'finished', date: '2011-12-24' }] })),
  ...[['quickcomic', 'Quick Comic', ['comic'], 48], ['quickshort', 'Quick Short', [], 120]].map(([id, title, categories, pages]) => ({
    id, v: 2, title, author: 'Kim Tester', categories, added: '2011-12-24T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Thin Press', pages, added: '2011-12-24T10:00:00.000Z' }],
    reads: [{ id: 'q', ed: 'e1', state: 'finished', date: '2011-12-24' }] })),
  { id: 'ownday', v: 2, title: 'Own Day', author: 'Jo Tester', added: '2011-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Day Press', pages: 100, added: '2011-12-01T10:00:00.000Z' }],
    reads: [{ id: 'o', ed: 'e1', state: 'finished', date: '2011-12-10' }] },
  // Being read, its start day taken from the day it went on Reading: wrong (15); another edition by hand (17).
  { id: 'begun', v: 2, title: 'Begun Book', author: 'Mo Tester', added: '2026-12-01T10:00:00.000Z', main: 'e1', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', language: 'en', isbn: '9780000000002', publisher: 'First Press', date: '1998', pages: 210, added: '2026-12-01T10:00:00.000Z' }],
    reads: [{ id: 'bg', ed: 'e1', state: 'reading', started: '2026-12-10', date: '', listed: { at } }] },
  // An audiobook under way, its lengths kept as the booklog has them (10).
  { id: 'heard', v: 2, title: 'Heard Book', author: 'Lou Tester', added: '2026-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'audiobook', publisher: 'Ear Press', duration: '20u 27m', added: '2026-12-01T10:00:00.000Z' }],
    reads: [{ id: 'h', ed: 'e1', state: 'reading', started: '2026-12-10', date: '', listed: { at }, progress: { durationLeft: '16u 35m' } }] },
  // Series with a number held twice, a book without one, and a name written two ways (18); a book
  // only on To read, and one with a copy on a list and one that is gone (19).
  ...[['wit1', "In 't Wit", 1], ['wit2', "In 't Wit", 2], ['wit3', 'In ’t Wit', 3], ['sp1', 'Spawning', 10], ['sp2', 'Spawning', 10], ['sp3', 'Spawning', null]].map(([id, series, seriesNumber]) => ({
    id, v: 2, title: `Volume ${id}`, author: 'Nel Tester', series, seriesNumber, added: '2012-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', publisher: 'Row Press', pages: 60, added: '2012-12-01T10:00:00.000Z' }], reads: [] })),
  { id: 'wish', v: 2, title: 'Wished For', author: 'Oz Tester', added: '2012-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', isbn: '9780306406157', publisher: 'Wish Press', pages: 60, added: '2012-12-01T10:00:00.000Z' }],
    reads: [{ id: 'w', ed: 'e1', state: 'planned', date: '', listed: { at } }] },
  { id: 'had', v: 2, title: 'Had Before', author: 'Pat Tester', added: '2012-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', isbn: '9780261103573', publisher: 'Had Press', pages: 60, added: '2012-12-01T10:00:00.000Z', have: 'gone' },
      { id: 'e2', format: 'ebook', publisher: 'Had Press', added: '2012-12-01T10:00:00.000Z' },
      { id: 'e3', format: 'paper', publisher: 'Had Press', added: '2012-12-01T10:00:00.000Z', have: 'go', lists: { lent: { at, note: 'Jan' } } }], reads: [] },
];

try {
  const a = await tab('A');
  await a.load(`${ORIGIN}/`);
  await a.eval(seeding({ bookscan: BOOKS }));
  await a.eval(`localStorage.setItem('bookscan.lang', '"en"')`);
  await a.load(`${ORIGIN}/#/?book=two-eds`);
  await a.see('Blue Press');
  log('A: the books on the shelf, one open');

  // 1. Editions → Green Press → I'm reading this one: the read is of Green Press too.
  await a.click('.edition-row', 'Green Press');
  await a.click('button', 'I’m reading this one');
  await until('[A] the read to be of Green Press', async () => {
    const b = await a.stored('two-eds');
    return b.main === 'green' && b.reads.find((r) => r.id === 'open')?.ed === 'green';
  });
  log('1. the edition form changed the read going on, not only the book');

  // 2. B edits the review begun; meanwhile A marks the book as read; B saves.
  const b = await tab('B');
  await b.load(`${ORIGIN}/#/?book=two-eds`);
  await b.click('button[aria-label="Edit review"]');
  await b.type('textarea[name="text"]', ' NEWWORDS');
  await a.see('Mark as read');
  await a.click('button', 'Mark as read');
  await until('[A] the read to be finished', async () => {
    const read = (await a.stored('two-eds')).reads.find((r) => r.id === 'open');
    return read?.state === 'finished' && read.date;
  });
  const ended = (await a.stored('two-eds')).reads.find((r) => r.id === 'open');
  check(ended.ed === 'green', `[A] Mark as read should record Green Press, recorded ${ended.ed}`);
  await sleep(500);
  await b.click('button[type="submit"]', 'Save');
  await b.see('marked as read meanwhile');
  const after = (await b.stored('two-eds')).reads.find((r) => r.id === 'open');
  check(after.state === 'finished', `[B] the read should stay finished, is ${after.state}`);
  check(after.date === ended.date && after.date === today(), `[B] the read should keep the day it ended (${ended.date}), has “${after.date}”`);
  check(after.review?.text?.includes('NEWWORDS') && after.review.text.includes('DraftXYZ'), `[B] the words typed should be saved: “${after.review?.text}”`);
  check(!after.review.draft, '[B] a review of a finished read is no draft');
  check(after.ed === 'green', `[B] the read stays of Green Press, is ${after.ed}`);
  log('2. a review saved after another tab marked the book as read kept its day, and is finished');

  // 3. The storage refuses the next write of Progress Book: the progress isn't said to be saved.
  await b.load(`${ORIGIN}/#/?book=progress`);
  await b.see('Plain Press');
  await b.eval(`(() => {
    const put = IDBObjectStore.prototype.put;
    let fail = true;
    IDBObjectStore.prototype.put = function (value, ...rest) {
      const req = put.call(this, value, ...rest);
      // The transaction aborted, as when the device's storage gives up (quota, eviction).
      if (fail && value && value.id === 'progress') { fail = false; this.transaction.abort(); }
      return req;
    };
  })()`);
  const dirtyBefore = await b.eval(`JSON.parse(localStorage.getItem('bookscan.syncDirty') || '{}').progress || null`);
  await b.type('input[name="page"]', '170', { replace: true });
  await b.click('.progress-form button[type="submit"]', 'Save');
  await b.see('Could not save to this device’s storage');
  await sleep(400);
  check(!(await b.text()).includes('Progress saved'), '[B] a refused save must not say “Progress saved”');
  check((await b.stored('progress')).reads[0].progress.pagesRead === 91, '[B] storage should still hold page 91');
  check((await b.eval(`JSON.parse(localStorage.getItem('bookscan.syncDirty') || '{}').progress || null`)) === dirtyBefore, '[B] nothing should wait to sync that was not stored');
  check((await b.eval(`[...document.querySelectorAll('.book-row, .row, button')].some((x) => /Progress Book/.test(x.innerText) && /27% read/.test(x.innerText))`)), '[B] the shelf should show the progress as stored (27%)');
  await b.load();
  check(b.dialogs.includes('beforeunload'), '[B] the page typed in but not saved should ask before it is left');
  await b.see('27% read');
  log('3. a refused save said so; memory, storage and what waits to sync all say page 91');

  // 4. Type the ISBN, then Back: no empty scanner behind.
  await a.load(`${ORIGIN}/#/`);
  const hashBefore = await a.eval('location.hash');
  await a.click('button', 'Add a book');
  await a.click('.way', 'Type the ISBN');
  await until('[A] the ISBN field', () => a.eval(`!!document.querySelector('input[name="isbn"]')`));
  check(await a.eval(`!document.getElementById('scanner').hidden`), '[A] the scanner should be under the ISBN sheet');
  await a.key('Escape');
  await until('[A] the scanner to close with the sheet', () => a.eval(`document.getElementById('scanner').hidden && !document.querySelector('#sheet.open')`));
  await sleep(500);
  check(await a.eval(`document.getElementById('scanner').hidden`), '[A] the scanner came back');
  check((await a.eval('location.hash')) === hashBefore && (await a.eval('location.origin')) === ORIGIN, '[A] Back went further than the scanner');
  log('4. Back from Type the ISBN went back to the shelf');

  // 5. Around this date: from the earlier of two reads into the journal at it, to the calendar
  // on its month, and Back to the book's page as it was.
  await a.load(`${ORIGIN}/#/?book=reread`);
  await a.see('Good the first time.');
  check((await a.eval(`document.querySelectorAll('.read-around').length`)) === 2, '[A] each read should have its own Around this date');
  await a.eval(`[...document.querySelectorAll('.review')].find((r) => r.innerText.includes('Good the first time.')).querySelector('.read-around').click()`);
  await until('[A] the journal at the 2013 read', () => a.eval(`(() => {
    const row = document.querySelector('.journal-event.opened-at');
    if (!row || !row.classList.contains('lit-now')) return false;
    const r = row.getBoundingClientRect();
    return row.innerText.includes('Twice Read') && row.closest('.journal-month').innerText.includes('2013') && r.top >= 0 && r.bottom <= innerHeight;
  })()`));
  check(!(await a.eval(`!!document.querySelector('#sheet.open')`)), '[A] the book page should have closed');
  check(await a.eval(`document.querySelector('.journal-event.opened-at').closest('.journal-month').innerText.includes('Read Alongside')`), '[A] the book read that month should be beside it');
  await a.click('.journal-to-calendar', 'In the calendar');
  await until('[A] the calendar on May 2013', () => a.eval(`!!document.querySelector('.journal') && document.body.innerText.includes('2013') && document.body.innerText.includes('Twice Read') && !document.querySelector('.journal-event')`));
  await a.eval('history.back()');
  await until('[A] Back to the book page', () => a.eval(`document.querySelector('#sheet.open .sheet-title')?.textContent === 'Twice Read'`));
  check(!(await a.eval('location.hash')).includes('at='), '[A] Back should leave the journal address');
  log('5. Around this date opened the journal at the read, the calendar from there, and Back the book again');

  // 6. B edits the review begun; A switches the edition, then marks the book as read; B saves:
  // the read keeps the edition A chose, its day, and B's words (review of 3.19.0, 4.1).
  await b.load(`${ORIGIN}/#/?book=switch`);
  await b.click('button[aria-label="Edit review"]');
  await b.type('textarea[name="text"]', ' MOREWORDS');
  await a.load(`${ORIGIN}/#/?book=switch`);
  await a.click('.edition-row', 'Grey Press');
  await a.click('button', 'I’m reading this one');
  await until('[A] the read to be of Grey Press', async () => (await a.stored('switch')).reads.find((r) => r.id === 'sw')?.ed === 'grey');
  await a.see('Mark as read');
  await a.click('button', 'Mark as read');
  await until('[A] the read to be finished', async () => (await a.stored('switch')).reads.find((r) => r.id === 'sw')?.state === 'finished');
  await sleep(500);
  await b.click('button[type="submit"]', 'Save');
  await b.see('marked as read meanwhile');
  const sw = (await b.stored('switch')).reads.find((r) => r.id === 'sw');
  check(sw.ed === 'grey', `[B] the read should stay of Grey Press, is ${sw.ed}`);
  check(sw.state === 'finished' && sw.date === today(), `[B] the read should stay finished on ${today()}, is ${sw.state} ${sw.date}`);
  check(sw.review?.text?.includes('MOREWORDS') && sw.review.rating === 5, `[B] B's words and the rating should be saved: ${JSON.stringify(sw.review)}`);
  log('6. a review saved after another tab switched the edition and marked it as read kept that edition');

  // 7. Delete for good, refused by the storage: not said to be done, still in the Trash and on the
  // device, and nothing waits to be deleted on the server (review of 3.19.0, 4.2).
  await a.load(`${ORIGIN}/#/`);
  await a.eval(`(() => {
    const del = IDBObjectStore.prototype.delete;
    let fail = true;
    IDBObjectStore.prototype.delete = function (key, ...rest) {
      const req = del.call(this, key, ...rest);
      if (fail && key === 'binned') { fail = false; this.transaction.abort(); }
      return req;
    };
  })()`);
  await a.click('#settingsBtn');
  await a.click('.nav-row .list-name', 'Trash');
  await a.see('Binned Book');
  await a.click('button[aria-label="Delete for good"]');
  await a.click('.confirm-box button', 'Delete');
  await a.see('Could not save to this device’s storage');
  await sleep(400);
  check(!(await a.text()).includes('Deleted for good'), '[A] a refused deletion must not say “Deleted for good”');
  check(await a.eval(`!!document.querySelector('.trash-page') && document.querySelector('.trash-page').innerText.includes('Binned Book')`), '[A] the book should still be in the Trash');
  check(!!(await a.stored('binned')), '[A] the device should still hold the book');
  const marks = await a.eval(`({ dirty: JSON.parse(localStorage.getItem('bookscan.syncDirty') || '{}').binned || null, gone: (JSON.parse(localStorage.getItem('bookscan.syncGone') || '{}').book || {}).binned || null })`);
  check(!marks.dirty && !marks.gone, `[A] nothing should wait to be deleted on the server: ${JSON.stringify(marks)}`);
  log('7. a refused Delete for good said so and left the book in the Trash, with nothing to sync');

  // 8. The journal set to Started, opened at the day a read ended: that day, lit, with Everything;
  // then choosing Started again is kept (review of 3.19.0, 2).
  await a.eval(`localStorage.setItem('bookscan.journalKind', '"started"')`);
  await a.load(`${ORIGIN}/#/?at=spanned%7Csp%7C2023-04-04`);
  await until('[A] the journal at 4 April 2023', () => a.eval(`(() => {
    const row = document.querySelector('.journal-event.opened-at');
    return !!row && row.classList.contains('finished') && row.innerText.includes('Spanned Book') && row.closest('.journal-month').innerText.toLowerCase().includes('april 2023');
  })()`));
  check(await a.eval(`[...document.querySelectorAll('.seg button[aria-pressed="true"]')].some((b) => b.innerText === 'Everything')`), '[A] arriving should show Everything');
  await a.click('.seg button', 'Started');
  await sleep(300);
  check(await a.eval(`[...document.querySelectorAll('.seg button[aria-pressed="true"]')].some((b) => b.innerText === 'Started') && ![...document.querySelectorAll('.journal-event')].some((e) => !e.classList.contains('started'))`), '[A] Started chosen afterwards should stay chosen and show only starts');
  check(!(await a.eval('location.hash')).includes('at='), '[A] the address should no longer name the read');
  // A read begun and ended on 4 April: one entry in On this date that day.
  await a.eval(`localStorage.setItem('bookscan.journalKind', '"all"')`);
  await a.load(`${ORIGIN}/#/?at=oneday%7Cod%7C2023-04-04`);
  await until('[A] the journal at One Day Book', () => a.eval(`!!document.querySelector('.journal-event.opened-at')`));
  log('8. a journal set to Started went to the day the address named; Started chosen afterwards stayed');

  // 9. The calendar on December 2011: the five reads of a day with five or more are hollow dots
  // that say why, the read on a day of its own a solid one; narrowed by a search to one of the
  // five, it stays hollow (the count is the whole shelf's).
  await a.load(`${ORIGIN}/#/?at=bulk1%7Cb%7C2011-12-24`);
  await a.click('.journal-to-calendar', 'In the calendar');
  await until('[A] the calendar on December 2011', () => a.eval(`document.querySelectorAll('.cal-period.mark').length === 8`));
  check((await a.eval(`document.querySelectorAll('.cal-period.mark.logged').length`)) === 5, '[A] the five of 24 December should be hollow');
  check(await a.eval(`[...document.querySelectorAll('.cal-period.mark:not(.logged)')].map((d) => d.title.split(' · ')[0]).sort().join('|') === 'Own Day|Quick Comic|Quick Short'`), '[A] the read on a day of its own, the comic and the short book should stay solid');
  check(await a.eval(`document.querySelector('.cal-key').innerText.includes('Possibly logged afterwards') && document.querySelector('.cal-key').innerText.includes('(5)')`), '[A] the legend should name the hollow dots');
  check(await a.eval(`document.querySelector('.cal-detail').innerText.includes('On this day 5 books were marked as read')`), '[A] the month list should say why');
  await a.eval(`(() => { const s = document.getElementById('search'); s.value = 'Caught Up 3'; s.dispatchEvent(new Event('input')); })()`);
  await until('[A] one dot left', () => a.eval(`document.querySelectorAll('.cal-period.mark').length === 1`));
  check(await a.eval(`document.querySelector('.cal-period.mark').classList.contains('logged')`), '[A] narrowed to one, it should stay hollow');
  log('9. the calendar drew the reads of a day of five or more hollow, said why, and kept them hollow under a search');

  // 10. An audiobook in English: its lengths said in hours (h), kept as the booklog has them (u);
  // the time left can be typed as 10:05 too.
  await a.load(`${ORIGIN}/#/?book=heard`);
  await a.see('Audiobook · 20h 27m');
  check((await a.eval(`document.querySelector('input[name="left"]').value`)) === '16h 35m', '[A] the time left should be said as 16h 35m');
  await a.type('input[name="left"]', '10:05', { replace: true });
  check((await a.eval(`document.querySelector('input[name="percent"]').value`)) === '51', '[A] 10:05 left of 20h 27m should follow as 51%');
  await a.click('.progress-form button[type="submit"]', 'Save');
  await until('[A] the time left stored', async () => (await a.stored('heard')).reads[0].progress?.durationLeft === '10u 5m');
  check((await a.stored('heard')).editions[0].duration === '20u 27m', '[A] the length should stay kept as 20u 27m');
  await until('[A] the time left shown as 10h 5m', () => a.eval(`document.querySelector('input[name="left"]')?.value === '10h 5m'`));
  log('10. an audiobook said its length and time left in hours, took 10:05, and kept them as the booklog does');

  // 11. Undo of an edition added, and of one put in the Trash: the page shows the book as it is again.
  const editions = () => a.eval(`document.querySelectorAll('#sheet .edition-row').length`);
  await a.load(`${ORIGIN}/#/?book=switch`);
  await a.see('Red Press');
  const had = await editions();
  check(had === 2, `[A] Switched Edition should show two editions, shows ${had}`);
  await a.click('.editions .link-btn', 'Add another edition');
  await a.click('.way', 'Fill it in by hand');
  await until('[A] the form of the new edition', () => a.eval(`!!document.querySelector('#sheet form input[name="publisher"]')`));
  await a.type('#sheet input[name="publisher"]', 'Third Press');
  if (await a.eval(`!document.querySelector('#sheet .language-select')?.value`)) await a.eval(`(() => { const s = document.querySelector('#sheet .language-select'); if (s) { s.value = 'en'; s.dispatchEvent(new Event('change', { bubbles: true })); } else [...document.querySelectorAll('#sheet .chip')].find((c) => c.textContent === 'English').click(); })()`);
  await a.click('#sheet button[type="submit"]', 'Add');
  await until('[A] three editions', async () => (await editions()) === 3);
  await a.click('#toast button', 'Undo');
  await until('[A] two editions again on the page, after Undo', async () => (await editions()) === 2);
  check((await a.stored('switch')).editions.length === 2, '[A] two editions should be stored after Undo');
  log('11. Undo of an edition added took it off the open page too');

  // 12. A book dropped that the storage refuses to write: not said to be dropped, and still there.
  await a.load(`${ORIGIN}/#/?book=planned`);
  await a.see('Later Press');
  await a.click('.book-actions .btn-danger', 'Drop');
  await a.see('Drop this book?');
  await a.eval(`(() => {
    const put = IDBObjectStore.prototype.put;
    let fail = true;
    IDBObjectStore.prototype.put = function (value, ...rest) {
      const req = put.call(this, value, ...rest);
      if (fail && value && value.id === 'planned') { fail = false; this.transaction.abort(); }
      return req;
    };
    window.saidDropped = false;
    new MutationObserver(() => { if (document.getElementById('toast').textContent.includes('Book dropped')) window.saidDropped = true; }).observe(document.body, { childList: true, subtree: true, characterData: true });
  })()`);
  await a.click('#sheet .sheet-actions .btn-primary', 'Drop');
  await a.see('Could not save to this device’s storage');
  await sleep(300);
  check(!(await a.eval('window.saidDropped')), '[A] a refused drop must not say “Book dropped”');
  check(!(await a.stored('planned')).trashed, '[A] the book should still be on the shelf');
  log('12. a book the storage refused to drop was not said to be dropped');

  // 13. Settings → About → Release notes and Back twice: no step of the history left behind.
  const head = () => a.eval(`document.querySelector('#sheet.open .sheet-title')?.textContent || ''`);
  await a.load(`${ORIGIN}/#/`);
  await a.click('#settingsBtn');
  await until('[A] Settings', async () => (await head()) === 'Settings');
  await a.click('.nav-row .list-name', 'About');
  await until('[A] About', async () => (await head()) === 'About');
  await a.click('.nav-row .list-name', 'Release notes');
  await until('[A] the release notes', () => a.eval(`document.querySelectorAll('.release-notes .release').length > 3`));
  await a.click('.page-back');
  await until('[A] About again', async () => (await head()) === 'About');
  await sleep(200);
  await a.eval('history.back()');
  await until('[A] one step back from About to be Settings', async () => (await head()) === 'Settings', 3000);
  log('13. the release notes left no step behind in the history');

  // 14. The search: words in any order, why a book was found, a tag as a place, what the whole
  // shelf has when a place has nothing, and "/" for the cursor.
  const search = async (q) => { await a.eval(`(() => { const s = document.getElementById('search'); s.value = ${JSON.stringify(q)}; s.dispatchEvent(new Event('input')); })()`); };
  const rows = () => a.eval(`[...document.querySelectorAll('#library .book')].map((e) => [e.querySelector('.book-title').textContent, e.querySelector('.book-meta').textContent])`);
  const finds = async (q, title, reason) => {
    await search(q);
    // The rows are drawn a moment after the last key: the row of the search before may still be there.
    const right = (meta) => (reason ? meta.startsWith(`${reason} · `) : !/tag:|review|original|category/.test(meta));
    await until(`[A] “${q}” to find ${title} alone, ${reason ? `saying “${reason}”` : 'with no reason'}`, async () => { const all = await rows(); return all.length === 1 && all[0][0] === title && right(all[0][1]); });
  };
  await a.eval(`localStorage.setItem('bookscan.view', '"list"')`);
  await a.load(`${ORIGIN}/#/`);
  await until('[A] the shelf', async () => (await rows()).length > 5);
  await finds('tester planned', 'Planned Book', '');
  await finds('dragons tester', 'Planned Book', 'tag: small dragons');
  await finds('voornemen', 'Planned Book', 'original title: Het Voornemen');
  await finds('fantasy', 'Planned Book', 'category: fantasy');
  await finds('"good the first"', 'Twice Read', 'in a review');
  check((await a.eval(`document.getElementById('foundSaid').textContent`)) === '1 found' && (await a.eval(`document.querySelector('#activeFilters .found').innerText`)) === '1 found', '[A] it should say how many were found');
  await a.load(`${ORIGIN}/#/?book=planned`);
  await a.click('.page-about .author-link', 'small dragons');
  await until('[A] the tag as a place', async () => (await a.eval('location.hash')) === '#/tag/small-dragons' && (await rows()).length === 1);
  check((await a.eval(`document.querySelector('.series-head h2').textContent`)) === 'small dragons', '[A] the place should be called by its tag');
  await a.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true, cancelable: true }))`);
  check(await a.eval(`document.activeElement?.id === 'search'`), '[A] / should put the cursor in the search, in a place with one book too');
  await search('twice');
  await until('[A] nothing here, one on the whole shelf', () => a.eval(`document.querySelector('.no-results button')?.textContent === '1 in All books'`));
  await a.click('.no-results button', '1 in All books');
  await until('[A] the book, on the whole shelf', async () => !(await a.eval('location.hash')).includes('tag') && (await rows()).length === 1);
  check((await a.eval(`document.getElementById('search').value`)) === 'twice', '[A] the search should have come along');
  await a.eval('history.back()');
  await until('[A] Back at the tag, with the search', async () => (await a.eval('location.hash')) === '#/tag/small-dragons' && (await a.eval(`document.getElementById('search').value`)) === 'twice');
  // A tag given another name: found by it at once, though no book changed.
  await search('dragons');
  await until('[A] nothing by that name yet looked up', () => a.eval(`!!document.querySelector('.no-results button')`));
  await a.click('#settingsBtn');
  await a.click('.nav-row .list-name', 'Words');
  await until('[A] Words', async () => (await head()) === 'Words');
  await a.click('.nav-row .list-name', 'Tags');
  await until('[A] Tags', async () => (await head()) === 'Tags');
  await a.click('#sheet button.list-name', 'small dragons');
  await a.type('#sheet input[name="en"]', 'wyrmlings');
  await a.click('#sheet button[type="submit"]', 'Save');
  await until('[A] Tags again', async () => (await head()) === 'Tags');
  await a.click('#sheet.open .icon-btn[aria-label="Close"]');   // not loaded again: that would fold every book anew
  await until('[A] Settings closed', () => a.eval(`!document.querySelector('#sheet.open')`));
  await finds('wyrmlings', 'Planned Book', 'tag: wyrmlings');
  log('14. the search found words in any order and said why; a tag opened as a place; nothing found there led to the whole shelf and back');

  // 15. The day a read started: taken off (and so after a reload), and given while marking as read,
  // never after the day it was read; what is wrong is said where it is seen.
  const setDate = (name, value) => a.eval(`(() => { const i = document.querySelector('#sheet input[name="${name}"]'); i.value = '${value}'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const valueOf = (name) => a.eval(`document.querySelector('#sheet input[name="${name}"]')?.value ?? null`);
  const onScreen = (selector) => a.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el || el.hidden || !el.textContent) return false;
    const r = el.getBoundingClientRect(), at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!at && (at === el || el.contains(at));
  })()`);
  const bg = async () => (await a.stored('begun')).reads.find((r) => r.id === 'bg');
  await a.load(`${ORIGIN}/#/?book=begun`);
  await a.see('Reading since');
  await a.click('.section-links .link-btn', 'Add review');
  await until('[A] the form with the day it started', async () => (await valueOf('started')) === '2026-12-10');
  check((await valueOf('date')) === null, '[A] a book being read has no reading date to fill in');
  await a.click('#sheet .date-swap', 'Not known');
  await a.click('#sheet button[type="submit"]', 'Save');
  await until('[A] the start day off the read', async () => { const r = await bg(); return !r.started && r.listed.started === ''; });
  check(!(await bg()).review, '[A] a start day alone makes no review');
  await a.load(`${ORIGIN}/#/?book=begun`);
  await a.see('Mark as read');
  check(!(await a.text()).includes('Reading since'), '[A] after a reload the start day should still be off');
  await a.click('button', 'Mark as read');
  await until('[A] Finished it', async () => (await valueOf('date')) === today());
  check((await valueOf('started')) === '', '[A] Mark as read should know no start day');
  await setDate('date', '2026-12-05');
  await setDate('started', '2026-12-06');
  await a.click('#sheet button[type="submit"]', 'Save');
  await until('[A] why it isn’t saved, on screen', () => onScreen('#sheet .sheet-actions .field-error'));
  check((await bg()).state === 'reading', '[A] a start day after the end must not be saved');
  await setDate('started', '2026-12-01');
  await a.click('#sheet button[type="submit"]', 'Save');
  await until('[A] read, from the day given', async () => { const r = (await a.stored('begun')).reads[0]; return r.state === 'finished' && r.started === '2026-12-01' && r.date === '2026-12-05'; });
  // On a read that ended, by its pencil: corrected.
  await a.load(`${ORIGIN}/#/?book=oneday`);
  await a.click('button[aria-label="Edit review"]');
  await until('[A] its start day in the form', async () => (await valueOf('started')) === '2023-04-04');
  await setDate('started', '2023-04-02');
  await a.click('#sheet button[type="submit"]', 'Save');
  await until('[A] the start day corrected, the rest as it was', async () => {
    const r = (await a.stored('oneday')).reads[0];
    return r.started === '2023-04-02' && r.date === '2023-04-04' && r.review.text === 'Quick.' && r.review.rating === 6;
  });
  log('15. a start day was taken off, stayed off, and was given and corrected in the review form');

  // 16. A sheet has the focus while it is open: Tab stays in it, the shelf behind can't be reached,
  // and closed, the focus is back on the row it was opened from, drawn again meanwhile or not.
  await a.load(`${ORIGIN}/#/`);
  await until('[A] the shelf', async () => (await rows()).length > 5);
  const focusOn = () => a.eval(`document.activeElement?.closest('#library [data-id]')?.dataset.id || ''`);
  await a.eval(`(() => { const r = document.querySelector('#library [data-id="planned"]'); r.focus(); r.click(); })()`);
  await until('[A] the focus in the sheet', () => a.eval(`document.querySelector('#sheet.open')?.contains(document.activeElement)`));
  const stops = new Set();
  for (let i = 0; i < 40; i++) {
    await a.key('Tab', 'Tab', 9);
    const where = await a.eval(`(() => { const el = document.activeElement; return !el || el === document.body ? 'none' : el.closest('#sheet') ? 'sheet' : el.closest('#toast') ? 'toast' : 'page: ' + el.outerHTML.slice(0, 80); })()`);
    stops.add(where);
  }
  check(stops.has('sheet') && ![...stops].some((w) => w.startsWith('page')), `[A] Tab should stay in the sheet, went to ${[...stops].join(' | ')}`);
  await a.key('Escape');
  await until('[A] the focus back on the row', async () => (await focusOn()) === 'planned', 3000);
  // The same where the book was saved meanwhile, and its row drawn anew.
  await a.eval(`(() => { const r = document.querySelector('#library [data-id="between"]'); r.focus(); r.click(); })()`);
  await a.click('.section-links .link-btn', 'Add review');
  await a.type('textarea[name="text"]', 'Alongside.');
  await a.click('#sheet button[type="submit"]', 'Save');
  await until('[A] the review saved, back on the page', async () => (await a.stored('between')).reads[0].review?.text === 'Alongside.' && !(await a.eval(`!!document.querySelector('#sheet textarea')`)));
  await sleep(300);
  await a.key('Escape');
  await until('[A] the focus on the row drawn again', async () => (await focusOn()) === 'between', 3000);
  check(await a.eval(`![...document.querySelectorAll('#app, #bar, .dock, #scanner, #sheet')].some((el) => el.inert)`), '[A] with nothing open, everything can be reached');
  log('16. a sheet kept the focus, and gave it back to the row it came from');

  // 17. Another edition filled in by hand starts without the ISBN, publisher, year and pages of the
  // one beside it, and only what is typed is marked as yours.
  await a.load(`${ORIGIN}/#/?book=begun`);
  await a.click('button[aria-label="Edit review"], button[aria-label="Add review"]');
  await a.eval(`document.querySelector('#sheet .edition-box').open = true`);
  await a.click('#sheet .edition-links .link-btn', 'Another edition');
  await until('[A] the form for another edition', async () => (await head()) === 'Another edition');
  check((await a.eval(`['isbn', 'publisher', 'date', 'pages'].map((n) => document.querySelector('#sheet input[name="' + n + '"]').value).join('')`)) === '', '[A] another edition should start without what makes the first one itself');
  await a.type('#sheet input[name="publisher"]', 'Second Press');
  await a.click('#sheet button[type="submit"]', 'Add');
  await until('[A] the edition, with only the publisher as typed', async () => {
    const e = (await a.stored('begun')).editions.find((x) => x.publisher === 'Second Press');
    return e && !e.isbn && !e.pages && !e.date && e.language === 'en' && JSON.stringify(e.from) === '{"publisher":"you"}';
  });
  log('17. another edition by hand took over neither ISBN, publisher, year nor pages');

  // 18. Needs attention → the page for series: the count, right as it is, and one name for a series, undone.
  await a.load(`${ORIGIN}/#/`);
  const slips = async () => (await a.eval(`[...document.querySelectorAll('.slips-page h3')].map((e) => e.textContent).join('|')`));
  const seriesOf = async (id) => (await a.stored(id)).series;
  await a.click('#settingsBtn');
  await a.click('.nav-row .list-name', 'Needs attention');
  await until('[A] three things to look at', () => a.eval(`[...document.querySelectorAll('.attention-row')].some((r) => r.textContent.includes('Numbers and names in series') && r.querySelector('.attention-count').textContent === '3')`));
  await a.click('.attention-row .list-name', 'Numbers and names in series');
  await until('[A] the three kinds', async () => (await slips()) === 'One series, two names|Two books on one number|Without a number');
  await a.click('.slip-book .link-btn', 'Has no number');
  await until('[A] the book without a number gone from the page', async () => (await slips()) === 'One series, two names|Two books on one number');
  await a.click('.slip > .link-btn', 'Right as it is');
  await until('[A] the number held twice gone too', async () => (await slips()) === 'One series, two names');
  await a.click('.slip-names .btn', "In 't Wit");
  await until('[A] one series', async () => (await seriesOf('wit3')) === "In 't Wit" && (await slips()) === '');
  await a.click('#toast button', 'Undo');
  await until('[A] and two again', async () => (await seriesOf('wit3')) === 'In ’t Wit' && (await slips()) === 'One series, two names');
  check((await seriesOf('wit1')) === "In 't Wit", '[A] Undo should leave the others');
  await a.load(`${ORIGIN}/#/`);
  await a.click('#settingsBtn');
  await a.click('.nav-row .list-name', 'Needs attention');
  await a.click('.attention-row .list-name', 'Numbers and names in series');
  await until('[A] after a reload, what was right stays right', async () => (await slips()) === 'One series, two names');
  await a.click('.page-back');
  await a.see('What could be better on your shelf');
  log('18. slips in series were counted, said to be right, put under one name and undone');

  // 19. A book scanned that is there already: what you have of it.
  const scanned = async (isbn) => {
    await a.load(`${ORIGIN}/#/`);
    await a.click('button', 'Add a book');
    await a.click('.way', 'Type the ISBN');
    await until('[A] the ISBN field', () => a.eval(`!!document.querySelector('input[name="isbn"]')`));
    await a.type('input[name="isbn"]', isbn);
    await a.click('#sheet button[type="submit"]', 'Look up');
    await until('[A] the card', () => a.eval(`!!document.querySelector('#scanCard .card-have')`));
    return a.eval(`[...document.querySelectorAll('#scanCard .card-have > div')].map((e) => e.textContent).join('|')`);
  };
  await a.eval(`localStorage.setItem('bookscan.scanTarget', '[]')`);
  let have = await scanned('9780306406157');
  check(have === 'Only on To read: no copy yet', `[A] a wished-for book: ${have}`);
  have = await scanned('9780261103573');
  check(have === 'Paper · Gone|E-book|Paper · Lent out (Jan) · Can go', `[A] a book had before: ${have}`);
  log('19. the scanner said which copies there are, and that there is none yet');

  for (const t of tabs) check(!t.errors.length, `[${t.name}] page errors: ${t.errors.join(' | ')}`);
  console.log('ok: the regressions of the reviews stay fixed, and what they cover beside works');
  await finish();
} catch (err) {
  await finish(err);
}
