// What was wrong and stays right, in a real browser: goes on from regressions-3.mjs, with a shelf of
// its own, so that the four can run side by side. From the review of 3.27.0: books with several copies.
//
//   node tests/e2e/regressions-4.mjs
//
// 37. Several books moved at once: only the copy each row shows, another copy stays lent.
// 38. That change taken back: a copy moved again since is in one place, and it is said.
// 39. Lent from a selection: the copy shown, and whoever has the other copy stays there.
// 43. Taken off a list, or its lists replaced, from a selection: the copy shown only.
// 40. The start of a read corrected in one tab and its end in another: the form says so, both ways, and stays open.
// 41. A phrase between quotes is found within one fact.
// 42. An export says what goes in of each book, once it isn't of the whole shelf.
//
// Needs Chrome (CHROME=path, else the usual places): chrome.mjs serves the app and drives it.
import { start, seeding, log, until, check } from './chrome.mjs';

const at = '2026-12-10T08:00:00.000Z';
const { ORIGIN, tab, tabs, finish } = await start('folio-regress4-', { ms: 100000 });
const LISTS = [['home', 'Home'], ['study', 'Study'], ['out', 'Out on loan']].map(([id, name], i) => ({ id, name, group: 'Where', order: 10 + i, ...(id === 'out' && { noteLabel: 'Lent to' }) }));
const paper = (id, on, more = {}) => ({ id, format: 'paper', language: 'en', added: at, ...(on && { lists: on }), ...more });
const book = (id, title, editions, more = {}) => ({ id, v: 2, title, author: 'Al Tester', added: at, modified: at, lists: {}, editions, reads: [], ...more });
const read = () => ({ id: 'r', ed: 'e1', state: 'finished', started: '2026-03-01', date: '2026-03-14', listed: { at }, review: { text: 'Lovely desert.', rating: 8 } });
const BOOKS = [
  book('two', 'Two Copies', [paper('e1', { home: { at } }), paper('e2', { out: { at, note: 'Jan' } })]),
  book('one', 'One Copy', [paper('e1', { home: { at } })]),
  book('lent', 'Lent Book', [paper('e1'), paper('e2', { lent: { at, note: 'Jan' } })]),
  ...['ab', 'ba'].map((id) => book(id, `Dated ${id}`, [paper('e1')], { author: 'Frank Herbert', reads: [read()] })),
];

