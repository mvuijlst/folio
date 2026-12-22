// A reader's whole journey, end to end, in a real browser against a real sync server:
// signed in, an ISBN typed while offline, the app reloaded while still offline, the
// connection back, and the book on a second device; a review written offline and another
// device's later tag put together (and an earlier one, review of 3.0.1), and a review both changed kept aside and taken back. It covers what the unit suites can't:
// the page, the device's storage, the service worker and the server working together.
//
//   node tests/e2e/journey.mjs
//
// Needs Chrome (CHROME=path, else the usual places) and the server's Python with Django
// (PYTHON=path, else server/venv, else python3). A throwaway database and browser profiles
// are made in the temp folder and removed afterwards; nothing of the shelf in server/ is
// touched. The catalogues are answered by the test, so it needs no internet.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const SERVER = join(ROOT, 'server');
const ISBN = '9780306406157';
const TITLE = 'The Journey Test';
const USER = 'journey', PASSWORD = 'a long test password 1';
const STEP_MS = 20000;   // the longest any one step may take

const tmp = mkdtempSync(join(tmpdir(), 'folio-e2e-'));
const cleanups = [];
const log = (...a) => console.log('·', ...a);

function find(candidates, what) {
  const hit = candidates.filter(Boolean).find((p) => p.includes('/') || p.includes('\\') ? existsSync(p) : true);
  if (!hit) throw new Error(`No ${what} found: set ${what === 'Chrome' ? 'CHROME' : 'PYTHON'}`);
  return hit;
}
const chromePath = find([process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium', '/usr/bin/chromium-browser'], 'Chrome');
const python = find([process.env.PYTHON, join(SERVER, 'venv/Scripts/python.exe'), join(SERVER, 'venv/bin/python'),
  process.platform === 'win32' ? 'python' : 'python3'], 'Python');

const freePort = () => new Promise((ok, fail) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }).on('error', fail);
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, test, ms = STEP_MS) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    // A check that never answers (a promise in the page that never settles) counts as a no.
    const timeout = sleep(Math.max(0, end - Date.now())).then(() => false);
    try { last = await Promise.race([test(), timeout]); if (last) return last; } catch (err) { last = err; }
    await sleep(150);
  }
  throw new Error(`Timed out: ${what}${last instanceof Error ? ` (${last.message})` : ''}`);
}

/* ── The sync server: a throwaway database, one account ── */

const env = { ...process.env, DJANGO_DEBUG: '1', FOLIO_DB: join(tmp, 'db.sqlite3'), PYTHONUTF8: '1' };
const manage = (...args) => execFileSync(python, ['manage.py', ...args], { cwd: SERVER, env, stdio: ['ignore', 'pipe', 'pipe'] });
manage('migrate', '--noinput');
manage('createcachetable');
manage('shell', '-c', `from django.contrib.auth import get_user_model; get_user_model().objects.create_user(${JSON.stringify(USER)}, password=${JSON.stringify(PASSWORD)})`);

const port = await freePort();
const ORIGIN = `http://127.0.0.1:${port}`;
const server = spawn(python, ['manage.py', 'runserver', `127.0.0.1:${port}`, '--noreload'], { cwd: SERVER, env, stdio: ['ignore', 'pipe', 'pipe'] });
let serverLog = '';
server.stdout.on('data', (d) => { serverLog += d; });
server.stderr.on('data', (d) => { serverLog += d; });
cleanups.push(() => server.kill());
await until('the sync server to answer', async () => (await fetch(`${ORIGIN}/api/session`)).ok);
log('sync server on', ORIGIN);

/* ── Chrome, driven over the DevTools protocol ── */

