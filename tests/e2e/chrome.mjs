// What the browser scripts share: the app served from this checkout, and a Chrome driven over the
// DevTools protocol, with a throwaway profile in the temp folder. No page reaches the internet.
//
//   const { ORIGIN, tab, finish } = await start('folio-walk-', { ms: 120000 });
//
// Needs Chrome (CHROME=path, else the usual places). (journey.mjs has its own: devices that go
// offline, service workers, a sync server.)
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, rmSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, extname, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const STEP_MS = 15000;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.md': 'text/markdown' };

export const log = (...a) => console.log('·', ...a);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const check = (ok, message) => { if (!ok) throw new Error(message); };
/** Waits until `test` says yes, and gives what it said. */
export async function until(what, test, ms = STEP_MS) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    // A check that never answers (a promise in the page that never settles) counts as a no.
    const timeout = sleep(Math.max(0, end - Date.now())).then(() => false);
    try { last = await Promise.race([test(), timeout]); if (last) return last; } catch (err) { last = err; }
    await sleep(50);
  }
  throw new Error(`Timed out: ${what}${last instanceof Error ? ` (${last.message})` : ''}`);
}

/** Puts records in the app's storage: `{ bookscan: [books], 'bookscan-lists': [lists] }`, by database (app.js keeper).
    The app may not have made it yet, so it is made here as the app would. */
export const seeding = (databases) => `Promise.all(Object.entries(${JSON.stringify(databases)}).map(([name, rows]) => new Promise((ok, fail) => {
  const store = { bookscan: 'books', 'bookscan-lists': 'lists', 'bookscan-terms': 'terms' }[name], q = indexedDB.open(name, 1);
  q.onupgradeneeded = () => q.result.createObjectStore(store, { keyPath: 'id' });
  q.onerror = () => fail(q.error);
  q.onsuccess = () => { const tx = q.result.transaction(store, 'readwrite'); for (const row of rows) tx.objectStore(store).put(row);
    tx.oncomplete = () => { q.result.close(); ok(true); }; tx.onerror = () => fail(tx.error); };
})))`;

/** `ms`: the longest the whole script may take. `libraries`: public libraries by name, each what
    the server answers for it; its page is at /u/<name>, as the server makes it (views.public_page). */