try {
  const a = await tab('A');
  await a.load(`${ORIGIN}/`);
  await a.eval(seeding({ bookscan: BOOKS, 'bookscan-lists': LISTS }));
  await a.eval(`localStorage.setItem('bookscan.lang', '"en"')`);
  const places = async (id) => JSON.stringify((await a.stored(id)).editions.map((e) => Object.fromEntries(Object.entries(e.lists || {}).map(([l, on]) => [l, on.note || '']))));
  const are = (id, want, what) => until(`[A] ${what}: ${JSON.stringify(want)}`, async () => (await places(id)) === JSON.stringify(want));
  const pick = async (...ids) => {
    await a.click('#pickBtn');
    for (const id of ids) await a.click(`#library [data-id="${id}"]`);
    await a.click('#pickBar button', 'Edit');
    await until('[A] the sheet', () => a.eval(`!!document.querySelector('#sheet.open form.bulk')`));
  };
  const apply = async () => { await a.click('#sheet button[type="submit"]'); await until('[A] the sheet closed', () => a.eval(`!document.querySelector('#sheet.open') && !history.state?.layer`)); };

  // 37.
  await a.load(`${ORIGIN}/#/list/home`);
  await pick('two', 'one');
  const counts = await a.eval(`[...document.querySelectorAll('#sheet .bulk-part')].find((p) => p.innerText.includes('Out on loan')).innerText`);
  check(/Home\s*2/.test(counts) && !/Out on loan\s*1/.test(counts), `[A] what is counted is of the copies shown: ${counts}`);
  await a.click('#sheet .bulk-part .chip', 'Study');
  await apply();
  await are('two', [{ study: '' }, { out: 'Jan' }], 'the copy shown moved, the other still lent');
  await are('one', [{ study: '' }], 'the other book');
  log('37. only the copies shown were moved');

  // 38.
  await a.eval(`location.hash = '#/list/study'`);
  await a.click('#library [data-id="one"]');
  await a.click('.page-title button.tag', 'Study');
  await a.see('Where it is');
  await a.click('#sheet .chip', 'Out on loan');
  await a.type('#sheet .list-picker input', 'Piet');
  await a.click('#sheet button[type="submit"]', 'Save');
  await are('one', [{ out: 'Piet' }], 'lent from its page');
  await until('[A] its page', () => a.eval(`!!document.querySelector('#sheet.open .book-page')`));
  await a.eval('history.back()');
  await until('[A] its page closed', () => a.eval(`!document.querySelector('#sheet.open') && !history.state?.layer`));
  await a.click('#pickBtn');
  await a.click('.pick-undo');
  await a.see('Undone. What was changed since stays: 1 book');
  await are('one', [{ out: 'Piet' }], 'lent, and nowhere else');
  await are('two', [{ home: '' }, { out: 'Jan' }], 'back home, the other still lent');
  log('38. taken back, a copy is in one place');

  // 39.
  await a.load(`${ORIGIN}/#/`);
  await pick('lent');
  await a.click('#sheet .bulk-part .chip', 'Lent out');
  await a.type('#sheet .bulk-note input', 'Piet');
  await apply();
  await are('lent', [{ lent: 'Piet' }, { lent: 'Jan' }], 'each copy with who has it');
  log('39. the copy shown was lent, the other stays with Jan');

  // 43.
  await pick('lent');
  await a.click('#sheet .bulk-mode button', 'Remove');
  await a.click('#sheet .bulk-part .chip', 'Lent out');
  await apply();
  await are('lent', [{}, { lent: 'Jan' }], 'the copy shown is back, the other still with Jan');
  await pick('lent');
  await a.click('#sheet .bulk-mode button', 'Replace');
  const left = await a.eval(`[...document.querySelectorAll('#sheet .bulk-part .chip')].find((c) => c.innerText.includes('Lent out')).innerText`);
  check(!left.includes('1'), `[A] the copy shown is on none: ${left}`);
  await a.click('#sheet .bulk-part .chip', 'Library');
  await apply();
  await are('lent', [{ library: '' }, { lent: 'Jan' }], 'its lists replaced, the other still with Jan');
  log('43. removed and replaced for the copy shown only');

  // 40.
  const b = await tab('B');
  const openReview = async (t, id) => {
    await t.load(`${ORIGIN}/#/?book=${id}`);
    await until(`[${t.name}] the page of ${id}`, () => t.eval(`!!document.querySelector('#sheet.open .book-page')`));
    await t.click('#sheet button[aria-label="Edit review"]');
    await until(`[${t.name}] the review of ${id}`, () => t.eval(`!!document.querySelector('#sheet.open input[name="started"]')`));
  };
  const set = (t, field, day) => t.eval(`(() => { const x = document.querySelector('#sheet input[name="${field}"]'); x.value = '${day}'; x.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const says = (t, field) => t.eval(`document.querySelector('#sheet input[name="${field}"]').value`);
  const days = async (id) => { const [r] = (await a.stored(id)).reads; return `${r.started} ${r.date}`; };
  const save = (t) => t.click('#sheet button[type="submit"]', 'Save');
  for (const [id, first, second, message, left] of [
    ['ab', ['started', '2026-03-11'], ['date', '2026-03-06'], 'The day it started was changed meanwhile', '2026-03-11 2026-03-14'],
    ['ba', ['date', '2026-03-06'], ['started', '2026-03-11'], 'The day it was read was changed meanwhile', '2026-03-01 2026-03-06'],
  ]) {
    await openReview(a, id);
    await openReview(b, id);
    await set(a, ...first);
    await set(b, ...second);
    await save(a);
    await until(`[A] ${id} saved`, async () => (await days(id)) === left);
    await save(b);
    await b.see(message);
    check((await days(id)) === left, `[B] nothing was saved: ${await days(id)}`);
    check((await says(b, 'started')) === '2026-03-11' && (await says(b, 'date')) === '2026-03-06', '[B] the form shows the two days');
    // Corrected there, it saves.
    await set(b, 'started', '2026-03-02');
    await save(b);
    await until(`[B] ${id} corrected`, async () => (await days(id)) === '2026-03-02 2026-03-06');
  }
  log('40. two days that don’t go together are said, and nothing is saved');

  // 41.
  await a.load(`${ORIGIN}/#/`);
  const finds = async (q, n) => {
    await a.type('#search', q, { replace: true });
    await until(`[A] ${q}: ${n}`, () => a.eval(`document.getElementById('search').value === ${JSON.stringify(q)} && document.querySelectorAll('#library [data-id]').length === ${n}`));
  };
  await finds('"frank herbert"', 2);
  await finds('"ab frank"', 0);
  await finds('desert frank', 2);
  await finds('"herbert lovely"', 0);
  log('41. a phrase stays within one fact');

  // 42.
  await finds('dated', 2);
  for (const [name, holds] of [['Export as JSON', 'Each book goes in with all its editions'], ['Export for Goodreads', 'One row per read, with the edition that was read.']]) {
    await a.click('#settingsBtn');
    await a.click('#sheet button', 'As a file');
    await a.click('#sheet button', name);
    await a.see('What is on screen now');
    check(!(await a.text()).includes(holds), `[A] ${name}: nothing of it for the whole shelf`);
    await a.click('#sheet .check-line', 'What is on screen now');
    await a.see(holds);
    for (let i = 0; i < 4 && await a.eval(`!!document.querySelector('#sheet.open')`); i++) { await a.key('Escape'); await new Promise((ok) => setTimeout(ok, 300)); }
  }
  log('42. an export says what goes in of each book');

  for (const t of tabs) check(!t.errors.length, `[${t.name}] page errors: ${t.errors.join(' | ')}`);
  console.log('ok: and these stay right too');
  await finish();
} catch (err) {
  await finish(err);
}