const profile = join(tmp, 'chrome');
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--window-size=1100,900', 'about:blank'],
{ stdio: 'ignore' });
cleanups.push(() => chrome.kill());
const devtools = await until('Chrome to start', () => existsSync(join(profile, 'DevToolsActivePort')) && readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n'));
log('Chrome started');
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

// What the catalogues say: Google Books knows the ISBN, the rest know nothing. Never the internet.
const GOOGLE = { totalItems: 1, items: [{ id: 'journey', volumeInfo: { title: TITLE, authors: ['Ada Tester'], publisher: 'Test Press',
  publishedDate: '2020', pageCount: 123, language: 'en', industryIdentifiers: [{ type: 'ISBN_13', identifier: ISBN }] } }] };
function catalogue(url) {
  if (url.startsWith('https://www.googleapis.com/books/')) return [200, url.includes(ISBN) ? GOOGLE : { totalItems: 0 }];
  if (/openlibrary\.org\/isbn\//.test(url)) return [404, {}];
  return [200, {}];
}

const devices = [];
/** A device: a browser context of its own (its own storage, its own service worker). */
async function device(name) {
  const { browserContextId } = await cdp('Target.createBrowserContext');
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  const dev = { name, sessionId, workers: new Set(), offline: false, errors: [] };
  const send = (method, params) => cdp(method, params, sessionId);
  listeners.push(async (msg) => {
    if (msg.method === 'Fetch.requestPaused' && dev.fetchSessions?.has(msg.sessionId)) {
      const [status, body] = catalogue(msg.params.request.url);
      await cdp('Fetch.fulfillRequest', { requestId: msg.params.requestId, responseCode: status,
        responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, { name: 'Access-Control-Allow-Origin', value: '*' }],
        body: Buffer.from(JSON.stringify(body)).toString('base64') }, msg.sessionId).catch(() => {});
    }
    // The service worker is a target of its own: it goes offline with the page, and asks the same
    // catalogues. Every target attached here waits until it is let go, whatever its type.
    if (msg.method === 'Target.attachedToTarget' && msg.sessionId === sessionId) {
      const child = msg.params.sessionId;
      if (msg.params.targetInfo.type === 'service_worker') {
        dev.workers.add(child);
        await watch(child);
        if (dev.offline) await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, child).catch(() => {});
      }
      await cdp('Runtime.runIfWaitingForDebugger', {}, child).catch(() => {});
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.sessionId === sessionId && ['warning', 'error'].includes(msg.params.type)) {
      console.error(`  [${name}] console.${msg.params.type}:`, msg.params.args.map((x) => x.value ?? x.description).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown' && msg.sessionId === sessionId) dev.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
  });
  dev.fetchSessions = new Set();
  async function watch(s) {
    dev.fetchSessions.add(s);
    await cdp('Network.enable', {}, s).catch(() => {});
    await cdp('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] }, s).catch(() => {});
  }
  await send('Page.enable');
  await send('Runtime.enable');
  await watch(sessionId);
  await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });

  dev.eval = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  dev.load = async (url) => {
    const loaded = new Promise((ok) => listeners.push((m) => { if (m.method === 'Page.loadEventFired' && m.sessionId === sessionId) ok(); }));
    if (url) await send('Page.navigate', { url }); else await send('Page.reload', {});
    await Promise.race([loaded, sleep(STEP_MS).then(() => { throw new Error(`[${name}] page did not load`); })]);
    await until(`[${name}] the app to start`, () => dev.eval(`!!document.querySelector('#addBtn') && document.readyState === 'complete'`));
  };
  devices.push(dev);
  dev.text = () => dev.eval('document.body.innerText');
  /** A real click (mouse events at the element's middle) on the first visible element matching selector and text. */
  dev.click = async (selector, text = '') => {
    const box = await until(`[${name}] ${selector} ${text}`, () => dev.eval(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.offsetParent !== null && e.innerText.includes(${JSON.stringify(text)}));
      if (!el) return null;
      el.scrollIntoView({ block: 'center' });
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    })()`));
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x: box.x, y: box.y, button: 'left', clickCount: 1 });
    }
  };
  dev.type = async (selector, text) => {
    await dev.click(selector);
    await send('Input.insertText', { text });
  };
  dev.see = (text, ms) => until(`[${name}] “${text}” on screen`, async () => (await dev.text()).includes(text), ms);
  dev.setOffline = async (offline) => {
    dev.offline = offline;
    const conditions = { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
    for (const s of [sessionId, ...dev.workers]) await cdp('Network.emulateNetworkConditions', conditions, s).catch(() => {});
    await until(`[${name}] navigator.onLine to be ${!offline}`, async () => (await dev.eval('navigator.onLine')) === !offline);
  };
  dev.signIn = async () => {
    await dev.click('button[aria-label="Settings"]');
    await dev.click('.list-name', 'Account');
    await dev.type('input[name="username"]', USER);
    await dev.type('input[name="password"]', PASSWORD);
    await dev.click('button[type="submit"]', 'Sign in');
    await dev.see('Signed in as');
    // Escape goes back a step at a time: from Account to Settings, then out.
    await until(`[${name}] the settings to close`, async () => {
      if (!(await dev.text()).includes('Signed in as')) return true;
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await sleep(500);
      return false;
    });
    await sleep(400);   // the sheet's closing animation, before the next click lands
  };
  return dev;
}

const waitingChanges = (dev) => dev.eval(`Object.keys(JSON.parse(localStorage.getItem('bookscan.syncDirty') || '{}')).length`);
const requestsSince = (mark) => serverLog.slice(mark).split('\n').filter((l) => /"(GET|POST) /.test(l));

let failed = false;
const watchdog = setTimeout(() => { console.error('FAILED: the journey took over three minutes'); for (const c of cleanups.reverse()) { try { c(); } catch {} } process.exit(1); }, 180000);
try {
  // Device A: the app installs its service worker, so it can open offline.
  const a = await device('A');
  await a.load(`${ORIGIN}/`);
  log('A opened the app');
  await until('[A] the service worker to be ready', () => a.eval(`navigator.serviceWorker.ready.then((r) => !!r.active)`));
  await until('[A] the app shell to be cached', () => a.eval(`caches.open('bookscan-shell-v2').then((c) => c.match('./')).then(Boolean)`));
  await a.eval(`localStorage.setItem('bookscan.lang', '"en"')`);
  await a.load();
  await a.signIn();
  log('A signed in');

  // Offline: an ISBN typed in is kept for later.
  await a.setOffline(true);
  const mark = serverLog.length;
  await a.click('button', 'Add a book');   // the sidebar's, at this width
  await a.click('.way', 'Type the ISBN');
  await a.type('input[name="isbn"]', ISBN);
  await a.click('button[type="submit"]', 'Look up');
  // (Headless Chrome has no barcode reader of its own, and its stand-in isn't cached: the scanner
  // gives up offline, and the app says "Saved the ISBN" in a toast instead of the scanner's card.)
  await a.see('Will be looked up when you’re online');
  log('A saved the ISBN offline');

  // Reloaded while still offline: the app comes from the service worker, the book from the device.
  await a.load();
  await a.see(`ISBN ${ISBN}`);
  if (await waitingChanges(a) < 1) throw new Error('[A] the book should be waiting to sync');
  // Chrome itself asks for sw.js now and then, to see whether there is a newer one, also while the page is
  // set offline (the deploy of 7912158 stopped on that): not a request of the app.
  const reached = requestsSince(mark).filter((line) => !line.includes('"GET /sw.js '));
  if (reached.length) throw new Error(`[A] offline, yet the server was asked:\n${reached.join('\n')}`);
  log('A reloaded offline: the book is there, waiting');

  // Back online: looked up, synced.
  await a.setOffline(false);
  await a.see(TITLE);
  await until('[A] nothing waiting to sync', async () => (await waitingChanges(a)) === 0);
  log('A back online: looked up and synced');

  // Device B: signs in, and has the book.
  const b = await device('B');
  await b.load(`${ORIGIN}/`);
  await b.eval(`localStorage.setItem('bookscan.lang', '"en"')`);
  await b.load();
  await b.signIn();
  await b.see(TITLE);
  log('B signed in: the book is there');

  const ids = () => a.eval(`new Promise((ok, fail) => { const q = indexedDB.open('bookscan'); q.onerror = () => fail(q.error);
    q.onsuccess = () => { const r = q.result.transaction('books').objectStore('books').getAllKeys(); r.onsuccess = () => ok(r.result); }; })`);
  const [id] = await ids();
  const csrf = `decodeURIComponent(document.cookie.match(/csrftoken=([^;]+)/)[1])`;
  const onServer = () => b.eval(`fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': ${csrf} },
    body: JSON.stringify({ schema: 5, since: null, changes: [], lists: [], terms: [] }) }).then((r) => r.json())
    .then(async (r) => { const c = r.changes.find((x) => x.id === ${JSON.stringify(id)});
      // Sync carries a book with its reads (schema 5), as the app keeps it: B reads and changes it so.
      return c; })`);

  /** B, a device of its own, changes the book on the server a little later than now: `change(book)` → what it changes. */
  const bChanges = async (change, ahead = 5000) => {
    const now = await onServer();
    await b.eval(`fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': ${csrf} },
      body: JSON.stringify({ schema: 5, since: null, changes: [{ id: ${JSON.stringify(id)}, modified: ${ahead === 'just after' ? JSON.stringify(new Date(Date.parse(now.modified) + 1).toISOString()) : `new Date(Date.now() + ${ahead}).toISOString()`},
        deleted: false, book: ${JSON.stringify({ ...now.book, ...change(now.book) })} }], lists: [], terms: [] }) })
      .then((r) => { if (!r.ok) throw new Error('B could not save: ' + r.status); })`);
  };
  const aside = () => a.eval(`localStorage.getItem('bookscan.syncAside')`);
  /** Whether the book says these words: as its note (words with no day or rating on a book not read), or a read's review. */
  const said = (book, text) => book?.synopsis === text || (book?.reads || []).some((r) => r.review?.text === text);
  /** B's own words in place of A's, wherever they are. */
  const rewritten = (book, text) => (book.synopsis != null ? { synopsis: text }
    : { reads: book.reads.map((r) => (r.review ? { ...r, review: { ...r.review, text } } : r)) });

  // Spread Me, 2026-12-17, and the review of 2.52.2: A writes a review offline; B adds a tag later
  // and gets there first. Back online, A's review must not vanish, nor B's tag: the two are put
  // together against the copy both started from, with nothing to choose.
  await a.setOffline(true);
  await a.click('.book-title', TITLE);
  await a.click('button', 'Add review');
  await a.type('textarea[name="text"]', 'Words typed on A.');
  await a.click('button[type="submit"]', 'Save');
  await sleep(600);
  await bChanges((book) => ({ tags: [...(book.tags || []), 'changed-on-b'] }));
  await a.setOffline(false);
  await a.see('both changes are kept');
  await until('[A] the review and the tag together on the server', async () => {
    const book = (await onServer())?.book;
    return said(book, 'Words typed on A.') && (book?.tags || []).includes('changed-on-b');
  });
  if ((await aside()) !== '[]') throw new Error('[A] nothing should be kept aside once both are together');
  log('A: its review and B’s tag were put together, and reached the server');

  // Both change the same review: A's edit is kept aside, saying so; Use mine takes A's text and
  // still keeps B's other change.
  await a.setOffline(true);
  await a.click('button[aria-label="Edit review"]');
  await a.eval(`(() => { const t = document.querySelector('textarea[name="text"]'); t.value += ' And more on A.'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await a.click('button[type="submit"]', 'Save');
  await sleep(600);
  await bChanges((book) => ({ tags: [...(book.tags || []), 'second-on-b'], ...rewritten(book, 'Words changed on B.') }));
  await a.setOffline(false);
  await a.see('What you changed here is kept aside');
  await a.see('both changed: review');
  if ((await a.text()).includes('And more on A.')) throw new Error('[A] B’s later copy should be shown first');
  log('A: both changed the review; B’s is shown, A’s kept aside');
  await a.click('button', 'Use mine');
  await a.see('And more on A.');
  await until('[A] its review, with B’s tag, to reach the server', async () => {
    const book = (await onServer())?.book;
    return said(book, 'Words typed on A. And more on A.') && (book?.tags || []).includes('second-on-b');
  });
  if ((await aside()) !== '[]') throw new Error('[A] the copy aside should be gone once used');
  log('A: Use mine brought its review back and kept B’s tag, on the server too');
  await until('[A] the page to close', async () => {
    if (!(await a.text()).includes('And more on A.')) return true;
    await a.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await sleep(400);
    return false;
  });

  // The other way round (review of 3.0.1): B adds a tag first, then A, offline on the copy from
  // before that, changes the review, later. A's later time must not win over B's tag: the server
  // says A's change was made on an older copy, and the two are put together all the same.
  await a.setOffline(true);
  // B's tag stamped just after what the server has, and A's change made later than that: the
  // steps before left the server's copy stamped ahead of now (B's +5 s), so wait that out first.
  await sleep(Math.max(0, Date.parse((await onServer()).modified) - Date.now()) + 1500);
  await bChanges((book) => ({ tags: [...(book.tags || []), 'first-on-b'] }), 'just after');
  if (!((await onServer())?.book?.tags || []).includes('first-on-b')) throw new Error('[B] its tag should be on the server');
  await sleep(600);
  await a.click('.book-title', TITLE);
  await a.click('button[aria-label="Edit review"]');
  await a.eval(`(() => { const t = document.querySelector('textarea[name="text"]'); t.value += ' Later on A.'; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await a.click('button[type="submit"]', 'Save');
  await sleep(600);
  await a.setOffline(false);
  await a.see('both changes are kept');
  await until('[A] its later review and B’s earlier tag together on the server', async () => {
    const book = (await onServer())?.book;
    return said(book, 'Words typed on A. And more on A. Later on A.') && (book?.tags || []).includes('first-on-b');
  });
  if ((await aside()) !== '[]') throw new Error('[A] nothing should be kept aside once both are together');
  log('A: a change made on an older copy, later than B’s, kept B’s tag too');
  await until('[A] the page to close again', async () => {
    if (!(await a.text()).includes('Later on A.')) return true;
    await a.eval(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await sleep(400);
    return false;
  });

  // B deletes the book for good, and A's storage fails the first time it deletes it. Retried
  // without a reload, the deletion must reach A's disk; reloaded, the book must stay gone.
  await b.eval(`fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json',
    'X-CSRFToken': decodeURIComponent(document.cookie.match(/csrftoken=([^;]+)/)[1]) },
    body: JSON.stringify({ schema: 5, since: null, changes: [{ id: ${JSON.stringify(id)}, modified: new Date(Date.now() + 10000).toISOString(), deleted: true, book: null }], lists: [], terms: [] }) })
    .then((r) => { if (!r.ok) throw new Error('B could not delete: ' + r.status); })`);
  await a.eval(`(() => {
    const del = IDBObjectStore.prototype.delete;
    let fail = ${JSON.stringify(id)};
    IDBObjectStore.prototype.delete = function (key) {
      if (key === fail) { fail = null; throw new DOMException('Simulated storage failure', 'UnknownError'); }
      return del.call(this, key);
    };
  })()`);
  const lastSync = () => a.eval(`localStorage.getItem('bookscan.syncLast')`);
  const before = await lastSync();
  await a.eval(`window.dispatchEvent(new Event('online'))`);   // a sync, as when the app comes back online
  await a.see('Could not save to this device’s storage');
  if (!(await ids()).includes(id)) throw new Error('[A] the failed deletion should have left the book on disk');
  if (await lastSync() !== before) throw new Error('[A] a sync whose deletion failed must not count as done');
  log('A: deleting it failed once, and the sync said so');
  await a.eval(`window.dispatchEvent(new Event('online'))`);   // tried again, no reload
  await until('[A] the retry to finish', async () => (await lastSync()) !== before);
  if ((await ids()).includes(id)) throw new Error('[A] retried, the deletion still did not reach the disk');
  await a.load();
  if ((await a.text()).includes(TITLE)) throw new Error('[A] reloaded, the deleted book came back');
  log('A: retried and reloaded, the book stays gone');

  // A page number being typed on the open page of a book that B changes: the sync leaves it there,
  // and saved it goes up with B's tag beside it.
  const stamp = (ms) => new Date(Date.now() + ms).toISOString();
  const send = (book, modified) => b.eval(`fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': ${csrf} },
    body: JSON.stringify({ schema: 5, since: null, changes: [{ id: 'typed-over', modified: '${modified}', deleted: false, book: ${JSON.stringify(book)} }], lists: [], terms: [] }) }).then((r) => { if (!r.ok) throw new Error('B could not save: ' + r.status); })`);
  const going = { id: 'typed-over', v: 2, title: 'Typed Over', author: 'Una Tester', added: stamp(-9e5), lists: {},
    editions: [{ id: 'e1', format: 'paper', pages: 300, language: 'en', added: stamp(-9e5) }],
    reads: [{ id: 'g', ed: 'e1', state: 'reading', started: '2026-12-10', date: '', listed: { at: stamp(-9e5) }, progress: { pagesRead: 91 } }] };
  const syncNow = () => a.eval(`window.dispatchEvent(new Event('online'))`);
  // A role's form open on A while B gives it another English name: A's Dutch one goes beside it (forms.js).
  const role = { id: 'role-waver', kind: 'role', nl: 'zwaaier', en: 'waver', aliases: [] };
  const sendRole = (term, modified) => b.eval(`fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': ${csrf} },
    body: JSON.stringify({ schema: 5, since: null, changes: [], lists: [], terms: [{ id: 'role-waver', modified: '${modified}', deleted: false, term: ${JSON.stringify(term)} }] }) }).then((r) => { if (!r.ok) throw new Error('B could not save: ' + r.status); })`);
  const roleOnA = () => a.eval(`new Promise((ok) => { const q = indexedDB.open('bookscan-terms'); q.onsuccess = () => { const r = q.result.transaction('terms').objectStore('terms').get('role-waver'); r.onsuccess = () => { q.result.close(); ok(r.result || null); }; }; })`);
  await sendRole(role, stamp(-6e5));
  await until('[A] the role', async () => { await syncNow(); return roleOnA(); });
  await a.click('#settingsBtn');
  await a.click('#sheet button', 'Words');
  await a.click('#sheet button', 'Roles');
  await a.click('#sheet .list-name', 'waver');
  await a.eval(`(() => { const x = document.querySelector('#sheet input[name="nl"]'); x.value = 'wuiver'; x.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sendRole({ ...role, en: 'signaller' }, stamp(-3e5));
  await until('[A] B’s name on the device', async () => { await syncNow(); return (await roleOnA())?.en === 'signaller'; });
  await a.click('#sheet button[type="submit"]');
  await until('[A] both names', async () => { const now = await roleOnA(); return now.nl === 'wuiver' && now.en === 'signaller'; });
  log('A: a role’s form saved the name changed in it, and kept the one B gave');
  await a.load();

  // A book B deletes, that A had, and gives again: a sync brings it back on A, which refuses only its own writes.
  const there = () => a.eval(`new Promise((ok) => { const q = indexedDB.open('bookscan'); q.onsuccess = () => { const r = q.result.transaction('books').objectStore('books').get('typed-over'); r.onsuccess = () => { q.result.close(); ok(!!r.result); }; }; })`);
  await send(going, stamp(-9e5));
  await until('[A] the book', async () => { await syncNow(); return there(); });
  await b.eval(`fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': ${csrf} },
    body: JSON.stringify({ schema: 5, since: null, changes: [{ id: 'typed-over', modified: '${stamp(-8e5)}', deleted: true, book: null }], lists: [], terms: [] }) }).then((r) => { if (!r.ok) throw new Error('B could not delete: ' + r.status); })`);
  await until('[A] the book gone', async () => { await syncNow(); return !(await there()); });
  await send(going, stamp(-6e5));
  await until('[A] the book back', async () => { await syncNow(); return there(); });
  log('A: a book deleted on B, and given again there, is back');
  await a.click('.book-title', 'Typed Over');
  await a.type('input[name="page"]', '1');   // 91 → 911, half typed
  await send({ ...going, tags: ['b-was-here'] }, stamp(-3e5));
  await syncNow();
  await until('[A] B’s tag on the device', () => a.eval(`new Promise((ok) => { const q = indexedDB.open('bookscan'); q.onsuccess = () => { const r = q.result.transaction('books').objectStore('books').get('typed-over'); r.onsuccess = () => ok(!!r.result?.tags?.includes('b-was-here')); }; })`));
  await sleep(300);
  const typedPage = await a.eval(`document.querySelector('#sheet input[name="page"]')?.value`);
  if (!/^(911|191|1)$/.test(typedPage)) throw new Error(`[A] what was typed was drawn over by the sync: the field says ${typedPage}`);
  log('A: a page number being typed stayed through a sync that changed the book');
  for (const dev of devices) if (dev.errors.length) throw new Error(`[${dev.name}] page errors: ${dev.errors.join(' | ')}`);
  console.log('ok: the journey works end to end');
} catch (err) {
  failed = true;
  console.error('FAILED:', err.message);
  for (const dev of devices) {
    const text = await Promise.race([dev.text().catch(() => '(no page)'), sleep(2000).then(() => '(no answer)')]);
    console.error(`--- what device ${dev.name} shows ---
${String(text).slice(0, 1500)}`);
    if (dev.errors.length) console.error(`--- page errors on ${dev.name} ---\n${dev.errors.join('\n')}`);
  }
  console.error('--- server log (last lines) ---\n' + serverLog.split('\n').slice(-30).join('\n'));
} finally {
  for (const c of cleanups.reverse()) { try { c(); } catch {} }
  await sleep(500);
  try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
  clearTimeout(watchdog);
  process.exit(failed ? 1 : 0);
}