export async function start(name, { ms, libraries = {} }) {
  const tmp = mkdtempSync(join(tmpdir(), name));
  const cleanups = [];
  const cleanUp = () => { for (const c of cleanups.splice(0).reverse()) { try { c(); } catch {} } };
  const watchdog = setTimeout(() => { console.error(`FAILED: took over ${ms / 1000} seconds`); cleanUp(); process.exit(1); }, ms);

  const http = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
    const [, api, slug] = path.replaceAll('\\', '/').match(/^(u|api\/public)\/([a-z0-9-]+)$/) || [];
    if (api && libraries[slug]) {
      const page = api === 'u';
      res.writeHead(200, { 'Content-Type': page ? 'text/html' : 'application/json', 'Cache-Control': 'no-store' });
      res.end(page ? readFileSync(join(ROOT, 'index.html'), 'utf8').replace('<head>', '<head><base href="/">') : JSON.stringify(libraries[slug]));
      return;
    }
    let file = join(ROOT, path || 'index.html');
    if (!(file + sep).startsWith(ROOT + sep) || !existsSync(file)) { res.writeHead(404).end(); return; }
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(readFileSync(file));
  });
  await new Promise((ok) => http.listen(0, '127.0.0.1', ok));
  cleanups.push(() => http.close());
  const ORIGIN = `http://127.0.0.1:${http.address().port}`;

  const chromePath = [process.env.CHROME,
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean).find((p) => existsSync(p));
  if (!chromePath) throw new Error('No Chrome found: set CHROME');
  const profile = join(tmp, 'chrome');
  const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1100,900', 'about:blank'], { stdio: 'ignore' });
  cleanups.push(() => chrome.kill());
  const devtools = await until('Chrome to start', () => existsSync(join(profile, 'DevToolsActivePort')) && readFileSync(join(profile, 'DevToolsActivePort'), 'utf8').split('\n'));
  const ws = new WebSocket(`ws://127.0.0.1:${devtools[0].trim()}${devtools[1].trim()}`);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error('No DevTools connection')); });
  let nextId = 0, loads = 0;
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

  const tabs = [];
  let shared;
  /** A tab. Tabs share the device's storage, as two tabs of Folio do; with `own`, it is a device of its own. */
  async function tab(name, { own = false } = {}) {
    const context = async () => (await cdp('Target.createBrowserContext')).browserContextId;
    const browserContextId = own ? await context() : (shared ||= await context());
    const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
    const send = (method, params) => cdp(method, params, sessionId);
    const t = { name, send, errors: [], dialogs: [] };
    listeners.push((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') t.errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      // Leaving a page with something typed in it asks first (never lose typed text): the test says leave.
      if (msg.method === 'Page.javascriptDialogOpening') { t.dialogs.push(msg.params.type); send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {}); }
    });
    await send('Page.enable');
    await send('Runtime.enable');
    t.eval = async (expression) => {
      let late;
      const tooLong = new Promise((_, fail) => { late = setTimeout(() => fail(new Error(`[${name}] the page never answered: ${expression.slice(0, 120)}`)), 2 * STEP_MS); });
      const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }), tooLong]).finally(() => clearTimeout(late));
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    // Goes elsewhere once the page is at rest. A save goes a step back to the book's page just after the book
    // is stored, and a step back in the middle of a load cancels it (the deploy of 3.27.0 stopped on that).
    const atRest = () => t.eval(`(async () => {
      const now = () => location.href + JSON.stringify(history.state) + document.body?.className + (document.getElementById('sheet')?.className || '');
      for (let was = '', same = 0, i = 0; same < 5 && i < 80; i++) { const is = now(); same = is === was ? same + 1 : 0; was = is; await new Promise((ok) => setTimeout(ok, 25)); }
    })()`);
    t.load = async (url) => {
      await atRest();
      const loaded = new Promise((ok) => listeners.push((m) => { if (m.method === 'Page.loadEventFired' && m.sessionId === sessionId) ok(); }));
      // A query of its own each time: a change of the hash alone loads nothing.
      if (url) await send('Page.navigate', { url: url.replace('/#', `/?load=${++loads}#`) }); else await send('Page.reload', {});
      await Promise.race([loaded, sleep(STEP_MS).then(() => { throw new Error(`[${name}] page did not load`); })]);
      await until(`[${name}] the app to start`, () => t.eval(`!!document.querySelector('#addBtn') && document.readyState === 'complete'`));
    };
    t.text = () => t.eval('document.body.innerText');
    /** A real click, at the middle of the first visible element matching selector and text, once it
        stands still with nothing over it (a sheet sliding in, a page scrolling to its place). In front
        first: a page behind another draws nothing, and Chrome holds each click there for five seconds. */
    t.click = async (selector, text = '') => {
      await send('Page.bringToFront');
      let before = '';
      const box = await until(`[${name}] ${selector} ${text}`, async () => {
        const now = await t.eval(`(() => {
          const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.offsetParent !== null && e.innerText.includes(${JSON.stringify(text)}));
          if (!el) return null;
          const r = el.getClientRects()[0], x = r.x + r.width / 2, y = r.y + r.height / 2;   // the first line of a link over two
          if (el.contains(document.elementFromPoint(x, y))) return { x, y };
          el.scrollIntoView({ block: 'center' });
          return null;
        })()`);
        const still = now && JSON.stringify(now) === before;
        before = JSON.stringify(now);
        return still && now;
      });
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

  /** Ends the script: what failed, if anything did (`err`), with what each tab shows. */
  async function finish(err) {
    if (err) {
      console.error('FAILED:', err.message);
      for (const t of tabs) {
        const text = await Promise.race([t.text().catch(() => '(no page)'), sleep(2000).then(() => '(no answer)')]);
        console.error(`--- what tab ${t.name} shows ---\n${String(text).slice(0, 1200)}`);
        if (t.errors.length) console.error(`--- page errors in ${t.name} ---\n${t.errors.join('\n')}`);
      }
    }
    cleanUp();
    await sleep(500);
    try { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); } catch {}
    clearTimeout(watchdog);
    process.exit(err ? 1 : 0);
  }
  return { ORIGIN, tab, tabs, finish };
}
