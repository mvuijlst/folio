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
//
// Needs Chrome (CHROME=path, else the usual places). The app is served from this checkout by a
// small static server; a throwaway browser profile is made in the temp folder and removed.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const STEP_MS = 15000;
const tmp = mkdtempSync(join(tmpdir(), 'folio-regress-'));
const cleanups = [];
const log = (...a) => console.log('·', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, test, ms = STEP_MS) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    const timeout = sleep(Math.max(0, end - Date.now())).then(() => false);
    try { last = await Promise.race([test(), timeout]); if (last) return last; } catch (err) { last = err; }
    await sleep(150);
  }
  throw new Error(`Timed out: ${what}${last instanceof Error ? ` (${last.message})` : ''}`);
}
const check = (ok, message) => { if (!ok) throw new Error(message); };

/* ── The app, served as it is ── */

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.md': 'text/markdown' };
const http = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  let file = join(ROOT, path || 'index.html');
  if (!file.startsWith(ROOT) || !existsSync(file)) { res.writeHead(404).end(); return; }
  if (statSync(file).isDirectory()) file = join(file, 'index.html');
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(readFileSync(file));
});
await new Promise((ok) => http.listen(0, '127.0.0.1', ok));
cleanups.push(() => http.close());
const ORIGIN = `http://127.0.0.1:${http.address().port}`;

/* ── Chrome over the DevTools protocol ── */

const chromePath = [process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean).find((p) => existsSync(p));
if (!chromePath) throw new Error('No Chrome found: set CHROME');
const profile = join(tmp, 'chrome');
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1100,900', 'about:blank'], { stdio: 'ignore' });
cleanups.push(() => chrome.kill());
const devtools = await until('Chrome to start', () => existsSync(join(profile, 'DevToolsActivePort')) && readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n'));
const ws = new WebSocket(`ws://127.0.0.1:${devtools[0].trim()}${devtools[1].trim()}`);
await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error('No DevTools connection')); });
let nextId = 0;
const waiting = new Map(), listeners = [];
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  if (msg.id && waiting.has(msg.id)) {
    const { ok, fail, method } = waiting.get(msg.id);
    waiting.delete(msg.id);
    if (msg.error) fail(new Error(`${method}: ${msg.error.message}`)); else ok(msg.result);
  } else if (msg.method) for (const l of listeners) l(msg);
};
const cdp = (method, params = {}, sessionId) => new Promise((ok, fail) => {
  const id = ++nextId;
  waiting.set(id, { ok, fail, method });
  ws.send(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }));
});
cleanups.push(() => { try { ws.send(JSON.stringify({ id: ++nextId, method: 'Browser.close' })); } catch {} });

const { browserContextId } = await cdp('Target.createBrowserContext');
const tabs = [];
let loads = 0;
/** A tab, in the one browser context: tabs share the device's storage, as two tabs of Folio do. */
async function tab(name) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp(method, params, sessionId);
  const t = { name, errors: [], dialogs: [] };
  listeners.push((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.exceptionThrown') t.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    // Leaving a page with something typed in it asks first (never lose typed text): the test says leave.
    if (msg.method === 'Page.javascriptDialogOpening') { t.dialogs.push(msg.params.type); send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  t.eval = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  t.load = async (url) => {
    const loaded = new Promise((ok) => listeners.push((m) => { if (m.method === 'Page.loadEventFired' && m.sessionId === sessionId) ok(); }));
    // A query of its own each time: a change of the hash alone loads nothing.
    if (url) await send('Page.navigate', { url: url.replace('/#', `/?load=${++loads}#`) }); else await send('Page.reload', {});
    await Promise.race([loaded, sleep(STEP_MS).then(() => { throw new Error(`[${name}] page did not load`); })]);
    await until(`[${name}] the app to start`, () => t.eval(`!!document.querySelector('#addBtn') && document.readyState === 'complete'`));
  };
  t.text = () => t.eval('document.body.innerText');
  t.click = async (selector, text = '') => {
    const box = await until(`[${name}] ${selector} ${text}`, () => t.eval(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.offsetParent !== null && e.innerText.includes(${JSON.stringify(text)}));
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`));
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
  };
  /** Types into a field, replacing what it holds. */
  t.type = async (selector, text, { replace = false } = {}) => {
    await t.click(selector);
    if (replace) await t.eval(`document.querySelector(${JSON.stringify(selector)}).select()`);
    await send('Input.insertText', { text });
  };
  t.key = async (key, code = key, keyCode = 27) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode });
  };
  t.see = (text, ms) => until(`[${name}] “${text}” on screen`, async () => (await t.text()).includes(text), ms);
  /** A book as this device has it stored. */
  t.stored = (id) => t.eval(`new Promise((ok, fail) => { const q = indexedDB.open('bookscan'); q.onerror = () => fail(q.error);
    q.onsuccess = () => { const r = q.result.transaction('books').objectStore('books').get(${JSON.stringify(id)}); r.onsuccess = () => { q.result.close(); ok(r.result); }; }; })`);
  tabs.push(t);
  return t;
}

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const at = '2026-12-10T08:00:00.000Z';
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
  // An audiobook under way, its lengths kept as the booklog has them (10).
  { id: 'heard', v: 2, title: 'Heard Book', author: 'Lou Tester', added: '2026-12-01T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'audiobook', publisher: 'Ear Press', duration: '20u 27m', added: '2026-12-01T10:00:00.000Z' }],
    reads: [{ id: 'h', ed: 'e1', state: 'reading', started: '2026-12-10', date: '', listed: { at }, progress: { durationLeft: '16u 35m' } }] },
];

let failed = false;
const watchdog = setTimeout(() => { console.error('FAILED: took over two minutes'); for (const c of cleanups.reverse()) { try { c(); } catch {} } process.exit(1); }, 120000);
try {
  const a = await tab('A');
  await a.load(`${ORIGIN}/`);
  await a.eval(`new Promise((ok, fail) => { const q = indexedDB.open('bookscan', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('books', { keyPath: 'id' });
    q.onsuccess = () => { const tx = q.result.transaction('books', 'readwrite'); for (const b of ${JSON.stringify(BOOKS)}) tx.objectStore('books').put(b);
      tx.oncomplete = () => { q.result.close(); ok(true); }; tx.onerror = () => fail(tx.error); }; q.onerror = () => fail(q.error); })`);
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

  for (const t of tabs) check(!t.errors.length, `[${t.name}] page errors: ${t.errors.join(' | ')}`);
  console.log('ok: the regressions of the reviews of 3.18.0 and 3.19.0 stay fixed, and Around this date and the hollow dots work');
} catch (err) {
  failed = true;
  console.error('FAILED:', err.message);
  for (const t of tabs) {
    const text = await Promise.race([t.text().catch(() => '(no page)'), sleep(2000).then(() => '(no answer)')]);
    console.error(`--- what tab ${t.name} shows ---\n${String(text).slice(0, 1200)}`);
    if (t.errors.length) console.error(`--- page errors in ${t.name} ---\n${t.errors.join('\n')}`);
  }
} finally {
  for (const c of cleanups.reverse()) { try { c(); } catch {} }
  await sleep(500);
  try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  clearTimeout(watchdog);
  process.exit(failed ? 1 : 0);
}
