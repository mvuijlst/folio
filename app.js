// Folio — a personal book catalogue and reading log: your books on lists, what you are
// reading and how far along, and a review and an edition for every read. Books are added by
// scanning their barcode, photographing the cover, describing them or sharing a page to the
// app, and can be published to the booklog at boeken.tsuk.org.
// It began as Bookscan, which is why the names of things kept in the browser (storage keys,
// databases, caches) still start with "bookscan": renaming those would cut existing installs
// off from their shelf.
// Plain ES module, no build step. The shelf is stored on the device (IndexedDB) and, for
// signed-in users, synced with the small Django server in server/.

import NL from './lang-nl.js';
import * as W from './works.js';
import * as T from './terms.js';
import * as Q from './search.js';
import { findCover, coverRatio } from './corners.js';
import * as B from './backup.js';
import * as N from './national.js';
import * as S from './site.js';
import * as Sync from './sync.js';
import { merge3, comesBack } from './merge.js';
import * as J from './journal.js';
import * as R from './reading.js';
import * as L from './lifetime.js';
import { latestYear } from './wrapped.js';
import * as G from './goodreads.js';
import { seriesNo, seriesSlips, slipCount, rightAsIs, oneRecord } from './slips.js';
import { VIEWS, startLayout, toRemember } from './layout.js';
import { takenBack, partly } from './bulk.js';
import * as P from './places.js';
import * as F from './forms.js';
import * as X from './exports.js';

const APP_VERSION = '3.27.6'; // shown under Settings, so you can tell which build is running

/* ───────────────────────── Helpers ───────────────────────── */

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';

/** Tiny hyperscript: h('div', {class: 'x', onclick: fn}, child, …) */
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid);
  return e;
}

/** el.replaceChildren(), skipping what h() skips: replaceChildren itself writes out an undefined or false as text. */
const fill = (el, ...kids) => el.replaceChildren(...kids.flat().filter((kid) => kid != null && kid !== false));

function icon(name) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('class', 'icon');
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(SVG_NS, 'use');
  u.setAttribute('href', '#i-' + name);
  s.append(u);
  return s;
}

const fold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const buzz = (ms = 35) => { try { navigator.vibrate?.(ms); } catch {} };
const abs = (path) => new URL(path, document.baseURI).href;

// A public library (docs/plans/public-library-plan.md): the app at /u/<name>, showing someone else's
// shelf, read-only. Their books are in `books`, `lists` and `terms` as yours are otherwise, so
// read-only is enforced where things are kept (DB, touch, sync), not only by hiding buttons: the
// visitor may have their own shelf in this browser, and must never get a stranger's books in it.
const VISITING = (location.pathname.match(/^\/u\/([a-z0-9-]+)\/?$/) || [])[1] || null;
// Your own library as a visitor would see it (/u/<name>?preview), shared or not: for you alone.
const PREVIEW = !!VISITING && new URLSearchParams(location.search).has('preview');
const readOnly = () => new Error('Folio: a public library is read-only');

/* ───────────────────────── Settings ───────────────────────── */

// A visitor's choices (view, orders) are kept apart from their own Folio's; the language is one.
const storeKey = (key) => 'bookscan.' + (VISITING && key !== 'lang' ? `visit.${key}` : key);
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(storeKey(key)); return v == null ? fallback : JSON.parse(v); }
    catch { return fallback; }
  },
  set(key, value) { try { localStorage.setItem(storeKey(key), JSON.stringify(value)); } catch {} },
};

/** Reviews being written, kept on this device until they are saved (openReviewForm): `book id/review id` → {text, date, rating, at}. */
const reviewDraft = {
  get: (key) => store.get('reviewDrafts', {})[key] || null,
  set: (key, value) => store.set('reviewDrafts', { ...store.get('reviewDrafts', {}), [key]: value }),
  drop: (key) => { const all = store.get('reviewDrafts', {}); if (key in all) { delete all[key]; store.set('reviewDrafts', all); } },
};

/* ───────────────────────── Language ───────────────────────── */

// The app's own text is written in English in the code; other languages are a dictionary
// from those English sentences (lang-nl.js). The choice is made under Settings and takes
// effect by reloading, so nothing here has to cope with the language changing midway.
const LANGS = { en: 'English', nl: 'Nederlands' };
const DICTIONARIES = { nl: NL };
const langChoice = store.get('lang', 'auto');   // 'auto' follows the device
const lang = langChoice in LANGS
  ? langChoice
  : (navigator.languages || [navigator.language || 'en']).map((l) => l.slice(0, 2).toLowerCase()).find((l) => l in LANGS) || 'en';
/** For dates: the device's own habits when the language follows the device. */
const LOCALE = langChoice in LANGS ? { en: 'en-GB', nl: 'nl-BE' }[lang] : undefined;

/**
 * Dates and numbers in the app's language. A formatter is made once and kept: making one costs far
 * more than using it, and a list or a chart asks for hundreds.
 */
const dateFormat = (options) => {
  const format = new Intl.DateTimeFormat(LOCALE, options);
  return (date) => (Number.isNaN(+date) ? String(date) : format.format(date));
};
const monthAndYear = dateFormat({ month: 'long', year: 'numeric' });
const shortMonthAndYear = dateFormat({ month: 'short', year: 'numeric' });
const dayAndMonth = dateFormat({ day: 'numeric', month: 'long' });
const fullDay = dateFormat({ day: 'numeric', month: 'long', year: 'numeric' });
const shortDay = dateFormat({ day: 'numeric', month: 'short', year: 'numeric' });
const numberFormats = new Map();
/** A count or a figure as it is shown: 3.563 in Dutch, 3,563 in English. */
function statNumber(n, digits = 0) {
  if (!numberFormats.has(digits)) numberFormats.set(digits, new Intl.NumberFormat(LOCALE, { maximumFractionDigits: digits, minimumFractionDigits: digits }));
  return numberFormats.get(digits).format(n);
}

/** t('Saved {name}', {name}) → that sentence in the chosen language, with the blanks filled in. */
function t(text, values) {
  // `Series|one`: a word that English has once and Dutch twice; what is after the bar is for the dictionary only.
  const out = DICTIONARIES[lang]?.[text] ?? text.replace(/\|\w+$/, '');
  return values ? out.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match) : out;
}

const COUNTED = {
  en: { book: ['book', 'books'], change: ['change', 'changes'], hour: ['hour', 'hours'], read: ['read', 'reads'], day: ['day', 'days'], writer: ['writer', 'writers'], person: ['person', 'people'], role: ['role', 'roles'], word: ['word', 'words'], tag: ['tag', 'tags'], category: ['category', 'categories'], list: ['list', 'lists'], cover: ['cover', 'covers'] },
  nl: { book: ['boek', 'boeken'], change: ['wijziging', 'wijzigingen'], hour: ['uur', 'uur'], read: ['lezing', 'lezingen'], day: ['dag', 'dagen'], writer: ['schrijver', 'schrijvers'], person: ['persoon', 'personen'], role: ['rol', 'rollen'], word: ['woord', 'woorden'], tag: ['tag', 'tags'], category: ['categorie', 'categorieën'], list: ['lijst', 'lijsten'], cover: ['cover', 'covers'] },
};
const plural = (n, word) => `${statNumber(n)} ${COUNTED[lang][word][n === 1 ? 0 : 1]}`;

/** How wide the number is as shown, in digits: the point in 3.563 takes about a third of one. */
const numberWidth = (n) => [...statNumber(n)].reduce((width, c) => width + (/\d/.test(c) ? 1 : .35), 0);

/** Fills the text that is written out in index.html. */
function localize() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.textContent.trim());
  for (const attr of ['aria-label', 'title', 'placeholder']) {
    for (const el of document.querySelectorAll(`[${attr}]`)) el.setAttribute(attr, t(el.getAttribute(attr)));
  }
}

const settings = {
  googleKey: store.get('googleKey', ''),
};

function initTheme() {
  const apply = (t) => {
    document.documentElement.setAttribute('data-theme', t);
    document.querySelector('meta[name="theme-color"]').content = t === 'light' ? '#f6f4fc' : '#100d2a';
  };
  let theme = 'dark';
  try { theme = localStorage.getItem('bookscan.theme') || 'dark'; } catch {}
  apply(theme);
  $('themeToggle').addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('bookscan.theme', theme); } catch {}
    apply(theme);
  });
}

/** Three clicks on the mark: a screensaver of the covers of the books in view (screensaver.js,
    which is only loaded then): the place, filters and search as they are, each book as the edition
    it shows; covers repeat if there are too few to fill the wall. The whole shelf from the list of
    series, or where nothing in view has a cover. Full screen where the browser allows it; a key, a
    click or a touch ends it (or Back), moving the mouse doesn't. On a public library too, of its
    books: the mark leads nowhere there. */
function initScreensaver() {
  let clicks = 0, last = 0, stop = null;
  document.querySelector('.mark').addEventListener('click', () => {
    const now = performance.now();
    clicks = now - last < 500 ? clicks + 1 : 1;
    last = now;
    if (clicks < 3 || stop) return;
    clicks = 0;
    const coversOf = (list, faceOf) => {
      const seen = new Set();
      const covers = [];
      for (const book of list) {
        const ed = [faceOf(book), W.mainEdition(book), ...editionsOf(book)].find((e) => e && (e.cover || e.thumb));
        const src = ed && (ed.cover ? abs(ed.cover) : ed.thumb);
        if (src && !seen.has(src)) { seen.add(src); covers.push({ src, ratio: ed.coverRatio }); }
      }
      return covers;
    };
    let covers = view.seriesIndex ? [] : coversOf(shown.rows, (b) => shown.faces?.get(b));
    if (!covers.length) covers = coversOf(books, () => null);
    if (!covers.length) return;
    // Asked for while the click still counts as one, or the browser refuses.
    document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    stop = () => {};
    import('./screensaver.js').then(({ start }) => {
      stop = start(covers, { onExit: () => closeLayer() });
      openLayer(() => { stop(); stop = null; });
    }).catch(() => {
      stop = null;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    });
  });
}

/* ───────────────────────── Storage (IndexedDB) ───────────────────────── */

// Books and lists each have a database of their own. Lists came later, and adding a store
// to the books database would have meant a version upgrade — which waits for as long as an
// older copy of the app is open in another tab, leaving this one with an empty shelf.
function table(database, name) {
  let opening;
  const open = () => (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(database, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(name, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(name, mode);
      const req = fn(tx.objectStore(name));
      tx.oncomplete = () => resolve(req?.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  // Visiting a public library, this device's own shelf is neither read nor written.
  if (VISITING) return { all: async () => [], get: async () => undefined, put: async () => { throw readOnly(); }, del: async () => { throw readOnly(); }, swap: async () => { throw readOnly(); } };
  return {
    all: () => run('readonly', (s) => s.getAll()),
    get: (id) => run('readonly', (s) => s.get(id)),
    put: (row) => run('readwrite', (s) => s.put(row)),
    del: (id) => run('readwrite', (s) => s.delete(id)),
    // Reads the row kept under `id` and writes what `fn` makes of it, in one transaction, so that
    // nothing (another tab) can write between the two. → what was written (`fn` gives nothing: nothing).
    swap: (id, fn) => run('readwrite', (s) => {
      const out = { result: undefined };
      const got = s.get(id);
      got.onsuccess = () => { out.result = fn(got.result); if (out.result) s.put(out.result); };
      return out;
    }),
  };
}
const DB = { ...table('bookscan', 'books'), lists: table('bookscan-lists', 'lists'), terms: table('bookscan-terms', 'terms'),
  // Each book as it was kept before 3.13.0 (reviews and reading lists), written once when it was made
  // reads on this device: kept for one version, should anything have come out otherwise.
  kept: table('bookscan-kept', 'books') };

/* Two tabs (or the installed app and a tab) share one shelf on the device, each with its own copy of
   it in memory. A book written by one is told to the others (shelfChannel), which take it as it is
   now; and a write never overwrites what another tab wrote since this one read the book: it is
   merged with it, as two devices' changes are (merge.js), what this tab just did winning where both
   changed the same thing (outside review of 3.16.1, 3.1: progress saved in one tab undid the review
   saved in the other). `seen`: each book as this tab last read or wrote it (JSON); `stamps`: the
   `modified` of writes this tab has made of it, which are not another tab's. */
const seen = new Map();
const stamps = new Map();
const shelfChannel = !VISITING && typeof BroadcastChannel === 'function' ? new BroadcastChannel('folio-shelf') : null;
const rawBooks = { put: DB.put, del: DB.del };
/* Books deleted for good, here or in another tab, while this one runs: a form, an Undo or a lookup may still hold
   one, and writing it would bring it back (review of 3.27.4). Such a write is refused (merge.js comesBack), except
   where a book is brought back on purpose: `back`. `bygone`: the books in memory as they were before that. One of those
   is never written again: restored since, the book is another object, and this one would overwrite it (review of 3.27.5). */
const erased = new Set();
const bygone = new WeakSet();
class Erased extends Error {}
const erasedText = (restored) => (restored ? t('This book was deleted for good and brought back meanwhile. Your changes aren’t saved: open the book again to make them.')
  : t('This book was deleted for good meanwhile. Your changes aren’t saved.'));
/** Why `book` can't be saved any more, if it was deleted for good since, else '': a form says so itself, before it changes anything. */
async function erasedSince(book) {
  const stored = await DB.get(book.id).catch(() => book);
  if (!comesBack(stored, { known: seen.has(book.id), erased: erased.has(book.id), left: bygone.has(book) })) return '';
  bygone.add(book);
  return erasedText(!!stored);
}
DB.put = (book, { back = false } = {}) => {
  const knew = seen.get(book.id);
  if (book.modified) {
    const own = stamps.get(book.id) || stamps.set(book.id, new Set()).get(book.id);
    own.add(book.modified);
    // The last twenty are plenty to know this tab's own writes from another's (review of 3.18.0, 4).
    if (own.size > 20) for (const old of [...own].slice(0, own.size - 20)) own.delete(old);
  }
  let merged = false, there = false;
  return DB.swap(book.id, (stored) => {
    there = !!stored;
    if (comesBack(stored, { known: !!knew, erased: erased.has(book.id), left: bygone.has(book), back })) return null;
    const before = stored && knew ? JSON.parse(knew) : null;
    if (!before || !stored.modified || stored.modified === before.modified || stamps.get(book.id)?.has(stored.modified)) return book;
    // Another tab wrote it since: both changes, this one's where both changed the same thing.
    const { book: both } = merge3(W.asReads(before), W.asReads(book), W.asReads(stored), { prefer: 'mine', groups: listGroups() });
    both.modified = book.modified > stored.modified ? book.modified : stored.modified;
    R.settle(both);
    merged = true;
    return both;
  }).then((written) => {
    if (!written) {
      bygone.add(book);
      if (!there) { seen.delete(book.id); erased.add(book.id); }
      throw new Erased(erasedText(there));
    }
    erased.delete(book.id);
    bygone.delete(book);
    if (merged) W.intoPlace(book, written);
    seen.set(book.id, JSON.stringify(written));
    shelfChannel?.postMessage({ id: book.id, modified: written.modified, dirty: sync.dirty[book.id] || null });
    return written;
  });
};
DB.del = (id) => rawBooks.del(id).then(() => {
  seen.delete(id);
  erased.add(id);
  for (const b of [...books, ...trash]) if (b.id === id) bygone.add(b);
  shelfChannel?.postMessage({ id, deleted: true, dirty: sync.dirty[id] || null });
});
/** What another tab wrote is drawn a moment later, together with what it writes until then: a change to two hundred books is a few drawings, not two hundred. */
const drawOthers = { timer: 0, ids: new Set() };
function drawSoon(id) {
  drawOthers.ids.add(id);
  drawOthers.timer ||= setTimeout(() => {
    const ids = new Set(drawOthers.ids);
    drawOthers.timer = 0;
    drawOthers.ids.clear();
    renderLibrary();
    renderTrashCount();
    // Its page, open here, as it is now (as after a sync): it would offer what no longer applies.
    if (ids.has(openedBook?.id)) showAgain(openedBook);
  }, 120);
}
/** Another tab wrote book `id` (or deleted it): this tab takes it as it is kept now. */
async function otherTabWrote({ id, deleted, dirty }) {
  if (!id) return;
  // What it waits to send to the server, this tab sends too (whichever syncs first).
  if (dirty && !(time(sync.dirty[id]) >= time(dirty))) { sync.dirty[id] = dirty; store.set('syncDirty', sync.dirty); }
  // Deleted there, and waiting to be on the server: a deletion here too, not a record that is missing (sync.js).
  if (deleted) { erased.add(id); if (dirty) markGone('book', id, true); }
  const was = seen.get(id);
  const row = deleted ? null : await DB.get(id).catch(() => null);
  // This tab wrote it meanwhile (merged with what was read here): what it has is as new.
  if (seen.get(id) !== was) return;
  const local = books.find((b) => b.id === id) || trash.find((b) => b.id === id);
  if (!row) {
    if (!local) return;
    if (deleted) bygone.add(local);
    books = books.filter((b) => b !== local);
    trash = trash.filter((b) => b !== local);
    seen.delete(id);
  } else {
    if (local && time(local.modified) >= time(row.modified)) return;
    const book = local || guarded(ours(row));
    if (local) W.intoPlace(local, ours(row));
    seen.set(id, JSON.stringify(row));
    erased.delete(id);
    books = books.filter((b) => b !== book);
    trash = trash.filter((b) => b !== book);
    (book.trashed ? trash : books).push(book);
  }
  sortBooks();
  trash.sort(byTrashed);
  drawSoon(id);
}

/** A book as the app keeps it since 3.13.0, whatever shape it comes in (an old file, the server's history, an old copy): with its reads. */
const ours = (b) => guarded(W.asReads(b));

/** In-memory copy of the shelf, newest first. */
let books = [];
/* The Trash: books deleted on purpose, kept until you empty it (Settings → Trash). A trashed book
   is still a record (`trashed`: when it went), stored and synced like any other, so it can be put
   back on any device; but it is never in `books`, so nothing that shows, counts, filters or
   exports books sees it. It is kept apart where books come in: at load and in applyRemote.
   A copy or a read deleted from a book goes into that book's own `trash` ([{at, edition, reads}
   | {at, read} | {at, review}: the book's sentence]), out of its editions and reads; entries made
   before 3.13.0 have `reviews` and `review` as books were kept then, and are put back as reads. */
let trash = [];

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* A book is the work you know by its title and writers, with the editions of it you have or
   read inside (`editions`: the paperback, the audiobook, the translation; see works.js). Its
   reading status is its own; every other list says where a copy is, and is an edition's. A
   read is of one edition. Almost every book has one edition, and looks and works as if there
   were no such thing. What is shown of a book is one edition's facts with the book's own
   (`look`): the main edition's, or, in a list, the one that is there (`faceOf`). */

/** The ids of the reading-status lists: the app's, and any of your own in that set. */
const statusIds = () => [...new Set([...FIXED.keys(), ...lists.filter((l) => l.group === READING).map((l) => l.id)])];
const isStatus = (id) => P.isStatus(id, lists);
/** A book as one edition (its main one unless said), with the book's own facts: what is shown. Never stored. */
const look = (b, ed) => W.flatView(b, ed || W.mainEdition(b));
const editionsOf = (b) => b.editions || [];
const several = (b) => editionsOf(b).length > 1;

// While developing, ?guard=1 makes reading or writing a field that moved into the editions on a
// book itself say so in the console, with where (plan, stage 2). Costs nothing otherwise.
const GUARD = new URLSearchParams(location.search).has('guard') && Object.create(Object.prototype, Object.fromEntries(W.MOVED.map((key) => [key, {
  configurable: true,
  get() { console.error(`Folio guard: book.${key} read; it is an edition's`, new Error().stack); return undefined; },
  set(value) { console.error(`Folio guard: book.${key} written; it is an edition's`, new Error().stack); Object.defineProperty(this, key, { value, writable: true, enumerable: true, configurable: true }); },
}])));
const guarded = (b) => { if (GUARD && b && Object.getPrototypeOf(b) === Object.prototype) Object.setPrototypeOf(b, GUARD); return b; };

/** A new book from a flat proposal (a lookup, the assistant, a form): one edition. */
const addBook = async (data) => (await addBooks([data]))[0];
/** Several books added at once, drawn once. → the books, in the order given */
async function addBooks(several) {
  // A proposal says its reading list and its sentence as books were kept before 3.13.0: the book made of it has reads.
  const added = several.map((data) => R.adopt(ours(W.newWork({ id: newId(), added: new Date().toISOString(), title: '', author: '', lists: {}, ...data,
    ...(Array.isArray(data.people) && { people: rolesStored(data.people) }) }, statusIds())), { group: readingGroup() }));
  const was = dirtyOf(added);
  for (const book of added) {
    books.unshift(book);
    touch(book.id, book);
  }
  renderLibrary();
  await writeBooks(added, was);
  for (const book of added) if (!book.pending) findOriginal(book);   // in the background (a scan made offline: once it is looked up)
  return added;
}

async function saveBook(book) {
  const unwanted = settle(book);
  const was = dirtyOf([book]);
  touch(book.id, book);
  renderLibrary();
  await writeBooks([book], was);
  if (unwanted) toast(t('Not on a reading list any more, so it won’t be added to {host}.', { host: booklogHost() }), { ms: 6000 });
  keepShelf();
}

/* What says it saved has saved (review of 3.18.0, 2.2): every book written goes through writeBooks.
   A write this device's storage refuses leaves nothing behind that looks saved: the book in memory
   becomes what is stored again (or goes, if it never was), its sync mark is what it was, the page is
   drawn again, storageFailed says so, and StorageRefused is thrown, so that what a caller does after
   a save (a toast that it saved, closing the form) doesn't happen. Not caught, it is said already. */
class StorageRefused extends Error {}
window.addEventListener('unhandledrejection', (e) => { if (e.reason instanceof StorageRefused) e.preventDefault(); });

/** The sync marks of `list` before they are touched: what a refused write puts back. */
const dirtyOf = (list) => new Map(list.map((b) => [b, { at: sync.dirty[b.id], gone: !!sync.gone.book[b.id] }]));

/** Writes `list` (already touched); `was` from dirtyOf, taken before. `back`: they may have been deleted for good, and are brought back. */
async function writeBooks(list, was, { back = false } = {}) {
  const results = await Promise.allSettled(list.map((b) => DB.put(b, { back })));
  const failed = list.filter((_, i) => results[i].status === 'rejected');
  if (!failed.length) return;
  for (const b of failed) {
    const { at, gone } = was.get(b);
    if (at) sync.dirty[b.id] = at; else delete sync.dirty[b.id];
    markGone('book', b.id, gone);
    await asStored(b);
  }
  store.set('syncDirty', sync.dirty);
  renderLibrary();
  const reasons = results.filter((r) => r.status === 'rejected').map((r) => r.reason);
  const err = reasons.find((r) => !(r instanceof Erased)) || reasons[0];
  if (!(err instanceof Erased)) storageFailed(err);
  else if (list.length === 1) toast(err.message, { ms: 8000 });
  else toast(t('Deleted for good meanwhile, so not changed: {titles}', { titles: failed.map(displayTitle).join(', ') }), { ms: 8000 });
  throw new StorageRefused(String(err?.message || err));
}

/** `book` in memory as this device has it stored (as last read or written, where storage can't say), on the shelf or in the Trash as it says; gone if it never was. */
async function asStored(book) {
  const stored = (await DB.get(book.id).catch(() => null)) || (seen.has(book.id) ? JSON.parse(seen.get(book.id)) : null);
  books = books.filter((b) => b !== book);
  trash = trash.filter((b) => b !== book);
  // Not a book left from before a deletion: restored since, the shelf has it as another object already.
  if (!stored || bygone.has(book)) return;
  W.intoPlace(book, stored);
  if (book.trashed) trash = [book, ...trash].sort(byTrashed); else { books.push(book); sortBooks(); }
}

/**
 * Asks the browser to keep the shelf when space runs low, once there is a shelf to keep. Chrome
 * and Safari decide by themselves (an installed app, a site used often); Firefox asks the user.
 * → whether the browser keeps it (false where it can't say).
 */
let keeping = null;
function keepShelf() {
  if (!books.length || !navigator.storage?.persist) return Promise.resolve(false);
  keeping ??= navigator.storage.persisted()
    .then((kept) => kept || navigator.storage.persist())
    .catch(() => false);
  return keeping;
}

/**
 * Puts a book back exactly as it was (`copy`, a structuredClone of it), on the shelf or in the Trash
 * as the copy says, and saves it. Its editions and reads stay the objects they are, for a form that
 * holds one; its open page shows it. Deleted for good since, it stays so (restoreBook brings one back).
 */
async function putBack(book, copy) {
  const kept = books.includes(book) || trash.includes(book);
  W.intoPlace(book, copy);
  if (kept) {
    books = books.filter((b) => b !== book);
    trash = trash.filter((b) => b !== book);
    (book.trashed ? trash : books).push(book);
    sortBooks();
    trash.sort(byTrashed);
    await saveBook(book);
  } else await saveBook(book);   // refused where it was deleted for good
  showAgain(book);
}

/** Several books changed at once: one drawing, one sync. → how many lost their way to the booklog. */
async function saveBooks(changed) {
  const now = new Date().toISOString();
  let unwanted = 0;
  const was = dirtyOf(changed);
  for (const book of changed) {
    if (settle(book)) unwanted += 1;
    noteBase(book);
    book.modified = now;
    sync.dirty[book.id] = now;
    markGone('book', book.id, false);
  }
  store.set('syncDirty', sync.dirty);
  scheduleSync();
  renderLibrary();
  await writeBooks(changed, was);
  return unwanted;
}

/* The last change made to the books selected, kept until Folio closes: it can be taken back long after
   its message went (the bar of Select offers it), with what was changed since left alone (bulk.js). */
let lastMany = null;
/** Keeps the change just saved to `changed`: `before` has each book as it was ({book: copy}). → its Undo. */
function keepMany(changed, before) {
  const kept = lastMany = changed.map((b) => ({ id: b.id, before: before.get(b), after: structuredClone(b) }));
  return () => undoMany(kept);
}
async function undoMany(kept) {
  const back = [];
  let left = 0;
  for (const { id, before, after } of kept) {
    const book = books.find((b) => b.id === id);
    if (!book) continue;   // deleted since: it stays deleted
    const was = takenBack(before, after, book, { groups: listGroups() });
    if (partly(before, after, was)) left += 1;
    W.intoPlace(book, was);
    back.push(book);
  }
  await saveBooks(back);
  if (lastMany === kept) lastMany = null;
  drawPicking();
  toast(left ? t('Undone. What was changed since stays: {n}', { n: plural(left, 'book') }) : t('Undone'), left ? { ms: 6000 } : {});
}

/** What follows from a change, before a book is saved. → true when it is no longer on its way to the booklog. */
function settle(book) {
  // A reading list put among the book's lists (as books were kept before 3.13.0) goes on its reads.
  R.adopt(book, { group: readingGroup() });
  // Everything at the level it belongs to (works.js): lists, the facts of editions, which edition each read was of.
  W.settle(book, statusIds());
  // How progress is said (page or percentage) is chosen per read: it ends with the read (reading.js
  // keeps how far the read going on got on that read; what is left on the book is of one that ended).
  if (R.readingList(book) !== 'reading') { delete book.progressUnit; delete book.percentRead; }
  // Why the booklog refused the book was said about how it was; changed, it gets another
  // try, and the server says so again if it still won't do.
  delete book.boekenError;
  // A book on its way to the booklog goes there on a reading list (to read, reading, read):
  // that is what a post says. Taken off all of them before it got there, it isn't added.
  if (book.boekenWanted && !book.boeken && !R.readingList(book)) {
    delete book.boekenWanted;
    return true;
  }
  return false;
}

/** `drop`: the book is given up for good; for a booklog book its page there is deleted too. */
async function removeBook(book, { drop = false } = {}) {
  await eraseBook(book, { drop });
}

/**
 * A book deleted from this device, storage first (review of 3.19.0, 4.2): only once the storage
 * has let it go does it leave memory and wait to be deleted on the server (its mark, `drop`).
 * Refused, nothing changes: storageFailed says so and StorageRefused is thrown, so that what a
 * caller does after (a toast that it is gone) doesn't happen.
 */
async function eraseBook(book, { drop = false } = {}) {
  if (VISITING) throw readOnly();
  try {
    await rawBooks.del(book.id);
  } catch (err) {
    storageFailed(err);
    throw new StorageRefused(String(err?.message || err));
  }
  seen.delete(book.id);
  erased.add(book.id);
  for (const b of [book, ...books, ...trash]) if (b.id === book.id) bygone.add(b);
  books = books.filter((b) => b !== book && b.id !== book.id);
  trash = trash.filter((b) => b !== book && b.id !== book.id);
  if (drop) { sync.drops[book.id] = true; store.set('syncDrops', sync.drops); }
  touch(book.id);
  shelfChannel?.postMessage({ id: book.id, deleted: true, dirty: sync.dirty[book.id] || null });
  renderLibrary();
  renderTrashCount();
}

/**
 * Deleting a book on purpose: it goes to the Trash with everything it has. Its page on the
 * booklog stays (the booklog holds what you read), except for a book on To read that is dropped
 * (`dropped`): its page goes, while it is in the Trash (shelf/publish.py), and comes back when it
 * is put back.
 */
async function trashBook(book, { dropped = false } = {}) {
  book.trashed = new Date().toISOString();
  if (dropped && book.boeken) book.dropped = true;
  books = books.filter((b) => b !== book);
  trash = [book, ...trash.filter((b) => b !== book)];
  const was = dirtyOf([book]);
  touch(book.id, book);
  renderLibrary();
  await writeBooks([book], was);
}

/** Out of the Trash, as it was. A dropped book the booklog has let go of is published again. */
async function putBackBook(book) {
  delete book.trashed;
  if (book.dropped) {
    delete book.dropped;
    if (!book.boeken && R.readingList(book)) book.boekenWanted = true;
  }
  trash = trash.filter((b) => b !== book);
  if (!books.includes(book)) books.push(guarded(book));
  sortBooks();
  const was = dirtyOf([book]);
  touch(book.id, book);
  renderLibrary();
  await writeBooks([book], was);
}

/** Gone for good from the Trash: deleted everywhere. The booklog keeps its pages (a dropped book's are taken off still). */
async function deleteForGood(book) {
  await eraseBook(book, { drop: !!(book.dropped && book.boeken) });
}

/** A book deleted for good, back on the shelf on purpose. */
async function restoreBook(book) {
  if (books.some((b) => b.id === book.id)) return;
  guarded(book);
  if (sync.drops[book.id]) { delete sync.drops[book.id]; store.set('syncDrops', sync.drops); }
  books.push(book);
  sortBooks();
  const was = dirtyOf([book]);
  touch(book.id, book);
  renderLibrary();
  await writeBooks([book], was, { back: true });
}

const sortBooks = () => books.sort((a, b) => (a.added < b.added ? 1 : -1));
/** The Trash, what went last first. */
const byTrashed = (a, b) => (String(a.trashed) < String(b.trashed) ? 1 : -1);

/** Set when the device's storage couldn't be read at the start: then nothing syncs (runSync). */
let storageBroken = false;

/**
 * Deletions waiting from before they were marked (`sync.gone`, 2.53.0): a waiting id with no record
 * at the first start that read the device well. Once, and only then.
 */
function markOldDeletions() {
  if (store.get('syncGoneMarked', false)) return;
  // An empty shelf with books waiting is more likely storage the browser emptied than deletions: wait.
  if (!books.length && !trash.length && Object.keys(sync.dirty).length) return;
  const rows = { book: [...books, ...trash], list: lists, term: terms };
  for (const [kind, dirty] of [['book', sync.dirty], ['list', sync.dirtyLists], ['term', sync.dirtyTerms]]) {
    const have = new Set(rows[kind].map((r) => r.id));
    for (const id of Object.keys(dirty)) if (!have.has(id)) sync.gone[kind][id] = true;
  }
  store.set('syncGone', sync.gone);
  store.set('syncGoneMarked', true);
}

function storageFailed(err) {
  console.error(err);
  toast(t('Could not save to this device’s storage'));
}

/* ───────────────────────── Lists ───────────────────────── */

// A book can be on any number of lists. Lists that share a `group` are either-or: putting
// a book on one takes it off the others (to read / reading / read). `book.lists` maps a
// list id to {at, note}: when the book went on that list, and an optional note for lists
// that ask for one ("lent to …").
const EPOCH = '1970-01-01T00:00:00.000Z';
const { READING, HAVE } = P;
// Every device starts with these, under the same ids, so they are one list everywhere.
// They carry the oldest possible `modified`: any real change, on any device, wins.
const STANDARD_LISTS = [
  { id: 'library', name: 'Library', group: '', noteLabel: '' },
  { id: 'to-read', name: 'To read', group: READING, noteLabel: '' },
  { id: 'reading', name: 'Reading', group: READING, noteLabel: '' },
  { id: 'read', name: 'Read', group: READING, noteLabel: '' },
  { id: 'abandoned', name: 'Did not finish', group: READING, noteLabel: '' },
  { id: 'lent', name: 'Lent out', group: '', noteLabel: 'Lent to' },
];
// The reading lists are part of the app: always there, always one either-or set, never
// renamed or removed. That is what lets a book offer "start reading", "mark as read" and
// "did not finish", and what the booklog's shelves are tied to.
const FIXED = new Map(STANDARD_LISTS.filter((l) => l.group === READING).map((l) => [l.id, l]));

/** The user's lists, in their order. */
let lists = [];
/** What the library shows: one list, or every book when `list` is null. */
// Where you are (the scope): every book, a list (`list`), all series (`seriesIndex`), one
// series (`series`, its name) or one person's books (`author`, the name). Within it, `filters`
// narrow what is shown ({facet: [values]}, see facetsOf) and `sort` orders it ({key, dir};
// null: the order kept for this scope, or its own default, see sortOf).
const NOWHERE = { list: null, series: null, seriesIndex: false, author: null, tag: null };
const view = { ...NOWHERE, filters: {}, sort: null, mode: startLayout(store.get('view', 'list')) };
/** Shows the shelf in another way; list, covers or cards is remembered on this device (layout.js). */
function showAs(mode) {
  view.mode = mode;
  if (toRemember(mode)) store.set('view', toRemember(mode));
}

// The standard lists (and their group and note) are stored under their English names, so
// they are the same list on a Dutch and an English device. Until they are renamed, they
// are shown in the device's language.
const STANDARD_TEXT = new Set([READING, ...STANDARD_LISTS.flatMap((l) => [l.name, l.noteLabel])].filter(Boolean));
// A list word (a list's name, a set's, a note's label) can have a name in each language of
// its own (Settings → Words → Lists): records like {id: "list:Te kopen", kind: "list", value:
// "Te kopen", en: "To buy", nl: "Te kopen"}. The word itself, as stored, never changes.
const listWords = () => (wordCache.list ??= new Map(terms.filter((r) => r?.kind === 'list' && r.value).map((r) => [r.value, r])));
/** A list word's name in `code`: yours, else the app's for a standard word, else '' (a word of your own says nothing in the other language until named). */
function listWordIn(text, code, standardOnly = false) {
  const own = !standardOnly && String(listWords().get(text)?.[code] || '').trim();
  if (own) return own;
  if (STANDARD_TEXT.has(text)) return code === 'nl' ? NL[text] || text : text;
  return '';
}
const show = (text) => (text && listWordIn(text, lang)) || text;
/** What a list is called: a fixed list by its own name in your language, any other as you named it. */
const listName = (l) => (FIXED.has(l.id) ? t(FIXED.get(l.id).name) : show(l.name));

const sortLists = () => lists.sort((a, b) => ((a.order ?? 0) - (b.order ?? 0)) || String(a.name).localeCompare(b.name));
const listById = (id) => lists.find((l) => l.id === id);

/** {listId: {at, note}}: the lists a book is on, its own and its editions'. A book you have read
    and now plan or do another read of is under Read too (works.js: `shelves`). */
const shelves = (book) => W.shelves(book);

/** The lists a book (or, given `ed`, that edition of it with the book's reading status) is on, in list order: [{list, at, note}]. */
function listsOf(book, ed) {
  const on = ed ? { ...R.ownLists(book), ...ed.lists } : shelves(book);
  return lists.filter((l) => on[l.id] && !on[l.id].again).map((l) => ({ list: l, at: on[l.id].at || book.added, note: on[l.id].note || '' }));
}

// Putting books on lists, and marking a copy (places.js), with the lists there are.
const putLists = (book, ed, on) => P.putLists(book, ed, on, { lists });
const putOn = (book, ed, id, at) => P.putOn(book, ed, id, { lists, at });
const place = (on, id, at) => P.place(on, id, { lists, at });
const setHave = (e, have) => P.setHave(e, have, { lists });
const changeCopy = (e, was, is) => P.changeCopy(e, was, is, { lists });

/** A fresh {listId: …} map holding the given lists. */
const placed = (ids) => ids.reduce((on, id) => place(on, id), {});

/** Lists as they are shown: either-or groups kept together, loose lists in between. */
function listSections() {
  const sections = [];
  for (const list of lists) {
    let section = list.group ? sections.find((s) => s.label === list.group) : sections.at(-1);
    if (!section || (!list.group && section.label)) sections.push(section = { label: list.group || '', members: [] });
    section.members.push(list);
  }
  return sections;
}

async function saveList(list) {
  if (!lists.includes(list)) lists.push(list);
  touchList(list.id, list);
  sortLists();
  renderLibrary();
  await DB.lists.put(list).catch(storageFailed);
}

/** Puts back a fixed list that is missing (an older version let them be deleted) or was taken out of its set. */
async function ensureFixedLists() {
  let mended = false;
  const ids = STANDARD_LISTS.map((l) => l.id);
  for (const [id, standard] of FIXED) {
    let list = listById(id);
    if (list && list.group === READING) continue;
    if (!list) {
      const before = listById(ids[ids.indexOf(id) - 1]);
      list = { ...standard, order: before ? (before.order ?? 0) + 0.5 : lists.length };
      lists.push(list);
    } else list.group = READING;
    touchList(id, list);
    await DB.lists.put(list).catch(storageFailed);
    mended = true;
  }
  if (mended) sortLists();
}

async function removeList(list) {
  if (FIXED.has(list.id)) return;
  lists = lists.filter((l) => l.id !== list.id);
  touchList(list.id);
  renderLibrary();
  await DB.lists.del(list.id).catch(storageFailed);
}

async function loadLists() {
  lists = await DB.lists.all();
  if (!lists.length && !store.get('listsSeeded', false)) await seedLists();
  sortLists();
  await ensureFixedLists();
}

async function seedLists() {
  lists = STANDARD_LISTS.map((l, order) => ({ ...l, order, modified: EPOCH }));
  store.set('listsSeeded', true);
  await Promise.all(lists.map((l) => DB.lists.put(l)));
}

/* Series: books that share a `series` name, in the order of their `seriesNumber`. */


/** A book's authors, one by one ("John Scalzi, Wil Wheaton" is two). */
const authorsOf = (b) => String(b.author || '').split(',').map((name) => name.trim()).filter(Boolean);

/* The people of a book: who wrote it, and who drew, coloured, lettered, translated or read
   it. `people` is [{name, role}], the role empty for someone who simply wrote it; `author`
   stays the names of the writers, for lists and searching. A book has the people of its
   latest read, and each read's edition its own: the audiobook has a voice, the paperback not.
   A book that only has `author` (scanned, nothing more said) has those as its people. */
/* Roles are kept in two languages (terms.js): stored as the booklog's Dutch word, shown in the
   language of the app. Your changes to the standard roles, and roles of your own, are `terms`. */
let terms = [];
let roleCache = null;
function termsChanged() { roleCache = null; wordCache = {}; searchCache = new WeakMap(); }
/** The roles, and an index of every way of writing them. */
function roleVocab() {
  if (!roleCache) { const all = T.vocabulary(terms, 'role'); roleCache = { all, by: T.index(all) }; }
  return roleCache;
}
/** A role as stored → as shown ("tekst, beeld" → "writer, artist" in English). */
const roleText = (role) => T.display(role, roleVocab().all, lang, roleVocab().by);
/** A role as typed → as stored ("Narrator" → "stem"; "tekst en beeld" → "tekst, beeld"). */
const roleValue = (role) => T.canonical(role, roleVocab().all, roleVocab().by);
/** People with their roles as stored. */
const rolesStored = (people) => (Array.isArray(people) ? people.map((person) => (person && person.role ? { ...person, role: roleValue(person.role) } : person)) : people);

const WRITER_ROLES = new Set(['auteur', 'auteurs', 'author', 'schrijver', 'tekst', 'writer']);   // as the booklog has it
const isWriter = (person) => !person.role || WRITER_ROLES.has(person.role.trim().toLowerCase());
const peopleOf = (x) => (Array.isArray(x.people) && x.people.length ? x.people : authorsOf(x).map((name) => ({ name, role: '' })));
/** Those who wrote it; where nobody is said to have, everybody. */
const writersIn = (people) => { const wrote = people.filter(isWriter); return (wrote.length ? wrote : people).map((person) => person.name); };
/** The others, by what they did: [[role, [names]]]. */
function contributorsIn(people) {
  const by = new Map();
  if (people.some(isWriter)) for (const person of people) if (!isWriter(person)) (by.get(person.role) || by.set(person.role, []).get(person.role)).push(person.name);
  return [...by];
}
/** Everyone named on a book or on any edition of it, folded for comparing. */
const everyoneIn = (b) => new Set(editionsOf(b).flatMap((e) => (e.people || []).map((person) => fold(person.name))).concat(authorsOf(b).map(fold)));
/** Those on every edition (the writers, a comic's artist), and those on some only (a voice, a translator). */
function peopleSplit(b) {
  const all = editionsOf(b).map((e) => peopleOf({ author: b.author, people: e.people }));
  const key = (person) => `${fold(person.name)}|${person.role || ''}`;
  const common = all[0].filter((person) => all.every((people) => people.some((other) => key(other) === key(person))));
  return { common, own: (e) => peopleOf({ author: b.author, people: e.people }).filter((person) => !common.some((c) => key(c) === key(person))) };
}

/** A name that leads to all of that person's books. */
const personLink = (name) => h('a', {
  class: 'author-link', href: `#/author/${encodeURIComponent(name)}`, text: name,
  onclick: (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;   // let the browser open a new tab
    e.preventDefault();
    leaveFor({ author: name });
  },
});

/** A tag that leads to all the books that have it. */
const tagLink = (slug) => h('a', {
  class: 'author-link', href: `#/tag/${encodeURIComponent(slug)}`, text: tagName(slug),
  onclick: (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    leaveFor({ tag: slug });
  },
});

/** The people editor of a form: a row of name and role each. → { el, first, value() } */
function peopleEditor(people) {
  // The roles (Settings → Words) are offered in the app's language, as are the roles of the people
  // shown; typed in either language, or as the booklog writes them, they are stored as it says.
  const known = new Set(), roles = new Set(roleVocab().all.map((term) => roleText(T.valueOf(term))));
  for (const b of books) for (const x of [{ author: b.author }, ...editionsOf(b)]) for (const person of x.people || peopleOf(x)) known.add(person.name);
  const rows = h('div', { class: 'people-rows' });
  const add = (person = {}) => {
    const name = h('input', { name: 'person', value: person.name || '', placeholder: t('Name'), list: 'peopleNames', autocomplete: 'off', autocapitalize: 'words' });
    const role = h('input', { name: 'role', value: person.role ? roleText(person.role) : '', placeholder: t('role, if any'), list: 'peopleRoles', autocomplete: 'off', autocapitalize: 'none' });
    const row = h('div', { class: 'people-row' }, name, role, h('button', {
      class: 'icon-btn', type: 'button', 'aria-label': t('Remove'), title: t('Remove'),
      onclick: () => { if (rows.children.length > 1) row.remove(); else name.value = role.value = ''; },
    }, icon('x')));
    rows.append(row);
    return name;
  };
  (people.length ? people : [{}]).forEach(add);
  const el = h('div', { class: 'people' }, rows,
    h('button', { class: 'link-btn', type: 'button', onclick: () => add().focus() }, icon('plus'), t('Add a person')),
    h('datalist', { id: 'peopleNames' }, [...known].sort().map((value) => h('option', { value }))),
    h('datalist', { id: 'peopleRoles' }, [...roles].sort().map((value) => h('option', { value }))));
  return {
    el,
    get first() { return rows.querySelector('input'); },
    /** [{name, role}], nobody twice; several names in one field ("A, B") are several people. */
    value() {
      const out = [], seen = new Set();
      for (const row of rows.children) {
        const [name, role] = [...row.querySelectorAll('input')].map((input) => input.value.replace(/\s+/g, ' ').trim());
        for (const one of name.split(',').map((part) => part.trim()).filter(Boolean)) {
          if (!seen.has(fold(one))) { seen.add(fold(one)); out.push({ name: one, role: roleValue(role) }); }
        }
      }
      return out;
    },
  };
}
const seriesOrder = (b) => { const n = parseFloat(b.seriesNumber); return Number.isFinite(n) ? n : Infinity; };
const bySeriesOrder = (a, b) => (seriesOrder(a) - seriesOrder(b)) || (a.added < b.added ? -1 : 1);

/** Every series on the shelf: name → its books, in order. */
function seriesMap() {
  const map = new Map();
  for (const b of books) if (b.series) (map.get(b.series) || map.set(b.series, []).get(b.series)).push(b);
  for (const members of map.values()) members.sort(bySeriesOrder);
  return map;
}

/** Where the address says you are (a saved search's `hash` says it of a place not open). */
function readRoute(hash = location.hash) {
  const part = (s) => { try { return decodeURIComponent(s); } catch { return ''; } };
  Object.assign(view, { ...NOWHERE, filters: {}, sort: null, book: null, at: null });
  const [path, query = ''] = hash.split('?');
  let m;
  if ((m = path.match(/^#\/list\/(.+)$/))) view.list = listById(part(m[1])) ? part(m[1]) : null;
  else if ((m = path.match(/^#\/series\/(.+)$/))) view.series = part(m[1]) || null;
  else if ((m = path.match(/^#\/author\/(.+)$/))) view.author = part(m[1]) || null;
  else if ((m = path.match(/^#\/tag\/(.+)$/))) view.tag = part(m[1]) || null;
  else if (/^#\/series\/?$/.test(path)) view.seriesIndex = true;
  // What narrows the view is in the address too: ?format=audiobook&in:Plaats=<list id>
  // `book` is the book that is open (openBook), not a filter.
  for (const [key, value] of new URLSearchParams(query)) {
    if (key === 'book') view.book = value;
    else if (key === 'at') view.at = value;   // Rond deze datum: the read the journal opens at (aroundRead)
    else (view.filters[key] ||= []).push(value);
  }
  // "Not on the booklog" became "On the booklog": an older address says it the other way round.
  if (view.filters.other) view.filters.other = view.filters.other.map((v) => ({ local: `${NOT}booklog`, [`${NOT}local`]: 'booklog' })[v] || v);
  // Years read are one span; an older address with years one by one becomes the span they cover.
  if (view.filters.year) {
    const span = yearRange(view.filters.year);
    if (span) view.filters.year = [spanValue(span)]; else delete view.filters.year;
  }
}

/** The address of what is showing: the scope, the filters on it and, given its id, the open
    `book`. Always with the page's own path: a public library's page has a <base> elsewhere. */
function addressOf({ book } = {}) {
  const path = view.list ? `#/list/${encodeURIComponent(view.list)}`
    : view.series ? `#/series/${encodeURIComponent(view.series)}`
      : view.author ? `#/author/${encodeURIComponent(view.author)}`
        : view.tag ? `#/tag/${encodeURIComponent(view.tag)}`
          : view.seriesIndex ? '#/series' : '';
  const pairs = Object.entries(view.filters).flatMap(([key, values]) => values.map((value) => [key, value]));
  if (view.at) pairs.push(['at', view.at]);
  if (book) pairs.push(['book', book]);
  const query = new URLSearchParams(pairs).toString();
  return location.pathname + location.search + (path || (query ? '#/' : '')) + (query ? `?${query}` : '');
}

/** Open every book (null), a list (its id), all series ({seriesIndex: true}), one ({series: name}), an author's
    books ({author: name}) or a tag's ({tag: slug}). `keep`: with what is typed in the search. */
function setView(target, { keep = false } = {}) {
  // Going somewhere else ends selecting books (it is a step in history of its own).
  if (picking.on) { closeLayersThen(() => setView(target, { keep })); return; }
  const wasSeries = view.seriesIndex || view.series || view.author || view.tag;
  // Another place: its own filters, and the order kept for it.
  Object.assign(view, { ...NOWHERE, filters: {}, sort: null, at: null });
  if (typeof target === 'string') view.list = listById(target) ? target : null;
  else if (target?.series) view.series = target.series;
  else if (target?.seriesIndex) view.seriesIndex = true;
  else if (target?.author) view.author = target.author;
  else if (target?.tag) view.tag = target.tag;
  const leaving = { q: $('search').value, y: Math.round(window.scrollY), mode: view.mode };
  if (!keep && (wasSeries || view.seriesIndex || view.series || view.author || view.tag)) $('search').value = '';   // what you looked for among series isn't what you look for in one
  const address = addressOf();
  // Every view is a step in the browser's history, so Back always returns to the one before
  // (and only leaves the app from where you came in). Opening the view you are on adds nothing.
  // The step left keeps what it showed (backTo): the search, how far down, the layout.
  if (new URL(address, location.href).href !== location.href) {
    history.replaceState({ ...history.state, view: true, ...leaving }, '');
    history.pushState({ view: true }, '', address);
  }
  renderLibrary();
  if (window.scrollY > $('lists').offsetTop) window.scrollTo(0, 0);
}

/** From a book's page (or another sheet) to a view: what is open closes first. Back comes to
    the view the book was opened from, not to the book's page: that is where you were. */
function leaveFor(target) {
  closeLayersThen(() => setView(target));
}

/** Back (or Forward) arrived at a view: as it was left, with its search, its layout, as far down. */
function backTo(state) {
  readRoute();
  if (typeof state?.q === 'string') $('search').value = state.q;
  // Covers on an author's page, say, and Back: the list you came from as you had it.
  if (VIEWS.includes(state?.mode) && state.mode !== view.mode) showAs(state.mode);
  if (STATS_FORMS.includes(state?.form)) journal.form = state.form;
  if (typeof state?.kind === 'string') journal.kind = state.kind;
  renderLibrary();
  const y = state?.y || 0;
  // The shelf is drawn a page at a time: enough of it to get as far down as before.
  for (let i = 0; i < 100 && $('more') && document.documentElement.scrollHeight < y + window.innerHeight; i++) appendRows();
  window.scrollTo(0, y);
  // Left from a book's page (Rond deze datum): its page again, over the view it was opened from.
  const reopen = typeof state?.reopen === 'string' && books.find((b) => b.id === state.reopen);
  if (reopen) openBook(reopen);
}

/**
 * Rond deze datum (follow-up review of 3.18.0, 3.3): the journal of every book, at `read` of
 * `book` (its event on `day`, else its end, else its start), lit for a moment. A step in history
 * of its own: Back comes to where you were, as far down, with the book's page open again if it
 * was. From there, another book and another read: wandering through what you read by association.
 */
function aroundRead(book, read, day = null) {
  const from = bookPageOpen() && openedBook?.id === book.id ? book.id : null;
  closeLayersThen(() => {
    // What Statistics showed is kept with the step too: the journal opened at a read, and the
    // calendar from there, are not a choice made for next time.
    const leaving = { q: $('search').value, y: Math.round(window.scrollY), mode: view.mode, form: journal.form, kind: journal.kind, ...(from && { reopen: from }) };
    Object.assign(view, { ...NOWHERE, filters: {}, sort: null, at: [book.id, read.id, day].filter(Boolean).join('|') });
    $('search').value = '';
    history.replaceState({ ...history.state, view: true, ...leaving }, '');
    history.pushState({ view: true }, '', addressOf());
    showAs('stats');
    journal.form = 'events';
    journal.jump = true;
    journal.arriving = true;
    renderLibrary();
  });
}

/** An address opened at a read (a reload, a link): the journal at it, brought into view. */
function openedAt() {
  if (!view.at) return;
  view.mode = 'stats';
  journal.form = 'events';
  journal.jump = true;
  journal.arriving = true;
}

/** The event `view.at` names among `events` (eventsOf): of its book and read, on the day it gives,
    else where the read ended, else where it began. */
function eventAt(events) {
  if (!view.at) return null;
  const [book, read, day] = view.at.split('|');
  const of = events.filter((e) => e.book.id === book && e.read.id === read);
  return of.find((e) => e.day === day) || of.find((e) => e.kind !== 'started') || of[0] || null;
}

/** Arriving at a read (aroundRead, an address): once, before the journal's choices are drawn, the
    kind becomes Everything if the one chosen hides the event (review of 3.19.0, 2). Later the kind is yours. */
function arriveAt(rows, within) {
  if (!journal.arriving) return;
  journal.arriving = false;
  const named = eventAt(J.eventsOf(rows, within));
  if (named && journal.kind !== 'all' && named.kind !== journal.kind) journal.kind = 'all';
}

/** The journal no longer at a read: the address says so, in the same step of history. */
function leaveAt() {
  if (!view.at) return;
  view.at = null;
  journal.jump = false;
  history.replaceState(history.state, '', addressOf());
}

/** Whether a read has a place in the journal: it ended on a day, a month or a year, or said the day it began. */
const inJournal = (read) => ((read.state === 'finished' || read.state === 'abandoned') && /^\d{4}(-\d\d){0,2}$/.test(read.date || '')) || isDay(read.started);

/** The same place, narrowed or ordered differently. It is still that place: no new step in history. */
function refine({ filters, sort } = {}) {
  if (filters) picking.only = false;   // a filter chosen again: the view as filtered, not only the selected books
  if (filters) view.filters = Object.fromEntries(Object.entries(filters).filter(([, values]) => values.length));
  if (sort) {
    view.sort = sort;
    store.set('sorts', { ...store.get('sorts', {}), [scopeKey()]: sort });
  }
  history.replaceState(history.state, '', addressOf());
  renderLibrary();
}

/* ───────────────────────── Sync (optional account) ───────────────────────── */

// Signing in keeps a copy of the shelf on the server, so it can be opened on other devices.
// Every change stamps the book with `modified` and is remembered in `sync.dirty` until the
// server has it; the newest change to a book wins. Deleted books are sent as tombstones.
// The lists themselves (names, order, groups) sync the same way, next to the books.
const sync = {
  user: store.get('syncUser', null),
  cursor: store.get('syncCursor', null),   // server time of the last completed sync
  dirty: store.get('syncDirty', {}),       // book id → `modified` of a change not yet on the server
  listsCursor: store.get('syncListsCursor', null),
  drops: store.get('syncDrops', {}),       // ids of deleted books that were dropped, until the server knows
  // {book, list, term}: ids deleted here, until the server knows. Only these go as deletions: a waiting
  // record that just isn't there (storage couldn't read it) is not sent (sync.js).
  gone: { book: {}, list: {}, term: {}, ...store.get('syncGone', {}) },
  // Book id → the `modified` of the server's copy a waiting change started from: what two devices'
  // changes are put together against when the other one's wins (mergeAside, merge.js).
  bases: store.get('syncBases', {}),
  dirtyLists: store.get('syncDirtyLists', {}),
  termsCursor: store.get('syncTermsCursor', null),
  dirtyTerms: store.get('syncDirtyTerms', {}),
  last: store.get('syncLast', null),       // when the last sync finished (this device's clock)
  error: '',
  assistant: store.get('assistant', false),   // whether the server can propose books from a description
  hardcover: store.get('hardcover', false),   // whether the server can say a series' volumes (Hardcover)
  jobs: store.get('serverJobs', null),         // staff only: what the server does by the clock, as of the last sync ([{name, done, ran, error, late}])
  backup: store.get('serverBackup', null),     // staff only: when the server's nightly copy last ran ({made, checked})
  refused: store.get('syncRefused', {}),       // {books, lists, terms: [{id, reason}]}: what the server would not keep; it stays waiting
  // A change made here that another device's later change overruled, kept until you choose
  // (keepAside): [{kind, id, at, theirs, mine}]. Kept on this device whatever else happens.
  aside: store.get('syncAside', []),
  quiet: store.get('syncQuiet', {}),           // {book, list, term: {id: modified}}: offered only to fill a sign-in, not changed here
  newlyAside: [],
  running: null, again: false, timer: 0,
  box: null,                               // the account section, while the settings sheet shows it
};

function saveSyncState() {
  store.set('syncUser', sync.user);
  store.set('syncCursor', sync.cursor);
  store.set('syncDirty', sync.dirty);
  store.set('syncListsCursor', sync.listsCursor);
  store.set('syncDirtyLists', sync.dirtyLists);
  store.set('syncTermsCursor', sync.termsCursor);
  store.set('syncDirtyTerms', sync.dirtyTerms);
  store.set('syncLast', sync.last);
  store.set('syncDrops', sync.drops);
  store.set('syncGone', sync.gone);
  store.set('syncBases', sync.bases);
  store.set('syncRefused', sync.refused);
  store.set('syncQuiet', sync.quiet);
}

const refusedCount = () => ['books', 'lists', 'terms'].reduce((n, kind) => n + (sync.refused[kind]?.length || 0), 0);

/** A local write that failed during a sync: it stops the sync before its cursor moves on. */
const storageError = (cause) => Object.assign(new Error(t('Could not save to this device’s storage')), { cause, storage: true });

const waitingChanges = () => Object.keys(sync.dirty).length + Object.keys(sync.dirtyLists).length + Object.keys(sync.dirtyTerms).length;

/** Record a change to a book (pass the book) or its deletion (pass only the id). */
function touch(id, book) {
  if (VISITING) throw readOnly();
  const now = new Date().toISOString();
  noteBase(book);
  if (book) book.modified = now;
  sync.dirty[id] = now;
  store.set('syncDirty', sync.dirty);
  markGone('book', id, !book);
  scheduleSync();
}

/** The first change to a book since the server last had it: remember which copy it started from. */
function noteBase(book) {
  if (!book?.modified || book.id in sync.dirty || sync.bases[book.id] === book.modified) return;
  sync.bases[book.id] = book.modified;
  store.set('syncBases', sync.bases);
}

/** Says that a record was deleted here (or, `false`, that it is here again): only that is sent as a deletion. */
function markGone(kind, id, deleted) {
  if (!deleted && !sync.gone[kind][id]) return;
  if (deleted) sync.gone[kind][id] = true; else delete sync.gone[kind][id];
  store.set('syncGone', sync.gone);
}

/** The same for a list. */
function touchList(id, list) {
  if (VISITING) throw readOnly();
  const now = new Date().toISOString();
  if (list) list.modified = now;
  sync.dirtyLists[id] = now;
  store.set('syncDirtyLists', sync.dirtyLists);
  markGone('list', id, !list);
  scheduleSync();
}

/** The same for a term (terms.js). */
function touchTerm(id, term) {
  if (VISITING) throw readOnly();
  const now = new Date().toISOString();
  if (term) term.modified = now;
  sync.dirtyTerms[id] = now;
  store.set('syncDirtyTerms', sync.dirtyTerms);
  markGone('term', id, !term);
  scheduleSync();
}

function scheduleSync(ms = 1500) {
  if (!sync.user || VISITING) return;
  clearTimeout(sync.timer);
  sync.timer = setTimeout(() => runSync(), ms);
}

function csrfToken() {
  return decodeURIComponent((document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/) || [])[1] || '');
}

async function api(path, data) {
  const url = abs('api/' + path);
  const post = () => fetch(url, {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrfToken() },
    body: JSON.stringify(data),
  });
  let res;
  if (data === undefined) {
    res = await fetch(url, { credentials: 'same-origin', cache: 'no-store' });
  } else {
    if (!csrfToken()) await fetch(abs('api/session'), { credentials: 'same-origin', cache: 'no-store' });
    res = await post();
    // No or stale CSRF cookie: fetch a fresh one and try once more.
    if (res.status === 403) { await fetch(abs('api/session'), { credentials: 'same-origin', cache: 'no-store' }); res = await post(); }
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ? t(json.error) : t('Server error {n}', { n: res.status })), { status: res.status });
  return json;
}

const time = (iso) => Date.parse(iso) || 0;

async function runSync({ loud = false } = {}) {
  if (!sync.user || VISITING) return;
  // What this device holds couldn't be read: syncing now would tell the server it has nothing.
  if (storageBroken) { if (loud) toast(t('This device’s storage couldn’t be read — reload Folio before syncing')); return; }
  if (navigator.onLine === false) { if (loud) toast(t('You’re offline — changes will sync later')); return; }
  if (sync.running) { sync.again = true; return sync.running; }
  clearTimeout(sync.timer);
  sync.running = (async () => {
    try {
      // The order of things (batches, what counts as kept, when a cursor moves) is sync.js's.
      const { newlyRefused } = await Sync.syncRounds(sync, {
        rows: {
          book: () => [...books, ...trash],   // a trashed book is a record too
          list: () => lists,
          term: () => terms.map((term) => ({ ...term, value: term.value || T.valueOf(term) })),
        },
        // 2: books with editions (works.js); 3: books in the Trash; 4: books with their reads (3.0). A server that has them
        // refuses copies of the app from before. Books go and come with their reads, as the app keeps them since 3.13.0
        // (one that comes otherwise is made reads: works.js asReads).
        send: async (body) => {
          const out = { schema: 5, ...body, ...(Array.isArray(body.changes) && { changes: body.changes.map((c) => (c?.book ? { ...c, book: W.asReads(c.book) } : c)) }) };
          const res = await api('sync', out);
          if (Array.isArray(res?.changes)) res.changes = res.changes.map((c) => (c?.book ? { ...c, book: W.asReads(c.book) } : c));
          return res;
        },
        signedIn: () => !!sync.user,
        apply: { book: applyRemote, list: applyRemoteLists, term: applyRemoteTerms },
        answered: (res) => {
          if ('assistant' in res && sync.assistant !== !!res.assistant) {
            sync.assistant = !!res.assistant;
            store.set('assistant', sync.assistant);
            renderLibrary();
          }
          if (sync.hardcover !== !!res.hardcover) {
            sync.hardcover = !!res.hardcover;
            store.set('hardcover', sync.hardcover);
            renderLibrary();
          }
          if ('backup' in res) { sync.backup = res.backup; store.set('serverBackup', sync.backup); }
          if ('jobs' in res) { sync.jobs = res.jobs; store.set('serverJobs', sync.jobs); }
          // A quiet offer stops being one once it is no longer waiting as offered.
          for (const [kind, dirty] of [['book', sync.dirty], ['list', sync.dirtyLists], ['term', sync.dirtyTerms]]) {
            for (const id of Object.keys(sync.quiet[kind] || {})) if (dirty[id] !== sync.quiet[kind][id]) delete sync.quiet[kind][id];
          }
          // A change the server has stops having a base; the next one starts from the copy it kept.
          for (const id of Object.keys(sync.bases)) if (!(id in sync.dirty)) delete sync.bases[id];
          sync.last = new Date().toISOString();
          sync.error = '';
          saveSyncState();
          renderAccount();   // the count waiting goes down batch by batch
        },
      });
      if (!sync.user) return;   // signed out meanwhile
      const merged = [], aside = [];
      for (const entry of sync.newlyAside.splice(0)) ((await mergeAside(entry)) ? merged : aside).push(entry);
      const refused = refusedCount();
      if (merged.length) {
        const one = merged.length === 1 && books.find((b) => b.id === merged[0].id);
        toast(one ? t('{title} was changed here and on another device: both changes are kept.', { title: asideName(merged[0]) })
          : t('{n} were changed here and on another device: both changes are kept.', { n: plural(merged.length, 'book') }),
        { ...(one && { action: t('Show'), onAction: () => openBook(one) }), ms: 6000 });
      }
      if (aside.length) {
        const one = aside.length === 1 && aside[0].kind === 'book' && books.find((b) => b.id === aside[0].id);
        toast(aside.length === 1
          ? t('{title} was also changed on another device, later. What you changed here is kept aside.', { title: asideName(aside[0]) })
          : t('{n} made here were overruled by later ones on another device. Yours are kept aside.', { n: plural(aside.length, 'change') }),
        { action: t('Show'), ms: 10000, onAction: () => (one ? openBook(one) : openSettings()) });
      } else if (refused && (loud || newlyRefused)) toast(t('Synced, but the server didn’t accept {n}', { n: plural(refused, 'change') }), { action: t('Show'), onAction: openSettings });
      else if (loud) toast(t('Shelf synced'));
    } catch (err) {
      if (err.status === 401) {
        forgetAccount();
        toast(t('Signed out — sign in again to keep syncing'), { action: t('Sign in'), onAction: openSettings });
      } else if (err.storage) {
        // What was saved is kept; the cursor of what wasn't stays put, so the next sync brings it again.
        console.error(err.cause);
        sync.error = err.message;
        saveSyncState();
        toast(sync.error);
      } else {
        sync.error = err.status ? err.message : t('Couldn’t reach the server');
        if (loud) toast(sync.error);
      }
    } finally {
      sync.running = null;
      renderAccount();
    }
  })();
  return sync.running;
}

/** Bring changes made on other devices into this one. */
async function applyRemote(changes, overruled = new Set()) {
  if (!changes.length) return;
  let failed = null;
  const keep = (write) => write.catch((err) => { failed ??= err; });
  for (const c of changes) {
    // A newer change made here wins; it goes up on the next round.
    if (sync.dirty[c.id] && time(sync.dirty[c.id]) >= time(c.modified)) continue;
    const local = books.find((b) => b.id === c.id) || trash.find((b) => b.id === c.id);
    if (local && overruled.has(c.id)) keepAside('book', local, c);
    if (c.deleted) {
      // Taken off the disk even when it is already gone from memory: a deletion whose write failed
      // comes again with the next sync (the cursor stayed), and only the disk still has the book.
      if (local) {
        books = books.filter((b) => b !== local);
        trash = trash.filter((b) => b !== local);
        bygone.add(local);
      }
      await keep(DB.del(c.id));
    } else {
      // A server that has not converted the shelf yet sends books in the old shape: made new here.
      const book = ours(W.upgrade({ ...c.book, id: c.id, modified: c.modified }, statusIds()));
      if (local) W.intoPlace(local, book);   // the same objects: an open form may hold the book, one of its editions or a read
      // In the Trash or on the shelf, as the other device left it.
      const kept = local || book;
      books = books.filter((b) => b !== kept);
      trash = trash.filter((b) => b !== kept);
      (kept.trashed ? trash : books).push(kept);
      await keep(DB.put(kept, { back: true }));
    }
  }
  sortBooks();
  trash.sort(byTrashed);
  renderLibrary();
  renderTrashCount();
  // The open page of a book a sync changed shows it as it is now (a form open on it stays).
  if (changes.some((c) => c.id === openedBook?.id)) showAgain(openedBook);
  if (failed) throw storageError(failed);
}

async function applyRemoteLists(changes, overruled = new Set()) {
  if (!changes.length) return;
  let failed = null;
  const keep = (write) => write.catch((err) => { failed ??= err; });
  for (const c of changes) {
    if (sync.dirtyLists[c.id] && time(sync.dirtyLists[c.id]) >= time(c.modified)) continue;
    const local = listById(c.id);
    if (local && overruled.has(c.id)) keepAside('list', local, c);
    if (c.deleted) {
      if (local && FIXED.has(c.id)) { touchList(c.id, local); continue; }   // a fixed list stays, and is said to stay
      if (local) lists = lists.filter((l) => l !== local);
      await keep(DB.lists.del(c.id));   // as for a book: also when only the disk still has it
    } else {
      const list = { ...c.list, id: c.id, modified: c.modified };
      if (local) {
        for (const k of Object.keys(local)) delete local[k];
        Object.assign(local, list);
      } else {
        lists.push(list);
      }
      await keep(DB.lists.put(local || list));
    }
  }
  sortLists();
  await ensureFixedLists();
  renderLibrary();
  if (failed) throw storageError(failed);
}

async function applyRemoteTerms(changes, overruled = new Set()) {
  if (!changes.length) return;
  let failed = null;
  const keep = (write) => write.catch((err) => { failed ??= err; });
  for (const c of changes) {
    if (sync.dirtyTerms[c.id] && time(sync.dirtyTerms[c.id]) >= time(c.modified)) continue;
    const local = terms.find((term) => term.id === c.id);
    if (local && overruled.has(c.id)) keepAside('term', local, c);
    if (c.deleted) {
      if (local) terms = terms.filter((term) => term !== local);
      await keep(DB.terms.del(c.id));   // as for a book: also when only the disk still has it
    } else {
      const term = { ...c.term, id: c.id, modified: c.modified };
      if (local) { for (const k of Object.keys(local)) delete local[k]; Object.assign(local, term); } else terms.push(term);
      await keep(DB.terms.put(local || term));
    }
  }
  termsChanged();
  renderLibrary();
  if (failed) throw storageError(failed);
}

/* A change overruled by another device's later one: kept aside until you choose. */

// What the server or the booklog keeps up to date by itself: a difference there is nothing of yours.
const BOOKKEEPING = new Set(['modified', 'boekenState', 'boekenError', 'sum']);
/** Two copies of a record as you made them, compared whatever the order of their keys. */
const asYouMadeIt = (x) => (Array.isArray(x) ? x.map(asYouMadeIt)
  : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).filter((k) => !BOOKKEEPING.has(k)).sort().map((k) => [k, asYouMadeIt(x[k])]))
    : x);
const sameAsMade = (a, b) => JSON.stringify(asYouMadeIt(a)) === JSON.stringify(asYouMadeIt(b));

/**
 * The record `local` is about to be replaced by `c`, another device's later change (or its
 * deletion): what was changed here is kept aside, unless it is the same as what comes.
 */
function keepAside(kind, local, c) {
  if (!c.deleted && sameAsMade(local, c[kind])) return;
  const entry = { kind, id: c.id, at: new Date().toISOString(), theirs: c.modified, deleted: !!c.deleted, mine: structuredClone(local),
    ...(kind === 'book' && sync.bases[c.id] && { base: sync.bases[c.id] }) };
  sync.aside = [...sync.aside.filter((x) => !(x.kind === kind && x.id === c.id && sameAsMade(x.mine, local))), entry];
  store.set('syncAside', sync.aside);
  sync.newlyAside.push(entry);
}

/** The lists that are either-or, each as its ids: the reading status, and every group of the user's. */
function listGroups() {
  const groups = new Map();
  for (const l of lists) if (l.group) groups.set(l.group, [...(groups.get(l.group) || []), l.id]);
  return [...groups.values()];
}

/**
 * A book changed here and, later, on another device: the two put together (merge.js) against the
 * copy both started from, which the server still has (`entry.base`, api/history). `prefer`: whose
 * change holds where both changed the same thing. Without conflicts after a sync (`prefer`
 * 'theirs'), it is done and the copy aside goes. → true when the book holds both now.
 */
async function mergeAside(entry, prefer = 'theirs') {
  if (entry.kind !== 'book' || entry.deleted || !entry.base) return false;
  const book = books.find((b) => b.id === entry.id) || trash.find((b) => b.id === entry.id);
  if (!book) return false;
  let base;
  try { base = (await api('history', { id: entry.id, at: entry.base })).book; } catch { return false; }
  if (!base) { entry.unmerged = true; return false; }
  // The server's history gives a book as kept before, and a copy put aside before 3.13.0 is so too: as reads, all three.
  const { book: both, conflicts } = merge3(W.asReads(W.upgrade(base, statusIds())), W.asReads(entry.mine), book, { prefer, groups: listGroups() });
  if (conflicts.length && prefer === 'theirs') {
    // Both changed the same thing: you choose (Use mine keeps the rest of theirs too).
    entry.conflicts = conflicts;
    store.set('syncAside', sync.aside);
    showAgain(book);   // saying what both changed
    return false;
  }
  settleRating(both);
  for (const key of Object.keys(book)) delete book[key];
  Object.assign(book, both);
  // On the shelf or in the Trash, as the two together say.
  books = books.filter((b) => b !== book);
  trash = trash.filter((b) => b !== book);
  (book.trashed ? trash : books).push(book);
  sortBooks();
  await saveBook(book);
  await beat(entry, book, sync.dirty, 'syncDirty', DB);
  dropAside(entry);
  // Its open page shows the two together (a form open on it stays).
  showAgain(book);
  return true;
}

/** Where two devices changed the same thing (merge.js paths), in a few words. */
function conflictWords(paths) {
  const words = paths.map((path) => {
    const [top, , field, part] = path.split('.');
    if (top === 'reviews') return { rating: t('rating'), date: t('reading date') }[field] || t('review');
    if (top === 'synopsis' || top === 'synopsisRef') return t('review');   // the book's note, a review as kept before
    if (top === 'reads') return field === 'date' ? t('reading date') : field === 'review' ? (part === 'rating' ? t('rating') : t('review'))
      : ['state', 'listed'].includes(field) ? t('reading status or lists') : t('review');
    if (top === 'editions' && field === 'have') return t('whether a copy is gone, or where it is');
    return { lists: t('reading status or lists'), editions: t('editions'), title: t('title or writers'), author: t('title or writers'),
      categories: t('categories or tags'), tags: t('categories or tags') }[top] || t('other details');
  });
  return [...new Set(words)].join(', ');
}

/** What a kept-aside copy is, by name. */
function asideName(entry) {
  if (entry.kind === 'book') return displayTitle(entry.mine) || t('Unknown book');
  if (entry.kind === 'list') return entry.mine.name || entry.id;
  return entry.mine.value || T.valueOf(entry.mine) || entry.id;
}

/** In a few words, what the copy kept aside has that the one kept now doesn't. */
function asideWhat(entry) {
  if (entry.deleted) return t('deleted on the other device');
  const now = entry.kind === 'book' ? books.find((b) => b.id === entry.id) || trash.find((b) => b.id === entry.id)
    : entry.kind === 'list' ? listById(entry.id) : terms.find((x) => x.id === entry.id);
  if (!now) return '';
  return entry.kind === 'book' ? bookDiffers(entry.mine, now) : t('other details');
}

/** In a few words, what two copies of a book differ in (a copy kept aside, an earlier version). */
function bookDiffers(mine, now) {
  mine = W.asReads(mine);   // a copy put aside, or a version from the server's history, as kept before 3.13.0
  const said = [];
  const differ = (key) => !sameAsMade(mine[key], now[key]);
  const theirs = new Map(R.reviewsOf(now).map((r) => [r.id, r]));
  for (const r of R.reviewsOf(mine)) {
    const o = theirs.get(r.id);
    if (!o) { said.push(t('review')); continue; }
    if ((r.text || '') !== (o.text || '')) said.push(t('review'));
    if ((r.rating ?? null) !== (o.rating ?? null)) said.push(t('rating'));
    if ((r.date || '') !== (o.date || '')) said.push(t('reading date'));
  }
  const ours = new Set(R.reviewsOf(mine).map((r) => r.id));
  if (R.reviewsOf(now).some((r) => !ours.has(r.id))) said.push(t('review'));
  if (differ('title') || differ('author')) said.push(t('title or writers'));
  if (differ('lists') || !sameAsMade(W.shelves(mine), W.shelves(now))) said.push(t('reading status or lists'));
  if (differ('editions')) said.push(t('editions'));
  if (differ('categories') || differ('tags')) said.push(t('categories or tags'));
  return [...new Set(said)].join(', ') || t('other details');
}

/* ───────────────────────── Earlier versions ─────────────────────────

   The server keeps what a book was before each change it stored (models.BookVersion: the last 20,
   and all of the last 30 days), whoever made it: this device, another one, the booklog import,
   publishing. A book's page shows them, signed in, and brings one back as a change made now. */

// What a book has from the booklog and the Trash stays as it is now: an earlier version brings
// back what you wrote and chose, not an older state of its post (which would publish it again).
const KEPT_AS_NOW = ['boeken', 'url', 'boekenState', 'boekenError', 'boekenWanted', 'trashed', 'dropped'];
const REVIEW_POST = ['boeken', 'url', 'sum'];

/** Version `old` of a book, with what it has from the booklog and the Trash as `now` has it. */
function asItIsNow(old, now) {
  const out = W.asReads(structuredClone(old));   // the server's history gives a book as kept before 3.13.0
  for (const key of KEPT_AS_NOW) { if (key in now) out[key] = structuredClone(now[key]); else delete out[key]; }
  // Each read's post (and the sentence's) as the book has it now.
  const posts = new Map([...(now.reads || []), ...(now.synopsisRef ? [now.synopsisRef] : [])].map((r) => [r.id, r]));
  for (const r of [...(out.reads || []), ...(out.synopsisRef ? [out.synopsisRef] : [])]) {
    const post = posts.get(r.id);
    for (const key of REVIEW_POST) { if (post && key in post) r[key] = post[key]; else delete r[key]; }
  }
  out.id = now.id;
  W.settle(out, statusIds());   // as the device keeps a book (a copy the server wrote may be put otherwise)
  return out;
}

/* ───────────────────────── Where details come from ─────────────────────────

   Each edition notes where its publisher, year, pages and language came from (`from`), and a
   book where its original language and categories did (`workFrom`): works.js SOURCED. What you
   set or took away by hand is "you", and no lookup or server job fills it again until it is
   unlocked here. A cover says it itself: a photograph, a picture you chose, an address. */
const SOURCE_NAME = {
  you: () => t('set by you'), google: () => 'Google Books', openlibrary: () => 'Open Library', 'openlibrary-work': () => t('Open Library, from the work’s other editions'),
  kb: () => 'KB', bnf: () => 'BnF', hardcover: () => 'Hardcover', wikidata: () => 'Wikidata', audible: () => 'Audible', isbn: () => t('its ISBN'),
  assistant: () => t('the assistant'), shelf: () => t('your other books by the writer'), catalogue: () => t('a catalogue'),
  original: () => t('its original title'), title: () => t('another edition by its title'), series: () => t('the rest of the series'),
};
const sourceName = (source) => (SOURCE_NAME[source] ? SOURCE_NAME[source]() : source);
const COVER_HOSTS = [['openlibrary.org', 'Open Library'], ['books.google', 'Google Books'], ['googleusercontent', 'Google Books'], ['media-amazon', 'Amazon'],
  ['images-amazon', 'Amazon'], ['audible', 'Audible'], ['hardcover', 'Hardcover'], ['boeken.tsuk.org', () => t('the booklog')], ['goodreads', 'Goodreads'], ['wikimedia', 'Wikimedia']];
/** Where an edition's cover came from, as far as it says. */
function coverFrom(e) {
  if (e.coverPhoto) return t('your photograph');
  if (!e.coverSource && (e.thumb || e.coverOriginal)) return t('a picture you chose');
  const url = String(e.coverSource || '');
  if (!url) return '';
  const known = COVER_HOSTS.find(([part]) => url.includes(part));
  if (known) return typeof known[1] === 'function' ? known[1]() : known[1];
  try { return new URL(url, location.href).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function openSources(book, back) {
  const body = h('div');
  const unlock = async (x, key, field) => {
    const sources = { ...(x[field] || {}) };
    delete sources[key];
    if (Object.keys(sources).length) x[field] = sources; else delete x[field];
    await saveBook(book);
    draw();
    toast(t('Lookups may fill it again'));
  };
  const row = (label, value, x, key, field) => {
    const source = x[field]?.[key];
    return h('div', { class: 'source-row' },
      h('dt', { text: label }),
      h('dd', null,
        h('span', { class: 'source-value', text: value || '—' }),
        h('span', { class: 'source-from' }, source === W.YOU ? t('set by you') : source ? t('from {source}', { source: sourceName(source) }) : t('not recorded'),
          source === W.YOU && [' · ', h('button', { class: 'link-btn', type: 'button', text: t('Unlock'), title: t('Let lookups and the server fill it when it is empty'), onclick: () => unlock(x, key, field) })])));
  };
  function draw() {
    fill(body,
      h('div', { class: 'sheet-section' },
        h('h3', { text: t('The book') }),
        h('dl', { class: 'sources' },
          row(t('Original language'), book.originalLanguage ? languageName(book.originalLanguage) : '', book, 'originalLanguage', 'workFrom'),
          row(t('Categories'), (book.categories || []).map(categoryName).join(', '), book, 'categories', 'workFrom'))),
      editionsOf(book).map((e) => h('div', { class: 'sheet-section' },
        h('h3', { text: editionLine(e, book) || formatName(formatOf({ ...e, boeken: book.boeken })) || t('Edition') }),
        h('dl', { class: 'sources' },
          row(t('Publisher'), e.publisher, e, 'publisher', 'from'),
          row(t('Year'), yearOf(e.date) || e.date, e, 'date', 'from'),
          e.pages || e.from?.pages ? row(t('Pages'), e.pages ? String(e.pages) : '', e, 'pages', 'from') : null,
          row(t('Language'), e.language ? languageName(e.language) : '', e, 'language', 'from'),
          h('div', { class: 'source-row' }, h('dt', { text: t('Cover') }),
            h('dd', null, h('span', { class: 'source-value', text: e.cover || e.thumb ? '' : '—' }),
              h('span', { class: 'source-from', text: coverFrom(e) ? t('from {source}', { source: coverFrom(e) }) : e.cover || e.thumb ? t('not recorded') : '' })))))));
  }
  draw();
  sheet.open(h('div', null,
    sheetHead(t('Where details come from'), displayTitle(book)),
    h('p', { class: 'sheet-note', text: t('What you change by hand is yours: lookups and the server’s jobs only fill what is empty, and never what you set or cleared. Details from before 2.57 say nothing.') }),
    body,
    h('div', { class: 'btn-row sheet-actions' }, h('button', { class: 'btn btn-outline', type: 'button', text: t('Back'), onclick: back }))));
}

function openHistory(book, back) {
  const list = h('div', { class: 'stack' }, h('p', { class: 'sheet-note', text: t('Looking…') }));
  sheet.open(h('div', null,
    sheetHead(t('Earlier versions'), displayTitle(book)),
    h('p', { class: 'sheet-note', text: t('What this book was before each change the server stored, newest first. Bringing one back is a change made now, with Undo; its booklog page stays as it is.') }),
    list,
    h('div', { class: 'btn-row sheet-actions' }, h('button', { class: 'btn btn-outline', type: 'button', text: t('Back'), onclick: back }))));
  api('history', { id: book.id }).then(({ versions }) => {
    const now = books.find((b) => b.id === book.id) || book;
    const shown = (versions || []).filter((v) => v.book && !sameAsMade(asItIsNow(v.book, now), now));
    if (!shown.length) { fill(list, h('p', { class: 'sheet-note', text: t('No earlier versions on the server.') })); return; }
    fill(list, h('ul', { class: 'aside-list' }, shown.map((v) => versionRow(book, v, now, back))));
  }, (err) => fill(list, h('p', { class: 'field-error', text: err.status ? err.message : t('Couldn’t reach the server') })));
}

function versionRow(book, v, now, back) {
  const when = new Date(v.at).toLocaleString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const by = { device: t('saved on a device'), server: t('changed by the server') }[v.by];
  // A review whose text is not the one now: shown, as that is what one comes here for.
  const theirs = new Map(R.reviewsOf(now).map((r) => [r.id, r]));
  const texts = R.reviewsOf(W.asReads(v.book)).filter((r) => r.text?.trim() && r.text !== theirs.get(r.id)?.text);
  return h('li', { class: 'aside-row' },
    h('p', { class: 'sheet-note' },
      h('strong', { text: t('Until {when}', { when }) }), by && ` — ${by}`,
      h('small', { text: ` (${t('differs in: {what}', { what: bookDiffers(v.book, now) })})` })),
    texts.map((r) => h('blockquote', { class: 'version-text', text: r.text.length > 400 ? `${r.text.slice(0, 400)}…` : r.text })),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Bring this back'), onclick: () => bringBack(book, v, back) })));
}

async function bringBack(book, v, back) {
  const live = books.find((b) => b.id === book.id);
  if (!live) return;
  const before = structuredClone(live);
  const put = async (copy) => { for (const key of Object.keys(live)) delete live[key]; Object.assign(live, structuredClone(copy)); await saveBook(live); };
  await put(asItIsNow(v.book, live));
  back();
  toast(t('The earlier version is back'), {
    action: t('Undo'),
    onAction: async () => { await put(before); if (sheet.isOpen) back(); },
  });
}

const asideFor = (kind, id) => sync.aside.filter((x) => x.kind === kind && x.id === id);
function dropAside(entry) {
  sync.aside = sync.aside.filter((x) => x !== entry);
  store.set('syncAside', sync.aside);
}

/**
 * A change made now, stamped later than the one that overruled it, so it wins also when the other
 * device's clock runs ahead of this one's. `record` was just saved; `dirty`/`key`: its kind's waiting.
 */
async function beat(entry, record, dirty, key, db) {
  // What goes up was made on their copy, which the server has: that is its base (sync.js).
  if (entry.kind === 'book' && !entry.deleted) { sync.bases[record.id] = entry.theirs; store.set('syncBases', sync.bases); }
  if (time(record.modified) > time(entry.theirs)) return;
  const at = new Date(time(entry.theirs) + 1).toISOString();
  record.modified = at;
  dirty[record.id] = at;
  store.set(key, dirty);
  markGone(entry.kind, record.id, false);
  await db.put(record).catch(storageFailed);
}

/** The copy kept aside becomes the record again, as a change made now (so it wins), with Undo. */
async function useMine(entry, again) {
  const copy = entry.kind === 'book' ? W.asReads(structuredClone(entry.mine)) : structuredClone(entry.mine);
  if (entry.kind === 'book') {
    const book = books.find((b) => b.id === entry.id) || trash.find((b) => b.id === entry.id);
    const before = book && structuredClone(book);
    // With the copy both started from: yours where both changed something, the rest of theirs kept.
    const both = book && await mergeAside(entry, 'mine');
    if (!both) {
      dropAside(entry);
      if (book) await putBack(book, copy); else await restoreBook(copy);
      await beat(entry, book || copy, sync.dirty, 'syncDirty', DB);
    }
    toast(both ? t('Your changes are back, with the other device’s') : t('Your version is back'), {
      action: t('Undo'),
      onAction: async () => {
        const now = books.find((b) => b.id === entry.id) || trash.find((b) => b.id === entry.id);
        if (before && now) await putBack(now, before);
        sync.aside = [...sync.aside, entry];
        store.set('syncAside', sync.aside);
        again?.();
      },
    });
  } else if (entry.kind === 'list') {
    const list = listById(entry.id);
    if (list) { for (const k of Object.keys(list)) delete list[k]; Object.assign(list, copy); await saveList(list); }
    else { lists.push(copy); sortLists(); await saveList(copy); }
    await beat(entry, list || copy, sync.dirtyLists, 'syncDirtyLists', DB.lists);
    toast(t('Your version is back'));
  } else {
    await beat(entry, await saveTerm(copy), sync.dirtyTerms, 'syncDirtyTerms', DB.terms);
    toast(t('Your version is back'));
  }
  renderAccount();
  again?.();
}

/** Keeps the newer copy: the one aside goes, with Undo. */
function keepTheirs(entry, again) {
  dropAside(entry);
  renderAccount();
  again?.();
  toast(t('Kept the other device’s version'), {
    action: t('Undo'),
    onAction: () => { sync.aside = [...sync.aside, entry]; store.set('syncAside', sync.aside); renderAccount(); again?.(); },
  });
}

/** One kept-aside copy: what it is, what it has, and the choice. `name`: whether to say what it is. */
const asideRow = (entry, again, name) => h('li', { class: 'aside-row' },
  h('p', { class: 'sheet-note' },
    name && h('strong', { text: asideName(entry) }), name && ' — ',
    t('changed here {when}, then on another device later', { when: agoText(entry.mine.modified || entry.at) }),
    entry.conflicts?.length
      ? h('small', { text: ` (${t('both changed: {what}; the rest of both is kept either way', { what: conflictWords(entry.conflicts) })})` })
      : asideWhat(entry) && h('small', { text: ` (${t('yours differs in: {what}', { what: asideWhat(entry) })})` })),
  h('div', { class: 'btn-row' },
    h('button', { class: 'btn btn-outline', type: 'button', text: t('Use mine'), onclick: () => useMine(entry, again) }),
    h('button', { class: 'btn btn-quiet', type: 'button', text: t('Keep the newer one'), onclick: () => keepTheirs(entry, again) })));

/** On a book's page: what was changed here and overruled, until you choose. */
function asideNote(book, again) {
  const kept = asideFor('book', book.id);
  if (!kept.length) return null;
  return h('div', { class: 'sheet-section aside-note' },
    h('p', { class: 'sheet-note', text: t('This book was also changed on another device, later; that change is shown. What you changed here is kept aside:') }),
    h('ul', { class: 'aside-list' }, kept.map((entry) => asideRow(entry, again, false))));
}

/** Under Account: every copy kept aside. */
function asideSection() {
  if (!sync.aside.length) return null;
  return h('div', { class: 'sheet-note account-status' },
    h('p', { text: t('Changed here and, later, on another device. The later change is kept; yours waits here until you choose:') }),
    h('ul', { class: 'aside-list' }, sync.aside.map((entry) => asideRow(entry, renderAccount, true))));
}

async function signIn(username, password) {
  const res = await api('login', { username, password });
  sync.user = res.user;
  sync.cursor = sync.listsCursor = sync.termsCursor = null;
  sync.error = '';
  store.set('logoutPending', false);   // a new session: the old one is not to be ended over it
  // Offer everything on this device; books the server has newer copies of come back from it.
  // What wasn't changed here since is offered quietly: a newer copy on the server just replaces it.
  sync.quiet = { book: {}, list: {}, term: {} };
  const offer = (dirty, kind, id, at) => { if (!(id in dirty)) { dirty[id] = at; sync.quiet[kind][id] = at; } };
  for (const b of [...books, ...trash]) offer(sync.dirty, 'book', b.id, b.modified || b.added);
  for (const l of lists) offer(sync.dirtyLists, 'list', l.id, l.modified || EPOCH);
  for (const term of terms) offer(sync.dirtyTerms, 'term', term.id, term.modified || EPOCH);
  saveSyncState();
  renderAccount();
  await runSync();
  toast(sync.error || t('Signed in — {n} on your shelf', { n: plural(books.length, 'book') }));
}

function forgetAccount() {
  Object.assign(sync, { user: null, cursor: null, listsCursor: null, termsCursor: null, last: null, error: '', backup: null, jobs: null, refused: {} });
  store.set('serverBackup', null);
  store.set('serverJobs', null);
  store.set('syncRefused', {});
  clearTimeout(sync.timer);
  saveSyncState();
  renderAccount();
}

async function signOut({ clearShelf }) {
  if (waitingChanges() && navigator.onLine !== false) await runSync();
  if (!sync.user) return;   // the session had already ended
  const waiting = waitingChanges();
  if (clearShelf && waiting) {
    toast(t('{n} haven’t reached the server yet — sync before clearing this device', { n: plural(waiting, 'change') }));
    return;
  }
  if (clearShelf && sync.aside.length) {
    toast(t('{n} kept aside on this device — choose under Account before clearing it', { n: plural(sync.aside.length, 'change') }), { action: t('Show'), onAction: openSettings });
    return;
  }
  // Two things to do, each said for itself: end the session on the server, and (asked) empty this device.
  const serverHeard = await endServerSession();
  forgetAccount();
  let left = [];
  if (clearShelf) {
    const gone = [...books, ...trash], goneLists = lists, goneTerms = terms;
    books = [];
    trash = [];
    terms = [];
    termsChanged();
    sync.dirty = {};
    sync.dirtyLists = {};
    sync.dirtyTerms = {};
    sync.gone = { book: {}, list: {}, term: {} };
    saveSyncState();
    left = await clearFromDevice([...gone.map((b) => [DB, b.id]), ...goneLists.map((l) => [DB.lists, l.id]), ...goneTerms.map((term) => [DB.terms, term.id])]);
    await seedLists().catch(storageFailed);   // back to the lists a new device starts with
    renderLibrary();
  }
  signedOutToast({ clearShelf, serverHeard, left });
}

/** Ends the session on the server; when it can't be reached, it is tried again once online (logoutPending). */
async function endServerSession() {
  try {
    await api('logout', {});
    store.set('logoutPending', false);
    return true;
  } catch (err) {
    console.error(err);
    store.set('logoutPending', true);
    return false;
  }
}

/** A sign-out the server didn't hear, tried again: at start and on coming back online. */
function retryLogout() {
  if (!store.get('logoutPending', false) || sync.user || navigator.onLine === false) return;
  endServerSession();
}

/** Deletes these [table, id] from this device; returns those that couldn't be. */
async function clearFromDevice(rows) {
  const done = await Promise.allSettled(rows.map(([table, id]) => table.del(id)));
  const left = rows.filter((_, i) => done[i].status === 'rejected');
  if (left.length) console.error(done.find((d) => d.status === 'rejected').reason);
  return left;
}

function signedOutToast({ clearShelf, serverHeard, left }) {
  if (serverHeard && !left.length) {
    toast(clearShelf ? t('Signed out and cleared this device') : t('Signed out — your shelf stays on this device'));
    return;
  }
  const said = [serverHeard
    ? t('Signed out.')
    : t('Signed out on this device, but the server wasn’t reached: the session there ends when this device is next online.')];
  if (left.length) said.push(t('Part of the shelf couldn’t be removed from this device.'));
  toast(said.join(' '), {
    ms: 12000,
    action: t('Try again'),
    onAction: async () => {
      const heard = serverHeard || await endServerSession();
      const still = left.length ? await clearFromDevice(left) : [];
      signedOutToast({ clearShelf, serverHeard: heard, left: still });
    },
  });
}

function agoText(iso) {
  const s = Math.round((Date.now() - time(iso)) / 1000);
  if (s < 45) return t('just now');
  if (s < 3600) return t('{n} min ago', { n: Math.round(s / 60) });
  if (s < 86400) return t('{n} ago', { n: plural(Math.round(s / 3600), 'hour') });
  return new Date(iso).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
}

/** What the server would not keep, by name, and why; it stays waiting on this device. */
function refusedNote() {
  if (!refusedCount()) return null;
  const why = (reason) => (reason === 'too large' ? t('too large for the server') : t('not in a shape the server takes'));
  const named = (kind, id) => {
    if (kind === 'books') { const b = books.find((x) => x.id === id) || trash.find((x) => x.id === id); return b?.title || id; }
    if (kind === 'lists') return listById(id)?.name || id;
    const term = terms.find((x) => x.id === id);
    return term ? term.value || T.valueOf(term) : id;
  };
  return h('div', { class: 'sheet-note account-status is-error' },
    h('p', { text: t('The server didn’t accept these. They stay on this device and are offered again at every sync:') }),
    h('ul', null, ['books', 'lists', 'terms'].flatMap((kind) => (sync.refused[kind] || []).map((r) =>
      h('li', null, h('strong', { text: named(kind, r.id) }), ` — ${why(r.reason)}`)))));
}

/** The account part of the settings sheet; re-rendered whenever sync state changes. */
function renderAccount() {
  if (sync.summary?.isConnected) sync.summary.textContent = accountAbout();
  const box = sync.box;
  if (!box?.isConnected) { sync.box = null; return; }

  if (!sync.user) {
    const user = h('input', { name: 'username', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', required: true });
    const pass = h('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true });
    const error = errorLine();
    const button = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, t('Sign in'));
    const form = h('form', {
      class: 'account-form',
      onsubmit: async (e) => {
        e.preventDefault();
        if (!user.value.trim() || !pass.value) { error.textContent = t('Enter your username and password.'); error.hidden = false; return; }
        button.disabled = true;
        error.hidden = true;
        try {
          await signIn(user.value.trim(), pass.value);
          sheet.edited = false;   // what was typed was used: closing the sheet throws nothing away
        } catch (err) {
          error.textContent = err.status ? err.message : t('Couldn’t reach the server. Are you online?');
          error.hidden = false;
          button.disabled = false;
        }
      },
    },
    h('div', { class: 'field-row' },
      h('label', { class: 'field' }, h('span', { text: t('Username') }), user),
      h('label', { class: 'field' }, h('span', { text: t('Password') }), pass)),
    error, button);
    box.replaceChildren(
      form,
      h('p', { class: 'sheet-note', text: t('Optional. Signed in, your shelf is also kept on the server, so you can open it on your other devices. Ask the person who runs this site for an account.') }));
    return;
  }

  const waiting = waitingChanges();
  let status;
  if (sync.running) status = t('Syncing…');
  else if (sync.error) status = `${sync.error}.${waiting ? ` ${t('{n} waiting.', { n: plural(waiting, 'change') })}` : ''}`;
  else if (waiting) status = t('{n} waiting to sync.', { n: plural(waiting, 'change') });
  else status = sync.last ? t('Synced {when}.', { when: agoText(sync.last) }) : t('Not synced yet.');

  box.replaceChildren(
    h('p', { class: 'account-line' }, t('Signed in as '), h('strong', { text: sync.user })),
    h('p', { class: 'sheet-note account-status' + (sync.error ? ' is-error' : ''), text: status }),
    refusedNote(),
    asideSection(),
    h('div', { class: 'stack account-actions' },
      h('button', { class: 'btn btn-outline btn-block', type: 'button', disabled: !!sync.running, onclick: () => runSync({ loud: true }) }, icon('sync'), t('Sync now')),
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn btn-outline', type: 'button', text: t('Sign out'), onclick: () => signOut({ clearShelf: false }) }),
        h('button', { class: 'btn btn-outline btn-danger', type: 'button', text: t('Sign out & clear'), title: t('Sign out and remove the shelf from this device (it stays on the server)'), onclick: () => signOut({ clearShelf: true }) }))),
    h('p', { class: 'sheet-note', text: t('“Sign out & clear” removes the shelf from this device only; it stays on the server.') }));
}

/* ───────────────────────── ISBN & dates ───────────────────────── */

function isbn13Valid(d) {
  if (!/^\d{13}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(d[i]) * (i % 2 ? 3 : 1);
  return (10 - (sum % 10)) % 10 === Number(d[12]);
}

/** Accepts ISBN-10 or ISBN-13 in any punctuation; returns a 13-digit ISBN or null. */
function toIsbn13(input) {
  const d = String(input || '').toUpperCase().replace(/[^0-9X]/g, '');
  if (d.length === 13) return isbn13Valid(d) && /^97[89]/.test(d) ? d : null;
  if (d.length !== 10 || !/^\d{9}[\dX]$/.test(d)) return null;
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += (d[i] === 'X' ? 10 : Number(d[i])) * (10 - i);
  if (sum % 11 !== 0) return null;
  const core = '978' + d.slice(0, 9);
  let s = 0;
  for (let i = 0; i < 12; i++) s += Number(core[i]) * (i % 2 ? 3 : 1);
  return core + ((10 - (s % 10)) % 10);
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthNo = (name) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
const pad2 = (n) => String(n).padStart(2, '0');

/** Normalises the many date spellings in book databases to YYYY, YYYY-MM or YYYY-MM-DD. */
function normDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  let m;
  if ((m = s.match(/^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?(?:T.*)?$/))) {
    return [m[1], m[2] && pad2(m[2]), m[2] && m[3] && pad2(m[3])].filter(Boolean).join('-');
  }
  if ((m = s.match(/^([A-Za-z]+)\.? (\d{1,2}),? (\d{4})$/)) && monthNo(m[1])) return `${m[3]}-${pad2(monthNo(m[1]))}-${pad2(m[2])}`;
  if ((m = s.match(/^(\d{1,2}) ([A-Za-z]+)\.?,? (\d{4})$/)) && monthNo(m[2])) return `${m[3]}-${pad2(monthNo(m[2]))}-${pad2(m[1])}`;
  if ((m = s.match(/^([A-Za-z]+)\.?,? (\d{4})$/)) && monthNo(m[1])) return `${m[2]}-${pad2(monthNo(m[1]))}`;
  if ((m = s.match(/^\D{0,3}(\d{4})\D{0,2}$/))) return m[1];
  return s;
}

const yearOf = (date) => (String(date || '').match(/\b(1[4-9]\d\d|20\d\d)\b/) || [])[1] || '';

/* What a book is read as: paper, e-book or audiobook. A book says so in `format`, and each
   read's edition for itself. An audiobook is measured in time (`duration`, "11u 36m"), the
   others in pages. Where nothing is said, a length without pages means an audiobook; a book
   from the booklog always says (the import works it out), so nothing is guessed for those. */
const FORMATS = ['paper', 'ebook', 'audiobook'];
const formatName = (format) => ({ paper: t('Paper'), ebook: t('E-book'), audiobook: t('Audiobook') })[format] || '';
const formatOf = (x) => (FORMATS.includes(x.format) ? x.format : (!x.boeken && x.duration && !x.pages ? 'audiobook' : ''));
/** How many issues a run of comics holds (the booklog's `issues`): its pages are those of one issue. */
const issuesOf = (x) => (Number(x.issues) > 1 ? Number(x.issues) : 1);
/** How long it is, said the way its format is measured: "Audiobook · 11u 36m", "E-book · 320 pp", "320 pp", "84 × 28 pp". */
function extentOf(x) {
  const format = formatOf(x);
  if (format === 'audiobook') return [t('Audiobook'), x.duration && spanText(x.duration)].filter(Boolean).join(' · ');
  const pages = x.pages && (issuesOf(x) > 1 ? t('{issues} × {n} pp', { issues: issuesOf(x), n: x.pages }) : t('{n} pp', { n: x.pages }));
  return [format === 'ebook' && t('E-book'), pages].filter(Boolean).join(' · ');
}

/** The three formats as chips; tapping the chosen one again leaves it unsaid. → { el, value, onChange } */
function formatPicker(initial) {
  const picker = { value: FORMATS.includes(initial) ? initial : '', onChange: null, el: h('div', { class: 'chips' }) };
  const draw = () => picker.el.replaceChildren(...FORMATS.map((format) => h('button', {
    class: 'chip', type: 'button', text: formatName(format), 'aria-pressed': String(picker.value === format),
    onclick: () => { picker.value = picker.value === format ? '' : format; draw(); picker.onChange?.(picker.value); },
  })));
  draw();
  return picker;
}

/* What a book is in and about: the language of its edition (a two-letter code, as the booklog
   has it), its categories (the booklog's own small set) and its tags (anything). */
/** The languages the booklog mostly has: first wherever a language is chosen. */
const MAIN_LANGUAGES = ['nl', 'en', 'fr', 'de'];
// Every language by its name in the app's language (Engels, Japans; English, Japanese), as the
// browser knows it; the main four, and the old languages browsers leave out, also where it doesn't.
const LANGUAGE_DISPLAY = (() => { try { return new Intl.DisplayNames([lang], { type: 'language' }); } catch { return null; } })();
const MAIN_NAMES = {
  en: { nl: 'Dutch', en: 'English', fr: 'French', de: 'German', grc: 'Ancient Greek', ang: 'Old English', non: 'Old Norse', myz: 'Classical Mandaic' },
  nl: { nl: 'Nederlands', en: 'Engels', fr: 'Frans', de: 'Duits', grc: 'Oudgrieks', ang: 'Oudengels', non: 'Oudnoords', myz: 'Klassiek Mandees' },
};
/** A language as the app's language names it (Engels, Japans). */
function languageIn(code) {
  let name = '';
  try { name = code ? LANGUAGE_DISPLAY?.of(code) || '' : ''; } catch {}
  if (!name || name === code) name = MAIN_NAMES[lang]?.[code] || '';
  return name ? name[0].toLocaleUpperCase(LOCALE) + name.slice(1) : String(code || '').toUpperCase();
}
const languageName = languageIn;
/** The languages to choose from: the four the booklog mostly has, and any other a book is in. */
const languageCodes = () => [...new Set([...MAIN_LANGUAGES, ...books.flatMap((b) => editionsOf(b).map((e) => e.language)).filter((code) => /^[a-z]{2}$/.test(code || ''))])];
/** Categories to choose from: the booklog's, most used first, then any other a book has. */
function categoryNames() {
  const all = booklogCategories();
  for (const b of books) for (const c of b.categories || []) if (!all.includes(c)) all.push(c);
  return all;
}
/** "a, b ,, c" → ['a', 'b', 'c'], nothing twice. */
const commaList = (text) => [...new Map(String(text || '').split(',').map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean).map((part) => [fold(part), part])).values()];
/** Chips to choose one of, or none: tapping the chosen one again leaves it unsaid. → { el, value } */
function oneChip(options, initial, name = (v) => v, onChange = () => {}) {
  const picker = { value: initial || '', el: h('div', { class: 'chips' }) };
  const draw = () => picker.el.replaceChildren(...options.map((option) => h('button', {
    class: 'chip', type: 'button', text: name(option), 'aria-pressed': String(picker.value === option),
    onclick: () => { picker.value = picker.value === option ? '' : option; draw(); onChange(picker.value); },
  })));
  draw();
  return picker;
}
/** Chips to choose any number of. → { el, value: Set } */
function someChips(options, initial, name = (v) => v) {
  const picker = { value: new Set(initial), el: h('div', { class: 'chips' }) };
  const draw = () => picker.el.replaceChildren(...[...new Set([...options, ...picker.value])].map((option) => h('button', {
    class: 'chip', type: 'button', text: name(option), 'aria-pressed': String(picker.value.has(option)),
    onclick: () => { if (!picker.value.delete(option)) picker.value.add(option); draw(); },
  })));
  draw();
  return picker;
}
/** Every tag on the shelf, for suggesting. */
const tagNames = () => [...new Set(books.flatMap((b) => b.tags || []).map((slug) => tagName(slug)))].sort((a, b) => a.localeCompare(b, LOCALE));

/** The line under a book's title: of `b` as one edition (look), and, given the book itself, how many editions it has.
 *  `words`: on the book's own page, an edition's publication line in words (`publication`) stands for publisher, year and pages. */
function metaLine(b, book, how) {
  const { publisher, facts, end } = metaParts(b, book, how);
  return [publisher, facts, end].filter(Boolean).join(' · ');
}
/** That line in three: the publisher, which gives way first where it doesn't fit; the other facts; and how far along, the rating and the editions, always seen. */
function metaParts(b, book, { words = false } = {}) {
  // Rating (0–10) and how far along come with books from the booklog at boeken.tsuk.org. How far
  // along only while it is being read: a read that ended leaves its last page behind (3.16.1, 3.4).
  const { percent } = R.readingList(b) === 'reading' ? progressOf(b) : {};
  const progress = percent ? t('{n}% read', { n: percent }) : '';
  const said = words && b.publication, line = (parts) => parts.filter(Boolean).join(' · ');
  return {
    publisher: (!said && b.publisher) || '',
    facts: line(said ? [formatOf(b) === 'ebook' && t('E-book'), b.publication] : [yearOf(b.date) || b.date, extentOf(b)]),
    end: line([progress, b.rating != null && `★ ${b.rating}`, book && several(book) && t('{n} editions', { n: editionsOf(book).length })]),
  };
}

/** That line of a row or card, and before it why a search found the book. Where it doesn't fit, the publisher is cut short, then the facts; never the rating. */
function metaEl(b, book, why) {
  const { publisher, facts, end } = metaParts(b, book);
  const parts = [['why', why], ['meta-publisher', publisher], ['meta-facts', facts], ['meta-end', end]].filter(([, text]) => text);
  return h('div', { class: 'book-meta parts' }, parts.map(([name, text], i) => h('span', { class: name }, i > 0 && h('span', { class: 'dot', text: ' · ' }), h('span', { text }))));
}

/** On a series' own page its name needn't be repeated on every book. */
const inOpenSeries = (b) => !!view.series && b.series === view.series;
const seriesLine = (b) => (b.series ? `${b.series}${seriesNo(b) ? ` #${seriesNo(b)}` : ''}` : '');

/* ───────────────────────── Lookups ───────────────────────── */

const FIELDS = ['title', 'author', 'publisher', 'date', 'pages', 'cover'];

async function getJSON(url, ms = 8000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctl.signal });
    if (!res.ok) throw Object.assign(new Error('HTTP ' + res.status), { http: res.status });
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function googleUrl(query, max) {
  const fields = 'totalItems,items(id,volumeInfo(title,subtitle,authors,publisher,publishedDate,pageCount,imageLinks,industryIdentifiers,language))';
  let url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=${max}&printType=books&fields=${encodeURIComponent(fields)}`;
  if (settings.googleKey) url += `&key=${encodeURIComponent(settings.googleKey)}`;
  return url;
}

function fromGoogle(volume) {
  const i = volume.volumeInfo || {};
  const ids = i.industryIdentifiers || [];
  const isbn = ids.find((x) => x.type === 'ISBN_13')?.identifier || toIsbn13(ids.find((x) => x.type === 'ISBN_10')?.identifier) || '';
  const cover = (i.imageLinks?.thumbnail || i.imageLinks?.smallThumbnail || '').replace(/^http:/, 'https:').replace('&edge=curl', '');
  return {
    title: [i.title, i.subtitle].filter(Boolean).join(': '),
    author: (i.authors || []).join(', '),
    publisher: i.publisher || '',
    date: normDate(i.publishedDate),
    pages: i.pageCount > 0 ? i.pageCount : null,
    cover, isbn,
    language: /^[a-z]{2}$/.test(i.language || '') ? i.language : '',
  };
}

/* Open Library says an edition's language as a MARC code ("/languages/dut"); the shelf, like
   the booklog, as two letters. */
const MARC_LANGUAGES = { eng: 'en', dut: 'nl', fre: 'fr', ger: 'de', spa: 'es', ita: 'it', por: 'pt', swe: 'sv', dan: 'da',
  nor: 'no', fin: 'fi', pol: 'pl', rus: 'ru', lat: 'la', gre: 'el', jpn: 'ja', chi: 'zh', afr: 'af', fry: 'fy' };
const marcLanguage = (edition) => MARC_LANGUAGES[String(edition?.languages?.[0]?.key || '').split('/').pop()] || '';
/* Where no catalogue says, the ISBN's registration group does, near enough: where the edition
   was published (978-90 is Dutch, 978-0 English). As fill_languages on the server. */
const ISBN_GROUPS = [['972', 'pt'], ['989', 'pt'], ['951', 'fi'], ['952', 'fi'], ['90', 'nl'], ['94', 'nl'], ['84', 'es'], ['88', 'it'],
  ['85', 'pt'], ['91', 'sv'], ['87', 'da'], ['82', 'no'], ['83', 'pl'], ['0', 'en'], ['1', 'en'], ['2', 'fr'], ['3', 'de'], ['5', 'ru']];
function isbnLanguage(isbn) {
  if (/^97910/.test(isbn)) return 'fr';
  if (!/^978/.test(isbn)) return '';
  return (ISBN_GROUPS.find(([prefix]) => isbn.slice(3).startsWith(prefix)) || [])[1] || '';
}

function fromOpenLibraryEdition(d) {
  return {
    title: [d.title, d.subtitle].filter(Boolean).join(': '),
    author: (d.authors || []).map((a) => a.name).filter(Boolean).join(', '),
    publisher: (d.publishers || []).map((p) => p.name).filter(Boolean).join(', '),
    date: normDate(d.publish_date),
    pages: d.number_of_pages > 0 ? d.number_of_pages : null,
    cover: d.cover?.medium || d.cover?.large || '',
    isbn: '',
  };
}

/** Each source resolves to {ok, book} — ok:false means we got no answer at all. */
async function sourceGoogleIsbn(isbn) {
  try {
    const data = await getJSON(googleUrl('isbn:' + isbn, 1));
    return { ok: true, book: data.items?.length ? fromGoogle(data.items[0]) : null };
  } catch { return { ok: false }; }
}

async function sourceOpenLibraryIsbn(isbn) {
  // Which work the edition is of (`olid`: what tells editions of one book apart) comes from another
  // call. It is asked at the same time and not waited for long: a scan is never held up for it.
  // The same record says the edition's language.
  const work = getJSON(`https://openlibrary.org/isbn/${isbn}.json`, 6000)
    .then((d) => ({ olid: String(d.works?.[0]?.key || '').split('/').pop(), language: marcLanguage(d) })).catch(() => ({}));
  try {
    const data = await getJSON(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
    const hit = data['ISBN:' + isbn];
    if (!hit) return { ok: true, book: null };
    const { olid, language } = await Promise.race([work, new Promise((resolve) => setTimeout(() => resolve({}), 1500))]);
    return { ok: true, book: { ...fromOpenLibraryEdition(hit), ...(/^OL\d+W$/.test(olid || '') && { olid }), ...(language && { language }) } };
  } catch { return { ok: false }; }
}

/** The national catalogue of the ISBN's group (national.js): the KB or the BnF. One request, a short wait. */
async function sourceNational(isbn, which) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const res = which === 'kb'
      ? await fetch(N.kbUrl(isbn), { signal: ctl.signal, headers: { Accept: 'application/sparql-results+json' } })
      : await fetch(N.bnfUrl(isbn), { signal: ctl.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const book = which === 'kb' ? N.fromKb(await res.json()) : N.fromBnf(await res.text());
    return { ok: true, book };
  } catch { return { ok: false }; } finally { clearTimeout(timer); }
}

function mergeBooks(list) {
  const out = {};
  for (const key of FIELDS) out[key] = list.map((b) => b[key]).find(Boolean) || (key === 'pages' ? null : '');
  // What only some catalogues say: the Open Library work (olid) and the edition's language.
  for (const key of ['olid', 'language']) {
    const value = list.map((b) => b[key]).find(Boolean);
    if (value) out[key] = value;
  }
  return out;
}

/**
 * Asks Google Books and Open Library at once, and for a Dutch or French ISBN its national
 * catalogue too (national.js: it wins on publisher, year, pages and language). Returns as soon as
 * the record is complete and the national catalogue has answered, otherwise waits for all of them.
 * → {status: 'found' | 'notfound' | 'unreachable', book?, sources}: `sources` says of each catalogue
 *   asked whether it 'found' the book, had 'none', 'failed' to answer, or was still 'waiting'.
 */
async function lookupIsbn(isbn) {
  if (navigator.onLine === false) return { status: 'unreachable', sources: {} };
  const which = N.nationalFor(isbn);
  const tasks = [['google', sourceGoogleIsbn(isbn)], ['openlibrary', sourceOpenLibraryIsbn(isbn)], ...(which ? [[which, sourceNational(isbn, which)]] : [])];
  const results = {};
  const merged = () => {
    const named = ['google', 'openlibrary'].filter((name) => results[name]?.book?.title);
    const found = named.map((name) => results[name].book);
    const national = which && results[which]?.book;
    if (!found.length && !national?.title) return null;
    const out = N.withNational(mergeBooks(found), national);
    // Where each fact came from (works.js SOURCED): the national catalogue where it said it, else the first that did.
    const from = {};
    for (const key of W.SOURCED) {
      const source = national?.[key] && out[key] === national[key] ? which : named.find((name) => results[name].book[key] && results[name].book[key] === out[key]);
      if (out[key] && source) from[key] = source;
    }
    return { ...out, from };
  };
  await new Promise((resolve) => {
    let left = tasks.length;
    for (const [name, task] of tasks) task.then((r) => {
      results[name] = r;
      const m = merged();
      if ((m && FIELDS.every((k) => m[k]) && (!which || results[which])) || --left === 0) resolve();
    });
  });
  const sources = Object.fromEntries(tasks.map(([name]) => [name, !results[name] ? 'waiting' : !results[name].ok ? 'failed' : results[name].book?.title ? 'found' : 'none']));
  const book = merged();
  if (book && !book.language) { const language = isbnLanguage(isbn); if (language) { book.language = language; W.cameFrom(book, 'language', 'isbn'); } }
  if (book && !book.pages) { const more = await morePages(isbn); if (more) { book.pages = more.pages; W.cameFrom(book, 'pages', more.from); } }
  if (book) return { status: 'found', book, sources };
  return Object.values(results).some((r) => r?.ok) ? { status: 'notfound', sources } : { status: 'unreachable', sources };
}

/* Pages where Google Books and Open Library's edition say none (server/shelf/pages.py): Hardcover,
   which the server asks (its token stays there), with an account; then the median length of the
   Open Library work's editions, which is not this edition's own but near it for most books. A
   short wait each: a scan is not held up long for a number that can be typed in later. */
let hardcoverOff = false;   // the server said it has no Hardcover token: not asked again this session
async function morePages(isbn) {
  const within = (promise, ms) => Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
  if (sync.user && !VISITING && !hardcoverOff) {
    const res = await within(api('pages', { isbn }).catch((err) => { if (err.status === 503) hardcoverOff = true; return null; }), 5000);
    if (res?.pages > 0) return { pages: res.pages, from: 'hardcover' };
  }
  const d = await getJSON(`https://openlibrary.org/search.json?isbn=${isbn}&fields=number_of_pages_median&limit=1`, 5000).catch(() => null);
  const median = d?.docs?.[0]?.number_of_pages_median;
  return median > 0 ? { pages: median, from: 'openlibrary-work' } : null;
}

/** "Open Library and KB": the catalogues of a lookup that answered so (`state`: 'none', 'failed'). */
const cataloguesThat = (sources, state) => {
  const names = Object.entries(sources || {}).filter(([, s]) => s === state).map(([name]) => N.CATALOGUE_NAMES[name] || name);
  return names.length > 1 ? t('{some} and {last}', { some: names.slice(0, -1).join(', '), last: names.at(-1) }) : names[0] || '';
};

/* The language a book was first written in, and its title then (`originalLanguage`, `originalTitle`:
   the book's own, whichever edition you have). Looked up when a book is added: Wikidata, by the
   book's Open Library work, says it for many books, and Open Library itself for an edition that
   says it is a translation; both from this device, with or without an account. With an account
   and the assistant, the server is asked for the rest (server/shelf/original.py). What nobody
   knows stays empty, to be filled in by hand under Edit details. */
const WIKIDATA = 'https://www.wikidata.org/w/api.php?format=json&origin=*';
// Wikidata's languages by their item; any other is asked once (its ISO 639-1 code, else 639-2).
const WIKIDATA_LANGUAGES = { Q1860: 'en', Q150: 'fr', Q7411: 'nl', Q188: 'de', Q1321: 'es', Q652: 'it', Q5146: 'pt', Q5287: 'ja',
  Q7737: 'ru', Q7850: 'zh', Q9176: 'ko', Q13955: 'ar', Q9288: 'he', Q9027: 'sv', Q9035: 'da', Q25167: 'no', Q9043: 'no', Q1412: 'fi',
  Q809: 'pl', Q9056: 'cs', Q9067: 'hu', Q256: 'tr', Q36510: 'grc', Q397: 'la', Q8798: 'uk', Q8752: 'eu', Q7026: 'ca', Q9168: 'fa' };
const isOlid = (id) => /^OL\d+W$/.test(id || '');

async function wikidataLanguage(qid) {
  if (WIKIDATA_LANGUAGES[qid]) return WIKIDATA_LANGUAGES[qid];
  const claims = (await getJSON(`${WIKIDATA}&action=wbgetentities&props=claims&ids=${qid}`)).entities?.[qid]?.claims || {};
  const code = [claims.P218, claims.P219].map((c) => c?.[0]?.mainsnak?.datavalue?.value).find((v) => /^[a-z]{2,3}$/.test(v || ''));
  if (code) WIKIDATA_LANGUAGES[qid] = code;
  return code || '';
}

/** An Open Library work id → {language, title} as Wikidata has the work, or null. */
async function originalFromWikidata(olid) {
  if (!isOlid(olid)) return null;
  const hits = (await getJSON(`${WIKIDATA}&action=query&list=search&srlimit=3&srsearch=${encodeURIComponent(`haswbstatement:P648=${olid}`)}`)).query?.search || [];
  if (!hits.length) return null;
  const entities = (await getJSON(`${WIKIDATA}&action=wbgetentities&props=claims&ids=${hits.map((x) => x.title).join('|')}`)).entities || {};
  for (const { title: qid } of hits) {
    const claims = entities[qid]?.claims || {};
    const lq = claims.P407?.[0]?.mainsnak?.datavalue?.value?.id;
    const language = lq && await wikidataLanguage(lq);
    if (!language) continue;
    const named = (claims.P1476 || []).map((c) => c.mainsnak?.datavalue?.value).find((v) => v?.language?.split('-')[0] === language);
    return { language, title: named?.text || '' };
  }
  return null;
}

/** Sets a book's original language and title; the title only when it isn't one the book already goes by. */
function setOriginal(book, language, title) {
  if (!/^[a-z]{2,3}$/.test(language || '')) return false;
  book.originalLanguage = language;
  const known = [book.title, ...editionsOf(book).map((e) => e.title)].filter(Boolean).map(fold);
  const plainTitle = String(title || '').replace(/\s+/g, ' ').trim();
  if (plainTitle && !known.includes(fold(plainTitle))) book.originalTitle = plainTitle; else delete book.originalTitle;
  return true;
}

/** Looks up the original language of a book that has none, in the background; saves the book when found. */
const originalAsked = new Set();
async function findOriginal(book) {
  if (!book || book.originalLanguage || originalAsked.has(book.id) || navigator.onLine === false) return;
  originalAsked.add(book.id);
  const main = W.mainEdition(book) || {};
  let olid = isOlid(book.olid) ? book.olid : '', said = null;
  try {
    if (main.isbn && /^97[89]\d{10}$/.test(main.isbn)) {
      // Open Library's record of the edition: its work, and whether it says it is a translation.
      const d = await getJSON(`https://openlibrary.org/isbn/${main.isbn}.json`).catch(() => null);
      const work = String(d?.works?.[0]?.key || '').split('/').pop();
      if (!olid && isOlid(work)) olid = work;
      const from = MARC_LANGUAGES[String(d?.translated_from?.[0]?.key || '').split('/').pop()];
      if (from) said = { language: from, title: d.translation_of || '', from: 'openlibrary' };
    }
    if (!said && olid) said = await originalFromWikidata(olid).then((x) => x && { ...x, from: 'wikidata' }).catch(() => null);
    if (!said && sync.user && sync.assistant && book.title) {
      const res = await api('original', { title: book.title, author: book.author || '', language: main.language || '' }).catch(() => null);
      if (res?.language) said = { ...res, from: 'assistant' };
    }
  } catch { return; }
  if (!books.includes(book) || !W.mayFill(book, 'originalLanguage', 'workFrom')) return;
  let changed = false;
  if (said) changed = setOriginal(book, said.language, said.title);
  if (changed) W.cameFrom(book, 'originalLanguage', said.from, 'workFrom');
  // The work found on the way is the book's too, unless the booklog says which it is.
  if (olid && !book.olid && !book.boeken) { book.olid = olid; changed = true; }
  if (changed) await saveBook(book);
}

/* Every language, for choosing the one a book was written in: ISO 639-1, named in the app's language. */
const ALL_LANGUAGES = ('af ar bg bn ca cs cy da de el en eo es et eu fa fi fr fy ga gl he hi hr hu hy id is it ja ka ko la lt lv mk ' +
  'ms mt nl no pl pt ro ru sk sl sq sr sv sw ta th tl tr uk ur vi yi zh grc').split(' ');
/** The original language, as one dropdown: the languages books on the shelf were written in (and
    the four the booklog mostly has) first, then every language. → { el, value } */
function originalPicker(initial) {
  const byName = (codes) => codes.map((code) => [code, languageIn(code)]).sort((x, y) => x[1].localeCompare(y[1], LOCALE));
  const common = new Set([...MAIN_LANGUAGES, ...books.map((b) => b.originalLanguage).filter(Boolean), initial].filter(Boolean));
  const option = ([value, text]) => h('option', { value, text, selected: value === (initial || '') });
  const select = h('select', { class: 'language-select', name: 'originalLanguage', 'aria-label': t('Original language') },
    option(['', t('Not known')]),
    h('optgroup', { label: t('On your shelf') }, byName([...common]).map(option)),
    h('optgroup', { label: t('Every language') }, byName(ALL_LANGUAGES.filter((code) => !common.has(code))).map(option)));
  return { el: select, get value() { return select.value; } };
}

/* ───────────────────────── Layers, sheet, toast ───────────────────────── */

// Every overlay pushes a history entry so Android's back gesture closes it. Views are history
// entries too (see setView): Back closes what is open on top first, then walks back through them.
const layers = [];
/** `scrolls`: what is under it can still be scrolled (choosing books is a layer, but over the shelf). */
function openLayer(onClose, { scrolls = false } = {}) {
  layers.push(Object.assign(() => onClose(), { scrolls, from: scrolls ? null : placeOf(document.activeElement) }));
  history.pushState({ layer: layers.length }, '');
  relock();
}
/** Closes the layers beyond `depth`, the top one first; what had the focus when the lowest of them opened has it again. */
function closeDownTo(depth) {
  let from = null;
  while (layers.length > depth) { const layer = layers.pop(); layer(); from = layer.from; }
  relock();
  giveBack(from);
  sheet.arrive();
}
/** Where the focus is, to give it back: the element, and the book it is of (the shelf may be drawn again meanwhile). */
const placeOf = (el) => (el && el !== document.body ? { el, id: el.closest('#library [data-id]')?.dataset.id } : null);
/** Book `id` as the shelf shows it now: what the focus goes to. */
const rowOf = (id) => {
  const row = $('library').querySelector(`[data-id="${CSS.escape(id)}"]`);
  return row?.matches('button, a') ? row : row?.querySelector('button, a');
};
function giveBack(from) {
  const top = onTop(), now = document.activeElement;
  if (!from || (top && now !== top && top.contains(now))) return;   // what is open now has it already
  const el = from.id && !from.el.isConnected ? rowOf(from.id) : from.el;
  // Not to a field you type in: on a phone that would bring the keyboard up.
  if (el?.isConnected && !el.matches('input, textarea')) el.focus({ preventScroll: true });
}
/** What is open on top (the cover, large, over a sheet over the scanner), or null. */
const onTop = () => coverRoom || (sheet.isOpen && $('sheet')) || (scanner.open && $('scanner')) || null;
/** What is under it can't be reached: no Tab into the shelf behind a sheet, nothing read out from there. */
function holdBack() {
  const top = onTop();
  for (const el of [$('app'), $('bar'), document.querySelector('.dock')]) el.inert = !!top;
  $('scanner').inert = !!top && top !== $('scanner');
  $('sheet').inert = !!top && top !== $('sheet');
}
function relock() {
  holdBack();
  const lock = layers.some((layer) => !layer.scrolls);
  // The width of the scrollbar that locking takes away (none on a phone, or with overlay scrollbars).
  if (lock && !document.body.classList.contains('locked')) document.body.style.setProperty('--scrollbar', `${Math.max(0, window.innerWidth - document.documentElement.clientWidth)}px`);
  document.body.classList.toggle('locked', lock);
}
function closeLayer() { if (layers.length) history.back(); }
/** Close whatever is open on top, then do `next`: going back in history takes a moment, and a
 *  new view must not be pushed onto the entry that is on its way out. Everything that is open
 *  (a sheet over the scanner, say) is left in one step back: two steps in a row, the second
 *  asked for while the first is still landing, can end up a page too far. */
function closeLayersThen(next) {
  sheet.edited = false;   // asked for by the app (or after askDiscard), not a Back to question
  if (!layers.length) { next(); return; }
  window.addEventListener('popstate', () => setTimeout(next, 0), { once: true });
  history.go(-layers.length);
}
window.addEventListener('popstate', (e) => {
  // The entry arrived at says how many layers were open when it was made; what is open beyond
  // that is closed, the top one first.
  sheet.leaving = false;
  const depth = Math.min(layers.length, e.state?.layer || 0);
  if (layers.length > depth) {
    // Back over a sheet you have typed in: it stays (the entry is put back) and asks first.
    const at = sheet.isOpen && sheet.edited ? layers.indexOf(sheet.layer) : -1;
    if (at >= depth) {
      closeDownTo(at + 1);
      history.pushState({ layer: layers.length }, '');
      relock();
      askDiscard(() => closeLayer());
      return;
    }
    closeDownTo(depth);
    return;
  }
  // Forward to a form that was left, and back from there: the book's page under it stays as it is.
  if (sheet.isOpen && e.state?.layer) { if (e.state.layer > layers.length) history.back(); return; }
  // Nothing was open on top: Back or Forward moved between views.
  backTo(e.state);
});
// Back puts each view where it was itself (backTo), once its books are drawn.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const sheet = {
  isOpen: false,
  onClose: null,
  /** Something has been typed into the sheet: a tap beside it no longer closes it (Cancel, Escape and Back still do). */
  edited: false,
  /** Draws the book's page that is open again, while one is. */
  page: null,
  /** What was opened from a book's page (its form, a review, where its details come from) is a step
      in history of its own: Back, Cancel and Save all come back to the page. `draw` is the page to
      show then; `leaving`: on its way there. */
  step: null,
  leaving: false,
  /** Opens the sheet, or swaps its content if it is already open. `page`: it is a book's page, and this draws it again. */
  open(content, onClose, { page = null } = {}) {
    if (this.isOpen && this.page && !page) {
      const base = this.layer;
      this.step = { draw: this.page, leaving: false };
      openLayer(() => { this.arriving = this.step?.draw; this.step = null; this.layer = base; });
      this.layer = layers[layers.length - 1];
    }
    this.page = page;
    $('sheet').classList.remove('tinted', 'have-go');   // a book's page puts its colour (tintSheet) and its bookmark back on (openBook)
    this.edited = false;
    $('sheetBody').replaceChildren(content);
    $('sheetBody').scrollTop = 0;
    this.onClose = onClose || null;
    $('sheet').setAttribute('aria-label', $('sheetBody').querySelector('.sheet-title')?.textContent || 'Folio');
    if (this.isOpen) { if (!$('sheet').contains(document.activeElement)) this.focus(); return; }
    this.isOpen = true;
    $('sheet').hidden = $('backdrop').hidden = false;
    void $('sheet').offsetHeight; // start the transition from the hidden state
    $('sheet').classList.add('open');
    $('backdrop').classList.add('open');
    openLayer(() => this.hide());
    this.layer = layers[layers.length - 1];
    this.focus();
  },
  /** The focus into the sheet, before its first button; a form then gives it to the field it starts at. */
  focus() { $('sheet').focus({ preventScroll: true }); },
  /** Closes it as the app asks (after Save, say); Cancel, × and Back ask first when something was typed. */
  close() {
    this.edited = false;
    if (!this.isOpen || this.leaving) return;
    this.leaving = true;
    history.go(this.step && !this.step.leaving && onTop() === $('sheet') ? -2 : -1);
  },
  /** Back from a step to the book's page, showing `draw`. False when no step is open. */
  stepBack(draw) {
    if (!this.step) return false;
    this.step.draw = draw;
    this.edited = false;
    if (!this.step.leaving) { this.step.leaving = true; history.back(); }
    return true;
  },
  /** The step is closed: the page again, unless all of it was closed. */
  arriving: null,
  arrive() { const draw = this.arriving; this.arriving = null; if (draw && this.isOpen) draw(); },
  hide() {
    this.isOpen = false;
    this.edited = false;
    this.page = null;
    $('sheet').classList.remove('open');
    $('backdrop').classList.remove('open');
    document.activeElement?.blur?.();
    setTimeout(() => { if (!this.isOpen) { $('sheet').hidden = $('backdrop').hidden = true; $('sheetBody').replaceChildren(); } }, 280);
    const cb = this.onClose;
    this.onClose = null;
    cb?.();
    const then = this.whenClosed;   // something held back while you were typing (a new version, initUpdates)
    this.whenClosed = null;
    then?.();
  },
  whenClosed: null,
};
// A tap beside the sheet closes it, unless you have typed in it: a stray tap must not throw away
// a review half written. Ticking a box or picking from a list is not typing (the filters apply
// when they close).
const TYPED = 'textarea, input:not([type=checkbox], [type=radio], [type=range], [type=search], [type=file], [type=color])';
$('sheetBody').addEventListener('input', (e) => { if (e.target.matches?.(TYPED) || e.target.isContentEditable) sheet.edited = true; });
$('backdrop').addEventListener('click', () => { if (!sheet.edited) sheet.close(); });

// Cancel, the × and Escape (which presses Cancel) ask before throwing away what was typed; so
// does Back (popstate, below). Save goes through as it is.
$('sheet').addEventListener('click', (e) => {
  const button = e.target.closest?.('[data-cancel], [data-close]');
  if (!button || !sheet.edited || button.closest('.discard-ask')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  askDiscard(() => button.click());
}, true);

/** In place of the sheet's buttons: "Throw away what you wrote?" Keep writing (also Escape) or Throw away, which does `proceed`. */
function askDiscard(proceed) {
  const body = $('sheetBody');
  const asking = body.querySelector('.discard-ask');
  if (asking) { asking.querySelector('button').focus(); return; }
  const actions = [...body.querySelectorAll('.sheet-actions')].filter((el) => el.offsetParent).pop();
  const keep = () => { ask.remove(); if (actions) actions.hidden = false; };
  const ask = h('div', { class: 'sheet-actions discard-ask', role: 'alert' },
    h('p', { text: t('Throw away what you wrote?') }),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Keep writing'), 'data-cancel': true, onclick: keep }),
      h('button', { class: 'btn btn-outline btn-danger', type: 'button', onclick: () => { keep(); sheet.edited = false; proceed(); } }, icon('trash'), t('Throw away'))));
  if (actions) { actions.hidden = true; actions.after(ask); } else body.append(ask);
  ask.querySelector('button').focus();
}

// Escape is Cancel: in whatever is on top (the cover, large, over a sheet over the scanner) it
// does what that one's Cancel button does — back to the book from editing it, say. Where there
// is no Cancel, it closes what is open, as a tap beside a sheet does.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.type === 'search' && e.target.value) return;   // that Escape empties the search box
  const top = onTop();
  if (!top) return;
  e.preventDefault();
  const cancel = [...top.querySelectorAll('[data-cancel]')].filter((b) => b.offsetParent && !b.disabled).pop();
  if (cancel) cancel.click(); else closeLayer();
});

// "/" puts the cursor in the search, where nothing else is open or being typed in.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.matches?.('input, textarea, select, [contenteditable]') || document.body.classList.contains('locked') || $('tools').hidden) return;
  e.preventDefault();
  $('search').focus();
  $('search').select();
});

// A field you type in stays clear of the sheet's buttons. The keyboard shrinks the page after
// the field has the focus, and the browser then scrolls it into view behind them.
function clearOfActions() {
  const body = $('sheetBody'), field = document.activeElement;
  if (!sheet.isOpen || !field?.matches?.('input, textarea, select') || !body.contains(field)) return;
  const bar = body.querySelector('.sheet-actions');
  if (!bar || bar.contains(field)) return;
  const box = field.getBoundingClientRect(), top = body.getBoundingClientRect().top + 12;
  const bottom = Math.min(bar.getBoundingClientRect().top, body.getBoundingClientRect().bottom) - 12;
  if (box.bottom > bottom) body.scrollTop += Math.min(box.bottom - bottom, box.top - top);   // a tall field: its top
}
let clearing;
const clearSoon = () => { clearTimeout(clearing); clearing = setTimeout(clearOfActions, 120); };
$('sheetBody').addEventListener('focusin', clearSoon);
window.addEventListener('resize', clearSoon);
window.visualViewport?.addEventListener('resize', clearSoon);

/** What a form says when it won't save. In a sheet it stands in the bar with the buttons, so it is seen wherever the page has scrolled to. */
const errorLine = () => h('p', { class: 'field-error', role: 'alert', hidden: true });

function sheetHead(title, sub, extra) {
  return h('div', { class: 'sheet-head' },
    h('div', null, h('h2', { class: 'sheet-title', text: title }), sub && h('p', { class: 'sheet-sub', text: sub })),
    extra || h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Close'), 'data-close': true, onclick: () => sheet.close() }, icon('x')));
}

let toastTimer;
/** `action`/`onAction`: a button; `actions`: [[label, onAction], …] for more than one. */
function toast(message, { action, onAction, actions = [], ms = 3200 } = {}) {
  const el = $('toast');
  el.replaceChildren(h('span', { text: message }));
  const all = [...(action ? [[action, onAction]] : []), ...actions];
  for (const [label, run] of all) el.append(h('button', { type: 'button', text: label, onclick: () => { hide(); run?.(); } }));
  el.hidden = false;
  void el.offsetHeight;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, all.length ? Math.max(ms, all.length > 1 ? 8000 : 5000) : ms);
  function hide() {
    el.classList.remove('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 220);
  }
}

/* ───────────────────────── Library ───────────────────────── */

function hue(text) {
  let x = 7;
  for (const ch of String(text || '')) x = (x * 31 + ch.codePointAt(0)) % 360;
  return x;
}

/**
 * A book's cover, in the cover's own proportions (a square audiobook stays square). Covers
 * kept on the server say how wide they are for their height (`coverRatio`), so the box has
 * the right shape before the image arrives; for other covers it takes shape on loading.
 * Without an image it is a coloured book with the title's first letter (and, where
 * `titled`, the title itself: in the covers view there is nothing else to tell books apart).
 */
function coverEl(book, large, titled) {
  const label = book.title || book.isbn || '?';
  const have = haveOf(book);
  const el = h('div', { class: 'cover' + (large ? ' lg' : '') + (have !== 'keep' ? ` have-${have}` : ''), style: `--h:${hue(label)}`, title: have !== 'keep' ? HAVE_NAME[have]() : null },
    h('span', { text: (book.title || '?').trim().charAt(0).toUpperCase() }),
    titled && h('small', { text: displayTitle(book) }),
    // Can go: a bookmark hanging over its top left (on a book's page, over the page instead; in
    // the list and cards views a tag beside the lists: styles.css, withHaveTag). Gone: a ghost, the cover faded.
    have === 'go' && h('i', { class: 'mark-go', 'aria-hidden': 'true' }),
    have === 'gone' && markIcon('ghost', 'mark-gone'));
  const shape = (ratio) => {
    if (ratio > 0) el.style.setProperty('--r', Math.min(1.6, Math.max(0.45, ratio)).toFixed(3));
    else el.style.removeProperty('--r');
  };
  const sources = [book.cover, book.thumb].filter(Boolean);
  if (sources.length) {
    shape(book.coverRatio);
    const img = h('img', { alt: '', loading: 'lazy', decoding: 'async' });
    const next = () => { shape(0); const src = sources.shift(); if (src) img.src = src; else img.remove(); };
    img.addEventListener('error', next);
    // Open Library answers a missing cover with a 1×1 pixel image.
    img.addEventListener('load', () => { if (img.naturalWidth < 8) next(); else shape(img.naturalWidth / img.naturalHeight); });
    const first = sources.shift();
    img.src = first;
    el.append(img);
  }
  return el;
}

/* Whether a paper copy is still here: kept (nothing said, nothing shown), can go (`have: 'go'`)
   or gone (`have: 'gone'`): given away, sold, lost. It is the copy's, beside the lists of where
   it is; marked gone, a copy is nowhere any more (setHave). E-books and audiobooks have none.
   A copy that is gone stays, with its reads: a book you read is a book you once had. */
const HAVE_NAME = { keep: () => t('Keep'), go: () => t('Can go'), gone: () => t('Gone') };
/** 'keep', 'go' or 'gone', of a copy (an edition with its book's `boeken`) or of a book as shown (look). */
const haveOf = (x) => (formatOf(x) === 'paper' && (x.have === 'go' || x.have === 'gone') ? x.have : 'keep');
/** The copies you have of a book, or had, as far as anything says so (works.js copiesOf): [{edition, format, lists, have}]. */
const copiesHad = (book) => W.copiesOf(book, { format: (e) => formatOf({ ...e, boeken: book.boeken }), isStatus });
/**
 * What you have of a book, a line per copy, for where a book turns out to be on your shelf already (the
 * scanner, a description): "Paper · Library · Study", "Paper · Gone", "E-book". With no copy known, that:
 * a book on To read is one you may be about to buy. `but`: a copy left out (the one just added).
 */
function haveLines(book, { but = null, none = true } = {}) {
  const lines = copiesHad(book).filter((c) => c.edition !== but).map(({ edition, format, have }) => [formatName(format),
    ...listsOf(book, edition).filter(({ list }) => !isStatus(list.id)).map(({ list, note }) => listName(list) + (note ? ` (${note})` : '')),
    have !== 'keep' && HAVE_NAME[have]()].filter(Boolean).join(' · '));
  if (lines.length || !none) return [...new Set(lines)];
  const status = listById(R.readingList(book));
  return [status?.id === 'to-read' ? t('Only on To read: no copy yet') : status ? t('On {list}, but no copy noted', { list: listName(status) }) : t('No copy noted')];
}
/** An icon with a class of its own (a mark on a cover). */
const markIcon = (name, cls) => { const s = icon(name); s.classList.add(cls); return s; };

function displayTitle(b) {
  if (b.title) return b.title;
  return b.pending ? `ISBN ${(b.editions ? W.mainEdition(b)?.isbn : b.isbn) || ''}` : t('Unknown book');
}

/** Small labels for the lists a book is on; in a list's own view only its note ("Lent to: …"). */
function listTags(book, current, onMove) {
  const tags = listsOf(book).map(({ list, note }) => {
    if (list === current) return note && h('span', { class: 'tag', text: `${show(list.noteLabel) || t('Note')}: ${note}` });
    const text = note ? `${listName(list)}: ${note}` : listName(list);
    // On the book's page a list of where a copy is can be tapped, to change it (openPlaces).
    if (!onMove || isStatus(list.id)) return h('span', { class: 'tag', text });
    return h('button', { class: 'tag', type: 'button', title: t('Change where it is'), 'aria-label': `${text}. ${t('Change where it is')}`, onclick: () => onMove(list) }, h('span', { text }), icon('down'));
  }).filter(Boolean);
  return tags.length ? h('div', { class: 'book-tags' }, tags) : null;
}

/** Where the copy of `book` that is on `list` is, to change without the whole form: the lists that aren't about reading. With several copies there, each has its own. */
function openPlaces(book, list, back) {
  const there = editionsOf(book).filter((e) => e.lists?.[list.id]);
  const copies = (there.length ? there : [W.mainEdition(book)]).map((e) => ({ e, was: structuredClone(e.lists || {}), on: structuredClone(e.lists || {}) }));
  sheet.open(h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    // What was changed here, on top of what the copy is by now: gone meanwhile in another tab, it is here again (places.js).
    const again = copies.filter(({ e: copy, was, on }) => changeCopy(copy, { on: was }, { on })).length > 0;
    await saveBook(book);
    back();
    if (again) toast(t('Here again'));
  } },
    sheetHead(t('Where it is'), displayTitle(book)),
    copies.map(({ e, on }) => h('div', { class: 'sheet-section form-lists' },
      several(book) && h('h3', { text: editionLine(e, book) }),
      listPicker(on, { only: (l) => !isStatus(l.id) }))),
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: back }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), t('Save')))));
}

/** The lists' tags of a row or card, with "Can go" beside them when the copy shown can go (there instead of the bookmark). */
function withHaveTag(b, tags) {
  if (haveOf(b) !== 'go') return tags;
  const tag = h('span', { class: 'tag', text: HAVE_NAME.go() });
  if (!tags) return h('div', { class: 'book-tags' }, tag);
  tags.append(tag);
  return tags;
}

/** A book in the list view, as its edition `face` (its main one unless said). */
function bookRow(book, onPick, extra, tags, face, why = '') {
  const b = look(book, face);
  tags = withHaveTag(b, tags);
  let meta;
  if (b.pending) meta = h('div', { class: 'book-meta flag' }, icon('cloud-off'), t('Will be looked up when you’re online'));
  else if (b.unresolved) meta = h('div', { class: 'book-meta flag', text: t('No match found — tap to fill in') });
  else meta = metaEl(b, book, why);
  return h('button', { class: 'book', type: 'button', onclick: (e) => onPick(book, e) },
    coverEl(b),
    h('div', { class: 'book-text' },
      h('div', { class: 'book-title' }, extra, displayTitle(b)),
      h('div', { class: 'book-author', text: [b.author, inOpenSeries(b) ? '' : seriesLine(b)].filter(Boolean).join(' · ') || (b.title ? '' : b.isbn && !b.pending ? `ISBN ${b.isbn}` : '') }),
      meta, tags));
}

/* Editions: the paperback, the audiobook, the translation of one book (works.js). Each has its
   own facts (format, publisher, year, length, ISBN, language, cover, people), the lists of
   where it is, and the reads that were of it. */

/** The covers of a book's editions for the covers view: the face in front, at most three; just the book when it has one. */
function editionCovers(book, face) {
  const front = face || W.mainEdition(book);
  const others = editionsOf(book).filter((e) => e !== front && (e.cover || e.thumb));
  const seen = new Set([front.cover || front.thumb]);
  const covers = [];
  for (const e of others) { const key = e.cover || e.thumb; if (!seen.has(key)) { seen.add(key); covers.push(e); } }
  return covers.length ? [...covers.slice(-2), front].map((e) => look(book, e)) : [look(book, front)];
}

/** "English, translated from Japanese": the edition's language, and the one it was written in when that is another. */
function languageLine(e, book) {
  const was = book.originalLanguage;
  if (!e.language) return was ? t('Written in {language}', { language: languageIn(was) }) : '';
  return was && was !== e.language ? t('{language}, translated from {original}', { language: languageName(e.language), original: languageIn(was) }) : languageName(e.language);
}

/** One line about an edition: "Audiobook · 11u 36m · Audible · 2018 · stem: Roy Dotrice", its own title and language first when it has another title. */
function editionLine(e, book) {
  const x = book ? { ...e, boeken: book.boeken } : e;
  // A publication line in words stands for publisher, year and pages (the format still said).
  const facts = e.publication ? [formatName(formatOf(x)), e.publication] : [extentOf(x), e.publisher, yearOf(e.date) || e.date];
  return [e.title, e.title && e.language && e.language.toUpperCase(), ...facts,
    ...(book ? peopleSplit(book).own(e).filter((person) => !isWriter(person)).reduce((by, person) => {
      const row = by.find(([role]) => role === person.role);
      if (row) row[1].push(person.name); else by.push([person.role, [person.name]]);
      return by;
    }, []) : contributorsIn(e.people || [])).map(([role, names]) => `${roleText(role)}: ${names.join(', ')}`)]
    .filter(Boolean).join(' · ');
}

/** A rating out of ten as five stars, filled as far as it goes (9 is four and a half). */
const stars = (rating) => h('span', { class: 'stars', style: `--v:${Math.max(0, Math.min(10, rating)) / 10}`, title: `${rating}/10`, 'aria-label': `${rating}/10`, text: '★★★★★' });

/** When the book was read: "May 2013 · Apr 2018". */
function readDates(b) {
  return sortedReviews(b).filter((r) => r.date).reverse()
    .map((r) => shortMonthAndYear(new Date(`${r.date}T12:00:00`))).join(' · ');
}

/**
 * A book in the covers view: its cover (when it was read in several editions, each one's
 * cover, the latest in front), its rating in stars and, on a series' page, its number and
 * when it was read.
 */
function bookTile(book, onPick, numbered, face) {
  const b = look(book, face);
  const covers = editionCovers(book, face);
  const front = covers.length > 1
    ? h('div', { class: 'cover-stack', style: `--n:${covers.length}` }, covers.map((c, i) => { const el = coverEl(c); el.style.setProperty('--i', i); return el; }))
    : coverEl(b, false, true);
  const dates = numbered ? readDates(b) : '';
  return h('button', { class: 'tile', type: 'button', title: [displayTitle(b), b.author].filter(Boolean).join(' — '), onclick: (e) => onPick(book, e) },
    front,
    h('div', { class: 'tile-foot' },
      b.rating != null ? stars(b.rating) : h('span'),
      numbered && seriesNo(b) && h('span', { class: 'tile-no', text: seriesNo(b) })),
    h('div', { class: 'tile-dates', text: dates }));
}

/** The start of the latest review, as plain text. */
function excerpt(b) {
  const text = sortedReviews(b).find((r) => r.text)?.text || '';
  return text.replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_>#`]/g, '')
    .replace(/\s+/g, ' ').trim().slice(0, 240);
}

/** A book in the cards view: a larger cover, the details, the lists and the start of the review. */
function bookCard(book, onPick, tags, face, why = '') {
  const b = look(book, face);
  const text = excerpt(b);
  tags = withHaveTag(b, tags);
  return h('button', { class: 'bcard', type: 'button', onclick: (e) => onPick(book, e) },
    coverEl(b),
    h('div', { class: 'book-text' },
      h('div', { class: 'book-title', text: displayTitle(b) }),
      h('div', { class: 'book-author', text: [b.author, inOpenSeries(b) ? '' : seriesLine(b)].filter(Boolean).join(' · ') }),
      metaEl(b, book, why),
      text && h('p', { class: 'card-excerpt', text }),
      tags));
}

const monthLabel = (iso) => monthAndYear(new Date(iso));
const yearLabel = (iso) => String(new Date(iso).getFullYear());

function dayLabel(iso) {
  const d = new Date(iso), now = new Date();
  const start = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const days = Math.round((start(now) - start(d)) / 864e5);
  if (days <= 0) return t('Today');
  if (days === 1) return t('Yesterday');
  // Further back, a month is fine enough (and keeps years of reading from being all headings).
  if (days > 45) return monthAndYear(d);
  return d.getFullYear() === now.getFullYear() ? dayAndMonth(d) : fullDay(d);
}

/* ───────────────────────── Where you are: the menu ───────────────────────── */

// The reading lists are the places you go to; so are all books, the series, and the lists
// you keep by hand (lent out, a wishlist). Lists that belong to a set of their own, such as
// the places books stand in, narrow what you see instead: they are filters (facetsOf).
const isScope = (list) => FIXED.has(list.id) || !list.group;

/* ───────────────────────── Saved searches ─────────────────────────

   A place with its filters, and what was typed in the search, kept under a name: a word record
   {id: "search:<id>", kind: "search", value: name, address: "#/list/read?language=fr", q},
   kept on the device and synced like the other words. It is under the lists with the number of
   books it finds now: it keeps itself up to date, as the books change. */
const savedSearches = () => (VISITING ? [] : terms.filter((r) => r?.kind === 'search' && r.value && typeof r.address === 'string' && !r.gone)
  .sort((a, b) => a.value.localeCompare(b.value, LOCALE)));
/** The address of the open place and its filters, from # on ('' for every book, unfiltered). */
const placeHash = () => { const address = addressOf(); const at = address.indexOf('#'); return at < 0 ? '' : address.slice(at); };
const sameSearch = (s) => (s.address || '') === placeHash() && (s.q || '').trim() === $('search').value.trim();
/** The saved search that is open, if one is: the same place, filters and search. */
const searchOpen = () => (view.seriesIndex ? null : savedSearches().find(sameSearch) || null);
/** The books a place finds with its filters and search, from its address, as it would show them. */
function placeFound(address, q = '', facets = null) {
  const kept = { ...view };
  try {
    readRoute(address || '');
    if (view.seriesIndex || (view.list && !listById(view.list))) return [];
    const parts = Q.asked(q);
    const { filtered } = placeBooks(undefined, facets);
    return parts.length ? filtered.filter((b) => Q.finds(parts, searchFields(b))) : filtered;
  } finally { Object.assign(view, kept); }
}
/** How many books a saved search finds. */
const searchCount = (s) => placeFound(s.address, s.q).length;
// Counting is a filtering of the whole shelf per search: not on every key typed in the search,
// but a moment after the shelf is drawn, into the numbers already there (the last ones till then).
const searchCounts = new Map();
let recounting = 0;
function recountSearches() {
  clearTimeout(recounting);
  recounting = setTimeout(() => {
    for (const s of savedSearches()) {
      const n = String(searchCount(s));
      searchCounts.set(s.id, n);
      for (const el of document.querySelectorAll(`[data-search="${CSS.escape(s.id)}"] b`)) el.textContent = n;
    }
  }, 250);
}
/** Opens a saved search: its place with its filters and search, a step in history like any place. */
function openSearch(s) {
  if (picking.on) { closeLayersThen(() => openSearch(s)); return; }
  const leaving = { q: $('search').value, y: Math.round(window.scrollY), mode: view.mode };
  history.replaceState({ ...history.state, view: true, ...leaving }, '');
  history.pushState({ view: true, q: s.q || '' }, '', location.pathname + location.search + (s.address || '#/'));
  readRoute();
  $('search').value = s.q || '';
  renderLibrary();
  if (window.scrollY > $('lists').offsetTop) window.scrollTo(0, 0);
}
/** Save what is showing as a search (`saved` absent), or rename or forget a saved one. */
function openSearchForm(saved) {
  const error = errorLine();
  const suggest = () => [...$('activeFilters').querySelectorAll('.active-filter')].map((chip) => chip.textContent.replace(/^[^:]*:\s*/, '')).concat($('search').value.trim() ? [`“${$('search').value.trim()}”`] : []).join(', ');
  const called = saved?.value;   // as it opens: a sync changes the record itself
  const name = h('input', { name: 'name', value: called || suggest(), autocomplete: 'off', 'aria-label': t('Name') });
  async function submit(e) {
    e.preventDefault();
    const value = name.value.replace(/\s+/g, ' ').trim();
    if (!value) { error.textContent = t('A search needs a name.'); error.hidden = false; name.focus(); return; }
    if (savedSearches().some((x) => x.id !== saved?.id && fold(x.value) === fold(value))) { error.textContent = t('There is already a search with that name.'); error.hidden = false; name.focus(); return; }
    const live = saved && (terms.find((x) => x.id === saved.id) || saved);
    await saveTerm(saved ? { ...live, ...(value !== called && { value }) } : { id: `search:${newId()}`, kind: 'search', value, address: placeHash(), q: $('search').value.trim() });
    sheet.close();
    renderLibrary();
    if (!saved) toast(t('Saved: “{name}” is under your lists now', { name: value }));
  }
  async function remove() {
    await forgetTerm(saved.id);
    sheet.close();
    renderLibrary();
    toast(t('Forgot the search “{name}”', { name: saved.value }), { action: t('Undo'), onAction: async () => { await saveTerm(saved); renderLibrary(); } });
  }
  sheet.open(h('form', { novalidate: true, onsubmit: submit },
    sheetHead(saved ? t('Saved search') : t('Save this search')),
    h('label', { class: 'field' }, h('span', { text: t('Name') }), name),
    h('p', { class: 'sheet-note', text: saved ? t('It shows this place with these filters, whatever books are there by then.')
      : t('This place with these filters, and what you typed in the search, under your lists. It keeps itself up to date.') }),
    h('div', { class: 'btn-row sheet-actions' },
      error,
      saved && h('button', { class: 'btn btn-quiet btn-danger', type: 'button', 'aria-label': t('Forget this search'), title: t('Forget this search'), onclick: remove }, icon('trash')),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => sheet.close() }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), t('Save')))));
  name.focus();
  name.select();
}

function renderNav() {
  const counts = new Map(lists.map((l) => [l.id, 0]));
  for (const b of books) for (const id of Object.keys(shelves(b))) if (counts.has(id)) counts.set(id, counts.get(id) + 1);
  const go = (target) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;   // let the browser open a new tab
    e.preventDefault();
    setView(target);
  };
  const here = searchOpen();
  const plain = !view.series && !view.seriesIndex && !view.author && !view.tag && !here;
  // `inSheet`: the link is in the More sheet, which closes first; only then is there a new view.
  const link = (target, href, isCurrent, name, count, inSheet) => h('a', {
    class: 'nav-item', href, 'aria-current': isCurrent ? 'page' : null, 'data-list': typeof target === 'string' ? target : null,
    onclick: inSheet ? (e) => { e.preventDefault(); closeLayersThen(() => setView(target)); } : go(target),
  }, h('span', { text: name }), h('b', { text: statNumber(count) }));
  const item = (id, name, count, inSheet) => link(id, id ? `#/list/${encodeURIComponent(id)}` : '#/', view.list === id && plain, name, count, inSheet);
  const seriesCount = new Set(books.map((b) => b.series).filter(Boolean)).size;
  // Only what has books on it (and what is open): an empty list is no place to go.
  const worth = (l) => counts.get(l.id) > 0 || view.list === l.id;
  const reading = ['reading', 'to-read', 'read', 'abandoned'].map(listById).filter((l) => l && (l.id !== 'abandoned' || worth(l)));
  const kept = lists.filter((l) => !FIXED.has(l.id) && isScope(l) && worth(l));
  const series = (inSheet) => seriesCount > 0 && link({ seriesIndex: true }, '#/series', view.seriesIndex || !!view.series, t('Series'), seriesCount, inSheet);
  const saved = savedSearches();
  const searchItem = (s, inSheet) => h('a', {
    class: 'nav-item', href: s.address || '#/', 'aria-current': s === here ? 'page' : null, 'data-search': s.id,
    onclick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (inSheet) closeLayersThen(() => openSearch(s)); else openSearch(s); },
  }, h('span', { text: s.value }), h('b', { text: searchCounts.has(s.id) ? statNumber(searchCounts.get(s.id)) : '' }));
  if (saved.length) recountSearches();
  const searches = (inSheet) => saved.length > 0 && h('div', { class: inSheet ? 'nav-group more-searches' : 'nav-group' },
    h('span', { class: 'nav-label', text: t('Searches') }), saved.map((s) => searchItem(s, inSheet)));
  const edit = () => !VISITING && h('button', { class: 'nav-item nav-edit', type: 'button', onclick: () => openLists() }, icon('list'), h('span', { text: t('Edit lists') }));

  // Beside the books on a wide screen, under adding a book (which floats over the books on a phone).
  fill($('lists'),
    !VISITING && h('button', { class: picking.on ? 'side-add idle' : 'side-add', type: 'button', onclick: () => openAdd() }, icon('plus'), h('span', { text: t('Add a book') })),
    h('div', { class: 'nav-group' }, reading.map((l) => item(l.id, listName(l), counts.get(l.id)))),
    h('div', { class: 'nav-group' }, item(null, t('All books'), books.length), series()),
    kept.length > 0 && h('div', { class: 'nav-group' },
      h('span', { class: 'nav-label', text: t('Lists') }),
      kept.map((l) => item(l.id, listName(l), counts.get(l.id)))),
    searches(false),
    h('div', { class: 'nav-group' }, edit()));

  // Under the thumb on a phone: the four places you go to most, and the rest behind More.
  const tab = (name, label, target, href, isCurrent) => h('a', { class: 'bar-item', href, 'aria-current': isCurrent ? 'page' : null, onclick: go(target) }, icon(name), h('span', { text: label }));
  const elsewhere = !['reading', 'to-read', 'read', null].includes(view.list) || !plain;
  // (A public library may not have all three.)
  const tabOf = (id, name) => listById(id) && tab(name, listName(listById(id)), id, `#/list/${id}`, view.list === id && plain);
  fill($('bar'),
    tabOf('reading', 'book-open'),
    tabOf('to-read', 'bookmark'),
    tabOf('read', 'check'),
    tab('library', t('All'), null, '#/', view.list === null && plain),
    h('button', {
      class: 'bar-item', type: 'button', 'aria-current': elsewhere ? 'page' : null,
      onclick: () => sheet.open(h('div', null,
        sheetHead(t('More')),
        h('div', { class: 'more-nav' },
          series(true), reading.filter((l) => l.id === 'abandoned').map((l) => item(l.id, listName(l), counts.get(l.id), true)),
          kept.map((l) => item(l.id, listName(l), counts.get(l.id), true)), searches(true), edit()))),
    }, icon('more'), h('span', { text: t('More') })));
}

/* ───────────────────────── The order of the books ───────────────────────── */

/** "Ursula K. Le Guin" → "le guin ursula k": a name as it is sorted, by surname with its particles. */
function surnameFirst(name) {
  // Only what is a name counts: "Platon ." is Platon, "Mitric -Nicolas" is Nicolas Mitric... as far as can be told.
  const words = String(name || '').split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}.]+$/gu, '')).filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (words.length < 2) return fold(words[0] || '');
  const cut = G.surnameAt(words);
  return fold(`${words.slice(cut).join(' ')} ${words.slice(0, cut).join(' ')}`);
}
/** "The Lord of the Rings" → "lord of the rings", "L'Étranger" → "etranger", "'t Hart" → "hart":
 *  a title or a series name as it is put in order, without the article it starts with. */
const sortKey = (s) => fold(s).replace(/^[^\p{L}\p{N}]+/u, '')
  .replace(/^(?:(?:the|a|an|de|het|een|t|le|la|les|der|die|das|ein|eine|un|une|el|los|las|il|lo|gli)\s+|l['’]\s*)(?=[\p{L}\p{N}])/u, '');
const titleKey = (b) => sortKey(b.title);
/** The day a book was last read ('' if it wasn't, or it isn't said when): of its reads (works.js readsView). */
const lastRead = (b) => W.readsOfBook(b).reduce((latest, r) => (r.date && r.date > latest ? r.date : latest), '');
/** The years a book was read in. */
const readYears = (b) => [...new Set(W.readsOfBook(b).map((r) => String(r.date || '').slice(0, 4)).filter((y) => /^\d{4}$/.test(y)))];
/** A book's reads with a date, oldest first, as the exports give them: {date, rating, text, dnf, ed}. */
const datedReads = (book) => W.readsOfBook(book).filter((r) => r.date).sort((a, b) => (a.date < b.date ? -1 : 1))
  .map((r) => ({ id: r.id, date: r.date, rating: r.review?.rating ?? null, text: r.review?.text, dnf: r.state === 'abandoned', ed: r.ed }));
/** The span of years a Year read filter holds ("2009-2015", or "2015" for one), as [from, to]; null when there is none. */
function yearRange(values) {
  const years = (values || []).flatMap((v) => String(v).match(/\d{4}/g) || []).map(Number);
  return years.length ? [Math.min(...years), Math.max(...years)] : null;
}
const spanValue = ([from, to]) => (from === to ? String(from) : `${from}-${to}`);
const spanName = ([from, to]) => (from === to ? String(from) : `${from}–${to}`);
/** Whether `b` was read within the span [from, to]. */
const readWithin = (b, [from, to]) => readYears(b).some((y) => Number(y) >= from && Number(y) <= to);
/** How long a book is, in pages; an audiobook's hours count for forty pages each, as the booklog reckons, and a run of comics is its issues times the pages of one. */
const lengthOf = (b) => (formatOf(b) === 'audiobook' && minutesOf(b.duration) != null ? Math.round((minutesOf(b.duration) * 2) / 3) : b.pages ? b.pages * issuesOf(b) : null);

const seriesPlace = (b) => String(Math.round((b.seriesNumber ?? 9999) * 100)).padStart(8, '0');
/** On a writer's page: the series by when their first book came out (on the whole shelf), each in
 *  its own order, and the books in no series after them, by when they came out. */
function seriesByStart() {
  const begun = new Map();
  for (const [name, members] of seriesMap()) begun.set(name, members.map(W.firstOut).filter(Boolean).sort()[0] || '9999-99-99');
  return {
    value: (b) => (b.series ? `${begun.get(b.series)} ${sortKey(b.series)} ${seriesPlace(b)}` : null),
    within: (b) => W.firstOut(b) || '9999-99-99',
  };
}
/** Each book's place among its writer's books (W.writerOrder), reckoned over the whole shelf, so
 *  that a filter doesn't move a series: → (book) → a key that sorts in that order. */
function writerPlaces() {
  const byWriter = new Map();
  for (const b of books) {
    const who = surnameFirst(authorsOf(b)[0]);
    (byWriter.get(who) || byWriter.set(who, []).get(who)).push(b);
  }
  const places = new Map();
  for (const own of byWriter.values()) for (const [b, place] of W.writerOrder(own)) places.set(b, place);
  return (b) => places.get(b) ?? '';
}

// Each order: what it is called, which way it runs when first chosen (1 up, -1 down), the
// value it sorts by (null or '' sorts last, whichever way), and the heading books share. An
// order with `prepare` reckons, once per drawing, a `value` of its own for the place it is in
// and/or a `within`: the order of books that share a value, always forwards.
const dateHeading = (iso) => (iso ? { list: dayLabel, cards: monthLabel, covers: yearLabel }[view.mode](iso) : t('No date'));
const SORTS = {
  added: { name: () => t('Date added'), dir: -1, value: (b, on) => on(b), heading: (v) => dateHeading(v) },
  read: { name: () => t('Date read'), dir: -1, value: (b) => lastRead(b), heading: (v) => (v ? { list: monthLabel, cards: monthLabel, covers: yearLabel }[view.mode](v) : t('No date')) },
  changed: { name: () => t('Last changed'), dir: -1, value: (b) => b.modified || b.added, heading: (v) => dateHeading(v) },
  author: { name: () => t('Author'), dir: 1, value: (b) => surnameFirst(authorsOf(b)[0]), prepare: () => ({ within: writerPlaces() }), heading: (v) => (v ? v[0].toUpperCase() : t('No author')) },
  title: { name: () => t('Title'), dir: 1, value: (b) => titleKey(b), heading: (v) => (v ? v[0].toUpperCase() : '') },
  rating: { name: () => t('Rating'), dir: -1, value: (b) => b.rating ?? null, heading: (v) => (v == null ? t('Not rated') : `★ ${v}`) },
  year: { name: () => t('Year published'), dir: -1, value: (b) => yearOf(W.mainEdition(b).date) || null, heading: (v) => v || t('No year') },
  length: { name: () => t('Length|order'), dir: 1, value: (b) => lengthOf(look(b)), heading: () => '' },
  series: { name: () => t('Series|one'), dir: 1, value: (b) => (b.series ? `${sortKey(b.series)} ${seriesPlace(b)}` : null), prepare: () => (view.author ? seriesByStart() : {}), heading: (v, b) => b.series || t('Not in a series') },
};

/** What the order is kept under: each place has its own. */
const scopeKey = () => (view.series ? 'series' : view.author ? 'author' : view.tag ? 'tag' : view.list || 'all');
/** The order that suits a place when none was chosen: what you'd ask of it. */
function defaultSort() {
  if (view.list === 'reading') return { key: 'changed', dir: -1 };   // where was I?
  if (view.list === 'read' || view.list === 'abandoned') return { key: 'read', dir: -1 };   // what did I read, and when?
  if (view.list === 'lent') return { key: 'added', dir: 1 };   // who has had it longest?
  if (view.author) return { key: 'series', dir: 1 };
  return { key: 'added', dir: -1 };
}
function sortOf() {
  const kept = view.sort || store.get('sorts', {})[scopeKey()];
  return kept && SORTS[kept.key] ? kept : defaultSort();
}

function openSortSheet() {
  const now = sortOf();
  const row = ([key, sort]) => h('button', {
    class: 'way', type: 'button', 'aria-pressed': String(key === now.key),
    // The order you have: the other way round. Another: the way it usually runs.
    onclick: () => closeLayersThen(() => refine({ sort: { key, dir: key === now.key ? -now.dir : sort.dir } })),
  }, icon(key === now.key ? (now.dir > 0 ? 'up' : 'down') : 'dot'), h('span', { class: 'way-text' }, h('span', { text: sort.name() })), h('span'));
  sheet.open(h('div', null,
    sheetHead(t('Order'), t('Choose the same one again to turn it round.')),
    h('div', { class: 'ways sort-ways' }, Object.entries(SORTS).map(row))));
}

/* ───────────────────────── Filters: narrowing what a place shows ───────────────────────── */

const RATINGS = [['9', '★ 9–10', (r) => r >= 9], ['7', '★ 7–8', (r) => r >= 7 && r < 9], ['5', '★ 5–6', (r) => r >= 5 && r < 7], ['0', () => t('Below 5'), (r) => r != null && r < 5], ['none', () => t('Not rated'), (r) => r == null]];

/**
 * What the books of a place can be narrowed by: [{key, name, values: [{value, name, test}]}].
 * Each facet says of a book which of its values it has. Which facets there are depends on
 * where you are (no reading status inside a reading list) and on the lists you keep (every
 * set of lists of your own, such as the places books stand in, is one).
 */
function facetsOf() {
  const facets = [];
  const status = FIXED.has(view.list);
  // A value says something of the book (`test(b)`), or, with `edition` set, of an edition of it
  // (`test(b, e)`): where a copy is, its format, its language, its cover.
  const ofCopy = (test) => ({ edition: true, test });
  const statuses = [...FIXED.keys()].filter((id) => !VISITING || listById(id));
  if (!status && statuses.length) {
    facets.push({ key: 'status', name: t('Reading status'),
      values: [...statuses.map((id) => ({ value: id, name: listName(listById(id) || FIXED.get(id)), test: (b) => !!shelves(b)[id] })),
        { value: 'none', name: t('No reading status'), notName: t('With a reading status'), test: (b) => !statuses.some((id) => shelves(b)[id]) }] });
  }
  const on = (e, id) => !!e.lists?.[id];
  for (const section of listSections().filter((sec) => sec.label && sec.label !== READING)) {
    facets.push({ key: `in:${section.label}`, name: show(section.label),
      values: [...section.members.map((l) => ({ value: l.id, name: listName(l), ...ofCopy((b, e) => on(e, l.id)) })),
        { value: 'none', name: t('None'), ...ofCopy((b, e) => !section.members.some((l) => on(e, l.id))) }] });
  }
  const kept = lists.filter((l) => !FIXED.has(l.id) && !l.group && l.id !== view.list);
  if (kept.length) facets.push({ key: 'on', name: t('Lists'), values: [...kept.map((l) => ({ value: l.id, name: listName(l), ...ofCopy((b, e) => on(e, l.id)) })),
    { value: 'none', name: t('On no list'), notName: t('On a list'), ...ofCopy((b, e) => !kept.some((l) => on(e, l.id))) }] });
  const formatIn = (b, e) => formatOf({ ...e, boeken: b.boeken });
  facets.push({ key: 'format', name: t('Format'),
    values: [...FORMATS.map((format) => ({ value: format, name: formatName(format), ...ofCopy((b, e) => formatIn(b, e) === format) })),
      { value: 'none', name: t('Not said'), ...ofCopy((b, e) => !formatIn(b, e)) }] });
  // Whether a paper copy is still here; e-books and audiobooks are none of these. A visitor isn't told
  // which can go (the server leaves it out), so there is nothing to choose.
  if (!VISITING) facets.push({ key: 'have', name: t('This copy'),
    values: HAVE.map((value) => ({ value, name: HAVE_NAME[value](), ...ofCopy((b, e) => formatIn(b, e) === 'paper' && haveOf({ ...e, boeken: b.boeken }) === value) })) });
  const having = (key, pick, name = (v) => v, order = (a, b) => a.localeCompare(b)) => {
    const all = [...new Set(books.flatMap(pick))].filter(Boolean).sort(order);
    return { key, values: all.map((value) => ({ value: String(value), name: name(value), test: (b) => pick(b).includes(value) })) };
  };
  // Each with a value for books that have none of it (the sheet only shows it while some book has none).
  const none = (facet, name, notName, test) => ({ ...facet, values: [...facet.values, { value: 'none', name, notName, ...test }] });
  facets.push(none({ ...having('category', (b) => b.categories || [], categoryName, (a, b) => categoryName(a).localeCompare(categoryName(b), LOCALE)), name: t('Category') },
    t('No category'), t('With a category'), { test: (b) => !b.categories?.length }));
  const languages = [...new Set(books.flatMap((b) => editionsOf(b).map((e) => e.language)))].filter(Boolean).sort();
  facets.push(none({ key: 'language', name: t('Language'), values: languages.map((code) => ({ value: code, name: languageName(code), ...ofCopy((b, e) => e.language === code) })) },
    t('No language'), t('With a language'), ofCopy((b, e) => !e.language)));
  facets.push(none({ ...having('original', (b) => [b.originalLanguage].filter(Boolean), languageName, (a, b) => languageName(a).localeCompare(languageName(b), LOCALE)), name: t('Original language'), dropdown: true },
    t('Not known'), t('Known'), { test: (b) => !b.originalLanguage }));
  if (view.list !== 'to-read' && view.list !== 'reading') {
    // A span of years, from–to (openFilterSheet draws it as a slider). A book is in it when it
    // was read in any year of it: read in 2015 and again in 2020, it is among the books of both.
    const year = { key: 'year', name: t('Year read'), span: true, values: [],
      match: (b, chosen) => { const span = yearRange(chosen); return !span || readWithin(b, span); },
      label: (value) => spanName(yearRange([value])) };
    const rating = { key: 'rating', name: t('Rating'), values: RATINGS.map(([value, name, fits]) => ({ value, name: typeof name === 'function' ? name() : name, test: (b) => fits(b.rating ?? null) })) };
    // On Read they are what you look for, so they come first.
    if (view.list === 'read') facets.unshift(year, rating); else facets.push(year, rating);
  }
  if (VISITING) { for (const facet of facets) facet.edition = facet.values.some((v) => v.edition); return facets; }
  const host = booklogHost();
  // Worked out when first asked for: it goes over the whole shelf, and every drawing makes the facets.
  let alike = null;
  const twin = (b) => (alike ??= W.twins(books)).has(b.id);
  // These are said in full, so each also says how it reads when it is left out (`notName`).
  facets.push({ key: 'other', name: t('Other'), values: [
    // A copy said to have no cover at all (`noCover`, from the cover queue) is apart, so the queue can end at zero.
    { value: 'nocover', name: t('No cover'), notName: t('With a cover'), ...ofCopy((b, e) => !e.cover && !e.thumb && !e.noCover) },
    { value: 'nocoverexists', name: t('No cover exists'), notName: t('Not marked “no cover exists”'), ...ofCopy((b, e) => !e.cover && !e.thumb && !!e.noCover) },
    // A photo taken in the scanner stays one once the server keeps it (`coverPhoto`), until it is straightened or replaced.
    { value: 'photo', name: t('Own photo as cover'), notName: t('No own photo as cover'), ...ofCopy((b, e) => !!e.coverPhoto || (!e.cover && !!e.thumb)) },
    host && { value: 'booklog', name: t('On {host}', { host }), notName: t('Not on {host}', { host }), test: (b) => !!b.boeken },
    { value: 'twins', name: t('Possibly the same book'), notName: t('Not possibly the same book'), test: twin },
    // What Needs attention looks for (openAttentionPage), each a filter of its own too.
    { value: 'nopages', name: t('No page count'), notName: t('With a page count'), ...ofCopy((b, e) => ['paper', 'ebook'].includes(formatIn(b, e)) && !e.pages && !e.publication) },
    { value: 'notfound', name: t('Not found by the catalogues'), notName: t('Found by the catalogues'), test: (b) => !!(b.unresolved || b.pending) },
    host && { value: 'unpublished', name: t('Not published to {host}', { host }), notName: t('Published without trouble'), test: (b) => !!b.boekenError },
    { value: 'begun', name: t('Review begun'), notName: t('No review begun'), test: (b) => W.readsOfBook(b).some((r) => r.review?.draft) },
    { value: 'reference', name: t('Reference work'), notName: t('Not a reference work'), test: (b) => b.reference === true },
    { value: 'maybereference', name: t('Maybe a reference work'), notName: t('Not maybe a reference work'), test: maybeReference },
  ].filter(Boolean) });
  for (const facet of facets) facet.edition = facet.values.some((v) => v.edition);
  return facets;
}

/**
 * The edition a book shows where you are (view.list) with the filters on (all but the one on
 * `except`), or null when it doesn't pass them. Filters on the book (status, category, year
 * read, rating) test the book; filters on where a copy is, format, language and cover test its
 * editions, and the book passes when one edition that is where you are passes all of them:
 * that edition is the face of the row (works.js: faceEdition). Within a facet any chosen value will do.
 */
function faceOf(b, facets, except, filters = view.filters) {
  const active = (facets || []).filter((facet) => facet.key !== except && filters[facet.key]?.length);
  if (!active.filter((facet) => !facet.edition).every((facet) => fitsFacet(facet, filters[facet.key], b))) return null;
  const test = copyTest(facets, except, filters);
  return W.faceEdition(b, { list: view.list, status: statusIds(), test: test && ((e) => test(b, e)) });
}
const passes = (b, facets, except, filters) => !!faceOf(b, facets, except, filters);
/** The filters on copies (where it is, format, language, cover) as a test of an edition `e` of `b`; null when there are none. */
function copyTest(facets, except, filters = view.filters) {
  const copies = (facets || []).filter((facet) => facet.edition && facet.key !== except && filters[facet.key]?.length);
  if (!copies.length) return null;
  return (b, e) => copies.every((facet) => fitsFacet(facet, filters[facet.key], b, e));
}

// A value of a filter can also be left out: "-magweg" is not on Mag weg (a "-" stays readable
// in the address, where a "!" would not).
const NOT = '-';
/** What is chosen in a filter: the values a book must have one of, and those it must have none of. */
function chosenIn(chosen = []) {
  const wanted = [], unwanted = [];
  for (const value of chosen) (value.startsWith(NOT) ? unwanted : wanted).push(value.startsWith(NOT) ? value.slice(NOT.length) : value);
  return { wanted, unwanted };
}
/** Whether book `b` (with `e`, that edition of it) fits what is chosen in `facet`: one of what is wanted, if anything is, and none of what is not. */
function fitsFacet(facet, chosen, b, e) {
  if (facet.match) return facet.match(b, chosen);
  const { wanted, unwanted } = chosenIn(chosen);
  const has = (v) => (v.edition ? v.test(b, e) : v.test(b));
  return (!wanted.length || facet.values.some((v) => wanted.includes(v.value) && has(v)))
    && !facet.values.some((v) => unwanted.includes(v.value) && has(v));
}

function openFilterSheet(inScope) {
  const facets = facetsOf();
  // A click beside an open dropdown closes it, as a click beside any list of choices does.
  const body = h('div', { onclick: (e) => { for (const menu of body.querySelectorAll('details.multi-select[open]')) if (!menu.contains(e.target)) menu.open = false; } });
  // Chosen here, applied when the sheet closes: only then is the address under it the current one.
  let draft = { ...view.filters };
  let dropped = null;   // the facet whose dropdown is open: drawn again, it stays open
  // Which filters and choices the sheet shows is settled once, by what the place holds, so that
  // nothing comes or goes while you choose and the sheet stays where it is: only the numbers
  // change, and a choice with nothing left goes faint. Numbers keep the width of the largest.
  const opened = { ...view.filters };
  const shown = new Map(facets.filter((facet) => !facet.span).map((facet) => {
    const counts = facet.values.map((v) => inScope.filter((b) => passes(b, facets, null, { [facet.key]: [v.value] })).length);
    const held = (opened[facet.key] || []).map((x) => (x.startsWith(NOT) ? x.slice(NOT.length) : x));
    const values = facet.values.filter((v, i) => counts[i] > 0 || held.includes(v.value));
    // A filter that can't tell the place's books apart is not worth showing: one whose only
    // value every book has, or none.
    const tells = values.length > 1 || (values.length === 1 && counts[facet.values.indexOf(values[0])] < inScope.length);
    return [facet.key, tells || held.length ? { values, width: numberWidth(Math.max(0, ...counts)) } : null];
  }));
  const draw = () => {
    const left = inScope.filter((b) => passes(b, facets, null, draft)).length;
    // Drawn again, the sheet keeps the choice you just tapped in hand (for the keyboard).
    const focused = document.activeElement?.dataset?.choice;
    body.replaceChildren(
      sheetHead(t('Filter'), plural(left, 'book')),
      h('p', { class: 'filter-hint', text: t('Tap a choice to show only those books, again to leave them out, a third time to let it go.') }),
      ...facets.map((facet) => {
        // What each value would give, with the other filters as they are.
        const others = inScope.filter((b) => passes(b, facets, facet.key, draft));
        if (facet.span) return spanSlider(facet, inScope, others, draft, (span) => {
          draft = { ...draft, [facet.key]: span ? [spanValue(span)] : [] };
          draw();
        });
        const chosen = draft[facet.key] || [];
        // A value is wanted ('in'), left out ('out') or neither; a tap goes on to the next.
        const state = (v) => (chosen.includes(v.value) ? 'in' : chosen.includes(NOT + v.value) ? 'out' : '');
        const next = { '': (v) => v.value, in: (v) => NOT + v.value, out: () => null };
        const place = shown.get(facet.key);
        if (!place) return null;
        const values = place.values.map((v) => ({ ...v, count: others.filter((b) => passes(b, facets, null, { ...draft, [facet.key]: [v.value] })).length }));
        if (facet.dropdown) {
          // Many values, each a few books (the original language): a dropdown of checkboxes. Any
          // one ticked will do; one left out (from the address, or the chips of before) stays so.
          const named = values.filter((v) => state(v)).map((v) => (state(v) === 'out' ? t('not {name}', { name: v.name }) : v.name));
          const menu = h('details', {
            class: 'multi-select', open: dropped === facet.key,
            ontoggle: (e) => { if (e.target.open) dropped = facet.key; else if (dropped === facet.key) dropped = null; },
            // Escape closes the list, not the sheet.
            onkeydown: (e) => { if (e.key === 'Escape' && e.currentTarget.open) { e.preventDefault(); e.stopPropagation(); e.currentTarget.open = false; e.currentTarget.querySelector('summary').focus(); } },
          },
          h('summary', { class: 'multi-select-button' + (named.length ? ' is-set' : '') }, h('span', { text: named.join(', ') || t('Any') }), icon('down')),
          h('div', { class: 'multi-select-list', role: 'group', 'aria-label': facet.name }, values.map((v) => h('label', { class: 'multi-select-row' + (!v.count && !state(v) ? ' is-empty' : '') },
            h('input', {
              type: 'checkbox', checked: state(v) === 'in', 'data-choice': `${facet.key}=${v.value}`, disabled: !v.count && !state(v),
              onchange: (e) => {
                draft = { ...draft, [facet.key]: [...chosen.filter((x) => x !== v.value && x !== NOT + v.value), ...(e.target.checked ? [v.value] : [])] };
                draw();
              },
            }),
            h('span', { text: v.name }), h('b', { text: statNumber(v.count) })))));
          return h('div', { class: 'sheet-section facet' }, h('h3', { text: facet.name }), menu);
        }
        return h('div', { class: 'sheet-section facet' },
          h('h3', { text: facet.name }),
          h('div', { class: 'chips' }, values.map((v) => h('button', {
            class: 'chip', type: 'button', 'aria-pressed': String(state(v) === 'in'), 'data-state': state(v) || null,
            'data-choice': `${facet.key}=${v.value}`, disabled: !v.count && !state(v),
            'aria-label': state(v) === 'out' ? v.notName || t('not {name}', { name: v.name }) : null,
            onclick: () => {
              const then = next[state(v)](v);
              draft = { ...draft, [facet.key]: [...chosen.filter((x) => x !== v.value && x !== NOT + v.value), ...(then ? [then] : [])] };
              draw();
            },
          }, state(v) === 'out' && icon('ban'), h('span', { text: v.name }), h('b', { text: statNumber(v.count), style: `min-width: ${place.width}ch` })))));
      }).filter(Boolean),
      h('div', { class: 'btn-row sheet-actions' },
        h('button', { class: 'btn btn-outline', type: 'button', text: t('Clear'), disabled: !Object.values(draft).some((values) => values.length), onclick: () => { draft = {}; draw(); } }),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => sheet.close() }, icon('check'), t('Show {n}', { n: plural(left, 'book') }))));
    if (focused) [...body.querySelectorAll('[data-choice]')].find((el) => el.dataset.choice === focused)?.focus({ preventScroll: true });
  };
  draw();
  sheet.open(body, () => refine({ filters: draft }));
}

/**
 * Years read as a span: a slider with a handle at each end, over a small column per year of
 * how many books (with the other filters as they are) were read in it. The whole span is no
 * filter at all. `choose(span)` is called when a handle is let go (null: every year).
 */
function spanSlider(facet, inScope, others, draft, choose) {
  const years = inScope.flatMap(readYears).map(Number);
  if (!years.length) return null;
  const min = Math.min(...years), max = Math.max(...years);
  if (min === max) return null;
  const chosen = yearRange(draft[facet.key]);
  let from = Math.max(min, Math.min(max, chosen?.[0] ?? min)), to = Math.max(from, Math.min(max, chosen?.[1] ?? max));
  const counts = new Map(), all = new Map();
  for (const b of others) for (const y of readYears(b)) counts.set(Number(y), (counts.get(Number(y)) || 0) + 1);
  for (const b of inScope) for (const y of readYears(b)) all.set(Number(y), (all.get(Number(y)) || 0) + 1);
  // Measured against the place, not what is left: the columns shrink as filters narrow, never jump.
  const most = Math.max(1, ...all.values());
  const columns = [];
  for (let y = min; y <= max; y++) columns.push(h('span', { title: `${y}: ${plural(counts.get(y) || 0, 'book')}`, style: `height: ${Math.max(counts.get(y) ? 6 : 0, ((counts.get(y) || 0) / most) * 100)}%` }));
  const readout = h('span', { class: 'span-readout' });
  const fill = h('span', { class: 'span-fill' });
  const at = (y) => (y - min) / (max - min);
  // While a handle moves, only what shows the span follows it; letting go chooses it.
  const show = () => {
    readout.textContent = from === min && to === max ? t('All years') : spanName([from, to]);
    fill.style.left = `calc(10px + (100% - 20px) * ${at(from)})`;
    fill.style.right = `calc(10px + (100% - 20px) * ${1 - at(to)})`;
    columns.forEach((c, i) => c.classList.toggle('in', min + i >= from && min + i <= to));
    // Two handles on one spot: the one that can still move away from the end it is near is on top.
    fromHandle.style.zIndex = from > (min + max) / 2 ? 3 : 2;
  };
  const handle = (which) => h('input', {
    type: 'range', min, max, step: 1, value: which === 'from' ? from : to, 'data-handle': which,
    'aria-label': `${facet.name}: ${which === 'from' ? t('From') : t('To')}`,
    oninput: (e) => {
      const y = Number(e.target.value);
      if (which === 'from') from = Math.min(y, to); else to = Math.max(y, from);
      e.target.value = which === 'from' ? from : to;
      show();
    },
    onchange: () => {
      choose(from === min && to === max ? null : [from, to]);
      // Drawn again, the sheet keeps the handle in hand for the keyboard.
      document.querySelector(`.span-slider input[data-handle="${which}"]`)?.focus();
    },
  });
  const fromHandle = handle('from'), toHandle = handle('to');
  const el = h('div', { class: 'sheet-section facet span-slider' },
    h('div', { class: 'span-head' }, h('h3', { text: facet.name }), readout),
    h('div', { class: 'span-columns', 'aria-hidden': 'true' }, columns),
    h('div', { class: 'span-range' }, h('span', { class: 'span-track' }), fill, fromHandle, toHandle),
    h('div', { class: 'span-ends', 'aria-hidden': 'true' }, h('span', { text: String(min) }), h('span', { text: String(max) })));
  show();
  return el;
}

/**
 * Under the search box: what the view is narrowed by, each to be taken off again (or, `only`,
 * that it shows the selected books). More than three values of one filter, chosen or left out,
 * are one chip ("Category: 17 left out"), which names them when you point at it.
 */
function drawActiveFilters(facets, only = false) {
  const MANY = 3;
  const chips = only ? [h('button', { class: 'chip active-filter', type: 'button', title: t('Remove'), onclick: () => showPicked(false) }, t('Selected'), icon('x'))] : facets.flatMap((facet) => {
    const chosen = view.filters[facet.key] || [];
    const take = (gone) => refine({ filters: { ...view.filters, [facet.key]: chosen.filter((x) => !gone.includes(x)) } });
    const each = chosen.map((value) => {
      const out = !facet.match && value.startsWith(NOT), plain = out ? value.slice(NOT.length) : value;
      const found = facet.values.find((v) => v.value === plain);
      const named = facet.label ? facet.label(value) : found?.name || plain;
      return { value, out, name: out ? found?.notName || t('not {name}', { name: named }) : named, plain: named };
    });
    return [false, true].flatMap((out) => {
      const these = each.filter((x) => x.out === out);
      if (these.length > MANY) {
        return [h('button', {
          class: 'chip active-filter', type: 'button', 'data-state': out ? 'out' : null,
          title: `${these.map((x) => x.plain).join(', ')}\n${t('Remove')}`,
          onclick: () => take(these.map((x) => x.value)),
        }, `${facet.name}: ${out ? t('{n} left out', { n: these.length }) : t('{n} selected', { n: these.length })}`, icon('x'))];
      }
      return these.map((x) => h('button', {
        class: 'chip active-filter', type: 'button', title: t('Remove'), 'data-state': out ? 'out' : null,
        onclick: () => take([x.value]),
      }, `${facet.name}: ${x.name}`, icon('x')));
    });
  });
  // Narrowed to the copies without a cover: they can be gone through, one by one, in this order.
  if (!only && !VISITING && (view.filters.other || []).includes('nocover')) {
    chips.push(h('button', { class: 'chip go-through', type: 'button', onclick: () => openCoverQueue(coverQueueOf(shown.rows, (b) => shown.faces?.get(b) || W.mainEdition(b))) },
      icon('image'), t('Go through them')));
  }
  // Filters chosen: they can be kept as a search; a saved search that is open: its name, to rename or forget it.
  const set = facets.reduce((n, facet) => n + (view.filters[facet.key] || []).length, 0);
  const saved = !only && !VISITING && searchOpen();
  if (saved) chips.unshift(h('button', { class: 'chip saved-search', type: 'button', title: t('Rename or forget'), onclick: () => openSearchForm(saved) }, icon('bookmark'), saved.value));
  else if (!only && !VISITING && set) chips.push(h('button', { class: 'chip go-through', type: 'button', onclick: () => openSearchForm() }, icon('bookmark'), t('Save search')));
  $('activeFilters').replaceChildren(...chips);
  $('activeFilters').hidden = !chips.length;
  // Filters only: showing the selected books isn't one.
  $('filterCount').textContent = set ? String(set) : '';
  $('filterCount').hidden = !set;
}

/** All series, by name: a few covers, how many books, how many of them read. */
// What you know of a series beyond its books, on a record like a list word's: {id:
// "series:Discworld", kind: "series", value: "Discworld", total: 41, complete, doneWith,
// hardcover, wikidata} (see lookUpSeries), kept on the device and synced with an account.
const seriesFacts = () => (wordCache.series ??= new Map(terms.filter((r) => r?.kind === 'series' && r.value && !r.gone).map((r) => [r.value, r])));
const seriesRecord = (name) => seriesFacts().get(name) || null;
/** The highest whole number a book of yours has in a series, or 0. */
const ownHighest = (name) => Math.max(0, ...books.filter((b) => b.series === name).map((b) => Math.floor(seriesOrder(b))).filter(Number.isFinite));
/** How many books a series has in all (the number of its last book), when that is known: never fewer than the highest number you have; or null. */
function seriesTotal(name) {
  const n = Math.floor(Number(seriesRecord(name)?.total));
  return Number.isFinite(n) && n > 0 ? Math.max(n, ownHighest(name)) : null;
}
/** How many books a series has in all: its length, and one more when it has a #0 (a prequel), on your shelf or in the sources; or null. */
function seriesSize(name) {
  const total = seriesTotal(name);
  if (!total) return null;
  const zero = books.some((b) => b.series === name && Math.floor(seriesOrder(b)) === 0) || (!VISITING && seriesVolumes(name).some((v) => v.n === 0));
  return total + (zero ? 1 : 0);
}
/** A record's id for a series: its name, or for a long one the start of it and a number made of all of it (an id is at most 64 characters). */
function seriesId(name) {
  if (name.length <= 56) return `series:${name}`;
  let sum = 5381;
  for (const ch of name) sum = (sum * 33 + ch.codePointAt(0)) >>> 0;
  return `series:${name.slice(0, 44)}~${sum.toString(36)}`;
}
/** Changes a series' record: `patch`'s fields, a null one taken away. */
async function saveSeries(name, patch) {
  const id = seriesId(name), prior = terms.find((x) => x.id === id);
  if (!prior && Object.values(patch).every((v) => v == null || v === false)) return;
  const record = { ...(prior || { id, kind: 'series', value: name }), ...patch };
  for (const [k, v] of Object.entries(patch)) if (v == null) delete record[k];
  // The server asks Hardcover again each month about a series neither complete nor done with (check_series).
  if (record.hardcover?.id) record.hardcover = { ...record.hardcover, running: !record.complete && !record.doneWith };
  await saveTerm(record);
}

/**
 * A series, book by book: a square per book at its number, as strong as its rating (a 4 or
 * lower in the other hue, none grey), a dot for a number that isn't on the shelf and "+n" for
 * a longer run of them: between the books, before the first of them, and after the last when
 * the series is known to have more (`total`). Books without a number come last. On a
 * person's page the books of the series that aren't theirs (not in `mine`) are outlines. A
 * square opens its book.
 */
function seriesStrip(members, mine, total = seriesTotal(members[0]?.series)) {
  const cells = [];
  let last = null, loose = false, ended = false;
  // What Hardcover says the series has (seriesVolumes): a number not on the shelf gets a name, and opens.
  const name = members[0]?.series, volumes = name && !VISITING ? volumesByNumber(name) : new Map();
  // The numbers from `from` to `to`, which aren't on the shelf.
  const missing = (from, to) => {
    if (to < from) return;
    const named = [];
    for (let k = from; k <= to; k++) if (volumes.has(k)) named.push(volumes.get(k));
    if (to - from < 3) {
      for (let k = from; k <= to; k++) {
        const v = volumes.get(k);
        cells.push(v
          ? h('button', { class: 'strip-hole named', type: 'button', title: `#${k} · ${v.title}`, 'aria-label': `#${k} · ${v.title}`, onclick: () => openVolumes(name, [v]) })
          : h('span', { class: 'strip-hole', title: t('Number {n} is not on the shelf', { n: k }) }));
      }
    } else if (named.length) {
      cells.push(h('button', { class: 'strip-gap named', type: 'button', text: `+${to - from + 1}`, title: t('Numbers {from}–{to} are not on the shelf', { from, to }), onclick: () => openVolumes(name, named) }));
    } else cells.push(h('span', { class: 'strip-gap', text: `+${to - from + 1}`, title: t('Numbers {from}–{to} are not on the shelf', { from, to }) }));
  };
  // After the last numbered book: what the series still has.
  const end = () => { if (!ended && last != null && total) missing(last + 1, total); ended = true; };
  for (const b of members) {
    const n = seriesOrder(b);
    if (Number.isFinite(n)) {
      const whole = Math.floor(n);
      missing(last == null ? 1 : last + 1, whole - 1);
      last = Math.max(last ?? whole, whole);
    } else if (!loose && cells.length) {
      end();
      loose = true;
      cells.push(h('span', { class: 'strip-space' }));
    }
    const rating = b.rating != null && Number.isFinite(Number(b.rating)) ? Number(b.rating) : null;
    const low = rating != null && rating <= 4;
    const tint = rating == null ? null : low ? Math.min(100, 48 + (4 - rating) * 13) : [22, 36, 56, 74, 88, 100][Math.min(5, Math.max(0, Math.round(rating) - 5))];
    const label = [b.title, seriesNo(b) && `#${seriesNo(b)}`, rating != null && `★ ${statNumber(rating, Number.isInteger(rating) ? 0 : 1)}`].filter(Boolean).join(' · ');
    cells.push(h('button', {
      class: `strip-book${mine && !mine.has(b) ? ' theirs' : rating == null ? ' unrated' : low ? ' low' : ''}`, type: 'button',
      title: label, 'aria-label': label, style: tint != null ? `--tint: ${tint}%` : null,
      onclick: () => openBook(b, members),
    }));
  }
  end();
  return h('div', { class: 'strip' }, cells);
}

/* A series looked up (Look up, on its page): what Hardcover and Wikidata say it has, number by
   number, kept on the series' record. `hardcover`: {id, name, count, completed, checked, volumes:
   [{n, id, title, year, date, authors, cover}], running, news}, asked through the server (the token
   is the owner's, server/shelf/hardcover.py), so only with an account and when the server says it
   has Hardcover; {none: true} when it is not the series there. `wikidata`: {id, checked, volumes:
   [{n, id, title, other, year, authors}]}, asked from this device, with or without an account
   (`title` in the series' language, `other` in another). With your marks: `total` (its length),
   `complete` (no more volumes are coming) and `doneWith` (what you lack isn't offered any more),
   and `notSame`: ['n|bookId'], the books you said aren't the volume they looked like.
   A series neither complete nor done with is asked again monthly (server: check_series). Your
   numbers win: where a source numbers a book of yours differently, that is said, never changed. */

/** What Hardcover said of a series, or null. */
const seriesHardcover = (name) => { const hc = seriesRecord(name)?.hardcover; return hc?.id ? hc : null; };
const saveSeriesHardcover = (name, hardcover) => saveSeries(name, { hardcover });
/** What the sources say a series has, in order: [{n, id, title, authors, year, cover}]. A title in the series' language (Wikidata) first, then Hardcover's; Hardcover's cover. */
function seriesVolumes(name) {
  const byN = new Map();
  for (const v of seriesRecord(name)?.wikidata?.volumes || []) {
    if (Number.isFinite(v.n) && !byN.has(v.n)) byN.set(v.n, { n: v.n, id: v.id, title: v.title || v.other, authors: v.authors || [], year: v.year || null, cover: '', own: v.title, source: 'Wikidata' });
  }
  for (const v of seriesHardcover(name)?.volumes || []) {
    if (!Number.isFinite(v.n)) continue;
    const w = byN.get(v.n);
    byN.set(v.n, { ...v, source: 'Hardcover', ...(w && { title: w.own || v.title || w.title, year: w.year || v.year, authors: v.authors?.length ? v.authors : w.authors }) });
  }
  return [...byN.values()].sort((a, b) => a.n - b.n);
}
/** The volumes by their whole number (a novella at 4.5 has no dot of its own); none for a series you are done with. */
const volumesByNumber = (name) => (seriesRecord(name)?.doneWith ? new Map() : new Map(seriesVolumes(name).filter((v) => Number.isInteger(v.n)).map((v) => [v.n, v])));
/** A book of yours that is this volume (the same title, by the same writer or none said). */
function onShelfAs(name, v) {
  return books.find((b) => b.series === name && knownAs(b, v.title)) || books.find((b) => knownAs(b, v.title) && (!v.authors?.length || v.authors.some((a) => fold(b.author).includes(fold(a)))));
}
/** Whether a book of yours goes by a title: its own, its original's or an edition's, with or
 *  without what is in brackets after it ("Wit'ch Fire (Banned & the Banished)" is "Wit'ch Fire"). */
const knownAs = (b, title) => [b.title, b.originalTitle, ...editionsOf(b).map((e) => e.title)].some((one) => one && W.sameTitle(one, title));
/** The language most of your books in a series are in (two letters): the language its titles are wanted in. */
function seriesLanguage(name) {
  const count = {};
  for (const b of books) {
    if (b.series !== name) continue;
    const l = String(W.mainEdition(b)?.language || '').toLowerCase().slice(0, 2);
    if (/^[a-z]{2}$/.test(l)) count[l] = (count[l] || 0) + 1;
  }
  return Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || (lang === 'nl' ? 'nl' : 'en');
}

const WDQS = 'https://query.wikidata.org/sparql?format=json&query=';
const sparql = async (query) => (await getJSON(WDQS + encodeURIComponent(query), 20000)).results?.bindings || [];
const wikidataLang = (language) => (/^[a-z]{2,3}$/.test(language) ? language : 'en');
/** The items Wikidata finds by a name (in `language` and in English), each with how many works are numbered in it, most first: [{id, label, description, n}]. */
async function wikidataCandidates(query, language) {
  const lang = wikidataLang(language), found = new Map();
  for (const l of new Set([lang, 'en'])) {
    const hits = (await getJSON(`${WIKIDATA}&action=wbsearchentities&type=item&limit=7&language=${l}&uselang=${lang}&search=${encodeURIComponent(query)}`)).search || [];
    for (const x of hits) if (/^Q\d+$/.test(x.id) && !found.has(x.id)) found.set(x.id, { id: x.id, label: x.label || x.id, description: x.description || '', n: 0 });
  }
  if (!found.size) return [];
  const counts = await sparql(`SELECT ?s (COUNT(?w) AS ?n) WHERE { VALUES ?s { ${[...found.keys()].map((q) => `wd:${q}`).join(' ')} } ?w p:P179 ?st . ?st ps:P179 ?s ; pq:P1545 ?o . } GROUP BY ?s`);
  for (const c of counts) found.get(c.s.value.split('/').pop()) && (found.get(c.s.value.split('/').pop()).n = Number(c.n.value));
  return [...found.values()].sort((a, b) => b.n - a.n);
}
/**
 * Wikidata's works of a series that have a number in it (P179 part of the series, its P1545
 * series ordinal). `id`: the series' item, else found by its name (of what the name finds in
 * the series' language and in English, the item with most numbered works; you can choose
 * another, openWikidataChoice). → {id, label, volumes} or null.
 */
async function seriesFromWikidata(name, id, language) {
  const lang = wikidataLang(language);
  let label;
  if (!id) {
    const best = (await wikidataCandidates(name, lang))[0];
    if (!best?.n) return null;
    ({ id, label } = best);
  }
  if (!/^Q\d+$/.test(id)) return null;
  const rows = await sparql(`SELECT ?w ?o (MIN(?d) AS ?date) (SAMPLE(?l1) AS ?own) (SAMPLE(?l2) AS ?other) (GROUP_CONCAT(DISTINCT ?an; separator="|") AS ?authors) WHERE {
  ?w p:P179 ?st . ?st ps:P179 wd:${id} ; pq:P1545 ?o .
  OPTIONAL { ?w rdfs:label ?l1 FILTER(LANG(?l1) = "${lang}") }
  OPTIONAL { ?w rdfs:label ?l2 FILTER(LANG(?l2) IN ("en", "nl", "fr", "de")) }
  OPTIONAL { ?w wdt:P577 ?d }
  OPTIONAL { ?w wdt:P50|wdt:P58 ?a . ?a rdfs:label ?an FILTER(LANG(?an) = "en") }
} GROUP BY ?w ?o LIMIT 3000`);
  const seen = new Set(), volumes = [];
  for (const r of rows) {
    const n = Number(r.o?.value), title = r.own?.value || '', other = r.other?.value || '';
    if (!Number.isFinite(n) || seen.has(n) || !(title || other)) continue;
    seen.add(n);
    const year = Number(String(r.date?.value || '').slice(0, 4));
    volumes.push({ n, id: r.w.value.split('/').pop(), title, other, year: year > 0 ? year : null, authors: (r.authors?.value || '').split('|').filter(Boolean) });
  }
  return volumes.length ? { id, label, volumes: volumes.sort((a, b) => a.n - b.n) } : null;
}

/** The highest whole number of a series that the sources (`hardcover`, `wikidata`: as they are kept) or your books have, or 0. */
const highestKnown = (name, hardcover, wikidata) => Math.max(0, ...[...(hardcover?.volumes || []), ...(wikidata?.volumes || [])].map((v) => v.n).filter(Number.isInteger), ownHighest(name));

/**
 * Asks Hardcover (`hardcoverId`: that series there) and Wikidata (`wikidata`: {id, label}, that
 * item there) about a series, at the same time, and keeps what they say; its length becomes the
 * highest number anyone knows, yours included, unless you marked it finished (after a source
 * chosen by hand, what the one before said no longer counts). → {failed: [source names],
 * choose: Hardcover's proposals when it knows no series by this name}.
 */
async function lookUpSeries(name, { hardcoverId, wikidata: chosen } = {}) {
  const rec = seriesRecord(name) || {};
  const today = new Date().toISOString().slice(0, 10);
  const patch = {}, said = { failed: [] };
  const hardcover = async () => {
    let id = hardcoverId || rec.hardcover?.id;
    if (!id) {
      const { found } = await api('hardcover', { name });
      const same = found.find((s) => W.fold(s.name) === W.fold(name));
      if (!same) { said.choose = found; return; }
      id = same.id;
    }
    const { series } = await api('hardcover', { id });
    if (!series) return;
    patch.hardcover = { id: series.id, name: series.name, count: series.books_count, completed: series.completed, checked: today, volumes: series.volumes, news: [] };
  };
  const wikidata = async () => {
    const got = await seriesFromWikidata(name, chosen?.id || rec.wikidata?.id, seriesLanguage(name));
    if (chosen) patch.wikidata = { id: chosen.id, label: chosen.label, volumes: got?.volumes || [], checked: today };
    else if (got) patch.wikidata = { ...got, label: got.label || rec.wikidata?.label, checked: today };
  };
  const asks = [];
  if (chosen || !rec.wikidata?.none) asks.push(wikidata().catch(() => said.failed.push('Wikidata')));
  if (sync.user && sync.hardcover && (hardcoverId || !rec.hardcover?.none)) asks.push(hardcover().catch(() => said.failed.push('Hardcover')));
  await Promise.all(asks);
  if (!Object.keys(patch).length) return said;
  if (!rec.complete) {
    const highest = highestKnown(name, patch.hardcover || rec.hardcover, patch.wikidata || rec.wikidata);
    if (hardcoverId || chosen) patch.total = highest || null;
    else if (highest > (Number(rec.total) || 0)) patch.total = highest;
  }
  await saveSeries(name, patch);
  return said;
}

/** Look up, on a series' page: asks, then shows the window; what was asked before is shown when no one answers. */
async function lookUp(btn, name) {
  btn.disabled = true;
  btn.textContent = t('Looking up…');
  let said = { failed: [] };
  try { said = await lookUpSeries(name); } catch { said.failed.push('?'); }
  renderLibrary();
  openSeries(name, said);
}

/**
 * The whole series, number by number: what the sources say it has, with your books in their
 * places (yours win); what you lack can go on To read, a book of yours can take Hardcover's
 * cover, and the series gets its length and your two marks. A long series comes a page at a
 * time, its covers as they come into view.
 */
function openSeries(name, said = { failed: [] }) {
  const PAGE = 40;
  let filter = null, shown = PAGE;
  const body = h('div', { class: 'volumes' });
  const filters = h('div', { class: 'seg', role: 'group', 'aria-label': t('Show') });
  const head = h('div', { class: 'series-window-head' });
  const marks = h('div', { class: 'series-marks' });
  const foot = h('div', { class: 'series-window-foot' });

  // The series' places: each source's volume with the book of yours at its number (or of its
  // title), then the books of yours no source has, at their own numbers.
  const places = () => {
    const mine = books.filter((b) => b.series === name);
    const used = new Set(), out = [];
    for (const v of seriesVolumes(name)) {
      const yours = mine.find((b) => !used.has(b) && seriesOrder(b) === v.n) || mine.find((b) => !used.has(b) && knownAs(b, v.title)) || onShelfAs(name, v);
      if (yours) used.add(yours);
      out.push({ n: v.n, v, yours });
    }
    // A volume you seem to lack, with a book of yours whose title looks much like its own (a
    // spelling, a translation's near-title): that book is offered as maybe it, to say yes or no to.
    // Of this series and not placed, or in none and by the volume's writer; the likeliest first.
    const not = new Set(seriesRecord(name)?.notSame || []);
    const writers = [...new Set(seriesVolumes(name).flatMap((v) => (v.authors || []).map(fold)))].filter(Boolean);
    const loose = books.filter((b) => (b.series === name && !used.has(b)) || (!b.series && b.author && writers.some((a) => fold(b.author).includes(a))));
    const guesses = [];
    for (const p of out) {
      if (p.yours || onShelfAs(name, p.v)) continue;
      for (const b of loose) {
        if (not.has(`${p.v.n}|${b.id}`)) continue;
        if (!b.series && !p.v.authors?.some((a) => fold(b.author).includes(fold(a)))) continue;
        const like = Math.max(...[b.title, b.originalTitle, ...editionsOf(b).map((e) => e.title)].filter(Boolean).map((title) => W.titleLikeness(title, p.v.title)));
        if (like >= 0.7) guesses.push({ p, b, like });
      }
    }
    const guessed = new Set();
    for (const { p, b } of guesses.sort((x, y) => y.like - x.like)) if (!p.maybe && !guessed.has(b)) { p.maybe = b; guessed.add(b); }
    for (const b of mine) if (!used.has(b)) out.push({ n: seriesOrder(b), yours: b });
    return out.sort((a, b) => (Number.isFinite(a.n) ? a.n : Infinity) - (Number.isFinite(b.n) ? b.n : Infinity));
  };

  // A book of yours without a number that a source has a place for (by its title): that number
  // can be given to it, one by one or all at once; one Undo. A book in another series is left alone.
  const unnumbered = (p) => p.v && p.yours && !seriesNo(p.yours) && (!p.yours.series || p.yours.series === name);
  const giveNumbers = async (ps) => {
    const before = ps.map((p) => [p.yours, { series: p.yours.series, seriesNumber: p.yours.seriesNumber ?? null, seriesLabel: p.yours.seriesLabel || '' }]);
    for (const p of ps) Object.assign(p.yours, { series: name, seriesNumber: p.v.n, seriesLabel: '' });
    await saveBooks(ps.map((p) => p.yours));
    draw();
    toast(ps.length === 1 ? t('{title} is #{n}', { title: ps[0].yours.title, n: ps[0].v.n }) : t('{n} numbered', { n: plural(ps.length, 'book') }), {
      action: t('Undo'), ms: 8000, onAction: async () => { for (const [b, was] of before) Object.assign(b, was); await saveBooks(before.map(([b]) => b)); draw(); },
    });
  };

  const row = (p) => {
    const { v, yours } = p;
    const no = Number.isFinite(p.n) && !(yours && !seriesNo(yours)) ? `#${yours && seriesNo(yours) ? seriesNo(yours) : p.n} · ` : '';
    const title = yours ? yours.title : v.title;
    const status = [];
    if (yours) {
      const on = shelves(yours);
      status.push(h('small', { class: 'volume-remark', text: on['to-read'] && !on.read ? t('On To read') : t('On your shelf') }));
      if (unnumbered(p)) {
        status.push(h('small', { class: 'volume-remark', text: t('No number yet; {source} has it as #{n}', { source: v.source, n: v.n }) }),
          h('button', { class: 'link-btn volume-want', type: 'button', onclick: (e) => { e.currentTarget.disabled = true; giveNumbers([p]); } }, icon('pencil'), t('Make it #{n}', { n: v.n })));
      }
      if (v && seriesNo(yours) && Number(seriesNo(yours)) !== v.n) status.push(h('small', { class: 'volume-remark', text: t('{source} has it as #{n}', { source: v.source, n: v.n }) }));
      if (v?.cover && sync.user && W.mainEdition(yours)?.coverSource !== v.cover) {
        status.push(h('button', { class: 'volume-take', type: 'button', title: t('Use Hardcover’s cover for your copy'), onclick: async (e) => {
          const btn = e.currentTarget, edition = W.mainEdition(yours);
          Object.assign(edition, coverFields({ url: v.cover }));
          await saveBook(yours);
          keepCover(edition, { url: v.cover }, yours);   // the server keeps the picture; no book points at another site
          btn.replaceWith(h('small', { class: 'volume-remark', text: t('Cover taken') }));
          renderLibrary();
        } }, h('img', { src: v.cover, alt: '', loading: 'lazy' }), h('span', { text: t('Take this cover') })));
      }
    } else {
      if (p.maybe) {
        // Yes gives your book this volume's number (and the series), so it is in its place; No is remembered.
        status.push(h('small', { class: 'volume-remark', text: t('Maybe your {title}?', { title: p.maybe.title }) }),
          h('span', { class: 'volume-maybe' },
            h('button', { class: 'link-btn volume-want', type: 'button', onclick: (e) => { e.currentTarget.disabled = true; giveNumbers([{ yours: p.maybe, v }]); } }, icon('pencil'), t('Yes, make it #{n}', { n: v.n })),
            h('button', { class: 'link-btn volume-want', type: 'button', onclick: async (e) => {
              e.currentTarget.disabled = true;
              await saveSeries(name, { notSame: [...(seriesRecord(name)?.notSame || []), `${v.n}|${p.maybe.id}`] });
              draw();
            } }, t('No'))));
      }
      status.push(h('button', { class: 'link-btn volume-want', type: 'button', onclick: async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        await wantVolumes(name, [v]);
        draw();
      } }, icon('bookmark'), t('To read')));
    }
    return h('div', { class: `volume${yours ? ' yours' : ''}` },
      yours ? coverEl(look(yours)) : v.cover ? h('img', { class: 'volume-cover', src: v.cover, alt: '', loading: 'lazy' }) : coverEl({ title: v.title }),
      h('div', { class: 'volume-text' },
        h('strong', { text: no + title }),
        h('small', { text: [(yours ? yours.author : v.authors?.join(', ')), v?.year].filter(Boolean).join(' · ') }),
        ...status));
  };

  function draw() {
    const rec = seriesRecord(name) || {};
    const all = places();
    const lack = all.filter((p) => !p.yours && !onShelfAs(name, p.v));
    filter ??= lack.length && !rec.doneWith ? 'lack' : 'all';
    if (filter === 'lack' && !lack.length) filter = 'all';
    const list = filter === 'lack' ? lack : all;

    const total = seriesTotal(name), size = seriesSize(name);
    fill(head, sheetHead(name, [t('You have {n}', { n: all.filter((p) => p.yours).length }), size && t('{n} in the series', { n: size })].filter(Boolean).join(' · ')));

    // Its length and your marks, saved as they change.
    const length = h('input', { type: 'number', min: 1, step: 1, inputmode: 'numeric', autocomplete: 'off', value: total ?? '', 'aria-label': t('Its length'),
      onchange: async (e) => { const n = Math.floor(Number(e.target.value)); await saveSeries(name, { total: n > 0 ? n : null }); renderLibrary(); draw(); } });
    const mark = (key, label, note) => h('label', { class: 'check-line' },
      h('input', { type: 'checkbox', checked: !!rec[key], onchange: async (e) => { await saveSeries(name, { [key]: e.target.checked || null }); filter = null; renderLibrary(); draw(); } }),
      h('span', null, h('span', { text: label }), h('small', { text: note })));
    fill(marks,
      h('label', { class: 'series-length' }, h('span', { text: t('Its length') }), length),
      mark('complete', t('Finished'), t('No more volumes are coming')),
      mark('doneWith', t('Done with it'), t('What I lack isn’t offered any more')));

    fill(filters, lack.length ? [['lack', t('What I lack ({n})', { n: lack.length })], ['all', t('All ({n})', { n: all.length })]].map(([key, label]) => h('button', {
      type: 'button', 'aria-pressed': String(filter === key), text: label, onclick: () => { filter = key; shown = PAGE; draw(); },
    })) : []);
    filters.hidden = !lack.length;

    // A volume that may be a book of yours is left out until you have said whether it is.
    const wanted = lack.filter((p) => !p.maybe);
    const wantAll = filter === 'lack' && wanted.length > 1 && !rec.doneWith && wanted.every((p) => p.v)
      && h('button', { class: 'btn btn-outline', type: 'button', onclick: async (e) => {
        // More than a few: asked once more first.
        const btn = e.currentTarget;
        if (wanted.length > 10 && !btn.dataset.sure) { btn.dataset.sure = '1'; btn.lastChild.textContent = t('Sure? {n} books on To read', { n: wanted.length }); return; }
        btn.disabled = true;
        await wantVolumes(name, wanted.map((p) => p.v));
        draw();
      } }, icon('bookmark'), h('span', { text: t('All on To read ({n})', { n: wanted.length }) }));
    // Shown whichever is chosen: under What I lack your own books aren't.
    const bare = all.filter(unnumbered);
    const numberAll = bare.length > 0 && (filter === 'lack' || bare.length > 1) && h('div', { class: 'series-unnumbered' },
      h('p', { class: 'sheet-note', text: bare.length === 1
        ? t('{title} has no number in the series; {source} has it as #{n}.', { title: bare[0].yours.title, source: bare[0].v.source, n: bare[0].v.n })
        : t('{n} of your books have no number in the series; the sources have one for each.', { n: bare.length }) }),
      h('button', { class: 'btn btn-outline', type: 'button', onclick: (e) => { e.currentTarget.disabled = true; giveNumbers(bare); } },
        icon('pencil'), h('span', { text: bare.length === 1 ? t('Make it #{n}', { n: bare[0].v.n }) : t('Number them ({n})', { n: bare.length }) })));
    fill(body,
      numberAll || '',
      wantAll || '',
      list.length ? list.slice(0, shown).map(row) : h('p', { class: 'sheet-note', text: t('Nothing known of this series yet.') }),
      list.length > shown ? h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => { shown += PAGE; draw(); } }, t('Show {n} more', { n: Math.min(PAGE, list.length - shown) })) : '');

    // Where it comes from, and what can be asked again.
    const hc = seriesHardcover(name), wd = rec.wikidata?.id ? rec.wikidata : null;
    const as = (label) => (label && W.fold(label) !== W.fold(name) ? ` (${t('as “{name}”', { name: label })})` : '');
    const from = [hc && `Hardcover${as(hc.name)}`, wd && `Wikidata${as(wd.label)}`].filter(Boolean);
    const checked = [hc?.checked, wd?.checked].filter(Boolean).sort().pop();
    fill(foot,
      h('p', { class: 'sheet-note' },
        from.length ? t('From {sources}, {date}', { sources: from.length > 1 ? t('{some} and {last}', { some: from[0], last: from[1] }) : from[0], date: longDate(checked) })
          : sync.user && sync.hardcover ? t('Neither Hardcover nor Wikidata knows this series by its name.') : !rec.wikidata?.none ? t('Wikidata doesn’t know this series by its name.') : '',
        said.failed.length > 0 && ` ${t('{sources} didn’t answer.', { sources: said.failed.filter((s) => s !== '?').join(', ') || t('The sources') })}`,
        said.choose && ` ${t('Hardcover knows no series by this name.')}`,
        rec.wikidata?.none && ` ${t('Not asked on Wikidata: you said none of its items is this series.')}`),
      h('div', { class: 'series-hardcover-actions' },
        h('button', { class: 'link-btn quiet-action', type: 'button', onclick: async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          btn.textContent = t('Looking up…');
          said = await lookUpSeries(name).catch(() => ({ failed: ['?'] }));
          renderLibrary();
          draw();
        } }, t('Ask again')),
        sync.user && sync.hardcover && h('button', { class: 'link-btn quiet-action', type: 'button', onclick: async () => {
          let found = said.choose;
          if (!found) try { found = (await api('hardcover', { name })).found; } catch (err) { toast(err.message); return; }
          openSeriesChoice(name, found, () => openSeries(name));
        } }, hc ? t('Another series on Hardcover') : t('Choose on Hardcover')),
        h('button', { class: 'link-btn quiet-action', type: 'button', onclick: () => openWikidataChoice(name, () => openSeries(name)) },
          wd ? t('Another item on Wikidata') : t('Choose on Wikidata'))));
  }
  draw();
  sheet.open(h('div', { class: 'volumes-sheet series-window' }, head, marks, filters, body, foot));
}

/** The series Hardcover proposes when the name doesn't find one: choose the right one, search another name, or none of them; then `back`. */
function openSeriesChoice(name, found, back) {
  const query = h('input', { name: 'q', value: name, autocomplete: 'off', autocapitalize: 'words' });
  const list = h('div', { class: 'list-rows' });
  const draw = (rows) => fill(list, rows.length ? rows.map((s) => h('div', { class: 'list-row nav-row' },
    h('button', { class: 'list-name', type: 'button', onclick: async () => {
      try { await lookUpSeries(name, { hardcoverId: s.id }); renderLibrary(); back(); } catch (err) { toast(err.message); }
    } }, h('span', { text: s.name }), h('small', { text: [s.author, plural(s.books_count, 'book')].filter(Boolean).join(' · ') })),
    h('span', { class: 'list-go', 'aria-hidden': 'true' }, icon('chevron')))) : h('p', { class: 'sheet-note', text: t('Hardcover doesn’t know a series by that name.') }));
  sheet.open(h('form', {
    novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      try { draw((await api('hardcover', { name: query.value.trim() })).found); } catch (err) { toast(err.message); }
    },
  },
    sheetHead(t('Which series on Hardcover?'), name),
    h('div', { class: 'field-row' }, h('label', { class: 'field' }, query), h('button', { class: 'btn btn-outline', type: 'submit' }, icon('search'), t('Search'))),
    list,
    h('p', { class: 'sheet-note', text: t('Its name there may differ from yours (De Kiekeboes, Kiekeboe). Your name stays.') }),
    h('div', { class: 'series-hardcover-actions' },
      h('button', { class: 'link-btn quiet-action', type: 'button', onclick: async () => { await dropSource(name, 'hardcover'); back(); } }, t('None of these')),
      h('button', { class: 'link-btn quiet-action', type: 'button', onclick: back }, t('Back')))));
  draw(found);
}

/** A source that has the wrong series, or none: not asked about it again (until you choose there), and its length no longer counts. */
async function dropSource(name, source) {
  const rec = seriesRecord(name) || {};
  const left = { hardcover: seriesHardcover(name), wikidata: rec.wikidata?.id ? rec.wikidata : null, [source]: null };
  await saveSeries(name, { [source]: { none: true }, ...(!rec.complete && { total: highestKnown(name, left.hardcover, left.wikidata) || null }) });
  renderLibrary();
}

/**
 * The items Wikidata finds by the series' name (or another you search), with how many works
 * are numbered in each: choose the series, or none of them; then `back`. From the device, so
 * signed out too.
 */
function openWikidataChoice(name, back) {
  const lang = seriesLanguage(name), now = seriesRecord(name)?.wikidata?.id;
  const query = h('input', { name: 'q', value: name, autocomplete: 'off', autocapitalize: 'words' });
  const list = h('div', { class: 'list-rows' });
  const say = (text) => fill(list, h('p', { class: 'sheet-note', text }));
  const draw = (rows) => (rows.length ? fill(list, rows.map((s) => h('div', { class: `list-row nav-row${s.n ? '' : ' is-empty'}` },
    h('button', { class: 'list-name', type: 'button', onclick: async (e) => {
      const button = e.currentTarget;   // (gone from the event once something is waited for)
      button.disabled = true;
      try { await lookUpSeries(name, { wikidata: s }); renderLibrary(); back(); } catch (err) { button.disabled = false; toast(err.message); }
    } }, h('span', { text: s.label }), h('small', { text: [s.description, t('{n} numbered', { n: s.n }), s.id === now && t('now')].filter(Boolean).join(' · ') })),
    h('span', { class: 'list-go', 'aria-hidden': 'true' }, icon('chevron'))))) : say(t('Wikidata finds nothing by that name.')));
  const search = async () => {
    say(t('Looking…'));
    try { draw(await wikidataCandidates(query.value.trim() || name, lang)); } catch { say(t('Wikidata didn’t answer. Try again later.')); }
  };
  sheet.open(h('form', { novalidate: true, onsubmit: (e) => { e.preventDefault(); search(); } },
    sheetHead(t('Which item on Wikidata?'), name),
    h('div', { class: 'field-row' }, h('label', { class: 'field' }, query), h('button', { class: 'btn btn-outline', type: 'submit' }, icon('search'), t('Search'))),
    list,
    h('p', { class: 'sheet-note', text: t('The series is usually the item with most works numbered in it; a franchise, a character or a writer has few or none. Your name stays.') }),
    h('div', { class: 'series-hardcover-actions' },
      h('button', { class: 'link-btn quiet-action', type: 'button', onclick: async () => { await dropSource(name, 'wikidata'); back(); } }, t('None of these')),
      h('button', { class: 'link-btn quiet-action', type: 'button', onclick: back }, t('Back')))));
  search();
}

/** Volumes the strip names (a dot, or "+n"): what each is, with To read. */
function openVolumes(name, volumes) {
  const row = (v) => {
    const yours = onShelfAs(name, v);
    return h('div', { class: 'volume' },
      v.cover ? h('img', { class: 'volume-cover', src: v.cover, alt: '', loading: 'lazy' }) : coverEl({ title: v.title }),
      h('div', { class: 'volume-text' },
        h('strong', { text: `#${v.n} · ${v.title}` }),
        h('small', { text: [v.authors?.join(', '), v.year].filter(Boolean).join(' · ') }),
        // Your numbers win: said, never changed.
        yours && h('small', { class: 'volume-remark', text: seriesNo(yours) && seriesNo(yours) !== String(v.n) ? t('You have it as #{n}', { n: seriesNo(yours) }) : t('On your shelf') }),
        !yours && h('button', { class: 'link-btn volume-want', type: 'button', onclick: async (e) => { const btn = e.currentTarget; btn.disabled = true; await wantVolumes(name, [v]); btn.textContent = t('On To read'); } }, icon('bookmark'), t('To read'))));
  };
  sheet.open(h('div', { class: 'volumes-sheet' },
    sheetHead(name, volumes.length > 1 ? t('{n} you don’t have', { n: volumes.length }) : t('One you don’t have')),
    h('div', { class: 'volumes' }, volumes.slice(0, 40).map(row)),
    h('button', { class: 'link-btn', type: 'button', onclick: () => openSeries(name) }, t('The whole series'))));
}

/** Volumes you want: each a book on To read, in no place, with the series and its number, and Hardcover's cover (kept on the server). One Undo. */
async function wantVolumes(name, volumes) {
  const added = await addBooks(volumes.map((v) => ({
    title: v.title, author: (v.authors || []).join(', '), series: name, seriesNumber: v.n, date: v.year ? String(v.year) : '',
    ...(v.cover && { cover: v.cover, coverSource: v.cover }), lists: { 'to-read': { at: new Date().toISOString() } },
  })));
  // The server keeps the pictures, one after another (no book points at another site).
  (async () => { for (const [b, v] of added.map((b, i) => [b, volumes[i]])) if (v.cover) await keepCover(W.mainEdition(b), { url: v.cover }, b); })();
  toast(added.length === 1 ? t('On To read: {title}', { title: added[0].title }) : t('{n} on To read', { n: plural(added.length, 'book') }), {
    action: t('Undo'), ms: 8000, onAction: async () => { for (const b of added) await removeBook(b); },
  });
}

function renderSeriesIndex(query, parts) {
  const all = [...seriesMap()].sort((a, b) => sortKey(a[0]).localeCompare(sortKey(b[0]), LOCALE, { sensitivity: 'base' }) || a[0].localeCompare(b[0], LOCALE));
  const found = query ? all.filter(([name, members]) => Q.has(parts, Q.fold(`${name} ${members.map((b) => b.author).join(' ')}`))) : all;
  shown = { rows: [], next: 0, lastDay: '', key: 'series', current: null, query, series: null, heading: () => '' };
  $('library').className = 'library mode-series';
  // Quietly, at the head: the series the monthly check found new volumes of (no notifications).
  const fresh = VISITING ? [] : all.map(([name]) => [name, seriesHardcover(name)?.news?.length || 0]).filter(([, n]) => n);
  $('library').replaceChildren(fresh.length ? h('p', { class: 'series-news-head' }, t('New on Hardcover:'), ' ',
    fresh.flatMap(([name, n], i) => [i > 0 && ', ', h('a', { href: `#/series/${encodeURIComponent(name)}`, onclick: (e) => { e.preventDefault(); setView({ series: name }); }, text: `${name} (${n})` })])) : '');
  $('library').append(...found.map(([name, members]) => {
    const read = members.filter((b) => shelves(b).read).length;
    const authors = [...new Set(members.map((b) => b.author).filter(Boolean))];
    return h('a', {
      class: 'series-row', href: `#/series/${encodeURIComponent(name)}`,
      onclick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); setView({ series: name }); },
    },
    h('div', { class: 'series-covers' }, members.slice(0, 4).map((b) => coverEl(look(b)))),
    h('div', { class: 'book-text' },
      h('div', { class: 'book-title', text: name }),
      h('div', { class: 'book-author', text: authors.length > 2 ? `${authors[0]}, …` : authors.join(', ') }),
      h('div', { class: 'book-meta', text: `${plural(members.length, 'book')} · ${t('{n} read', { n: read })}` })));
  }));
  if (!found.length) $('library').append(h('p', { class: 'no-results', text: query ? t('No series match that search.') : t('No books in a series yet. Give a book a series in its details.') }));
}

// Everything a search looks through (search.js), folded once per version of a book: with reviews
// in it, that is too much text to redo for every book on every keystroke. The names of tags and
// categories are in it too, so when those change all of it is done again (termsChanged).
let searchCache = new WeakMap();
function searchFields(b) {
  const cached = searchCache.get(b);
  if (cached && cached.modified === b.modified) return cached.of;
  const words = (kind, slugs) => (slugs || []).map((slug) => ({ slug, words: T.wordsOf(wordMap(kind), slug) }));
  const of = Q.fields(b, {
    editions: editionsOf(b), notes: listsOf(b).map((m) => m.note), reviews: R.reviewsOf(b).map((r) => r.text),
    tags: words('tag', b.tags), categories: words('category', b.categories),
  });
  searchCache.set(b, { modified: b.modified, of });
  return of;
}
/** Why a search found a book, where its row can't show it ("in a review", "tag: dragons"); '' when it can. */
const whyFound = (b, parts) => (parts?.length ? Q.why(parts, searchFields(b)) : []).map((reason) => ({
  original: () => t('original title: {name}', { name: b.originalTitle }),
  tag: () => t('tag: {name}', { name: tagName(reason.slug) }),
  category: () => t('category: {name}', { name: categoryName(reason.slug) }),
  review: () => t('in a review'),
})[reason.kind]()).join(' · ');

// A shelf can hold thousands of books, so the library is drawn a page at a time: more rows
// are added as you scroll towards the end.
const PAGE = 120;
let shown = { rows: [], next: 0, lastDay: '', key: '', current: null, query: '', parts: [], heading: () => '' };
window.addEventListener('scroll', () => {
  const more = $('more');
  if (more && more.getBoundingClientRect().top < window.innerHeight + 800) appendRows();
}, { passive: true });

// On a wide screen the tools stay at the top of the window. The chips of the filters that are
// on can fill a few rows there, so they step aside while you scroll down through the books and
// come back as soon as you scroll up (or reach the top, or tab into them).
{
  const wide = matchMedia('(min-width: 900px)');
  let lastY = window.scrollY, travel = 0;
  const tuck = (on) => {
    const tools = $('tools');
    if (tools.classList.contains('tucked') === on) return;
    // While the tools are stuck, the chips leaving or rejoining the flow would make the books
    // under them jump: keep those where they are (browsers with scroll anchoring already did;
    // this is for the ones without). At rest, the chips simply push the books down again.
    const stuck = tools.getBoundingClientRect().top <= 1 && window.scrollY > 0;
    const before = $('library').getBoundingClientRect().top;
    tools.classList.toggle('tucked', on);
    const shift = $('library').getBoundingClientRect().top - before;
    if (stuck && shift) window.scrollBy(0, shift);
    lastY = window.scrollY;
    travel = 0;
  };
  const update = () => {
    const tools = $('tools');
    const y = window.scrollY, delta = y - lastY;
    lastY = y;
    const stuck = tools.getBoundingClientRect().top <= 1 && y > 0;
    const tabbedIn = $('activeFilters').contains(document.activeElement) && document.activeElement.matches(':focus-visible');
    if (!wide.matches || !stuck || tabbedIn) return tuck(false);
    travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
    if (travel > 40) tuck(true);
    else if (travel < -8) tuck(false);
  };
  window.addEventListener('scroll', update, { passive: true });
  wide.addEventListener('change', update);
  document.addEventListener('focusin', (e) => { if ($('tools').contains(e.target) && e.target.matches(':focus-visible')) tuck(false); });
}

// On a phone or tablet the header, search and filter stay at the top of the window: they slide away while
// you scroll down through the books and come back as soon as you scroll up (or reach the top,
// or are typing in the search, or tab into them).
{
  const phone = matchMedia('(max-width: 899px)');
  let lastY = window.scrollY, travel = 0;
  const away = (on) => {
    const head = $('masthead');
    if (head.classList.contains('away') !== on) head.classList.toggle('away', on);
    travel = 0;
  };
  const update = () => {
    const head = $('masthead');
    const y = window.scrollY, delta = y - lastY;
    lastY = y;
    head.classList.toggle('stuck', phone.matches && y > 0);
    const typing = head.contains(document.activeElement) && document.activeElement.matches('input, :focus-visible');
    if (!phone.matches || y <= head.offsetHeight || typing || document.body.classList.contains('locked')) return away(false);
    if (!delta) return;
    travel = Math.sign(delta) === Math.sign(travel) ? travel + delta : delta;
    if (travel > 24) away(true);
    else if (travel < -12) away(false);
  };
  window.addEventListener('scroll', update, { passive: true });
  phone.addEventListener('change', update);
  document.addEventListener('focusin', (e) => { if ($('masthead').contains(e.target)) away(false); });
}

function appendRows(upTo = shown.next + PAGE) {
  $('more')?.remove();
  const frag = document.createDocumentFragment();
  const end = Math.min(shown.rows.length, upTo);
  // Books that share what they are ordered by share a heading: a month, a letter, a rating.
  // A series is in the order of its books: no headings there.
  for (const b of shown.rows.slice(shown.next, end)) {
    const day = shown.series ? '' : shown.heading(b);
    if (!shown.query && day && day !== shown.lastDay) {
      frag.append(h('h2', { class: 'day', text: day }));
      const strip = shown.strip?.(b);   // a person's series: drawn book by book under its title
      if (strip) frag.append(strip);
      shown.lastDay = day;
    }
    const number = shown.series && seriesNo(b) ? h('span', { class: 'badge', text: `#${seriesNo(b)}` }) : null;
    // A book opens with the list it is opened from, for previous and next. While books are
    // being selected a tap selects it instead; a Ctrl-click starts selecting.
    const open = (book, e) => {
      if (picking.on) togglePick(book, e);
      else if (e?.ctrlKey || e?.metaKey) startPicking(book);
      else openBook(book, shown.rows);
    };
    const face = shown.faces?.get(b) || undefined;
    const el = view.mode === 'covers' ? bookTile(b, open, !!shown.series, face)
      : view.mode === 'cards' ? bookCard(b, open, listTags(b, shown.current), face, whyFound(b, shown.parts))
        : bookRow(b, open, number, listTags(b, shown.current), face, whyFound(b, shown.parts));
    // The mark that says it is selected: beside the book in the list, on its cover elsewhere.
    el.dataset.id = b.id;
    const mark = h('span', { class: 'pick-mark', 'aria-hidden': 'true' }, icon('check'));
    if (view.mode === 'list') el.prepend(mark);
    else (el.querySelector('.cover-stack > .cover:last-child') || el.querySelector('.cover')).append(mark);
    if (isPicked(b)) el.classList.add('picked');
    if (picking.on) el.setAttribute('aria-pressed', String(isPicked(b)));
    frag.append(el);
  }
  shown.next = end;
  const more = end < shown.rows.length
    && h('button', { id: 'more', class: 'btn btn-outline btn-block more', type: 'button', onclick: () => appendRows() }, t('Show more'));
  if (more) frag.append(more);   // also a button, for when scrolling isn't how you get there
  $('library').append(frag);
}

/** The tag that is open: the one of its address, or the one it was merged into since. */
const openTag = () => (books.some((b) => b.tags?.includes(view.tag)) ? view.tag : tagsOf([view.tag])[0] || view.tag);
/** The books of the place that is open (`current`: its list), as `view` says: all of them
    (inScope), and those the filters leave (filtered), each as the edition that passes them (faces). */
function placeBooks(current = view.list ? listById(view.list) : null, facets = null) {
  // 1. The place: every book, a list, a series, a person's books, a tag's.
  const writer = view.author && fold(view.author), tag = view.tag && openTag();
  const inScope = view.series ? books.filter((b) => b.series === view.series)
    : writer ? books.filter((b) => everyoneIn(b).has(writer))
    : tag ? books.filter((b) => b.tags?.includes(tag))
    : current ? books.filter((b) => shelves(b)[current.id]) : books;
  // 2. Narrowed by the filters (and in renderLibrary by what is searched for).
  // Each book as the edition that is there and passes the filters (its face); without one, it isn't shown.
  facets ||= facetsOf();
  const faces = new Map(inScope.map((b) => [b, faceOf(b, facets)]));
  return { inScope, facets, faces, filtered: inScope.filter((b) => faces.get(b)) };
}

/** How many books a search or the filters leave: beside the active filters, and said to a screen reader. */
function sayFound(n, narrowed) {
  $('foundSaid').textContent = narrowed ? (n ? t('{n} found', { n: statNumber(n) }) : t('No books match that.')) : '';
  if (!narrowed || !n) return;   // none: the library says it
  $('activeFilters').append(h('span', { class: 'found', 'aria-hidden': 'true', text: t('{n} found', { n: statNumber(n) }) }));
  $('activeFilters').hidden = false;
}
/** A search or filters that find nothing here: that, and what the search finds on the whole shelf. */
function nothingFound(query) {
  const n = query ? placeFound('', $('search').value).length : 0;
  const byFilters = /^(#\/)?(\?|$)/.test(placeHash());   // in All books already: it is the filters that are in the way
  const count = { n: statNumber(n) };
  return h('div', { class: 'no-results' }, h('p', { text: t('No books match that.') }),
    n > 0 && h('button', { class: 'link-btn', type: 'button', onclick: () => setView(null, { keep: true }) },
      byFilters ? t('{n} without the filters', count) : t('{n} in All books', count)));
}

function renderLibrary() {
  if (view.list && !listById(view.list)) view.list = null;   // the open list was deleted
  const current = view.list ? listById(view.list) : null;
  const parts = Q.asked($('search').value), query = parts.join(' ');
  $('count').textContent = books.length ? plural(books.length, 'book') : VISITING ? '' : t('Nothing scanned yet');
  $('search').placeholder = view.seriesIndex ? t('Search series')
    : view.series ? t('Search {list}', { list: view.series })
      : view.author ? t('Search {list}', { list: view.author })
      : view.tag ? t('Search {list}', { list: tagName(openTag()) })
      : current ? t('Search {list}', { list: listName(current) }) : VISITING ? t('Search this library') : t('Search your shelf');
  $('empty').hidden = books.length > 0;
  $('tools').hidden = !books.length;
  $('library').className = `library mode-${view.mode}`;
  for (const button of $('viewSeg').children) button.setAttribute('aria-pressed', String(button.dataset.view === view.mode));
  renderNav();
  $('viewSeg').hidden = $('filterBtn').hidden = view.seriesIndex;
  $('sortBtn').hidden = view.seriesIndex || !!view.series || view.mode === 'stats';   // the series have an order of their own
  $('pickBtn').hidden = view.seriesIndex || view.mode === 'stats' || !!VISITING;
  $('activeFilters').hidden = true;
  $('searchWrap').hidden = false;
  if (view.seriesIndex) { renderSeriesIndex(query, parts); $('foundSaid').textContent = ''; drawPicking(); return; }

  const since = (b) => (current ? shelves(b)[current.id].at || b.added : b.added);
  const { inScope, facets, faces, filtered } = placeBooks(current);
  // Showing only the selected books: whatever the search and the filters say, each as the copy selected.
  const only = picking.on && picking.only;
  if (only) for (const b of inScope) if (picking.ids.has(b.id)) faces.set(b, W.editionOf(b, picking.ids.get(b.id)) || W.mainEdition(b));
  drawActiveFilters(facets, only);
  $('filterBtn').onclick = () => openFilterSheet(inScope);
  const found = only ? inScope.filter((b) => picking.ids.has(b.id))
    : query ? filtered.filter((b) => Q.finds(parts, searchFields(b))) : filtered;
  if (!only) sayFound(found.length, query || Object.keys(view.filters).length > 0);
  // 3. In order. A series has its own; anything else the one chosen for the place. Books
  //    without what is sorted by come last, whichever way the order runs.
  const sort = sortOf(), by = SORTS[sort.key];
  $('sortName').textContent = by.name();
  let rowsInOrder;
  if (view.series) rowsInOrder = [...found].sort(bySeriesOrder);
  else {
    const { value = by.value, within = () => '' } = by.prepare?.() || {};
    const keyed = found.map((b) => [value(b, since), b, within(b)]);
    const empty = (v) => v == null || v === '';
    keyed.sort(([x, a, p], [y, b, q]) => (empty(x) - empty(y))
      || (x < y ? -sort.dir : x > y ? sort.dir : 0)
      || (p < q ? -1 : p > q ? 1 : 0)
      || (titleKey(a) < titleKey(b) ? -1 : 1));
    rowsInOrder = keyed.map(([, b]) => b);
  }
  // Redrawing the same view (after a save, a sync) keeps as many rows as were showing.
  const key = `${addressOf()}|${sort.key}${sort.dir}|${view.mode}|${query}|${only}`;
  const rows = key === shown.key ? Math.max(PAGE, shown.next) : PAGE;
  // A person's books in the order of their series: under each series' title the whole series,
  // book by book (seriesStrip), with the books that aren't theirs as outlines.
  const whole = view.author && sort.key === 'series' ? seriesMap() : null, theirs = whole && new Set(inScope);
  shown = { rows: rowsInOrder, faces, next: 0, lastDay: '', key, current, query, parts, series: view.series, heading: (b) => by.heading(by.value(b, since), b),
    strip: whole && ((b) => (whole.get(b.series)?.length > 1 ? seriesStrip(whole.get(b.series), theirs) : null)) };
  const focused = placeOf(document.activeElement)?.id;   // drawn again (a sync, a book closed), the book keeps the focus
  $('library').replaceChildren();
  if (view.series) {
    const read = inScope.filter((b) => shelves(b).read).length;
    $('library').append(h('div', { class: 'series-head' },
      h('a', { class: 'link-btn', href: '#/series', onclick: (e) => { e.preventDefault(); setView({ seriesIndex: true }); } }, icon('back'), t('All series')),
      h('h2', { text: view.series }),
      // What is known of the series as a whole, and Look up: the whole series, number by number (openSeries).
      h('p', null, [
        inScope.length ? `${plural(inScope.length, 'book')} · ${t('{n} read', { n: read })}` : t('No books in this series.'),
        seriesSize(view.series) && t('{n} in the series', { n: seriesSize(view.series) }),
        VISITING && seriesRecord(view.series)?.complete && t('finished'),
        !VISITING && seriesHardcover(view.series)?.news?.length && h('strong', { class: 'series-news', text: t('{n} new', { n: seriesHardcover(view.series).news.length }) }),
        // Look up, or once the series is finished or you are done with it, that mark (done with it wins: then finished doesn't matter), which looks it up all the same.
        !VISITING && ((mark) => h('button', { class: `link-btn series-look-up${mark ? ' marked' : ''}`, type: 'button', title: mark ? t('Look up') : null,
          onclick: (e) => lookUp(e.currentTarget, view.series) }, mark || t('Look up')))(seriesRecord(view.series)?.doneWith ? t('done with it') : seriesRecord(view.series)?.complete ? t('finished') : ''),
      ].filter(Boolean).flatMap((part, i) => (i ? [' · ', part] : [part]))),
      inScope.length > 0 && seriesStrip([...inScope].sort(bySeriesOrder))));
    // New volumes from the monthly check are said here (and at the head of Series) until the page has been seen.
    const hc = !VISITING && seriesHardcover(view.series);
    if (hc?.news?.length) saveSeriesHardcover(view.series, { ...hc, news: [] });
  }
  if (view.author) {
    const read = inScope.filter((b) => shelves(b).read).length;
    $('library').append(h('div', { class: 'series-head' },
      h('h2', { text: view.author }),
      h('p', { text: inScope.length ? `${plural(inScope.length, 'book')} · ${t('{n} read', { n: read })}` : t('No books by this author.') })));
  }
  if (view.tag) {
    const read = inScope.filter((b) => shelves(b).read).length;
    $('library').append(h('div', { class: 'series-head' },
      h('h2', { text: tagName(openTag()) }),
      h('p', { text: inScope.length ? `${plural(inScope.length, 'book')} · ${t('{n} read', { n: read })}` : t('No books with this tag.') })));
  }
  if (!view.series && !view.author && !view.tag && current && !isScope(current)) {
    // A list that is a filter elsewhere, opened by its address: say where you are.
    $('library').append(h('div', { class: 'series-head' }, h('h2', { text: listName(current) })));
  }
  if (view.mode === 'stats') {
    $('library').append(found.length ? statsPage(found, faces, facets)
      : query || Object.keys(view.filters).length ? nothingFound(query) : h('p', { class: 'no-results', text: t('No books here yet.') }));
    drawPicking();
    return;
  }
  appendRows(rows);
  if (focused) rowOf(focused)?.focus({ preventScroll: true });
  if ((query || Object.keys(view.filters).length) && !found.length) $('library').append(nothingFound(query));
  else if (current && !found.length && books.length && !VISITING) {
    $('library').append(h('p', { class: 'no-results', text: t('Nothing on “{list}” yet. Add a book while this list is open, or open a book and put it here.', { list: listName(current) }) }));
  }
  drawPicking();
}

/* ───────────────────────── Statistics: a place, counted ─────────────────────────

   The fourth view, beside the list, the covers and the cards: it counts the books the place
   shows with its filters and search, so choosing an author or a language redraws every chart
   for those books. Tapping a bar narrows the place by it, as the filter would. A read counts
   in the year it is dated, of the edition it was of: with a filter on copies (format,
   language) only the reads of an edition that passes it count, and with years chosen only
   the reads of those years. */

const STAT_FORMATS = [...FORMATS, ''];
// Three hues apart in lightness and hue, checked for colour blindness on both themes' ground
// (styles.css: --series-*); a format that isn't said is grey.
const STAT_COLOURS = { paper: 'var(--series-1)', ebook: 'var(--series-2)', audiobook: 'var(--series-3)', '': 'var(--series-none)' };

/** An SVG element, as h() makes an HTML one. */
function svg(tag, attrs, ...kids) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid);
  return e;
}

/** How many times each key comes up, most first. → [[key, n]] */
function tally(keys) {
  const counts = new Map();
  for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), LOCALE));
}

/** Tapping a bar: that value of a filter on, or off again. */
function toggleFilter(key, value) {
  const chosen = (view.filters[key] || []).filter((x) => x !== NOT + value);   // wanted now, so no longer left out
  refine({ filters: { ...view.filters, [key]: chosen.includes(value) ? chosen.filter((x) => x !== value) : [...chosen, value] } });
}

/** The dated reads of `rows` that count with the filters on, oldest first (works.js readsView). → [{book, read, flat}] */
function readsIn(rows, facets) {
  const test = copyTest(facets);
  const span = facets.some((facet) => facet.key === 'year') ? yearRange(view.filters.year) : null;
  const out = [];
  for (const book of rows) {
    for (const read of W.readsOfBook(book)) {
      if (!/^\d{4}/.test(read.date || '')) continue;
      const year = Number(read.date.slice(0, 4));
      if (span && (year < span[0] || year > span[1])) continue;
      const edition = W.editionOf(book, read.ed) || W.mainEdition(book);
      if (test && edition && !test(book, edition)) continue;
      out.push({ book, read, flat: look(book, edition) });
    }
  }
  return out.sort((a, b) => (a.read.date < b.read.date ? -1 : a.read.date > b.read.date ? 1 : 0));
}

/** Rows of bars: a name, a bar as long as its number, the number. `items`: [{key, label, value}]. */
function barList(items, { onPick, pressed } = {}) {
  const max = Math.max(1, ...items.map((item) => item.value));
  return h('div', { class: 'bars' }, items.map((item) => h(onPick ? 'button' : 'div', {
    class: 'bar-row', type: onPick ? 'button' : null,
    'aria-pressed': pressed ? String(pressed(item.key)) : null,
    onclick: onPick ? () => onPick(item.key) : null,
  },
  h('span', { class: 'bar-label', text: item.label }),
  h('span', { class: 'bar-track' }, h('span', { class: 'bar-fill', style: `width: ${(item.value / max) * 100}%` })),
  h('span', { class: 'bar-value', text: statNumber(item.value) }))));
}

/** The few numbers that say the most: books, reads, pages, hours, writers, the average rating. */
function statFigures(rows, reads) {
  const finished = reads.filter((x) => x.read.state !== 'abandoned');
  let pages = 0, minutes = 0;
  for (const { flat } of finished) {
    if (formatOf(flat) === 'audiobook') minutes += minutesOf(flat.duration) || 0;
    else pages += Number(flat.pages) * issuesOf(flat) || 0;
  }
  const writers = new Set(rows.flatMap(authorsOf).map(fold)).size;
  const rated = rows.filter((b) => b.rating != null && Number.isFinite(Number(b.rating)));
  const word = (n, key) => COUNTED[lang][key][n === 1 ? 0 : 1];
  const figures = [
    [statNumber(rows.length), word(rows.length, 'book')],
    finished.length > 0 && [statNumber(finished.length), word(finished.length, 'read')],
    reads.length > finished.length && [statNumber(reads.length - finished.length), t('given up')],
    pages > 0 && [statNumber(pages), t('pages read')],
    minutes > 0 && [statNumber(minutes / 60), t('hours listened')],
    writers > 0 && [statNumber(writers), word(writers, 'writer')],
    rated.length > 0 && [`★ ${statNumber(rated.reduce((sum, b) => sum + Number(b.rating), 0) / rated.length, 1)}`, t('average rating')],
  ].filter(Boolean);
  return h('div', { class: 'stat-figures' }, figures.map(([value, label]) => h('p', null, h('b', { text: value }), h('span', { text: label }))));
}

/** Reads per year, each year's column made up of its formats; in books or in pages. */
function yearChart(finished, facets) {
  const measure = store.get('statsMeasure', 'books') === 'pages' ? 'pages' : 'books';
  const amount = (x) => (measure === 'pages' ? lengthOf(x.flat) || 0 : 1);
  const byYear = new Map();
  for (const x of finished) {
    const year = Number(x.read.date.slice(0, 4));
    const per = byYear.get(year) || byYear.set(year, {}).get(year);
    const format = formatOf(x.flat) || '';
    per[format] = (per[format] || 0) + amount(x);
  }
  const sum = (per) => Object.values(per).reduce((n, v) => n + v, 0);
  const first = Math.min(...byYear.keys()), last = Math.max(...byYear.keys());
  const years = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const used = STAT_FORMATS.filter((format) => [...byYear.values()].some((per) => per[format]));
  const canPick = facets.some((facet) => facet.key === 'year');
  const span = yearRange(view.filters.year);
  const every = last - first > 16 ? 5 : last - first > 8 ? 2 : 1;
  const formatLabel = (format) => formatName(format) || t('Not said');
  // What a year holds, said in full: "2015: 45 books · Paper 12 · E-book 30 · Audiobook 3".
  const amountText = (n) => (measure === 'pages' ? t('{n} pages', { n: statNumber(n) }) : plural(n, 'book'));
  const tipOf = (year) => {
    const per = byYear.get(year) || {};
    return [`${year}: ${amountText(sum(per))}`, ...used.filter((f) => per[f]).map((f) => `${formatLabel(f)} ${statNumber(per[f])}`)].join(' · ');
  };
  // Tapping a year narrows to it; tapping it again, to every year. (A span is the filter's slider.)
  const pick = (year) => (canPick && sum(byYear.get(year) || {}) ? () => {
    const again = span && span[0] === year && span[1] === year;
    refine({ filters: { ...view.filters, year: again ? [] : [spanValue([year, year])] } });
  } : null);
  // A stream needs a few years to flow through; with fewer, columns it is.
  const shape = store.get('statsShape', 'columns') === 'stream' && years.length >= 3 ? 'stream' : 'columns';
  const chart = shape === 'stream'
    ? yearStream({ years, used, values: (format, year) => byYear.get(year)?.[format] || 0, tipOf, pick, every })
    : yearColumns({ years, used, byYear, sum, tipOf, pick, canPick, every });
  const choice = (key, options, now) => h('div', { class: 'seg', role: 'group', 'aria-label': options.label },
    options.values.map(([value, label]) => h('button', {
      type: 'button', 'aria-pressed': String(now === value), text: label,
      onclick: () => { store.set(key, value); renderLibrary(); },
    })));
  return h('section', { class: 'stat stat-wide' },
    h('div', { class: 'stat-head' },
      h('h2', { text: t('Read per year') }),
      h('div', { class: 'stat-choices' },
        years.length >= 3 && choice('statsShape', { label: t('Shape'), values: [['columns', t('Columns')], ['stream', t('Stream')]] }, shape),
        choice('statsMeasure', { label: t('Count'), values: [['books', t('Books')], ['pages', t('Pages')]] }, measure))),
    measure === 'pages' && h('p', { class: 'stat-note', text: t('An audiobook counts forty pages an hour.') }),
    chart,
    used.length > 1 && h('p', { class: 'legend' }, used.map((format) => h('span', null,
      h('i', { style: `background: ${STAT_COLOURS[format]}` }), formatLabel(format)))));
}

/** The years as columns, each made up of its formats. */
function yearColumns({ years, used, byYear, sum, tipOf, pick, canPick, every }) {
  const max = Math.max(1, ...[...byYear.values()].map(sum));
  return h('div', { class: 'cols' }, years.map((year) => {
    const per = byYear.get(year) || {}, total = sum(per), tip = tipOf(year);
    return h(canPick ? 'button' : 'div', {
      class: 'col', type: canPick ? 'button' : null, title: tip, 'aria-label': tip, disabled: canPick && !total,
      onclick: pick(year),
    },
    h('span', { class: 'col-space' }, h('span', { class: 'col-bar', style: `height: ${(total / max) * 100}%` },
      used.map((format) => (per[format] ? h('span', { style: `flex: ${per[format]} 0 0; background: ${STAT_COLOURS[format]}` }) : null)))),
    h('span', { class: 'col-label', text: year % every === 0 || years.length === 1 ? String(year) : '' }));
  }));
}

/**
 * The years as a streamgraph: each format a band flowing through them, the bands stacked
 * around a baseline that moves as little as it can (Byron and Wattenberg's "wiggle", as
 * d3.stackOffsetWiggle has it), drawn as B-splines so that bands never cross. A strip per
 * year, as wide as the year, tells what it holds and chooses it.
 */
function yearStream({ years, used, values, tipOf, pick, every }) {
  const width = Math.max(280, $('library').clientWidth || 640), height = 230, bottom = 22, pad = 4;
  const v = used.map((format) => years.map((year) => values(format, year)));
  const m = years.length;
  // The baseline: each year's moves from the last by what minimises the bands' slopes, weighted by their size.
  const base = [0];
  for (let j = 1; j < m; j++) {
    let s1 = 0, s2 = 0;
    for (let i = 0; i < v.length; i++) {
      let s3 = (v[i][j] - v[i][j - 1]) / 2;
      for (let k = 0; k < i; k++) s3 += v[k][j] - v[k][j - 1];
      s1 += v[i][j];
      s2 += s3 * v[i][j];
    }
    base.push(base[j - 1] - (s1 ? s2 / s1 : 0));
  }
  const lower = v.map(() => new Array(m));
  for (let j = 0; j < m; j++) {
    let y = base[j];
    for (let i = 0; i < v.length; i++) { lower[i][j] = y; y += v[i][j]; }
  }
  const lo = Math.min(...base), hi = Math.max(...years.map((_, j) => lower[v.length - 1][j] + v[v.length - 1][j]));
  const step = (width - pad * 2) / m;
  const X = (j) => pad + step * (j + .5);
  const Y = (value) => pad + ((hi - value) / Math.max(1e-9, hi - lo)) * (height - bottom - pad * 2);
  // d3.curveBasis: a B-spline through the points' hull, from the first point to the last.
  const basis = (points, start) => {
    if (points.length < 3) return `${start}${points.map(([x, y]) => `${x},${y}`).join('L')}`;
    let d = `${start}${points[0][0]},${points[0][1]}`;
    const [p0, p1] = points;
    d += `L${(5 * p0[0] + p1[0]) / 6},${(5 * p0[1] + p1[1]) / 6}`;
    for (let n = 2; n <= points.length; n++) {
      const a = points[n - 2], b = points[n - 1], c = points[Math.min(n, points.length - 1)];
      if (n === points.length) {
        d += `C${(2 * a[0] + b[0]) / 3},${(2 * a[1] + b[1]) / 3},${(a[0] + 2 * b[0]) / 3},${(a[1] + 2 * b[1]) / 3},${b[0]},${b[1]}`;
      } else {
        d += `C${(2 * a[0] + b[0]) / 3},${(2 * a[1] + b[1]) / 3},${(a[0] + 2 * b[0]) / 3},${(a[1] + 2 * b[1]) / 3},${(a[0] + 4 * b[0] + c[0]) / 6},${(a[1] + 4 * b[1] + c[1]) / 6}`;
      }
    }
    return d;
  };
  const round = (n) => Math.round(n * 10) / 10;
  const bands = used.map((format, i) => {
    const top = years.map((_, j) => [round(X(j)), round(Y(lower[i][j] + v[i][j]))]);
    const under = years.map((_, j) => [round(X(j)), round(Y(lower[i][j]))]).reverse();
    return svg('path', { class: 'band', d: `${basis(top, 'M')}${basis(under, 'L')}Z`, fill: STAT_COLOURS[format] });
  });
  const column = (j) => ({ x: round(pad + step * j), y: 0, width: round(step), height: height - bottom });
  // Over the bands, a strip per year to point at and tap. (Years chosen need no mark: only they have reads.)
  const strips = years.map((year, j) => svg('rect', { class: pick(year) ? 'strip pickable' : 'strip', ...column(j), onclick: pick(year) },
    svg('title', null, tipOf(year))));
  const labels = years.map((year, j) => year % every === 0
    && svg('text', { x: round(X(j)), y: height - 6, 'text-anchor': 'middle' }, String(year)));
  return svg('svg', { class: 'stream', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': t('Read per year') },
    bands, labels, strips);
}

/** A step for the ticks of an axis that spans `span`: some five or six of them. */
function tickStep(span) {
  return [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((step) => span / step <= 6) || 1000;
}

/** A dot per read: the year the edition came out, against the day it was read. */
function ageChart(finished) {
  const dots = finished.map((x) => ({ x, when: Number(x.read.date.slice(0, 4)) + ((Number(x.read.date.slice(5, 7)) || 7) - .5) / 12, year: Number(yearOf(x.flat.date)) }))
    .filter((d) => d.year);
  if (dots.length < 3) return null;
  const width = Math.max(280, $('library').clientWidth || 640), height = 270;
  const left = 42, right = 10, top = 10, bottom = 24;
  const x0 = Math.floor(Math.min(...dots.map((d) => d.when))), x1 = Math.ceil(Math.max(...dots.map((d) => d.when)));
  // The year axis fits all but the oldest few in twenty, with a little room around them: a
  // Shakespeare from 1623 would otherwise squash every other dot into a line. The ones older
  // than that sit in a strip of their own under the chart, each at its own time of reading.
  const ys = dots.map((d) => d.year).sort((a, b) => a - b);
  const oldest = ys[Math.floor((ys.length - 1) * .05)], newest = ys[ys.length - 1];
  const ySpan = Math.max(1, newest - oldest), yStep = tickStep(ySpan), yPad = Math.max(1, Math.round(ySpan * .03));
  const y0 = oldest - yPad, y1 = newest + yPad;
  const early = dots.filter((d) => d.year < y0);
  const strip = early.length ? 26 : 0;   // the strip of older ones, between the chart and the years read
  const plotBottom = height - bottom - strip;
  const X = (v) => left + ((v - x0) / Math.max(1, x1 - x0)) * (width - left - right);
  const Y = (v) => (v < y0 ? plotBottom + strip / 2 + 3 : top + ((y1 - v) / (y1 - y0)) * (plotBottom - top));
  const xStep = tickStep(x1 - x0);
  const ticks = [];
  for (let y = Math.ceil(y0 / yStep) * yStep; y <= y1; y += yStep) {
    ticks.push(svg('line', { class: 'grid', x1: left, x2: width - right, y1: Y(y), y2: Y(y) }),
      svg('text', { x: left - 6, y: Y(y) + 4, 'text-anchor': 'end' }, String(y)));
  }
  if (early.length) {
    ticks.push(svg('line', { class: 'grid grid-break', x1: left, x2: width - right, y1: plotBottom + 3, y2: plotBottom + 3 }),
      svg('text', { x: left - 6, y: Y(y0 - 1) + 4, 'text-anchor': 'end' }, `< ${Math.ceil(y0)}`));
  }
  for (let x = Math.ceil(x0 / xStep) * xStep; x <= x1; x += xStep) ticks.push(svg('text', { x: X(x), y: height - 6, 'text-anchor': 'middle' }, String(x)));
  const trail = [...new Set(dots.map((d) => d.x.book))];
  const when = (date) => (/^\d{4}-\d\d/.test(date) ? monthLabel(`${date.slice(0, 7)}-15`) : date.slice(0, 4));
  const label = (d) => `${d.x.book.title} (${d.year}) · ${when(d.x.read.date)}`;
  return h('section', { class: 'stat stat-wide' },
    h('h2', { text: t('Published, and read') }),
    h('p', { class: 'stat-note', text: t('A dot per read: the year the edition read came out, against when it was read.') }),
    svg('svg', { class: 'scatter', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': t('Published, and read') },
      ticks,
      dots.map((d) => svg('circle', { class: 'dot', cx: X(d.when).toFixed(1), cy: Y(d.year).toFixed(1), r: 3.5, onclick: () => openBook(d.x.book, trail) },
        svg('title', null, label(d))))));
}

/**
 * The books by the year their edition came out (the edition each is shown as): a column per
 * year, paper above the line and the other formats below it, or all of them above when there
 * is only one side. The few books much older than the rest share one column at the left.
 */
function publishedChart(rows, faces) {
  const byYear = new Map(), years = [];
  for (const b of rows) {
    const e = faces.get(b);
    const year = Number(yearOf(e?.date));
    if (!year) continue;
    const per = byYear.get(year) || byYear.set(year, {}).get(year);
    const format = formatOf({ ...e, boeken: b.boeken }) || '';
    per[format] = (per[format] || 0) + 1;
    years.push(year);
  }
  if (years.length < 3 || byYear.size < 2) return null;
  const all = [...byYear.keys()].sort((a, b) => a - b);
  const last = all[all.length - 1];
  // Where the years begin: the first of them, or, when a few old books would stretch the chart
  // thin, the decade by which all but one in fifty have come out.
  const most = Math.floor(years.sort((a, b) => a - b)[Math.floor((years.length - 1) * .02)] / 10) * 10;
  const first = last - all[0] > 90 && most > all[0] ? most : all[0];
  const early = {};
  for (const [year, per] of byYear) if (year < first) for (const [format, n] of Object.entries(per)) early[format] = (early[format] || 0) + n;
  const hasEarly = Object.keys(early).length > 0;
  const columns = [...(hasEarly ? [{ year: null, per: early }] : []),
    ...Array.from({ length: last - first + 1 }, (_, i) => ({ year: first + i, per: byYear.get(first + i) || {} }))];
  const used = STAT_FORMATS.filter((format) => columns.some((column) => column.per[format]));
  const below = used.includes('paper') && used.length > 1 ? used.filter((format) => format !== 'paper') : [];
  const above = used.filter((format) => !below.includes(format));
  const sum = (per, formats) => formats.reduce((n, format) => n + (per[format] || 0), 0);
  const up = Math.max(1, ...columns.map((column) => sum(column.per, above))), down = Math.max(0, ...columns.map((column) => sum(column.per, below)));
  const width = Math.max(280, $('library').clientWidth || 640), pad = 4, band = 22, height = below.length ? 260 : 190;
  const apart = hasEarly ? 10 : 0;   // room between the column of older books and the years
  const step = (width - pad * 2 - apart) / columns.length;
  const thick = Math.max(.6, step - (step > 6 ? 2 : step > 3 ? 1 : .4));
  const k = (height - band - pad * 2) / (up + down);
  const mid = pad + up * k;   // the line: the years are written under it
  const X = (i) => pad + step * i + (hasEarly && i > 0 ? apart : 0);
  const round = (n) => Math.round(n * 10) / 10;
  const formatLabel = (format) => formatName(format) || t('Not said');
  const every = [1, 2, 5, 10, 20, 50].find((n) => step * n >= 36) || 100;
  const marks = [];
  columns.forEach((column, i) => {
    let y = mid;
    for (const format of above) {
      const n = column.per[format]; if (!n) continue;
      y -= n * k;
      marks.push(svg('rect', { x: round(X(i)), y: round(y), width: round(thick), height: round(Math.max(.6, n * k - (above.length > 1 ? 1 : 0))), fill: STAT_COLOURS[format] }));
    }
    y = mid + band;
    for (const format of below) {
      const n = column.per[format]; if (!n) continue;
      marks.push(svg('rect', { x: round(X(i)), y: round(y), width: round(thick), height: round(Math.max(.6, n * k - 1)), fill: STAT_COLOURS[format] }));
      y += n * k;
    }
    const label = column.year == null ? `< ${first}` : column.year % every === 0 && (!hasEarly || column.year - first >= every / 2) ? String(column.year) : '';
    if (label) marks.push(svg('text', { x: round(X(i) + thick / 2), y: round(mid + 15), 'text-anchor': column.year == null && step < 30 ? 'start' : 'middle' }, label));
  });
  // Over the columns, a strip per year that says what it holds.
  const strips = columns.map((column, i) => {
    const total = sum(column.per, used);
    if (!total) return null;
    const tip = [`${column.year ?? `< ${first}`}: ${plural(total, 'book')}`, ...(used.length > 1 ? used.filter((f) => column.per[f]).map((f) => `${formatLabel(f)} ${statNumber(column.per[f])}`) : [])].join(' · ');
    return svg('rect', { class: 'strip', x: round(X(i) - (step - thick) / 2), y: 0, width: round(step), height }, svg('title', null, tip));
  });
  return h('section', { class: 'stat stat-wide' },
    h('h2', { text: t('Published per year') }),
    h('p', { class: 'stat-note', text: below.length
      ? t('The year the edition each book is shown as came out: paper above the line, the rest below.')
      : t('The year the edition each book is shown as came out.') }),
    svg('svg', { class: 'stream pubs', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': t('Published per year') }, marks, strips),
    used.length > 1 && h('p', { class: 'legend' }, used.map((format) => h('span', null,
      h('i', { style: `background: ${STAT_COLOURS[format]}` }), formatLabel(format)))));
}

/**
 * Translations: the books whose edition (the one each is shown as) is in another language than
 * the book was written in, as ribbons from the one language to the other, as thick as their
 * books. A language at either side narrows the place to it, as its filter would.
 */
function translationChart(rows, faces, facets) {
  const flows = new Map(), from = new Map(), to = new Map();
  let same = 0, moved = 0;
  for (const b of rows) {
    const a = b.originalLanguage, z = faces.get(b)?.language;
    if (!a || !z) continue;
    if (a === z) { same++; continue; }
    flows.set(`${a} ${z}`, (flows.get(`${a} ${z}`) || 0) + 1);
    from.set(a, (from.get(a) || 0) + 1);
    to.set(z, (to.get(z) || 0) + 1);
    moved++;
  }
  if (!moved || from.size + to.size < 3) return null;
  const order = (side) => [...side].sort((a, b) => b[1] - a[1] || languageName(a[0]).localeCompare(languageName(b[0]), LOCALE)).map(([code]) => code);
  const sources = order(from), targets = order(to);
  const width = Math.max(280, $('library').clientWidth || 640), narrow = width < 520;
  const left = narrow ? 108 : 160, right = width - (narrow ? 96 : 150), node = 8, line = 15;
  const k = Math.min(6, 260 / moved);   // a book's thickness
  // Each language gets its books' thickness, and no less than a line of text.
  const place = (codes, side, space) => {
    const at = new Map();
    let y = 2;
    for (const code of codes) { at.set(code, y); y += Math.max(side.get(code) * k, line) + space; }
    return [at, y - space + 2];
  };
  const [fromAt, fromHeight] = place(sources, from, 3);
  const loose = targets.length > 1 ? (fromHeight - 4 - targets.reduce((n, code) => n + Math.max(to.get(code) * k, line), 0)) / (targets.length - 1) : 0;
  const [toAt, toHeight] = place(targets, to, Math.max(3, Math.min(44, loose)));
  const height = Math.ceil(Math.max(fromHeight, toHeight));
  const colour = (code) => ['var(--series-1)', 'var(--series-2)', 'var(--series-3)'][targets.indexOf(code)] || 'var(--series-none)';
  const round = (n) => Math.round(n * 10) / 10;
  const has = (key) => facets.some((facet) => facet.key === key);
  const fromUsed = new Map(), toUsed = new Map(), ribbons = [];
  const x0 = left + node, x1 = right, bend = (x0 + x1) / 2;
  for (const a of sources) for (const z of targets) {
    const n = flows.get(`${a} ${z}`);
    if (!n) continue;
    const thick = Math.max(1, n * k);
    const y0 = fromAt.get(a) + (fromUsed.get(a) || 0), y1 = toAt.get(z) + (toUsed.get(z) || 0);
    fromUsed.set(a, (fromUsed.get(a) || 0) + n * k);
    toUsed.set(z, (toUsed.get(z) || 0) + n * k);
    ribbons.push(svg('path', { class: 'ribbon', fill: colour(z),
      d: `M${x0},${round(y0)}C${bend},${round(y0)} ${bend},${round(y1)} ${x1},${round(y1)}L${x1},${round(y1 + thick)}C${bend},${round(y1 + thick)} ${bend},${round(y0 + thick)} ${x0},${round(y0 + thick)}Z` },
    svg('title', null, `${languageName(a)} → ${languageName(z)}: ${statNumber(n)}`)));
  }
  const end = (code, side, at, x, key, fill, anchor, textX) => {
    const tall = Math.max(1.5, side.get(code) * k);
    const pick = has(key) ? () => toggleFilter(key, code) : null;
    return svg('g', { class: pick ? 'end pickable' : 'end', 'aria-pressed': pick ? String((view.filters[key] || []).includes(code)) : null, onclick: pick },
      svg('rect', { class: 'hit', x: anchor === 'end' ? 0 : x, y: round(at.get(code) - 1), width: anchor === 'end' ? x + node : width - x, height: round(Math.max(tall, line) + 2) }),
      svg('rect', { x, y: round(at.get(code)), width: node, height: round(tall), fill }),
      svg('text', { x: textX, y: round(at.get(code) + Math.min(Math.max(tall, line), 20) / 2 + 4), 'text-anchor': anchor },
        languageName(code), svg('tspan', { class: 'n', dx: 5 }, statNumber(side.get(code)))));
  };
  return h('section', { class: 'stat stat-wide' },
    h('h2', { text: t('In translation') }),
    h('p', { class: 'stat-note', text: t('Left, the language a book was written in; right, the language of the edition it is shown as. Not drawn: {same} in the language they were written in.', { same: `${statNumber(same)} ${COUNTED[lang].book[same === 1 ? 0 : 1]}` }) }),
    svg('svg', { class: 'flows', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', 'aria-label': t('In translation') },
      ribbons,
      sources.map((code) => end(code, from, fromAt, left, 'original', 'var(--faint)', 'end', left - 9)),
      targets.map((code) => end(code, to, toAt, right, 'language', colour(code), 'start', right + node + 9))));
}

/** The statistics of the books `rows` (each shown as its edition in `faces`), with the filters `facets`. */
function statsOf(rows, faces, facets) {
  const reads = readsIn(rows, facets);
  const finished = reads.filter((x) => x.read.state !== 'abandoned');
  const has = (key) => facets.some((facet) => facet.key === key);
  const pressed = (key) => (value) => (view.filters[key] || []).includes(value);
  const panel = (title, note, body) => h('section', { class: 'stat' }, h('h2', { text: title }), note && h('p', { class: 'stat-note', text: note }), body);

  const categories = tally(rows.flatMap((b) => b.categories || []));
  const languages = tally(rows.map((b) => faces.get(b)?.language).filter(Boolean));
  const ratingBucket = (r) => RATINGS.find(([, , fits]) => fits(r))?.[0];
  const ratings = tally(rows.map((b) => b.rating).filter((r) => r != null && Number.isFinite(Number(r))).map((r) => Math.round(Number(r))))
    .sort((a, b) => b[0] - a[0]);

  // Narrowed to one year: that year told as a deck of cards (wrapped.js, wrapcards.js), of the whole shelf.
  const span = has('year') ? yearRange(view.filters.year) : null;
  // Of all your books, or all you read, as they are: the latest year worth a deck (wrapped.js latestYear).
  const whole = !view.series && !view.author && !view.tag && (!view.list || view.list === 'read') && !Object.keys(view.filters).length && !$('search').value.trim();
  const oneYear = span ? (span[0] === span[1] && finished.length > 0 ? span[0] : null) : whole ? latestYear(L.readsOf(books)) : null;
  return h('div', { class: 'stats' },
    oneYear && h('p', { class: 'stat-year' }, h('button', { class: 'link-btn', type: 'button', onclick: () => openYear(oneYear) }, icon('sparkles'), yearTitle(oneYear))),
    statFigures(rows, reads),
    finished.length > 0 && yearChart(finished, facets),
    ageChart(finished),
    publishedChart(rows, faces),
    translationChart(rows, faces, facets),
    categories.length > 1 && panel(t('Categories'), null, barList(categories.map(([key, value]) => ({ key, label: categoryName(key), value })),
      has('category') ? { onPick: (key) => toggleFilter('category', key), pressed: pressed('category') } : {})),
    languages.length > 1 && panel(t('Languages'), t('Of the edition each book is shown as.'), barList(languages.map(([key, value]) => ({ key, label: languageName(key), value })),
      has('language') ? { onPick: (key) => toggleFilter('language', key), pressed: pressed('language') } : {})),
    ratings.length > 1 && panel(t('Ratings'), null, barList(ratings.map(([key, value]) => ({ key, label: `★ ${key}`, value })),
      has('rating') ? { onPick: (key) => toggleFilter('rating', ratingBucket(key)), pressed: (key) => pressed('rating')(ratingBucket(key)) } : {})));
}

/* ───────────────────────── The journal: your reads in time ─────────────────────────

   Part of Statistics (an idea from the outside review of 3.0.1; a view of its own in 3.6.0, but it
   is about reads only), of the books the place shows with its filters and search, as the charts are.
   A switch at the top chooses the *Charts*, the *Journal* or the *Calendar*. The journal lists what
   happened, newest first: a read started, finished or given up, by month. The calendar draws a year
   of reads as periods side by side, so reads that overlapped stand one above the other; a read that
   only says when it ended is a mark on that day, never a span made up for it. journal.js works it out. */
const STATS_FORMS = ['charts', 'events', 'calendar', 'years'];
const journal = { form: STATS_FORMS.includes(store.get('statsForm', 'charts')) ? store.get('statsForm', 'charts') : 'charts', kind: store.get('journalKind', 'all'), shown: 300, year: null, day: null };
const EVENT_TEXT = () => ({ started: t('Started'), finished: t('Finished it'), abandoned: t('Did not finish') });

/**
 * What the filters say of single reads, as readsIn counts them for the charts: Year read is the span
 * of years, the filters of a copy are tested on the edition read. → {span, keep} for journal.js.
 */
function readFilter(facets) {
  const test = copyTest(facets);
  return {
    span: facets.some((facet) => facet.key === 'year') ? yearRange(view.filters.year) : null,
    keep: test && ((book, read) => { const e = W.editionOf(book, read.ed) || W.mainEdition(book); return !e || test(book, e); }),
  };
}

/** The Statistics view: its charts, the journal, the calendar or Over the years, chosen at the top. */
function statsPage(rows, faces, facets) {
  const seg = (label, options, current, set) => h('div', { class: 'seg', role: 'group', 'aria-label': label },
    options.map(([value, text]) => h('button', { type: 'button', 'aria-pressed': String(value === current), text, onclick: () => { set(value); renderLibrary(); } })));
  const kinds = EVENT_TEXT();
  // The journal and the calendar are about reads: offered only when the books shown include one
  // finished or given up. Otherwise just the charts (the choice made stays for when there are).
  const within = readFilter(facets);
  const read = J.eventsOf(rows, within).some((e) => e.kind !== 'started');
  // Over the years, when the reads shown make a reading life (10 years, 100 books).
  const life = read && lifeReadsOf(rows, within);
  const lifelong = !!life && L.offered(life);
  const form = !read || (journal.form === 'years' && !lifelong) ? 'charts' : journal.form;
  if (form === 'events') arriveAt(rows, within);
  return h('div', { class: 'stats-page' },
    read && h('div', { class: 'stats-head' },
      seg(t('Statistics'), [['charts', t('Charts')], ['events', t('Journal')], ['calendar', t('Calendar')], lifelong && ['years', t('Over the years')]].filter(Boolean), form,
        (v) => { journal.form = v; store.set('statsForm', v); }),
      form === 'events' && seg(t('What happened'), [['all', t('Everything')], ...J.KINDS.map((k) => [k, kinds[k]])], journal.kind,
        // Chosen here, on purpose: the read the journal was opened at no longer holds it (review of 3.19.0, 2).
        (v) => { journal.kind = v; journal.shown = 300; store.set('journalKind', v); leaveAt(); })),
    form === 'charts' ? statsOf(rows, faces, facets)
      : form === 'years' ? yearsPage(life)
      : h('div', { class: form === 'calendar' ? 'journal' : 'journal events' }, form === 'calendar' ? readingCalendar(rows, within) : journalEvents(rows, within)));
}

/* ───────────────────────── Over the years ─────────────────────────
   What all the dated reads shown say together that no year does (lifetime.js; plan in
   docs/plans/lifetime-discoveries-plan.md): each discovery a sentence, a small picture and the
   books or people it names, how he rates first. Of the place with its filters, as the journal
   and the calendar are; comics are kept out (lifetime.js). */

/** The dated reads of the books shown, as lifetime.js takes them, narrowed as the filters narrow single reads. */
function lifeReadsOf(rows, within) {
  const shown = within.keep ? rows.map((b) => { const v = W.readsView(b); return { ...v, reads: v.reads.filter((r) => within.keep(b, r)) }; }) : rows;
  const reads = L.readsOf(shown);
  return within.span ? reads.filter((r) => r.year >= within.span[0] && r.year <= within.span[1]) : reads;
}

// The year the log is kept from is the whole shelf's, whatever the filters show (lifetime.js keptFrom).
let keptCache = { of: null, size: -1, year: null };
function keptYear() {
  if (keptCache.of !== books || keptCache.size !== books.length) keptCache = { of: books, size: books.length, year: L.keptFrom(L.readsOf(books)) };
  return keptCache.year;
}

function yearsPage(reads) {
  const found = L.findingsOf(reads, { kept: keptYear() });
  const life = L.lifeOf(reads);
  const labels = new Proxy({}, { get: (_, key) => categoryName(String(key)) });
  const byId = new Map(books.map((b) => [b.id, b]));
  const word = (n, key) => COUNTED[lang][key][n === 1 ? 0 : 1];
  const figures = [
    [statNumber(life.books), word(life.books, 'book')],
    life.comics > 0 && [statNumber(life.comics), 'comics'],
    life.pages > 0 && [statNumber(life.pages), t('pages read')],
    life.minutes >= 60 && [statNumber(life.minutes / 60), t('hours listened')],
    life.tens > 0 && [statNumber(life.tens), t('times ★ 10')],
  ].filter(Boolean);
  const head = h('div', { class: 'stat-figures' },
    h('p', null, h('b', { text: `${life.first}–${life.last}` }), h('span', { text: t('dated reads only') })),
    figures.map(([value, label]) => h('p', null, h('b', { text: value }), h('span', { text: label }))));
  if (!found.length) return h('div', { class: 'stats years' }, head, h('p', { class: 'no-results stat-wide', text: t('Nothing stands out across these years yet.') }));
  const names = (list) => list.flatMap((name, i) => [i > 0 && ', ', name]);
  const people = (writers) => names(writers.map((w) => personLink(w.writer)));
  const seriesLink = (name) => h('a', { href: `#/series/${encodeURIComponent(name)}`, text: name, onclick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); setView({ series: name }); } });
  const bookLink = (id, title) => (byId.has(id)
    ? h('button', { class: 'link-btn', type: 'button', text: title, onclick: () => openBook(byId.get(id)) })
    : title);
  const more = (f) => {
    switch (f.kind) {
      case 'companion': return [personLink(f.writer)];
      case 'foundAgain': return people(f.writers);
      case 'seriesAgain': return names(f.series.map((x) => seriesLink(x.series)));
      case 'runs': return names([...new Set(f.runs.slice().sort((a, b) => b.n - a.n || a.days - b.days).map((r) => r.series))].slice(0, 3).map(seriesLink));
      case 'rereads': return names((f.way === 'changed' ? f.moved : [f.longest]).map((p) => bookLink(p.book, p.title)));
      default: return [];
    }
  };
  const picture = (f) => {
    switch (f.kind) {
      case 'companion': return timelineSvg(f.timeline, () => [f.first, f.last]);
      case 'foundAgain': return timelineSvg(f.timeline, (i) => [f.writers[i]?.before, f.writers[i]?.after]);
      case 'seriesAgain': return timelineSvg(f.timeline, (i) => [f.series[i]?.before, f.series[i]?.after]);
      case 'phases': return timelineSvg({ ...f.timeline, rows: f.timeline.rows.map((r) => ({ ...r, name: r.name.split('+').map((c) => categoryName(c)).join(' + ') })) }, () => [], f.rows);
      case 'runs': return runsSvg(f);
      case 'settling': return lineSvg(f.points, { min: 0, max: 1, label: (v) => `${Math.round(v * 100)}%`, marks: [f.from, f.to] });
      case 'rereads': return slopeSvg(f.pairs, f.way === 'constant' ? f.longest.book : null);
      case 'ratingsOver': return lineSvg(f.eras.filter((e) => Number.isFinite(e.average)).map((e) => [e.from === e.to ? `${e.from}` : `${e.from}–${String(e.to).slice(2)}`, e.average]),
        { min: Math.floor(Math.min(...f.eras.map((e) => e.average).filter(Number.isFinite)) - .5), max: Math.ceil(Math.max(...f.eras.map((e) => e.average).filter(Number.isFinite)) + .5), label: (v) => `★ ${statNumber(v, 1)}`, last: true });
      case 'shares': return erasBars(f.eras.map((e) => ({ ...e, parts: [[f.moved[0].category, e.shares[f.moved[0].category], 'var(--accent)']] })), categoryName(f.moved[0].category));
      case 'formats': return erasBars(f.eras.map((e) => ({ ...e, parts: ['paper', 'ebook', 'audiobook'].map((k) => [k, e.shares[k], STAT_COLOURS[k]]) })), null,
        ['paper', 'ebook', 'audiobook'].map((k) => [formatName(k), STAT_COLOURS[k]]));
      default: return null;
    }
  };
  return h('div', { class: 'stats years' }, head, found.filter((f) => f.kind !== 'error').map((f) => {
    const words = L.describe(f, lang, labels, { guest: !!VISITING });
    const linked = more(f);
    const groups = L.evidenceOf(f).filter((g) => g.reads.length);
    const fold = groups.length > 0 && evidenceFold(f, groups, byId, labels);
    // The large figure opens the books behind it too: "14 of 19" shows the nineteen.
    const big = fold ? h('button', { class: 'discovery-big', type: 'button', text: words.big, 'aria-expanded': String(fold.open), onclick: () => { fold.open = !fold.open; } }) : words.big;
    const section = h('section', { class: `stat discovery${fold?.open ? ' open' : ''}` },
      h('p', { class: 'stat-note discovery-kicker', text: words.kicker }),
      h('h2', null, big),
      h('p', { class: 'discovery-text', text: words.text }),
      picture(f),
      linked.length > 0 && h('p', { class: 'discovery-links' }, linked),
      fold);
    fold?.addEventListener('toggle', () => { section.classList.toggle('open', fold.open); big.setAttribute?.('aria-expanded', String(fold.open)); });
    return section;
  }));
}

/* The books behind a discovery (lifetime.js evidenceOf), folded under it: each with its reads, the
   day and the rating of each, in groups that say what they show. Drawn when first opened; what is
   open stays open while the page is drawn again (a book opened and closed, a filter changed). */
const yearsOpen = new Map();
function evidenceFold(f, groups, byId, labels) {
  const key = f.rule;
  const fold = h('details', { class: 'discovery-evidence' },
    h('summary', { text: t('The {books} behind it', { books: `${statNumber(L.booksIn(groups))} ${COUNTED[lang].book[L.booksIn(groups) === 1 ? 0 : 1]}` }) }));
  const total = groups.reduce((n, g) => n + g.reads.length, 0);
  let drawn = false;
  const draw = () => {
    if (drawn) return;
    drawn = true;
    if (groups.length === 1) {
      const title = L.evidenceTitle(groups[0], lang, labels, { guest: !!VISITING });
      fold.append(title ? h('h3', { class: 'evidence-title', text: title }) : '', evidenceReads(groups[0], byId, f.kind));
      return;
    }
    groups.forEach((g, i) => {
      const id = `${key}:${i}`;
      // A few reads in all: every group open; many (the formats of every era): each opened in turn.
      const open = yearsOpen.has(id) ? yearsOpen.get(id) : total <= 60;
      const part = h('details', { class: 'evidence-group', ...(open && { open: '' }) },
        h('summary', { class: 'evidence-title', text: L.evidenceTitle(g, lang, labels, { guest: !!VISITING }) }));
      let filled = false;
      const fillPart = () => { if (!filled && part.open) { filled = true; part.append(evidenceReads(g, byId, f.kind)); } };
      part.addEventListener('toggle', () => { yearsOpen.set(id, part.open); fillPart(); });
      fillPart();
      fold.append(part);
    });
  };
  fold.addEventListener('toggle', () => { yearsOpen.set(key, fold.open); if (fold.open) draw(); });
  if (yearsOpen.get(key)) { fold.open = true; draw(); }
  return fold;
}

/** A group's books, each once, in the order first read: its cover, title and writers, then each read: its day, rating and (`show`) format or language. */
function evidenceReads(g, byId, kind) {
  const perBook = new Map();
  for (const r of g.reads) (perBook.get(r.book) || perBook.set(r.book, []).get(r.book)).push(r);
  const day = (r) => (r.yearOnly ? String(r.year) : shortDay(new Date(`${r.date}T12:00:00`)));
  const extra = (r) => (g.show === 'format' ? formatName(r.format) : g.show === 'language' ? languageName(r.language) : '');
  // Read again: one rating after the other.
  const between = kind === 'rereads' ? ' → ' : ' · ';
  return h('ol', { class: 'cal-reads evidence-reads' }, [...perBook].map(([id, rs]) => {
    const book = byId.get(id);
    const when = rs.map((r) => [day(r), r.rating != null && `★ ${r.rating}`, extra(r)].filter(Boolean).join(' ')).join(between);
    return h('li', null, book
      ? h('button', { class: 'cal-read', type: 'button', onclick: () => openBook(book) },
        coverEl(look(book)),
        h('span', { class: 'cal-read-what' },
          h('span', { class: 'journal-title', text: displayTitle(book) }),
          book.author && h('small', { text: authorsOf(book).join(', ') }),
          h('small', { class: 'cal-read-when', text: when })))
      : h('span', { class: 'cal-read' }, h('span'), h('span', { class: 'cal-read-what' }, h('span', { class: 'journal-title', text: rs[0].title }), h('small', { class: 'cal-read-when', text: when }))));
  }));
}

const PICTURE_W = 360;
/** Years across, a row per name: a faint line from the first read to the last, a dot for each year with a read (larger for more), the years the sentence names (`litOf(row)`) in the accent, and a row's stretch (`spans`) as a band. */
function timelineSvg({ from, to, rows }, litOf = () => [], spans = []) {
  const W = PICTURE_W, ROW = 30, top = 4, left = 4, right = 8, axis = 18;
  const x = (y) => left + (to === from ? 0 : ((y - from) / (to - from)) * (W - left - right));
  const height = top + rows.length * ROW + axis;
  const decades = [];
  for (let d = Math.ceil(from / 10) * 10; d <= to; d += 10) decades.push(d);
  if (!decades.length || decades[0] - from > 4) decades.unshift(from);
  if (to - decades.at(-1) > 4) decades.push(to);
  const out = [];
  for (const d of decades) {
    out.push(svg('line', { class: 'grid', x1: x(d), x2: x(d), y1: top, y2: height - axis + 2 }));
    out.push(svg('text', { x: x(d), y: height - 4, 'text-anchor': d === from ? 'start' : d === to ? 'end' : 'middle' }, String(d)));
  }
  rows.forEach((row, i) => {
    const y = top + i * ROW + 22;
    const years = row.years || [];
    const span = spans[i];
    out.push(svg('text', { class: 'row-name', x: left, y: y - 10 }, row.name));
    if (years.length) out.push(svg('line', { class: 'life-line', x1: x(years[0][0]), x2: x(years.at(-1)[0]), y1: y, y2: y }));
    if (span) out.push(svg('rect', { class: 'life-span', x: x(span.from) - 4, y: y - 6, width: Math.max(8, x(span.to) - x(span.from) + 8), height: 12, rx: 6 }));
    for (const [year, n] of years) {
      out.push(svg('circle', { class: litOf(i).includes(year) ? 'life-dot lit' : 'life-dot', cx: x(year), cy: y, r: n > 1 ? 4.5 : 3 },
        svg('title', null, `${row.name} · ${year}${n > 1 ? ` · ${n}` : ''}`)));
    }
  });
  return svg('svg', { class: 'scatter life', viewBox: `0 0 ${W} ${height}`, role: 'img', 'aria-label': rows.map((r) => r.name).join(', ') }, out);
}

/**
 * Series read in one go (lifetime.js runs): the logged years along the bottom, a square for each
 * run stacked in the year it began, the one read the most in the fewest days lit; its stretch of
 * years behind them when they bunch.
 */
function runsSvg(f) {
  const W = PICTURE_W, top = 4, left = 4, right = 8, axis = 18, size = 7, gap = 2;
  const { first: from, last: to } = f;
  const byYear = new Map();
  for (const r of f.runs.slice().sort((a, b) => (a.from < b.from ? -1 : 1))) (byYear.get(r.year) || byYear.set(r.year, []).get(r.year)).push(r);
  // A busy year stacks its squares two (or three) wide, as far as the room between years allows.
  const most = Math.max(1, ...[...byYear.values()].map((rs) => rs.length));
  const room = to === from ? Infinity : (W - left - right) / (to - from);
  const wide = Math.max(1, Math.min(most > 8 ? Math.ceil(most / 8) : 1, Math.floor(room / (size + gap)) || 1));
  const tallest = Math.ceil(most / wide);
  const height = top + tallest * (size + gap) + 4 + axis;
  const x = (y) => left + (wide * (size + gap)) / 2 + (to === from ? 0 : ((y - from) / (to - from)) * (W - left - right - wide * (size + gap)));
  const base = height - axis;
  const out = [];
  if (f.way !== 'always') out.push(svg('rect', { class: 'life-span', x: x(f.from) - wide * (size + gap) / 2 - 3, y: top - 2, width: x(f.to) - x(f.from) + wide * (size + gap) + 6, height: base - top + 2, rx: 4 }));
  const decades = [];
  for (let d = Math.ceil(from / 10) * 10; d <= to; d += 10) decades.push(d);
  if (!decades.length || decades[0] - from > 4) decades.unshift(from);
  if (to - decades.at(-1) > 4) decades.push(to);
  for (const d of decades) out.push(svg('text', { x: x(d), y: height - 4, 'text-anchor': d === from ? 'start' : d === to ? 'end' : 'middle' }, String(d)));
  out.push(svg('line', { class: 'grid', x1: left, x2: W - right, y1: base, y2: base }));
  const days = (n) => `${n} ${COUNTED[lang].day[n === 1 ? 0 : 1]}`;
  for (const [year, rs] of byYear) rs.forEach((r, i) => {
    const col = i % wide, row = Math.floor(i / wide);
    out.push(svg('rect', { class: r === f.most ? 'life-dot lit' : 'life-dot', x: x(year) - (wide * (size + gap) - gap) / 2 + col * (size + gap), y: base - 2 - (row + 1) * (size + gap) + gap, width: size, height: size, rx: 1.5 },
      svg('title', null, `${r.series} · ${r.n} · ${days(r.days)} · ${r.from}`)));
  });
  return svg('svg', { class: 'scatter life', viewBox: `0 0 ${W} ${height}`, role: 'img', 'aria-label': `${f.count} · ${from}–${to}` }, out);
}

/** A line over the years (or eras): [[label, value]]; `marks` [[from, to], [from, to]]: the stretches the sentence compares. */
function lineSvg(points, { min, max, label, marks = [], last = false }) {
  const W = PICTURE_W, H = 150, top = 14, left = 4, right = 8, axis = 18;
  const n = points.length;
  const x = (i) => left + (n < 2 ? 0 : (i / (n - 1)) * (W - left - right));
  const y = (v) => top + (1 - (v - min) / (max - min)) * (H - top - axis);
  const out = [svg('line', { class: 'grid', x1: left, x2: W - right, y1: H - axis, y2: H - axis })];
  const at = (key) => points.findIndex(([k]) => String(k) === String(key));
  for (const [a, b] of marks) {
    const i = at(a), j = at(b);
    if (i >= 0 && j >= 0) out.push(svg('rect', { class: 'life-band', x: x(i) - 6, y: top - 6, width: x(j) - x(i) + 12, height: H - axis - top + 6 }));
  }
  out.push(svg('polyline', { class: 'life-curve', points: points.map(([, v], i) => `${x(i)},${y(v)}`).join(' ') }));
  points.forEach(([k, v], i) => {
    const lit = (last && i === n - 1) || marks.some(([a, b]) => i >= at(a) && i <= at(b));
    out.push(svg('circle', { class: lit ? 'life-dot lit' : 'life-dot', cx: x(i), cy: y(v), r: 3 }, svg('title', null, `${k}: ${label(v)}`)));
    const every = Math.ceil(n / 6);
    if (i === 0 || i === n - 1 || (n > 6 ? i % every === 0 && n - 1 - i >= every / 2 : true)) {
      out.push(svg('text', { x: x(i), y: H - 4, 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, String(k)));
    }
  });
  if (last && n) out.push(svg('text', { class: 'life-value', x: x(n - 1), y: y(points[n - 1][1]) - 8, 'text-anchor': 'end' }, label(points[n - 1][1])));
  return svg('svg', { class: 'scatter life', viewBox: `0 0 ${W} ${H}`, role: 'img' }, out);
}

/** Each book read again: its first and its last rating over the years, joined; one that moved 3 points or more in the accent, or the one the sentence names (`named`). */
function slopeSvg(pairs, named = null) {
  const W = PICTURE_W, H = 170, top = 8, left = 24, right = 8, axis = 18;
  const from = Math.min(...pairs.map((p) => p.first.year)), to = Math.max(...pairs.map((p) => p.last.year));
  const x = (yr) => left + (to === from ? 0 : ((yr - from) / (to - from)) * (W - left - right));
  const y = (v) => top + (1 - (v - 1) / 9) * (H - top - axis);
  const out = [];
  for (const v of [2, 4, 6, 8, 10]) {
    out.push(svg('line', { class: 'grid', x1: left, x2: W - right, y1: y(v), y2: y(v) }));
    out.push(svg('text', { x: 0, y: y(v) + 4 }, `★${v}`));
  }
  out.push(svg('text', { x: left, y: H - 4 }, String(from)), svg('text', { x: W - right, y: H - 4, 'text-anchor': 'end' }, String(to)));
  for (const p of pairs.slice().sort((a, b) => (a.book === named) - (b.book === named) || Math.abs(a.change) - Math.abs(b.change))) {
    const cls = Math.abs(p.change) >= 3 || p.book === named ? ' lit' : p.change === 0 ? ' same' : '';
    out.push(svg('g', { class: `reread${cls}` },
      svg('title', null, `${p.title} · ${p.first.year}: ★ ${p.first.rating} · ${p.last.year}: ★ ${p.last.rating}`),
      svg('line', { x1: x(p.first.year), x2: x(p.last.year), y1: y(p.first.rating), y2: y(p.last.rating) }),
      svg('circle', { cx: x(p.first.year), cy: y(p.first.rating), r: 3 }),
      svg('circle', { cx: x(p.last.year), cy: y(p.last.rating), r: 3 })));
  }
  return svg('svg', { class: 'scatter life', viewBox: `0 0 ${W} ${H}`, role: 'img' }, out);
}

/** A bar per era, its parts as shares of it: [{from, to, n, parts: [[key, share, colour]]}]; `name` the one part said, or a legend. */
function erasBars(eras, name, legend = null) {
  return h('div', { class: 'life-eras' },
    eras.map((e) => h('div', { class: 'life-era', title: `${e.from}–${e.to} · ${plural(e.n, 'book')}` },
      h('span', { class: 'life-era-name', text: e.from === e.to ? String(e.from) : `${e.from}–${e.to}` }),
      h('span', { class: 'life-era-bar' }, e.parts.filter(([, share]) => share > 0).map(([key, share, colour]) => h('i', { style: `width:${(share * 100).toFixed(1)}%;background:${colour}`, title: `${key}: ${Math.round(share * 100)}%` }))),
      h('span', { class: 'life-era-value', text: name ? `${Math.round(e.parts[0][1] * 100)}%` : '' }))),
    legend && h('p', { class: 'legend' }, legend.map(([label, colour]) => h('span', null, h('i', { style: `background:${colour}` }), label))));
}

/** 'YYYY-MM' as "December 2026", 'YYYY' as itself. */
const monthName = (key) => (key.length === 7
  ? monthAndYear(new Date(`${key}-15T12:00:00`))
  : key);

function journalEvents(rows, within) {
  // Opened at a read (Rond deze datum, view.at): its event, shown whatever kind was chosen.
  // The event the address names, among all of them; shown lit only if the kind chosen shows it
  // (arriving, the kind was made Everything where it didn't: statsPage, arriveAt).
  const everything = J.eventsOf(rows, within);
  const all = everything.filter((e) => journal.kind === 'all' || e.kind === journal.kind);
  if (!all.length) return h('p', { class: 'no-results', text: VISITING ? t('Nothing in the journal for these books.') : t('Nothing in the journal for these books yet: it fills as you start and finish books.') });
  const named = eventAt(everything);
  const target = named && all.includes(named) ? named : null;
  if (!target) journal.jump = false;
  const at = target ? all.indexOf(target) : -1;
  if (at >= journal.shown) journal.shown = Math.ceil((at + 1) / 300) * 300;
  const band = onThisDate(rows, within);
  const kinds = EVENT_TEXT();
  // The calendar on the month of the read opened at.
  const toCalendar = (day) => () => { journal.form = 'calendar'; store.set('statsForm', 'calendar'); journal.year = Number(day.slice(0, 4)); journal.month = day.slice(0, 7); renderLibrary(); };
  let lit = null;
  const groups = J.byMonth(all.slice(0, journal.shown)).map((g) => h('section', { class: 'journal-month' },
    h('h2', { class: 'day', text: monthName(g.key) }),
    h('ol', { class: 'journal-events' }, g.events.map((e) => {
      const li = h('li', { class: `journal-event ${e.kind}${e === target ? ' opened-at' : ''}` },
        h('span', { class: 'journal-date', text: e.day.length === 10 ? String(Number(e.day.slice(8))) : '' }),
        h('span', { class: 'journal-what', text: [kinds[e.kind], e.rating != null && `★ ${e.rating}`].filter(Boolean).join(' · ') }),
        h('button', { class: 'journal-book', type: 'button', onclick: () => openBook(e.book) },
          h('span', { class: 'journal-title', text: displayTitle(e.book) }),
          e.book.author && h('small', { text: authorsOf(e.book).join(', ') })),
        e === target && isDay(e.day) && h('button', { class: 'link-btn journal-to-calendar', type: 'button', text: t('In the calendar'), onclick: toCalendar(e.day) }));
      if (e === target) lit = li;
      return li;
    }))));
  // Just opened at it: brought to the middle of the screen and lit for a moment. Drawn again
  // later (a sync, Back), the page stays where it is.
  // (Drawn again before then, as on starting up, the row drawn last is the one brought.)
  if (lit && journal.jump) {
    setTimeout(() => {   // once it is in the page (a frame may not come while a page loads unseen)
      if (!lit.isConnected || !journal.jump) return;
      journal.jump = false;
      lit.scrollIntoView({ block: 'center' });
      lit.classList.add('lit-now');
    });
  }
  return h('div', { class: 'journal-list' }, band, groups,
    all.length > journal.shown && h('button', { class: 'btn btn-outline journal-more', type: 'button', text: t('Show {n} more', { n: Math.min(300, all.length - journal.shown) }),
      onclick: () => { journal.shown += 300; renderLibrary(); } }));
}

/* On this date (docs/plans/marginalia-and-on-this-date-plan.md): at the top of the journal, what
   was finished, given up, started or going on on this day in other years, of the books shown, as
   journal.js onThisDay finds it: only days the reads said, never a day the log was caught up on
   (bulk days, of the whole shelf). The day moves with ‹ › and comes back to today on its own;
   hidden on today when there is nothing. */
// Worked out on each drawing, not kept: a date changed on one book can make or unmake a bulk day,
// and each book's reads are worked out once per version of it already (W.readsView). Review of 3.18.0, 3.2.
// Each read says whether it was a comic or short (journal.js quickOf): those don't make a bulk day.
const shelfReads = () => books.flatMap((b) => (W.readsView(b).reads || []).map((r) => (J.quickOf(b, r) ? { ...r, quick: true } : r)));
const bulkOfShelf = () => J.bulkDays(shelfReads());
/** The same, with how many were finished on each (the calendar's hollow dots). */
const bulkCountsOfShelf = () => J.bulkCounts(shelfReads());

/** The first sentence of a review, as plain text, cut at about 160 characters. */
function firstSentence(text) {
  const plain = String(text || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_>#`]/g, '').replace(/\s+/g, ' ').trim();
  const one = plain.match(/^.+?[.!?…](?=\s|$)/)?.[0] || plain;
  return one.length > 160 ? `${one.slice(0, 159).replace(/\s+\S*$/, '')}…` : one;
}

function onThisDate(rows, within) {
  const today = W.localDay();
  const day = journal.day || today.slice(5);
  const kinds = journal.kind === 'all' ? null : [journal.kind];
  const years = J.onThisDay(rows, day, { today, span: within.span, keep: within.keep, bulk: bulkOfShelf(), kinds });
  if (!years.length && !journal.day) return null;
  const go = (to) => () => { journal.day = to === today.slice(5) ? null : to; renderLibrary(); };
  const name = new Date(`2024-${day}T12:00:00`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' });
  const kindsText = EVENT_TEXT();
  const thisYear = Number(today.slice(0, 4));
  const ago = (year) => (year === thisYear ? t('This year') : year === thisYear - 1 ? t('A year ago') : t('{n} years ago', { n: thisYear - year }));
  const what = (e) => {
    if (e.kind === 'reading') return t('Reading: {days}', { days: dayRange(e.from, e.to) });
    const said = e.begun ? (e.kind === 'abandoned' ? t('Started and gave up') : t('Started and finished')) : kindsText[e.kind];
    return [said, e.rating != null && `★ ${e.rating}`].filter(Boolean).join(' · ');
  };
  return h('section', { class: 'on-this-date', 'aria-label': t('On this date') },
    h('div', { class: 'otd-head' },
      h('h2', { class: 'day', text: t('On this date') }),
      // Today on the left, so the arrows stay where they are when it comes and goes.
      h('div', { class: 'otd-day' },
        journal.day && h('button', { class: 'link-btn', type: 'button', text: t('Today'), onclick: go(today.slice(5)) }),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Day before'), onclick: go(J.nextMonthDay(day, -1)) }, icon('back')),
        h('span', { class: 'otd-name', text: name }),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Day after'), onclick: go(J.nextMonthDay(day, 1)) }, icon('forward')))),
    years.length
      ? years.map(({ year, events }) => h('div', { class: 'otd-year' },
        h('h3', null, String(year), h('small', { text: ago(year) })),
        h('ol', { class: 'cal-reads' }, events.map((e) => {
          const said = e.kind === 'finished' ? firstSentence(e.read.review?.text) : '';
          return h('li', null, h('button', { class: 'cal-read', type: 'button', onclick: () => openBook(e.book) },
            coverEl(look(e.book, W.editionOf(e.book, e.read.ed))),
            h('span', { class: 'cal-read-what' },
              h('span', { class: 'journal-title', text: displayTitle(e.book) }),
              e.book.author && h('small', { text: authorsOf(e.book).join(', ') }),
              h('small', { class: 'cal-read-when', text: what(e) }),
              said && h('span', { class: 'otd-said', text: said }))),
            !VISITING && h('button', { class: 'link-btn otd-around', type: 'button', text: t('Around this date'),
              onclick: () => aroundRead(e.book, e.read, e.kind === 'reading' ? null : `${year}-${day}`) }));
        }))))
      : h('p', { class: 'sheet-note', text: t('Nothing on this day in other years.') }));
}

function readingCalendar(rows, within = {}) {
  const periods = J.periodsOf(rows, W.localDay(), within);
  const years = J.yearsOf(periods, within.span);
  if (!years.length) return h('p', { class: 'no-results', text: t('No reads with their days yet for these books.') });
  const year = years.includes(journal.year) ? journal.year : years[0];
  const at = years.indexOf(year);
  const go = (y) => () => { journal.year = y; journal.month = undefined; renderLibrary(); };
  // Known periods on lanes; reads that say only when they ended in a strip of their own below, with
  // room for their dots (six days is about a dot at the narrowest).
  const { placed: spans, lanes } = J.lanesOf(periods.filter((p) => p.known), year);
  const { placed: dots, lanes: dotLanes } = J.lanesOf(periods.filter((p) => !p.known), year, 6);
  const start = Date.UTC(year, 0, 1), length = Date.UTC(year + 1, 0, 1) - start;
  const pos = (day, after = 0) => Math.max(0, Math.min(100, ((Date.parse(`${day}T00:00:00Z`) + after * 86400000) - start) / length * 100));
  // A read with only its end, on a day five or more were marked as read (counted on the whole shelf,
  // whatever the filters show): possibly logged afterwards, its day kept as recorded but drawn
  // hollow and said so (review of 3.19.0, the reviewer's reply). Evidence, not proof.
  const bulk = bulkCountsOfShelf();
  // A comic or a short book on such a day was read in the day, likely enough: solid (journal.js quickOf).
  const logged = (p) => !p.known && bulk.has(p.to) && !J.quickOf(p.book, p.read);
  const known = spans, marks = dots.filter((p) => !logged(p)).length, maybeLater = dots.length - marks;
  const most = J.mostAtOnce(known), long = J.longest(known);
  const when = (p) => (p.known ? (p.open ? t('Reading since {day}', { day: longDate(p.from) }) : p.from === p.to ? longDate(p.to) : dayRange(p.from, p.to)) : longDate(p.to));
  const LANE = 24, DOT = 14;
  // A month chosen (its name above the bars): the books read in it listed below the year, with their
  // covers and days, and their bars standing out (outside review of 3.7.0, 3: on a phone a short read
  // is a sliver too small to read or tap). Another year forgets it. On a phone, where the year scrolls,
  // the latest month with a read is chosen until you choose (outside review of 3.14.0, 3.4: one read
  // in June, and the year opened on an empty December).
  const lastDay = [...spans, ...dots].reduce((m, p) => (p.to > m ? p.to : m), '');
  const latest = lastDay && (lastDay > `${year}-12-31` ? `${year}-12` : lastDay.slice(0, 7));
  if ((journal.month === undefined || (journal.month && !journal.month.startsWith(`${year}-`))) && latest && matchMedia('(max-width: 700px)').matches) journal.month = latest;
  const month = journal.month?.startsWith(`${year}-`) ? journal.month : null;
  const monthFirst = month && `${month}-01`;
  const monthLast = month && new Date(Date.UTC(year, Number(month.slice(5)), 0)).toISOString().slice(0, 10);
  const inMonth = (p) => !!month && (p.from || p.to) <= monthLast && p.to >= monthFirst;
  const bars = new Map();
  const about = (p) => {
    const days = p.known ? J.daysBetween(p.from, p.to) + 1 : 0;
    return [when(p), p.known && plural(days, 'day'), p.read.state === 'abandoned' && t('Did not finish'),
      logged(p) ? t('Possibly logged afterwards') : !p.known && t('Started: not known')].filter(Boolean).join(' · ');
  };
  const why = (p) => logged(p) && t('On this day {n} books were marked as read. It may have been read on another day.', { n: bulk.get(p.to) });
  const bar = (p) => {
    const left = pos(p.known ? p.from : p.to), right = pos(p.to, 1);
    const said = [`${displayTitle(p.book)} · ${about(p)}`, why(p)].filter(Boolean).join('. ');
    const cls = ['cal-period', p.known ? 'known' : 'mark', logged(p) && 'logged', p.read.state === 'abandoned' && 'abandoned', p.open && 'open',
      p.known && p.from < `${year}-01-01` && 'from-before', p.to > `${year}-12-31` && 'goes-on', inMonth(p) && 'in-month'].filter(Boolean).join(' ');
    const el = h('button', {
      class: cls, type: 'button', title: said, 'aria-label': said, onclick: () => openBook(p.book),
      style: p.known ? `left:${left}%;width:max(calc(${right - left}% - 2px),6px);top:${p.lane * LANE}px` : `left:calc(${left}% - 5px);top:${p.lane * DOT}px`,
    }, p.known && h('span', { text: displayTitle(p.book) }));
    bars.set(p, el);
    return el;
  };
  const months = Array.from({ length: 12 }, (_, m) => {
    const key = `${year}-${String(m + 1).padStart(2, '0')}`;
    const left = pos(`${key}-01`), right = m === 11 ? 100 : pos(`${year}-${String(m + 2).padStart(2, '0')}-01`);
    return h('button', {
      class: 'cal-month', type: 'button', 'aria-pressed': String(key === month), style: `left:${left}%;width:${right - left}%`,
      'aria-label': monthName(key), text: new Date(Date.UTC(year, m, 15)).toLocaleDateString(LOCALE, { month: 'short', timeZone: 'UTC' }),
      onclick: () => { journal.month = key === month ? null : key; renderLibrary(); },
    });
  });
  const facts = [
    t('{n} with both days known', { n: plural(known.length, 'read') }),
    most.n > 1 && t('at most {n} at once ({day})', { n: most.n, day: longDate(most.day) }),
    long && t('longest: {title}, {days}', { title: displayTitle(long.period.book), days: plural(long.days, 'day') }),
  ].filter(Boolean).join(' · ');
  const band = month && h('div', { class: 'cal-band', style: `left:${pos(monthFirst)}%;width:${pos(monthLast, 1) - pos(monthFirst)}%` });
  const plot = h('div', { class: `cal-plot${month ? ' picking' : ''}` },
    h('div', { class: 'cal-inner' }, band,
      h('div', { class: 'cal-months' }, months),
      lanes > 0 && h('div', { class: 'cal-lanes', style: `height:${lanes * LANE}px` }, spans.map(bar)),
      dots.length > 0 && h('div', { class: 'cal-lanes cal-marks', style: `height:${dotLanes * DOT}px` }, dots.map(bar))));
  // Narrow, it scrolls: to the month chosen, else to the latest month with a read, in the middle.
  const shown = month || latest;
  const shownFirst = shown && `${shown}-01`;
  const shownLast = shown && new Date(Date.UTC(year, Number(shown.slice(5)), 0)).toISOString().slice(0, 10);
  requestAnimationFrame(() => {
    plot.scrollLeft = shown ? (pos(shownFirst) / 100) * plot.scrollWidth - (plot.clientWidth - (pos(shownLast, 1) - pos(shownFirst)) / 100 * plot.scrollWidth) / 2 : plot.scrollWidth;
  });
  const chosen = month ? [...spans, ...dots].filter(inMonth).sort((a, b) => ((a.from || a.to) < (b.from || b.to) ? -1 : (a.from || a.to) > (b.from || b.to) ? 1 : 0)) : [];
  const light = (p, on) => () => bars.get(p)?.classList.toggle('lit', on);
  // Why a day's reads are hollow is said once, under the first of them in the list.
  const toldOf = new Set();
  const whyOnce = (p) => { const w = why(p); if (!w || toldOf.has(p.to)) return null; toldOf.add(p.to); return w; };
  const detail = month && h('section', { class: 'cal-detail' },
    h('h3', { class: 'day', text: monthName(month) }),
    h('ol', { class: 'cal-reads' }, chosen.map((p) => h('li', null, h('button', {
      class: 'cal-read', type: 'button', onclick: () => openBook(p.book),
      onmouseenter: light(p, true), onmouseleave: light(p, false), onfocus: light(p, true), onblur: light(p, false),
    }, coverEl(look(p.book, W.editionOf(p.book, p.read.ed))),
    h('span', { class: 'cal-read-what' },
      h('span', { class: 'journal-title', text: displayTitle(p.book) }),
      p.book.author && h('small', { text: authorsOf(p.book).join(', ') }),
      h('small', { class: 'cal-read-when', text: about(p) }),
      ((w) => w && h('small', { class: 'cal-read-why', text: w }))(whyOnce(p))))))));
  // The year at the top, and the way to the others: only the years with reads, within Year read when
  // it is set. One year only: no way to go; and none at all when Year read chose it, since the filter
  // already says which (Michel, 3.8.1).
  const head = years.length > 1
    ? h('div', { class: 'cal-year' },
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Year before'), disabled: at === years.length - 1, onclick: go(years[at + 1]) }, icon('back')),
      h('h2', { text: String(year) }),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Year after'), disabled: at === 0, onclick: go(years[at - 1]) }, icon('forward')))
    : !(within.span && within.span[0] === within.span[1]) && h('div', { class: 'cal-year' }, h('h2', { text: String(year) }));
  return h('div', { class: 'calendar' },
    head,
    h('p', { class: 'stat-note', text: facts }),
    plot,
    detail,
    h('p', { class: 'cal-key' },
      h('span', { class: 'cal-key-item' }, h('i', { class: 'cal-swatch known' }), t('Read, from the day it started to the day it ended')),
      h('span', { class: 'cal-key-item' }, h('i', { class: 'cal-swatch known abandoned' }), t('Did not finish')),
      marks > 0 && h('span', { class: 'cal-key-item' }, h('i', { class: 'cal-swatch mark' }), t('Ended that day; when it started is not known ({n})', { n: marks })),
      maybeLater > 0 && h('span', { class: 'cal-key-item' }, h('i', { class: 'cal-swatch mark logged' }), t('Possibly logged afterwards: five or more books marked as read that day ({n})', { n: maybeLater }))));
}

/**
 * A year of reading as a deck of cards, full screen (docs/plans/year-wrapped-plan.md): what the year
 * says that you would not notice, chosen by wrapped.js from all your reads, drawn by wrapcards.js
 * on this device. Back, Escape or the × close it; each card can be saved or shared.
 */
let yearOpen = false;
/** What the deck is called; to a visitor of a public library it isn't theirs. */
const yearTitle = (year) => (VISITING ? t('{year} in books', { year }) : t('Your {year}', { year }));
async function openYear(year) {
  if (yearOpen) return;
  yearOpen = true;
  try {
    const [Y, D] = await Promise.all([import('./wrapped.js'), import('./wrapcards.js')]);
    const reads = Y.readsOf(books);
    const slides = Y.slides(reads, year);
    if (!slides.length) { yearOpen = false; return; }
    const byKey = new Map(reads.map((r) => [r.key, r]));
    const coverOf = (key) => {
      const r = byKey.get(key);
      return r && { title: r.title, rating: r.rating, src: r.cover ? abs(r.cover) : r.thumb, large: r.large ? abs(r.large) : '' };
    };
    const foot = VISITING ? '' : booklogHost() || '';
    const words = (i) => Y.describe(slides[i], lang, { guest: !!VISITING });
    const kickerOf = (w) => `${yearTitle(year)} · ${w.kicker}`;
    const stop = D.openDeck(slides, {
      draw: (i) => D.drawSlide(slides[i], words(i), coverOf, { foot, kickerOf }),
      icon,
      labels: { close: t('Close'), save: t('Save picture'), share: t('Share…'), name: (i) => `folio-${year}-${i + 1}.png`,
        alt: (i) => [words(i).kicker, words(i).big, words(i).text].filter(Boolean).join('. ') },
      onSaved: (name) => toast(t('Saved {name}', { name })),
      onExit: () => closeLayer(),
    });
    openLayer(() => { stop(); yearOpen = false; });
  } catch (err) {
    yearOpen = false;
    console.warn('Folio: the year could not be shown', err);
    toast(t('The year couldn’t be shown.'));
  }
}

// A chart is drawn to the width there is: drawn again when that changes.
{
  let width = 0, timer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const now = $('library').clientWidth;
      if (now !== width && view.mode === 'stats' && !view.seriesIndex && books.length) renderLibrary();
      width = now;
    }, 200);
  });
}

/* ───────────────────────── Selecting books, and changing them all at once ─────────────────────────

   Select (beside the views), a Ctrl-click or a long press on a book starts selecting: a tap
   then selects a book instead of opening it, and Shift takes in every book in between. Add
   a book makes way for a bar with what there is to do with them: Edit opens one sheet for
   all of them. Selecting is a step in history, so Back ends it, and going elsewhere does too.
   What is selected stays selected while you search or filter, to pick books from all over;
   the bar says how many of them the view hides, and shows just the selected books on a click
   (`only`: a lens over the view, gone again when you search or filter).
   Selected is the copy the row showed then (`ids`: book id → edition id), whatever the view shows of the
   book later: a row that shows another copy of it isn't marked, and a tap on it selects that one instead. */

const picking = { on: false, ids: new Map(), anchor: null, only: false };

/** Whether the copy the row of `b` shows is selected; selecting it. */
const isPicked = (b) => picking.ids.has(b.id) && picking.ids.get(b.id) === rowEdition(b)?.id;
const pick = (b) => picking.ids.set(b.id, rowEdition(b)?.id);

/** The selected books the view doesn't show now, or not as the copy selected: searched or filtered away. */
function hiddenPicks() {
  const visible = new Set(shown.rows.filter(isPicked).map((b) => b.id));
  return books.filter((b) => picking.ids.has(b.id) && !visible.has(b.id));
}

/** The books selected: in the order they are shown, then any the view hides now. */
function pickedBooks() {
  const seen = new Set(), out = [];
  for (const b of [...shown.rows, ...books]) if (picking.ids.has(b.id) && !seen.has(b.id)) { seen.add(b.id); out.push(b); }
  return out;
}

function startPicking(first) {
  if (VISITING) return;
  if (!picking.on) {
    Object.assign(picking, { on: true, ids: new Map(), anchor: null, only: false });
    openLayer(endPicking, { scrolls: true });
  }
  if (first) { pick(first); picking.anchor = first; }
  drawPicking();
}

function endPicking() {
  const lens = picking.only;
  Object.assign(picking, { on: false, ids: new Map(), anchor: null, only: false });
  history.replaceState(history.state, '', addressOf());   // filtered or ordered meanwhile: the address says so
  if (lens) renderLibrary(); else drawPicking();   // the view as it was before showing only the selected
}

/** Only the selected books, or (`on` false) the view again as searched and filtered. */
function showPicked(on) {
  picking.only = on;
  renderLibrary();
}

function togglePick(book, e) {
  const at = shown.rows.indexOf(book), from = picking.anchor ? shown.rows.indexOf(picking.anchor) : -1;
  if (e?.shiftKey && at >= 0 && from >= 0) {
    for (const b of shown.rows.slice(Math.min(at, from), Math.max(at, from) + 1)) pick(b);
  } else if (isPicked(book)) picking.ids.delete(book.id);
  else pick(book);
  picking.anchor = book;
  drawPicking();
}

function pickAll() {
  const all = shown.rows.length > 0 && shown.rows.every(isPicked);
  for (const b of shown.rows) if (all) picking.ids.delete(b.id); else pick(b);
  drawPicking();
}

/** The marks on the books, and the bar of what to do with them. */
function drawPicking() {
  $('library').classList.toggle('picking', picking.on);
  const marked = new Set(picking.on ? shown.rows.filter(isPicked).map((b) => b.id) : []);
  for (const el of $('library').querySelectorAll('[data-id]')) {
    const on = marked.has(el.dataset.id);
    el.classList.toggle('picked', on);
    if (picking.on) el.setAttribute('aria-pressed', String(on)); else el.removeAttribute('aria-pressed');
  }
  $('pickBtn').setAttribute('aria-pressed', String(picking.on));
  $('addBtn').hidden = picking.on;
  // In the sidebar it keeps its room while out of sight, so the lists under it stay where they are.
  for (const el of document.querySelectorAll('.side-add')) el.classList.toggle('idle', picking.on);
  $('pickBar').hidden = !picking.on;
  if (!picking.on) return;
  const here = new Set(books.map((b) => b.id));
  for (const id of [...picking.ids.keys()]) if (!here.has(id)) picking.ids.delete(id);   // deleted meanwhile, in another tab or by a sync
  const n = picking.ids.size;
  const all = shown.rows.length > 0 && shown.rows.every(isPicked);
  const hidden = n ? hiddenPicks().length : 0;
  const photos = n ? pickedBooks().filter((b) => photoEditions(b).length) : [];
  // Categories can be proposed for any of them: those with none first, the others beside what they have.
  const bare = n ? pickedBooks().filter((b) => !b.pending).sort((a, b) => (a.categories?.length ? 1 : 0) - (b.categories?.length ? 1 : 0)) : [];
  fill($('pickBar'),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Stop selecting'), title: t('Stop selecting'), onclick: closeLayer }, icon('x')),
    // The number apart from its word: on a phone there is only room for the number (styles.css).
    n ? h('span', { class: 'pick-count' }, statNumber(n), h('span', { class: 'pick-word', text: t('{n} selected', { n: '' }) }))
      : h('span', { class: 'pick-count', text: t('Select books') }),
    // Selected books the search or a filter hides: said, and shown on a click.
    // On a phone an eye and the number (styles.css).
    hidden > 0 && h('button', { class: 'link-btn pick-hidden', type: 'button', title: t('{n} not shown', { n: statNumber(hidden) }), onclick: () => showPicked(true) },
      h('span', { class: 'pick-long', text: t('{n} not shown', { n: statNumber(hidden) }) }),
      h('span', { class: 'pick-short', 'aria-hidden': 'true' }, icon('eye'), statNumber(hidden))),
    // With books selected elsewhere, all of these are added to them, or these taken off again.
    shown.rows.length > 0 && h('button', {
      class: 'link-btn', type: 'button', onclick: pickAll,
      text: all ? (hidden ? t('Deselect {n}', { n: statNumber(shown.rows.length) }) : t('None')) : hidden ? t('Add all {n}', { n: statNumber(shown.rows.length) }) : t('All {n}', { n: statNumber(shown.rows.length) }),
    }),
    // Nothing selected yet: the last change to a selection can still be taken back.
    !n && lastMany && h('button', { class: 'link-btn pick-undo', type: 'button', title: t('Undo the last change: {n}', { n: plural(lastMany.length, 'book') }), 'aria-label': t('Undo the last change: {n}', { n: plural(lastMany.length, 'book') }), onclick: () => undoMany(lastMany) },
      icon('undo'), h('span', { class: 'pick-long', text: t('Undo the last change: {n}', { n: plural(lastMany.length, 'book') }) }), h('span', { class: 'pick-short', text: statNumber(lastMany.length) })),
    photos.length > 0 && h('button', {
      class: 'btn btn-outline pick-straighten', type: 'button', title: t('Straighten covers'), 'aria-label': t('Straighten covers'),
      onclick: () => openStraightenCovers(photos),
    }, icon('crop'), h('span', { text: t('Straighten') })),
    // What kind of books they are can be looked up.
    bare.length > 0 && h('button', {
      class: 'btn btn-outline pick-propose', type: 'button', title: t('Propose categories'), 'aria-label': t('Propose categories'),
      onclick: () => openProposeCategories(bare),
    }, icon('sparkles'), h('span', { text: t('Categories') })),
    // Its word in a span: on a phone, beside both Straighten and Categories, there is only room for the pencil (styles.css).
    h('button', { class: 'btn btn-primary', type: 'button', disabled: !n, title: t('Edit'), 'aria-label': t('Edit'), onclick: () => openBulkEdit(pickedBooks()) }, icon('pencil'), h('span', { text: t('Edit') })));
}

/** The edition a row of the shelf shows (in a list: the one that is there). */
const rowEdition = (b) => shown.faces?.get(b) || W.mainEdition(b);
/** A photo of the cover as it was taken in the scanner: not yet straightened or replaced. */
const photographed = (ed) => !!ed?.coverPhoto && ownCover(ed);
/** A book's editions whose cover is such a photo: the one its row shows first, then the others. */
const photoEditions = (b) => {
  const first = rowEdition(b);
  return [first, ...(b.editions || []).filter((e) => e !== first)].filter(photographed);
};

/** A long press on a book starts selecting, with that book; Escape and Ctrl+A do what they do. */
function initPicking() {
  const library = $('library');
  let timer = null, from = null, swallow = false;
  const cancel = () => { clearTimeout(timer); timer = null; };
  library.addEventListener('pointerdown', (e) => {
    swallow = false;
    cancel();
    const el = e.target.closest('[data-id]');
    if (e.pointerType === 'mouse' || picking.on || !el) return;
    from = [e.clientX, e.clientY];
    timer = setTimeout(() => {
      timer = null;
      const book = books.find((b) => b.id === el.dataset.id);
      if (!book) return;
      swallow = true;   // the tap that ends the press is not also a tap on the book
      buzz();
      startPicking(book);
    }, 450);
  });
  library.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - from[0], e.clientY - from[1]) > 10) cancel(); });
  for (const type of ['pointerup', 'pointercancel']) library.addEventListener(type, cancel);
  window.addEventListener('scroll', cancel, { passive: true });
  library.addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); e.stopPropagation(); } }, true);
  // A long press on a cover would otherwise offer to save the picture.
  library.addEventListener('contextmenu', (e) => { if (timer || swallow || (picking.on && e.pointerType !== 'mouse')) e.preventDefault(); });
  $('pickBtn').addEventListener('click', () => (picking.on ? closeLayer() : startPicking()));
  // On a wide screen the bar is a row of the toolbar, under Select and above the filters (styles.css);
  // on a phone and a tablet it floats at the bottom, under the thumb.
  const wide = matchMedia('(min-width: 900px)');
  const place = () => {
    if (wide.matches) $('tools').insertBefore($('pickBar'), $('activeFilters'));
    else document.querySelector('.dock').append($('pickBar'));
  };
  wide.addEventListener('change', place);
  place();
  document.addEventListener('keydown', (e) => {
    // Only while nothing is open over the shelf.
    if (!picking.on || document.body.classList.contains('locked') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'Escape') closeLayer();
    else if (e.key.toLowerCase() === 'a' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); pickAll(); }
  });
}

/**
 * One sheet for all the books selected. Each part of it starts out changing nothing (it shows
 * how the books are now) and says when it would change something; only those parts are
 * applied. Lists, authors, categories and tags can be added to what the books have, taken
 * from it, or replace it. Undo puts every book back as it was. A book whose copy selected isn't there any
 * more (deleted, or made a book of its own, here or elsewhere) is left alone, and said to be.
 */
function openBulkEdit(selected) {
  const picks = new Map(selected.map((b) => [b.id, picking.ids.get(b.id)]));
  const names = new Map(selected.map((b) => [b.id, displayTitle(b)]));
  const leftAlone = (lost) => lost.length > 0 && t('Not changed, as the copy you selected isn’t there any more: {titles}', {
    titles: lost.length > 3 ? t('{titles} and {n} more', { titles: lost.slice(0, 3).map((id) => names.get(id)).join(', '), n: statNumber(lost.length - 3) }) : lost.map((id) => names.get(id)).join(', ') });
  const { there: chosen, lost: already } = P.stillThere(picks, books);
  if (!chosen.length) { if (already.length) toast(leftAlone(already)); return; }
  for (const id of already) picks.delete(id);
  const n = chosen.length;
  // Reading status, series, authors, categories and tags are the book's; lists of where a copy is,
  // publisher, format and language are of the copy that was selected, whatever its row shows by now. (The main
  // one only while the sheet is drawn after that copy went: submit leaves such a book alone.)
  const faceIn = (b) => W.editionOf(b, picks.get(b.id)) || W.mainEdition(b);
  // A list of where a copy is goes on the paper copy, where the row shows the e-book or audiobook (places.js moveCopy).
  const placeIn = (b) => W.placeEdition(b, faceIn(b));
  const count = (test) => chosen.filter(test).length;
  /** How many of the books have each value: Map(value → n), most first. */
  const tally = (valuesOf) => {
    const map = new Map();
    for (const b of chosen) for (const v of new Set(valuesOf(b))) map.set(v, (map.get(v) || 0) + 1);
    return new Map([...map].sort((a, b) => b[1] - a[1]));
  };
  const chip = (text, have, pressed, onclick, extra = {}) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(pressed), onclick, ...extra },
    text, have > 0 && h('b', { text: String(have) }));

  // A part: a heading (with Reset, once it would change something, and where it applies, the
  // way it changes: add, remove or replace), its controls and a note.
  const part = (label, { modes = false } = {}) => {
    const p = { mode: 'add', controls: h('div'), note: h('p', { class: 'sheet-note', hidden: true }) };
    const seg = modes && h('div', { class: 'seg bulk-mode', role: 'group', 'aria-label': t('How') });
    const drawSeg = () => seg && seg.replaceChildren(...[['add', t('Add')], ['remove', t('Remove')], ['replace', t('Replace')]].map(([mode, name]) => h('button', {
      type: 'button', text: name, 'aria-pressed': String(p.mode === mode),
      onclick: () => { p.mode = mode; drawSeg(); p.draw?.(); },
    })));
    drawSeg();
    p.reset = h('button', { class: 'bulk-reset', type: 'button', text: t('Reset') });
    p.el = h('section', { class: 'bulk-part' }, h('div', { class: 'bulk-head' }, h('h3', { text: label }), p.reset, seg), p.controls, p.note);
    return p;
  };

  /** Choose one of these for all of them (or, with `none`, none of them). */
  const oneOf = (label, options, { name, has, set, none }) => () => {
    const p = part(label);
    let value = null;   // null: as they are; '' (with `none`): none of them
    p.draw = () => fill(p.controls, h('div', { class: 'chips' },
      options.map((option) => chip(name(option), count((b) => has(b, option)), value === option, () => { value = value === option ? null : option; p.draw(); })),
      none && chip(t('None'), count((b) => !options.some((option) => has(b, option))), value === '', () => { value = value === '' ? null : ''; p.draw(); })));
    p.draw();
    p.changed = () => value !== null;
    p.apply = (book) => set(book, value);
    return p;
  };

  // The lists of one either-or set: a book goes on the one chosen, and off the others.
  const setOfLists = (label, members, none) => oneOf(label, members.map((l) => l.id), {
    // A reading list is the book's; a place is of the copy the row shows, and so is what is counted.
    name: (id) => listName(listById(id)), has: (b, id) => !!(isStatus(id) ? shelves(b) : P.placesOf(b, faceIn(b), [id]))[id], none,
    set: (book, id) => {
      if (isStatus(members[0].id)) {
        // A reading list is the read's it speaks of (reading.js, putOn); none of them: off them all.
        if (id) putOn(book, null, id);
        else { R.leave(book, { group: readingGroup() }); for (const l of members) delete book.lists?.[l.id]; }
        return;
      }
      P.moveCopy(book, faceIn(book), id, members.map((l) => l.id), { lists });
    },
  });

  /** Choose any of these chips to add, remove or be all there is. */
  const someOf = (label, options, { name = (v) => v, has, apply, after }) => () => {
    const p = part(label, { modes: true });
    const picked = new Set();
    let touched = false;
    p.draw = () => {
      fill(p.controls, h('div', { class: 'chips' }, options.map((option) => chip(name(option), count((b) => has(b, option, p.mode)), picked.has(option), () => {
        if (!picked.delete(option)) picked.add(option);
        touched = true;
        p.draw();
      }))), after?.(p.mode, picked));
      p.note.hidden = p.mode !== 'replace';
      p.note.textContent = p.mode === 'replace' ? t('What isn’t chosen here is taken off.') : '';
    };
    p.draw();
    p.changed = () => (p.mode === 'replace' ? touched : picked.size > 0);
    p.apply = (book) => apply(book, p.mode, picked);
    return p;
  };

  /** Type names (comma between them) to add, remove or be all there is; those the books have are offered. */
  const someTyped = (label, { present, apply, suggest, note }) => () => {
    const p = part(label, { modes: true });
    const input = h('input', { autocomplete: 'off', autocapitalize: 'words', list: suggest.id, placeholder: t('Separate them with commas') });
    let touched = false;
    input.addEventListener('input', () => { touched = true; });
    const there = tally(present);
    const offered = h('div', { class: 'chips bulk-present' }, [...there].slice(0, 12).map(([value, have]) => chip(value, have, false, () => {
      const now = commaList(input.value);
      if (!now.some((v) => fold(v) === fold(value))) input.value = [...now, value].join(', ');
      touched = true;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, { title: t('{n} of these books', { n: have }) })));
    fill(p.controls, h('label', { class: 'field bulk-field' }, input), suggest, there.size > 0 && offered);
    p.draw = () => { p.note.textContent = note?.(p.mode) || ''; p.note.hidden = !p.note.textContent; };
    p.draw();
    p.changed = () => (p.mode === 'replace' ? touched : commaList(input.value).length > 0);
    p.apply = (book) => apply(book, p.mode, commaList(input.value));
    return p;
  };

  /** One text for all of them: what they share is filled in; ⊘ empties it for all. */
  const oneText = (label, key, { suggest, extra, get = (b) => b[key], set = (b, value) => { b[key] = value; } } = {}) => () => {
    const p = part(label);
    const values = new Set(chosen.map((b) => get(b) || ''));
    const shared = values.size === 1 ? [...values][0] : null;
    // Where they differ, the field says how: "Earthsea, on 2 of them", or "3 different".
    const said = [...values].filter(Boolean);
    const mixed = said.length === 1 ? t('{value}, on {n} of them', { value: said[0], n: statNumber(count((b) => get(b) === said[0])) }) : t('{n} different', { n: statNumber(said.length) });
    let cleared = false;
    const input = h('input', { value: shared || '', autocomplete: 'off', autocapitalize: 'words', list: suggest?.id, placeholder: shared === null ? mixed : '' });
    // Only where any of them has one is there anything to empty.
    const clear = said.length === 0 ? null : h('button', { class: 'icon-btn bulk-clear', type: 'button', 'aria-pressed': 'false', 'aria-label': t('None, for all of them'), title: t('None, for all of them') }, icon('ban'));
    clear?.addEventListener('click', () => {
      cleared = !cleared;
      clear.setAttribute('aria-pressed', String(cleared));
      input.disabled = cleared;
      if (cleared) input.value = '';
      input.placeholder = cleared ? t('None, for all of them') : shared === null ? mixed : '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const extras = extra?.(input, () => cleared);
    fill(p.controls, h('div', { class: 'bulk-text' + (clear ? '' : ' alone') }, h('label', { class: 'field bulk-field' }, input), clear), suggest, extras?.el);
    const typed = () => input.value.replace(/\s+/g, ' ').trim();
    // Emptied where they all had the same: none for all of them. Left empty where they differ: as they are.
    p.changed = () => cleared || (shared !== null ? typed() !== shared : typed() !== '') || !!extras?.changed();
    p.apply = (book, i) => {
      // Untouched beside an extra that isn't (the numbers of a series): what the book has by now.
      const value = cleared ? '' : typed() === (shared ?? '') ? get(book) || '' : typed();
      set(book, value);
      extras?.apply(book, i, value);
    };
    return p;
  };

  const setList = (book, key, values) => { if (values.length || book[key]?.length) book[key] = values; };
  // A tag the booklog has as "spice-trade" is the same tag as "Spice trade".
  const tagKey = (tag) => fold(tag).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const sets = listSections().filter((s) => s.label && s.label !== READING);
  const loose = lists.filter((l) => !l.group);
  const host = booklogHost();
  const published = host ? count((b) => b.boeken || b.boekenWanted) : 0;

  const makers = [
    setOfLists(t('Reading status'), lists.filter((l) => l.group === READING), false),
    loose.length > 0 && someOf(t('Lists'), loose.map((l) => l.id), {
      name: (id) => listName(listById(id)), has: (b, id, mode) => P.onList(b, faceIn(b), id, mode, { lists }),
      // A list that asks for a note (lent to whom) asks it here too, for every book put on it.
      after: (mode, picked) => mode !== 'remove' && [...picked].map(listById).filter((l) => l?.noteLabel).map((l) => {
        const input = h('input', { value: notes[l.id] || '', autocomplete: 'off', autocapitalize: 'words' });
        input.addEventListener('input', () => { notes[l.id] = input.value.replace(/\s+/g, ' ').trim(); });
        return h('label', { class: 'field bulk-note' }, h('span', { text: show(l.noteLabel) }), input);
      }),
      apply: (book, mode, picked) => P.changeLists(book, faceIn(book), loose.map((l) => l.id), mode, picked, { lists, notes }),
    }),
    ...sets.map((s) => setOfLists(show(s.label), s.members, true)),
    // Whether the paper copy is still here (where the row shows the e-book, its paper copy's); others have none.
    chosen.some((b) => isPaper(b, placeIn(b))) && oneOf(t('This copy'), HAVE, {
      name: (v) => HAVE_NAME[v](), has: (b, v) => isPaper(b, placeIn(b)) && haveOf({ ...placeIn(b), boeken: b.boeken }) === v,
      set: (book, v) => { const e = placeIn(book); if (isPaper(book, e)) setHave(e, v); },
    }),
    oneText(t('Series|one'), 'series', {
      suggest: h('datalist', { id: 'bulkSeries' }, [...seriesMap().keys()].sort().map((value) => h('option', { value }))),
      // Books of one series, selected in the order they are shown, can be numbered in that order.
      extra: (input, cleared) => {
        if (n < 2) return null;
        const box = h('input', { type: 'checkbox' });
        const el = h('label', { class: 'bulk-check' }, box, h('span', { text: t('Number them 1 to {n}, in the order shown', { n }) }));
        const sync = () => { el.hidden = cleared() || !input.value.trim(); if (el.hidden) box.checked = false; };
        input.addEventListener('input', sync);
        sync();
        return {
          el, changed: () => box.checked,
          apply: (book, i, name) => {
            if (!name) Object.assign(book, { seriesNumber: null, seriesLabel: '' });
            else if (box.checked) Object.assign(book, { seriesNumber: i + 1, seriesLabel: '' });
          },
        };
      },
    }),
    someTyped(t('Authors'), {
      present: (b) => peopleOf(b).map((person) => person.name),
      suggest: h('datalist', { id: 'bulkPeople' }, [...new Set(books.flatMap((b) => peopleOf(b).map((person) => person.name)))].sort().map((value) => h('option', { value }))),
      note: (mode) => (mode === 'replace' ? t('Others with a role (translation, voice…) stay.') : ''),
      apply: (book, mode, names) => {
        const named = (person) => names.some((name) => fold(name) === fold(person.name));
        const change = (before) => {
          let people = before.map((person) => ({ ...person }));
          if (mode === 'add') people.push(...names.filter((name) => !people.some((person) => fold(person.name) === fold(name))).map((name) => ({ name, role: '' })));
          else if (mode === 'remove') people = people.filter((person) => !named(person));
          else people = [...names.map((name) => ({ name, role: '' })), ...people.filter((person) => !isWriter(person) && !named(person))];
          return people;
        };
        // The writers are the book's; everyone on an edition changes with them there.
        const writers = change(peopleOf({ author: book.author }));
        if (!writers.length && book.boeken) return;   // a booklog book always has someone
        for (const e of editionsOf(book)) {
          const people = change(peopleOf({ author: book.author, people: e.people }));
          if (people.length > 0 && (people.some((person) => person.role) || Array.isArray(e.people))) e.people = people; else delete e.people;
        }
        book.author = writersIn(writers).join(', ');
      },
    }),
    oneText(t('Publisher'), 'publisher', { get: (b) => faceIn(b).publisher, set: (b, value) => { if (value) faceIn(b).publisher = value; else delete faceIn(b).publisher; W.cameFrom(faceIn(b), 'publisher', W.YOU); } }),
    oneOf(t('Format'), FORMATS, {
      name: formatName, has: (b, format) => formatOf({ ...faceIn(b), boeken: b.boeken }) === format,
      // As in a book's details: an audiobook has a length and no pages, the others pages.
      set: (book, format) => { const e = faceIn(book); e.format = format; if (format === 'audiobook') delete e.pages; else delete e.duration; },
    }),
    oneOf(t('Language'), languageCodes(), { name: languageName, has: (b, code) => faceIn(b).language === code, set: (book, code) => { faceIn(book).language = code; W.cameFrom(faceIn(book), 'language', W.YOU); } }),
    oneOf(t('Reference work'), ['yes', 'no'], {
      name: (v) => (v === 'yes' ? t('Reference work') : t('Not a reference work')),
      has: (b, v) => (v === 'yes' ? b.reference === true : b.reference === false),
      set: (book, v) => { book.reference = v === 'yes'; },
    }),
    categoryNames().length > 0 && someOf(t('Categories'), categoryNames(), {
      name: categoryName,
      has: (b, c) => (b.categories || []).includes(c),
      apply: (book, mode, picked) => {
        const now = book.categories || [];
        setList(book, 'categories', mode === 'add' ? [...new Set([...now, ...picked])] : mode === 'remove' ? now.filter((c) => !picked.has(c)) : [...picked]);
        W.cameFrom(book, 'categories', W.YOU, 'workFrom');
      },
    }),
    someTyped(t('Tags'), {
      present: (b) => (b.tags || []).map(tagName),
      suggest: h('datalist', { id: 'bulkTags' }, tagNames().map((value) => h('option', { value }))),
      apply: (book, mode, typed) => {
        const tags = tagsOf(typed);
        const now = book.tags || [], keys = new Set(tags.map(tagKey));
        setList(book, 'tags', mode === 'add' ? [...now, ...tags.filter((tag) => !now.some((x) => tagKey(x) === tagKey(tag)))]
          : mode === 'remove' ? now.filter((x) => !keys.has(tagKey(x))) : tags);
      },
    }),
  ].filter(Boolean);
  const notes = {};

  const parts = [];
  const mount = (i) => {
    const p = makers[i]();
    p.reset.addEventListener('click', () => { const fresh = mount(i); p.el.replaceWith(fresh.el); parts[i] = fresh; refresh(); });
    return p;
  };
  makers.forEach((make, i) => { parts[i] = mount(i); });

  const apply = h('button', { class: 'btn btn-primary', type: 'submit' });
  function refresh() {
    let any = false;
    for (const p of parts) { const changed = p.changed(); p.el.classList.toggle('changed', changed); any ||= changed; }
    apply.disabled = !any;
  }
  fill(apply, icon('check'), t('Change {books}', { books: plural(n, 'book') }));

  const titles = chosen.slice(0, 3).map(displayTitle).join(', ');
  const visible = new Set(shown.rows.filter(isPicked).map((b) => b.id)), away = chosen.filter((b) => !visible.has(b.id));
  const form = h('form', {
    class: 'bulk', novalidate: true, onsubmit: submit,
    // Every control redraws itself first; then the parts say whether they change anything.
    onclick: () => refresh(), oninput: () => refresh(),
  },
    sheetHead(t('Edit {books}', { books: plural(n, 'book') }), n > 3 ? t('{titles} and {n} more', { titles, n: n - 3 }) : titles),
    already.length > 0 && h('p', { class: 'sheet-note bulk-lost', text: leftAlone(already) }),
    // Selected, but searched or filtered out of sight: the last place to notice them.
    away.length > 0 && h('p', { class: 'sheet-note bulk-away', text: t('Not in the view now: {titles}', {
      titles: away.length > 5 ? t('{titles} and {n} more', { titles: away.slice(0, 5).map(displayTitle).join(', '), n: statNumber(away.length - 5) }) : away.map(displayTitle).join(', '),
    }) }),
    published > 0 && h('p', { class: 'sheet-note bulk-booklog', text: published === n
      ? t('These are on {host}: what changes is published there within a few minutes.', { host })
      : t('{n} of these are on {host}: what changes is published there within a few minutes.', { n: published, host }) }),
    parts.map((p) => p.el),
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => sheet.close() }),
      apply));
  refresh();

  async function submit(e) {
    e.preventDefault();
    const active = parts.filter((p) => p.changed());
    if (!active.length) return;
    // Another tab or a sync may have taken a copy away while the sheet was open.
    const { there, lost } = P.stillThere(picks, books);
    const before = new Map(there.map((b) => [b, structuredClone(b)]));
    there.forEach((book, i) => { for (const p of active) p.apply(book, i); });
    const changed = there.filter((b) => JSON.stringify(b) !== JSON.stringify(before.get(b)));
    const unwanted = changed.length ? await saveBooks(changed) : 0;
    const said = [changed.length ? t('{books} changed', { books: plural(changed.length, 'book') }) : there.length > 0 && t('Nothing to change: they already were like that.'),
      unwanted > 0 && t('{n} won’t be added to {host}: no reading status.', { n: unwanted, host }), leftAlone(lost)].filter(Boolean).join(' · ');
    // Done: the sheet closes, and so does selecting.
    const undo = changed.length > 0 && keepMany(changed, before);
    closeLayersThen(() => toast(said, undo ? { action: t('Undo'), ms: 8000, onAction: undo } : lost.length ? { ms: 8000 } : {}));
  }

  sheet.open(form);
}

/**
 * Straightening the photographed covers of the books selected, all at once. Each photo is
 * looked at for the book's edges (corners.js), one after the other, and the cover it would make
 * is shown: ticked where all four edges were clearly found, unticked where it is a guess, and
 * left as it is where nothing was found. A tap ticks or unticks one. Straighten does to the
 * ticked ones what Straighten in the cover does to one; Undo puts them all back. Any left out
 * can still be straightened one by one, from their cover.
 */
function openStraightenCovers(chosen) {
  // Every photographed edition of each book: a book scanned twice has two photos to straighten.
  const items = chosen.flatMap((book) => photoEditions(book).map((ed) => ({ book, ed, state: 'looking', on: false })));
  let busy = false;
  const apply = h('button', { class: 'btn btn-primary', type: 'button', disabled: true, onclick: submit });
  const note = h('p', { class: 'sheet-note' });
  const said = {
    looking: () => t('Looking…'),
    guess: () => t('Not sure: check it'),
    none: () => t('Edges not found'),
    failed: () => t('That picture couldn’t be opened'),
  };

  for (const it of items) {
    const small = it.ed.cover ? abs(it.ed.cover) : it.ed.thumb;
    it.box = h('span', { class: 'straighten-picture' }, h('img', { class: 'straighten-photo', alt: '', src: small }));
    it.say = h('span', { class: 'straighten-say' });
    it.el = h('button', {
      class: 'straighten-tile', type: 'button', 'aria-pressed': 'false', 'aria-label': displayTitle(it.book), title: displayTitle(it.book),
      onclick: () => { it.on = !it.on; draw(it); refresh(); },
    }, it.box, h('span', { class: 'straighten-title', text: displayTitle(it.book) }), it.say);
    draw(it);
  }
  const grid = h('div', { class: 'straighten-grid' }, items.map((it) => it.el));

  function draw(it) {
    it.el.setAttribute('aria-pressed', String(it.on));
    it.el.disabled = busy || !it.quad;
    it.el.dataset.state = it.state;
    it.say.textContent = said[it.state]?.() || '';
  }
  function refresh() {
    const n = items.filter((it) => it.on).length;
    const left = items.filter((it) => it.state === 'looking').length;
    apply.disabled = busy || !n;
    if (!busy) fill(apply, icon('crop'), t('Straighten {covers}', { covers: plural(n, 'cover') }));
    note.textContent = left
      ? t('Looking for the edges of the books: {n} to go.', { n: left })
      : t('Ticked where the edges were found. Tap a cover to tick or untick it; the others stay as they are.');
  }

  const titles = chosen.slice(0, 3).map(displayTitle).join(', ');
  const body = h('div', { class: 'straighten' },
    sheetHead(t('Straighten covers'), chosen.length > 3 ? t('{titles} and {n} more', { titles, n: statNumber(chosen.length - 3) }) : titles),
    note, grid,
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => sheet.close() }),
      apply));
  refresh();
  sheet.open(body);

  const pause = () => new Promise((resolve) => setTimeout(resolve));   // let the page draw between photos
  (async () => {
    for (const it of items) {
      if (!grid.isConnected) return;   // closed meanwhile
      try {
        it.source = storedPicture(it.ed);   // kept with the result: it can be straightened again from the whole photo
        const res = await fetch(abs(it.source));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        it.blob = await res.blob();
        const bitmap = await createImageBitmap(it.blob);
        it.size = [bitmap.width, bitmap.height];
        const found = bookIn(bitmap);
        if (found) {
          it.quad = found.quad;
          const preview = straighten(bitmap, found.quad, 360);
          preview.className = 'straighten-result';
          it.box.replaceChildren(preview);
          it.state = found.sure ? 'sure' : 'guess';
          it.on = found.sure;
        } else it.state = 'none';
        bitmap.close?.();
      } catch (err) {
        console.warn('Folio: could not look at the cover of', displayTitle(it.book), err);
        it.state = 'failed';
      }
      draw(it);
      refresh();
      await pause();
    }
  })();

  async function submit() {
    const picked = items.filter((it) => it.on && it.quad && it.blob);
    if (!picked.length || busy) return;
    busy = true;
    items.forEach(draw);
    refresh();
    const done = [];
    for (const [i, it] of picked.entries()) {
      if (!grid.isConnected) return;   // closed while straightening: nothing changes
      fill(apply, t('Straightening {i} of {n}…', { i: i + 1, n: picked.length }));
      try {
        const bitmap = await createImageBitmap(it.blob);
        const out = straighten(bitmap, it.quad);
        bitmap.close?.();
        it.picture = await pictureOf(out, out.width, out.height);
        Object.assign(it.picture, { original: it.source, crop: toCrop(it.quad, ...it.size) });
        done.push(it);
      } catch (err) {
        console.warn('Folio: could not straighten the cover of', displayTitle(it.book), err);
      }
      await pause();
    }
    if (!grid.isConnected || !done.length) return;
    const keys = ['cover', 'thumb', 'coverRatio', 'coverSource', 'coverFull', 'coverPhoto', 'coverOriginal', 'coverCrop'];
    const before = done.map((it) => [it.ed, Object.fromEntries(keys.map((key) => [key, it.ed[key]]))]);
    for (const it of done) Object.assign(it.ed, coverFields({ picture: it.picture }));
    const changed = [...new Set(done.map((it) => it.book))];
    await saveBooks(changed);
    // The server keeps each one large and small, one after the other; the books show the small copies meanwhile.
    (async () => { for (const it of done) await keepCover(it.ed, { picture: it.picture }, it.book); })();
    closeLayersThen(() => toast(t('{covers} straightened', { covers: plural(done.length, 'cover') }), {
      action: t('Undo'), ms: 8000,
      onAction: async () => {
        for (const [ed, was] of before) Object.assign(ed, was);
        await saveBooks(changed);
      },
    }));
  }
}

/** What the catalogues say a book is about: Open Library's subjects of the edition and of the work, and Google Books' categories. */
async function catalogueSubjects(book) {
  const isbn = editionsOf(book).map((e) => e.isbn).find((x) => /^97[89]\d{10}$/.test(x || ''));
  const strings = (list) => (Array.isArray(list) ? list.filter((s) => typeof s === 'string') : []);
  const subjects = [];
  let olid = isOlid(book.olid) ? book.olid : '';
  if (isbn) {
    let google = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent('isbn:' + isbn)}&maxResults=1&fields=${encodeURIComponent('items(volumeInfo(categories))')}`;
    if (settings.googleKey) google += `&key=${encodeURIComponent(settings.googleKey)}`;
    const [edition, volumes] = await Promise.all([
      getJSON(`https://openlibrary.org/isbn/${isbn}.json`, 6000).catch(() => null),
      getJSON(google, 6000).catch(() => null)]);
    subjects.push(...strings(edition?.subjects), ...strings(volumes?.items?.[0]?.volumeInfo?.categories));
    const work = String(edition?.works?.[0]?.key || '').split('/').pop();
    if (!olid && isOlid(work)) olid = work;
  }
  if (olid) subjects.push(...strings((await getJSON(`https://openlibrary.org/works/${olid}.json`, 6000).catch(() => null))?.subjects));
  return subjects;
}

/**
 * Categories for the books selected, all at once. Each book is looked up, the
 * surest way first, and what it would get is shown:
 *   1. the shelf itself: the categories of its series, or the ones its writer's other books
 *      agree on (as a scan gets them). Ticked.
 *   2. the assistant, with an account and where the server has one, twenty books at a time.
 *      Ticked when it knows the book.
 *   3. the shelf again, less strictly (two other books by the writer, most of them the same).
 *   4. what the catalogues say the book is about (terms.js reads their subjects).
 * The last two are guesses and come unticked, as does a book the assistant doesn't know. A tap
 * ticks or unticks a book; the ticked ones get their categories, and Undo takes them back.
 * A book that has categories already is shown with them, never ticked by itself, and keeps them
 * unless you tick it (its proposal then replaces them); one whose proposal is what it has says so.
 * Nothing here needs an account: without one, the shelf and the catalogues are asked.
 */
function openProposeCategories(chosen) {
  const allowed = categoryNames();
  const items = chosen.map((book) => ({ book, state: 'looking', from: '', on: false, categories: null, had: book.categories?.length ? [...book.categories] : null }));
  const same = (a, b) => [...(a || [])].sort().join(' ') === [...(b || [])].sort().join(' ');
  let busy = false, unanswered = false;
  const apply = h('button', { class: 'btn btn-primary', type: 'button', disabled: true, onclick: submit });
  const note = h('p', { class: 'sheet-note' });
  const said = (it) => {
    if (it.state === 'looking') return t('Looking…');
    if (it.state === 'none') return t('Nothing found');
    if (it.state === 'same') return t('As it is now');
    if (it.from === 'shelf') return it.state === 'sure' ? t('Going by your other books') : t('Going by your other books, but not sure: check it');
    if (it.from === 'assistant') return it.state === 'sure' ? t('Going by the assistant') : t('The assistant doesn’t know this book: check it');
    return t('Going by the catalogue’s subjects: check it');
  };

  for (const it of items) {
    const b = look(it.book);
    it.box = h('input', { type: 'checkbox', disabled: true, onchange: () => { it.on = it.box.checked; refresh(); } });
    it.tags = h('div', { class: 'book-tags' });
    it.say = h('div', { class: 'book-meta propose-say' });
    it.now = it.had && h('div', { class: 'book-meta propose-now', text: t('Now: {categories}', { categories: it.had.map(categoryName).join(', ') }) });
    it.el = h('label', { class: 'proposal' },
      it.box, coverEl(b),
      h('div', { class: 'book-text' },
        h('div', { class: 'book-title', text: displayTitle(b) }),
        (b.author || seriesLine(b)) && h('div', { class: 'book-author', text: [b.author, seriesLine(b)].filter(Boolean).join(' · ') }),
        it.now, it.tags, it.say));
    draw(it);
  }
  const list = h('div', { class: 'proposals' }, items.map((it) => it.el));

  function draw(it) {
    it.box.checked = it.on;
    it.box.disabled = busy || !it.categories || it.state === 'same';
    it.el.dataset.state = it.state;
    fill(it.tags, ...(it.categories || []).map((slug) => h('span', { class: 'tag', text: categoryName(slug) })));
    it.say.textContent = said(it);
  }
  function refresh() {
    const n = items.filter((it) => it.on).length;
    const left = items.filter((it) => it.state === 'looking').length;
    apply.disabled = busy || !n;
    fill(apply, icon('check'), t('Categorise {books}', { books: plural(n, 'book') }));
    note.textContent = left
      ? t('Looking up what kind of books these are: {n} to go.', { n: left })
      : [t('Ticked where it is clear. Tap a book to tick or untick it; the others stay as they are.'),
        unanswered && t('The assistant didn’t answer, so these go by your shelf and the catalogues.')].filter(Boolean).join(' ');
  }
  function found(it, categories, from, sure) {
    // A book with categories already keeps them unless you tick it.
    if (it.had && same(categories, it.had)) Object.assign(it, { categories, from, state: 'same', on: false });
    else Object.assign(it, { categories, from, state: sure ? 'sure' : 'guess', on: sure && !it.had });
    draw(it);
  }

  const titles = chosen.slice(0, 3).map(displayTitle).join(', ');
  const body = h('div', { class: 'propose' },
    sheetHead(t('Propose categories'), chosen.length > 3 ? t('{titles} and {n} more', { titles, n: statNumber(chosen.length - 3) }) : titles),
    note, list,
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => sheet.close() }),
      apply));
  refresh();
  sheet.open(body);

  const pause = () => new Promise((resolve) => setTimeout(resolve));   // let the page draw in between
  (async () => {
    // 1. The shelf itself, where it is clear.
    let rest = [];
    for (const it of items) {
      const like = W.categoriesLike(it.book, books);
      if (like) found(it, like, 'shelf', true); else rest.push(it);
    }
    refresh();
    await pause();
    // 2. The assistant, a batch at a time; when it doesn't answer, the rest goes on without it.
    if (rest.length && canTranslate()) {
      const asked = rest;
      rest = [];
      for (let i = 0; i < asked.length; i += 20) {
        if (!list.isConnected) return;   // closed meanwhile
        const batch = asked.slice(i, i + 20);
        let got = null;
        if (!unanswered) {
          try {
            got = (await api('categories', { books: batch.map(({ book }) => {
              const b = look(book);
              return { id: book.id, title: b.title || '', author: b.author || '', series: b.series || '', year: yearOf(b.date), language: b.language || '' };
            }) })).books;
          } catch (err) {
            console.warn('Folio: the assistant gave no categories', err);
            unanswered = true;
          }
        }
        for (const it of batch) {
          const answer = got?.[it.book.id];
          const categories = (answer?.categories || []).filter((slug) => allowed.includes(slug)).slice(0, 2);
          if (categories.length) found(it, categories, 'assistant', answer.known === true); else rest.push(it);
        }
        refresh();
      }
    }
    // 3. The shelf, less strictly; 4. the catalogues' subjects. Guesses, both.
    for (const it of rest) {
      if (!list.isConnected) return;
      let categories = W.categoriesLike(it.book, books, { least: 2, share: 0.6 }), from = 'shelf';
      if (!categories && navigator.onLine !== false) {
        categories = T.categoriesFromSubjects(await catalogueSubjects(it.book).catch(() => []), allowed);
        from = 'catalogue';
      }
      if (categories?.length) found(it, categories, from, false);
      else { it.state = 'none'; draw(it); }
      refresh();
      await pause();
    }
  })();

  async function submit() {
    // Only books that are still there and still have what they had: one changed meanwhile keeps that.
    const picked = items.filter((it) => it.on && it.categories?.length && books.includes(it.book) && same(it.book.categories, it.had));
    if (!picked.length || busy) return;
    busy = true;
    items.forEach(draw);
    refresh();
    const changed = picked.map((it) => it.book);
    const before = new Map(changed.map((b) => [b, structuredClone(b)]));
    for (const it of picked) {
      it.book.categories = [...it.categories];
      W.cameFrom(it.book, 'categories', it.from, 'workFrom');
    }
    await saveBooks(changed);
    const undo = keepMany(changed, before);
    closeLayersThen(() => toast(t('{books} categorised', { books: plural(changed.length, 'book') }), { action: t('Undo'), ms: 8000, onAction: undo }));
  }
}

/* ───────────────────────── Book form ───────────────────────── */

/**
 * Chips for choosing lists, editing the {listId: {at, note}} map `on` in place. Either-or
 * groups behave like radio buttons that can also be switched off.
 */
function listPicker(on, { notes = true, only = null } = {}) {
  const box = h('div', { class: 'list-picker' });
  const sections = () => listSections().map((s) => ({ ...s, members: s.members.filter((l) => !only || only(l)) })).filter((s) => s.members.length);
  const chip = (l) => h('button', {
    class: 'chip', type: 'button', text: listName(l), 'aria-pressed': String(!!on[l.id]),
    onclick: () => { if (on[l.id]) delete on[l.id]; else place(on, l.id); draw(); },
  });
  const noteField = (l) => {
    const input = h('input', { value: on[l.id].note || '', autocomplete: 'off', autocapitalize: 'words' });
    input.addEventListener('input', () => { on[l.id].note = input.value; });
    return h('label', { class: 'field' }, h('span', { text: show(l.noteLabel) }), input);
  };
  function draw() {
    box.replaceChildren(
      ...sections().map((section) => h('div', { class: 'pick-row' },
        section.label && h('span', { class: 'pick-label', text: show(section.label) }),
        h('div', { class: 'chips' }, section.members.map(chip)))),
      ...(notes ? lists.filter((l) => on[l.id] && l.noteLabel && (!only || only(l))).map(noteField) : []));
  }
  draw();
  return box;
}

/* ───────────────────────── The cover: seen large, and changed ─────────────────────────

   Tapping a cover (on a book's page, or in a form) opens it large, at the best size there is,
   and everything to replace it with is right there: the covers the catalogues have of its
   editions, a photo, a picture from the device or the clipboard, or a search on the web. A
   photo can be straightened: drag the four corners onto the book's. What is chosen becomes
   the cover as two things, a small copy that travels inside the book (`thumb`) or the
   catalogue's address (`cover`), and a large one the server keeps (`coverFull`), which is
   also what goes to the booklog. */

/**
 * A picture as a cover. → {thumb, ratio, large}: a small copy that travels inside the book (so
 * it shows at once, offline too), its proportions, and a larger one for the server to keep.
 * `source` is anything a canvas can draw, `width` × `height` its size.
 */
async function pictureOf(source, width, height) {
  const draw = (maxSide) => {
    const k = Math.min(1, maxSide / Math.max(width, height));
    const canvas = h('canvas', { width: Math.round(width * k), height: Math.round(height * k) });
    canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  return {
    thumb: draw(300).toDataURL('image/jpeg', 0.72),
    ratio: Number((width / height).toFixed(3)),
    large: await new Promise((resolve) => draw(1600).toBlob(resolve, 'image/jpeg', 0.9)),
  };
}

/** Reads a pasted, dropped or chosen picture (a File or Blob). → pictureOf's answer, or null if it isn't a picture. */
async function readCover(file) {
  let bitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { return null; }
  const picture = await pictureOf(bitmap, bitmap.width, bitmap.height);
  bitmap.close?.();
  return picture;
}

/** A catalogue cover's address at its largest. */
function largeCover(url) {
  try {
    const u = new URL(url, document.baseURI);
    if (u.hostname === 'covers.openlibrary.org') return u.href.replace(/-[SM]\.jpg/, '-L.jpg');
    if (/^books\.google(usercontent)?\.com$/.test(u.hostname) && !u.searchParams.has('fife')) u.searchParams.set('fife', 'w1200');
    return u.href;
  } catch { return url || ''; }
}

/** The largest picture there is of a cover: the one you supplied, the booklog's own, or the catalogue's large size. */
function fullCover(subject) {
  if (subject.coverFull) return abs(subject.coverFull);
  if (subject.coverSource) return largeCover(subject.coverSource);
  if (/^https:/.test(subject.cover || '')) return largeCover(subject.cover);
  return subject.cover ? abs(subject.cover) : subject.thumb || '';
}

/** Is the cover a picture of your own (one a canvas may read, to straighten it)? */
const ownCover = (subject) => !!(subject.coverFull || (!subject.cover && subject.thumb) || String(subject.cover || '').startsWith('covers/own/'));

/* A straightened cover keeps the photo it was made from (`coverOriginal`, as that photo was
   stored: the server's large copy, or the small one in the book) and the frame it was made with
   (`coverCrop`: the four corners as fractions of the photo's width and height). Straighten then
   starts again from the whole photo, with that frame, so a frame too tight can be put right. */

/** The picture a cover of your own is, as it is stored. */
const storedPicture = (s) => s.coverFull || (String(s.cover || '').startsWith('covers/own/') ? s.cover : '') || (!s.cover ? s.thumb || '' : '');
const toCrop = (quad, w, h) => quad.map(([x, y]) => [Math.round((x / w) * 1e4) / 1e4, Math.round((y / h) * 1e4) / 1e4]);
const fromCrop = (crop, w, h) => (Array.isArray(crop) && crop.length === 4 ? crop.map(([x, y]) => [x * w, y * h]) : null);

/** A cover large, only to look at (a public library): a lightbox, the cover in the middle of the
    darkened page, as large as fits. The large copy the server keeps, the small one while it
    comes. A click anywhere (on the cover too), Escape or Back closes it. */
function openCoverLarge(subject, title) {
  const small = subject.cover ? abs(subject.cover) : subject.thumb || '';
  const large = fullCover(subject);
  const picture = h('img', { class: 'lightbox-picture', alt: title ? t('Cover of {title}', { title }) : t('Cover'), src: small || large });
  if (large && large !== small) {
    const full = new Image();
    full.onload = () => { if (full.naturalWidth > 8) picture.src = large; };
    full.src = large;
  }
  const box = h('div', { class: 'lightbox', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || t('Cover'), tabindex: '-1', onclick: () => closeLayer() }, picture);
  document.body.append(box);
  coverRoom = box;   // what is on top: Escape closes it (there is no Cancel in it), the page under it keeps its keys to itself
  requestAnimationFrame(() => { box.classList.add('open'); box.focus({ preventScroll: true }); });
  openLayer(() => {
    if (coverRoom === box) coverRoom = null;
    box.classList.remove('open');
    setTimeout(() => box.remove(), 200);
  });
}

/** What a chosen cover makes of a book (or an edition): {picture} is one of your own, {url, ratio} a catalogue's. */
function coverFields(choice) {
  return choice.picture
    ? { thumb: choice.picture.thumb, cover: '', coverRatio: choice.picture.ratio, coverSource: '', coverFull: '', coverPhoto: '', coverOriginal: choice.picture.original || '', coverCrop: choice.picture.crop || '' }
    : { cover: choice.url, coverSource: choice.url, coverRatio: choice.ratio || null, thumb: '', coverFull: '', coverPhoto: '', coverOriginal: '', coverCrop: '' };
}

/**
 * Hands the chosen cover to the server, which keeps it large and small; the book (or edition,
 * `target`) then points at the server's copies. A picture is sent; a catalogue cover, the
 * server fetches itself. Without an account or a connection the book keeps what it has (the
 * small copy, or the catalogue's address), and the server takes it from there on a later sync.
 */
async function keepCover(target, choice, book) {
  if (!sync.user || navigator.onLine === false) return;
  const still = () => books.includes(book) && (choice.picture ? target.thumb === choice.picture.thumb : target.coverSource === choice.url || target.cover === choice.url);
  try {
    if (!csrfToken()) await fetch(abs('api/session'), { credentials: 'same-origin', cache: 'no-store' });
    const sent = choice.picture
      ? { headers: { 'Content-Type': 'image/jpeg' }, body: choice.picture.large }
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: choice.url }) };
    if (choice.picture && !choice.picture.large) return;
    const res = await fetch(abs('api/cover'), {
      method: 'POST', credentials: 'same-origin', cache: 'no-store', body: sent.body,
      headers: { ...sent.headers, 'X-CSRFToken': csrfToken() },
    });
    if (!res.ok || !still()) return;   // or the cover was changed again meanwhile
    const kept = await res.json();
    Object.assign(target, { cover: kept.cover, coverFull: kept.coverFull, coverRatio: kept.coverRatio, ...(kept.coverSource && { coverSource: kept.coverSource }) });
    delete target.thumb;   // the server keeps it as a file now: no copy inside the book (the server drops one too)
    await saveBook(book);
  } catch (err) {
    console.warn('Cover not kept', err);
  }
}
const uploadCover = (target, picture, book) => keepCover(target, { picture }, book);

/**
 * The covers the catalogues have of a book: of its ISBN first, then of its other editions, by
 * title and author. → [{url, small}]: `url` is what the book keeps, `small` what is shown here.
 */
async function coverCandidates({ isbn, title, author }) {
  const who = String(author || '').split(',')[0].trim();
  const google = (q, max) => getJSON(googleUrl(q, max), 6000)
    .then((d) => (d.items || []).map((v) => v.volumeInfo?.imageLinks?.thumbnail).filter(Boolean)
      .map((u) => u.replace(/^http:/, 'https:').replace('&edge=curl', '')))
    .catch(() => []);
  const library = title
    ? getJSON(`https://openlibrary.org/search.json?title=${encodeURIComponent(title)}${who ? `&author=${encodeURIComponent(who)}` : ''}&limit=10&fields=cover_i`, 6000)
      .then((d) => (d.docs || []).filter((doc) => doc.cover_i).map((doc) => `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`))
      .catch(() => [])
    : [];
  // Amazon's picture by ISBN-10 (a book's ASIN): an unknown one is a 1 × 1 GIF, which the cover page drops.
  const amazon = G.toIsbn10(isbn) ? [`https://images-na.ssl-images-amazon.com/images/P/${G.toIsbn10(isbn)}.01._SCLZZZZZZZ_.jpg`] : [];
  const lists = await Promise.all([
    isbn ? [`https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`] : [],
    amazon,
    isbn ? google('isbn:' + isbn, 2) : [],
    title ? google(`intitle:${title}${who ? ` inauthor:${who}` : ''}`, 20) : [],
    library,
  ]);
  return [...new Set(lists.flat())].slice(0, 18).map((url) => ({ url, small: url }));
}

/* Straightening a photo: the four corners of the book, dragged into place on the picture, are
   pulled out into a rectangle (a perspective transform), as a scanner app does. */

/** The 3×3 transform (as 8 numbers) taking (u, v) in the w × h rectangle to the quadrilateral `quad` ([[x, y] × 4], clockwise from top left). */
function homography(w, h, quad) {
  const from = [[0, 0], [w, 0], [w, h], [0, h]];
  const a = [], b = [];
  from.forEach(([u, v], i) => {
    const [x, y] = quad[i];
    a.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
    a.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
  });
  // Gaussian elimination with partial pivoting.
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    [a[c], a[p]] = [a[p], a[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < 8; r++) {
      const f = a[r][c] / a[c][c];
      for (let k = c; k < 8; k++) a[r][k] -= f * a[c][k];
      b[r] -= f * b[c];
    }
  }
  const m = new Array(8).fill(0);
  for (let r = 7; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < 8; k++) s -= a[r][k] * m[k];
    m[r] = s / a[r][r];
  }
  return m;
}

/** Where the book is in a photo (an ImageBitmap): corners.js's {quad, sure} in the photo's pixels, or null. */
function bookIn(bitmap) {
  try {
    // The lines are looked for in a copy 360 pixels high; twice that is plenty to make it from.
    const k = Math.min(1, 720 / Math.max(bitmap.width, bitmap.height));
    const canvas = h('canvas', { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const found = findCover(ctx.getImageData(0, 0, canvas.width, canvas.height));
    return found && { ...found, quad: found.quad.map(([x, y]) => [x / k, y / k]) };
  } catch (err) {
    console.warn('Folio: could not look for the book in the photo', err);
    return null;
  }
}

/** The part of `bitmap` inside `quad` (in its pixels), as an upright rectangle on a canvas of at most `largest` pixels on its longest side. */
function straighten(bitmap, quad, largest = 1600) {
  // The book's own shape, undoing the slant it was photographed at; as many pixels as its longest side had.
  const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const ratio = coverRatio(quad, bitmap.width, bitmap.height);
  let hgt = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]), dist(quad[0], quad[1]) / ratio, dist(quad[3], quad[2]) / ratio);
  let w = hgt * ratio;
  const k = Math.min(1, largest / Math.max(w, hgt));
  w = Math.max(1, Math.round(w * k)); hgt = Math.max(1, Math.round(hgt * k));
  const src = h('canvas', { width: bitmap.width, height: bitmap.height });
  const sctx = src.getContext('2d', { willReadFrequently: true });
  sctx.drawImage(bitmap, 0, 0);
  const sw = src.width, sh = src.height, sp = sctx.getImageData(0, 0, sw, sh).data;
  const out = h('canvas', { width: w, height: hgt });
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, hgt), op = img.data;
  const [a, b, c, d, e, f, g, hh] = homography(w, hgt, quad);
  for (let v = 0; v < hgt; v++) {
    for (let u = 0; u < w; u++) {
      const z = g * u + hh * v + 1;
      const x = Math.min(sw - 1.001, Math.max(0, (a * u + b * v + c) / z));
      const y = Math.min(sh - 1.001, Math.max(0, (d * u + e * v + f) / z));
      const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      const o = (v * w + u) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = sp[i00 + ch] + (sp[i10 + ch] - sp[i00 + ch]) * fx;
        const bottom = sp[i01 + ch] + (sp[i11 + ch] - sp[i01 + ch]) * fx;
        op[o + ch] = top + (bottom - top) * fy;
      }
      op[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

let coverRoom = null;   // the cover, open large: while it is, pasting a picture is for it

/**
 * The cover, large, with what to replace it with.
 *  subject   () → what has the cover now (a book, an edition, or the choice not yet saved)
 *  query     {isbn, title, author}: what to look for in the catalogues
 *  onChoose  (choice) → called with {picture} or {url, ratio} when a new cover is used
 *  queue     going through copies without a cover (openCoverQueue): {at, total, about, onSkip, onNone}
 */
function openCoverRoom({ subject, query, onChoose, queue = null }) {
  const current = subject();
  let choice = null;          // what is shown, when it isn't the current cover
  let shownOwn = ownCover(current);
  const picture = h('img', { class: 'room-picture', alt: '' });
  const stage = h('div', { class: 'room-stage', onclick: (e) => { if (e.target === picture) stage.classList.toggle('zoomed'); } }, picture);
  const caption = h('p', { class: 'room-caption' });
  const strip = h('div', { class: 'room-strip' });
  const stripNote = h('p', { class: 'room-note', text: t('Looking in the catalogues…') });
  const use = h('button', { class: 'btn btn-primary', type: 'button', disabled: true, onclick: () => { if (choice) { const c = choice; close(); onChoose(c); } } }, icon('check'), t('Use this cover'));
  const straightenBtn = h('button', { class: 'room-tool', type: 'button', onclick: () => startStraighten() }, icon('crop'), h('span', { text: t('Straighten') }));
  const tools = h('div', { class: 'room-tools' });
  const footer = h('div', { class: 'room-actions' });

  /** Show `large` (with `small` while it loads) and say how big it is. */
  function show(large, small) {
    stage.classList.remove('zoomed');
    straightenBtn.hidden = !shownOwn || !(large || small);
    caption.textContent = '';
    if (!large && !small) {
      stage.replaceChildren(h('div', { class: 'room-empty' }, coverEl(current, true)));
      caption.textContent = t('No cover yet');
      return;
    }
    if (picture.parentNode !== stage) stage.replaceChildren(picture);
    picture.src = small || large;
    if (large && large !== small) {
      const full = new Image();
      full.onload = () => { if (picture.dataset.want === large && full.naturalWidth > 8) picture.src = large; };
      full.src = large;
    }
    picture.dataset.want = large || small;
  }
  picture.addEventListener('load', () => { caption.textContent = `${picture.naturalWidth} × ${picture.naturalHeight}`; });

  function choose(next, large, small) {
    choice = next;
    shownOwn = !!next.picture;
    for (const tile of strip.children) tile.classList.toggle('on', !!next.url && tile.dataset.url === next.url);
    show(large, small);
    use.disabled = false;
  }
  const choosePicture = (pic) => { choose({ picture: pic }, URL.createObjectURL(pic.large), pic.thumb); };
  async function pick(file, straightenFirst) {
    const pic = file && await readCover(file);
    if (!pic) { toast(t('That picture couldn’t be opened')); return; }
    choosePicture(pic);
    if (straightenFirst) startStraighten();
  }

  // What is said under the covers there are: the catalogues are asked, or have (or show) no others.
  let answered = false;
  const sayOthers = () => {
    stripNote.hidden = !!strip.querySelector('.room-tile:not(.room-now)');
    stripNote.textContent = answered ? t('The catalogues have no other covers of it.') : t('Looking in the catalogues…');
  };
  const gone = (el) => { el.remove(); sayOthers(); };

  // The current cover first, then what the catalogues have.
  const tile = (src, url, onPick, label) => {
    const img = h('img', { alt: '', loading: 'lazy' });
    const el = h('button', { class: 'room-tile', type: 'button', 'aria-label': label, title: label, onclick: onPick }, img);
    el.dataset.url = url;
    img.addEventListener('load', () => { if (img.naturalWidth < 8) gone(el); else el.style.setProperty('--r', (img.naturalWidth / img.naturalHeight).toFixed(3)); });
    img.addEventListener('error', () => gone(el));
    img.src = src;
    return el;
  };
  const currentSmall = current.cover || current.thumb;
  if (currentSmall) {
    const el = tile(currentSmall, '', () => {
      choice = null; use.disabled = true; shownOwn = ownCover(current);
      for (const other of strip.children) other.classList.toggle('on', other === el);
      show(fullCover(current), currentSmall);
    }, t('The cover now'));
    el.classList.add('on', 'room-now');
    strip.append(el);
  }
  const have = new Set([current.cover, current.coverSource].filter(Boolean));
  coverCandidates(query).then((found) => {
    if (!coverRoom) return;
    const fresh = found.filter((c) => !have.has(c.url));
    answered = true;
    for (const c of fresh) {
      const el = tile(c.small, c.url, () => {
        const img = el.querySelector('img');
        choose({ url: c.url, ratio: img.naturalWidth ? Number((img.naturalWidth / img.naturalHeight).toFixed(3)) : null }, largeCover(c.url), c.small);
      }, t('Another cover'));
      strip.append(el);
    }
    sayOthers();
  });

  // Other ways to a cover: a photo, a picture, the clipboard, the web.
  const camera = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; pick(f, true); } });
  const chooser = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; pick(f, false); } });
  const q = [query.title, String(query.author || '').split(',')[0]].filter(Boolean).join(' ');
  fill(tools,
    h('button', { class: 'room-tool', type: 'button', onclick: () => camera.click() }, icon('camera'), h('span', { text: t('Take a photo') })),
    h('button', { class: 'room-tool', type: 'button', onclick: () => chooser.click() }, icon('image'), h('span', { text: t('Choose a picture') })),
    navigator.clipboard?.read && h('button', {
      class: 'room-tool', type: 'button',
      onclick: async () => {
        try {
          for (const item of await navigator.clipboard.read()) {
            const type = item.types.find((kind) => kind.startsWith('image/'));
            if (type) { pick(await item.getType(type)); return; }
          }
          toast(t('There is no picture on the clipboard'));
        } catch { toast(t('Couldn’t reach the clipboard')); }
      },
    }, icon('copy'), h('span', { text: t('Paste') })),
    q && h('a', { class: 'room-tool', target: '_blank', rel: 'noopener', href: `https://www.google.com/search?tbm=isch&tbs=isz:l&q=${encodeURIComponent(q)}` },
      icon('search'), h('span', { text: t('Search the web') })),
    straightenBtn,
    camera, chooser);

  // In the queue: Skip to the next copy, or use the cover chosen (and on to the next); closing ends the queue.
  const normalFooter = () => fill(footer, queue
    ? h('button', { class: 'btn btn-outline', type: 'button', text: t('Skip'), onclick: () => { close(); queue.onSkip(); } })
    : h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: close }), use);

  /* Straightening: the picture with a frame of four corners to drag onto the book's. */
  async function startStraighten() {
    // What is shown: a picture just chosen, or the cover now. Straightened before, it is the whole
    // photo it came from that is straightened again. What is straightened is remembered with the
    // result when it is stored somewhere (a photo just taken isn't, yet).
    const fresh = choice?.picture;
    const before = fresh ? { original: fresh.original, crop: fresh.crop } : { original: current.coverOriginal, crop: current.coverCrop };
    const original = before.original || (fresh ? '' : storedPicture(current));
    let bitmap;
    try {
      const blob = before.original ? await fetch(abs(before.original)).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.blob(); })
        : fresh ? fresh.large : await fetch(fullCover(current)).then((r) => r.blob());
      bitmap = await createImageBitmap(blob);
    } catch { toast(t('That picture couldn’t be opened')); return; }
    // The frame starts where it was last time; else on the book, when it can be found; else a little in from the edges.
    const again = before.original ? fromCrop(before.crop, bitmap.width, bitmap.height) : null;
    const found = again ? null : bookIn(bitmap);
    const k = 0.07;
    const quad = again || (found?.sure ? found.quad.map(([x, y]) => [x, y])
      : [[k, k], [1 - k, k], [1 - k, 1 - k], [k, 1 - k]].map(([x, y]) => [x * bitmap.width, y * bitmap.height]));
    const base = h('canvas', { class: 'room-crop-image', width: bitmap.width, height: bitmap.height });
    base.getContext('2d').drawImage(bitmap, 0, 0);
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'room-crop-frame');
    svg.setAttribute('viewBox', `0 0 ${bitmap.width} ${bitmap.height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    const shade = document.createElementNS(SVG_NS, 'path');
    shade.setAttribute('class', 'room-crop-shade');
    shade.setAttribute('fill-rule', 'evenodd');
    const edge = document.createElementNS(SVG_NS, 'polygon');
    edge.setAttribute('class', 'room-crop-edge');
    svg.append(shade, edge);
    const handles = quad.map((_, i) => h('span', { class: 'room-handle', 'aria-hidden': 'true', 'data-i': i }));
    const frame = h('div', { class: 'room-crop', style: `--r:${(bitmap.width / bitmap.height).toFixed(4)}` }, base, svg, handles);
    const redraw = () => {
      const pts = quad.map((p) => p.join(',')).join(' ');
      edge.setAttribute('points', pts);
      shade.setAttribute('d', `M0 0H${bitmap.width}V${bitmap.height}H0Z M${quad.map((p) => p.join(' ')).join(' L')} Z`);
      handles.forEach((el, i) => { el.style.left = `${(quad[i][0] / bitmap.width) * 100}%`; el.style.top = `${(quad[i][1] / bitmap.height) * 100}%`; });
    };
    frame.addEventListener('pointerdown', (e) => {
      const box = frame.getBoundingClientRect();
      const at = (ev) => [((ev.clientX - box.left) / box.width) * bitmap.width, ((ev.clientY - box.top) / box.height) * bitmap.height];
      const [px, py] = at(e);
      // The corner nearest to where the finger went down follows it.
      let i = 0, best = Infinity;
      quad.forEach(([x, y], n) => { const d = Math.hypot((x - px) / bitmap.width * box.width, (y - py) / bitmap.height * box.height); if (d < best) { best = d; i = n; } });
      if (best > 60) return;
      e.preventDefault();
      frame.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const [x, y] = at(ev);
        quad[i] = [Math.min(bitmap.width, Math.max(0, x)), Math.min(bitmap.height, Math.max(0, y))];
        redraw();
      };
      const up = () => { frame.removeEventListener('pointermove', move); frame.removeEventListener('pointerup', up); frame.removeEventListener('pointercancel', up); };
      frame.addEventListener('pointermove', move);
      frame.addEventListener('pointerup', up);
      frame.addEventListener('pointercancel', up);
      move(e);
    });
    redraw();
    room.classList.add('cropping');
    stage.replaceChildren(frame);
    caption.textContent = again ? t('The whole photo, with the frame it was straightened with. Drag a corner to change it.')
      : found?.sure ? t('The frame found the book. Drag a corner where it’s off.') : t('Drag the corners onto the corners of the book.');
    const done =() => { room.classList.remove('cropping'); stage.replaceChildren(picture); normalFooter(); };
    fill(footer,
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => { done(); caption.textContent = picture.naturalWidth ? `${picture.naturalWidth} × ${picture.naturalHeight}` : ''; } }),
      h('button', {
        class: 'btn btn-primary', type: 'button',
        onclick: async () => {
          const out = straighten(bitmap, quad);
          done();
          const pic = await pictureOf(out, out.width, out.height);
          if (original) Object.assign(pic, { original, crop: toCrop(quad, bitmap.width, bitmap.height) });
          choosePicture(pic);
        },
      }, icon('crop'), t('Straighten')));
  }

  const room = h('div', {
    class: 'cover-room', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('Cover'), tabindex: '-1',
    ondragover: (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); },
    ondrop: (e) => { const file = [...(e.dataTransfer?.files || [])].find((f) => f.type.startsWith('image/')); if (file) { e.preventDefault(); pick(file); } },
  },
    h('div', { class: 'room-bar' },
      h('div', { class: 'room-heading' },
        queue && h('span', { class: 'room-count', text: t('{at} of {total}', { at: queue.at, total: queue.total }) }),
        h('h2', { class: 'room-title', text: query.title || t('Cover') }),
        queue?.about && h('p', { class: 'room-about', text: queue.about })),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Close'), onclick: close }, icon('x'))),
    stage, caption,
    h('div', { class: 'room-change' },
      h('h3', { text: queue ? t('Covers') : t('Other covers') }),
      strip, stripNote,
      tools,
      h('p', { class: 'room-note', text: t('A picture can also be pasted or dropped here.') }),
      // Said once, remembered on the copy: it leaves the queue and the No cover filter for good.
      queue && h('button', { class: 'link-btn quiet-action room-none', type: 'button', onclick: () => { close(); queue.onNone(); } }, t('No cover exists'))),
    footer);
  normalFooter();
  show(fullCover(current), currentSmall);

  const onPaste = (e) => {
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
    if (file) { e.preventDefault(); pick(file); }
  };
  function close() { closeLayer(); }
  document.body.append(room);
  document.addEventListener('paste', onPaste);
  coverRoom = room;
  requestAnimationFrame(() => { room.classList.add('open'); room.focus({ preventScroll: true }); });
  openLayer(() => {
    document.removeEventListener('paste', onPaste);
    if (coverRoom === room) coverRoom = null;
    room.classList.remove('open');
    setTimeout(() => room.remove(), 220);
  });
}

/**
 * The cover of a book, or of one edition of it, in a form: a button that opens it large, with
 * what to replace it with (openCoverRoom). A picture can also be pasted (while no text field
 * has the cursor) or dropped on the form. `subject()` is what to draw; `host()` the form it
 * sits in, for as long as pasting applies; `query()` what to look for in the catalogues.
 * → {button, pick, pictureIn, choice}: `choice` is the new cover, once there is one.
 */
function coverControl(subject, host, query) {
  const control = { choice: null };
  const shown = () => (control.choice ? { ...subject(), ...coverFields(control.choice) } : subject());
  const draw = () => control.button.replaceChildren(coverEl(shown(), true), h('span', { class: 'cover-pick-badge' }, icon('camera')));
  control.button = h('button', {
    class: 'cover-pick', type: 'button', title: t('Change the cover'), 'aria-label': t('Change the cover'),
    onclick: () => openCoverRoom({ subject: shown, query: query(), onChoose: (choice) => { control.choice = choice; draw(); } }),
  });
  control.pick = async (file) => {
    const read = file && await readCover(file);
    if (!read) { toast(t('That picture couldn’t be opened')); return; }
    control.choice = { picture: read };
    draw();
  };
  control.pictureIn = (transfer) => [...(transfer?.files || [])].find((file) => file.type.startsWith('image/'));
  const onPaste = (e) => {
    if (!host()?.isConnected) { document.removeEventListener('paste', onPaste); return; }
    if (coverRoom) return;   // the open cover takes it
    const focus = document.activeElement;
    if (focus?.tagName === 'TEXTAREA' || (focus?.tagName === 'INPUT' && focus.type !== 'file')) return;   // the text field gets it
    const file = control.pictureIn(e.clipboardData);
    if (!file) return;
    e.preventDefault();
    control.pick(file);
  };
  document.addEventListener('paste', onPaste);
  draw();
  return control;
}

/** A book's cover on its page (that of edition `ed`, its main one unless said): tap it to see it large, and to change it there. */
function coverViewer(book, again, ed = W.mainEdition(book)) {
  // A public library: the cover large, to look at, nothing to change.
  if (VISITING) {
    const shown = look(book, ed);
    return shown.cover || shown.thumb || shown.coverFull
      ? h('button', { class: 'cover-view', type: 'button', title: t('The cover, large'), 'aria-label': t('The cover, large'), onclick: () => openCoverLarge(shown, displayTitle(book)) }, coverEl(shown, true))
      : h('div', { class: 'cover-view' }, coverEl(shown, true));
  }
  const open = () => openCoverRoom({
    subject: () => look(book, ed),
    query: { isbn: ed.isbn, title: ed.title || book.title, author: book.author },
    onChoose: (choice) => {
      const keys = ['cover', 'thumb', 'coverRatio', 'coverSource', 'coverFull', 'coverPhoto', 'coverOriginal', 'coverCrop'];
      const before = Object.fromEntries(keys.map((key) => [key, ed[key]]));
      Object.assign(ed, coverFields(choice));
      // Only once stored: a refused write has put the cover back (writeBooks), and the page shows it.
      saveBook(book).then(() => {
        keepCover(ed, choice, book);
        if (openedBook === book && bookPageOpen()) again();
        toast(t('Cover replaced'), {
          action: t('Undo'),
          onAction: () => { Object.assign(ed, before); saveBook(book); if (openedBook === book && bookPageOpen()) again(); },
        });
      }, () => { if (openedBook === book && bookPageOpen()) again(); });
    },
  });
  const el = h('button', { class: 'cover-view', type: 'button', title: t('The cover, large'), 'aria-label': t('The cover, large'), onclick: open }, coverEl(look(book, ed), true));
  el.open = open;
  return el;
}

/* The cover queue: copies without a cover, one at a time, on the cover's own page (openCoverRoom),
   in the order of the view it was started from, so a shelf can be done at a time. For each: use a
   cover (a catalogue's, a photo, a pasted picture), Skip it, or say No cover exists, which is kept
   on the copy (`noCover`): it leaves the queue and the No cover filter for good, so the count can
   reach zero. Closing the page ends the queue. */

/** Whether a copy still wants a cover: none, and not said to have none. */
const wantsCover = (book, e) => books.includes(book) && !!e && !e.cover && !e.thumb && !e.noCover;
/** [{book, ed}] from rows of books (with the copy each row shows, `face`): those that want a cover. */
const coverQueueOf = (rows, face = (b) => W.mainEdition(b)) => rows.map((book) => ({ book, ed: face(book) })).filter(({ book, ed }) => wantsCover(book, ed));

function openCoverQueue(items, { onDone } = {}) {
  let i = 0, found = 0;
  const total = items.length;
  // The page closes by going back in history; the next one opens once it has (as closeLayersThen).
  const then = (fn) => window.addEventListener('popstate', () => setTimeout(fn, 0), { once: true });
  const next = () => {
    while (i < total && !wantsCover(items[i].book, items[i].ed)) i++;
    if (i >= total) {
      renderLibrary();
      onDone?.();
      toast(found ? t('Done: {n} found', { n: plural(found, 'cover') }) : t('Done'));
      return;
    }
    const { book, ed } = items[i];
    openCoverRoom({
      subject: () => look(book, ed),
      query: { isbn: ed.isbn, title: ed.title || book.title, author: book.author },
      queue: {
        at: i + 1, total,
        about: [book.author, editionLine(ed, book)].filter(Boolean).join(' · '),
        onSkip: () => { i++; then(next); },
        onNone: () => { ed.noCover = true; saveBook(book); i++; then(next); },
      },
      onChoose: (choice) => {
        Object.assign(ed, coverFields(choice));
        delete ed.noCover;
        saveBook(book);
        keepCover(ed, choice, book);
        found++;
        i++;
        then(next);
      },
    });
  };
  if (!total) { toast(t('No copy without a cover here')); return; }
  next();
}

/** The facts of an edition as a form has them: publisher, year, pages or length, ISBN, format. → { el(rows), read(), fail } */
function editionFields(src, { format: initialFormat } = {}) {
  const input = (name, attrs = {}) => h('input', { name, value: src[name] ?? '', autocomplete: 'off', ...attrs });
  const f = {
    publisher: input('publisher', { autocapitalize: 'words' }),
    date: input('date', { placeholder: t('e.g. 1998'), inputmode: 'numeric' }),
    pages: input('pages', { inputmode: 'numeric', pattern: '[0-9]*' }),
    duration: input('duration', { value: src.duration ? spanText(src.duration) : '', placeholder: t('11h 36m') }),
    // ISBN / ASIN: one field, showing the ISBN, else the ASIN (Audible, Kindle). Stored apart.
    isbn: input('isbn', { value: src.isbn || src.asin || '', autocapitalize: 'characters', spellcheck: 'false' }),
    // The exception: a publication line in words, for what publisher, year and pages can't say
    // (a run spread over publishers and volumes). Shown in their place; behind a small pen until used.
    publication: h('textarea', { name: 'publication', rows: 2, value: src.publication || '' }),
  };
  const shown = src.isbn ? 'isbn' : src.asin ? 'asin' : null;
  const field = (label, control) => h('label', { class: 'field' }, h('span', { text: label }), control);
  // Paper, e-book or audiobook; an audiobook has a length where the others have pages.
  const format = formatPicker(initialFormat ?? formatOf(src));
  const extent = { pages: field(t('Pages'), f.pages), duration: field(t('Length'), f.duration) };
  const showExtent = () => { extent.duration.hidden = format.value !== 'audiobook'; extent.pages.hidden = format.value === 'audiobook'; };
  format.onChange = showExtent;
  showExtent();
  const publicationRow = h('div', { hidden: !src.publication },
    field(t('In words'), f.publication),
    h('p', { class: 'sheet-note people-hint', text: t('Shown instead of publisher, year and pages, for what those can’t say. Leave empty to show them.') }));
  const noteToggle = h('button', {
    class: 'icon-btn note-toggle', type: 'button', 'aria-label': t('Say it in words'), title: t('Say it in words'), 'aria-pressed': String(!!src.publication),
    onclick: () => { publicationRow.hidden = false; noteToggle.setAttribute('aria-pressed', 'true'); f.publication.focus(); },
  }, icon('pen-line'));
  const v = (k) => f[k].value.replace(/\s+/g, ' ').trim();
  return {
    f, format, field,
    publisherRow: field(t('Publisher'), f.publisher),
    formatRow: h('div', { class: 'field' }, h('span', { text: t('Format') }), format.el),
    extentRow: h('div', { class: 'field-row with-note' }, field(t('Published'), f.date), extent.pages, extent.duration, noteToggle),
    publicationRow,
    isbnRow: field(t('ISBN / ASIN'), f.isbn),
    /** → the facts as typed, or a sentence saying what is wrong (and the field is focused). `check` false: as they are, right or not. */
    read({ check = true } = {}) {
      const data = {
        publisher: v('publisher'), date: normDate(v('date')),
        pages: parseInt(v('pages'), 10) > 0 ? parseInt(v('pages'), 10) : null,
        ...codesOf(v('isbn'), src, shown),
        format: format.value,
        publication: v('publication'),
      };
      // An audiobook has a length and no pages; said to be paper or an e-book, pages and no length.
      if (format.value === 'audiobook') Object.assign(data, { pages: null, duration: minutesOf(v('duration')) == null ? v('duration') : spanOf(minutesOf(v('duration'))) });
      else data.duration = format.value ? '' : v('duration');
      if (check && format.value === 'audiobook' && data.duration && minutesOf(data.duration) == null) { f.duration.focus(); return t('Give the length like 11h 36m or 11:36.'); }
      return data;
    },
  };
}

/** An Amazon number of something with no ISBN (an Audible audiobook, a Kindle book): B and nine letters or digits. */
const isAsin = (code) => /^B[0-9A-Z]{9}$/.test(code);

/**
 * What was typed in the ISBN / ASIN field, as {isbn, asin}. `src`: the edition as it was, `shown`:
 * which of its two the field showed. An ISBN (any ISBN-10 is also an Amazon number, so it is one)
 * or an ASIN goes where it belongs; replacing the one shown with the other kind takes it off, and
 * leaves the other one alone. An empty field takes off what it showed.
 */
function codesOf(typed, src = {}, shown = null) {
  const code = String(typed || '').replace(/[\s-]/g, '').toUpperCase();
  const isbn = toIsbn13(code);
  if (isbn) return { isbn, asin: shown === 'asin' ? '' : src.asin || '' };
  if (isAsin(code)) return { asin: code, isbn: shown === 'isbn' ? '' : src.isbn || '' };
  if (!code) return { isbn: shown === 'isbn' ? '' : src.isbn || '', asin: shown === 'asin' ? '' : src.asin || '' };
  return { isbn: code.replace(/[^0-9X]/g, ''), asin: shown === 'asin' ? '' : src.asin || '' };
}

/** Facts given to an edition: what is said is set, what is empty is taken off. */
function setFacts(ed, data) {
  for (const [key, value] of Object.entries(data)) {
    if (value == null || value === '' || (Array.isArray(value) && !value.length)) delete ed[key];
    else ed[key] = value;
  }
}

/**
 * Add or edit a book.
 *  book      existing record, or a draft when `isNew` (as a lookup has it: title, author, isbn, lists…)
 * A book with one edition, or a new one, is edited field for field: what is the book's goes to the
 * book, the rest to its edition, and nobody can tell there are two levels. With more than one
 * edition the form holds what is the book's (title, writers, series, categories, tags, reading
 * status); the rest is on each edition's own sheet.
 */
function openBookForm({ book, isNew = false, heading, subheading, onSaved, onClose, back, onCancel }) {
  // `back` is where Cancel and Save go instead of closing the sheet (the book's page);
  // `onCancel`, where Cancel alone goes (back to the proposals it was opened from).
  const leave = () => (back ? back() : sheet.close());
  let saved = false;
  const whole = isNew || !several(book);
  const ed = isNew ? null : W.mainEdition(book);
  const src = isNew ? book : look(book, ed);
  const facts = editionFields(src);
  const f = {
    ...facts.f,
    title: h('textarea', { name: 'title', rows: 2, class: 'serif', autocomplete: 'off', enterkeyhint: 'next' }),
    series: h('input', { name: 'series', value: book.series ?? '', autocomplete: 'off', autocapitalize: 'words', list: 'seriesNames' }),
    seriesNumber: h('input', { name: 'seriesNumber', value: book.series ? seriesNo(book) : '', inputmode: 'decimal', autocomplete: 'off', placeholder: '1' }),
  };
  const seriesNames = h('datalist', { id: 'seriesNames' }, [...seriesMap().keys()].sort().map((value) => h('option', { value })));
  f.title.value = book.title || '';
  // Who made it: a row each. `f.author` is the first name.
  // With several editions: the writers and whoever is on every edition (a comic's artist); a
  // voice or a translator of one edition is on that edition's sheet.
  const split = !whole && peopleSplit(book);
  const who = peopleEditor(whole ? peopleOf(src) : split.common);
  Object.defineProperty(f, 'author', { get: () => who.first });
  f.title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); f.author.focus(); } });
  const field = facts.field;
  // What it is in and about. A booklog book always says its language (its post does).
  const language = oneChip(languageCodes(), src.language, languageName);
  const categories = someChips(categoryNames(), book.categories || [], categoryName);
  const tags = h('input', { name: 'tags', value: (book.tags || []).map(tagName).join(', '), autocomplete: 'off', autocapitalize: 'off', list: 'tagNames' });
  const referenceBox = h('input', { type: 'checkbox', name: 'reference', checked: book.reference === true });
  // What it was first written in, and its title then: the book's, whichever edition this is.
  const original = originalPicker(book.originalLanguage);
  const originalTitle = h('input', { name: 'originalTitle', value: book.originalTitle || '', placeholder: t('Only if it differs'), autocomplete: 'off', autocapitalize: 'sentences' });
  // Whether the paper copy is still here (one copy: here; several: on each copy's sheet).
  const ownership = !isNew && whole && formatOf(src) === 'paper' ? oneChip(HAVE, haveOf(src), (v) => HAVE_NAME[v]()) : null;
  const stood = ownership?.value;
  const error = errorLine();
  // The lists the book is on, edited as a copy until the form is saved. With several editions,
  // only its reading status: where each copy is, is on its own sheet.
  const on = {};
  const listed = isNew ? Object.entries(book.lists || {}).map(([id, entry]) => ({ list: { id }, ...entry })) : listsOf(book, whole ? ed : {});
  for (const { list, at, note } of listed) on[list.id] = note ? { at, note } : { at };
  const opened = structuredClone(on);   // to tell what was changed here from what was changed elsewhere meanwhile
  const ofCopy = (lists) => Object.fromEntries(Object.entries(lists).filter(([id]) => !isStatus(id)));
  const ofBook = (lists) => Object.fromEntries(Object.entries(lists).filter(([id]) => isStatus(id)));
  const then = { reference: book.reference, no: book.series ? seriesNo(book) : '', seriesNumber: book.seriesNumber ?? null, seriesLabel: book.seriesLabel || '' };

  // A book that came from the booklog: where to read about it, and who has the last word.
  const source = sourceNote(book, true);

  // The cover: tap it to choose a picture; or paste or drop one while no text field has the cursor.
  // With several editions each has its own, changed on its sheet.
  const cover = whole && coverControl(() => src, () => form, () => ({ isbn: codesOf(f.isbn.value, src).isbn, title: f.title.value.trim() || book.title, author: writersIn(who.value()).join(', ') || book.author }));
  const again = () => openBookForm({ book, isNew, heading, subheading, onSaved, onClose, back, onCancel });

  const form = h('form', {
    novalidate: true, onsubmit: submit,
    ondragover: (e) => { if (cover && [...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); },
    ondrop: (e) => { const file = cover && cover.pictureIn(e.dataTransfer); if (file) { e.preventDefault(); cover.pick(file); } },
  },
    sheetHead(heading || (isNew ? t('New book') : t('Edit book')), subheading || (!whole && t('Each edition has its own details, under Editions.')) || null,
      cover ? cover.button : h('div', { class: 'cover-pick' }, coverEl(src, true))),
    source,
    field(t('Title'), f.title),
    h('div', { class: 'field' }, h('span', { text: whole ? t('Authors and others') : t('Authors') }), who.el),
    h('p', { class: 'sheet-note people-hint', text: whole ? t('No role for an author. For anyone else, what they did: artist, colourist, narrator, translator…') : t('No role for an author. Someone on only one edition (a voice, a translator) is on that edition.') }),
    whole && facts.publisherRow,
    whole && facts.formatRow,
    whole && facts.extentRow,
    whole && facts.publicationRow,
    whole && facts.isbnRow,
    h('div', { class: 'field-row' }, field(t('Series|one'), f.series), field(t('Number'), f.seriesNumber)),
    seriesNames,
    whole && h('div', { class: 'field' }, h('span', { text: t('Language') }), language.el),
    h('label', { class: 'field' }, h('span', { text: t('Original language') }), original.el),
    field(t('Original title'), originalTitle),
    (categories.value.size > 0 || categoryNames().length > 0) && h('div', { class: 'field' }, h('span', { text: t('Categories') }), categories.el),
    field(t('Tags'), tags),
    h('datalist', { id: 'tagNames' }, tagNames().map((value) => h('option', { value }))),
    h('label', { class: 'bulk-check reference-check' }, referenceBox, h('span', null, t('Reference work'), h('small', { text: ` · ${t('to look things up in, not to read from cover to cover')}` }))),
    lists.length > 0 && h('div', { class: 'sheet-section form-lists' }, h('h3', { text: whole ? t('Lists') : show(READING) }),
      listPicker(on, { only: whole ? null : (l) => isStatus(l.id) })),
    ownership && h('div', { class: 'sheet-section form-have' }, h('h3', { text: t('This copy') }), ownership.el,
      h('p', { class: 'sheet-note', text: t('Gone: given away, sold or lost. It stays on your shelf with its reads, and comes off where it stood.') })),
    !isNew && h('div', { class: 'form-combine' },
      // Another edition of this book (a translation, say), and another book that is this one.
      whole && h('button', { class: 'link-btn', type: 'button', onclick: () => openAdd(false, { into: book, back: back || (() => openBook(book)) }) }, icon('plus'), t('Add another edition')),
      h('button', { class: 'link-btn', type: 'button', onclick: () => openCombine(book, again) }, icon('merge'), t('Combine with another book…')),
      // Rarely wanted (published by mistake), so quietly here at the bottom.
      book.boeken && !book.unpublish && booklogHost() && h('button', { class: 'link-btn quiet-action', type: 'button', onclick: () => confirmUnpublish(book, again) }, t('Remove from {host}', { host: booklogHost() })),
      book.unpublish && booklogHost() && h('span', { class: 'sheet-note', text: t('Being taken off {host}…', { host: booklogHost() }) })),
    h('div', { class: 'btn-row sheet-actions' },
      error,
      !isNew && h('button', { class: 'btn btn-quiet btn-danger', type: 'button', 'aria-label': t('Delete book'), onclick: remove }, icon('trash')),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: onCancel || leave }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), isNew ? t('Add to shelf') : t('Save'))));

  // What the form says, read as it opens and as it is saved: only the difference is written (forms.js).
  const v = (k) => f[k].value.replace(/\s+/g, ' ').trim();
  // A book from the booklog always has someone; emptied here, it keeps who it had.
  const peopleSaid = () => (who.value().length || !book.boeken ? who.value() : (whole ? peopleOf(src) : split.common));
  const workSaid = (people) => {
    const work = {
      title: v('title'), author: writersIn(people).join(', '),
      categories: [...categories.value], tags: tagsOf(commaList(tags.value)),
      series: v('series'), seriesNumber: null, seriesLabel: '',
      // Reference: said yes, or said no where it was said before (a no that is said stops it being proposed).
      ...(referenceBox.checked ? { reference: true } : then.reference != null && { reference: false }),
      ...(original.value && { originalLanguage: original.value }),
      // The original title only when it is another than the title (one corrected to the same says nothing).
      ...(originalTitle.value.trim() && W.fold(originalTitle.value) !== W.fold(f.title.value) && { originalTitle: originalTitle.value.replace(/\s+/g, ' ').trim() }),
    };
    // The number sorts the series; anything that isn't a plain number ("4/5") is a label shown instead.
    const typed = work.series ? v('seriesNumber') : '';
    if (typed && typed === then.no) Object.assign(work, { seriesNumber: then.seriesNumber, seriesLabel: then.seriesLabel });
    else if (/^\d+(?:[.,]\d+)?$/.test(typed)) work.seriesNumber = Number(typed.replace(',', '.'));
    else if (typed) Object.assign(work, { seriesLabel: typed, seriesNumber: Number.isFinite(parseFloat(typed)) ? parseFloat(typed) : null });
    return work;
  };
  const copySaid = (copy, people) => ({
    ...copy,
    language: language.value || (book.boeken ? src.language || '' : ''),
    // Said as people where someone has a role (or it was already said so); a book of writers alone just names them.
    ...(people.length > 0 && (people.some((person) => person.role) || Array.isArray(src.people)) && { people }),
  });
  const openedWith = peopleSaid();
  const opening = { people: openedWith, work: workSaid(openedWith), copy: whole && copySaid(facts.read({ check: false }), openedWith) };

  async function submit(e) {
    e.preventDefault();
    const fail = (message, input) => { error.textContent = message; error.hidden = false; input?.focus(); };
    const people = peopleSaid(), work = workSaid(people);
    const listed = {};
    for (const [id, entry] of Object.entries(on)) {
      const note = String(entry.note || '').replace(/\s+/g, ' ').trim();
      listed[id] = { at: entry.at || new Date().toISOString(), ...(note && { note }) };
    }
    const read = whole ? facts.read() : null;
    if (typeof read === 'string') return fail(read);
    const copy = read && copySaid(read, people);
    if (!work.title) return fail(t('A book needs at least a title.'), f.title);
    // A book is always in some language: the edition shown here must say which.
    if (copy && !language.value && !(book.boeken && src.language)) return fail(t('Say which language it is in.'), language.el.querySelector('button'));
    // A new cover: the small copy is the cover until the server has kept the larger one.
    const picture = cover && cover.choice ? coverFields(cover.choice) : {};
    let result = book, target = ed;
    if (isNew) {
      const flat = { ...book, ...work, ...copy, ...picture, lists: listed };
      if (flat.language !== book.language && flat.from?.language) W.cameFrom(flat, 'language', W.YOU);
      const done = await addFound(flat);
      result = done.book;
      target = done.edition;
      rememberTarget(Object.keys(listed));
    } else {
      const erasedNow = await erasedSince(book);
      if (erasedNow) return fail(erasedNow);
      if (copy && !editionsOf(book).includes(ed)) return fail(t('This edition isn’t there any more: it was deleted or moved meanwhile.'));
      const was = { ...book, ...(copy && { edition: { ...ed } }) };
      const newPeople = !F.unchanged(opening.people, people);
      Object.assign(book, F.bookChanges(asForm(book), opening.work, work), newPeople && { author: work.author }, { pending: false, unresolved: false });
      if (!book.originalLanguage) delete book.originalLanguage;
      if (!book.originalTitle) delete book.originalTitle;
      // The reading status is the book's, and the reads with it: only when it was changed here.
      if (!F.sameLists(ofBook(opened), ofBook(listed))) putLists(book, null, listed);
      if (copy) {
        setFacts(ed, { ...F.editionChanges(ed, opening.copy, copy), ...(newPeople && { people: copy.people ?? null }), ...picture });
        changeCopy(ed, { on: ofCopy(opened), have: stood }, { on: ofCopy(listed), have: ownership ? ownership.value : stood });
      } else if (newPeople) {
        // The writers, and those on every edition, change on every edition; who is on only one stays.
        for (const e of editionsOf(book)) {
          const all = [...people, ...split.own(e)];
          if (all.some((person) => person.role) || Array.isArray(e.people)) e.people = all; else delete e.people;
        }
      }
      // What you changed here is yours: no lookup fills it again (works.js SOURCED).
      W.byHand(was, book, W.WORK_SOURCED, 'workFrom');
      if (copy) W.byHand(was.edition, ed, W.SOURCED);
      await saveBook(book);
    }
    saved = true;
    if (cover && cover.choice && target) keepCover(target, cover.choice, result);
    leave();
    onSaved?.(result);
  }

  function remove() {
    confirmDelete(book, again);
  }

  sheet.open(form, () => onClose?.(saved));
}

/**
 * One edition of a book: its facts, its cover, everyone on it and the lists of where it is.
 * With `ed` null, a new edition of the book, starting with the format and language of the edition
 * `from`, which `onSaved(edition)` gets once it is there.
 */
function openEditionForm(book, ed, { back, from, onSaved } = {}) {
  const isNew = !ed;
  // A new edition starts with what it is likely to share with the one it is next to (works.js alike).
  const src = isNew ? W.alike(from) : ed;
  const view = look(book, isNew ? src : ed);
  const facts = editionFields(view);
  const title = h('input', { name: 'edtitle', value: ed?.title || '', placeholder: book.title, autocomplete: 'off', autocapitalize: 'sentences' });
  const language = oneChip(languageCodes(), src.language, languageName);
  // Whether a paper copy is still here; nothing chosen is Keep.
  const ownership = !isNew && formatOf(view) === 'paper' ? oneChip(HAVE, haveOf(view), (v) => HAVE_NAME[v]()) : null;
  const stood = ownership?.value;
  const who = peopleEditor(peopleOf({ author: book.author, people: src.people }));
  const error = errorLine();
  const on = {};
  for (const [id, entry] of Object.entries(src.lists || {})) on[id] = { ...entry };
  const opened = structuredClone(on);   // to tell what was changed here from what was changed elsewhere meanwhile
  const cover = coverControl(() => view, () => form, () => ({ isbn: codesOf(facts.f.isbn.value, src).isbn, title: title.value.trim() || book.title, author: book.author }));
  const again = () => openEditionForm(book, ed, { back, from, onSaved });
  const reads = isNew ? [] : R.reviewsOf(book).filter((r) => r.ed === ed.id);
  const open = W.OPEN.includes(R.readingList(book));
  const quiet = (name, text, onclick) => h('button', { class: 'link-btn', type: 'button', onclick }, icon(name), text);

  const form = h('form', {
    novalidate: true, onsubmit: submit,
    ondragover: (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); },
    ondrop: (e) => { const file = cover.pictureIn(e.dataTransfer); if (file) { e.preventDefault(); cover.pick(file); } },
  },
    sheetHead(isNew ? t('Another edition') : t('Edition'), displayTitle(book), cover.button),
    facts.formatRow,
    facts.publisherRow,
    facts.extentRow,
    facts.publicationRow,
    facts.isbnRow,
    h('div', { class: 'field' }, h('span', { text: t('Language') }), language.el),
    facts.field(t('Title of this edition'), title),
    h('p', { class: 'sheet-note', text: t('Only when it differs from the book’s: a translation, say.') }),
    h('div', { class: 'field' }, h('span', { text: t('Authors and others') }), who.el),
    h('p', { class: 'sheet-note people-hint', text: t('Who made this edition: an audiobook has a voice (stem), a translation a translator (vertaling).') }),
    lists.some((l) => !isStatus(l.id)) && h('div', { class: 'sheet-section form-lists' }, h('h3', { text: t('Lists') }), listPicker(on, { only: (l) => !isStatus(l.id) })),
    ownership && h('div', { class: 'sheet-section form-have' }, h('h3', { text: t('This copy') }), ownership.el,
      h('p', { class: 'sheet-note', text: t('Gone: given away, sold or lost. It stays on your shelf with its reads, and comes off where it stood.') })),
    !isNew && h('div', { class: 'edition-actions' },
      // As Another one in the progress box does (R.switchEdition): the book's edition and the read's
      // together (review of 3.18.0, 2.3).
      open && W.editionOf(book, R.editionReading(book)) !== ed && quiet('book-open', t('I’m reading this one'), async () => {
        R.switchEdition(book, ed.id);
        await saveBook(book);
        back();
        toast(t('Reading this edition'));
      }),
      several(book) && quiet('split', t('Make it a book of its own'), () => splitOff(book, ed, back))),
    h('div', { class: 'btn-row sheet-actions' },
      error,
      !isNew && several(book) && h('button', { class: 'btn btn-quiet btn-danger', type: 'button', 'aria-label': t('Delete edition'), onclick: remove }, icon('trash')),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: back }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), isNew ? t('Add') : t('Save'))));

  // Everything it says, read as it opens and as it is saved: only the difference is written (forms.js).
  const writers = peopleOf({ author: book.author }), named = Array.isArray(src.people), titled = book.title;
  const said = (facts) => {
    // Everyone on it: said as people when someone has a role, or it was already said so, or they aren't the book's writers.
    const people = who.value();
    const same = (a, b) => a.length === b.length && a.every((person, i) => fold(person.name) === fold(b[i].name) && (person.role || '') === (b[i].role || ''));
    return { ...facts, language: language.value,
      title: [titled, book.title].some((x) => fold(title.value) === fold(x)) ? '' : title.value.replace(/\s+/g, ' ').trim(),
      people: people.length && (named || people.some((person) => person.role) || !same(people, writers)) ? people : null };
  };
  const opening = said(facts.read({ check: false }));

  async function submit(e) {
    e.preventDefault();
    const read = facts.read();
    if (typeof read === 'string') { error.textContent = read; error.hidden = false; return; }
    if (!language.value) { error.textContent = t('Say which language it is in.'); error.hidden = false; language.el.querySelector('button')?.focus(); return; }
    const erasedNow = await erasedSince(book);
    if (erasedNow) { error.textContent = erasedNow; error.hidden = false; return; }
    if (!isNew && !editionsOf(book).includes(ed)) { error.textContent = t('This edition isn’t there any more: it was deleted or moved meanwhile.'); error.hidden = false; return; }
    const data = { ...(isNew ? said(read) : F.editionChanges(ed, opening, said(read))), ...(cover.choice && coverFields(cover.choice)) };
    const before = structuredClone(book);
    let target = ed;
    if (isNew) target = W.addEdition(book, {}, { status: statusIds(), added: new Date().toISOString() });
    const was = isNew ? src : { ...target };   // what it started with isn't typed by you
    setFacts(target, data);
    W.byHand(was, target, W.SOURCED);
    if (isNew) W.setPlaces(target, on);
    else changeCopy(target, { on: opened, have: stood }, { on, have: ownership ? ownership.value : stood });
    await saveBook(book);
    if (cover.choice) keepCover(target, cover.choice, book);
    if (onSaved) onSaved(target);
    else back();
    if (isNew) toast(t('Edition added'), { action: t('Undo'), onAction: () => putBack(book, before) });
  }

  function remove() {
    // A read with a page on the booklog stays until that page is taken off (on the read: Remove
    // from the booklog); the booklog holds what you read. A copy you no longer have is marked Gone.
    if (reads.some((r) => r.boeken)) { onTheBooklog(again, reads.filter((r) => r.boeken).length); return; }
    const gone = async () => {
      const before = structuredClone(book);
      binEdition(book, ed);
      await saveBook(book);
      back();
      toast(t('Edition in the Trash'), { action: t('Undo'), onAction: () => putBack(book, before) });
    };
    if (!reads.length) { gone(); return; }
    sheet.open(h('div', null,
      sheetHead(t('Delete this edition?'), editionLine(ed, book) || displayTitle(book)),
      h('p', { class: 'sheet-note drop-note', text: t('It goes to the Trash with what was read of it: {n}.', { n: plural(reads.length, 'read') }) }),
      h('div', { class: 'btn-row sheet-actions' },
        h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: again }),
        h('button', { class: 'btn btn-primary', type: 'button', onclick: gone }, icon('trash'), t('Delete')))));
  }

  sheet.open(form);
}

/* ───────────────────────── Markdown (reviews) ───────────────────────── */

// Reviews are written in Markdown. This draws its everyday part (paragraphs, emphasis, links,
// quotes, lists, images, rules) straight into DOM nodes: nothing in a review is ever read as HTML.
const safeUrl = (url) => (/^(https?:|mailto:)/i.test(url) ? url : null);
const INLINE = /!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^\s*](?:.*?[^\s])?)\*\*|\*([^\s*](?:[^*]*?[^\s*])?)\*|_([^\s_](?:[^_]*?[^\s_])?)_|`([^`]+)`|(?: {2,}|\\)\n/g;

function inlineMarkdown(text) {
  const out = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    // _this_ is emphasis, snake_case_words are not.
    if (m[7] !== undefined && (/\w/.test(text[m.index - 1] || '') || /\w/.test(text[m.index + m[0].length] || ''))) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[2] !== undefined) {
      const src = safeUrl(m[2]);
      out.push(src ? h('a', { class: 'prose-img', href: src, target: '_blank', rel: 'noopener noreferrer' }, h('img', { src, alt: m[1], loading: 'lazy' })) : m[1]);
    } else if (m[4] !== undefined) {
      const href = safeUrl(m[4]);
      out.push(href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, inlineMarkdown(m[3])) : m[3]);
    } else if (m[5] !== undefined) out.push(h('strong', null, inlineMarkdown(m[5])));
    else if (m[6] !== undefined || m[7] !== undefined) out.push(h('em', null, inlineMarkdown(m[6] ?? m[7])));
    else if (m[8] !== undefined) out.push(h('code', { text: m[8] }));
    else out.push(h('br'));
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function renderMarkdown(source) {
  const frag = document.createDocumentFragment();
  const lines = String(source || '').replace(/\r\n?/g, '\n').split('\n');
  const ITEM = /^\s*(?:[-*+]|(\d+)[.)])\s+(.*)$/;
  const para = [];
  const flush = () => { if (para.length) frag.append(h('p', null, inlineMarkdown(para.join('\n')))); para.length = 0; };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let m;
    if (!line.trim()) { flush(); i++; }
    else if (/^\s*(?:-{3,}|\*{3,}|_{3,}|\* \* \*)\s*$/.test(line)) { flush(); frag.append(h('hr')); i++; }
    else if (/^\s*⁂\s*$/.test(line)) { flush(); frag.append(h('p', { class: 'asterism', text: '⁂' })); i++; }
    else if ((m = line.match(/^#{1,6}\s+(.*)$/))) { flush(); frag.append(h('h4', null, inlineMarkdown(m[1]))); i++; }
    else if (/^\s*>/.test(line)) {
      flush();
      const quoted = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quoted.push(lines[i++].replace(/^\s*>\s?/, ''));
      frag.append(h('blockquote', null, renderMarkdown(quoted.join('\n'))));
    } else if ((m = line.match(ITEM))) {
      flush();
      const ordered = m[1] !== undefined, items = [];
      while (i < lines.length && (m = lines[i].match(ITEM))) {
        let item = m[2];
        i++;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !ITEM.test(lines[i])) item += '\n' + lines[i++].trim();
        items.push(h('li', null, inlineMarkdown(item)));
      }
      frag.append(h(ordered ? 'ol' : 'ul', null, items));
    } else { para.push(line); i++; }
  }
  flush();
  return frag;
}

/* ───────────────────────── A book's page and its reviews ───────────────────────── */

// A book can have any number of reviews: {id, date, rating, text}. `date` is the day it was
// read ("2026-11-14") and may be empty; `rating` is 0–10 or null; `text` is Markdown. The
// book's own `rating`, shown in lists, is that of the latest review that gives one.

// What happens to a read (start, progress, begin its review, finish, give up, change it, read again)
// is reading.js: each operation on one read, found by its id. These are its names here.
const { sortedReviews, settleRating } = R;
/** The reading lists, of which a book is on one at most (the fixed ones, and any put in their group). */
const readingGroup = () => P.readingGroup(lists);

const longDate = (day) => (/^\d{4}$/.test(day) ? t('in {year}', { year: day })
  : /^\d{4}-\d\d$/.test(day) ? monthLabel(`${day}-15`)
  : fullDay(new Date(`${day}T12:00:00`)));
const isDay = (date) => /^\d{4}-\d\d-\d\d$/.test(String(date || ''));
/** Two days as one span, saying only what differs: "16–17 December 2026", "16 November – 2 December 2026". */
const dayRange = (from, to) => new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' })
  .formatRange(new Date(`${from}T12:00:00`), new Date(`${to}T12:00:00`));

/**
 * For a book that is in the booklog: the link to its page there, and that changes made here
 * are published to it. When the last attempt to publish failed, what the booklog said.
 */
function sourceNote(book, explain, again) {
  if (!book.boeken || !book.url) return again ? addToBooklog(book, again) : null;
  let host = '';
  try { host = new URL(book.url).host; } catch {}
  if (!host) return null;
  return h('div', { class: 'from-site' },
    h('p', { class: 'sheet-note' },
      h('a', { href: book.url, target: '_blank', rel: 'noopener' }, t('On {host}', { host }), ' ↗'),
      explain && h('br'),
      explain && t('This book is in the booklog at {host}. What you change here is published there within a few minutes.', { host })),
    book.boekenError && h('p', { class: 'field-error', text: t('Not published to {host}: {why}', { host, why: book.boekenError }) }));
}

/* Adding a book: the ways there are, to choose from. The same choice, without the barcode,
   is behind "No barcode?" in the scanner. */

/** The lists a book added now goes on: those the last book added went on, however it was added
    (the library, the first time). Adding a pile of books, they mostly go to the same place. */
const addTarget = () => store.get('scanTarget', ['library']).filter(listById);

/** A book was added on these lists: the next one goes there too, in the scanner as well. */
function rememberTarget(ids) {
  if (scanner.open && targetMark().have) return;   // scanned as can go or gone: that is for this pile, not for the next book
  const target = ids.filter(listById);
  store.set('scanTarget', target);
  if (scanner.open) { scanner.target = target; renderScanTarget(); }
}

/** `into`: "Add another edition" on a book's page: whatever is found becomes an edition of that
    book, without matching (the way in for a translation). `back` returns to its page. */
function openAdd(inScanner = false, { into = null, back = null } = {}) {
  const way = (name, title, about, go) => h('button', { class: 'way', type: 'button', onclick: go },
    icon(name), h('span', { class: 'way-text' }, h('span', { text: title }), h('small', { text: about })), icon('chevron'));
  const assistant = sync.user && sync.assistant;
  const go = (then) => () => { adding.into = into; then(); };
  const home = back || (() => openBook(into));
  sheet.open(h('div', null,
    into ? sheetHead(t('Add another edition'), t('Of “{title}”: whatever is found becomes an edition of it.', { title: displayTitle(into) }))
      : inScanner ? sheetHead(t('No barcode?'), t('Other ways to add this book.')) : sheetHead(t('Add a book')),
    h('div', { class: 'ways' },
      !inScanner && way('barcode', t('Scan the barcode'), t('On the back cover. The quickest way.'),
        go(() => closeLayersThen(() => openScanner()))),
      way('camera', t('Photograph the cover'), assistant ? t('Its front cover is read and looked up.') : t('The photo is its cover; you type the details.'),
        inScanner ? () => { sheet.close(); setMode('cover'); } : go(() => closeLayersThen(() => openScanner('cover')))),
      assistant && way('sparkles', t('Describe it'), t('A title, an author, a series, in your own words: the assistant finds the book.'),
        go(() => closeLayersThen(() => openDescribe()))),
      !inScanner && way('keyboard', t('Type the ISBN'), t('The digits above the barcode or on the copyright page.'),
        go(() => closeLayersThen(() => { openScanner('barcode', { camera: false }); openIsbnSheet({ alone: true }); }))),
      way('pencil', t('Fill it in by hand'), t('For a book no catalogue knows.'), into
        ? () => openEditionForm(into, null, { back: home, from: W.mainEdition(into), onSaved: home })
        : () => { if (!inScanner) scanner.target = addTarget(); manualEntry(inScanner ? scanner.pendingIsbn : ''); }))));
}

/* Adding: what is found (by a barcode, a photo, a description, a link, by hand) becomes a book,
   or another edition of a book on the shelf (plan 5.5). The same ISBN is the same edition, and
   is "already on your shelf". The same work (the same Open Library work, or the same title by
   the same first writer: works.js findWork) gets it as another edition, without asking: what
   is said about it has Keep separate, which makes it a book of its own after all. */

const adding = { into: null, last: null };   // into: a book whatever is found now becomes an edition of (openAdd); last: what addFound did last

/** "Added to your shelf", unless what was added became another edition of a book: that was said already, with Keep separate. */
function addedToast() {
  if (!adding.last?.attached) toast(t('Added to your shelf'));
  adding.last = null;
}

/**
 * The book an ISBN is an edition of on the shelf, with that edition: {book, edition} or null.
 * With more than one, places.js copyScanned says which: the one already where you are scanning to (`target`,
 * marked `have`), else one that isn't gone. `paper`: only an
 * edition that may be a paper one (a barcode is on a paper book); an audiobook or e-book with
 * that ISBN is not the copy in your hand: catalogues, and the booklog's ids, often give one the
 * paperback's ISBN.
 */
function byIsbn(isbn, target = [], { paper = false, have = '' } = {}) {
  const found = books.flatMap((book) => editionsOf(book).filter((e) => e.isbn === isbn
    && (!paper || !['ebook', 'audiobook'].includes(formatOf({ ...e, boeken: book.boeken })))).map((edition) => ({ book, edition })));
  return P.copyScanned(found, { target, have, lists });
}

/**
 * A book that was found (`flat`: as a lookup or a form has it, with the lists it goes on): added
 * as a book of its own, or as another edition of the one it is (adding.into, or findWork).
 * → {book, edition, attached, keepSeparate(), undo()}: `attached` when it became an edition of a
 * book that was there; then `keepSeparate` makes it a book of its own, `undo` takes it back.
 */
async function addFound(flat, { say = true, match = false, sibling = null } = {}) {
  // `match`: only by findWork (a book found in the background is not what "Add another edition" is adding).
  // `sibling`: a book that is surely this one (its audiobook or e-book has this ISBN), where none was chosen.
  const into = !match && adding.into && books.includes(adding.into) ? adding.into : null;
  if (!match) adding.into = null;
  let same = into || (sibling && books.includes(sibling) ? sibling : null) || W.findWork(flat, books);
  // The same book, in the Trash: it comes back, and this is added to it, rather than a second one.
  const binned = !same && W.findWork(flat, trash);
  if (binned) {
    await putBackBook(binned);
    if (say) toast(t('“{title}” was in the Trash: put back.', { title: displayTitle(binned) }), { ms: 6000 });
    same = binned;
  }
  if (!same) {
    const book = await addBook(flat);
    return (adding.last = { book, edition: book.editions[0], attached: false });
  }
  const before = structuredClone(same);
  // A copy in that format that said nothing yet (the paperback, as bought) is this one: it is filled in.
  const blank = W.blankEdition(same, flat.format);
  const edition = blank ? W.fillEdition(same, blank, flat, { status: statusIds() }) : W.addEdition(same, flat, { status: statusIds(), added: new Date().toISOString() });
  // Put on a reading list while adding: the book goes there, and a read planned is of this edition.
  const status = Object.entries(flat.lists || {}).filter(([id]) => isStatus(id));
  for (const [id, entry] of status) putOn(same, null, id, entry.at);
  if (status.length && W.OPEN.includes(R.readingList(same))) same.main = edition.id;
  for (const key of ['olid', 'series', 'seriesNumber', 'seriesLabel', 'originalLanguage', 'originalTitle']) if (!same[key] && flat[key]) same[key] = flat[key];
  await saveBook(same);
  findOriginal(same);
  const { undo, keepSeparate } = blank ? refillable(same, edition, before, flat) : detachable(same, edition, before, flat);
  const done = adding.last = { book: same, edition, attached: true, filled: !!blank, undo, keepSeparate };
  if (say) {
    toast(attachedText(done), {
      ms: 10000,
      actions: [[t('Undo'), undo], [t('Edit'), () => openEditionForm(same, edition, { back: () => openBook(same, null) })],
        [t('Keep separate'), keepSeparate]],
    });
  }
  return done;
}

/** What a card or toast says of something found that went to a book already there. */
function attachedText({ book, copy, filled }) {
  const title = displayTitle(book);
  return copy ? t('Another copy of it added to “{title}”', { title })
    : filled ? t('Filled in the copy of “{title}” you already had', { title })
    : t('Added to “{title}” as another edition', { title });
}

/**
 * Taking back what filled in an edition of `book` that said nothing yet (`before`: the book as it
 * was then): that edition is put back as it was, and the reading status the adding gave the book.
 * → {undo, keepSeparate}: keepSeparate makes what was found a book of its own.
 */
/** The reading status of `book` as `before` (a copy of it from earlier) had it: the list and its entry, on its reads. */
function statusAsIn(book, before) {
  const was = R.readingList(before);
  book.lists = structuredClone(before.lists || {});
  if (was) { book.lists[was] = structuredClone(R.listedRead(before).listed); R.adopt(book, { group: readingGroup() }); }
  else R.leave(book, { group: readingGroup() });
}

function refillable(book, edition, before, flat) {
  const undo = async () => {
    const was = W.editionOf(before, edition.id);
    if (!books.includes(book) || !was || !W.editionOf(book, edition.id)) return;
    for (const key of Object.keys(edition)) delete edition[key];
    Object.assign(edition, structuredClone(was));
    if (!W.OPEN.includes(R.readingList(before)) || before.main !== book.main) {
      statusAsIn(book, before);
      if (before.main && W.editionOf(book, before.main)) book.main = before.main; else delete book.main;
    }
    await saveBook(book);
  };
  return {
    undo,
    keepSeparate: async () => {
      await undo();
      const piece = await addBook(flat);
      W.setApart(book, piece);
      await saveBooks([book, piece]);
      return piece;
    },
  };
}

/**
 * Taking back an edition just added to `book` (`before`: the book as it was then; `flat`: what
 * was found). Whatever was done to the book since stays: only that edition goes, with any read
 * of it, and the reading status the adding gave the book is put back. → {undo, keepSeparate}:
 * keepSeparate makes the edition, as it is now, a book of its own.
 */
function detachable(book, edition, before, flat) {
  const take = async () => {
    if (!books.includes(book) || !W.editionOf(book, edition.id)) return null;
    const { piece } = W.split(book, edition.id, { id: newId(), added: new Date().toISOString(), status: statusIds() });
    // The reading status as it was before the adding (the read planned of this edition went with it).
    if (!W.OPEN.includes(R.readingList(before)) || before.main !== book.main) {
      statusAsIn(book, before);
      if (before.main && W.editionOf(book, before.main)) book.main = before.main; else delete book.main;
    }
    settleRating(book);
    await saveBook(book);
    return piece;
  };
  return {
    undo: async () => { await take(); },
    keepSeparate: async () => {
      const piece = await take();
      if (!piece) return addBook(flat);
      // A book of its own: what was found says what book it is.
      for (const key of ['title', 'author', 'series', 'seriesNumber', 'seriesLabel', 'olid', 'categories', 'tags', 'originalLanguage', 'originalTitle']) {
        if (flat[key] != null && flat[key] !== '') piece[key] = structuredClone(flat[key]); else delete piece[key];
      }
      if (flat.lists) for (const [id, entry] of Object.entries(flat.lists)) if (isStatus(id)) place(piece.lists, id, entry.at);
      // Kept separate on purpose: the two are not "possibly the same book" any more.
      W.setApart(book, piece);
      await saveBook(book);
      settle(piece);
      books.unshift(guarded(piece));
      const was = dirtyOf([piece]);
      touch(piece.id, piece);
      renderLibrary();
      await writeBooks([piece], was);
      return piece;
    },
  };
}

/**
 * Combining: another book's editions and reads move into this one, and that book goes (plan
 * 5.6). The book in the booklog stays, if only one is; otherwise the one whose page was open.
 * Both in the booklog is not possible yet.
 */
function openCombine(book, back) {
  const search = h('input', { type: 'search', placeholder: t('Search your shelf'), autocomplete: 'off', enterkeyhint: 'search' });
  const results = h('div', { class: 'cand-list' });
  const alike = W.twins(books);
  function draw() {
    const parts = Q.asked(search.value), query = parts.length > 0;
    const rank = (b) => (W.findWork(b, [book]) ? 0 : Q.has(parts, Q.fold(b.title)) ? 1 : 2);
    const found = books.filter((b) => b !== book && (query ? Q.finds(parts, searchFields(b)) : alike.has(b.id) && W.twins([b, book]).size))
      .sort((a, b) => rank(a) - rank(b)).slice(0, 30);
    // A suggestion (no search) can also be told apart: it is another book, and stops being suggested.
    fill(results, ...found.map((b) => {
      const row = bookRow(b, () => combineWith(book, b, back), null, null, undefined, whyFound(b, parts));
      row.classList.add('cand');
      return query ? row : h('div', { class: 'cand-twin' }, row,
        h('button', { class: 'link-btn', type: 'button', onclick: () => notTheSame(book, b, () => openCombine(book, back)) }, icon('split'), t('Not the same book')));
    }),
      !found.length && h('p', { class: 'no-results', text: query ? t('No books match that search.') : t('Search for the book that is this one in another edition.') }));
  }
  search.addEventListener('input', draw);
  draw();
  sheet.open(h('div', null,
    sheetHead(t('Combine with another book'), t('Its editions and reads come to “{title}”, and it goes.', { title: displayTitle(book) })),
    h('label', { class: 'field' }, search),
    results,
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: back }))));
  search.focus();
}

async function combineWith(book, other, back, title) {
  const [survivor, absorbed] = other.boeken && !book.boeken ? [other, book] : [book, other];
  // Two titles (a translation): which one the book goes by; the other stays its copy's title.
  // A book in the booklog keeps its own.
  if (!title && !survivor.boeken && absorbed.title && !W.sameTitle(survivor.title, absorbed.title)) {
    const pick = (b, which) => { const row = bookRow(b, () => combineWith(book, other, back, which)); row.classList.add('cand'); return row; };
    sheet.open(h('div', null,
      sheetHead(t('Which title does the book go by?'), t('The other stays the title of its own copy, as with a translation.')),
      h('div', { class: 'cand-list' }, pick(survivor, 'mine'), pick(absorbed, 'theirs')),
      h('div', { class: 'btn-row sheet-actions' },
        h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: back }))));
    return;
  }
  const before = [structuredClone(survivor), structuredClone(absorbed)];
  W.combine(survivor, absorbed, { title: title || 'mine' });
  // Reads of the other book that are in the booklog are pages there of another group: the
  // booklog is regrouped with the next publish (shelf/publish.py, plan_regroup).
  if (absorbed.boeken || inBooklog(absorbed)) {
    survivor.regroup = true;
    survivor.joined = [...new Set([...(survivor.joined || []), ...[absorbed.boeken, ...(absorbed.joined || [])].filter(Boolean)])];
    if (!survivor.joined.length) delete survivor.joined;
  }
  settleRating(survivor);
  await saveBook(survivor);
  await removeBook(absorbed);
  openBook(survivor, null);
  toast(t('Combined: “{title}” has {n} editions', { title: displayTitle(survivor), n: editionsOf(survivor).length }), {
    action: t('Undo'), ms: 8000,
    onAction: async () => { await putBack(survivor, before[0]); await restoreBook(W.intoPlace(absorbed, before[1])); if (sheet.isOpen) openBook(survivor, null); },
  });
}

/** Whether any read of a book is a page in the booklog. */
const inBooklog = (book) => R.reviewsOf(book).some((r) => r.boeken);

/** `book` and `other` are two books: neither is "possibly the same book" as the other any more. */
async function notTheSame(book, other, again) {
  const before = [structuredClone(book), structuredClone(other)];
  W.setApart(book, other);
  await saveBooks([book, other]);
  again();
  toast(t('“{a}” and “{b}” are two books', { a: displayTitle(book), b: displayTitle(other) }), {
    action: t('Undo'), ms: 8000,
    onAction: async () => { await putBack(book, before[0]); await putBack(other, before[1]); if (sheet.isOpen) again(); },
  });
}

/** On a book's page: the books it may be the same book as, each to combine with or to tell apart. */
function twinsSection(book, again) {
  const alike = W.twinsOf(book, books);
  if (!alike.length) return null;
  return h('div', { class: 'sheet-section twins' },
    h('div', { class: 'section-head' }, h('h3', { text: t('Possibly the same book') })),
    alike.map((other) => {
      const o = look(other);
      return h('div', { class: 'twin-row' },
        h('button', { class: 'edition-row', type: 'button', onclick: () => openBook(other) },
          coverEl(o),
          h('span', { class: 'review-what' },
            h('span', { text: displayTitle(other) }),
            h('small', { text: [other.author, metaLine(o, other)].filter(Boolean).join(' · ') })),
          icon('chevron')),
        h('div', { class: 'twin-actions' },
          h('button', { class: 'link-btn', type: 'button', onclick: () => combineWith(book, other, again) }, icon('merge'), t('Combine')),
          h('button', { class: 'link-btn', type: 'button', onclick: () => notTheSame(book, other, again) }, icon('split'), t('Not the same book'))));
    }));
}

/** An edition, with its reads, as a book of its own (plan 5.3). Reads of it that are in the
    booklog become a group of their own there with the next publish (plan_regroup). */
async function splitOff(book, edition, back) {
  const before = structuredClone(book);
  const moving = R.reviewsOf(book).some((r) => r.ed === edition.id && r.boeken);
  const { piece } = W.split(book, edition.id, { id: newId(), added: new Date().toISOString(), status: statusIds() });
  if (moving) book.regroup = piece.regroup = true;
  W.setApart(book, piece);   // split on purpose: not "possibly the same book" any more
  settleRating(book);
  await saveBook(book);
  settle(piece);
  books.unshift(guarded(piece));
  const was = dirtyOf([piece]);
  touch(piece.id, piece);
  await writeBooks([piece], was);
  renderLibrary();
  openBook(piece, null);
  toast(t('“{title}” is a book of its own now', { title: displayTitle(piece) }), {
    action: t('Undo'), ms: 8000,
    onAction: async () => { await removeBook(piece); await putBack(book, before); if (sheet.isOpen) openBook(book, null); },
  });
}

/* The assistant: a few words about a book → proposals to add */

/** The book on the shelf that this one (as the assistant proposed it) already is: the same ISBN; or
    the same book with an edition of the same format that can't be told apart from it (one of the
    two says no ISBN). Not when what you have is another edition: the e-book, where this is the audiobook. */
function onShelfAlready(p) {
  if (p.isbn && byIsbn(p.isbn)) return byIsbn(p.isbn).book;
  const work = W.findWork(p, books);
  const format = (e) => formatOf({ ...e, boeken: work.boeken });
  return work && editionsOf(work).some((e) => (!formatOf(p) || !format(e) || format(e) === formatOf(p)) && (!e.isbn || !p.isbn)) ? work : undefined;
}

/** The book on the shelf this one already is (onShelfAlready), with the edition it is: {book, edition} or null. */
function copyOnShelf(p) {
  if (p.isbn && byIsbn(p.isbn)) return byIsbn(p.isbn);
  const book = onShelfAlready(p);
  if (!book) return null;
  const format = (e) => formatOf({ ...e, boeken: book.boeken });
  const edition = editionsOf(book).find((e) => (!formatOf(p) || !format(e) || format(e) === formatOf(p)) && (!e.isbn || !p.isbn));
  return edition ? { book, edition } : null;
}

/** The book on the shelf that this one is another edition of (you have the e-book; this is the audiobook), or undefined. */
const editionOfShelf = (p) => (!onShelfAlready(p) && W.findWork(p, books)) || undefined;

/**
 * `shared`: {text, url} from another app; the search then starts by itself.
 * `found`: {books, thumb, isbn, onClose(saved), byHand()} from the scanner, where the assistant
 * looked at a photographed cover: its proposals are shown at once, to confirm or correct.
 */
function openDescribe(shared, found) {
  const host = booklogHost();
  const words = h('textarea', { name: 'text', rows: found ? 2 : 3, autocapitalize: 'sentences', enterkeyhint: 'search' });
  words.value = found ? [found.books[0].title, found.books[0].author].filter(Boolean).join(', ')
    : [shared?.text, shared?.url].filter(Boolean).join('\n');
  const on = found ? targetLists() : placed(addTarget()), mark = found && scanner.open ? targetMark() : {};
  const error = errorLine();
  const find = h('button', { class: `btn ${found ? 'btn-outline' : 'btn-primary'} btn-block`, type: 'submit' }, icon('sparkles'), t('Find'));
  const results = h('div', { class: 'proposals' });
  const hasStatus = () => lists.some((l) => l.group === READING && on[l.id]);
  // One book seen on a photograph: until its catalogue cover is known, the photograph shows it.
  const photo = found && found.from !== 'library' && found.books.length === 1 && !found.books[0].cover ? { thumb: found.thumb } : null;
  let proposals = (found?.books || []).map((p) => ({ ...p, ...photo, picked: !onShelfAlready(p) })), toBooklog = false, saved = false;
  // The format of the books found that say none: a description finds the book, not which copy you
  // have. (On a photograph it is paper, draftOf.) With it said, the audiobook of a book you have on
  // paper is another edition of it, not the copy that is there.
  const asksFormat = !found || found.from === 'library';
  const silent = (p) => !formatOf(p);
  let format = '';
  const withFormat = (p) => (silent(p) ? W.withFormat(p, format) : p);
  function sayFormat(value) {
    const there = new Map(proposals.map((p) => [p, !!onShelfAlready(withFormat(p))]));
    format = value;
    for (const p of proposals) { const now = !!onShelfAlready(withFormat(p)); if (now !== there.get(p)) p.picked = !now; }
    drawResults();
  }

  function drawResults() {
    const picked = proposals.filter((p) => p.picked);
    const formats = asksFormat && proposals.some((p) => silent(p) && (p.picked || !onShelfAlready(p))) && formatPicker(format);
    if (formats) formats.onChange = sayFormat;
    const row = (raw) => {
      const p = withFormat(raw), pick = (on) => { raw.picked = on; };
      const there = onShelfAlready(p), other = !there && (adding.into || editionOfShelf(p));
      // Already on the shelf, it is unticked: ticked, the one in your hand is another copy of it.
      const box = h('input', { type: 'checkbox', checked: p.picked, onchange: () => { pick(box.checked); drawResults(); } });
      return h('label', { class: 'proposal' + (there && !p.picked ? ' is-there' : '') },
        box, coverEl(p),
        h('div', { class: 'book-text' },
          h('div', { class: 'book-title', text: p.title }),
          h('div', { class: 'book-author', text: [p.author, seriesLine(p)].filter(Boolean).join(' · ') }),
          h('div', { class: 'book-meta', text: there ? (p.picked ? t('Already on your shelf: this is another copy of it') : t('Already on your shelf. Tick it to add another copy')) : metaLine(p) }),
          other && h('div', { class: 'book-meta', text: t('Another edition of “{title}” on your shelf', { title: displayTitle(other) }) }),
          (there || other) && h('div', { class: 'card-have' }, haveLines(there || other).map((line) => h('div', { text: line }))),
          p.note && h('p', { class: 'card-excerpt', text: p.note }),
          // The assistant only read its title and author: it says nothing of what the book is about.
          p.unknown && h('p', { class: 'card-excerpt unknown', text: t('The assistant doesn’t know this book, so it says nothing about what it is about.') }),
          h('div', { class: 'book-tags' }, [...(p.categories || []).map(categoryName), ...(p.tags || []).map(tagName)].map((text) => h('span', { class: 'tag', text }))),
          // Nearly right (the number in the series, say): put it right before it is added.
          !there && h('button', { class: 'link-btn proposal-edit', type: 'button', onclick: (e) => { e.preventDefault(); edit(raw); } },
            icon('pencil'), t('Edit before adding'))));
    };
    const booklog = host && h('label', { class: 'check-line' },
      h('input', { type: 'checkbox', checked: toBooklog, onchange: (e) => { toBooklog = e.target.checked; } }),
      h('span', { text: t('Also add to {host}', { host }) }));
    fill(results,
      ...proposals.map(row),
      formats && h('div', { class: 'field describe-format' }, h('span', { text: t('Format') }), formats.el),
      proposals.length > 0 && hasStatus() && booklog,
      proposals.length > 0 && h('button', { class: 'btn btn-primary btn-block', type: 'button', disabled: !picked.length, onclick: add },
        icon('check'), t('Add {n}', { n: plural(picked.length, 'book') })),
      found?.byHand && h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: found.byHand }, icon('pencil'), t('None of these — enter it myself')));
  }

  async function search(e) {
    e.preventDefault();
    const text = words.value.trim();
    if (!text) { error.textContent = t('Describe the book first.'); error.hidden = false; words.focus(); return; }
    error.hidden = true;
    find.disabled = true;
    results.replaceChildren(h('div', { class: 'card-busy' }, h('div', { class: 'spinner' }), h('div', { text: t('Looking…') })));
    try {
      // A web address in it is the page the book was seen on: the server looks there for its ISBN.
      const url = (text.match(/https:\/\/\S+/) || [])[0] || '';
      const said = text.replace(url, '').trim();
      let res;
      if (sync.user) res = await api('suggest', { text: said, url });
      else {
        // Without an account there is no assistant, but an ISBN can still be looked up from here.
        const isbn = (text.match(/97[89](?:[-\s]?\d){10}/g) || []).map(toIsbn13).find(Boolean);
        const found = isbn && await lookupIsbn(isbn);
        if (!found || found.status !== 'found') throw Object.assign(new Error(t('Sign in to add books from a description.')), { status: 1 });
        res = { books: [{ ...found.book, isbn }] };
      }
      proposals = (res.books || []).map((p) => ({ ...p, picked: !onShelfAlready(p) }));
      drawResults();
      if (!proposals.length) results.replaceChildren(h('p', { class: 'sheet-note', text: t('No books recognised in that.') }));
    } catch (err) {
      results.replaceChildren();
      error.textContent = err.status ? err.message : t('Couldn’t reach the server. Are you online?');
      error.hidden = false;
    } finally {
      find.disabled = false;
    }
  }

  /** A proposal as the book it is added as. `one`: the only book taken from the photograph. → {book, other} */
  function draftOf(proposal, one) {
    const { picked: _, unknown: __, note, ...p } = withFormat(proposal);
    const book = { ...p, pages: p.pages ?? null, lists: placed(Object.keys(on)), ...mark };
    // From a photograph of one book: that photograph is its cover until a better one is found,
    // and a barcode that was scanned first but found nowhere is its ISBN.
    const photographed = found && found.from !== 'library';   // (or handed over from a public library, as it is there)
    if (photographed && one) Object.assign(book, { thumb: found.thumb }, !book.cover && { coverPhoto: true }, found.isbn && { isbn: found.isbn });
    if (photographed && !book.format) book.format = 'paper';   // photographed: a paper book in the hand
    // Another edition of a book you have (its audiobook) becomes an edition of it: what the
    // find said of the book itself (its series as a store names it, its note) is not needed.
    const other = adding.into || editionOfShelf(book);
    // The one dry sentence is the book's note: the text of its page in the booklog until it is reviewed.
    if (note && !other) book.reviews = [{ id: newId(), date: '', rating: null, text: note }];
    return { book, other };
  }

  // The booklog takes a book that has a reading status, a language and a category; the rest waits on its page.
  const forBooklog = (status, language, categories) => !!(host && toBooklog && status && language && categories?.length);

  /** The photograph, larger, for the server to keep: it can be straightened later. */
  function keepPhoto(added) {
    if (!added.edition.cover && added.edition.thumb && found?.canvas && found.thumb === added.edition.thumb) {
      found.canvas.toBlob((large) => large && uploadCover(added.edition, { thumb: added.edition.thumb, large }, added.book), 'image/jpeg', 0.9);
    }
  }

  async function add() {
    const picked = proposals.filter((p) => p.picked);
    let attached = false;
    for (const p of picked.map(withFormat)) {
      // Already on the shelf: another copy of that edition, on the lists of where a copy is (the reading status is the book's).
      const known = onShelfAlready(p) && copyOnShelf(p);
      if (known) {
        const where = Object.fromEntries(Object.entries(placed(Object.keys(on))).filter(([id]) => !isStatus(id)));
        const added = await addCopy(known.book, known.edition, where, { count: false, ...mark });
        attached = true;
        if (picked.length === 1) {
          toast(t('Another copy of it added to “{title}”', { title: displayTitle(known.book) }), { action: t('Undo'), ms: 8000, onAction: () => added.undo() });
        }
        continue;
      }
      const { book, other } = draftOf(p, picked.length === 1);
      if (!other && forBooklog(hasStatus(), p.language, p.categories)) book.boekenWanted = true;
      const added = await addFound(book, { say: picked.length === 1 });
      attached = added.attached;
      keepPhoto(added);
    }
    saved = picked.length > 0;
    if (saved) rememberTarget(Object.keys(on));
    sheet.close();
    if (!(picked.length === 1 && attached)) toast(t('{n} added', { n: plural(picked.length, 'book') }));
  }

  /** One proposal in the book form, everything filled in, to put right and add; Cancel comes back here. */
  function edit(p) {
    const { book } = draftOf(p, true);
    openBookForm({
      book, isNew: true, heading: t('Check the details'), onCancel: show,
      onSaved: async (result) => {
        const added = adding.last;
        if (!added || added.book !== result) return;
        keepPhoto(added);
        const status = lists.some((l) => l.group === READING && R.ownLists(result)[l.id]);
        if (!added.attached && forBooklog(status, added.edition.language, result.categories)) {
          result.boekenWanted = true;
          await saveBook(result);
        }
        if (!found && !added.attached) toast(t('{n} added', { n: plural(1, 'book') }));
      },
      onClose: (done) => { adding.into = null; found?.onClose(done); },
    });
  }

  const head = found?.from === 'library' ? sheetHead(t('Add to your shelf'), t('A book from a public library. Choose where it goes; it is yours to change.'))
    : found ? sheetHead(t('Is this the book?'), t('This is what the assistant makes of the cover.'))
    : sheetHead(shared ? t('Add what was shared') : t('Add by description'), t('A title, an author, a series, in your own words. One book or several.'));
  const onLists = h('div', { class: found ? 'sheet-section' : 'sheet-section describe-lists' }, h('h3', { text: t('Put them on') }), listPicker(on, { notes: false }));
  const form = h('form', { novalidate: true, onsubmit: search, class: found ? 'sheet-section' : null },
    found && h('h3', { text: t('Not the right book? Say it in words') }),
    h('label', { class: 'field' }, words),
    error,
    !found && onLists,
    find);
  // From a photograph the answer comes first; from words, the question.
  const page = h('div', null, head, found ? [results, onLists, form] : [form, results]);
  function show() {
    sheet.open(page, () => { adding.into = null; found?.onClose(saved); });
    drawResults();   // a proposal may be on the shelf by now
  }
  sheet.open(page, () => { adding.into = null; found?.onClose(saved); });
  if (found) drawResults();
  else if (shared) form.requestSubmit();
  else words.focus();
}

/* A book by its address: #/book/<slug>, where the slug is that of its page in the booklog.
   The booklog's own [edit] link on a book's page comes in this way. */

/** The book a booklog page (its slug) is about: any read of it will do. */
function bookBySlug(slug) {
  // A few slugs are themselves percent-encoded (%ce%b2ehemoth), and an address may or may not
  // have been decoded on its way here: compare both in one spelling.
  const plain = (s) => { try { return decodeURIComponent(s || ''); } catch { return s || ''; } };
  const wanted = plain(slug);
  return books.find((b) => plain(b.boeken) === wanted || R.reviewsOf(b).some((r) => r.boeken && plain(r.boeken) === wanted));
}

/** Opens the book the address names, if it names one. `retry`: the shelf may not have synced it yet. */
async function openLinkedBook(retry = true) {
  if (VISITING) return;
  const match = location.hash.match(/^#\/book\/([^/?#]+)\/?$/);
  if (!match) return;
  let slug = match[1];
  try { slug = decodeURIComponent(slug); } catch {}
  let book = bookBySlug(slug);
  if (!book && retry && sync.user && navigator.onLine !== false) {
    await runSync();
    book = bookBySlug(slug);
  }
  // The address has done its work: Back from the book's page goes to the shelf, not to it again.
  history.replaceState(history.state, '', location.pathname + location.search);
  if (book) openBook(book, null);
  else if (!sync.user) toast(t('Sign in to open that book'), { action: t('Sign in'), onAction: openSettings, ms: 8000 });
  else toast(t('That book isn’t on your shelf'));
}

/* "Add to my own Folio": a book in a public library, handed to the visitor's own Folio. The
   public page can't add it itself (its `books` are the library's, and the storage refuses), so
   it leaves the book's facts where the visitor's Folio picks them up when it starts, as it picks
   up what another app shares, and opens it: add it, or add it as another edition of a book there. */
const HANDOVER = 'bookscan.handover';   // not under store: it is for the visitor's own Folio

/** On a public library's book page: the button that hands the book over. */
function keepForMyself(book) {
  return h('button', {
    class: 'btn btn-outline btn-block page-edit', type: 'button',
    onclick: () => {
      const flat = look(book);
      const facts = Object.fromEntries(['title', 'author', 'series', 'seriesNumber', 'seriesLabel', 'originalTitle', 'originalLanguage', 'olid', 'categories', ...W.MOVED]
        .filter((key) => flat[key] != null && flat[key] !== '').map((key) => [key, structuredClone(flat[key])]));
      try { localStorage.setItem(HANDOVER, JSON.stringify({ at: Date.now(), book: facts })); } catch { toast(t('Could not save to this device’s storage')); return; }
      location.href = abs('./');
    },
  }, icon('plus'), t('Add to my own Folio'));
}

/** In your own Folio: a book handed over from a public library, proposed for adding. */
function takeHandover() {
  let handed = null;
  try { handed = JSON.parse(localStorage.getItem(HANDOVER) || 'null'); localStorage.removeItem(HANDOVER); } catch {}
  if (!handed?.book?.title || Date.now() - handed.at > 10 * 60 * 1000) return;
  openDescribe(null, { books: [handed.book], from: 'library', onClose: () => {} });
}

/* What another app shares to this one (see share_target in the manifest and sw.js) */

/** Picks up what the service worker kept. → {title, text, url, picture} or null */
async function takeShare() {
  if (!new URLSearchParams(location.search).has('shared') || !('caches' in window)) return null;
  history.replaceState(history.state, '', location.pathname + location.hash);
  try {
    const cache = await caches.open('bookscan-share-v1');
    const said = await cache.match('shared');
    if (!said) return null;
    const share = await said.json();
    const picture = await cache.match('shared-picture');
    if (picture) share.picture = await picture.blob();
    await Promise.all([cache.delete('shared'), cache.delete('shared-picture')]);
    return Date.now() - share.at < 10 * 60 * 1000 ? share : null;   // not something left over from another day
  } catch { return null; }
}

/**
 * A picture becomes the cover of a book you pick. A page of the booklog opens that book.
 * Anything else (a bookshop's page, a line of text) is looked up and proposed for adding.
 */
function handleShare(share) {
  if (share.picture) { openCoverFor(share.picture); return; }
  const url = share.url || (String(share.text).match(/https?:\/\/\S+/) || [])[0] || '';
  const host = booklogHost();
  if (url && host) {
    try {
      const page = new URL(url);
      const slug = page.host === host && (page.pathname.match(/^\/\d{4}\/\d{2}\/([^/]+)\/?$/) || [])[1];
      const book = slug && books.find((b) => b.boeken === slug || R.reviewsOf(b).some((r) => r.boeken === slug));
      if (book) { openBook(book, null); return; }
    } catch {}
  }
  const text = [share.title, share.text].filter(Boolean).join('\n').replace(url, '').trim();
  if (text || url) openDescribe({ text, url: url.startsWith('https://') ? url : '' });
}

/** A shared picture: choose the book, and for a book read in several editions the read, it is the cover of. */
async function openCoverFor(blob) {
  const picture = await readCover(blob);
  if (!picture) { toast(t('That picture couldn’t be opened')); return; }
  const search = h('input', { type: 'search', placeholder: t('Search your shelf'), autocomplete: 'off', enterkeyhint: 'search' });
  const results = h('div', { class: 'cand-list' });

  async function put(book, edition) {
    Object.assign(edition, { thumb: picture.thumb, cover: '', coverRatio: picture.ratio, coverFull: '', coverSource: '', coverPhoto: '', coverOriginal: '', coverCrop: '' });
    await saveBook(book);
    uploadCover(edition, picture, book);
    sheet.close();
    toast(t('Cover replaced'));
  }
  function choose(book) {
    if (!several(book)) { put(book, W.mainEdition(book)); return; }
    // More than one edition: whose cover is it?
    results.replaceChildren(
      h('p', { class: 'sheet-note', text: t('This book has more than one edition. Which one is this the cover of?') }),
      h('div', { class: 'edition-choice' }, editionsOf(book).map((e) => h('button', { class: 'edition-pick', type: 'button', onclick: () => put(book, e) },
        coverEl(look(book, e)), h('span', { class: 'review-what' }, h('span', { text: editionLine(e, book) || t('Edition') }))))));
    search.hidden = true;
  }
  function draw() {
    const parts = Q.asked(search.value);
    // Searching also reads reviews, so a book whose title or author has the words comes before
    // one that merely mentions them.
    const rank = (b) => (Q.has(parts, Q.fold(b.title)) ? 0 : Q.has(parts, Q.fold(`${b.title} ${b.author} ${b.series || ''}`)) ? 1 : 2);
    const found = (parts.length
      ? books.filter((b) => Q.finds(parts, searchFields(b))).sort((a, b) => rank(a) - rank(b))
      : [...books].sort((a, b) => ((a.modified || a.added) < (b.modified || b.added) ? 1 : -1))).slice(0, 30);
    fill(results, ...found.map((b) => { const row = bookRow(b, choose, null, null, undefined, whyFound(b, parts)); row.classList.add('cand'); return row; }),
      !found.length && h('p', { class: 'no-results', text: t('No books match that search.') }));
  }
  search.addEventListener('input', draw);
  draw();
  sheet.open(h('div', null,
    sheetHead(t('Whose cover is this?'), t('Pick the book this picture is the cover of.'), coverEl({ title: '', thumb: picture.thumb, coverRatio: picture.ratio }, true)),
    h('label', { class: 'field' }, search),
    results));
}

/* Adding a book to the booklog */

/** The booklog this shelf belongs to ("boeken.tsuk.org"), or '' when it has none. */
function booklogHost() {
  const known = books.find((b) => b.boeken && b.url);
  try { return known ? new URL(known.url).host : ''; } catch { return ''; }
}

/** The booklog's categories, most used first: it has a small, fixed set, and the books carry them. */
function booklogCategories() {
  const count = new Map(Object.keys(booklogNames?.categories || {}).map((slug) => [slug, 0]));
  for (const b of books) if (b.boeken) for (const c of b.categories || []) count.set(c, (count.get(c) || 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

/** On the page of a book that isn't in the booklog: the way in, or that it is on its way. */
function addToBooklog(book, again) {
  const host = booklogHost();
  if (!host) return null;
  // Split off a book of the booklog: its reads are pages there, which become its own.
  if (book.regroup) return h('div', { class: 'from-site' }, h('p', { class: 'sheet-note', text: t('Its reads are on {host}; there too it becomes a book of its own within a few minutes.', { host }) }));
  const open = () => openBooklogForm(book, again);
  return h('div', { class: 'from-site' },
    book.boekenWanted
      ? h('p', { class: 'sheet-note' }, t('This book will be added to {host} within a few minutes.', { host }), ' ',
        h('button', { class: 'link-btn', type: 'button', text: t('Change'), onclick: open }))
      : h('button', { class: 'link-btn', type: 'button', onclick: open }, icon('plus'), t('Add to {host}', { host })),
    book.boekenError && h('p', { class: 'field-error', text: t('Not published to {host}: {why}', { host, why: book.boekenError }) }));
}

/**
 * What the booklog wants to know before a book gets a page there: where you are with it,
 * the language of the edition, and its categories. Saying yes here is what makes it public.
 */
function openBooklogForm(book, back) {
  const host = booklogHost();
  const status = lists.filter((l) => l.group === READING);
  const on = { ...R.ownLists(book) };   // its reading status
  const main = W.mainEdition(book);
  let language = main.language || '';
  const chosen = new Set(book.categories || []);
  const tags = h('input', { name: 'tags', value: (book.tags || []).map(tagName).join(', '), autocomplete: 'off', autocapitalize: 'off' });
  // What the form says as it opens: only what was changed in it is written (forms.js).
  const opening = { on: { ...on }, language, categories: [...chosen], tags: tagsOf(commaList(tags.value)) };
  // A book without a review can get a sentence about it: the text of its page until it is reviewed.
  const note = !R.reviewsOf(book).length && h('textarea', { name: 'note', rows: 2, autocapitalize: 'sentences' });
  const error = errorLine();
  // The assistant fills in what it knows of the book; nothing is saved until Add.
  const suggest = sync.user && sync.assistant && h('button', {
    class: 'link-btn', type: 'button',
    onclick: async () => {
      suggest.disabled = true;
      error.hidden = true;
      try {
        const res = await api('suggest', { text: `${book.title} — ${book.author || ''}${main.isbn ? ` (ISBN ${main.isbn})` : ''}` });
        const p = (res.books || [])[0];
        if (!p) throw Object.assign(new Error(t('No books recognised in that.')), { status: 1 });
        language ||= p.language || '';
        for (const name of p.categories || []) chosen.add(name);
        if (!tags.value.trim()) tags.value = (p.tags || []).map(tagName).join(', ');
        if (note && !note.value.trim()) note.value = p.note || '';
        draw();
      } catch (err) {
        error.textContent = err.status ? err.message : t('Couldn’t reach the server. Are you online?');
        error.hidden = false;
      } finally {
        suggest.disabled = false;
      }
    },
  }, icon('sparkles'), t('Suggest'));
  const rows = { status: h('div', { class: 'chips' }), language: h('div', { class: 'chips' }), categories: h('div', { class: 'chips' }) };
  const chip = (text, pressed, onclick) => h('button', { class: 'chip', type: 'button', text, 'aria-pressed': String(pressed), onclick });
  function draw() {
    rows.status.replaceChildren(...status.map((l) => chip(listName(l), !!on[l.id], () => { if (on[l.id]) delete on[l.id]; else place(on, l.id); draw(); })));
    rows.language.replaceChildren(...MAIN_LANGUAGES
      .map((code) => chip(languageIn(code), language === code, () => { language = code; draw(); })));
    rows.categories.replaceChildren(...booklogCategories()
      .map((name) => chip(categoryName(name), chosen.has(name), () => { if (!chosen.delete(name)) chosen.add(name); draw(); })));
  }
  draw();

  async function submit(e) {
    e.preventDefault();
    const fail = (message) => { error.textContent = message; error.hidden = false; };
    const erasedNow = await erasedSince(book);
    if (erasedNow) return fail(erasedNow);
    // Left alone, it is what the book says by now.
    const now = F.sameLists(opening.on, on) ? R.ownLists(book) : on;
    if (!status.some((l) => now[l.id])) return fail(t('Choose a reading status.'));
    // A read's post on the booklog is of a day: one read without a day (or only a year) gets one first, never today made up.
    if ((now.read || now.abandoned) && !W.readsOfBook(book).some((r) => isDay(r.date))) return fail(t('Read, but not when: give the read its day first (Add review), then add it.'));
    if (!language) return fail(t('Choose a language.'));
    if (!chosen.size) return fail(t('Choose at least one category.'));
    if (language !== opening.language) main.language = language;
    if (now === on) putLists(book, null, on);
    Object.assign(book, F.bookChanges(asForm(book), { categories: opening.categories, tags: opening.tags }, { categories: [...chosen], tags: tagsOf(commaList(tags.value)) }),
      { boekenWanted: true, boekenError: '' });
    // The sentence about it: the book's own (its synopsis), the text of its page until it is reviewed.
    if (note && note.value.trim()) { book.synopsis = note.value.trim(); book.synopsisRef = { id: newId(), at: 0 }; }
    await saveBook(book);
    back();
  }

  sheet.open(h('form', { class: 'list-picker', novalidate: true, onsubmit: submit },
    sheetHead(t('Add to {host}', { host }), displayTitle(book)),
    h('p', { class: 'sheet-note booklog-note' },
      t('The book gets a page of its own there, which anyone can see. A book you have read takes its review, rating and reading date along.'), ' ', suggest),
    h('div', { class: 'sheet-section' }, h('h3', { text: show(READING) }), rows.status),
    h('div', { class: 'sheet-section' }, h('h3', { text: t('Language of this edition') }), rows.language),
    h('div', { class: 'sheet-section' }, h('h3', { text: t('Categories') }), rows.categories),
    h('div', { class: 'sheet-section' }, h('h3', { text: t('Tags') }),
      h('label', { class: 'field' }, tags), h('p', { class: 'sheet-note', text: t('Optional. Separate tags with commas.') })),
    note && h('div', { class: 'sheet-section' }, h('h3', { text: t('Note') }),
      h('label', { class: 'field' }, note),
      h('p', { class: 'sheet-note', text: t('Optional. One sentence about the book: the text of its page until you review it.') })),
    h('div', { class: 'btn-row sheet-actions' },
      error,
      book.boekenWanted && h('button', {
        class: 'btn btn-quiet btn-danger', type: 'button', text: t('Don’t add'),
        onclick: async () => { book.boekenWanted = false; book.boekenError = ''; await saveBook(book); back(); },
      }),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: back }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), t('Add')))));
}

/**
 * What you can do next with a book, by the reading list it is on: start one you meant to
 * read (or drop it), finish or give up one you are reading, start or mean to read one on none.
 */
function bookActions(book, again) {
  const on = R.ownLists(book);
  const move = async (id, message, at) => {
    const before = structuredClone(book);
    // A read begun starts at the beginning, of the edition it was meant to be of; one given up takes
    // the review begun for it along, one read (reading.js).
    if (id === 'reading') R.startReading(book, { at, group: readingGroup() });
    else if (id === 'abandoned') R.abandonReading(book, { group: readingGroup() });
    else R.moveTo(book, id, { at, group: readingGroup() });
    await saveBook(book);
    again();
    toast(message, {
      action: t('Undo'),
      onAction: async () => { await putBack(book, before); if (sheet.isOpen) again(); },
    });
  };
  if (on.reading) {
    return h('div', { class: 'btn-row book-actions' },
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => finishRead(book, again) }, icon('check'), t('Mark as read')),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Did not finish'), onclick: () => move('abandoned', t('Marked as not finished')) }));
  }
  if (on['to-read']) {
    // Dropping a book you meant to read takes it off the shelf; one you have read before just goes back to Read.
    const before = W.readsOfBook(book).some((r) => r.date && r.state !== 'abandoned');
    return h('div', { class: 'btn-row book-actions' },
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => move('reading', t('Started reading')) }, icon('book'), t('Start reading')),
      before
        ? h('button', { class: 'btn btn-outline', type: 'button', text: t('Not after all'), onclick: () => move('read', t('Back on Read'), shelves(book).read?.at) })
        : h('button', { class: 'btn btn-outline btn-danger', type: 'button', text: t('Drop'), onclick: () => confirmDrop(book) }));
  }
  // On no reading list at all (just added, or on the shelf for years): start it, or mean to.
  // Not a reference work, which is looked things up in rather than read.
  if (!R.readingList(book) && !book.reference) {
    return h('div', { class: 'btn-row book-actions' },
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => move('reading', t('Started reading')) }, icon('book'), t('Start reading')),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('To read'), onclick: () => move('to-read', t('On To read')) }));
  }
  return null;
}

/**
 * Books to look things up in rather than read from start to end, as proposed to be marked
 * Reference (docs/plans/app-on-reads-plan.md, case 4), until said yes or no: those tagged so, and
 * the cooking, language and computing books without a read (a cookbook read through is food writing).
 */
const REFERENCE_TAGS = new Set(['kookboek', 'woordenboek', 'encyclopedie', 'naslagwerk', 'natuurgids', 'game-guide', 'recepten', 'snelle-recepten']);
const REFERENCE_CATEGORIES = new Set(['koken', 'taal', 'informatica']);
const maybeReference = (b) => b.reference == null && ((b.tags || []).some((tag) => REFERENCE_TAGS.has(tag))
  || ((b.categories || []).some((c) => REFERENCE_CATEGORIES.has(c)) && !W.readsOfBook(b).some((r) => r.date) && !lists.some((l) => l.group === READING && shelves(b)[l.id])));

/**
 * Read, I don't know when: a book read once but never logged goes on Read without a day, a read
 * of its own that counts among the books read and in no year (docs/plans/app-on-reads-plan.md,
 * case 2). Offered on a book with no reading status, not a reference work, not on the booklog
 * (whose posts are reads with a day). A day, a year or words are given later with Add review.
 */
function readNotWhen(book, again) {
  if (book.reference || book.boeken || lists.some((l) => l.group === READING && shelves(book)[l.id])) return null;
  return h('button', {
    class: 'link-btn', type: 'button', text: t('Read, I don’t know when'),
    onclick: async () => {
      const before = structuredClone(book);
      R.markReadUndated(book, { group: readingGroup() });
      await saveBook(book);
      again();
      toast(t('On Read, without a day'), { action: t('Undo'), onAction: async () => { await putBack(book, before); if (sheet.isOpen) again(); } });
    },
  });
}

/**
 * Mark as read. With a review begun in the review form while reading (`begun`), that one is
 * finished as it is: it gets today as its reading date and the book goes to Read, with Undo
 * (editing it is on the book's page). Otherwise the review form opens: on the book's sentence
 * (the text of its booklog page until it is reviewed, from the assistant or typed when it was
 * added), to make it the review or leave it, or empty, to write one (Save with nothing in it
 * just finishes the book).
 */
async function finishRead(book, again) {
  const written = inProgress(book);
  if (!written?.begun) { openReviewForm(book, written, again, { finish: true }); return; }
  const before = structuredClone(book);
  R.finishReading(book, { review: written.id, group: readingGroup() });
  await saveBook(book);
  again();
  toast(t('Marked as read'), { action: t('Undo'), onAction: async () => { await putBack(book, before); if (sheet.isOpen) again(); } });
}

/**
 * Deleting a book: it goes to the Trash (trashBook), with Undo. Its pages on the booklog stay, as
 * the booklog holds what you read; a copy you no longer have is marked Gone instead. `back`: unused
 * now, kept for the callers.
 */
async function confirmDelete(book) {
  const host = book.boeken ? booklogHost() : '';
  sheet.close();
  await trashBook(book);   // refused, it says so and stays on the shelf: no "In the Trash" (review of 3.19.0, 4.2)
  toast(host ? t('In the Trash. Its page on {host} stays.', { host }) : t('In the Trash'), {
    action: t('Undo'), ms: host ? 8000 : 5000, onAction: () => putBackBook(book),
  });
}

/** An edition into its book's own trash, with what was read of it. The book is saved by the caller. */
function binEdition(book, ed) {
  // Its reads (a read that only a reading list speaks of is the book's status, and stays).
  const ids = R.reviewsOf(book).filter((r) => r.ed === ed.id && R.readById(book, r.id)).map((r) => r.id);
  const reads = ids.map((id) => R.takeOut(book, id)).filter(Boolean);
  (book.trash ||= []).push({ at: new Date().toISOString(), edition: structuredClone(ed), ...(reads.length && { reads }) });
  book.editions = book.editions.filter((e) => e.id !== ed.id);
  if (book.main === ed.id) delete book.main;
  settleRating(book);
}
/** A read (a review, or the book's sentence) into its book's own trash. */
function binReview(book, review) {
  const out = R.takeOut(book, review.id);
  if (out) (book.trash ||= []).push({ at: new Date().toISOString(), ...(out.state ? { read: out } : { review: out }) });
  settleRating(book);
}
/** Out of the book's trash and back in it (a read whose edition went meanwhile is of the main one: works.js settle). As kept before 3.13.0, an entry has reviews. */
function unbin(book, entry) {
  book.trash = (book.trash || []).filter((x) => x !== entry);
  if (!book.trash.length) delete book.trash;
  if (entry.edition) book.editions.push(entry.edition);
  for (const x of [...(entry.reads || []), ...(entry.reviews || []), ...(entry.read ? [entry.read] : []), ...(entry.review ? [entry.review] : [])]) R.putBackIn(book, x);
  settleRating(book);
}

/** Said when a read to be deleted has a page on the booklog: it stays until that page is taken off. `back`: to where it was asked. */
function onTheBooklog(back, n) {
  const host = booklogHost() || t('the booklog');
  sheet.open(h('div', null,
    sheetHead(t('On {host}', { host }), n > 1 ? t('{n} of its reads have a page there.', { n }) : t('This read has a page there.')),
    h('p', { class: 'sheet-note', text: t('The booklog holds what you read, so a read with a page there stays. If it was logged by mistake, take its page off first: open the read and choose Remove this read from {host}. Once it is off, in a few minutes, it can be deleted.', { host }) }),
    h('div', { class: 'btn-row sheet-actions' }, h('button', { class: 'btn btn-primary', type: 'button', 'data-cancel': true, onclick: back }, t('OK')))));
}

/** Taking a whole book off the booklog (published by mistake): its pages go, the book and its reads stay, never published again. */
function confirmUnpublish(book, back) {
  const host = booklogHost() || t('the booklog');
  const posts = [...new Set([book.boeken, ...R.reviewsOf(book).map((r) => r.boeken)].filter(Boolean))];
  sheet.open(h('div', null,
    sheetHead(t('Remove from {host}?', { host }), displayTitle(book)),
    h('p', { class: 'sheet-note drop-note', text: posts.length > 1
      ? t('Its {n} pages there go, one for each read. The book and its reads stay here, and are not published again. The booklog’s history keeps a copy.', { n: posts.length })
      : t('Its page there goes. The book stays here, and is not published again. The booklog’s history keeps a copy.') }),
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: back }),
      h('button', { class: 'btn btn-primary', type: 'button', onclick: async () => {
        const before = book.unpublish;
        book.unpublish = posts;
        await saveBook(book);
        back();
        toast(t('It goes from {host} within a few minutes.', { host }), { action: t('Undo'), onAction: async () => {
          if (before) book.unpublish = before; else delete book.unpublish;
          await saveBook(book);
        } });
      } }, t('Remove')))));
}

/** Dropping a book you meant to read: it goes to the Trash, and its page on the booklog goes (the one deletion that does); that is asked first. */
function confirmDrop(book) {
  const host = book.boeken ? booklogHost() : '';
  sheet.open(h('div', null,
    sheetHead(t('Drop this book?'), displayTitle(book)),
    h('p', { class: 'sheet-note drop-note', text: host ? t('It goes to the Trash, and its page on {host} is deleted. Put back, it is published again.', { host }) : t('It goes to the Trash.') }),
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => openBook(book) }),
      h('button', {
        class: 'btn btn-primary', type: 'button',
        onclick: async () => {
          sheet.close();
          await trashBook(book, { dropped: true });   // refused, it says so and stays: no "Book dropped"
          toast(t('Book dropped'), { action: t('Undo'), onAction: () => putBackBook(book) });
        },
      }, icon('trash'), t('Drop')))));
}

/* How far along a book on the Reading list is. The booklog keeps the page reached (for an
   audiobook: the time left), and that is what a book holds in `pagesRead` / `durationLeft`.
   It can be said as a percentage as well; the two are kept in step through the book's
   length. Which of the two was typed in is the one this read goes by from then on
   (`progressUnit: 'percent'`, with the figure itself in `percentRead`; nothing for the
   other), until the other one is typed in. */

/** Minutes in the booklog's "3u 12m" ("3h 12m" and "3:12" are fine too); null if it isn't a length of time. */
function minutesOf(text) {
  const said = String(text || '').trim().toLowerCase();
  const clock = said.match(/^(\d+):([0-5]\d)$/);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const m = said.match(/^(?:(\d+)\s*(?:u|h|uur|uren))?\s*(?:(\d+)\s*(?:m|min))?$/);
  return m && (m[1] || m[2]) ? Number(m[1] || 0) * 60 + Number(m[2] || 0) : null;
}
/** Minutes as the booklog keeps them: "3u 12m" (`hour` says the hours another way: "3h 12m"). */
const spanOf = (minutes, hour = 'u') => { const hours = Math.floor(minutes / 60), rest = minutes % 60; return hours && rest ? `${hours}${hour} ${rest}m` : hours ? `${hours}${hour}` : `${rest}m`; };
/** A length kept as "3u 12m", said in the chosen language: "3h 12m" in English; what isn't a length as it is. */
const spanText = (kept) => (minutesOf(kept) == null ? kept : spanOf(minutesOf(kept), t('h')));

/** Pages read (audiobook: minutes listened) at `percent` of `total`. */
const doneAt = (percent, total) => Math.round((total * percent) / 100);

/** → { audio, total, done, percent, byPercent }: pages (audiobook: minutes) in all and so far; null where unknown. */
function progressOf(x) {
  // Of a book's read under way: its own progress, the totals of the edition being read.
  // (a book or its flat view: how far it got is the read's, reading.js)
  // Of the edition being read (an audiobook goes by time left, a paperback by pages).
  const book = { ...(x.editions ? look(x, W.editionOf(x, R.editionReading(x))) : x), ...R.progressOf(x) };
  const audio = formatOf(book) === 'audiobook' && !!book.duration;
  const total = audio ? minutesOf(book.duration) : (book.pages > 0 ? book.pages : null);
  const left = audio ? minutesOf(book.durationLeft) : null;
  const done = audio ? (total != null && left != null ? Math.max(0, total - left) : null)
    : (Number.isFinite(book.pagesRead) ? book.pagesRead : null);
  const byPercent = book.progressUnit === 'percent';
  const said = byPercent && Number.isFinite(book.percentRead) ? book.percentRead : null;
  let percent = total && done != null ? Math.min(100, Math.round((done / total) * 100)) : null;
  // The percentage as it was typed, as long as it still is what the booklog has in pages.
  if (said != null && (!total || done == null || doneAt(said, total) === done)) percent = said;
  return { audio, total, done, percent, byPercent };
}

function progressBox(book, again) {
  if (R.readingList(book) !== 'reading') return null;
  if (VISITING) return progressLine(book);
  const { audio, total, percent, byPercent } = progressOf(book);
  const got = R.progressOf(book);
  // The edition the read going on is of: the one it ends with (outside review of 3.16.1, 3.4).
  const reading = W.editionOf(book, R.editionReading(book)) || W.mainEdition(book);
  // With more than one edition: which one is being read, and a way to say it is another.
  const which = several(book) && h('p', { class: 'sheet-note progress-which' },
    t('Reading: {edition}', { edition: editionLine(reading, book) || formatName(formatOf({ ...reading, boeken: book.boeken })) || t('this edition') }), ' ',
    h('button', { class: 'link-btn', type: 'button', text: t('Another one'), onclick: () => chooseEdition(book, reading, async (e) => { R.switchEdition(book, e.id); await saveBook(book); again(); }, again) }));
  const amount = audio
    ? h('input', { name: 'left', value: got.durationLeft ? spanText(got.durationLeft) : '', placeholder: t('3h 12m'), autocomplete: 'off' })
    : h('input', { name: 'page', type: 'number', min: 0, max: total, inputmode: 'numeric', value: got.pagesRead ?? '' });
  const share = h('input', { name: 'percent', type: 'number', min: 0, max: 100, inputmode: 'numeric', value: percent ?? '', 'aria-label': t('Percentage read') });
  const error = errorLine();
  const fail = (input, message) => { error.textContent = message; error.hidden = false; input.focus(); };

  const pageOf = () => (amount.value.trim() === '' ? NaN : Math.round(Number(amount.value)));
  const shareOf = () => (share.value.trim() === '' ? NaN : Math.round(Number(share.value)));

  // Each field follows the other while it is typed in; the one typed in last is the one that counts.
  let typed = null;
  amount.addEventListener('input', () => {
    typed = 'amount';
    error.hidden = true;
    if (!total) return;
    const done = audio ? (minutesOf(amount.value) == null ? NaN : total - minutesOf(amount.value)) : pageOf();
    share.value = done >= 0 && done <= total ? Math.round((done / total) * 100) : '';
  });
  share.addEventListener('input', () => {
    typed = 'percent';
    error.hidden = true;
    if (!total) return;
    const p = shareOf();
    if (!(p >= 0 && p <= 100)) amount.value = '';
    else amount.value = audio ? spanOf(total - doneAt(p, total), t('h')) : doneAt(p, total);
  });

  const fields = [
    h('label', { class: 'field progress-amount' },
      h('span', { text: audio ? t('Time left') : total ? t('Page (of {n})', { n: total }) : t('Page') }), amount),
    h('label', { class: 'field progress-percent' }, h('span', { text: '%' }), share),
  ];
  return h('form', {
    class: 'progress-form', novalidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      const unit = typed || (byPercent ? 'percent' : 'amount');
      if (unit === 'percent') {
        const p = shareOf();
        if (!(p >= 0 && p <= 100)) return fail(share, t('Give a percentage from 0 to 100.'));
        R.updateProgress(book, { percent: p, left: total && audio ? spanOf(total - doneAt(p, total)) : null, pages: total && !audio ? doneAt(p, total) : null });
      } else {
        if (audio) {
          const left = minutesOf(amount.value);
          if (left == null) return fail(amount, t('Give the time left like 3h 12m or 3:12.'));
          if (total && left > total) return fail(amount, t('That is more than the whole book ({n}).', { n: spanText(reading.duration) }));
          R.updateProgress(book, { left: spanOf(left) });
        } else {
          const page = pageOf();
          if (!(page >= 0)) return fail(amount, t('Which page are you on?'));
          if (total && page > total) return fail(amount, t('That is past the last page ({n}).', { n: total }));
          R.updateProgress(book, { pages: page });
        }
      }
      await saveBook(book);
      toast(t('Progress saved'));
      again();
    },
  },
  ...(byPercent ? fields.reverse() : fields),   // what this read goes by comes first
  h('button', { class: 'btn btn-outline', type: 'submit' }, icon('check'), t('Save')),
  error, which);
}

/** How far a read under way is, as a line: a public library's book page. */
function progressLine(book) {
  const { audio, total, done, percent } = progressOf(book);
  const left = R.progressOf(book).durationLeft;
  const amount = audio ? (left && t('{time} to go', { time: spanText(left) }))
    : done != null && (total ? t('Page {page} of {n}', { page: done, n: total }) : t('Page {page}', { page: done }));
  const said = [amount, percent != null && `${percent}%`].filter(Boolean).join(' · ');
  return said ? h('p', { class: 'sheet-note progress-line' }, icon('book-open'), said) : null;
}

/* A book's page takes a little of its cover's colour, as its page in the booklog does: the
   first of the cover's main colours that is neither nearly white nor nearly black, or else
   the darkest. It is worked out here from the picture, once per cover. */

const tints = new Map();   // cover address → '#rrggbb', or '' when it can't be told

function coverTint(src) {
  if (!tints.has(src)) tints.set(src, new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:')) img.crossOrigin = 'anonymous';   // a catalogue that doesn't allow reading its picture gives no colour
    img.onerror = () => resolve('');
    img.onload = () => {
      try {
        if (img.naturalWidth < 8) { resolve(''); return; }
        const w = 40, hgt = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
        const canvas = h('canvas', { width: w, height: hgt });
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, w, hgt);
        const px = ctx.getImageData(0, 0, w, hgt).data;
        const bins = new Map();   // colours that look alike are counted together
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 3] < 200) continue;
          const key = ((px[i] >> 5) << 6) | ((px[i + 1] >> 5) << 3) | (px[i + 2] >> 5);
          const bin = bins.get(key) || bins.set(key, [0, 0, 0, 0]).get(key);
          bin[0]++; bin[1] += px[i]; bin[2] += px[i + 1]; bin[3] += px[i + 2];
        }
        const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        const main = [...bins.values()].sort((a, b) => b[0] - a[0]).slice(0, 8).map(([n, r, g, b]) => {
          const rgb = [r / n, g / n, b / n];
          return { rgb, lum: 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]) };
        });
        const pick = main.find((c) => c.lum >= 0.10 && c.lum <= 0.50) || main.sort((a, b) => a.lum - b.lum)[0];
        resolve(pick ? '#' + pick.rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('') : '');
      } catch { resolve(''); }
    };
    img.src = src;
  }));
  return tints.get(src);
}

async function tintSheet(book) {
  const main = W.mainEdition(book);
  const src = [main.cover, main.thumb].find(Boolean);
  const colour = src ? await coverTint(src) : '';
  if (openedBook !== book || !bookPageOpen()) return;   // another book, or another sheet, by now
  if (colour) $('sheet').style.setProperty('--cover', colour);
  $('sheet').classList.toggle('tinted', !!colour);
}

/** For a book that has no cover, only the small copy of a picture (not kept by the server yet),
 *  or the photograph taken of it in the scanner (`coverPhoto`): a way to the cover's own page
 *  (coverViewer), where better ones are found. A cover chosen there is no photograph any more. */
function coverSearch(book, viewer, ed = W.mainEdition(book)) {
  if (!book.title || (ed.cover && !ed.coverPhoto)) return null;
  return h('button', { class: 'link-btn cover-search', type: 'button', onclick: () => viewer.open() },
    icon('search'), ed.thumb || ed.coverPhoto ? t('Find a better cover') : t('Find a cover'));
}

/* From a book to the one before or after it in the list it was opened from: swipe right or
   left on its page (as on the booklog), the arrow keys, or the two arrows on the page. */

/** The books of the list the open book was opened from, in the order shown; null when it wasn't from a list. */
let trail = null;

function neighbour(book, step) {
  const at = trail ? trail.indexOf(book) : -1;
  return at < 0 ? null : trail[at + step] || null;
}

/** The book whose page is open in the sheet, if that is what the sheet shows. */
let openedBook = null;
const bookPageOpen = () => sheet.isOpen && !!openedBook && !!$('sheetBody').querySelector('.book-page');
/** The open page of `book`, if it is open, as the book is now. Not while something is typed in it (a page number): that is never thrown away. */
function showAgain(book) {
  const now = books.find((b) => b.id === book.id);
  if (bookPageOpen() && !sheet.edited && openedBook?.id === book.id && now) openBook(now);
}

function turnTo(step) {
  const next = bookPageOpen() && neighbour(openedBook, step);
  if (next) openBook(next);
}

function initTurning() {
  let x0 = null, y0 = null;
  const SWIPE = 60;   // px, as on the booklog
  $('sheet').addEventListener('touchstart', (e) => {
    const field = e.target.closest('input, textarea, select');
    [x0, y0] = e.touches.length === 1 && !field ? [e.touches[0].clientX, e.touches[0].clientY] : [null, null];
  }, { passive: true });
  $('sheet').addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(dy) * 1.5) return;   // not a sideways swipe
    turnTo(dx > 0 ? -1 : 1);
  }, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !bookPageOpen()) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowLeft') turnTo(-1);
    else if (e.key === 'ArrowRight') turnTo(1);
  });
}

/** `rows`: the list the book is opened from (null: from none); left out, it stays what it was. */
function openBook(book, rows) {
  // From a form opened on a book's page: back over that step first, and then this page.
  if (sheet.stepBack(() => openBook(book, rows))) return;
  if (rows !== undefined) trail = rows;
  openedBook = book;
  // The book as the shelf has it: deleted for good and restored meanwhile, it is another object.
  const again = () => { const now = books.find((b) => b.id === book.id); if (now) openBook(now); else sheet.close(); };
  const before = neighbour(book, -1), after = neighbour(book, 1);
  const turn = (other, name, label) => h('button', { class: 'icon-btn', type: 'button', 'aria-label': label, title: label, disabled: !other, onclick: () => openBook(other) }, icon(name));
  const main = W.mainEdition(book);
  const b = look(book, main);
  const multi = several(book);
  // With more than one read, or more than one edition, each read says which edition it was: its cover and a line about it.
  const shownEditions = multi || R.reviewsOf(book).filter((r) => r.date).length > 1;
  // The book's reads (as kept since 3.13.0): each time it was read or is being read, with its dates,
  // edition and review; the book's sentence on its own. A read's review is edited by the read's id
  // (reading.js reviewById: what it says, as a review).
  const asReads = W.readsView(book);   // the book itself: read here, never changed here
  const reviewOf = (id) => R.reviewById(book, id);
  const sentenceReview = R.reviewById(book, asReads.synopsisRef?.id ?? asReads.reads.find((x) => x.sentence)?.id ?? `${book.id}-sentence`);
  const readText = (read) => {
    const day = (d) => d && longDate(d);
    const when = read.state === 'reading' ? (read.started ? t('Reading since {day}', { day: day(read.started) }) : t('Reading'))
      : read.state === 'planned' ? t('To read')
      : [isDay(read.started) && isDay(read.date) && read.started < read.date ? dayRange(read.started, read.date) : day(read.date), read.state === 'abandoned' && t('Did not finish')].filter(Boolean).join(' · ') || t('Read, not when');
    return [when, read.review?.rating != null && `★ ${read.review.rating}`, read.review?.draft && t('review begun')].filter(Boolean).join(' · ');
  };
  const readEl = (read) => {
    const review = reviewOf(read.id);
    const e = shownEditions && W.editionOf(book, read.ed);
    const line = e && editionLine(e, multi ? book : undefined);
    const text = read.review?.text;
    return h('article', { class: 'review' },
      h('div', { class: 'review-head' },
        e && (e.cover || e.thumb) && coverEl(look(book, e)),
        h('div', { class: 'review-what' },
          h('span', { text: readText(read) }),
          line && h('small', { text: line }),
          // Each read its own way into the journal, at its days (Rond deze datum).
          !VISITING && inJournal(read) && h('button', { class: 'link-btn read-around', type: 'button', text: t('Around this date'), onclick: () => aroundRead(book, read) })),
        // A read with a review has it edited here; a read that ended without one (marked as read, nothing said) has one added here.
        !VISITING && review && (read.review || (read.date && read.state !== 'reading' && read.state !== 'planned')) && h('button', {
          class: 'icon-btn', type: 'button', 'aria-label': read.review ? t('Edit review') : t('Add review'), title: read.review ? null : t('Add review'),
          onclick: () => openReviewForm(book, review, again),
        }, icon('pencil')),
        // Read, not when (only its list says it): its day, a year or words are given here, starting from no day.
        !VISITING && !review && read.state === 'finished' && !read.date && h('button', {
          class: 'icon-btn', type: 'button', 'aria-label': t('Add review'), title: t('Add review'),
          onclick: () => openReviewForm(book, null, again, { dateless: true }),
        }, icon('pencil'))),
      text && h('div', { class: 'prose' }, renderMarkdown(text)));
  };
  const order = (x) => (x.state === 'reading' || x.state === 'planned' ? '9' : x.date ? `5${x.date}` : '1');
  // A read meant only (To read, nothing written yet) is said by the book's lists already.
  const shownReads = asReads.reads.filter((x) => !(x.state === 'planned' && !x.review)).sort((a, b) => (order(a) < order(b) ? 1 : order(a) > order(b) ? -1 : 0));
  const synopsisEl = asReads.synopsis && h('article', { class: 'review synopsis' },
    h('div', { class: 'review-head' },
      // Called a note, as before 3.0: it may be the assistant's sentence or words of your own.
      h('div', { class: 'review-what' }, h('span', { text: t('Note') })),
      !VISITING && sentenceReview && h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Edit review'), onclick: () => openReviewForm(book, sentenceReview, again) }, icon('pencil'))),
    h('div', { class: 'prose' }, renderMarkdown(asReads.synopsis)));
  // Who made it: the writers, then the others by what they did. With several editions, those on
  // every edition; a voice or a translator is named with their edition.
  const others = contributorsIn(multi ? peopleSplit(book).common : peopleOf(b));
  const addEdition = () => openAdd(false, { into: book, back: again });

  const viewer = coverViewer(book, again, main);
  sheet.open(h('div', { class: 'book-page' },
    h('div', { class: 'page-head' },
      viewer,
      h('div', { class: 'page-title' },
        h('h2', { class: 'sheet-title', text: displayTitle(book) }),
        book.originalTitle && W.fold(book.originalTitle) !== W.fold(book.title) && h('p', { class: 'page-original', lang: book.originalLanguage || null, text: book.originalTitle }),
        // Each name leads to all of that person's books.
        book.author && h('p', { class: 'page-author' }, authorsOf(book).flatMap((name, i) => [i > 0 && ', ', personLink(name)])),
        others.length > 0 && h('p', { class: 'page-people' },
          others.flatMap(([role, names], i) => [i > 0 && ' · ', `${roleText(role)}: `, ...names.flatMap((name, j) => [j > 0 && ', ', personLink(name)])])),
        seriesLine(book) && h('button', {
          class: 'link-btn page-series', type: 'button', text: seriesLine(book),
          onclick: () => leaveFor({ series: book.series }),
        }),
        metaLine(b) && h('p', { class: 'book-meta', text: metaLine(b, undefined, { words: true }) }),
        // What it is in and about, quietly: the language and categories, then the tags.
        (b.language || book.originalLanguage || book.categories?.length > 0 || book.tags?.length > 0 || book.reference) && h('p', { class: 'book-meta page-about' },
          [languageLine(b, book), ...(book.categories || []).map(categoryName), book.reference && t('reference work')].filter(Boolean).join(' · '),
          book.tags?.length > 0 && h('span', { text: (b.language || book.originalLanguage || book.categories?.length ? ' · ' : '') }, book.tags.flatMap((slug, i) => [i > 0 && ', ', tagLink(slug)]))),
        listTags(book, null, !VISITING && ((list) => openPlaces(book, list, again))),
        !VISITING && coverSearch(book, viewer, main)),
      h('div', { class: 'page-corner' },
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Close'), onclick: () => sheet.close() }, icon('x')),
        (before || after) && h('div', { class: 'page-turn' }, turn(before, 'back', t('Previous book')), turn(after, 'forward', t('Next book'))))),
    !VISITING && asideNote(book, again),
    !VISITING && sourceNote(book, false, again),
    progressBox(book, again),
    !VISITING && bookActions(book, again),
    !VISITING && twinsSection(book, again),
    multi && h('div', { class: 'sheet-section editions' },
      h('div', { class: 'section-head' },
        h('h3', { text: t('Editions') }),
        !VISITING && h('button', { class: 'link-btn', type: 'button', onclick: addEdition }, icon('plus'), t('Add another edition'))),
      editionsOf(book).map((e) => editionRow(book, e, again))),
    (!VISITING || shownReads.length > 0 || synopsisEl) && h('div', { class: 'sheet-section reads' },
      h('div', { class: 'section-head' },
        h('h3', { text: t('Reads') }),
        !VISITING && h('div', { class: 'section-links' },
          readNotWhen(book, again),
          h('button', { class: 'link-btn', type: 'button', onclick: () => openReviewForm(book, reviewTarget(book), again) }, icon('plus'), t('Add review')))),
      synopsisEl,
      shownReads.length ? shownReads.map(readEl) : !synopsisEl && h('p', { class: 'sheet-note', text: t('No reads logged.') })),
    VISITING ? keepForMyself(book)
      : h('button', { class: 'btn btn-outline btn-block page-edit', type: 'button', onclick: () => openBookForm({ book, back: again }) }, icon('pencil'), t('Edit details')),
    // Where its details came from (openSources); signed in, what the server kept of it before (openHistory).
    !VISITING && books.includes(book) && h('p', { class: 'page-history' },
      h('button', { class: 'link-btn', type: 'button', text: t('Where details come from'), onclick: () => openSources(book, again) }),
      sync.user && ' · ',
      sync.user && h('button', { class: 'link-btn', type: 'button', text: t('Earlier versions'), onclick: () => openHistory(book, again) }))),
  null, { page: () => { const now = books.find((x) => x.id === book.id); if (now) openBook(now); else sheet.close(); } });
  $('sheet').classList.toggle('have-go', haveOf(b) === 'go');   // its bookmark hangs over the page
  tintSheet(book);
  // The open book is in the address, so it can be sent to someone and comes back on a reload.
  // Its page is a step of its own in history: Back closes it, and turning to another book
  // replaces it rather than adding a step.
  history.replaceState(history.state, '', addressOf({ book: book.id }));
}

/** Opens the book the address names with `book=` (a reload, a link sent). `retry`: the shelf may not have synced it yet. */
async function openAddressedBook(retry = true) {
  const id = view.book;
  if (!id) return;
  view.book = null;
  let book = books.find((b) => b.id === id);
  if (!book && retry && sync.user && navigator.onLine !== false) {
    await runSync();
    book = books.find((b) => b.id === id);
  }
  // The address is the list's again, and the book's page a step on top of it.
  history.replaceState(history.state, '', addressOf());
  if (book) openBook(book, shown.rows.includes(book) ? shown.rows : null);
  else toast(VISITING ? t('That book isn’t in this library') : t('That book isn’t on your shelf'));
}

/** An edition in the Editions section of its book's page: its cover, a line about it, the lists it is on, when it was read. Tapping it opens its sheet. */
function editionRow(book, e, again) {
  const reads = R.reviewsOf(book).filter((r) => r.ed === e.id && r.date).sort((x, y) => (x.date < y.date ? -1 : 1))
    .map((r) => shortMonthAndYear(new Date(`${r.date}T12:00:00`)));
  const reading = W.OPEN.includes(R.readingList(book)) && (W.editionOf(book, R.editionReading(book)) || W.mainEdition(book)) === e;
  const tags = listsOf({ ...book, lists: {}, reads: [] }, e).map(({ list, note }) => (note ? `${listName(list)}: ${note}` : listName(list)));
  return h(VISITING ? 'div' : 'button', VISITING ? { class: 'edition-row' } : { class: 'edition-row', type: 'button', onclick: () => openEditionForm(book, e, { back: again }) },
    coverEl(look(book, e)),
    h('span', { class: 'review-what' },
      h('span', { text: editionLine(e, book) || formatName(formatOf({ ...e, boeken: book.boeken })) || t('Edition') }),
      (reading || reads.length > 0) && h('small', { text: [reading && (VISITING ? t('being read') : t('reading this one')), reads.join(' · ')].filter(Boolean).join(' · ') }),
      tags.length > 0 && h('span', { class: 'book-tags' }, tags.map((text) => h('span', { class: 'tag', text })))),
    !VISITING && icon('chevron'));
}

/** The book's undated review: one begun while reading (`begun`), or its sentence. Finishing the read completes it. */
const inProgress = R.undated;
/**
 * The review Add review is for. While a book is being read (again), the read going on: the review
 * begun for it, else a new one, never an earlier read (review of 3.0.1: a reread's review went to the
 * read of 2023, and would have been published to that post). Otherwise the latest read that has
 * only its date (marked as read, nothing said), else a new one. Each earlier read has its own.
 */
const reviewTarget = R.reviewTarget;

/** Write a review, or change one. `back` shows the book's page again. */
/** `finish`: this review is of the read just finished; saving it also puts the book on Read. */
function openReviewForm(book, review, back, { finish = false, draft = null, dateless = false } = {}) {
  const isNew = !review;
  const today = W.localDay();
  const text = h('textarea', { name: 'text', rows: 9, class: 'review-text', autocapitalize: 'sentences' });
  // What is typed is kept on this device as it is typed (reviewDraft), until a save of it is
  // read back from the shelf: nothing written is lost to a closed tab, a crash or a save that
  // didn't take. Opening the review again brings back what was not saved.
  const draftKey = `${book.id}/${review?.id || (finish ? 'finish' : 'new')}`;
  // What the form opens with when nothing was kept: a kept draft that differs from it in any field
  // (text, reading date, rating, edition) is brought back whole, not just its text (review of 2.52.2).
  const base = {
    text: review?.text || '',
    date: review?.date || (!dateless && (finish || (!review && R.readingList(book) === 'read')) ? today : ''),
    rating: String(review?.rating ?? ''),
    ed: (W.editionOf(book, review?.ed) || W.mainEdition(book))?.id,
    // The day the read started: of the read edited (one only its list speaks of, too), or of the one going on.
    started: R.startShown(book, review?.id ?? (dateless ? R.listedRead(book)?.id : null), { going: finish || (R.readingList(book) === 'reading' && !review?.date) }),
  };
  const kept = !draft && reviewDraft.get(draftKey);
  const differs = (k) => Object.keys(base).some((f) => f in k && String(k[f] ?? '') !== String(base[f] ?? ''));
  const restored = kept && differs(kept) ? kept : null;
  if (kept && !restored) reviewDraft.drop(draftKey);
  const from = draft || (restored && { ...base, ...restored });
  text.value = from ? from.text : base.text;
  // Reading date and rating are both optional; a book that was just read most likely was read today.
  // Written while still reading (a new review, or one not yet finished): it has no reading date, and
  // stays with the read until that is finished, when Mark as read gives it its date (publish.py
  // holds such a review back from the booklog as well).
  const midway = !finish && R.readingList(book) === 'reading' && !review?.date;
  // The read going on as the form opened: if it ends elsewhere while the form is open (another tab
  // marks the book as read), what is saved goes into it as ended, with its day (review of 3.18.0, 2.1).
  const goingId = midway ? R.readGoingOn(book)?.id ?? null : null;
  // A read remembered by its year says only that (case 2 of docs/plans/app-on-reads-plan.md): the
  // field takes a whole day, or with Only the year, a year.
  const opened = from ? from.date : base.date;
  let yearOnly = /^\d{4}$/.test(opened || '');
  const date = h('input', { name: 'date', type: 'date', max: today, value: yearOnly ? '' : opened });
  const year = h('input', { name: 'year', type: 'number', min: 1900, max: Number(today.slice(0, 4)), step: 1, inputmode: 'numeric', placeholder: today.slice(0, 4), value: yearOnly ? opened : '' });
  const dateValue = () => (yearOnly ? year.value.trim() : date.value);
  date.setAttribute('aria-label', t('Read on'));
  year.setAttribute('aria-label', t('Read in'));
  // When it started: optional, and one Folio got wrong (it takes the day a book went to Reading) can be
  // corrected or taken off. Not asked of a read known by its year only.
  const started = h('input', { name: 'started', type: 'date', 'aria-label': t('Started on'), max: today, value: (from ? from.started : base.started) || '' });
  const notKnown = h('button', { class: 'link-btn date-swap', type: 'button', text: t('Not known'), onclick: () => { started.value = ''; started.dispatchEvent(new Event('input')); started.focus(); } });
  const drawNotKnown = () => { notKnown.hidden = !started.value; };
  started.addEventListener('input', drawNotKnown);
  drawNotKnown();
  const startField = h('div', { class: 'field date-field' }, h('span', { text: t('Started on') }), started, notKnown);
  const dateField = h('div', { class: 'field date-field' });
  const drawDate = () => {
    startField.hidden = yearOnly && !midway;
    drawDateField();
  };
  const drawDateField = () => fill(dateField,
    h('span', { text: yearOnly ? t('Read in') : t('Read on') }),
    yearOnly ? year : date,
    h('button', {
      class: 'link-btn date-swap', type: 'button', text: yearOnly ? t('A day') : t('Only the year'),
      onclick: () => {
        yearOnly = !yearOnly;
        if (yearOnly && date.value) year.value = date.value.slice(0, 4);
        if (!yearOnly && /^\d{4}$/.test(year.value.trim())) date.value = '';
        drawDate();
        (yearOnly ? year : date).focus();
      },
    }));
  drawDate();
  const rating = h('input', { name: 'rating', type: 'number', min: 0, max: 10, step: 1, inputmode: 'numeric', placeholder: '–', value: from ? from.rating : base.rating });
  const error = errorLine();

  const broughtBack = h('p', { class: 'sheet-note', hidden: true });

  // The edition read: one of the book's (a new read is of its main one), or another one, added on the way.
  let chosen = W.editionOf(book, from?.ed ?? review?.ed) || W.mainEdition(book);
  const again = (ed, open = true) => openReviewForm(book, review, back, { finish, dateless, draft: { text: text.value, date: dateValue(), started: started.value, rating: rating.value, ed: (ed || chosen).id, open } });
  const box = h('details', { class: 'edition-box', open: !!draft?.open });
  const current = () => (chosen = W.editionOf(book, chosen?.id) || W.mainEdition(book));
  const drawBox = () => current() && fill(box,
    h('summary', null, h('span', { text: t('Edition read') }), h('small', { text: editionLine(chosen, several(book) ? book : undefined) || t('Not said') })),
    h('div', { class: 'edition-choice' },
      editionsOf(book).map((e) => h('button', {
        class: 'edition-pick', type: 'button', 'aria-pressed': String(e === chosen),
        onclick: () => { chosen = e; drawBox(); },
      }, coverEl(look(book, e)), h('span', { class: 'review-what' },
        h('span', { text: editionLine(e, book) || formatName(formatOf({ ...e, boeken: book.boeken })) || t('Edition') }),
        e === W.mainEdition(book) && several(book) && h('small', { text: t('the main one') }))))),
    h('div', { class: 'edition-links' },
      h('button', { class: 'link-btn', type: 'button', onclick: () => openEditionForm(book, null, { back: () => again(), from: chosen, onSaved: (e) => again(e) }) }, icon('plus'), t('Another edition…')),
      h('button', { class: 'link-btn', type: 'button', onclick: () => openEditionForm(book, chosen, { back: () => again() }) }, icon('pencil'), t('Edit this edition'))));
  drawBox();

  async function submit(e) {
    e.preventDefault();
    const clean = (v) => String(v ?? '').replace(/\r\n?/g, '\n').trim();
    const starsOf = (v) => (String(v).trim() === '' ? null : Math.round(Number(v)));
    // Everything the form shows, and what it showed when it opened (the read as stored then).
    const opening = { date: base.date || '', rating: starsOf(base.rating), text: clean(base.text), ed: base.ed, started: base.started };
    const all = { date: (!midway && dateValue()) || '', rating: starsOf(rating.value), text: clean(text.value), ed: current().id,
      started: startField.hidden ? opening.started : started.value };
    const fail = (message, input) => { error.textContent = message; error.hidden = false; input.focus(); };
    // A day half typed reads as no day at all: never taken for one left out or taken off.
    const half = [!startField.hidden && started, !midway && !yearOnly && date].find((x) => x && x.validity.badInput);
    if (half) return fail(t('That day isn’t complete.'), half);
    const wrong = R.reviewProblem(all, opening, { today, yearOnly, finish, midway, isNew });
    if (wrong) {
      const [message, input] = {
        rating: [t('A rating goes from 0 to 10.'), rating],
        year: [t('A year, such as {year}.', { year: today.slice(0, 4) - 10 }), year],
        ahead: [t('It can’t have started on a day still to come.'), started],
        order: [t('It can’t have started after the day it was read.'), started],
        nothing: [t('Write something, or give a reading date or a rating.'), text],
      }[wrong.problem];
      return fail(message, input);
    }
    // The review is written into the book as the shelf has it now, found by its id: never into a
    // copy this form was handed earlier that the shelf no longer holds.
    const live = books.find((b) => b.id === book.id) || book;
    // Restored since, the words go on the book as it was restored, found by its id: nothing of the old one is written.
    const erasedNow = await erasedSince(live);
    if (erasedNow) return fail(erasedNow, text);
    // The other of the two days was changed meanwhile (another tab), and doesn't go with this one: the form
    // takes it over, so that both can be seen and either changed, and nothing is saved yet.
    const clash = R.datesClash(live, all, opening, { review, goingId, midway, finish });
    if (clash) {
      if (clash.ended && !midway) { yearOnly = false; base.date = date.value = clash.date; drawDate(); }
      if (!clash.ended) { base.started = started.value = clash.started; drawNotKnown(); }
      keep();
      return fail(clash.ended ? t('The day it was read was changed meanwhile, to {date}. It can’t have started after that.', { date: longDate(clash.date) })
        : t('The day it started was changed meanwhile, to {date}. It can’t have been read before that.', { date: longDate(clash.started) }), clash.ended ? started : date);
    }
    const { target, read, ended, fields: data } = R.saveReview(live, all, opening, { review, goingId, midway, finish, dateless, group: readingGroup(), id: newId() });
    // Refused by the storage: the book is as it was stored (writeBooks), the words stay in the form.
    const fine = await saveBook(live).then(() => true, () => false);
    if (!fine) return fail(t('That didn’t save: your text is still here, and kept on this device. Try Save again, or copy it somewhere safe.'), text);
    // Read back from the shelf: only once text, date and rating are there as typed is the draft let go
    // (the edition may be settled to another one of the same book, works.js).
    const startChanged = all.started !== opening.started;
    const saved = (target || startChanged) && (await DB.get(live.id).catch(() => null));
    const stored = saved && target && R.reviewById(saved, target.id);
    const startKept = !startChanged || !read || (saved && (R.readById(saved, read.id)?.started || '') === (read.started || ''));
    if (!startKept || (target && (!stored || ['text', 'date', 'rating'].some((f) => f in data && (stored[f] ?? null) !== (data[f] ?? null))))) {
      return fail(t('That didn’t save: your text is still here, and kept on this device. Try Save again, or copy it somewhere safe.'), text);
    }
    reviewDraft.drop(draftKey);
    back();
    if (ended) toast(t('It was marked as read meanwhile: your review is with that read.'), { ms: 6000 });
  }

  async function remove() {
    // A read with a page on the booklog stays until that page is taken off (below); the booklog holds what you read.
    if (review.boeken) { onTheBooklog(again, 1); return; }
    const before = structuredClone(book);
    binReview(book, review);
    await saveBook(book);
    back();
    toast(t('Review in the Trash'), { action: t('Undo'), onAction: async () => { await putBack(book, before); if (sheet.isOpen) back(); } });
  }
  // Taking this read's page off the booklog (logged by mistake, say): the read stays here, and is
  // never published again (shelf/publish.py: unpublish). Then it can be deleted.
  const host = !isNew && review.boeken && book.boeken && booklogHost();
  const leaving = host && (book.unpublish || []).includes(review.boeken);
  const unpublish = host && h('button', {
    class: 'link-btn quiet-action', type: 'button', disabled: leaving,
    onclick: async () => {
      book.unpublish = [...new Set([...(book.unpublish || []), review.boeken])];
      await saveBook(book);
      again();
      toast(t('It goes from {host} within a few minutes.', { host }), { action: t('Undo'), onAction: async () => {
        book.unpublish = (book.unpublish || []).filter((slug) => slug !== review.boeken);
        if (!book.unpublish.length) delete book.unpublish;
        await saveBook(book);
        if (sheet.isOpen) again();
      } });
    },
  }, leaving ? t('Being taken off {host}…', { host }) : t('Remove this read from {host}', { host }));

  const form = h('form', { novalidate: true, onsubmit: submit },
    sheetHead(finish ? t('Finished it') : isNew ? t('New review') : t('Edit review'), displayTitle(book)),
    h('label', { class: 'field' }, h('span', { text: t('Review') }), text),
    h('p', { class: 'sheet-note md-hint', text: t('Markdown works: *italic*, **bold**, > quote, [link](https://…).') }),
    h('div', { class: 'field-row dates' },
      !midway && dateField,
      h('label', { class: 'field' }, h('span', { text: t('Rating (0–10)') }), rating),
      startField),
    midway && h('p', { class: 'sheet-note', text: t('You are still reading it: the review stays with this read, and goes along when you mark the book as read.') }),
    finish && review && !review.begun && h('p', { class: 'sheet-note', text: t('This is the book’s sentence, the text of its page until you review it. Make it your review, or save it as it is.') }),
    box,
    broughtBack,
    unpublish,
    h('div', { class: 'btn-row sheet-actions' },
      error,
      !isNew && !finish && h('button', { class: 'btn btn-quiet btn-danger', type: 'button', 'aria-label': t('Delete review'), onclick: remove }, icon('trash')),
      // Cancel and the × get here only once you have said to throw away what was typed (askDiscard).
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => { reviewDraft.drop(draftKey); back(); } }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), t('Save'))));
  const keep = () => reviewDraft.set(draftKey, { text: text.value, date: dateValue(), started: started.value, rating: rating.value, ed: chosen?.id, at: new Date().toISOString() });
  for (const field of [text, started, date, year, rating]) field.addEventListener('input', keep);
  if (draft) keep();   // drawn again for another edition: that choice is kept too
  sheet.open(form, () => reviewDraft.drop(draftKey));   // closed (×, Back) after saying to throw it away
  if (draft || restored) sheet.edited = true;   // what was typed is still there (drawn again, or brought back)
  if (restored) {
    broughtBack.textContent = t('Brought back: what you wrote on {when} and did not save. Save keeps it.', { when: new Date(restored.at).toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) });
    broughtBack.hidden = false;
  }
  if ((isNew && !draft) || restored) text.focus();
}

/** Choose one of a book's editions (the one being read, say). `onPick(edition)`; `back` for Cancel. */
function chooseEdition(book, current, onPick, back) {
  sheet.open(h('div', null,
    sheetHead(t('Which edition?'), displayTitle(book)),
    h('div', { class: 'edition-choice' }, editionsOf(book).map((e) => h('button', {
      class: 'edition-pick', type: 'button', 'aria-pressed': String(e === current), onclick: () => onPick(e),
    }, coverEl(look(book, e)), h('span', { class: 'review-what' }, h('span', { text: editionLine(e, book) || t('Edition') }))))),
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: back }))));
}

/* ───────────────────────── Managing lists ───────────────────────── */

function openLists() {
  const move = async (from, to) => {
    [lists[from], lists[to]] = [lists[to], lists[from]];
    for (const [order, list] of lists.entries()) {
      if (list.order === order) continue;
      list.order = order;
      touchList(list.id, list);
      await DB.lists.put(list).catch(storageFailed);
    }
    renderLibrary();
    draw();
  };
  const other = lang === 'nl' ? 'en' : 'nl';
  const row = (list, i) => {
    const second = !FIXED.has(list.id) && listWordIn(list.name, other);
    return h('div', { class: 'list-row' },
      h(FIXED.has(list.id) ? 'div' : 'button', FIXED.has(list.id) ? { class: 'list-name' } : { class: 'list-name', type: 'button', onclick: () => openListForm(list) },
        h('span', { text: listName(list) }),
        h('small', { text: [FIXED.has(list.id) ? t('Part of the app') : second && second !== listName(list) ? second : '',
          list.group && t('One of: {set}', { set: show(list.group) }), list.noteLabel && t('Note: {label}', { label: show(list.noteLabel) }),
          sharing?.enabled && list.public === true && t('Public')].filter(Boolean).join(' · ') })),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Move {list} up', { list: listName(list) }), disabled: i === 0, onclick: () => move(i, i - 1) }, icon('up')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Move {list} down', { list: listName(list) }), disabled: i === lists.length - 1, onclick: () => move(i, i + 1) }, icon('down')));
  };
  function draw() {
    const lacking = listWordsLacking();
    sheet.open(h('div', { class: 'words-page' },
      pageHead(t('Lists'), plural(lists.length, 'list')),
      lacking.length > 0 && canTranslate() && h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => suggestListWords(draw) }, icon('sparkles'),
        t('Suggest the {n} missing names', { n: lacking.length })),
      h('div', { class: 'list-rows' }, lists.map(row)),
      h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openListForm() }, icon('plus'), t('New list')),
      h('p', { class: 'sheet-note', text: t('Tap a list to rename it, in English and in Dutch, or change how it works. The reading lists are part of the app.') })));
  }
  draw();
}

/** Add a list, or edit one: its names in both languages, its either-or set, the note its books can carry. */
function openListForm(list) {
  const isNew = !list;
  const name = bilingualField(t('Name'), list?.name, { autofocus: isNew });
  const noteLabel = bilingualField(t('Note'), list?.noteLabel, { placeholder: t('e.g. Lent to') });
  const error = errorLine();

  // Either-or sets: on its own, one of the sets that exist, or a new one. A set has names too.
  const NEW = Symbol('new set');
  let group = list?.group || '';
  const groupThen = group;
  const sets = [...new Set(lists.map((l) => l.group).filter(Boolean))];
  const setNames = new Map([[NEW, bilingualField(t('Name of the new set'), '', { placeholder: t('e.g. Wishlist priority') })],
    ...sets.map((g) => [g, bilingualField(t('Name of the set'), g)])]);
  const setName = h('div', { class: 'set-name' });
  const setChips = h('div', { class: 'chips' });
  const drawSets = () => {
    const chip = (value, text) => h('button', {
      class: 'chip', type: 'button', text, 'aria-pressed': String(group === value),
      onclick: () => { group = value; drawSets(); if (value === NEW) setNames.get(NEW).focus(); },
    });
    setChips.replaceChildren(chip('', t('On its own')), ...sets.map((g) => chip(g, show(g))), chip(NEW, t('New set…')));
    fill(setName, group ? setNames.get(group).el : null);
  };
  drawSets();

  async function submit(e) {
    e.preventDefault();
    const fail = (message, field) => { error.textContent = message; error.hidden = false; field?.focus(); };
    // What was left alone is as the list has it by now (a sync may have changed it): forms.js.
    const names = name.now(list?.name), notes = noteLabel.now(list?.noteLabel), set = group ? setNames.get(group).now(group === NEW ? '' : group) : null;
    const stored = list?.name || names[lang] || names.en || names.nl;
    if (!stored) return fail(t('A list needs a name.'), name);
    const shown = names[lang] || stored;
    if (lists.some((l) => l !== list && fold(listName(l)) === fold(shown))) return fail(t('There is already a list with that name.'), name);
    if (group === NEW && !(set.en || set.nl)) return fail(t('Give the new set a name, or pick “On its own”.'), setNames.get(NEW));
    const word = group === NEW ? set[lang] || set.en || set.nl : group;
    const groupStored = list && group === groupThen ? list.group || '' : word;
    const noteStored = list && !noteLabel.touched() ? list.noteLabel || '' : notes.en || notes.nl ? list?.noteLabel || notes[lang] || notes.en || notes.nl : '';
    await saveListWord(stored, names);
    if (word) await saveListWord(word, set);
    if (noteStored) await saveListWord(noteStored, notes);
    const target = list || { id: newId(), order: lists.reduce((max, l) => Math.max(max, l.order ?? 0), -1) + 1 };
    Object.assign(target, { name: stored, group: groupStored, noteLabel: noteStored });
    await saveList(target);
    openLists();
  }

  function remove() {
    const count = books.filter((b) => shelves(b)[list.id]).length;
    removeList(list);
    openLists();
    // The books keep their place on the list, so undoing brings everything back.
    toast(count
      ? t('Deleted “{list}” — the {n} on it stay on your shelf', { list: listName(list), n: plural(count, 'book') })
      : t('Deleted “{list}”', { list: listName(list) }), { action: t('Undo'), onAction: () => saveList(list) });
  }

  sheet.open(h('form', { class: 'words-page', novalidate: true, onsubmit: submit },
    pageHead(isNew ? t('New list') : t('Edit list'), null, openLists),
    name.el,
    h('div', { class: 'sheet-section' },
      h('h3', { text: t('Either-or') }),
      setChips,
      setName,
      h('p', { class: 'sheet-note', text: t('Lists in the same set are either-or: putting a book on one takes it off the others, like To read, Reading and Read. A list on its own can hold any book.') })),
    h('div', { class: 'sheet-section' },
      noteLabel.el,
      h('p', { class: 'sheet-note', text: t('Optional. If you name a note here, each book on this list can carry one — who you lent it to, where you left it.') })),
    h('div', { class: 'btn-row sheet-actions' },
      error,
      !isNew && h('button', { class: 'btn btn-quiet btn-danger', type: 'button', 'aria-label': t('Delete list'), onclick: remove }, icon('trash')),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => openLists() }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), isNew ? t('Add list') : t('Save')))));
  if (isNew) name.focus();
}

/**
 * A name in two languages: the app's first. `stored`: the word as kept (a list's name, a set's,
 * a note's label), whose names fill the fields. With the assistant, the other language can be
 * suggested from the first; nothing is kept until the form is saved. → { el, value(), now(word), touched(), focus() }
 */
function bilingualField(label, stored, { placeholder = '', autofocus = false } = {}) {
  const first = lang, second = lang === 'nl' ? 'en' : 'nl';
  const tag = { en: t('English'), nl: t('Dutch') };
  const input = (code, value) => h('input', { name: `${label}-${code}`, value: value || '', placeholder: code === first ? placeholder : '', lang: code, autocomplete: 'off', autocapitalize: 'sentences', 'aria-label': `${label} (${tag[code]})` });
  const inputs = { [first]: input(first, stored ? show(stored) : ''), [second]: input(second, stored ? listWordIn(stored, second) : '') };
  const note = h('p', { class: 'sheet-note', hidden: true });
  const suggest = canTranslate() && h('button', {
    class: 'link-btn', type: 'button',
    onclick: async (e) => {
      const button = e.currentTarget;
      const [from, to] = inputs[first].value.trim() ? [first, second] : [second, first];
      const word = inputs[from].value.trim();
      if (!word) { inputs[first].focus(); return; }
      button.disabled = true;
      try {
        const got = (await api('translate', { kind: 'list', to, words: [{ word }] })).words?.[0]?.translation;
        if (got) { inputs[to].value = got; note.textContent = t('Suggested by the assistant. Change it if it isn’t right; it is kept only when you save.'); note.hidden = false; }
        else toast(t('The assistant had nothing to suggest.'));
      } catch (err) { toast(err.message); }
      finally { button.disabled = false; }
    },
  }, icon('sparkles'), t('Suggest the other'));
  const el = h('div', { class: 'field bilingual' },
    h('span', { text: label }),
    h('div', { class: 'field-row' }, [first, second].map((code) => h('label', { class: 'lang-input' }, inputs[code], h('small', { text: tag[code] })))),
    note,
    suggest);
  const clean = (x) => x.value.replace(/\s+/g, ' ').trim();
  const value = () => ({ en: clean(inputs.en), nl: clean(inputs.nl) });
  const opened = value();
  const touched = () => Object.keys(F.changedIn(opened, value())).length > 0;
  /** The names to keep for the word `word` as it is by now: the ones changed here, the others as they are. */
  const now = (word) => F.namesNow(Object.fromEntries(['en', 'nl'].map((code) => [code, (word && listWordIn(word, code)) || opened[code]])), opened, value());
  return { el, value, now, touched, focus: () => inputs[first].focus(), autofocus };
}

/** Keeps the names of a list word; a standard word left as the app says it gets no record. */
async function saveListWord(stored, names) {
  if (!stored) return;
  const id = `list:${stored}`, prior = terms.find((x) => x.id === id);
  const as = { en: listWordIn(stored, 'en', true), nl: listWordIn(stored, 'nl', true) };
  if (!prior && names.en === as.en && names.nl === as.nl) return;
  if (prior && prior.en === names.en && prior.nl === names.nl) return;
  await saveTerm({ ...(prior || { id, kind: 'list', value: stored }), en: names.en, nl: names.nl });
}

/** The list words (names of lists, sets, notes) that have no name in one of the languages. */
function listWordsLacking() {
  const words = new Set();
  for (const l of lists) {
    if (!FIXED.has(l.id)) words.add(l.name);
    if (l.group && l.group !== READING) words.add(l.group);
    if (l.noteLabel) words.add(l.noteLabel);
  }
  return [...words].filter((w) => w && (!listWordIn(w, 'en') || !listWordIn(w, 'nl')));
}

/** Asks the assistant for the missing names of list words, to accept one by one. */
async function suggestListWords(back) {
  const these = listWordsLacking();
  const body = h('div', { class: 'list-rows' }, h('p', { class: 'sheet-note', text: t('Asking the assistant…') }));
  sheet.open(h('div', { class: 'roles-sheet' },
    pageHead(t('Suggested names'), t('Nothing is kept until you accept it.'), back),
    body,
    h('div', { class: 'btn-row sheet-actions' }, h('button', { class: 'btn btn-outline', type: 'button', text: t('Back'), 'data-cancel': true, onclick: back }))));
  const proposals = [];
  try {
    for (const to of ['en', 'nl']) {
      const from = to === 'en' ? 'nl' : 'en';
      const asked = these.filter((w) => !listWordIn(w, to)).map((w) => ({ stored: w, word: listWordIn(w, from) || w }));
      if (!asked.length) continue;
      const got = (await api('translate', { kind: 'list', to, words: asked.map((a) => ({ word: a.word })) })).words || [];
      for (const g of got) { const a = asked.find((x) => x.word === g.word); if (a) proposals.push({ ...a, to, value: g.translation }); }
    }
  } catch (err) { fill(body, h('p', { class: 'field-error', text: err.message })); return; }
  if (!body.isConnected) return;
  if (!proposals.length) { fill(body, h('p', { class: 'sheet-note', text: t('The assistant had nothing to suggest.') })); return; }
  fill(body, proposals.map((p) => {
    const input = h('input', { value: p.value, 'aria-label': p.to === 'en' ? t('English') : t('Dutch'), autocomplete: 'off' });
    const row = h('div', { class: 'list-row suggestion-row' },
      h('div', { class: 'list-name' }, h('span', { text: show(p.stored) }), h('small', { text: p.to === 'en' ? t('English') : t('Dutch') })),
      h('label', { class: 'field' }, input),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Accept'), title: t('Accept'), onclick: async () => {
        const value = input.value.replace(/\s+/g, ' ').trim();
        if (!value) return;
        await saveListWord(p.stored, { en: listWordIn(p.stored, 'en'), nl: listWordIn(p.stored, 'nl'), [p.to]: value });
        renderLibrary();
        row.remove();
        if (!body.querySelector('.list-row')) back();
      } }, icon('check')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Skip'), title: t('Skip'), onclick: () => { row.remove(); if (!body.querySelector('.list-row')) back(); } }, icon('x')));
    return row;
  }));
}

/* ───────────────────────── Export ───────────────────────── */

// What goes in (which books, which lists may be named, what is said of a review) is exports.js.
const { exported, exportable, exportRating, exportText } = X;

function exportJson(src = books, { reviews = true, picked = null, drafts = false } = {}) {
  const named = (on) => lists.filter((l) => on?.[l.id] && exported(picked)(l)).map((l) => ({ list: listName(l), since: on[l.id].at || '', ...(on[l.id].note && { note: on[l.id].note }) }));
  const rows = [...src].reverse().map((b) => ({
    title: b.title, author: b.author, added: b.added,
    lists: named(R.ownLists(b)),
    ...(b.series && { series: b.series, seriesNumber: seriesNo(b) }),
    ...(exportRating(b, drafts) != null && { rating: exportRating(b, drafts) }),
    // Each edition: its own facts, and the lists of where it is.
    editions: editionsOf(b).map((e) => Object.fromEntries(Object.entries({
      id: e.id, title: e.title, format: e.format, publisher: e.publisher, date: e.date, pages: e.pages, duration: e.duration,
      isbn: e.isbn, language: e.language, cover: e.cover ? abs(e.cover) : '', people: e.people, lists: named(e.lists),
      have: haveOf({ ...e, boeken: b.boeken }) !== 'keep' ? e.have : '',
    }).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)))),
    ...(sortedReviews(b).some(exportable(drafts)) && { reviews: sortedReviews(b).filter(exportable(drafts)).map((r) => ({ date: r.date || '', rating: r.rating ?? null, ...(reviews && { text: r.text || '' }), edition: r.ed, ...(r.dnf && { dnf: true }) })) }),
  }));
  return JSON.stringify(rows, null, 2);
}

/**
 * The CSV layout of a Goodreads export (goodreads.js says how each thing is written there): one row
 * per read, with the edition that was read; a book not read yet, or being read (again), one for where it stands.
 */
function exportGoodreads(src = books, { reviews = true, picked = null, drafts = false } = {}) {
  const rows = [...src].reverse().flatMap((book) => {
    const status = R.readingList(book);
    const owned = new Set(copiesHad(book).filter((c) => c.have !== 'gone').map((c) => c.edition.id));
    /** One row: the book as edition `ed`, for `read` (a review with a reading date) or for where it stands now. */
    const row = (ed, read) => {
      const b = look(book, ed), people = peopleOf(b), writers = writersIn(people);
      return G.rowOf({
        title: b.title, series: b.series, number: seriesNo(b), writers,
        others: people.map((person) => person.name).filter((name) => !writers.includes(name)),
        isbn13: toIsbn13(b.isbn) || '', rating: read ? read.rating : exportRating(book, drafts),
        publisher: b.publisher, format: formatOf(b), pages: b.pages, year: yearOf(b.date), date: read?.date, added: book.added,
        lists: listsOf(book, ed).filter(({ list }) => !FIXED.has(list.id) && exported(picked)(list)).map(({ list, note }) => ({ name: listName(list), note })),
        status, read: !!read, dnf: read?.dnf, text: exportText(book, read, { reviews, drafts }), owned: owned.has(ed.id),
      });
    };
    const reads = datedReads(book);
    const out = reads.map((r) => row(W.editionOf(book, r.ed) || W.mainEdition(book), r));
    if (!reads.length || !['read', 'did-not-finish'].includes(G.shelfOf(status))) out.push(row(W.mainEdition(book), null));
    return out;
  });
  return G.csvOf(rows);
}

const EXPORTS = {
  // `holds`: what goes in of each book chosen, said once the choice is narrower than the whole shelf.
  json: { make: exportJson, type: 'application/json', ext: 'json', holds: () => t('Each book goes in with all its editions, not only the one shown.'), about: (n) => t('{n} as JSON, oldest first.', { n }), copied: () => t('JSON copied to clipboard') },
  goodreads: { make: exportGoodreads, type: 'text/csv', ext: 'csv', holds: () => t('One row per read, with the edition that was read. What you choose here decides which books go in, not which editions.'), about: (n) => t('{n} as a CSV file laid out like a Goodreads export, which StoryGraph, BookWyrm, Hardcover, LibraryThing and Goodreads can import. One row per read, with the edition that was read; ratings become stars, by halves: a 7 is 3.5.', { n }), copied: () => t('CSV copied to clipboard') },
  hugo: { site: 'hugo', about: (n) => t('{n} as a zip for a Hugo site: a Markdown page per read in content/books, its facts and rating in the front matter, the review below.', { n }) },
  eleventy: { site: 'eleventy', about: (n) => t('{n} as a zip for an Eleventy site: a Markdown page per read in books/, its facts and rating in the front matter, the review below.', { n }) },
  html: { site: 'html', about: (n) => t('{n} as a zip of a website to browse: pages of covers for all books and for each list, a page for every book, author and series. It needs nothing but a web server, or open index.html from the disk.', { n }) },
};

/* ───────────────────────── Your reading as a website (site.js) ─────────────────────────

   A zip for Hugo, for Eleventy, or of plain HTML pages: one page per read, and one for a book
   not read yet or being read. Covers go in the archive, or the pages point at them. Signed in,
   the server keeps a copy of every cover first, so what is pointed at is the server's own copy
   and what goes in is fetched from it; without an account a cover is its catalogue's address,
   or the small picture inside the book (as a data: address). */

const SITE_STATUS = { read: 'read', reading: 'reading', 'to-read': 'to-read', abandoned: 'did-not-finish' };

/** A review's Markdown as HTML, drawn as the book's page draws it (nothing in it is read as HTML). */
function markdownHtml(text) {
  const box = h('div');
  box.append(renderMarkdown(text));
  return box.innerHTML;
}

/** Where a cover is to be had: {small, large} (addresses; a picture inside the book is a data: one), or null. */
function coverAddress(x) {
  const kept = (p) => /^covers\//.test(p || '');
  if (kept(x.cover) || kept(x.coverFull)) return { small: abs(x.cover || x.coverFull), large: abs(x.coverFull || x.cover) };
  if (/^https:/.test(x.cover || '')) return { small: x.cover, large: largeCover(x.cover) };
  if (/^data:image\//.test(x.thumb || '') && !x.cover) return { small: x.thumb, large: x.thumb };
  if (x.cover) return { small: abs(x.cover), large: abs(x.cover) };
  return null;
}
/** A cover for Hugo and Eleventy: the large picture, which a site may show large. */
const markdownCover = (x) => { const c = coverAddress(x); return c && { link: c.large, from: c.large }; };
/** A cover for the website: pages of covers show the small one, a book's page the large one; what goes in the zip is the large one, made smaller. */
const pageCover = (x) => { const c = coverAddress(x); return c && { link: c.small, large: c.large, from: c.large }; };

const PICTURE_EXT = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png', 'image/gif': 'gif', 'image/avif': 'avif' };

/** The picture at `url` as {bytes, ext}; null when it can't be had (a catalogue that won't share it). */
async function pictureBytes(url) {
  try {
    const res = await fetch(url, { mode: 'cors', credentials: 'same-origin' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const ext = PICTURE_EXT[blob.type] || (/\.(jpe?g|webp|png|gif)(?:$|\?)/i.exec(url)?.[1] || 'jpg').toLowerCase().replace('jpeg', 'jpg');
    if (blob.size < 200 || (blob.type && !blob.type.startsWith('image/'))) return null;   // a placeholder pixel, an error page
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext };
  } catch {
    return null;
  }
}

/** The entries of site.js for these books: one per read, and one for where a book not read (yet, or again) stands. */
function siteEntries(src, { reviews = true, picked = null, drafts = false } = {}) {
  const out = [];
  for (const book of src) {
    const status = R.readingList(book);
    const entry = (ed, read) => {
      const b = look(book, ed);
      const people = peopleOf(b);
      const text = exportText(book, read, { reviews, drafts });
      return {
        book: book.id, title: b.title || book.title, bookTitle: book.title,
        writers: writersIn(people), people: people.map((p) => ({ name: p.name, role: p.role ? roleText(p.role) : '' })),
        series: b.series || '', seriesNumber: b.series ? seriesNo(b) : '',
        originalTitle: book.originalTitle || '', originalLanguage: book.originalLanguage || '',
        categories: (book.categories || []).map(categoryName), tags: (book.tags || []).map(tagName),
        // Only the lists chosen, as everywhere else (outside review of 3.16.1, 3.3).
        lists: listsOf(book, ed).filter(({ list }) => !FIXED.has(list.id) && exported(picked)(list)).map(({ list }) => listName(list)),
        status: read ? (read.dnf ? 'did-not-finish' : 'read') : SITE_STATUS[status] || '',
        date: String(read?.date || R.ownLists(book)[status]?.at || book.added || '').slice(0, 10), dated: !!read,
        rating: read ? read.rating ?? null : status === 'read' ? exportRating(book, drafts) : null,
        text,
        edition: { format: formatOf(b), publisher: b.publisher || '', year: yearOf(b.date), pages: b.pages || '', duration: b.duration || '', minutes: minutesOf(b.duration), isbn: b.isbn || '', language: b.language || '' },
        cover: markdownCover(b),
      };
    };
    const reads = datedReads(book);
    for (const r of reads) out.push(entry(W.editionOf(book, r.ed) || W.mainEdition(book), r));
    if (!reads.length || (status !== 'read' && status !== 'abandoned')) out.push(entry(W.mainEdition(book), null));
  }
  return out;
}

/** The books of the website (site.js htmlSite): each with its editions and reads, on the lists in `picked`. */
function siteBooks(src, { picked, reviews = true, drafts = false }) {
  const html = (text) => (reviews && text?.trim() ? markdownHtml(text) : '');
  return src.map((book) => {
    const main = W.mainEdition(book);
    const b = look(book, main);
    const status = R.readingList(book);
    const order = seriesOrder(b);
    return {
      id: book.id, title: book.title || b.title,
      originalTitle: book.originalTitle || '', originalLanguage: book.originalLanguage ? languageName(book.originalLanguage) : '',
      writers: writersIn(peopleOf(b)),
      people: peopleOf(b).map((p) => ({ name: p.name, role: p.role ? roleText(p.role) : '', sortAs: G.lastFirst(p.name) })),
      series: b.series || '', seriesNumber: b.series ? seriesNo(b) : '', seriesOrder: Number.isFinite(order) ? order : null,
      categories: (book.categories || []).map(categoryName), tags: (book.tags || []).map(tagName),
      status: SITE_STATUS[status] || '', rating: exportRating(book, drafts), added: String(book.added || '').slice(0, 10),
      lists: listsOf(book).filter(({ list }) => picked.has(list.id)).map(({ list, at, note }) => ({ id: list.id, since: String(at || '').slice(0, 10), note })),
      cover: pageCover(b),
      editions: editionsOf(book).map((e) => {
        const f = look(book, e);
        return {
          id: e.id, title: e.title || '', format: formatOf(f), publisher: f.publisher || '', year: yearOf(f.date),
          pages: f.pages || '', duration: f.duration || '', isbn: f.isbn || '', language: f.language ? languageName(f.language) : '',
          main: e === main, cover: pageCover(f),
        };
      }),
      reads: W.readsOfBook(book).filter((r) => r.date).map((r) => ({ date: r.date, rating: r.review?.rating ?? null, dnf: r.state === 'abandoned', html: html(r.review?.text), edition: r.ed })),
      note: html(exportText(book, null, { drafts })),
    };
  });
}

/** A picture made no larger than a website needs (`max` wide): a JPEG, or the picture itself if it is small already. */
async function shrinkPicture(picture, max = 600) {
  try {
    const bitmap = await createImageBitmap(new Blob([picture.bytes]));
    const k = Math.min(1, max / bitmap.width, (max * 1.6) / bitmap.height);
    if (k === 1) { bitmap.close?.(); return picture; }
    const canvas = h('canvas', { width: Math.round(bitmap.width * k), height: Math.round(bitmap.height * k) });
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? { bytes: new Uint8Array(await blob.arrayBuffer()), ext: 'jpg' } : picture;
  } catch {
    return picture;
  }
}

/** The zip of a site export. `step(done, all)` hears how far the covers are. → {data, linked}: linked,
    the covers that were to go in but could only be pointed at. */
async function makeSite(target, chosen, { picked, reviews, drafts = false, covers, step = () => {} }) {
  // Signed in: every cover on the server first, wherever it came from, so the site has the server's copy.
  if (sync.user && navigator.onLine !== false) {
    const elsewhere = chosen.flatMap((book) => editionsOf(book).filter((e) => /^https:/.test(e.cover || '')).map((e) => [e, book]));
    for (let i = 0; i < elsewhere.length; i += 4) {
      step(i, elsewhere.length);
      await Promise.all(elsewhere.slice(i, i + 4).map(([e, book]) => keepCover(e, { url: e.cover }, book)));
    }
  }
  const website = target === 'html';
  const items = website ? siteBooks(chosen, { picked, reviews, drafts }) : siteEntries(chosen, { reviews, picked, drafts });
  const coversOf = (item) => (website ? [item.cover, ...item.editions.map((e) => e.cover)] : [item.cover]).filter(Boolean);
  if (covers === 'include') {
    const got = new Map();
    const wanted = [...new Set(items.flatMap(coversOf).map((c) => c.from).filter(Boolean))];
    for (let i = 0; i < wanted.length; i += 6) {
      step(i, wanted.length);
      await Promise.all(wanted.slice(i, i + 6).map(async (url) => {
        const picture = await pictureBytes(url);
        got.set(url, picture && website ? await shrinkPicture(picture) : picture);
      }));
    }
    for (const c of items.flatMap(coversOf)) if (got.get(c.from)) Object.assign(c, got.get(c.from));
  }
  // Covers that were to go in, but could only be linked to.
  const linked = covers === 'include' ? new Set(items.flatMap(coversOf).filter((c) => !c.bytes).map((c) => c.from)).size : 0;
  const files = website
    ? S.htmlSite(items, {
      lists: lists.filter((l) => picked.has(l.id)).map((l) => ({ id: l.id, name: listName(l) })),
      covers, lang, longDate, title: t('Books'),
      words: {
        title: t('Books'), home: t('Home'), books: t('Books'), lists: t('Lists'), authors: t('Authors'), series: t('Series'), categories: t('Categories'), tags: t('Tags'),
        allBooks: t('All books'), readingNow: t('Reading now'), recentlyRead: t('Recently read'), seeAll: t('See all'),
        count: (n) => plural(n, 'book'),
        page: t('Page {n} of {all}'), previous: t('Previous'), next: t('Next'), pages: t('Pages'),
        inSeries: t('Book {n} in {series}'), partOf: t('In {series}'),
        read: t('Read'), reading: t('Reading'), 'to-read': t('To read'), 'did-not-finish': t('Did not finish'),
        readOn: t('Read {date}'), gaveUp: t('Stopped {date}'), since: t('Since {date}'), added: t('Added {date}'),
        reads: t('Read'), note: t('Note'), editions: t('Edition details'),
        publisher: t('Publisher'), published: t('Published'), pageCount: t('Pages'), length: t('Length'), hour: t('h'), isbn: 'ISBN',
        language: t('Language'), format: t('Format'), originalTitle: t('Original title'), originalLanguage: t('Original language'),
        pagesCount: t('{n} pages'), by: t('by'), made: t('Made with Folio, {date}'),
        paper: t('Paper'), ebook: t('E-book'), audiobook: t('Audiobook'),
        coverOf: t('Cover of {title}'), unnumbered: t('Not numbered'),
      },
    })
    : S.siteFiles(items, { target, covers });
  return { data: S.zip(files), linked };
}

/** What the view shows now, in words: "Read · Rating: 10 · “dragon”". */
function screenName() {
  const place = view.series || view.author || (view.tag && tagName(openTag())) || (view.list ? listName(listById(view.list)) : t('All books'));
  const chips = [...$('activeFilters').querySelectorAll('.active-filter')].map((chip) => chip.textContent.trim());
  return [place, ...chips, shown.query && `“${shown.query}”`].filter(Boolean).join(' · ');
}

/**
 * Choose what to export, then offer the file: the whole shelf, what is on screen now (the place, its
 * filters and its search), the books selected, or those on lists you tick (exports.js booksIn).
 */
function openExport(kind = 'json') {
  if (!books.length) { toast(t('Nothing to export yet')); return; }
  const how = EXPORTS[kind];
  const counts = new Map(lists.map((l) => [l.id, books.filter((b) => W.shelves(b)[l.id]).length]));
  const picked = new Set(lists.map((l) => l.id));   // all of them to begin with
  const selected = picking.on ? pickedBooks() : [];
  const screen = view.seriesIndex || picking.only || shown.rows.length === books.length ? [] : shown.rows;
  const these = { screen, picked: selected };
  let scope = selected.length ? 'picked' : 'all', named = true;
  let withReviews = true;   // ratings and the dates of reads always go in; this is the text of reviews
  let drafts = false;       // reviews begun while reading: out unless asked for (exports.js exportable)
  const anyDraft = books.some((b) => R.draftOf(b));
  let covers = 'include';   // a site: the pictures in the archive, or only their addresses
  const label = h('span', { text: t('Continue') });
  const go = h('button', { class: 'btn btn-primary btn-block', type: 'button' }, icon('download'), label);
  const update = () => { go.disabled = scope === 'lists' && !picked.size; ticks.hidden = scope !== 'lists'; naming.hidden = scope === 'lists'; if (holds) holds.hidden = scope === 'all'; };
  go.onclick = async () => {
    const chosen = X.booksIn(books, scope, { these: these[scope], picked });
    const may = X.listsNamed(scope, lists, { picked, named });
    if (!chosen.length) { toast(t('No books on those lists')); return; }
    if (how.site) {
      go.disabled = true;
      label.textContent = t('Gathering covers…');
      try {
        const made = await makeSite(how.site, chosen, { picked: may, reviews: withReviews, drafts, covers, step: (done, all) => { label.textContent = t('Gathering covers… {done} of {all}', { done, all }); } });
        const about = how.about(plural(chosen.length, 'book'));
        offerFile({
          title: t('Export'), text: made.data, type: 'application/zip', name: `folio-${how.site}-${new Date().toISOString().slice(0, 10)}.zip`,
          about: made.linked ? `${about} ${t('Linked to instead, as they could not be fetched: {n}.', { n: plural(made.linked, 'cover') })}` : about,
        });
      } catch (err) {
        console.warn('Export failed', err);
        toast(t('The export didn’t work'));
        go.disabled = false;
        label.textContent = t('Continue');
      }
      return;
    }
    offerFile({
      title: t('Export'), about: how.about(plural(chosen.length, 'book')), text: how.make(chosen, { reviews: withReviews, picked: may, drafts }), type: how.type,
      name: `folio-${new Date().toISOString().slice(0, 10)}.${how.ext}`, copied: how.copied(),
    });
  };
  const which = (value, text, n, about) => h('label', { class: 'check-line' },
    h('input', { type: 'radio', name: 'export-scope', checked: scope === value, onchange: () => { scope = value; update(); } }),
    h('span', null, n == null ? text : `${text} (${statNumber(n)})`, about && h('small', { text: about })));
  const ticks = h('div', { class: 'stack export-lists' }, lists.map((l) => h('label', { class: 'check-line' },
    h('input', { type: 'checkbox', checked: true, onchange: (e) => { if (e.target.checked) picked.add(l.id); else picked.delete(l.id); update(); } }),
    h('span', { text: `${listName(l)} (${statNumber(counts.get(l.id))})` }))));
  const naming = h('label', { class: 'check-line' },
    h('input', { type: 'checkbox', checked: true, onchange: (e) => { named = e.target.checked; } }),
    h('span', { text: t('Say which lists they are on, with the notes') }));
  const holds = how.holds && h('p', { class: 'sheet-note export-holds', text: how.holds() });
  update();
  sheet.open(h('div', null,
    sheetHead(t('Export'), t('Which books should go in the file?')),
    h('div', { class: 'stack' },
      h('div', { class: 'stack', role: 'radiogroup', 'aria-label': t('Which books should go in the file?') },
        which('all', t('The whole shelf'), books.length),
        screen.length > 0 && which('screen', t('What is on screen now'), screen.length, screenName()),
        selected.length > 0 && which('picked', t('The selected books'), selected.length),
        which('lists', t('The books on these lists'))),
      ticks, holds, naming,
      h('label', { class: 'check-line' },
        h('input', { type: 'checkbox', checked: true, onchange: (e) => { withReviews = e.target.checked; } }),
        h('span', { text: t('Include the text of reviews (ratings are always included)') })),
      anyDraft && h('label', { class: 'check-line' },
        h('input', { type: 'checkbox', onchange: (e) => { drafts = e.target.checked; } }),
        h('span', { text: t('Include reviews still being written') })),
      how.site && h('div', { class: 'pick-row', role: 'radiogroup', 'aria-label': t('Covers') },
        h('span', { class: 'pick-label', text: t('Covers') }),
        h('label', { class: 'check-line' },
          h('input', { type: 'radio', name: 'export-covers', checked: true, onchange: () => { covers = 'include'; } }),
          h('span', { text: t('In the archive') })),
        h('label', { class: 'check-line' },
          h('input', { type: 'radio', name: 'export-covers', onchange: () => { covers = 'link'; } }),
          h('span', { text: sync.user ? t('Only linked: the pages point at the copies on the server') : t('Only linked: the pages point at where the covers are') }))),
      go)));
}

/** A sheet to save, share or (given `copied`, the toast for it) copy a file made here. */
function offerFile({ title, about, text, type, name, copied }) {
  const file = typeof File === 'function' ? new File([text], name, { type }) : null;
  const canShareFile = !!file && !!navigator.canShare?.({ files: [file] });

  const save = () => {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = h('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    sheet.close();
    toast(t('Saved {name}', { name }));
  };
  const share = async () => {
    try {
      await navigator.share(canShareFile ? { files: [file], title: name } : { title: name, text });
      sheet.close();
    } catch (err) {
      if (err?.name !== 'AbortError') toast(t('Sharing didn’t work — try saving the file'));
    }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); sheet.close(); toast(copied); }
    catch { toast(t('Couldn’t reach the clipboard')); }
  };

  sheet.open(h('div', null,
    sheetHead(title, about),
    h('div', { class: 'stack' },
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: save }, icon('download'), t('Save file')),
      navigator.share && (canShareFile || typeof text === 'string') && h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: share }, icon('share'), t('Share…')),
      copied && navigator.clipboard && h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: copy }, icon('copy'), t('Copy to clipboard')))));
}

/* ───────────────────────── Backup and restore ───────────────────────── */

// The whole shelf as one file (backup.js): every record this device keeps, as it keeps it.
// Restoring it is a merge: what the file has and this device doesn't is added, what differs is
// shown and chosen, nothing here is deleted. Records written by a restore go to the server like
// any other change, carrying the file's `modified` where that is the newer, so a later change
// made elsewhere still wins. With an account the server says which of the file's records were
// deleted since (api/gone); those stay deleted unless asked for.

const RECORD_KIND = { books: () => t('Books'), lists: () => t('Lists'), terms: () => t('Words and series') };
const RECORD_WORD = { books: 'book', lists: 'list', terms: 'word' };
const GONE_KIND = { books: 'book', lists: 'list', terms: 'term' };
/** Where each kind of record is kept, and how its changes are remembered for sync. */
const KEEP = {
  // Books in the Trash are records too: in the file, compared, restored (each where its `trashed` says).
  books: { rows: () => [...books, ...trash], set: (rows) => { books = rows.filter((b) => !b.trashed); trash = rows.filter((b) => b.trashed); }, db: DB, dirty: 'dirty', key: 'syncDirty' },
  lists: { rows: () => lists, set: (rows) => { lists = rows; }, db: DB.lists, dirty: 'dirtyLists', key: 'syncDirtyLists' },
  terms: { rows: () => terms, set: (rows) => { terms = rows; }, db: DB.terms, dirty: 'dirtyTerms', key: 'syncDirtyTerms' },
};

function openBackup() {
  if (!books.length) { toast(t('Nothing to back up yet')); return; }
  const made = new Date().toISOString();
  offerFile({
    title: t('Back up'),
    about: t('{books}, {lists} and {words}: everything on this device, as it is kept. Restore reads it back.', { books: plural(books.length, 'book'), lists: plural(lists.length, 'list'), words: plural(terms.length, 'word') }),
    text: JSON.stringify(B.makeBackup({ books: [...books, ...trash], lists, terms, app: APP_VERSION, made })),
    type: 'application/json', name: `folio-backup-${made.slice(0, 10)}.json`,
  });
}

/** Which of the file's records were deleted, and when: this device's deletions not yet synced, and the server's. */
async function goneSince(backup) {
  const gone = {}, absent = {};
  for (const kind of B.KINDS) {
    const have = new Set(KEEP[kind].rows().map((r) => r.id));
    const dirty = sync[KEEP[kind].dirty];
    absent[kind] = [...new Set(backup[kind].map((r) => r.id))].filter((id) => !have.has(id));
    gone[kind] = Object.fromEntries(absent[kind].filter((id) => dirty[id]).map((id) => [id, dirty[id]]));
  }
  let unsure = false;
  if (sync.user && B.KINDS.some((kind) => absent[kind].length)) {
    try {
      const res = await api('gone', absent);
      for (const kind of B.KINDS) for (const [id, at] of Object.entries(res[kind] || {})) if (!(time(gone[kind][id]) > time(at))) gone[kind][id] = at;
    } catch {
      // Not knowing, what isn't here counts as deleted: bringing it back is one tick away.
      unsure = true;
      const now = new Date().toISOString();
      for (const kind of B.KINDS) for (const id of absent[kind]) gone[kind][id] ??= now;
    }
  }
  return { gone, unsure };
}

/**
 * Puts a record in its place: on the device first, then in memory, stamped as it comes and waiting
 * to sync. A write the device refuses changes nothing here and sends nothing (outside review of
 * 3.16.1, 3.2: a restore that failed said Restored, and was gone after a reload).
 */
async function putRecord(kind, record) {
  const keep = KEEP[kind];
  let row = record;
  if (kind === 'books') {
    if (!(row.v === 2 && Array.isArray(row.editions) && row.editions.length)) row = { ...W.upgrade(row, statusIds()), modified: record.modified };
    row = ours(row);   // a file made before 3.13.0 has books kept as reviews and reading lists
  }
  await keep.db.put(row, { back: true });   // `back`: for books, one deleted since
  if (kind === 'books' && sync.drops[row.id]) { delete sync.drops[row.id]; store.set('syncDrops', sync.drops); }
  const all = keep.rows();
  const local = all.find((r) => r.id === row.id);
  if (local) { for (const k of Object.keys(local)) delete local[k]; Object.assign(local, row); row = local; }
  else all.push(row);
  keep.set(all);   // (books: on the shelf or in the Trash, as the record says)
  sync[keep.dirty][row.id] = row.modified;
  markGone(GONE_KIND[kind], row.id, false);
}
/** Takes a record away (undoing a restore that added it), as a deletion to be synced: from the device first, as putRecord. */
async function dropRecord(kind, id, now) {
  if (kind === 'lists' && FIXED.has(id)) return;
  const keep = KEEP[kind];
  await keep.db.del(id);
  keep.set(keep.rows().filter((r) => r.id !== id));
  sync[keep.dirty][id] = now;
  markGone(GONE_KIND[kind], id, true);
}
/** After the writes of a restore (or its undo): the shelf in order and drawn, what was written on its way. → {done, failed}: how many writes. */
async function settleRecords(writing) {
  const results = await Promise.allSettled(writing);
  const failed = results.filter((r) => r.status === 'rejected');
  for (const f of failed) console.error(f.reason);
  for (const kind of B.KINDS) store.set(KEEP[kind].key, sync[KEEP[kind].dirty]);
  sortBooks();
  trash.sort(byTrashed);
  sortLists();
  termsChanged();
  await ensureFixedLists();
  renderLibrary();
  if (failed.length < results.length) scheduleSync();
  return { done: results.length - failed.length, failed: failed.length };
}

/** Writes a restore: lists and words first (a book's lists are found by their ids). → {done, failed}. */
async function applyRestore(list) {
  const order = ['lists', 'terms', 'books'];
  const sorted = [...list].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const done = { done: 0, failed: 0 };
  // One kind after the other, so a book is never written before the lists it is on.
  for (const kind of order) {
    const got = await settleRecords(sorted.filter((w) => w.kind === kind).map((w) => putRecord(w.kind, structuredClone(w.record))));
    done.done += got.done;
    done.failed += got.failed;
  }
  return done;
}
/** Puts back what a restore replaced and takes away what it added, stamped now so it travels as the latest. */
async function undoRestore(list) {
  const now = new Date().toISOString();
  return settleRecords([...list].reverse().map((w) => (w.before ? putRecord(w.kind, { ...structuredClone(w.before), modified: now }) : dropRecord(w.kind, w.record.id, now))));
}

/** "12 books, 2 lists": what a tally of writes adds or replaces. */
const tallyText = (n, which) => B.KINDS.filter((kind) => n[kind][which]).map((kind) => plural(n[kind][which], RECORD_WORD[kind])).join(', ');

function openRestorePage() {
  const input = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  input.addEventListener('change', () => { const file = input.files[0]; input.value = ''; if (file) read(file); });
  const choose = (label, primary) => h('button', { class: `btn ${primary ? 'btn-primary' : 'btn-outline'} btn-block`, type: 'button', onclick: () => input.click() }, icon('upload'), label);
  const page = (sub, ...body) => {
    sheet.open(h('div', { class: 'restore-page' }, pageHead(t('Restore from a backup'), sub), input, ...body));
    $('sheetBody').scrollTop = 0;
  };

  function start(problem) {
    page(null,
      h('div', { class: 'sheet-section' },
        choose(t('Choose a backup file'), true),
        problem && h('p', { class: 'field-error restore-problem', text: problem }),
        h('p', { class: 'sheet-note', text: t('Nothing is written until you have seen what the file would change and said so. Restoring adds what the file has and this device doesn’t; nothing here is deleted.') })));
  }

  async function read(file) {
    page(null, h('div', { class: 'sheet-section' }, h('p', { class: 'sheet-note', text: t('Reading {name}…', { name: file.name }) })));
    let text;
    try { text = await file.text(); } catch { start(t('Couldn’t read that file.')); return; }
    const got = B.readBackup(text);
    if (got.error === 'newer') { start(t('This backup was made by a newer Folio ({version}). Update Folio (close and reopen it), then restore it.', { version: got.app || '?' })); return; }
    if (got.error) { start(t('This file is not a Folio backup. An export can’t be read back; a backup, made with Back up, can.')); return; }
    // A file made before 3.13.0 has books kept as reviews and reading lists: made reads, as this device made its own.
    got.backup.books = got.backup.books.map((row) => (Array.isArray(row?.reads) ? row
      : { ...W.toReads(row.v === 2 && Array.isArray(row.editions) && row.editions.length ? row : W.upgrade(row, statusIds())), ...(row.modified && { modified: row.modified }) }));
    const { gone, unsure } = await goneSince(got.backup);
    preview(file, got.backup, B.compare(got.backup, { books: [...books, ...trash], lists, terms }, gone), unsure);
  }

  function preview(file, backup, plan, unsure) {
    let prefer = 'newer', bringBack = false;
    const differ = B.KINDS.reduce((n, kind) => n + plan[kind].differ.length, 0);
    const deleted = B.KINDS.reduce((n, kind) => n + plan[kind].deleted.length, 0);
    const sum = h('p', { class: 'restore-sum' });
    const go = h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => restore() }, icon('check'), t('Restore'));
    const current = () => B.writes(plan, { prefer, bringBack });
    const update = () => {
      const n = B.tally(current());
      const adds = tallyText(n, 'added'), replaces = tallyText(n, 'replaced');
      sum.textContent = adds || replaces
        ? [adds && t('Adds {what}.', { what: adds }), replaces && t('Replaces {what}.', { what: replaces })].filter(Boolean).join(' ')
        : t('Nothing to restore: this device has everything in the file.');
      go.disabled = !(adds || replaces);
    };
    const kindRow = (kind) => {
      const p = plan[kind];
      const parts = [
        p.added.length && t('{n} new', { n: statNumber(p.added.length) }),
        p.same.length && t('{n} the same', { n: statNumber(p.same.length) }),
        p.differ.length && t('{n} different', { n: statNumber(p.differ.length) }),
        p.deleted.length && t('{n} deleted since', { n: statNumber(p.deleted.length) }),
        p.stay && t('{n} only here', { n: statNumber(p.stay) }),
      ].filter(Boolean);
      return h('div', { class: 'restore-row' }, h('span', { text: RECORD_KIND[kind]() }), h('small', { text: parts.join(' · ') || '—' }));
    };
    const titleOf = (b) => displayTitle(look(b)) || b.id;
    const titles = (label, rows) => rows.length > 0 && h('details', { class: 'restore-titles' },
      h('summary', { text: label }),
      h('ul', null, rows.slice(0, 200).map(([text, aside]) => h('li', null, text, aside && h('small', { text: ` · ${aside}` }))),
        rows.length > 200 && h('li', { text: t('and {n} more', { n: statNumber(rows.length - 200) }) })));
    const chip = (value, label) => h('button', {
      class: 'chip', type: 'button', text: label, 'aria-pressed': String(prefer === value),
      onclick: (e) => { prefer = value; for (const c of e.target.parentNode.children) c.setAttribute('aria-pressed', String(c === e.target)); update(); },
    });
    const made = new Date(backup.made);
    page(file.name,
      h('div', { class: 'sheet-section' },
        h('p', { class: 'sheet-note restore-made', text: Number.isNaN(+made) ? t('Made by Folio {version}', { version: backup.app || '?' })
          : t('Made {date} by Folio {version}', { date: made.toLocaleString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }), version: backup.app || '?' }) }),
        h('div', { class: 'restore-rows' }, B.KINDS.map(kindRow))),
      differ > 0 && h('div', { class: 'sheet-section' },
        h('h3', { text: t('Of those that differ, keep') }),
        h('div', { class: 'chips' }, chip('newer', t('The newer one')), chip('mine', t('This device’s')), chip('theirs', t('The file’s'))),
        h('p', { class: 'sheet-note', text: t('The newer one is the one changed last: here, or before the file was made.') }),
        titles(t('Which books differ'), plan.books.differ.map((d) => [titleOf(d.mine), d.newer === 'theirs' ? t('newer in the file') : t('newer here')]))),
      deleted > 0 && h('div', { class: 'sheet-section' },
        h('h3', { text: t('Deleted since') }),
        h('p', { class: 'sheet-note', text: unsure
          ? t('Couldn’t ask the server what was deleted since the file was made, so what isn’t on this device counts as deleted: {n}.', { n: deleted })
          : t('Deleted after the file was made, here or on another device: {n}. What was deleted stays deleted unless you bring it back.', { n: deleted }) }),
        h('label', { class: 'check-line' },
          h('input', { type: 'checkbox', onchange: (e) => { bringBack = e.target.checked; update(); } }),
          h('span', { text: t('Bring them back too') })),
        titles(t('Which books'), plan.books.deleted.map((d) => [titleOf(d.theirs), agoText(d.at)]))),
      h('div', { class: 'sheet-section' },
        sum,
        h('div', { class: 'stack' }, go, choose(t('Choose another file'), false)),
        h('p', { class: 'sheet-note', text: t('What is only on this device stays as it is. One Undo puts everything back.') })));
    update();

    async function restore() {
      const list = current();
      if (!list.length) return;
      go.disabled = true;
      const got = await applyRestore(list);
      if (got.failed) {
        // Said as it is: what was written stays (and goes to the server), the rest is offered again.
        page(file.name, h('div', { class: 'sheet-section' },
          h('p', { class: 'field-error restore-problem', text: got.done
            ? t('This device’s storage refused part of the restore: {done} of {all} written. Nothing else changed.', { done: got.done, all: got.done + got.failed })
            : t('This device’s storage refused the restore. Nothing was changed.') }),
          h('div', { class: 'stack' },
            h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => read(file) }, icon('undo'), t('Try again')),
            choose(t('Choose another file'), false))));
        return;
      }
      const n = B.tally(list);
      const what = [tallyText(n, 'added') && t('added {what}', { what: tallyText(n, 'added') }), tallyText(n, 'replaced') && t('replaced {what}', { what: tallyText(n, 'replaced') })].filter(Boolean).join(', ');
      let undone = false;
      const undo = async () => {
        if (undone) return;
        undone = true;
        const back = await undoRestore(list);
        toast(back.failed ? t('This device’s storage refused part of the undo: {done} of {all} put back.', { done: back.done, all: back.done + back.failed }) : t('Undone'));
        if ($('sheetBody').querySelector('.restore-page')) start();
      };
      toast(t('Restored: {what}', { what }), { action: t('Undo'), onAction: undo, ms: 20000 });
      page(file.name, h('div', { class: 'sheet-section' },
        h('p', { class: 'restore-sum', text: t('Restored: {what}', { what }) }),
        h('div', { class: 'stack' },
          h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: undo }, icon('undo'), t('Undo the restore')),
          choose(t('Choose another file'), false)),
        h('p', { class: 'sheet-note', text: sync.user ? t('It goes to the server like any other change.') : t('It is on this device only; signed in, it would go to your other devices too.') })));
    }
  }

  start();
}

/* ───────────────────────── Roles (words in two languages) ───────────────────────── */

// Settings → Roles: every role in English and in Dutch, how the shelf writes them, and the words
// on books that are no role yet. Books keep a role's Dutch word (the booklog's); renaming one,
// merging a word into a role or writing them all the same way rewrites the books that have it,
// which publishes those that are on the booklog. Each such change can be undone from its toast.
// With an account and the assistant, missing names can be suggested; nothing suggested is kept
// until you save it.

const otherLang = () => (lang === 'nl' ? 'en' : 'nl');
const canTranslate = () => !!(sync.user && sync.assistant && navigator.onLine !== false);
const LANG_LABEL = { en: () => t('English'), nl: () => t('Dutch') };

/** Saves a term record (your version of a role). */
async function saveTerm(record) {
  const clean = { ...record };
  delete clean.standard;
  const i = terms.findIndex((term) => term.id === clean.id);
  if (i >= 0) terms[i] = clean; else terms.push(clean);
  termsChanged();
  touchTerm(clean.id, clean);
  await DB.terms.put(clean).catch(storageFailed);
  return clean;
}
async function forgetTerm(id) {
  terms = terms.filter((term) => term.id !== id);
  termsChanged();
  touchTerm(id);
  await DB.terms.del(id).catch(storageFailed);
}

/** Saves books whose people were rewritten (terms.js rewrite), and offers to undo it. */
async function saveRewritten(changed, message, undoTerms) {
  const was = dirtyOf(changed.map(({ book }) => book));
  for (const { book } of changed) touch(book.id, book);
  renderLibrary();
  await writeBooks(changed.map(({ book }) => book), was);
  const undo = async () => {
    for (const { book, before } of changed) for (const e of editionsOf(book)) if (e.id in before) e.people = before[e.id];
    await undoTerms?.();
    await saveRewritten(changed, null);
    toast(t('Undone'));
    if (sheet.isOpen && $('sheetBody').querySelector('.roles-sheet')) openRoles();
  };
  if (message) toast(message, { action: t('Undo'), onAction: undo, ms: 8000 });
}

/** "12 books, 9 of them on boeken.tsuk.org": what a rewrite of these books reaches. */
function reach(bookList) {
  const published = bookList.filter((b) => b.boeken).length;
  const n = plural(bookList.length, 'book');
  return published ? t('{n}, {m} of them on {host}', { n, m: published, host: booklogHost() || t('the booklog') }) : n;
}
/** A few titles of books where a role is used. */
function booksWithRole(word) {
  const key = T.fold(word);
  return books.filter((b) => editionsOf(b).some((e) => (e.people || []).some((person) => T.split(person.role).some((part) => T.fold(part) === key))));
}

function openRoles() {
  const { all } = roleVocab();
  const s = T.survey(books, all);
  const ask = otherLang();
  const lacking = T.missing(all, 'en').length + T.missing(all, 'nl').length;

  const tidy = s.differently.length > 0 && (() => {
    const affected = books.filter((b) => s.differently.some((d) => d.books.includes(b.id)));
    return h('div', { class: 'sheet-section' },
      h('h3', { text: t('Written differently') }),
      h('div', { class: 'list-rows' }, s.differently.slice(0, 12).map((d) => h('div', { class: 'list-row' },
        h('div', { class: 'list-name' }, h('span', { text: `${d.from} → ${d.to}` }), h('small', { text: plural(d.count, 'person') }))))),
      s.differently.length > 12 && h('p', { class: 'sheet-note', text: t('And {n} more.', { n: s.differently.length - 12 }) }),
      h('button', {
        class: 'btn btn-primary btn-block', type: 'button',
        onclick: async () => {
          const changed = T.tidyOnBooks(books, roleVocab().all);
          await saveRewritten(changed, t('Roles written the same way on {n}', { n: reach(changed.map((c) => c.book)) }));
          openRoles();
        },
      }, icon('check'), t('Write them the same way')),
      h('p', { class: 'sheet-note', text: t('Changes {n}.', { n: reach(affected) }) }));
  })();

  const unknown = s.unknown.length > 0 && h('div', { class: 'sheet-section' },
    h('h3', { text: t('Not a role yet') }),
    h('p', { class: 'sheet-note', text: t('Words on your books that are no role. Tap one to make it the same as a role, or a role of its own.') }),
    h('div', { class: 'list-rows' }, s.unknown.map((u) => h('div', { class: 'list-row' },
      h('button', { class: 'list-name', type: 'button', onclick: () => openUnknownRole(u) },
        h('span', { text: u.word }),
        h('small', { text: [plural(u.count, 'person'), u.books.slice(0, 2).join(', ')].join(' · ') }))))));

  const rows = all.map((term) => {
    const mine = term[lang], theirs = term[ask];
    return h('div', { class: 'list-row' },
      h('button', { class: 'list-name', type: 'button', onclick: () => openRoleForm(term) },
        h('span', { text: mine || T.valueOf(term) }),
        h('small', { text: [theirs ? `${LANG_LABEL[ask]()}: ${theirs}` : ask === 'en' ? t('No English name yet') : t('No Dutch name yet'),
          s.used.get(term.id) && plural(s.used.get(term.id), 'person')].filter(Boolean).join(' · ') })));
  });

  sheet.open(h('div', { class: 'roles-sheet' },
    pageHead(t('Roles'), t('What people did on a book, in English and in Dutch. Books keep the Dutch word, as the booklog has it.')),
    tidy,
    unknown,
    h('div', { class: 'sheet-section' },
      h('h3', { text: t('Roles') }),
      lacking > 0 && canTranslate() && h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: suggestMissing }, icon('sparkles'),
        t('Suggest the {n} missing names', { n: lacking })),
      h('div', { class: 'list-rows' }, rows),
      h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openRoleForm() }, icon('plus'), t('New role')))));
}

/** A word on books that is no role: the same as a role, or a role of its own. */
function openUnknownRole(u) {
  const { all } = roleVocab();
  const merge = async (term) => {
    const before = terms.find((x) => x.id === term.id);
    const prior = before ? { ...before } : null;
    const aliases = [...new Set([...(term.aliases || []), u.word])];
    await saveTerm({ ...term, aliases });
    const changed = T.renameOnBooks(books, u.word, T.valueOf(term));
    await saveRewritten(changed, t('“{word}” is now {role} on {n}', { word: u.word, role: term[lang] || T.valueOf(term), n: reach(changed.map((c) => c.book)) }),
      async () => { if (prior) await saveTerm(prior); else await forgetTerm(term.id); });
    openRoles();
  };
  sheet.open(h('div', null,
    pageHead(u.word, [plural(u.count, 'person'), u.books.slice(0, 3).join(', ')].join(' · '), openRoles),
    h('div', { class: 'sheet-section' },
      h('h3', { text: t('The same as') }),
      h('div', { class: 'chips' }, all.map((term) => h('button', { class: 'chip', type: 'button', text: term[lang] || T.valueOf(term), onclick: () => merge(term) }))),
      h('p', { class: 'sheet-note', text: t('Writes it as that role on {n}, and remembers “{word}” as another way of writing it.', { n: reach(booksWithRole(u.word)), word: u.word }) })),
    h('div', { class: 'sheet-section' },
      h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openRoleForm(null, u.word) }, icon('plus'), t('Make it a role of its own'))),
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Back'), 'data-cancel': true, onclick: () => openRoles() }))));
}

/** Asks the assistant for the missing names of every role, and shows them to accept one by one. */
async function suggestMissing() {
  const { all } = roleVocab();
  const asks = ['en', 'nl'].map((to) => {
    const from = to === 'en' ? 'nl' : 'en';
    return { to, terms: T.missing(all, to).filter((term) => term[from] || T.valueOf(term)) };
  }).filter((x) => x.terms.length);
  const body = h('div', { class: 'list-rows' }, h('p', { class: 'sheet-note', text: t('Asking the assistant…') }));
  sheet.open(h('div', { class: 'roles-sheet' },
    pageHead(t('Suggested names'), t('Nothing is kept until you accept it.'), openRoles),
    body,
    h('div', { class: 'btn-row sheet-actions' },
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Back'), 'data-cancel': true, onclick: () => openRoles() }))));
  const proposals = [];
  try {
    for (const { to, terms: these } of asks) {
      const from = to === 'en' ? 'nl' : 'en';
      const words = these.map((term) => ({ word: term[from] || T.valueOf(term), books: booksWithRole(T.valueOf(term)).slice(0, 3).map((b) => b.title) }));
      const res = await api('translate', { kind: 'role', to, words });
      for (const w of res.words || []) {
        const term = these.find((x) => (x[from] || T.valueOf(x)) === w.word);
        if (term) proposals.push({ term, to, value: w.translation });
      }
    }
  } catch (err) {
    fill(body, h('p', { class: 'field-error', text: err.message }));
    return;
  }
  if (!body.isConnected) return;
  if (!proposals.length) { fill(body, h('p', { class: 'sheet-note', text: t('The assistant had nothing to suggest.') })); return; }
  const accept = async (p, row, input) => {
    const value = input.value.replace(/\s+/g, ' ').trim();
    if (!value) return;
    const current = roleVocab().all.find((x) => x.id === p.term.id) || p.term;
    await saveTerm({ ...current, [p.to]: value });
    row.remove();
    if (!body.querySelector('.list-row')) openRoles();
  };
  fill(body, proposals.map((p) => {
    const input = h('input', { value: p.value, 'aria-label': LANG_LABEL[p.to](), autocomplete: 'off', autocapitalize: 'none' });
    const row = h('div', { class: 'list-row suggestion-row' },
      h('div', { class: 'list-name' }, h('span', { text: p.term[p.to === 'en' ? 'nl' : 'en'] || T.valueOf(p.term) }), h('small', { text: LANG_LABEL[p.to]() })),
      h('label', { class: 'field' }, input),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Accept'), title: t('Accept'), onclick: () => accept(p, row, input) }, icon('check')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Skip'), title: t('Skip'), onclick: () => { row.remove(); if (!body.querySelector('.list-row')) openRoles(); } }, icon('x')));
    return row;
  }));
}

/** Add a role, or change one. `word`: a word found on books, for a new role. */
function openRoleForm(term, word) {
  const isNew = !term;
  const value0 = term ? T.valueOf(term) : '';
  const inUse = term ? booksWithRole(value0) : word ? booksWithRole(word) : [];
  const field = (code) => h('input', { name: code, value: term?.[code] || (code === 'nl' && word) || '', autocomplete: 'off', autocapitalize: 'none', lang: code });
  const inputs = { nl: field('nl'), en: field('en') };
  const notes = { nl: h('p', { class: 'sheet-note', hidden: true }), en: h('p', { class: 'sheet-note', hidden: true }) };
  const error = errorLine();
  const opened = term && structuredClone(term);   // a sync changes the record itself
  let aliases = [...(term?.aliases || [])];
  const aliasChips = h('div', { class: 'chips' });
  const drawAliases = () => fill(aliasChips, aliases.map((a) => h('button', {
    class: 'chip', type: 'button', 'aria-label': t('Forget “{word}”', { word: a }), onclick: () => { aliases = aliases.filter((x) => x !== a); drawAliases(); },
  }, a, ' ', icon('x'))));
  drawAliases();

  // The assistant fills in the other language; it stays a proposal until saved.
  const suggest = (to) => canTranslate() && h('button', {
    class: 'link-btn', type: 'button',
    onclick: async (e) => {
      const button = e.currentTarget;
      const from = to === 'en' ? 'nl' : 'en';
      const source = inputs[from].value.trim();
      if (!source) { inputs[from].focus(); return; }
      button.disabled = true;
      try {
        const res = await api('translate', { kind: 'role', to, words: [{ word: source, books: inUse.slice(0, 3).map((b) => b.title) }] });
        const got = res.words?.[0]?.translation;
        if (got) { inputs[to].value = got; notes[to].textContent = t('Suggested by the assistant. Change it if it isn’t right; it is kept only when you save.'); notes[to].hidden = false; inputs[to].focus(); }
        else toast(t('The assistant had nothing to suggest.'));
      } catch (err) { toast(err.message); }
      finally { button.disabled = false; }
    },
  }, icon('sparkles'), t('Suggest'));

  async function submit(e) {
    e.preventDefault();
    const clean = (input) => input.value.replace(/\s+/g, ' ').trim();
    // The role as it is by now, with what was changed here (forms.js).
    const live = term && (roleVocab().all.find((x) => x.id === term.id) || term), word0 = live ? T.valueOf(live) : '';
    const said = { nl: clean(inputs.nl), en: clean(inputs.en) };
    const data = isNew ? said : F.namesNow(live, opened, said);
    const fail = (message, input) => { error.textContent = message; error.hidden = false; input.focus(); };
    if (!data.nl && !data.en) return fail(t('A role needs a name in at least one language.'), inputs.nl);
    const others = roleVocab().all.filter((x) => x.id !== term?.id);
    const clash = others.find((x) => [data.nl, data.en].filter(Boolean).some((w) => T.index([x]).has(T.fold(w))));
    if (clash) return fail(t('That is already the role “{role}”.', { role: clash[lang] || T.valueOf(clash) }), inputs.nl);
    // The word books had stays a way of writing it, so the booklog's older posts still say this role.
    const kept = word0 && T.fold(word0) !== T.fold(data.nl || data.en) && ![data.nl, data.en].some((w) => T.fold(w) === T.fold(word0)) ? [word0] : [];
    const record = { ...(live || { id: newId(), kind: 'role' }), ...data, aliases: [...new Set([...(isNew ? aliases : F.wordsNow(live.aliases, opened.aliases, aliases)), ...kept])] };
    const prior = term && terms.find((x) => x.id === term.id);
    const priorCopy = prior ? { ...prior } : null;
    await saveTerm(record);
    // The word books keep changed (a new Dutch name), or a found word became a role: the books follow.
    const value1 = T.valueOf(record);
    const from = isNew ? word : word0;
    if (from && from !== value1) {
      const changed = T.renameOnBooks(books, from, value1);
      if (changed.length) {
        await saveRewritten(changed, t('{role} changed on {n}', { role: record[lang] || value1, n: reach(changed.map((c) => c.book)) }),
          async () => { if (priorCopy) await saveTerm(priorCopy); else await forgetTerm(record.id); });
      }
    }
    openRoles();
  }

  async function remove() {
    const prior = terms.find((x) => x.id === term.id);
    if (term.standard) await saveTerm({ id: term.id, kind: 'role', gone: true });
    else await forgetTerm(term.id);
    openRoles();
    toast(t('Deleted the role “{role}”', { role: term[lang] || value0 }), {
      action: t('Undo'), onAction: async () => { if (prior) await saveTerm(prior); else await forgetTerm(term.id); openRoles(); },
    });
  }

  const languages = lang === 'nl' ? ['nl', 'en'] : ['en', 'nl'];
  sheet.open(h('form', { novalidate: true, onsubmit: submit },
    pageHead(isNew ? t('New role') : t('Edit role'), inUse.length ? t('On {n}', { n: reach(inUse) }) : '', openRoles),
    languages.map((code) => h('div', { class: 'field' },
      h('span', { text: LANG_LABEL[code]() }),
      inputs[code],
      notes[code],
      !inputs[code].value && suggest(code))),
    h('p', { class: 'sheet-note', text: t('Books keep the Dutch word, as the booklog has it. Changing it changes the books that have this role.') }),
    aliases.length > 0 && h('div', { class: 'sheet-section' },
      h('h3', { text: t('Also written as') }),
      aliasChips,
      h('p', { class: 'sheet-note', text: t('What you type, and what comes from a lookup or the assistant, is written as this role when it is one of these.') })),
    h('div', { class: 'btn-row sheet-actions' },
      error,
      !isNew && !inUse.length && h('button', { class: 'btn btn-quiet btn-danger', type: 'button', 'aria-label': t('Delete role'), onclick: remove }, icon('trash')),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: () => openRoles() }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), isNew ? t('Add role') : t('Save')))));
}

/* ───────────────────────── Settings sheet ───────────────────────── */

/** Offered only on a phone or tablet (a touch screen): on a desktop the browser tab does fine,
    and the browser has its own install button for whoever wants one. */
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  if (matchMedia('(pointer: coarse)').matches) installPrompt = e;
});

/* Settings: a short list, each row a page of its own (Account, Language, Words: the words the app
   keeps in two languages, a short list of its own; lookups, the shelf as a file, about). A page
   under it has Back (and Escape, and the phone's back gesture) to the list, and Close to leave. */

let settingsDepth = 0;
/** Opens a page under Settings: `render` draws it with pageHead. Back returns to the list, or to page `from` (a page under a page). */
function openPage(render, from = openSettings) {
  settingsDepth += 1;
  openLayer(() => { settingsDepth = Math.max(0, settingsDepth - 1); if (sheet.isOpen) from(); });
  render();
}
/** The head of a page: Back (to `back`, or to the Settings list when it is under it), and Close. */
function pageHead(title, sub, back) {
  return h('div', { class: 'sheet-head page-nav' },
    (back || settingsDepth > 0) && h('button', { class: 'icon-btn page-back', type: 'button', 'aria-label': t('Back'), title: t('Back'), 'data-cancel': true, onclick: () => (back ? back() : closeLayer()) }, icon('back')),
    h('div', { class: 'page-nav-title' }, h('h2', { class: 'sheet-title', text: title }), sub && h('p', { class: 'sheet-sub', text: sub })),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Close'), 'data-close': true, onclick: () => closeLayersThen(() => {}) }, icon('x')));
}
/** A row of a list that opens something: its name, a line about it, a chevron. */
const navRow = (label, about, onclick) => h('div', { class: 'list-row nav-row' },
  h('button', { class: 'list-name', type: 'button', onclick }, h('span', { text: label }), about && h('small', { text: about })),
  h('span', { class: 'list-go', 'aria-hidden': 'true' }, icon('chevron')));
const navGroup = (title, ...rows) => h('div', { class: 'sheet-section nav-group-rows' }, title && h('h3', { text: title }), h('div', { class: 'list-rows' }, rows.filter(Boolean)));

function accountAbout() {
  if (!sync.user) return t('Not signed in · sync your shelf between devices');
  if (sync.error) return t('Signed in as {user} · {error}', { user: sync.user, error: sync.error });
  if (refusedCount()) return t('Signed in as {user} · {n} not accepted', { user: sync.user, n: plural(refusedCount(), 'change') });
  if (sync.aside.length) return t('Signed in as {user} · {n} kept aside', { user: sync.user, n: plural(sync.aside.length, 'change') });
  return t('Signed in as {user}', { user: sync.user }) + (sync.last ? ` · ${t('synced {when}', { when: agoText(sync.last) })}` : '');
}
function languageAbout() {
  return langChoice in LANGS ? LANGS[langChoice] : t('Same as this device');
}

function openSettings() {
  sync.summary = h('small', { text: accountAbout() });
  sheet.open(h('div', { class: 'settings-hub' },
    sheetHead(t('Settings')),
    installPrompt && h('button', {
      class: 'btn btn-primary btn-block', type: 'button',
      onclick: async () => { const p = installPrompt; installPrompt = null; sheet.close(); await p.prompt(); },
    }, icon('download'), t('Install Folio on this phone')),
    navGroup(null,
      h('div', { class: 'list-row nav-row' },
        h('button', { class: 'list-name', type: 'button', onclick: () => openPage(openAccountPage) }, h('span', { text: t('Account') }), sync.summary),
        h('span', { class: 'list-go', 'aria-hidden': 'true' }, icon('chevron'))),
      navRow(t('Language'), languageAbout(), () => openPage(openLanguagePage)),
      navRow(t('Words'), wordsAbout(), () => openPage(openWordsPage))),
    navGroup(t('Your shelf'),
      sync.user && sharing?.allowed && navRow(t('Public library'), sharingAbout(), () => openPage(openLibraryPage)),
      attentionRow(),
      navRow(t('Paper copies'), paperAbout(), () => openPage(openPaperPage)),
      navRow(t('Lookups'), settings.googleKey ? t('Open Library, and Google Books with your key') : t('Open Library and Google Books'), () => openPage(openLookupsPage)),
      navRow(t('As a file'), t('Backup, restore, export'), () => openPage(openFilePage)),
      navRow(t('Trash'), trashAbout(), () => openPage(openTrashPage)),
      navRow(t('About'), lateJobs().length ? t('Not working on the server: {what}', { what: lateJobs().map((job) => JOB_NAME[job.name]()).join(', ') }) : t('Version {version}', { version: APP_VERSION }), () => openPage(openAboutPage)))));
  fetchBooklogNames();
  // Whether this account may share its library is the server's to say: allowed since the list
  // was drawn (the admin just said so), the list is drawn again with Public library in it.
  const shownAllowed = !!sharing?.allowed;
  fetchSharing().then(() => {
    if (!!sharing?.allowed !== shownAllowed && sheet.isOpen && $('sheetBody').querySelector('.settings-hub')) openSettings();
  });
  if (sync.user && !sync.running && time(sync.last) < Date.now() - 30000) runSync();
}

/** What Settings says of Words: the four kinds of word, and what among them wants seeing to. */
function wordsAbout() {
  const tidy = tagsToTidy(), roles = T.survey(books, roleVocab().all).unknown.length, lacking = listWordsLacking().length;
  const todo = [lacking && t('{n} without a name in both languages', { n: lacking }), tidy && t('{n} to tidy', { n: tidy }),
    roles && t('{n} to sort out', { n: plural(roles, 'word') })].filter(Boolean);
  return todo.length ? todo.join(' · ') : t('Lists, categories, tags and roles');
}

/* Settings → Words: the words the app keeps in two languages, each kind a page of its own.
   Back from one of them comes here. */
function openWordsPage() {
  const roles = T.survey(books, roleVocab().all);
  const tidy = tagsToTidy();
  sheet.open(h('div', { class: 'words-hub' },
    pageHead(t('Words')),
    navGroup(null,
      navRow(t('Lists'), [plural(lists.length, 'list'), listWordsLacking().length && t('{n} without a name in both languages', { n: listWordsLacking().length })].filter(Boolean).join(' · '), () => openPage(openLists, openWordsPage)),
      navRow(t('Categories'), plural(categoryNames().length, 'category'), () => openPage(openCategories, openWordsPage)),
      navRow(t('Tags'), [plural(T.counts(books, 'tags').size, 'tag'), tidy && t('{n} to tidy', { n: tidy })].filter(Boolean).join(' · '), () => openPage(openTags, openWordsPage)),
      navRow(t('Roles'), [plural(roleVocab().all.length, 'role'), roles.unknown.length && t('{n} to sort out', { n: plural(roles.unknown.length, 'word') })].filter(Boolean).join(' · '), () => openPage(openRoles, openWordsPage)))));
}

/* A public library, the owner's side (docs/plans/public-library-plan.md, 3.6). Whether this account
   may share is the admin's to say (the server's `allowed`); turning it on, the name in its
   address and its title are the owner's, kept on the server. Which lists are public is
   `public: true` on each list, which syncs like the rest of it. */

/** What the server said last: {allowed, enabled, slug, title: {en, nl}, about: {en, nl}}, or null. */
let sharing = store.get('library', null);
async function fetchSharing() {
  if (!sync.user || VISITING || navigator.onLine === false) return sharing;
  try { sharing = await api('library'); store.set('library', sharing); } catch {}
  return sharing;
}
const publicLists = () => lists.filter((l) => l.public === true);
/** The books a visitor sees: on a public list, or with an edition on one (as the server has it, shelf/public.py). */
function publicBooks() {
  const open = new Set(publicLists().map((l) => l.id));
  const on = (map) => Object.keys(map || {}).some((id) => open.has(id));
  return books.filter((b) => on(R.ownLists(b)) || editionsOf(b).some((e) => on(e.lists)));
}
const libraryAddress = () => (sharing?.slug ? new URL(`u/${sharing.slug}`, abs('./')).href : '');
const previewAddress = () => new URL(`u/${sharing?.slug || 'preview'}?preview`, abs('./')).href;
function sharingAbout() {
  if (!sharing?.enabled) return t('Not shared');
  return t('Shared · {n} on {lists}', { n: plural(publicBooks().length, 'book'), lists: plural(publicLists().length, 'list') });
}

function openLibraryPage() {
  let confirming = false;
  const error = errorLine();
  const fail = (message) => { error.textContent = message; error.hidden = false; };
  const send = async (data) => {
    error.hidden = true;
    try { sharing = await api('library', data); store.set('library', sharing); return true; }
    catch (err) { fail(err.status ? err.message : t('Couldn’t reach the server. Are you online?')); return false; }
  };

  // The name in the address, the title and the introduction: as the server has them, until saved.
  const slug = h('input', { name: 'slug', value: sharing?.slug || '', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 40, pattern: '[a-z0-9-]+' });
  const twoLangs = (label, said, multi) => {
    const tag = { en: t('English'), nl: t('Dutch') };
    const inputs = Object.fromEntries(['en', 'nl'].map((code) => [code, multi
      ? h('textarea', { rows: 3, lang: code, maxlength: 1000, 'aria-label': `${label} (${tag[code]})` })
      : h('input', { lang: code, maxlength: 120, autocomplete: 'off', 'aria-label': `${label} (${tag[code]})` })]));
    for (const code of ['en', 'nl']) inputs[code].value = said?.[code] || '';
    const order = lang === 'nl' ? ['nl', 'en'] : ['en', 'nl'];
    return {
      el: h('div', { class: 'field bilingual' }, h('span', { text: label }),
        h('div', { class: multi ? 'stack' : 'field-row' }, order.map((code) => h('label', { class: 'lang-input' }, inputs[code], h('small', { text: tag[code] }))))),
      value: () => ({ en: inputs.en.value.trim(), nl: inputs.nl.value.trim() }),
    };
  };
  const title = twoLangs(t('Title'), sharing?.title, false);
  const about = twoLangs(t('Introduction'), sharing?.about, true);
  const said = () => ({ slug: slug.value.trim().toLowerCase(), title: title.value(), about: about.value() });
  let opening = said();

  function draw() {
    const on = !!sharing?.enabled, open = publicLists(), shown = publicBooks(), address = libraryAddress();
    const names = open.map(listName).join(', ');
    const consequence = open.length
      ? t('{books} on {lists} ({names}).', { books: plural(shown.length, 'book'), lists: plural(open.length, 'list'), names })
      : t('No list is public yet: choose them below.');
    const toggle = async (enabled) => { if (await send({ enabled })) { confirming = false; draw(); toast(enabled ? t('Your library is public') : t('Your library is private again')); } };
    const listRow = (list) => h('label', { class: 'check-line public-list' },
      h('input', {
        type: 'checkbox', checked: list.public === true,
        onchange: async (e) => { list.public = e.target.checked; await saveList(list); draw(); },
      }),
      h('span', null, listName(list), h('small', { text: plural(books.filter((b) => shelves(b)[list.id]).length, 'book') })));

    const redrawn = $('sheetBody').querySelector('.library-page') && $('sheetBody').scrollTop;
    sheet.open(h('div', { class: 'library-page' },
      pageHead(t('Public library'), on ? t('Shared') : t('Not shared')),
      h('div', { class: 'sheet-section' },
        on && address && h('div', { class: 'library-address' },
          h('a', { href: address, target: '_blank', rel: 'noopener', text: address.replace(/^https?:\/\//, '') }),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn btn-outline', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(address); toast(t('Address copied')); } catch { toast(t('Couldn’t copy the address')); } } }, icon('copy'), t('Copy')),
            navigator.share && h('button', { class: 'btn btn-outline', type: 'button', onclick: () => navigator.share({ url: address, title: inLang(sharing.title) || 'Folio' }).catch(() => {}) }, icon('share'), t('Share')))),
        h('p', { class: 'sheet-note' }, on ? t('Anyone with the address can read: {what}', { what: consequence }) : t('Only you see your shelf. Shared, anyone with its address can read the books on the lists you choose: {what}', { what: consequence })),
        confirming
          ? h('div', { class: 'confirm-box' },
            h('p', { text: t('Anyone with the address will see {books}: their titles, covers and editions, and where Read, Reading or Did not finish is public, your reviews, ratings and progress. Notes on lists never go along.', { books: plural(shown.length, 'book') }) }),
            h('div', { class: 'btn-row' },
              h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), onclick: () => { confirming = false; draw(); } }),
              h('button', { class: 'btn btn-primary', type: 'button', onclick: () => toggle(true) }, icon('check'), t('Share it'))))
          : on
            ? h('div', { class: 'btn-row' },
              h('a', { class: 'btn btn-outline', href: address, target: '_blank', rel: 'noopener' }, icon('eye'), t('See it as a visitor')),
              h('button', { class: 'btn btn-outline btn-danger', type: 'button', text: t('Stop sharing'), onclick: () => toggle(false) }))
            : h('div', { class: 'stack' },
              h('button', { class: 'btn btn-primary btn-block', type: 'button', disabled: !open.length, onclick: () => { confirming = true; draw(); } }, icon('share'), t('Share my library')),
              // Before sharing: the library as it would be, from the server's own filtering, for you alone.
              open.length > 0 && h('a', { class: 'btn btn-outline btn-block', href: previewAddress(), target: '_blank', rel: 'noopener' }, icon('eye'), t('See it as a visitor'))),
        error),
      h('div', { class: 'sheet-section' },
        h('h3', { text: t('Public lists') }),
        h('div', { class: 'stack' }, lists.map(listRow)),
        h('p', { class: 'sheet-note', text: t('A book is shown when it, or one of its copies, is on a public list, and only with what public lists say: its reviews and ratings when Read or Did not finish is public, its progress when Reading is.') })),
      h('form', {
        class: 'sheet-section', novalidate: true,
        onsubmit: async (e) => {
          e.preventDefault();
          const name = slug.value.trim().toLowerCase();
          if (!/^[a-z0-9][a-z0-9-]{0,38}[a-z0-9]$/.test(name)) { fail(t('A name of lowercase letters, digits and hyphens, please, at most 40.')); slug.focus(); return; }
          // Only what was changed here, each language by itself: the rest is as the server has it by now (forms.js).
          const now = said(), changed = F.changedIn(opening, now);
          for (const key of ['title', 'about']) if (key in changed) changed[key] = { ...now[key], ...sharing?.[key], ...Object.fromEntries(Object.keys(F.changedIn(opening[key], now[key])).map((code) => [code, now[key][code]])) };
          if (await send(changed)) { opening = now; toast(t('Saved')); draw(); }
        },
      },
      h('h3', { text: t('How it is shown') }),
      h('label', { class: 'field' }, h('span', { text: t('Name in the address') }), h('div', { class: 'slug-field' }, h('small', { text: new URL('u/', abs('./')).href.replace(/^https?:\/\//, '') }), slug)),
      title.el,
      about.el,
      h('button', { class: 'btn btn-outline btn-block', type: 'submit' }, icon('check'), t('Save'))),
      h('p', { class: 'sheet-note', text: t('Search engines are asked not to list it, but it is not secret: anyone with the address can open it. Visitors see what the server has, so a change shows once it has synced.') })));
    if (redrawn) $('sheetBody').scrollTop = redrawn;
  }
  draw();
  // What the server says now (another device may have changed it).
  fetchSharing().then(() => { if (sheet.isOpen && $('sheetBody').querySelector('.library-page')) draw(); });
}

function openAccountPage() {
  sync.box = h('div', { class: 'sheet-section account' });
  sheet.open(h('div', null, pageHead(t('Account')), sync.box));
  renderAccount();
}

function openLanguagePage() {
  const chip = (code, label) => h('button', {
    class: 'chip', type: 'button', text: label, 'aria-pressed': String(langChoice === code || (code === 'auto' && !(langChoice in LANGS))),
    onclick: () => { store.set('lang', code); location.reload(); },
  });
  sheet.open(h('div', null, pageHead(t('Language')),
    h('div', { class: 'sheet-section' },
      h('div', { class: 'chips' }, chip('auto', t('Same as this device')), Object.entries(LANGS).map(([code, label]) => chip(code, label))),
      h('p', { class: 'sheet-note', text: t('The app’s own words. Roles, categories and tags are shown in this language too, where they have a name in it (Settings → Words).') }))));
}

function openLookupsPage() {
  const key = h('input', { type: 'text', value: settings.googleKey, placeholder: t('Optional'), autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  key.addEventListener('change', () => { settings.googleKey = key.value.trim(); store.set('googleKey', settings.googleKey); });
  sheet.open(h('div', null, pageHead(t('Lookups')),
    h('div', { class: 'sheet-section' },
      h('label', { class: 'field' }, h('span', { text: t('Google Books API key') }), key),
      h('p', { class: 'sheet-note' },
        t('Lookups ask Open Library and Google Books. Google’s shared, keyless quota often runs dry; a free key of your own (Google Cloud console → Books API) makes it dependable. It is stored only on this device.')))));
}

/* Settings → Trash: what was deleted, kept until you empty it. Books, and copies and reads deleted
   from a book on the shelf (a trashed book keeps its own inside it). Each can be put back or
   deleted for good; Empty deletes them all, or those older than 90 days. Deleted for good, a book
   is gone from every device; the booklog keeps its pages. */

const OLD = 90 * 86400000;
/** What is in the Trash: [{at, book, entry?}] (entry: a copy or read from that book), newest first. */
const trashItems = () => [
  ...trash.map((book) => ({ at: book.trashed, book })),
  ...books.flatMap((book) => (book.trash || []).map((entry) => ({ at: entry.at, book, entry }))),
].sort((a, b) => (String(a.at) < String(b.at) ? 1 : -1));
let redrawTrash = null;
function renderTrashCount() { if (redrawTrash && sheet.isOpen && $('sheetBody').querySelector('.trash-page')) redrawTrash(); }
const trashAbout = () => (trashItems().length ? t('{n} kept until you empty it', { n: trashItems().length }) : t('Empty'));

/** Deletes Trash items for good: books everywhere, copies and reads out of their book. */
async function emptyTrash(items) {
  const changed = new Set();
  for (const { book, entry } of items) {
    if (!entry) { await deleteForGood(book); continue; }
    book.trash = (book.trash || []).filter((x) => x !== entry);
    if (!book.trash.length) delete book.trash;
    changed.add(book);
  }
  if (changed.size) await saveBooks([...changed]);
}

function openTrashPage() {
  let confirming = null;   // the items Empty would delete, while it asks
  function draw() {
    const items = trashItems(), old = items.filter((it) => Date.now() - time(it.at) > OLD);
    const what = ({ book, entry }) => {
      if (!entry) return { title: displayTitle(book), about: [book.dropped && book.boeken && t('Dropped: its page goes from {host}', { host: booklogHost() }), book.boeken && !book.dropped && t('Its page on {host} stays', { host: booklogHost() })].filter(Boolean).join(' · ') };
      if (entry.edition) return { title: displayTitle(book), about: [t('Edition'), editionLine(entry.edition, book), (entry.reads || entry.reviews) && plural((entry.reads || entry.reviews).length, 'read')].filter(Boolean).join(' · ') };
      const said = entry.read ? R.reviewOf(entry.read) : entry.review || {};
      return { title: displayTitle(book), about: [t('A read'), said.date && longDate(said.date), said.rating != null && `★ ${said.rating}`].filter(Boolean).join(' · ') || t('Review') };
    };
    const row = (it) => {
      const { title, about } = what(it);
      return h('div', { class: 'list-row trash-row' },
        h('div', { class: 'list-name' }, h('span', { text: title }), h('small', { text: [about, agoText(it.at)].filter(Boolean).join(' · ') })),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Put back'), title: t('Put back'), onclick: async () => {
          if (it.entry) { unbin(it.book, it.entry); await saveBook(it.book); } else await putBackBook(it.book);
          toast(t('Put back: {title}', { title }));
          draw();
        } }, icon('undo')),
        h('button', { class: 'icon-btn btn-danger', type: 'button', 'aria-label': t('Delete for good'), title: t('Delete for good'), onclick: () => { confirming = [it]; draw(); } }, icon('trash')));
    };
    const top = $('sheetBody').querySelector('.trash-page') ? $('sheetBody').scrollTop : 0;
    sheet.open(h('div', { class: 'trash-page' },
      pageHead(t('Trash'), items.length ? t('{n} kept until you empty it', { n: items.length }) : t('Empty')),
      confirming && h('div', { class: 'sheet-section' }, h('div', { class: 'confirm-box' },
        h('p', { text: confirming.length === 1 ? t('Delete “{title}” for good? It can’t be put back after this.', { title: what(confirming[0]).title })
          : t('Delete {n} for good? They can’t be put back after this.', { n: confirming.length }) }),
        confirming.some((it) => !it.entry && it.book.boeken && !it.book.dropped) && h('p', { class: 'sheet-note', text: t('The booklog keeps their pages.') }),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), onclick: () => { confirming = null; draw(); } }),
          h('button', { class: 'btn btn-outline btn-danger', type: 'button', onclick: async () => {
            const gone = confirming;
            confirming = null;
            // Refused by the storage, it says so and what wasn't deleted stays in the Trash (review of 3.19.0, 4.2).
            try { await emptyTrash(gone); toast(t('Deleted for good')); } finally { draw(); }
          } }, icon('trash'), t('Delete'))))),
      h('div', { class: 'sheet-section' },
        items.length
          ? h('div', { class: 'list-rows' }, items.map(row))
          : h('p', { class: 'sheet-note', text: t('Nothing in the Trash. What you delete comes here, and stays until you empty it.') })),
      items.length > 0 && h('div', { class: 'sheet-section' },
        h('div', { class: 'stack' },
          old.length > 0 && old.length < items.length && h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => { confirming = old; draw(); $('sheetBody').scrollTop = 0; } }, t('Empty what is older than 90 days ({n})', { n: old.length })),
          h('button', { class: 'btn btn-outline btn-block btn-danger', type: 'button', onclick: () => { confirming = items; draw(); $('sheetBody').scrollTop = 0; } }, icon('trash'), t('Empty the Trash'))),
        h('p', { class: 'sheet-note', text: t('Nothing goes by itself. A book you deleted keeps its page on {host}; deleted for good, it is gone from every device.', { host: booklogHost() || t('the booklog') }) }))));
    if (!confirming) $('sheetBody').scrollTop = top;
  }
  redrawTrash = draw;
  draw();
}

function openFilePage() {
  sheet.open(h('div', null, pageHead(t('Your shelf, as a file')),
    h('div', { class: 'sheet-section' },
      h('h3', { text: t('Backup') }),
      h('div', { class: 'stack' },
        h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: openBackup }, icon('download'), t('Back up')),
        h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openPage(openRestorePage, openFilePage) }, icon('upload'), t('Restore'))),
      h('p', { class: 'sheet-note', text: t('A backup holds everything on this device: every book with its copies, reads and lists, every list, and the words and series you named. Covers go as the books hold them: an address, or a small copy of a picture taken here. The large pictures the server keeps are not in it.') })),
    h('div', { class: 'sheet-section' },
      h('h3', { text: t('Export') }),
      h('div', { class: 'stack' },
        h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openExport('json') }, icon('download'), t('Export as JSON')),
        h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openExport('goodreads') }, icon('download'), t('Export for Goodreads, StoryGraph…'))),
      h('p', { class: 'sheet-note', text: t('StoryGraph, BookWyrm, Hardcover, LibraryThing and Goodreads, all free, can import the CSV: a public page of what you read, with your ratings and reviews.') })),
    h('div', { class: 'sheet-section' },
      h('h3', { text: t('As a website') }),
      h('div', { class: 'stack' },
        h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openExport('html') }, icon('download'), t('Export as web pages (HTML)')),
        h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openExport('hugo') }, icon('download'), t('Export for Hugo')),
        h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => openExport('eleventy') }, icon('download'), t('Export for Eleventy (11ty)'))),
      h('p', { class: 'sheet-note', text: t('A zip: a website to browse, with a page for every book, author, series and list, to put on any web server; or Markdown pages, one per read, for a Hugo or Eleventy site of your own. The covers go in the zip, or the pages link to them.') }))));
}

/** What Settings → About says of the server's nightly copy (docs/server.md). */
function serverBackupText({ made, checked }) {
  const out = [t('The server made its last nightly copy {when}.', { when: agoText(made) })];
  if (time(checked) - time(made) > 60000) out.push(t('Nothing has changed since; it last looked {when}.', { when: agoText(checked) }));
  return out.join(' ');
}

/** What the server does by itself, by the clock (server/shelf/jobs.py): what each is called. */
const JOB_NAME = { booklog: () => t('Keeping in step with the booklog'), covers: () => t('Fetching covers'), hardcover: () => t('Sending to Hardcover'), series: () => t('Looking for new volumes'), backup: () => t('The nightly copy') };
/** The jobs that haven't worked for longer than they should: for the line under About in Settings. */
const lateJobs = () => (sync.user && sync.jobs || []).filter((job) => job.late && JOB_NAME[job.name]);

/** Settings → About: each of the server's jobs with when it last worked, and what is wrong when something is. For a staff account. */
function serverJobs() {
  const jobs = (sync.user && sync.jobs || []).filter((job) => JOB_NAME[job.name]);
  if (!jobs.length) return null;
  return h('div', { class: 'sheet-section server-jobs' }, h('h3', { text: t('What the server does by itself') }),
    h('div', { class: 'list-rows' }, jobs.map((job) => h('div', { class: 'list-row' }, h('div', { class: 'list-name' },
      h('span', { text: JOB_NAME[job.name]() }),
      h('small', { text: job.name === 'backup' && sync.backup ? serverBackupText(sync.backup) : job.done ? t('Last worked {when}', { when: agoText(job.done) }) : job.ran ? t('Hasn’t worked yet') : t('Nothing heard of it yet') }),
      job.late && !job.error && h('small', { class: 'job-wrong', text: t('That is longer ago than it should be: it may have stopped.') }),
      job.error && h('small', { class: 'job-wrong', text: t('Failed {when}: {why}', { when: agoText(job.ran), why: job.error }) }))))));
}

function openAboutPage() {
  const kept = h('p', { class: 'sheet-note' });
  sheet.open(h('div', null, pageHead(t('About'), t('Version {version}', { version: APP_VERSION })),
    navGroup(null, navRow(t('Release notes'), t('What each version changed'), () => openPage(openReleaseNotes, openAboutPage))),
    h('div', { class: 'sheet-section' },
      h('p', { class: 'sheet-note', text: t('Your shelf is stored on this device, and on the server too while you’re signed in. Back it up now and then to keep a copy of your own (Settings → As a file). Book data comes from Open Library and Google Books.') }),
      kept,
      h('p', { class: 'sheet-note', text: t('Nothing about you is collected: no analytics, no advertising, no cookies but those that keep you signed in. Lookups go from this device to Open Library and Google Books, which see what is looked up. With an account, what you describe or photograph for the assistant goes through the server to OpenAI, and the server keeps the usual log of visits.') }),
      h('p', { class: 'sheet-note', text: t('Folio is free and comes as is, without guarantees (MIT licence).') })),
    serverJobs()));
  keepShelf().then((yes) => {
    if (books.length) kept.textContent = yes ? t('This browser keeps your shelf even when space runs low.') : t('This browser may clear your shelf when space runs low, or after weeks unused (Safari, unless Folio is installed).');
  });
}

/**
 * Settings → About → Release notes: docs/release-notes.md as the deploy puts it beside the app,
 * read here (headings, lists, bold, italics, code). In English, as written. The latest ten releases
 * first, the rest on asking.
 */
function openReleaseNotes() {
  const body = h('div', { class: 'release-notes' }, h('p', { class: 'sheet-note', text: t('Loading…') }));
  sheet.open(h('div', null, pageHead(t('Release notes'), t('Version {version}', { version: APP_VERSION })), body));
  fetch('docs/release-notes.md', { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((text) => {
    const releases = text.split(/^(?=## )/m).filter((part) => part.startsWith('## '));
    const shown = (n) => fill(body, releases.slice(0, n).map(notesSection),
      releases.length > n && h('button', { class: 'btn btn-outline btn-block', type: 'button', text: t('Show earlier versions'), onclick: () => shown(releases.length) }));
    shown(10);
  }).catch(() => fill(body, h('p', { class: 'sheet-note', text: t('The release notes could not be loaded. They are in docs/release-notes.md.') })));
}

/** One release of the notes (Markdown: a ## heading, paragraphs, - lists) as a section. */
function notesSection(md) {
  const inline = (s) => {
    const out = [];
    const re = /\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`|\[(.+?)\]\((.+?)\)/g;
    let at = 0, m;
    while ((m = re.exec(s))) {
      if (m.index > at) out.push(s.slice(at, m.index));
      out.push(m[1] ? h('b', { text: m[1] }) : m[2] ? h('i', { text: m[2] }) : m[3] ? h('code', { text: m[3] }) : m[4]);
      at = re.lastIndex;
    }
    if (at < s.length) out.push(s.slice(at));
    return out;
  };
  const [head, ...lines] = md.trim().split('\n');
  const blocks = [];
  let list = null, para = null;
  for (const line of lines) {
    if (!line.trim()) { list = para = null; continue; }
    const item = line.match(/^\s*[-*] (.*)$/);
    if (item) { if (!list) blocks.push({ ul: list = [] }); list.push(item[1]); para = null; }
    else if (list && /^\s+/.test(line)) list[list.length - 1] += ` ${line.trim()}`;
    else if (para) para.push(line.trim());
    else { list = null; blocks.push({ p: para = [line.trim()] }); }
  }
  return h('section', { class: 'sheet-section release' }, h('h3', { text: head.replace(/^##\s*/, '') }),
    blocks.map((b) => (b.ul ? h('ul', null, b.ul.map((x) => h('li', null, inline(x)))) : h('p', null, inline(b.p.join(' '))))));
}

/* ───────────────────────── Needs attention ─────────────────────────

   What could be better on the shelf, a kind at a time: each kind is a filter (its address), so
   a tap shows those books on the shelf, where the tools for them are (the cover queue, Propose
   categories, Combine, Not the same book, No cover exists); the slips in series are a page of
   their own (openSlipsPage), as they are about a series, not a book. A kind can wait a month (Later) or
   not be looked for at all (Don't check), kept as a word record {id: "attention:covers", kind:
   "attention", value: "covers", until, off}, synced like the others. What waits on syncing
   (copies kept aside, changes the server refused) is said here too, and opens Account. */
const ATTENTION = [
  { key: 'covers', address: '#/?other=nocover', name: () => t('Without a cover'), about: () => t('Go through them, or say no cover exists') },
  { key: 'pages', address: '#/?other=nopages', name: () => t('Without a page count'), about: () => t('Paper and e-book copies') },
  { key: 'language', address: '#/?language=none', name: () => t('Without a language'), about: () => t('The language a copy is in') },
  { key: 'original', address: '#/?original=none', name: () => t('Original language unknown'), about: () => t('The language a book was written in') },
  { key: 'format', address: '#/?format=none', name: () => t('Without a format'), about: () => t('Select them, then Edit: paper, e-book or audiobook') },
  { key: 'category', address: '#/?category=none', name: () => t('Without a category'), about: () => t('Select them, then Propose categories') },
  { key: 'twins', address: '#/?other=twins', name: () => t('Possibly the same book'), about: () => t('Combine them, or say they are not the same') },
  { key: 'slips', page: () => openSlipsPage(), count: () => slipCount(slipsNow()), name: () => t('Numbers and names in series'), about: () => t('Numbers twice or missing, a name written two ways') },
  { key: 'notfound', address: '#/?other=notfound', name: () => t('Not found by the catalogues'), about: () => t('Scanned, but no catalogue knew the ISBN') },
  { key: 'unpublished', address: '#/?other=unpublished', name: () => t('Not published to the booklog'), about: () => t('Publishing failed; the book says why') },
  { key: 'begun', address: '#/?other=begun', name: () => t('Reviews begun'), about: () => t('Begun while reading, not finished') },
  { key: 'reference', address: '#/?other=maybereference', name: () => t('Maybe reference works'), about: () => t('Select them, then Edit: reference work, or not') },
  { key: 'aside', sync: true, count: () => sync.aside.length, name: () => t('Kept aside on this device'), about: () => t('Changed here and on another device: choose under Account') },
  { key: 'refused', sync: true, count: () => refusedCount(), name: () => t('Not taken by the server'), about: () => t('Waiting under Account') },
];
const attentionWord = (key) => terms.find((r) => r?.kind === 'attention' && r.value === key && !r.gone) || null;
/** Whether a kind is looked for now: not switched off, and not put off till later. */
const attentionOn = (key) => { const w = attentionWord(key); return !w || (!w.off && !(w.until && w.until > new Date().toISOString())); };
/** [{issue, n}]: how many books of each kind, those looked for now first. */
function attentionCounts() {
  // Every kind is a filter on all books: what can be filtered by is worked out once for all of them.
  const kept = { ...view };
  let facets;
  try { readRoute('#/'); facets = facetsOf(); } finally { Object.assign(view, kept); }
  return ATTENTION.map((issue) => ({ issue, n: issue.count ? issue.count() : placeFound(issue.address, '', facets).length }));
}
let attentionLast = null;   // the summary as last counted: shown at once, counted again a moment later
const attentionSummary = (counts) => {
  const open = counts.filter(({ issue, n }) => n > 0 && attentionOn(issue.key));
  return open.length ? t('{n} kinds to see to', { n: open.length }) : t('All in order');
};
/** The row under Settings → Your shelf: its count is made after the page is drawn. */
function attentionRow() {
  const row = navRow(t('Needs attention'), attentionLast || ' ', () => openPage(openAttentionPage));
  setTimeout(() => {
    attentionLast = attentionSummary(attentionCounts());
    const small = row.querySelector('small');
    if (small) small.textContent = attentionLast;
  }, 0);
  return row;
}
async function setAttention(key, patch) {
  const prior = attentionWord(key);
  const record = { ...(prior || { id: `attention:${key}`, kind: 'attention', value: key }), ...patch };
  for (const [k, v] of Object.entries(patch)) if (v == null) delete record[k];
  await saveTerm(record);
}

function openAttentionPage() {
  const counts = attentionCounts();
  attentionLast = attentionSummary(counts);
  const now = counts.filter(({ issue, n }) => n > 0 && attentionOn(issue.key));
  const waiting = counts.filter(({ issue }) => !attentionOn(issue.key));
  const go = (issue) => (issue.page ? openPage(issue.page, openAttentionPage) : closeLayersThen(() => (issue.sync ? (openSettings(), openPage(openAccountPage)) : openSearch({ address: issue.address, q: '' }))));
  const until = (key) => { const w = attentionWord(key); return w?.off ? t('not checked') : w?.until ? t('later, from {date}', { date: new Date(w.until).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' }) }) : ''; };
  const redraw = () => openAttentionPage();
  const row = ({ issue, n }) => h('div', { class: 'list-row nav-row attention-row' },
    h('button', { class: 'list-name', type: 'button', onclick: () => go(issue) },
      h('span', { text: issue.name() }), h('small', { text: issue.about() })),
    h('b', { class: 'attention-count', text: statNumber(n) }),
    h('span', { class: 'attention-actions' },
      h('button', { class: 'link-btn', type: 'button', title: t('Hide this for a month'), text: t('Later'),
        onclick: async () => { await setAttention(issue.key, { until: new Date(Date.now() + 30 * 864e5).toISOString(), off: null }); redraw(); } }),
      h('button', { class: 'link-btn', type: 'button', title: t('Stop looking for this, until you check it again'), text: t('Don’t check'),
        onclick: async () => { await setAttention(issue.key, { off: true, until: null }); redraw(); } })));
  sheet.open(h('div', { class: 'attention-page' },
    pageHead(t('Needs attention'), attentionLast),
    h('p', { class: 'sheet-note', text: t('What could be better on your shelf, a kind at a time. A tap shows those books on your shelf, where they can be put right.') }),
    now.length ? h('div', { class: 'list-rows' }, now.map(row)) : h('p', { class: 'no-results', text: t('Nothing needs attention.') }),
    waiting.length > 0 && h('div', { class: 'sheet-section' },
      h('h3', { text: t('Not now') }),
      h('div', { class: 'list-rows' }, waiting.map(({ issue, n }) => h('div', { class: 'list-row attention-row' },
        h('span', { class: 'list-name' }, h('span', { text: issue.name() }), h('small', { text: [until(issue.key), n ? (issue.count ? statNumber(n) : plural(n, 'book')) : ''].filter(Boolean).join(' · ') })),
        h('button', { class: 'link-btn', type: 'button', text: t('Check again'), onclick: async () => { await setAttention(issue.key, { off: null, until: null }); redraw(); } })))))));
}

/* What looks wrong in how series are numbered and named (slips.js), series by series. A book opens, to
   put its number right; the series' name leads to the series, where Look up knows the numbers. "Right as
   it is" is kept on the series' record (`asis`), so it holds on your other devices too. */
const slipsNow = () => seriesSlips(books, (name) => seriesRecord(name)?.asis);

/** The books of the series `names`, all under `name`: one series again, with what was known of the others. One Undo. */
async function oneSeriesName(name, names, again) {
  const others = names.filter((x) => x !== name);
  const changed = books.filter((b) => others.includes(b.series));
  const before = changed.map((b) => [b, b.series]);
  const records = names.map((x) => [seriesId(x), structuredClone(seriesRecord(x))]);
  for (const b of changed) b.series = name;
  await saveBooks(changed);
  const known = others.map(seriesRecord).filter(Boolean);
  if (known.length) await saveSeries(name, known.reduce(oneRecord, seriesRecord(name) || {}));
  for (const x of others) if (seriesRecord(x)) await forgetTerm(seriesId(x));
  renderLibrary();
  again();
  toast(t('{n} now in “{name}”', { n: plural(changed.length, 'book'), name }), {
    action: t('Undo'), ms: 10000,
    onAction: async () => {
      for (const [b, series] of before) b.series = series;
      await saveBooks(changed);
      for (const [id, record] of records) if (record) await saveTerm(record); else if (terms.some((x) => x.id === id)) await forgetTerm(id);
      renderLibrary();
      if ($('sheetBody').querySelector('.slips-page')) again();
    },
  });
}

function openSlipsPage() {
  const slips = slipsNow(), host = booklogHost();
  const top = $('sheetBody').querySelector('.slips-page') ? $('sheetBody').scrollTop : 0;
  const right = async (series, slip) => { await saveSeries(series, { asis: rightAsIs(seriesRecord(series)?.asis, slip) }); openSlipsPage(); };
  const asIs = (series, slip, label = t('Right as it is')) => h('button', { class: 'link-btn', type: 'button', text: label, onclick: (e) => { e.currentTarget.disabled = true; right(series, slip); } });
  const head = (x, sub) => h('div', { class: 'slip-head' },
    h('button', { class: 'link-btn', type: 'button', onclick: () => leaveFor({ series: x.series }), text: x.series }), sub && h('small', { text: sub }));
  const bookRow = (b, action) => h('div', { class: 'slip-book' },
    h('button', { class: 'edition-row', type: 'button', onclick: () => openBook(b, null) }, coverEl(look(b)),
      h('span', { class: 'review-what' }, h('span', { text: displayTitle(b) }), h('small', { text: [b.author, metaLine(look(b), b)].filter(Boolean).join(' · ') })), icon('chevron')),
    action);
  const section = (kind, title, note, draw) => {
    const these = slips.filter((x) => x.kind === kind);
    return these.length > 0 && h('div', { class: 'sheet-section' }, h('h3', { text: title }), h('p', { class: 'sheet-note', text: note }),
      these.map((x) => h('div', { class: 'slip' }, ...draw(x))));
  };
  sheet.open(h('div', { class: 'slips-page' },
    pageHead(t('Numbers and names in series')),
    !slips.length && h('p', { class: 'no-results', text: t('Nothing needs attention.') }),
    section('names', t('One series, two names'), [t('Choose the name for all of them.'),
      host && slips.some((x) => x.kind === 'names' && books.some((b) => (b.boeken || b.boekenWanted) && x.names.some(({ name }) => name === b.series))) && t('What changes is published on {host} too.', { host })].filter(Boolean).join(' '),
    (x) => [
      h('div', { class: 'slip-names' }, x.names.map(({ name, n }) => h('button', { class: 'btn btn-outline', type: 'button',
        onclick: async (e) => { e.currentTarget.disabled = true; await oneSeriesName(name, x.names.map((y) => y.name), openSlipsPage); } },
      h('span', { text: name }), h('small', { text: plural(n, 'book') })))),
      asIs(x.series, x, t('Two different series'))]),
    section('same', t('Two books on one number'), t('Open the one that is wrong to change its number.'), (x) => [
      head(x, `#${x.number}`), x.books.map((b) => bookRow(b)), asIs(x.series, x)]),
    section('none', t('Without a number'), t('Others of the series have one. The series itself has Look up, which knows many numbers.'), (x) => [
      head(x, t('{n} with a number', { n: statNumber(x.numbered) })), x.books.map((b) => bookRow(b, asIs(x.series, { key: `-|${b.id}` }, t('Has no number'))))])));
  $('sheetBody').scrollTop = top;
}

/* Paper copies to see to: those without a cover where another copy of the book has one (an
   e-book's or audiobook's cover, chosen per book and copied onto the paper copy), and those no
   scan has said the ISBN of, to scan again (a scan fills such a copy in: works.js blankEdition). */

const isPaper = (book, e) => formatOf({ ...e, boeken: book.boeken }) === 'paper';
const hasCover = (e) => !!(e.cover || e.thumb);
const byTitle = (a, b) => fold(displayTitle(a.book)).localeCompare(fold(displayTitle(b.book)));
/** [{book, paper, others}]: a paper copy without a cover, with the book's copies that have one. */
const paperWithoutCover = () => books.flatMap((book) => {
  const others = editionsOf(book).filter(hasCover);
  return others.length ? editionsOf(book).filter((e) => isPaper(book, e) && !hasCover(e)).map((paper) => ({ book, paper, others })) : [];
}).sort(byTitle);
/** Whether a copy's cover is a photograph of it (taken in the scanner, straightened, or one's own picture). */
const coverIsPhoto = (e) => !!(e.coverPhoto || e.coverOriginal || (/^covers\/own\//.test(e.cover || '') && !e.coverSource));
/**
 * [{book, paper}]: a paper copy read and logged in the booklog that says no ISBN and wasn't
 * photographed, which a scan of its barcode fills in. Those added in Folio without an ISBN came
 * by their cover, a description or a list (a barcode always gives one): they are left as they are.
 */
const paperToScan = () => books.filter((book) => !book.pending).flatMap((book) => editionsOf(book)
  .filter((e) => isPaper(book, e) && !e.isbn && !coverIsPhoto(e) && R.reviewsOf(book).some((r) => r.ed === e.id && r.boeken))
  .map((paper) => ({ book, paper }))).sort(byTitle);
function paperAbout() {
  const covers = paperWithoutCover().length, scan = paperToScan().length;
  return [covers && t('{n} without a cover', { n: covers }), scan && t('{n} to scan again', { n: scan })].filter(Boolean).join(' · ') || t('All in order');
}

function openPaperPage() {
  const chosen = new Map();   // "bookId editionId" of a paper copy → the id of the copy whose cover it gets
  const key = (row) => `${row.book.id} ${row.paper.id}`;
  let rows = [], copyBtn = null;
  const mark = () => {
    for (const el of $('sheetBody').querySelectorAll('.paper-cover')) {
      const on = chosen.get(el.dataset.row) === el.dataset.ed;
      el.classList.toggle('on', on);
      el.setAttribute('aria-pressed', String(on));
    }
    if (copyBtn) {
      copyBtn.disabled = !chosen.size;
      copyBtn.lastChild.textContent = chosen.size ? t('Copy {n}', { n: plural(chosen.size, 'cover') }) : t('Choose the covers to copy');
    }
  };
  const inBooklog = ({ book, paper }) => R.reviewsOf(book).some((r) => r.ed === paper.id && r.boeken);

  async function copy() {
    const changed = [], before = [];
    for (const row of rows) {
      const from = chosen.get(key(row)) && W.editionOf(row.book, chosen.get(key(row)));
      if (!from) continue;
      if (!changed.includes(row.book)) { changed.push(row.book); before.push(structuredClone(row.book)); }
      for (const k of W.COVER) if (from[k] != null && from[k] !== '') row.paper[k] = structuredClone(from[k]); else delete row.paper[k];
    }
    const n = chosen.size;
    chosen.clear();
    await saveBooks(changed);
    draw();
    toast(t('Copied {n}', { n: plural(n, 'cover') }), {
      action: t('Undo'), ms: 10000,
      onAction: async () => { for (const [i, book] of changed.entries()) await putBack(book, before[i]); if ($('sheetBody').querySelector('.paper-page')) draw(); },
    });
  }

  function draw() {
    rows = paperWithoutCover();
    const scan = paperToScan();
    for (const k of [...chosen.keys()]) if (!rows.some((row) => key(row) === k)) chosen.delete(k);
    const top = $('sheetBody').querySelector('.paper-page') ? $('sheetBody').scrollTop : 0;
    copyBtn = rows.length ? h('button', { class: 'btn btn-primary', type: 'button', onclick: copy }, icon('copy'), h('span')) : null;
    sheet.open(h('div', { class: 'paper-page' },
      pageHead(t('Paper copies'), paperAbout()),
      h('div', { class: 'sheet-section' },
        h('h3', { text: t('Without a cover') }),
        h('p', { class: 'sheet-note', text: rows.length ? t('Another copy of these books has a cover. Tap the one the paper copy should get.') : t('Every paper copy has a cover, or no other copy of its book has one.') }),
        rows.length > 0 && h('div', { class: 'btn-row paper-all' },
          h('button', { class: 'link-btn', type: 'button', onclick: () => { for (const row of rows) if (!chosen.has(key(row))) chosen.set(key(row), row.others[0].id); mark(); } }, t('The first one for each')),
          h('button', { class: 'link-btn', type: 'button', onclick: () => { chosen.clear(); mark(); } }, t('None')),
          // Or a cover of their own, one by one (the cover queue: a photo, a catalogue's, or No cover exists).
          h('button', { class: 'link-btn', type: 'button', onclick: () => openCoverQueue(rows.map((row) => ({ book: row.book, ed: row.paper })).filter(({ book, ed }) => wantsCover(book, ed)), { onDone: () => { if ($('sheetBody').querySelector('.paper-page')) draw(); } }) }, icon('image'), t('Go through them'))),
        h('div', { class: 'paper-rows' }, rows.map((row) => h('div', { class: 'paper-row' },
          h('button', { class: 'paper-book', type: 'button', onclick: () => openBook(row.book, null) },
            h('span', { text: displayTitle(row.book) }),
            h('small', { text: [row.book.author, inBooklog(row) && t('in the booklog: the new cover goes there too')].filter(Boolean).join(' · ') })),
          h('div', { class: 'paper-covers' }, row.others.map((e) => h('button', {
            class: 'paper-cover', type: 'button', 'data-row': key(row), 'data-ed': e.id, 'aria-pressed': 'false',
            onclick: () => { if (chosen.get(key(row)) === e.id) chosen.delete(key(row)); else chosen.set(key(row), e.id); mark(); },
          }, coverEl({ ...look(row.book, e), title: row.book.title }), h('small', { text: formatName(formatOf({ ...e, boeken: row.book.boeken })) || e.publisher || '' }))))))),
        copyBtn && h('div', { class: 'btn-row sheet-actions paper-actions' }, copyBtn)),
      h('div', { class: 'sheet-section' },
        h('h3', { text: t('To scan again') }),
        h('p', { class: 'sheet-note', text: scan.length ? t('These paper copies, read and logged in the booklog, have no ISBN. A scan of the barcode fills in what its copy doesn’t say yet, and the booklog page gets the ISBN too.') : t('Every paper copy in the booklog has an ISBN.') }),
        // By where the copy is, in list order, so a shelf can be done at a time; nowhere last.
        lists.filter((l) => !isStatus(l.id)).map((l) => [l, scan.filter(({ paper }) => paper.lists?.[l.id])])
          .concat([[null, scan.filter(({ paper }) => !Object.keys(paper.lists || {}).some((id) => listById(id)))]])
          .filter(([, group]) => group.length)
          .map(([l, group]) => h('div', { class: 'paper-scan' },
            h('h4', { text: `${l ? listName(l) : t('Not on a list')} · ${group.length}` }),
            group.map(({ book, paper }) => bookRow(book, () => openBook(book, null), null, null, paper)))))));
    mark();
    if (top) $('sheetBody').scrollTop = top;
  }
  draw();
}

/* ───────────────────────── Categories and tags (words in two languages) ───────────────────────── */

// Both stay on books as the booklog's slugs; what is shown is a name in the app's language
// (terms.js). The Dutch names are the booklog's own (its pages' titles), asked of the server
// now and then and kept on the device; without an account a slug is its own name. A Dutch
// name changed here becomes the title of that page, and a tag merged into another sends its
// address there (publish.plan_words).

let booklogNames = store.get('booklogNames', null);
async function fetchBooklogNames() {
  if (!sync.user || navigator.onLine === false) return;
  if (booklogNames?.at && Date.now() - time(booklogNames.at) < 3 * 3600 * 1000) return;
  try {
    const res = await api('booklog-names');
    if (!res.tags) return;
    booklogNames = { ...res, at: new Date().toISOString() };
    store.set('booklogNames', booklogNames);
    termsChanged();
  } catch {}
}
let wordCache = {};
/** slug → names, for 'category' or 'tag'. */
const wordMap = (kind) => (wordCache[kind] ??= T.names(terms, kind, { booklog: (kind === 'tag' ? booklogNames?.tags : booklogNames?.categories) || {} }));
const categoryName = (slug) => T.nameOf(wordMap('category'), slug, lang);
const tagName = (slug) => T.nameOf(wordMap('tag'), slug, lang);
/** Tags as typed (in either language, or as a slug) → as stored. */
const tagsOf = (list) => T.canonicalTags(list, wordMap('tag'));
/** A book with its tags as a form says them, to write what was changed there on (forms.js bookChanges). */
const asForm = (book) => ({ ...book, tags: tagsOf(book.tags || []) });
const otherName = (map, slug) => { const entry = map.get(slug); return (lang === 'nl' ? entry?.en : entry?.nl) || ''; };

function tagSuggestionsNow() {
  return T.tagSuggestions(books.filter((b) => !b.pending), { categories: categoryNames(), series: [...seriesMap().keys(), ...(booklogNames?.series || [])] })
    .filter((s) => !dismissedTags.has(`${s.kind}:${s.from || s.tag}`));
}
const dismissedTags = new Set(store.get('dismissedTags', []));
const tagsToTidy = () => tagSuggestionsNow().length + (aiMerges?.length || 0);

/** Saves books whose tags or categories were rewritten (terms.js rewriteList), and offers to undo it. */
async function saveListed(changed, key, message, undoTerms, again) {
  const was = dirtyOf(changed.map(({ book }) => book));
  for (const { book } of changed) touch(book.id, book);
  renderLibrary();
  await writeBooks(changed.map(({ book }) => book), was);
  if (!message) return;
  again?.();
  toast(message, {
    ms: 8000, action: t('Undo'),
    onAction: async () => {
      for (const { book, before } of [...changed].reverse()) { if (before.length) book[key] = before; else delete book[key]; }
      await undoTerms?.();
      await saveListed(changed, key, null);
      toast(t('Undone'));
      again?.();
    },
  });
}

/** The records of these tags as they are now, to put back on Undo. */
async function keepTagRecords(slugs) {
  const before = slugs.map((slug) => [`tag:${slug}`, terms.find((x) => x.id === `tag:${slug}`)]).map(([id, r]) => [id, r ? structuredClone(r) : null]);
  return async () => { for (const [id, r] of before) { if (r) await saveTerm(r); else await forgetTerm(id); } };
}
const booksIn = (changed) => [...new Set(changed.map((c) => c.book))];

/** Merges, [{froms, to}]: each `from` becomes its `to` on every book, and `to` remembers it (its page takes their addresses). One Undo for all. */
async function mergeTags(pairs, again) {
  const map = wordMap('tag');
  const undoTerms = await keepTagRecords(pairs.map((p) => p.to));
  const changed = [];
  for (const { froms, to } of pairs) {
    changed.push(...froms.flatMap((from) => T.mergeTag(books, from, to)));
    const id = `tag:${to}`, prior = terms.find((x) => x.id === id);
    const aliases = [...new Set([...(prior?.aliases || []), ...froms.flatMap((from) => [from, ...(map.get(from)?.aliases || [])])])];
    await saveTerm({ ...(prior || { id, kind: 'tag', value: to }), aliases });
  }
  const said = pairs.length === 1
    ? t('{from} merged into {to} on {n}', { from: pairs[0].froms.map(tagName).join(', '), to: tagName(pairs[0].to), n: reach(booksIn(changed)) })
    : t('{tags} merged on {n}', { tags: plural(pairs.reduce((sum, p) => sum + p.froms.length, 0), 'tag'), n: reach(booksIn(changed)) });
  await saveListed(changed, 'tags', said, undoTerms, again);
}

/** Tags off every book; each one's page in the booklog goes once no post has it. One Undo for all. */
async function dropTags(slugs, again, kind) {
  // `kind` ('category' or 'series'): only off the books where that says it already; else off every book.
  const undoTerms = await keepTagRecords(slugs);
  const changed = [];
  for (const slug of slugs) {
    changed.push(...(kind ? T.removeTagWhere(books, slug, (b) => T.redundant(kind, b, slug)) : T.removeTag(books, slug)));
    if (books.some((b) => (b.tags || []).includes(slug))) continue;   // still on a book: its page stays
    const id = `tag:${slug}`, prior = terms.find((x) => x.id === id);
    await saveTerm({ ...(prior || { id, kind: 'tag', value: slug }), gone: true });
  }
  const said = slugs.length === 1 ? t('{tag} taken off {n}', { tag: tagName(slugs[0]), n: reach(booksIn(changed)) })
    : t('{tags} taken off {n}', { tags: plural(slugs.length, 'tag'), n: reach(booksIn(changed)) });
  await saveListed(changed, 'tags', said, undoTerms, again);
}

function openCategories() {
  const map = wordMap('category'), n = T.counts(books, 'categories');
  const slugs = categoryNames();
  const lacking = slugs.filter((slug) => !map.get(slug)?.en || !map.get(slug)?.nl).length;
  const again = () => openCategories();
  sheet.open(h('div', { class: 'words-page' },
    pageHead(t('Categories'), plural(slugs.length, 'category')),
    lacking > 0 && canTranslate() && h('button', { class: 'btn btn-outline btn-block', type: 'button', onclick: () => suggestNames('category', again) }, icon('sparkles'), t('Suggest the {n} missing names', { n: lacking })),
    h('div', { class: 'list-rows' }, slugs.map((slug) => h('div', { class: 'list-row' },
      h('button', { class: 'list-name', type: 'button', onclick: () => openWordForm('category', slug, again) },
        h('span', { text: categoryName(slug) }),
        h('small', { text: otherName(map, slug) || (lang === 'nl' ? t('No English name yet') : t('No Dutch name yet')) })),
      h('span', { class: 'word-count', text: String(n.get(slug) || 0) })))),
    h('p', { class: 'sheet-note', text: t('The booklog’s categories, in English and in Dutch. Books keep them as they are; only their names change.') })));
}

let aiMerges = null;   // what the assistant proposed last, until acted on or dismissed
let tagView = { query: '', order: 'used' };

function openTags() {
  const map = wordMap('tag'), n = T.counts(books, 'tags');
  const again = () => openTags();
  const all = [...n.keys()];
  const suggestions = tagSuggestionsNow();

  // What could be tidied, a group per reason: one line with one action for the lot, the items
  // folded inside, each to take or leave on its own.
  const dismiss = (s) => { dismissedTags.add(`${s.kind}:${s.from || s.tag}`); store.set('dismissedTags', [...dismissedTags]); again(); };
  const item = (label, about, act, action, leave) => h('div', { class: 'list-row suggestion' },
    h('div', { class: 'list-name' }, h('span', { text: label }), about && h('small', { text: about })),
    h('button', { class: 'icon-btn tidy-act', type: 'button', 'aria-label': act, title: act, onclick: action }, icon(act === t('Merge') ? 'merge' : 'trash')),
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Leave it'), title: t('Leave it'), onclick: leave }, icon('x')));
  const group = (title, about, act, all, rowsOf) => all.length > 0 && h('details', { class: 'tidy-group' },
    h('summary', null,
      h('span', { class: 'list-name' }, h('span', { text: title }), h('small', { text: `${all.length} · ${about}` })),
      h('button', { class: 'btn btn-outline btn-small', type: 'button', text: act.label, onclick: (e) => { e.preventDefault(); act.run(); } }),
      h('span', { class: 'list-go', 'aria-hidden': 'true' }, icon('chevron'))),
    h('div', { class: 'list-rows' }, all.map(rowsOf)));
  const alike = suggestions.filter((s) => s.kind === 'alike'), asCategory = suggestions.filter((s) => s.kind === 'category'), asSeries = suggestions.filter((s) => s.kind === 'series');
  const pairsOf = (list) => [...list.reduce((by, s) => by.set(s.to, [...(by.get(s.to) || []), s.from]), new Map())].map(([to, froms]) => ({ to, froms }));
  const tidy = [
    group(t('Two spellings'), alike.slice(0, 3).map((s) => `${tagName(s.from)} → ${tagName(s.to)}`).join(', ') + (alike.length > 3 ? '…' : ''),
      { label: t('Merge all'), run: () => mergeTags(pairsOf(alike), again) }, alike,
      (s) => item(`${tagName(s.from)} → ${tagName(s.to)}`, plural(s.books, 'book'), t('Merge'), () => mergeTags([{ froms: [s.from], to: s.to }], again), () => dismiss(s))),
    group(t('Also a category'), t('The category says it already.'), { label: t('Remove all'), run: () => dropTags(asCategory.map((s) => s.tag), again, 'category') }, asCategory,
      (s) => item(tagName(s.tag), plural(s.books, 'book'), t('Remove'), () => dropTags([s.tag], again, 'category'), () => dismiss(s))),
    group(t('Also a series'), t('The series says it already.'), { label: t('Remove all'), run: () => dropTags(asSeries.map((s) => s.tag), again, 'series') }, asSeries,
      (s) => item(tagName(s.tag), plural(s.books, 'book'), t('Remove'), () => dropTags([s.tag], again, 'series'), () => dismiss(s))),
    group(t('Same meaning'), t('Proposed by the assistant.'), { label: t('Merge all'), run: () => { const all = aiMerges; aiMerges = null; mergeTags(all.map((g) => ({ froms: g.merge.filter((s) => n.has(s)), to: g.keep })), again); } }, aiMerges || [],
      (g) => item(`${g.merge.map(tagName).join(', ')} → ${tagName(g.keep)}`, g.why, t('Merge'),
        () => { aiMerges = aiMerges.filter((x) => x !== g); mergeTags([{ froms: g.merge.filter((s) => n.has(s)), to: g.keep }], again); },
        () => { aiMerges = aiMerges.filter((x) => x !== g); again(); })),
  ].filter(Boolean);

  const ask = canTranslate() && h('button', {
    class: 'link-btn', type: 'button',
    onclick: async (e) => {
      const button = e.currentTarget;
      button.disabled = true;
      button.lastChild.textContent = t('Asking the assistant…');
      try {
        const res = await api('tag-merges', { tags: all.map((slug) => ({ slug, name: map.get(slug)?.nl || '', books: n.get(slug) })) });
        aiMerges = (res.groups || []).filter((g) => n.has(g.keep) && g.merge.some((s) => n.has(s)));
        if (!aiMerges.length) toast(t('The assistant found no tags that say the same thing.'));
      } catch (err) { toast(err.message); }
      again();
    },
  }, icon('sparkles'), t('Ask the assistant for tags that say the same thing'));

  const search = h('input', { type: 'search', class: 'words-search', value: tagView.query, placeholder: t('Find a tag'), 'aria-label': t('Find a tag'), autocomplete: 'off', autocapitalize: 'off' });
  const rows = h('div', { class: 'list-rows' });
  const count = h('p', { class: 'sheet-note words-count' });
  const draw = () => {
    const q = fold(tagView.query);
    const shown = all.filter((slug) => !q || [slug, map.get(slug)?.nl, map.get(slug)?.en, tagName(slug)].some((x) => x && fold(x).includes(q)))
      .sort(tagView.order === 'used' ? (a, b) => n.get(b) - n.get(a) || tagName(a).localeCompare(tagName(b), LOCALE) : (a, b) => tagName(a).localeCompare(tagName(b), LOCALE));
    count.textContent = q ? t('{n} of {all}', { n: shown.length, all: plural(all.length, 'tag') }) : '';
    fill(rows, shown.slice(0, 400).map((slug) => h('div', { class: 'list-row' },
      h('button', { class: 'list-name', type: 'button', onclick: () => openWordForm('tag', slug, again) },
        h('span', { text: tagName(slug) }), otherName(map, slug) && otherName(map, slug) !== tagName(slug) && h('small', { text: otherName(map, slug) })),
      h('span', { class: 'word-count', text: String(n.get(slug)) }))));
  };
  search.addEventListener('input', () => { tagView.query = search.value; draw(); });
  const order = h('div', { class: 'seg', role: 'group', 'aria-label': t('Order') }, [['used', t('Most used')], ['name', t('A–Z')]].map(([key, label]) => h('button', {
    type: 'button', text: label, 'aria-pressed': String(tagView.order === key), onclick: () => { tagView.order = key; again(); },
  })));
  const lacking = all.filter((slug) => !(lang === 'nl' ? map.get(slug)?.en : map.get(slug)?.nl || map.get(slug)?.en)).length;
  draw();
  sheet.open(h('div', { class: 'words-page' },
    pageHead(t('Tags'), t('{tags} on {books}', { tags: plural(all.length, 'tag'), books: plural(books.filter((b) => b.tags?.length).length, 'book') })),
    (tidy.length > 0 || ask) && h('div', { class: 'sheet-section' },
      h('h3', { text: t('To tidy') }),
      h('div', { class: 'tidy-groups' }, tidy),
      ask),
    h('div', { class: 'sheet-section' },
      h('h3', { text: t('All tags') }),
      h('div', { class: 'words-tools' }, search, order),
      lacking > 0 && canTranslate() && h('button', { class: 'link-btn', type: 'button', onclick: () => suggestNames('tag', again) }, icon('sparkles'),
        lang === 'nl' ? t('Suggest English names') : t('Suggest names for the {n} without one', { n: lacking })),
      count,
      rows),
    h('p', { class: 'sheet-note', text: t('Books keep a tag as the booklog writes it; its names are for showing. A Dutch name is the title of its page in the booklog.') })));
}

/** A category or a tag: its names, and for a tag merging it into another, taking it off, its books. */
function openWordForm(kind, slug, back) {
  const map = wordMap(kind), entry = map.get(slug) || { value: slug, nl: '', en: '', aliases: [] };
  const on = books.filter((b) => (b[kind === 'tag' ? 'tags' : 'categories'] || []).includes(slug));
  const inputs = Object.fromEntries(['nl', 'en'].map((code) => [code, h('input', { name: code, value: entry[code] || '', placeholder: code === 'nl' ? T.prettify(slug) : '', autocomplete: 'off', autocapitalize: 'none', lang: code })]));
  const notes = { nl: h('p', { class: 'sheet-note', hidden: true }), en: h('p', { class: 'sheet-note', hidden: true }) };
  const suggest = (to) => canTranslate() && !inputs[to].value && h('button', {
    class: 'link-btn', type: 'button',
    onclick: async (e) => {
      const button = e.currentTarget;
      const from = to === 'en' ? 'nl' : 'en';
      button.disabled = true;
      try {
        const res = await api('translate', { kind, to, words: [{ word: inputs[from].value.trim() || T.prettify(slug), books: on.slice(0, 3).map((b) => b.title) }] });
        const got = res.words?.[0]?.translation;
        if (got) { inputs[to].value = got; notes[to].textContent = t('Suggested by the assistant. Change it if it isn’t right; it is kept only when you save.'); notes[to].hidden = false; }
        else toast(t('The assistant had nothing to suggest.'));
      } catch (err) { toast(err.message); }
      finally { button.disabled = false; }
    },
  }, icon('sparkles'), t('Suggest'));

  async function save(e) {
    e.preventDefault();
    const clean = (input) => input.value.replace(/\s+/g, ' ').trim();
    const prior = terms.find((x) => x.id === `${kind}:${slug}`);
    // The name left alone, as it is by now (forms.js).
    await saveTerm({ ...(prior || { id: `${kind}:${slug}`, kind, value: slug }), ...F.namesNow(wordMap(kind).get(slug), entry, { nl: clean(inputs.nl), en: clean(inputs.en) }) });
    back();
  }

  const merge = kind === 'tag' && (() => {
    const others = [...T.counts(books, 'tags').keys()].filter((x) => x !== slug);
    const into = h('input', { list: 'mergeInto', placeholder: t('Another tag'), autocomplete: 'off', autocapitalize: 'off', 'aria-label': t('Merge into') });
    const go = h('button', { class: 'btn btn-outline', type: 'button', text: t('Merge'), disabled: true });
    const pick = () => T.canonicalTags([into.value], map).find((x) => others.includes(x));
    into.addEventListener('input', () => { const target = pick(); go.disabled = !target; go.textContent = target ? t('Merge into {tag}', { tag: tagName(target) }) : t('Merge'); });
    go.addEventListener('click', () => { const target = pick(); if (target) mergeTags([{ froms: [slug], to: target }], back); });
    return h('div', { class: 'sheet-section' },
      h('h3', { text: t('Merge into another tag') }),
      h('div', { class: 'merge-row' }, into, go),
      h('datalist', { id: 'mergeInto' }, others.map((x) => h('option', { value: tagName(x) }))),
      h('p', { class: 'sheet-note', text: t('Its books get the other tag instead. Its page on the booklog goes, and its address leads to the other’s.') }));
  })();

  sheet.open(h('form', { class: 'words-page', novalidate: true, onsubmit: save },
    pageHead(kind === 'tag' ? tagName(slug) : categoryName(slug), [plural(on.length, 'book'), kind === 'tag' && slug].filter(Boolean).join(' · '), back),
    (lang === 'nl' ? ['nl', 'en'] : ['en', 'nl']).map((code) => h('div', { class: 'field' },
      h('span', { text: code === 'nl' ? t('Dutch') : t('English') }), inputs[code], notes[code], suggest(code))),
    h('p', { class: 'sheet-note', text: booklogHost() ? t('The Dutch name is the title of its page on {host}.', { host: booklogHost() }) : t('Books keep it as it is written; its names are for showing.') }),
    merge,
    on.length > 0 && h('div', { class: 'sheet-section' },
      h('h3', { text: t('Its books') }),
      h('p', { class: 'word-books' }, on.slice(0, 12).map((b) => b.title).join(' · ') + (on.length > 12 ? ` · ${t('and {n} more', { n: on.length - 12 })}` : ''))),
    h('div', { class: 'btn-row sheet-actions' },
      kind === 'tag' && h('button', { class: 'btn btn-quiet btn-danger', type: 'button', 'aria-label': t('Take this tag off every book'), title: t('Take this tag off every book'), onclick: () => dropTags([slug], back) }, icon('trash')),
      h('button', { class: 'btn btn-outline', type: 'button', text: t('Cancel'), 'data-cancel': true, onclick: back }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, icon('check'), t('Save')))));
}

/** Asks the assistant for the missing names of every category or tag, to accept one by one. */
async function suggestNames(kind, back) {
  const map = wordMap(kind);
  const slugs = kind === 'tag' ? [...T.counts(books, 'tags').keys()] : categoryNames();
  const to = lang === 'nl' ? 'en' : (slugs.some((s) => !map.get(s)?.en) ? 'en' : 'nl');
  const these = slugs.filter((s) => !map.get(s)?.[to]).slice(0, 150);
  const body = h('div', { class: 'list-rows' }, h('p', { class: 'sheet-note', text: t('Asking the assistant…') }));
  sheet.open(h('div', { class: 'roles-sheet' },
    pageHead(t('Suggested names'), t('Nothing is kept until you accept it.'), back),
    body,
    h('div', { class: 'btn-row sheet-actions' }, h('button', { class: 'btn btn-outline', type: 'button', text: t('Back'), 'data-cancel': true, onclick: back }))));
  let words;
  try {
    words = (await api('translate', { kind, to, words: these.map((s) => ({ word: map.get(s)?.nl || T.prettify(s) })) })).words || [];
  } catch (err) { fill(body, h('p', { class: 'field-error', text: err.message })); return; }
  const bySource = new Map(these.map((s) => [map.get(s)?.nl || T.prettify(s), s]));
  const proposals = words.map((w) => ({ slug: bySource.get(w.word), value: w.translation })).filter((p) => p.slug);
  if (!body.isConnected) return;
  if (!proposals.length) { fill(body, h('p', { class: 'sheet-note', text: t('The assistant had nothing to suggest.') })); return; }
  const accept = async (p, row, input) => {
    const value = input.value.replace(/\s+/g, ' ').trim();
    if (!value) return;
    const id = `${kind}:${p.slug}`, prior = terms.find((x) => x.id === id);
    await saveTerm({ ...(prior || { id, kind, value: p.slug }), [to]: value });
    row.remove();
    if (!body.querySelector('.list-row')) back();
  };
  const acceptAll = h('button', { class: 'btn btn-outline btn-block', type: 'button', text: t('Accept all as they are'), onclick: async () => {
    for (const row of [...body.querySelectorAll('.list-row')]) await row.accept();
  } });
  fill(body, acceptAll, proposals.map((p) => {
    const input = h('input', { value: p.value, 'aria-label': to === 'en' ? t('English') : t('Dutch'), autocomplete: 'off', autocapitalize: 'none' });
    const row = h('div', { class: 'list-row suggestion-row' },
      h('div', { class: 'list-name' }, h('span', { text: (kind === 'tag' ? tagName : categoryName)(p.slug) }), h('small', { text: to === 'en' ? t('English') : t('Dutch') })),
      h('label', { class: 'field' }, input),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Accept'), title: t('Accept'), onclick: () => accept(p, row, input) }, icon('check')),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Skip'), title: t('Skip'), onclick: () => { row.remove(); if (!body.querySelector('.list-row')) back(); } }, icon('x')));
    row.accept = () => accept(p, row, input);
    return row;
  }));
}

/* ───────────────────────── Scanner ───────────────────────── */

const scannerEl = $('scanner'), video = $('video');
const scanner = {
  open: false, session: 0, mode: 'barcode',
  home: 'barcode',   // the mode the session was started in: after each book, the scanner returns to it
  stream: null, track: null, detector: null,
  busy: false, capturing: false,
  lastCode: '', lastSeen: 0,
  added: 0, pendingIsbn: '', wakeLock: null, hintTimer: 0,
  target: [],   // ids of the lists scanned books go on
};
const alive = (session) => scanner.open && scanner.session === session;

const HINTS = {
  barcode: t('Point at the barcode on the back cover'),
  cover: t('Fit the front cover in the frame'),
  coverNoCam: t('Tap the button to photograph the cover'),
};

function setHint(text, ms) {
  clearTimeout(scanner.hintTimer);
  $('scanHint').textContent = text ?? (scanner.mode === 'cover' ? (scanner.stream ? HINTS.cover : HINTS.coverNoCam) : (scanner.stream ? HINTS.barcode : ''));
  if (ms) scanner.hintTimer = setTimeout(() => setHint(), ms);
}

/** `mode`: 'barcode', or 'cover' to start at photographing the front cover. Started at the
    cover, the session stays there: the next book is photographed too. `camera: false` (Type the
    ISBN, chosen from Add a book): the scanner without the camera, never asked for. */
function openScanner(mode = 'barcode', { camera = true } = {}) {
  if (scanner.open) return;
  scanner.open = true;
  const session = ++scanner.session;
  Object.assign(scanner, { added: 0, busy: false, capturing: false, lastCode: '', pendingIsbn: '', home: mode === 'cover' ? 'cover' : 'barcode', typing: !camera });
  // Scanned books go where the last book added went, and are marked nothing.
  scanner.target = addTarget();
  scanner.have = '';
  scannerEl.hidden = false;
  setMode(mode === 'cover' ? 'cover' : 'barcode');
  updateScanCount();
  renderScanTarget();
  openLayer(closeScannerNow);
  if (!camera) { scannerEl.classList.add('no-camera'); setHint(); return; }
  startCamera(session);
  scanLoop(session);
  requestWakeLock();
}

function closeScannerNow() {
  scanner.open = false;
  scanner.typing = false;
  adding.into = null;
  scanner.session++;
  stopCamera();
  showCard(null);
  scannerEl.hidden = true;
  scannerEl.classList.remove('no-camera', 'busy', 'hit');
  scanner.wakeLock?.release?.().catch(() => {});
  scanner.wakeLock = null;
}

async function requestWakeLock() {
  try { scanner.wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
}

async function startCamera(session) {
  $('scanMsg').hidden = true;
  scannerEl.classList.remove('no-camera');
  let stream;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('unsupported'), { name: 'NotSupportedError' });
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
    });
  } catch (err) {
    if (alive(session)) cameraUnavailable(err);
    return;
  }
  if (!alive(session) || document.hidden) { stream.getTracks().forEach((t) => t.stop()); return; }
  scanner.stream = stream;
  scanner.track = stream.getVideoTracks()[0];
  video.srcObject = stream;
  video.play().catch(() => {});
  const caps = scanner.track.getCapabilities?.() || {};
  if (caps.focusMode?.includes?.('continuous')) scanner.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
  $('torchBtn').hidden = !caps.torch;
  $('torchBtn').setAttribute('aria-pressed', 'false');
  setHint();
}

function stopCamera() {
  scanner.stream?.getTracks().forEach((t) => t.stop());
  scanner.stream = scanner.track = null;
  video.srcObject = null;
  $('torchBtn').hidden = true;
}

function cameraUnavailable(err) {
  const denied = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
  scannerEl.classList.add('no-camera');
  $('scanMsgTitle').textContent = denied ? t('The camera is switched off') : t('No camera available');
  $('scanMsgBody').textContent = denied
    ? t('Allow camera access for this site in your browser’s site settings. Until then you can type the ISBN, or photograph a cover with your camera app.')
    : t('You can still add books by typing the ISBN or entering the details by hand.');
  $('scanMsg').hidden = false;
  setHint();
}

document.addEventListener('visibilitychange', () => {
  if (!scanner.open) return;
  if (document.hidden) stopCamera();
  else if (!scanner.stream && !scanner.typing) { startCamera(scanner.session); requestWakeLock(); }
});

// ISBNs are EAN-13. UPC-A is read too: older (mostly American) paperbacks carry a
// shop barcode instead, with the ISBN only printed next to it.
const BARCODE_FORMATS = ['ean_13', 'upc_a'];

async function getDetector() {
  if ('BarcodeDetector' in window) {
    try {
      const formats = (await window.BarcodeDetector.getSupportedFormats()).filter((f) => BARCODE_FORMATS.includes(f));
      if (formats.includes('ean_13')) return new window.BarcodeDetector({ formats });
    } catch {}
  }
  // Browsers without the native detector get a WebAssembly one.
  const zx = await import('./vendor/barcode/ponyfill.js');
  zx.prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? abs('vendor/barcode/zxing_reader.wasm') : prefix + path) } });
  return new zx.BarcodeDetector({ formats: BARCODE_FORMATS });
}

async function scanLoop(session) {
  let detector;
  try { detector = await (scanner.detector ??= getDetector()); }
  catch (err) {
    console.error(err);
    scanner.detector = null;
    if (alive(session)) setHint(t('Barcode reading isn’t available here — type the ISBN instead'));
    return;
  }
  while (alive(session)) {
    const ready = scanner.mode === 'barcode' && !scanner.busy && !sheet.isOpen && scanner.stream && video.readyState >= 2 && !video.paused;
    if (ready) {
      try {
        const codes = await detector.detect(video);
        if (alive(session) && !scanner.busy && !sheet.isOpen) handleCodes(codes);
      } catch {}
    } else {
      // While paused, keep treating the book in front of the lens as "still there".
      scanner.lastSeen = performance.now();
    }
    await new Promise((r) => setTimeout(r, 90));
  }
}

function handleCodes(codes) {
  if (!codes.length) return;
  const now = performance.now();
  const seen = codes.map((code) => ({ value: String(code.rawValue || '').replace(/\D/g, ''), box: code.boundingBox }));
  const isIsbn = (c) => isbn13Valid(c.value) && /^97[89]/.test(c.value);
  // An ISBN barcode wins; failing that, any other retail barcode may have the ISBN printed beside it.
  const hit = seen.find(isIsbn) || seen.find((c) => c.value.length >= 12 && c.box);
  if (!hit) return;
  // Ignore the book that is still lying in front of the lens.
  if (hit.value === scanner.lastCode && now - scanner.lastSeen < 2500) { scanner.lastSeen = now; return; }
  scanner.lastCode = hit.value;
  scanner.lastSeen = now;
  if (isIsbn(hit)) onIsbn(hit.value);
  else readPrintedIsbn(hit.box);
}

/* Printed ISBN next to a non-ISBN barcode */

// ISBNs beside barcodes are set in OCR-A or OCR-B. General-purpose OCR reads OCR-B well
// but takes several OCR-A digits for letters (its 6 comes out as b, L or k). These are
// the confusions measured on both fonts; the check digit rejects any wrong guess.
const LOOKALIKE = {
  O: '0', o: '0', D: '0', Q: '0',
  I: '1', l: '1', '|': '1', '!': '1', ']': '1', '[': '1',
  Z: '2', z: '2',
  S: '5', s: '5',
  b: '6', L: '6', k: '6', G: '6', h: '6',
  B: '8', '&': '8',
  g: '9', q: '9',
};

/**
 * Reads an ISBN from the start of `str` ("0-7868-8944-6 …"). Strict on purpose: the
 * number must end on a group boundary with exactly 10 or 13 digits and a valid check
 * digit, and an unreadable character ends it — nothing is skipped or guessed.
 */
function parseIsbn(str) {
  const groups = String(str).replace(/^[^0-9A-Za-z]+/, '').split(/[\s\-–—=.:]+/);
  let digits = '', ten = null, used = 0;
  for (const group of groups) {
    let mapped = '';
    for (const ch of group) {
      const d = /[0-9]/.test(ch) ? ch : /x/i.test(ch) ? 'X' : LOOKALIKE[ch];
      if (!d) { mapped = null; break; }
      mapped += d;
    }
    if (!mapped) break;
    digits += mapped;
    used++;
    if (digits.length === 10 && !ten) ten = toIsbn13(digits);
    if (digits.length === 13) return toIsbn13(digits) || null;
    if (digits.length > 13) return null;
  }
  // "978-…" cut short is an incomplete ISBN-13, not an ISBN-10.
  return ten && digits.length === 10 && (used === groups.length || !/^97[89]/.test(digits)) ? ten : null;
}

/** Finds a printed ISBN in OCR text. */
function findPrintedIsbn(text) {
  const SYMBOL = '[0-9A-Za-z|!\\]\\[&]';
  const hyphenated = new RegExp(`${SYMBOL}+(?:[-–—]${SYMBOL}+){2,4}`, 'g');
  for (const line of String(text || '').split('\n')) {
    const candidates = [];
    const labelled = line.match(/[I1l|][S5][B8]N(?:[-\s]*1[03]\b)?[\s:.#-]*(.+)/i);
    if (labelled) candidates.push(labelled[1]);
    candidates.push(...(line.match(hyphenated) || []));
    for (const candidate of candidates) {
      // Second try: a digit read twice, once as itself and once as its look-alike ("O0", "b6").
      const deduped = candidate.replace(/([A-Za-z|!\]\[&])([0-9])|([0-9])([A-Za-z|!\]\[&])/g,
        (m, a, b, c, d) => (a ? (LOOKALIKE[a] === b ? b : m) : (LOOKALIKE[d] === c ? c : m)));
      const isbn = parseIsbn(candidate) || (deduped !== candidate && parseIsbn(deduped));
      if (isbn) return isbn;
    }
  }
  return null;
}

/** Cuts a region (in camera pixels) out of the live picture, scaled for reading. */
function cropVideo(region, scale) {
  const x0 = Math.max(0, region.x), y0 = Math.max(0, region.y);
  const x1 = Math.min(video.videoWidth, region.x + region.w), y1 = Math.min(video.videoHeight, region.y + region.h);
  if (x1 - x0 < 20 || y1 - y0 < 10) return null;
  const k = Math.max(1, Math.min(3, scale));
  const canvas = h('canvas', { width: Math.round((x1 - x0) * k), height: Math.round((y1 - y0) * k) });
  canvas.getContext('2d').drawImage(video, x0, y0, x1 - x0, y1 - y0, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Where an ISBN is usually printed relative to a barcode: just above it or just below it. */
function readingPlan(box, lastTry) {
  const w = box.width;
  const thin = box.height < w * 0.3; // some detectors report a scan line, not the whole symbol
  const mid = box.y + box.height / 2;
  const top = thin ? mid - w * 0.35 : box.y, bottom = thin ? mid + w * 0.35 : box.y + box.height;
  const x = box.x - w * 0.25, width = w * 2.05;
  const above = { x, y: top - w * 0.45, w: width, h: w * 0.5 };
  const below = { x, y: bottom - w * 0.05, w: width, h: w * 0.5 };
  // Two sizes each, because this lettering reads differently at different scales.
  const plan = [
    { region: above, scale: 650 / w, psm: '6' },
    { region: below, scale: 650 / w, psm: '6' },
    { region: above, scale: 520 / w, psm: '6' },
    { region: below, scale: 520 / w, psm: '6' },
  ];
  if (lastTry) plan.push({ region: { x, y: top - w * 0.55, w: width, h: bottom - top + w * 1.1 }, scale: 520 / w, psm: '11' });
  return plan;
}

async function readPrintedIsbn(firstBox) {
  const session = scanner.session;
  const ATTEMPTS = 3;
  scanner.busy = true;
  buzz(15);
  showCard(busyCard(t('Reading the printed ISBN…')));
  let isbn = null, worker = null;
  try {
    worker = await getOcrWorker();
    const detector = await scanner.detector;
    // A few fresh frames, in case the first one was blurred.
    for (let attempt = 0; attempt < ATTEMPTS && !isbn && alive(session); attempt++) {
      let box = firstBox;
      if (attempt > 0) {
        await new Promise((r) => setTimeout(r, 200));
        const codes = await detector.detect(video).catch(() => []);
        const scanned = codes.map((c) => String(c.rawValue || '').replace(/\D/g, '')).find((v) => isbn13Valid(v) && /^97[89]/.test(v));
        if (scanned) { isbn = scanned; break; }
        box = codes.find((c) => c.boundingBox)?.boundingBox;
        if (!box) continue;
      }
      for (const step of readingPlan(box, attempt === ATTEMPTS - 1)) {
        const canvas = cropVideo(step.region, step.scale);
        if (!canvas) continue;
        await worker.setParameters({ tessedit_pageseg_mode: step.psm });
        const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('OCR timed out')), 15000));
        const { data } = await Promise.race([worker.recognize(canvas, {}, { text: true }), timeout]);
        isbn = findPrintedIsbn(data.text);
        if (isbn || !alive(session)) break;
      }
    }
  } catch (err) {
    console.warn(err);
  }
  if (!alive(session)) return;
  if (isbn) { onIsbn(isbn); return; }
  // Scanning stays paused until one of these is chosen.
  showCard(card({
    status: t('Not an ISBN barcode'), tone: 'warn', title: t('Couldn’t read the ISBN beside it'),
    sub: t('Some older books carry a shop barcode. Hold the printed ISBN number sharp and level, or type it in.'),
    onDismiss: () => { scanner.busy = false; },
    actions: [
      h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { scanner.lastCode = ''; scanner.busy = false; showCard(null); } }, icon('scan'), t('Try again')),
      h('button', { class: 'btn btn-outline', type: 'button', onclick: openIsbnSheet }, icon('keyboard'), t('Type ISBN')),
    ],
  }));
}

function setMode(mode, isbn = '') {
  scanner.mode = mode;
  scanner.pendingIsbn = isbn;
  scanner.busy = false;
  scannerEl.dataset.mode = mode;
  showCard(null);
  setHint();
}

function updateScanCount() {
  $('scanCount').hidden = scanner.added < 1;
  $('scanCount').textContent = String(scanner.added);
  $('scanCount').title = t('{n} added', { n: scanner.added });
}

const listNames = (ids) => ids.map((id) => listById(id)).filter(Boolean).map((l) => listName(l)).join(' + ');

/** The lists a book scanned now goes on, as a fresh {listId: {at}} map. */
const targetLists = () => placed(P.targetsOf(scanner.target, scanner.have, lists));
/** What a book scanned now is given besides: the mark its copy gets (can go, gone), if any. */
const targetMark = () => (['go', 'gone'].includes(scanner.have) ? { have: scanner.have } : {});
/** "Can go + Kitchen": the mark and the lists scanned books get. */
const targetName = () => [scanner.have && HAVE_NAME[scanner.have](), listNames(P.targetsOf(scanner.target, scanner.have, lists))].filter(Boolean).join(' + ');

function renderScanTarget() {
  $('scanTargetName').textContent = targetName() || t('No list');
}

function openTargetSheet() {
  if (scanner.capturing) return;
  let on = targetLists(), usual = targetMark().have ? placed(addTarget()) : on;   // `usual`: the lists for when nothing is marked
  const picker = h('div'), about = h('p', { class: 'sheet-note' });
  const mark = oneChip(HAVE, scanner.have, (v) => HAVE_NAME[v](), (value) => {
    // Sorting out a pile, a copy is only marked, and stays where it is until you choose a place for it too.
    if (value === 'go' || value === 'gone') { if (!scanner.have || scanner.have === 'keep') usual = on; on = {}; }
    else if (scanner.have === 'go' || scanner.have === 'gone') on = usual;
    scanner.have = value;
    draw();
  });
  function draw() {
    // A copy that is gone is nowhere: no place to choose.
    fill(picker, listPicker(on, { notes: false, only: (l) => P.targetsOf([l.id], scanner.have, lists).length > 0 }));
    about.textContent = scanner.have === 'gone' ? t('Every copy you scan is marked so, until you close the scanner, and comes off the place it was in.')
      : scanner.have ? t('Every copy you scan is marked so, until you close the scanner. It stays on its lists, unless you choose one here.')
      : t('Can go or Gone, chosen here, marks every copy you scan.');
  }
  draw();
  sheet.open(h('div', null,
    sheetHead(t('Scan onto'), t('Every book you scan goes on these lists. A book that is already on your shelf is put on them too.')),
    picker,
    h('div', { class: 'sheet-section' }, h('h3', { text: t('This copy') }), mark.el, about),
    h('button', { class: 'btn btn-primary btn-block sheet-done', type: 'button', onclick: () => sheet.close() }, icon('check'), t('Done'))),
  () => {
    scanner.target = lists.filter((l) => on[l.id]).map((l) => l.id);
    rememberTarget(scanner.target);
    renderScanTarget();
  });
}

/* Result cards */

function showCard(node) {
  $('scanCard').replaceChildren(...(node ? [node] : []));
  scannerEl.classList.toggle('busy', scanner.busy);
}

/** A result card. `book`: a book on the shelf, shown as its edition `edition` (its main one unless said), or a flat proposal. `have`: what you have of it (haveLines). */
function card({ status, tone, statusIcon, book, edition, title, sub, have = [], haveTitle, actions = [], onDismiss }) {
  const b = book && (book.editions ? look(book, edition) : book);
  const text = h('div', null,
    status && h('div', { class: 'card-status ' + (tone || '') }, statusIcon && icon(statusIcon), status),
    h('div', { class: 'card-title', text: b ? displayTitle(b) : title }),
    (b?.author || sub) && h('div', { class: 'card-sub', text: b ? b.author : sub }),
    b && metaLine(b) && h('div', { class: 'card-meta', text: metaLine(b) }),
    // What kind of book it is: a scan's may be a guess from the shelf, so it is said, and Edit is beside it.
    b?.categories?.length > 0 && h('div', { class: 'card-meta', text: b.categories.map(categoryName).join(' · ') }),
    have.length > 0 && h('div', { class: 'card-have' }, haveTitle && h('span', { text: haveTitle }), have.map((line) => h('div', { text: line }))));
  return h('div', { class: 'card' },
    h('div', { class: 'card-main' + (b ? '' : ' solo') }, b && coverEl(b, true), text),
    actions.length > 0 && h('div', { class: 'card-actions' }, actions),
    h('button', { class: 'card-x', type: 'button', 'aria-label': t('Dismiss'), onclick: () => { onDismiss?.(); showCard(null); } }, icon('x')));
}

function busyCard(text, withProgress) {
  const bar = h('i');
  const label = h('div', { class: 'card-title', text });
  const node = h('div', { class: 'card' }, h('div', { class: 'card-busy' }, h('div', { class: 'spinner' }), label),
    withProgress && h('div', { class: 'progress' }, bar));
  node.setProgress = (p) => { bar.style.width = `${Math.round(p * 100)}%`; };
  node.setText = (t) => { label.textContent = t; };
  return node;
}

/** What was found, as addFound left it: a book of its own, or another edition of one (with Keep separate). */
function addedCard(found) {
  const { book, edition } = found;
  const counted = (n) => { scanner.added = Math.max(0, scanner.added + n); updateScanCount(); };
  const again = () => { if (scanner.open && books.includes(book)) showCard(addedCard(found)); else showCard(null); };
  if (found.attached) {
    return card({
      status: attachedText(found),
      tone: 'ok', statusIcon: 'check', book, edition, have: haveLines(book, { but: edition, none: false }), haveTitle: t('You also have'),
      actions: [
        h('button', { class: 'btn btn-outline', type: 'button', onclick: async () => { await found.undo(); counted(-1); showCard(null); } }, icon('undo'), t('Undo')),
        h('button', { class: 'btn btn-outline', type: 'button', onclick: () => openEditionForm(book, edition, { back: () => { sheet.close(); again(); } }) }, icon('pencil'), t('Edit')),
        h('button', { class: 'btn btn-outline btn-whole', type: 'button', onclick: async () => {
          const own = await found.keepSeparate();
          showCard(addedCard({ book: own, edition: own.editions[0], attached: false }));
        } }, icon('split'), t('Keep separate')),
      ],
    });
  }
  return card({
    status: t('Added'), tone: 'ok', statusIcon: 'check', book,
    actions: [
      h('button', { class: 'btn btn-outline', type: 'button', onclick: async () => { await removeBook(book); counted(-1); showCard(null); } }, icon('undo'), t('Undo')),
      h('button', { class: 'btn btn-outline', type: 'button', onclick: () => openBookForm({ book, onClose: again }) }, icon('pencil'), t('Edit')),
    ],
  });
}

/** Another copy of an edition you have, on lists `on` (those of where a copy is): a second entry of that edition, in the same book. */
async function addCopy(book, edition, on, { count = true, have } = {}) {
  const before = structuredClone(book);
  const copy = W.addEdition(book, { ...W.factsOf(edition), title: edition.title || book.title, lists: on, have }, { status: statusIds(), added: new Date().toISOString() });
  delete copy.coverFull;
  await saveBook(book);
  if (count) { scanner.added++; updateScanCount(); }
  // Kept separate, it is a book of its own: what the book is, with this edition and nothing of yours about the other copy.
  const own = { ...Object.fromEntries(['title', 'author', 'series', 'seriesNumber', 'seriesLabel', 'categories', 'tags', 'olid'].filter((key) => book[key] != null).map((key) => [key, structuredClone(book[key])])),
    ...W.factsOf(edition), lists: on, ...(have && { have }) };
  delete own.coverFull;
  return { book, edition: copy, attached: true, copy: true, ...detachable(book, copy, before, own) };
}

function pulse() {
  scannerEl.classList.add('hit');
  setTimeout(() => scannerEl.classList.remove('hit'), 700);
}

async function onIsbn(isbn) {
  const session = scanner.session;
  scanner.busy = true;
  buzz();
  pulse();

  // A book in the Trash: said, with Put back, rather than added a second time.
  const binned = !byIsbn(isbn) && trash.find((b) => editionsOf(b).some((e) => e.isbn === isbn));
  if (binned) {
    scanner.busy = false;
    adding.into = null;
    showCard(card({
      status: t('In the Trash'), tone: 'warn', book: binned, edition: editionsOf(binned).find((e) => e.isbn === isbn),
      actions: [h('button', { class: 'btn btn-outline btn-whole', type: 'button', onclick: async () => {
        await putBackBook(binned);
        showCard(card({ status: t('Put back'), tone: 'ok', statusIcon: 'check', book: binned, edition: editionsOf(binned).find((e) => e.isbn === isbn) }));
      } }, icon('undo'), t('Put back'))],
    }));
    return;
  }

  // The same ISBN is the same edition. With more than one copy, the one that is already where you are scanning to answers.
  const known = byIsbn(isbn, scanner.target, { paper: true, have: scanner.have });
  // Only an audiobook or e-book has it: the paper copy is another edition of that book, whatever
  // its title (said on the card, with Keep separate), unless you chose the book it goes to.
  const sibling = !known && byIsbn(isbn);
  if (known) {
    const { book: existing, edition } = known;
    scanner.busy = false;
    adding.into = null;
    // The copy in your hand may be another one: then it is a second entry of that edition, on the
    // lists of where a copy is that you are scanning to, and the one you had stays where it was.
    const another = (then) => h('button', { class: 'btn btn-outline btn-whole', type: 'button', onclick: async (e) => {
      e.currentTarget.disabled = true;
      await then?.();
      showCard(addedCard(await addCopy(existing, edition, Object.fromEntries(Object.entries(targetLists()).filter(([id]) => !isStatus(id))), targetMark())));
    } }, icon('plus'), t('Another copy'));
    // Scanning onto "Lent out" or "Read" is also how a book you already have gets there: the
    // reading status is the book's, the rest is that edition's.
    const before = structuredClone(existing);
    const done = P.scanOnto(existing, edition, { target: scanner.target, have: scanner.have, lists });
    if (!done.lists.length && !done.have && !done.back) {
      const onto = listNames(P.targetsOf(scanner.target, scanner.have, lists));
      showCard(card({
        status: [targetMark().have && t('Already marked: {mark}', { mark: HAVE_NAME[scanner.have]() }), onto && t('Already on {lists}', { lists: onto })].filter(Boolean).join(' · ') || t('Already on your shelf'), tone: 'warn', book: existing, edition, have: haveLines(existing),
        actions: [another()],
      }));
      return;
    }
    if (!(await saveBook(existing).then(() => true, () => false))) { showCard(null); return; }
    const undo = () => putBack(existing, before);
    showCard(card({
      status: [done.back && t('Here again'), done.have === 'keep' && t('No longer marked'), ['go', 'gone'].includes(done.have) && t('Marked: {mark}', { mark: HAVE_NAME[done.have]() }),
        done.lists.length > 0 && t('Put on {lists}', { lists: listNames(done.lists) })].filter(Boolean).join(' · '), tone: 'ok', statusIcon: 'check', book: existing, edition,
      have: haveLines(existing, { but: edition, none: false }), haveTitle: t('You also have'),
      actions: [
        h('button', { class: 'btn btn-outline', type: 'button', onclick: () => { undo(); showCard(null); } }, icon('undo'), t('Undo')),
        h('button', { class: 'btn btn-outline', type: 'button', onclick: () => (several(existing) ? openEditionForm(existing, edition, { back: () => sheet.close() }) : openBookForm({ book: existing })) }, icon('pencil'), t('Edit')),
        another(undo),
      ],
    }));
    return;
  }

  showCard(busyCard(t('Looking up {isbn}…', { isbn })));
  const result = await lookupIsbn(isbn);

  if (result.status === 'found') {
    // A book of its own, or, when it is another edition of a book on the shelf, an edition of that one.
    // No catalogue says what kind of book it is, but the shelf often does: a book of its own gets the
    // categories the other books of its writer agree on (an edition of a book you have has that book's).
    const like = W.categoriesLike(result.book, books);
    const done = await addFound({ ...result.book, ...(like && { categories: like }), isbn, format: 'paper', lists: targetLists(), ...targetMark() }, { say: !alive(session), sibling: sibling?.book });   // a barcode is on a paper book
    // Categories from the shelf say so (works.js SOURCED), on a book of its own.
    const shelfSaid = like && !done.attached && JSON.stringify(done.book.categories) === JSON.stringify(like);
    if (shelfSaid) W.cameFrom(done.book, 'categories', 'shelf', 'workFrom');
    // A catalogue that didn't answer may know more: asked again later (retryPending), for what is still empty.
    if (Object.values(result.sources).includes('failed')) done.book.relook = done.edition.id;
    if (shelfSaid || done.book.relook) saveBook(done.book);
    if (!alive(session)) { if (!done.attached) toast(t('Added “{title}”', { title: done.book.title })); return; }
    scanner.added++;
    updateScanCount();
    scanner.busy = false;
    buzz(20);
    showCard(addedCard(done));
  } else if (result.status === 'notfound') {
    if (!alive(session)) { toast(t('No match found for ISBN {isbn}', { isbn })); return; }
    // Which catalogues don't know it, and which didn't answer (then it is worth asking again).
    const silent = cataloguesThat(result.sources, 'failed'), unknown = cataloguesThat(result.sources, 'none');
    // Scanning stays paused until one of these is chosen.
    showCard(card({
      status: t('No match'), tone: 'warn',
      title: silent ? t('No answer from {names}', { names: silent }) : t('This ISBN isn’t in the catalogues'),
      sub: silent ? t('{isbn} · Not in {names}. Try again, or photograph the front cover.', { isbn, names: unknown }) : t('{isbn} · Not in {names}. Try a photo of the front cover.', { isbn, names: unknown }),
      onDismiss: () => { scanner.busy = false; },
      actions: [
        silent && h('button', { class: 'btn btn-primary', type: 'button', onclick: () => { showCard(null); onIsbn(isbn); } }, icon('sync'), t('Try again')),
        h('button', { class: silent ? 'btn btn-outline' : 'btn btn-primary', type: 'button', onclick: () => setMode('cover', isbn) }, icon('camera'), t('Photograph the cover')),
        h('button', { class: 'btn btn-outline btn-narrow', type: 'button', onclick: () => manualEntry(isbn) }, t('By hand')),
      ].filter(Boolean),
    }));
  } else {
    const book = await addBook({ isbn, pending: true, format: 'paper', lists: targetLists(), ...targetMark() });
    if (!alive(session)) { toast(t('Saved the ISBN — details follow when you’re online')); return; }
    scanner.added++;
    updateScanCount();
    scanner.busy = false;
    showCard(card({ status: t('Saved for later'), tone: 'warn', statusIcon: 'cloud-off', title: `ISBN ${isbn}`, sub: t('No connection right now. The details will be filled in when you’re back online.') }));
    void book;
  }
}

/** The details typed in. With the ISBN of a book scanned but found nowhere, what that says is filled in: it is on paper, and in the language of where it was published. */
function manualEntry(isbn = '') {
  const book = { isbn, lists: targetLists(), ...targetMark() };
  const language = isbn && isbnLanguage(isbn);
  if (isbn) book.format = 'paper';
  if (language) { book.language = language; W.cameFrom(book, 'language', 'isbn'); }
  openBookForm({
    book, isNew: true,
    onSaved: () => { scanner.added++; updateScanCount(); },
    onClose: (saved) => { if (saved && scanner.open) { setMode(scanner.home); addedToast(); } },
  });
}

/**
 * The sheet to type an ISBN in, over the scanner. `alone`: opened by itself (Type the ISBN, the
 * scanner opened without its camera only to show what is found): closed without looking anything
 * up, it closes that scanner too, so Back lands where you were (review of 3.18.0, 2.4). From a
 * scanner with its camera, closing it goes back to scanning.
 */
function openIsbnSheet({ alone = false } = {}) {
  let looked = false;
  const input = h('input', { name: 'isbn', inputmode: 'numeric', autocomplete: 'off', placeholder: '978…', enterkeyhint: 'search' });
  const error = h('p', { class: 'field-error', hidden: true, text: t('That isn’t a valid ISBN — check the digits.') });
  // A ten-digit ISBN can end in X (a check digit of 10), and the number pad has no X key.
  // pointerdown is cancelled so the field keeps its focus and the keyboard stays up.
  const check = h('button', {
    class: 'btn btn-outline isbn-x', type: 'button', text: 'X', 'aria-label': t('Add X (check digit)'),
    onpointerdown: (e) => e.preventDefault(),
    onclick: () => {
      input.value = input.value.replace(/x$/i, '') + 'X';
      error.hidden = true;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    },
  });
  const form = h('form', {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      const isbn = toIsbn13(input.value);
      if (!isbn) { error.hidden = false; input.focus(); return; }
      looked = true;
      sheet.close();
      onIsbn(isbn);
    },
  },
    sheetHead(t('Type the ISBN'), t('The 10 or 13 digits printed above the barcode or on the copyright page.')),
    h('label', { class: 'field' }, h('span', { text: 'ISBN' }), h('div', { class: 'isbn-entry' }, input, check)),
    error,
    h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, icon('search'), t('Look up')));
  input.addEventListener('input', () => { error.hidden = true; });
  // Closed by Back, × or a tap beside: the scanner under it goes as well, once this step back has
  // landed (two at once can go a page too far: closeLayersThen).
  const left = () => { if (alone && !looked && scanner.open && scanner.typing) setTimeout(() => { if (scanner.open && scanner.typing) closeLayer(); }, 0); };
  sheet.open(form, left);
  input.focus();
}

/* ───────────────────────── Reading a printed ISBN ───────────────────────── */

// Text recognition (tesseract.js) is used for one thing: the digits of the ISBN printed beside a
// shop barcode (readPrintedIsbn). A photographed cover goes to the assistant instead.
let ocrWorker = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = h('script', { src });
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('Could not load ' + src)); };
    document.head.append(s);
  });
}

/** Starts (or reuses) the text-recognition worker. About 7 MB on first use, cached afterwards. */
function getOcrWorker() {
  if (ocrWorker) return ocrWorker;
  const mine = ocrWorker = (async () => {
    if (!window.Tesseract) await loadScript('vendor/tesseract/tesseract.min.js');
    const worker = await window.Tesseract.createWorker('eng', 1, {
      workerPath: abs('vendor/tesseract/worker.min.js'),
      corePath: abs('vendor/tesseract/core'),
      langPath: abs('vendor/tesseract/lang'),
      workerBlobURL: false,
      cacheMethod: 'none', // the service worker already keeps these files
    });
    await worker.setParameters({ user_defined_dpi: '200' });
    return worker;
  })();
  mine.catch(() => { if (ocrWorker === mine) ocrWorker = null; });
  return mine;
}

/* ───────────────────────── Cover photo ───────────────────────── */

/** Crops the part of the camera frame that sits inside the viewfinder. */
function grabFinderFrame() {
  const vw = video.videoWidth, vh = video.videoHeight;
  const er = video.getBoundingClientRect(), fr = $('finder').getBoundingClientRect();
  const scale = Math.max(er.width / vw, er.height / vh); // object-fit: cover
  const ox = (er.width - vw * scale) / 2, oy = (er.height - vh * scale) / 2;
  const pad = fr.width * 0.05;
  const x = Math.max(0, (fr.left - er.left - ox - pad) / scale);
  const y = Math.max(0, (fr.top - er.top - oy - pad) / scale);
  const w = Math.min(vw - x, (fr.width + 2 * pad) / scale);
  const hgt = Math.min(vh - y, (fr.height + 2 * pad) / scale);
  return makeShots(video, x, y, w, hgt);
}

function makeShots(source, sx, sy, sw, sh) {
  const draw = (maxSide) => {
    const k = Math.min(1, maxSide / Math.max(sw, sh));
    const c = h('canvas', { width: Math.round(sw * k), height: Math.round(sh * k) });
    c.getContext('2d').drawImage(source, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return c;
  };
  return { canvas: draw(1500), thumb: draw(300).toDataURL('image/jpeg', 0.72) };
}

async function captureCover() {
  if (scanner.capturing || !scanner.stream || video.readyState < 2) return;
  const shots = grabFinderFrame();
  video.pause();
  $('flash').classList.remove('go');
  void $('flash').offsetHeight;
  $('flash').classList.add('go');
  buzz();
  await processCover(shots);
}

async function coverFromFile(file) {
  if (!file || scanner.capturing) return;
  let bitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { toast(t('That photo couldn’t be opened')); return; }
  const shots = makeShots(bitmap, 0, 0, bitmap.width, bitmap.height);
  bitmap.close?.();
  await processCover(shots);
}

/** With an account and an assistant on the server, a photographed cover is shown to the assistant. */
const coverByAssistant = () => !!(sync.user && sync.assistant) && navigator.onLine !== false;

/** The books the assistant sees on a photographed cover (usually one; none if it can't tell). */
async function booksOnCover(canvas) {
  const k = Math.min(1, 1024 / Math.max(canvas.width, canvas.height));
  const small = h('canvas', { width: Math.round(canvas.width * k), height: Math.round(canvas.height * k) });
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
  const res = await api('suggest', { image: small.toDataURL('image/jpeg', 0.82) });
  return res.books || [];
}

async function processCover({ canvas, thumb }) {
  const session = scanner.session;
  const isbn = scanner.pendingIsbn;
  scanner.capturing = true;
  $('shutterBtn').disabled = true;
  setHint('');

  const finish = (saved) => {
    scanner.capturing = false;
    $('shutterBtn').disabled = false;
    if (!scanner.open) return;
    video.play().catch(() => {});
    if (saved) { scanner.added++; updateScanCount(); setMode(scanner.home); addedToast(); }
    else setHint();
  };

  // The assistant looks at the photograph and names the book. Without one (no account, or
  // offline), or when it can't tell, the photograph is the cover of a book filled in by hand.
  const asked = coverByAssistant();
  let seen = [];
  if (asked) {
    const progress = busyCard(t('Looking at the cover…'), true);
    showCard(progress);
    let waited = 0;
    const creep = setInterval(() => progress.setProgress(1 - 0.9 ** ++waited), 400);   // it takes a few seconds
    try { seen = await booksOnCover(canvas); }
    catch (err) { console.warn('Folio: the assistant could not look at the cover', err); }
    clearInterval(creep);
    if (!alive(session)) return;
  }
  showCard(null);
  if (seen.length) {
    openDescribe(null, {
      books: seen, thumb, canvas, isbn, onClose: finish,
      byHand: () => openBookForm({
        book: { title: seen[0].title, author: seen[0].author, isbn, thumb, coverPhoto: true, lists: targetLists(), ...targetMark() }, isNew: true, onClose: finish,
        heading: t('Check the details'),
      }),
    });
    return;
  }
  openBookForm({
    book: { isbn, thumb, coverPhoto: true, lists: targetLists(), ...targetMark() }, isNew: true, onClose: finish,
    heading: asked ? t('Couldn’t tell which book this is') : t('New book'),
    subheading: t('The photo is its cover. Type the details.'),
  });
}

/* ───────────────────────── Wiring ───────────────────────── */

function bindEvents() {
  initTurning();
  initPicking();
  $('addBtn').addEventListener('click', () => openAdd());
  $('settingsBtn').addEventListener('click', openSettings);
  $('sortBtn').addEventListener('click', openSortSheet);
  // A moment after the last key, so that typing never waits for the shelf to be drawn.
  let typed = 0;
  $('search').addEventListener('input', () => { picking.only = false; clearTimeout(typed); typed = setTimeout(renderLibrary, 120); });
  $('viewSeg').addEventListener('click', (e) => {
    const mode = e.target.closest('button')?.dataset.view;
    if (!VIEWS.includes(mode) || mode === view.mode) return;
    showAs(mode);
    renderLibrary();
  });

  window.addEventListener('hashchange', () => { readRoute(); openedAt(); renderLibrary(); openLinkedBook(); });

  $('scanClose').addEventListener('click', closeLayer);
  $('scanTargetBtn').addEventListener('click', openTargetSheet);
  $('typeIsbnBtn').addEventListener('click', openIsbnSheet);
  $('noBarcodeBtn').addEventListener('click', () => { if (!scanner.capturing) openAdd(true); });
  $('backToBarcodeBtn').addEventListener('click', () => { if (!scanner.capturing) { scanner.home = 'barcode'; setMode('barcode'); } });
  $('byHandBtn').addEventListener('click', () => { if (!scanner.capturing) manualEntry(scanner.pendingIsbn); });
  $('shutterBtn').addEventListener('click', () => { if (scanner.stream) captureCover(); else $('coverFile').click(); });
  $('coverFile').addEventListener('change', (e) => { const file = e.target.files[0]; e.target.value = ''; coverFromFile(file); });
  $('torchBtn').addEventListener('click', async () => {
    const on = $('torchBtn').getAttribute('aria-pressed') !== 'true';
    try { await scanner.track.applyConstraints({ advanced: [{ torch: on }] }); $('torchBtn').setAttribute('aria-pressed', String(on)); }
    catch { toast(t('The flashlight isn’t available')); }
  });
}

// Bookscan became Folio and moved. The old address keeps working for a while, with a
// pointer to the new one: a shelf lives in the browser per address, so it only comes along
// through an account.
const MOVED = { 'bookscan.yusupov.cloud': 'https://folio.yusupov.cloud/' };
function showMoved() {
  const to = MOVED[location.hostname];
  if (!to) return;
  $('moved').replaceChildren(
    h('p', { text: t('Bookscan is now Folio, at {host}. Sign in there and your shelf comes along. This old address will be switched off.', { host: new URL(to).host }) }),
    h('a', { class: 'btn btn-primary', href: to }, t('Open Folio')));
  $('moved').hidden = false;
}

/** Books scanned without a connection get their details as soon as there is one. */
let retrying = false;
async function retryPending() {
  if (retrying || navigator.onLine === false) return;
  retrying = true;
  try {
    for (const book of books.filter((b) => b.pending)) {
      const ed = W.mainEdition(book);
      const result = await lookupIsbn(ed.isbn);
      if (result.status === 'unreachable') break;
      if (!books.includes(book)) continue;   // deleted while it was looked up
      if (result.status !== 'found') {
        Object.assign(book, { pending: false, unresolved: true });
        await saveBook(book);
        continue;
      }
      const { title, author, olid, isbn, ...facts } = result.book;
      Object.assign(book, { title, author, ...(olid && { olid }), pending: false });
      setFacts(ed, W.factsOf(facts));
      // As a scan made online: the categories the shelf's other books of its writer agree on.
      const like = W.mayFill(book, 'categories', 'workFrom') && W.categoriesLike(book, books);
      if (like) { book.categories = like; W.cameFrom(book, 'categories', 'shelf', 'workFrom'); }
      // Another edition of a book on the shelf: it becomes one of its editions, as when it was scanned
      // online (addFound says so, with Keep separate).
      const flat = { ...W.flatView(book, ed), lists: { ...R.ownLists(book), ...ed.lists } };
      for (const key of ['id', 'modified', 'pending', 'unresolved', 'v', 'main']) delete flat[key];
      if (W.findWork(flat, books.filter((b) => b !== book && !b.pending))) {
        await removeBook(book);
        await addFound(flat, { match: true });
      } else {
        await saveBook(book);
        findOriginal(book);
      }
    }
    // Books found while a catalogue didn't answer (`relook`: the edition): asked again, and given
    // only what that edition doesn't say yet. Done once every catalogue has answered, or after five tries.
    for (const book of books.filter((b) => b.relook && !b.pending)) {
      const ed = W.editionOf(book, book.relook) || W.mainEdition(book);
      const result = ed.isbn ? await lookupIsbn(ed.isbn) : { status: 'notfound', sources: {} };
      if (result.status === 'unreachable') break;
      if (!books.includes(book)) continue;
      if (result.status === 'found') {
        for (const key of W.SOURCED) if (W.mayFill(ed, key) && result.book[key]) { ed[key] = result.book[key]; W.cameFrom(ed, key, result.book.from?.[key]); }
        if (!book.olid && result.book.olid) book.olid = result.book.olid;
      }
      book.relookTries = (book.relookTries || 0) + 1;
      if (!Object.values(result.sources).includes('failed') || book.relookTries >= 5) { delete book.relook; delete book.relookTries; }
      await saveBook(book);
    }
  } finally {
    retrying = false;
  }
}

/**
 * Installed copies must pick up a new deploy. The service worker compares what it has
 * cached with the server; when something changed it says so, and the app restarts into
 * the new version (or offers to, if you are in the middle of something).
 */
function initUpdates() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let registration = null, lastCheck = Date.now();

  sw.register('sw.js', { updateViaCache: 'none' })
    .then((reg) => { registration = reg; })
    .catch((err) => console.warn('Service worker failed', err));

  sw.addEventListener('message', (event) => {
    if (event.data?.type !== 'bookscan-updated') return;
    let recent = false;
    try {
      recent = Date.now() - Number(sessionStorage.getItem('bookscan.reloaded') || 0) < 30000;
      if (!recent && !layers.length) sessionStorage.setItem('bookscan.reloaded', String(Date.now()));
    } catch {}
    if (!layers.length && !recent) location.reload();
    else offer();
  });
  // Never over what you are typing: the offer waits until the sheet is closed, and a Reload
  // pressed once you have started typing asks first (askDiscard), as Cancel does.
  function offer() {
    if (sheet.edited) { sheet.whenClosed = offer; return; }
    toast(t('A new version is ready'), { action: t('Reload'), ms: 12000,
      onAction: () => (sheet.isOpen && sheet.edited ? askDiscard(() => location.reload()) : location.reload()) });
  }
  // Anything else that would leave the page (a reload, closing the tab) asks the browser's own question.
  window.addEventListener('beforeunload', (e) => { if (sheet.isOpen && sheet.edited) { e.preventDefault(); e.returnValue = ''; } });

  // An installed app can sit in the background for days: check again when it comes back.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - lastCheck < 10 * 60 * 1000) return;
    lastCheck = Date.now();
    registration?.update().catch(() => {});
    sw.controller?.postMessage({ type: 'bookscan-check' });
  });
}

/**
 * The page and this script are of one version. A new version's service worker fills the cache
 * the old one is serving from, so a page loaded just then can be the old page with this newer
 * script, which may need what the old page lacks. The new page is in the cache by then: one
 * reload brings it (not more than once in half a minute, whatever the page says after it).
 * → false when the page is being reloaded
 */
function pageInStep() {
  const page = document.querySelector('meta[name="folio-version"]')?.content;
  if (page === APP_VERSION) return true;
  try {
    if (Date.now() - Number(sessionStorage.getItem('bookscan.restepped') || 0) < 30000) return true;
    sessionStorage.setItem('bookscan.restepped', String(Date.now()));
  } catch { return true; }
  console.warn(`Folio: page ${page || 'from before 2.2.1'} with script ${APP_VERSION}; reloading`);
  location.reload();
  return false;
}

/* ───────────────────────── Visiting a public library ───────────────────────── */

/** The public library open at /u/<name>: {slug, title: {en, nl}, about: {en, nl}}. */
let library = null;
/** Of a library's title or introduction ({en, nl}): the one in the app's language, else the other. */
const inLang = (said) => String(said?.[lang] || said?.[lang === 'nl' ? 'en' : 'nl'] || '').trim();

/** Starts the app as a visitor: the library from the server, nothing from or to this device's own shelf. */
async function visit() {
  document.body.classList.add('visiting');
  $('settingsBtn').hidden = true;
  // The language, which otherwise is under Settings: the other one, as a button.
  const other = lang === 'nl' ? 'en' : 'nl';
  $('themeToggle').before(h('button', {
    class: 'icon-btn lang-btn', type: 'button', lang: other, text: other.toUpperCase(), title: LANGS[other], 'aria-label': LANGS[other],
    onclick: () => { store.set('lang', other); location.reload(); },
  }));
  let data = null, status = 0;
  try {
    const res = PREVIEW
      ? await fetch(abs('api/library/preview'), { credentials: 'same-origin', cache: 'no-store' })
      : await fetch(abs(`api/public/${encodeURIComponent(VISITING)}`), { credentials: 'omit', cache: 'no-cache' });
    status = res.status;
    if (res.ok) data = await res.json();
  } catch {}
  if (!data) {
    const empty = $('empty');
    empty.querySelector('h2').textContent = status === 401 ? t('Sign in to see your library as a visitor would')
      : status === 404 ? t('There is no library at this address') : t('Couldn’t reach the server. Are you online?');
    empty.querySelector('p').textContent = status === 404 ? t('Its owner may have stopped sharing it, or the address is not quite right.') : '';
    empty.hidden = false;
    $('count').textContent = '';
    return;
  }
  library = data.library || {};
  lists = Array.isArray(data.lists) ? data.lists : [];
  sortLists();
  terms = Array.isArray(data.terms) ? data.terms : [];
  termsChanged();
  books = (Array.isArray(data.books) ? data.books : []).filter((b) => b && Array.isArray(b.editions) && b.editions.length).map(ours);
  sortBooks();
  const title = inLang(library.title) || library.slug || 'Folio';   // a preview before it has a name
  document.querySelector('.wordmark').textContent = title;
  document.title = title;
  const about = inLang(library.about);
  if (about) document.querySelector('.brand > div').append(h('p', { class: 'visit-about', text: about }));
  // A preview says so, and the way back: what visitors see is the same, this line aside.
  if (PREVIEW) document.querySelector('.brand > div').append(h('p', { class: 'visit-about visit-preview' },
    data.preview?.enabled ? t('Your library as visitors see it. Only you see this line.') : t('Your library as visitors would see it once it is shared. Only you can open this.'),
    ' ', h('a', { href: abs('./'), text: t('Back to your shelf') })));
  $('empty').querySelector('h2').textContent = t('Nothing here yet');
  $('empty').querySelector('p').textContent = '';
  readRoute();
  renderLibrary();
  openAddressedBook(false);
}

async function init() {
  if (!pageInStep()) return;
  // While developing (?guard=1): a way in from the console.
  if (GUARD) window.folio = { get books() { return books; }, exportJson, exportGoodreads, look, W, lookupIsbn };
  // Reloaded with a sheet open, the page is on that sheet's step in history, but nothing is open
  // now: it is a plain step again, or closing what opens next would stop there.
  if (history.state?.layer) history.replaceState(null, '', location.href);
  localize();
  initTheme();
  bindEvents();
  initScreensaver();
  if (VISITING) { await visit(); return; }
  showMoved();
  try {
    await loadLists();
    terms = await DB.terms.all();
    termsChanged();
    // Books kept here in the shape from before editions are made new (works.js), and written back
    // as they are now without counting as a change: the server makes them new the same way. So are
    // books kept before 3.13.0, with reviews and reading lists: made reads (works.js toReads, the
    // server's shape since 3.0), each first kept as it was in a store of its own (DB.kept).
    const stored = await DB.all();
    const before = stored.filter((b) => !Array.isArray(b.reads));
    for (const b of before) await DB.kept.put(b);
    const all = stored.map((b) => {
      let up = b.v === 2 && Array.isArray(b.editions) && b.editions.length ? b : W.upgrade(b, statusIds());
      if (!Array.isArray(up.reads)) up = W.toReads(up);
      if (up !== b) DB.put(up).catch(storageFailed);
      return guarded(up);
    });
    // The Trash apart from the shelf (see `trash`).
    books = all.filter((b) => !b.trashed);
    trash = all.filter((b) => b.trashed).sort(byTrashed);
    for (const b of all) seen.set(b.id, JSON.stringify(b));
    if (shelfChannel) shelfChannel.onmessage = (e) => otherTabWrote(e.data || {}).catch((err) => console.error(err));
    sortBooks();
    markOldDeletions();
  } catch (err) {
    // Nothing more is synced until a reload reads the device (runSync): an empty shelf here
    // would go to the server as every waiting book deleted (review of 2.52.2).
    storageBroken = true;
    storageFailed(err);
  }
  readRoute();
  openedAt();
  renderLibrary();
  keepShelf();
  initUpdates();
  window.addEventListener('online', () => { retryPending(); retryLogout(); runSync(); });
  // Pick up changes from other devices whenever the app comes back to the foreground.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && time(sync.last) < Date.now() - 30000) runSync();
  });
  retryPending();
  retryLogout();
  runSync();
  fetchSharing();

  // Home-screen shortcut: jump straight into the scanner.
  takeShare().then((share) => { if (share) handleShare(share); });
  takeHandover();
  openLinkedBook();
  openAddressedBook();
  if (new URLSearchParams(location.search).has('scan')) {
    history.replaceState(null, '', location.pathname + location.hash);
    openScanner();
  }
}

init();
