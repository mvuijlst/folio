// Every place and every sheet of the app, in Dutch, as Michel uses it: on a phone, on a narrower
// phone with its text enlarged, and on a desktop.
//
//   node tests/e2e/walk.mjs            all three settings, side by side
//   node tests/e2e/walk.mjs phone      one of them (phone, large, desktop); SHOTS=folder keeps a picture of each step,
//                                    THEME=light in the light theme
//
// After each step: no page error; nothing wider than the window; a sheet's main button on screen;
// no English where there is Dutch for it. On the way: a filter value chosen and one left out give
// the counts the books say; a tag on two selected books, and undone; Export up to the file; a save
// that is refused says so on screen; Back returns to the place, the search and the scroll it left.
//
// What is known to be wrong and waits for its stage (docs/plans/fresh-look-plan.md) is in KNOWN: it
// doesn't fail the walk, but an entry that no longer happens does, so the list can't go stale.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import NL from '../../lang-nl.js';
import { start, seeding, log, sleep, until, check } from './chrome.mjs';

const SETTINGS = {
  phone: { width: 375, height: 812, touch: true },
  large: { width: 360, height: 800, touch: true, text: 20 },   // the browser's text at 125% (16 px is usual)
  desktop: { width: 1920, height: 1080 },
};
const KNOWN = [];

const only = process.argv[2];
if (!only) {
  // Each in a Chrome of its own, at the same time.
  const codes = await Promise.all(Object.keys(SETTINGS).map((name) => new Promise((done) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), name], { stdio: ['ignore', 'pipe', 'pipe'] });
    let said = '';
    for (const out of [child.stdout, child.stderr]) out.on('data', (d) => { said += d; });
    child.on('close', (code) => { console.log(said.trimEnd().replace(/^/gm, `${name.padEnd(8)}`)); done(code); });
  })));
  process.exit(codes.some(Boolean) ? 1 : 0);
}
const setting = SETTINGS[only];
if (!setting) throw new Error(`No setting ${only}: ${Object.keys(SETTINGS).join(', ')}`);

/** The Dutch of one of the app's English sentences: the test clicks what the reader sees. */
const nl = (text, values) => {
  if (!(text in NL)) throw new Error(`Not in lang-nl.js: ${text}`);
  return NL[text].replace(/\{(\w+)\}/g, (all, key) => values?.[key] ?? all);
};

/* ── A shelf of 1,240 books: numbers of four digits, long titles, every kind of book ── */

const at = '2026-12-10T08:00:00.000Z';
const pad = (n) => String(n).padStart(2, '0');
const CATEGORIES = ['literatuur', 'science-fiction', 'comic', 'geschiedenis', 'koken', 'fantasy'];
const TAGS = ['ruimtevaart', 'alternatieve-geschiedenis', 'kookboek', 'eerste-wereldoorlog', 'gent'];
const FORMATS = ['paper', 'ebook', 'audiobook'];
const TITLES = ['De onvoltooide geschiedenis van de Oostenrijks-Hongaarse spoorwegmaatschappij', 'Stil', 'Het verdwenen handschrift', 'Een kleine geschiedenis van bijna alles wat niemand ooit gevraagd heeft', 'Waterlanders'];
const BOOKS = Array.from({ length: 1240 }, (_, i) => {
  const added = `${2012 + (i % 14)}-${pad(1 + (i % 12))}-${pad(1 + (i % 28))}`;
  const format = FORMATS[i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0];
  // Read, most of them, on days of their own over fourteen years; every fiftieth given up; some not at all.
  const read = i % 5 !== 0;
  const year = 2012 + (i % 14), start = `${year}-${pad(1 + ((i * 5) % 12))}-${pad(1 + ((i * 3) % 14))}`, end = `${start.slice(0, 8)}${pad(Number(start.slice(8)) + 2 + (i % 12))}`;
  return {
    id: `b${i}`, v: 2, title: `${TITLES[i % TITLES.length]} ${i}`, author: `${['Wilhelmina van der Wetering', 'Bo Li', 'Hubert Lampo-Vandenbroucke'][i % 3]}${i % 4 ? '' : ', Jan Janssens'}`,
    added: `${added}T10:00:00.000Z`, modified: at, lists: {},
    ...(i % 6 === 0 && { series: `De kronieken van het verzonken eiland ${Math.floor(i / 60)}`, seriesNumber: 1 + ((i % 60) / 6) * (i % 60 > 30 ? 2 : 1) }),
    ...(i % 9 && { categories: [CATEGORIES[i % CATEGORIES.length]] }),
    ...(i % 4 === 0 && { tags: [TAGS[i % TAGS.length]] }),
    ...(i % 8 === 0 && { originalLanguage: 'en', originalTitle: `The Unfinished History of Number ${i}` }),
    editions: [{ id: 'e1', format, language: i % 4 ? 'nl' : 'en', publisher: 'Uitgeverij De Bezige Bij', date: String(1980 + (i % 45)), added: `${added}T10:00:00.000Z`,
      ...(format === 'audiobook' ? { duration: `${3 + (i % 20)}u ${pad(i % 60)}m` } : { pages: 80 + (i * 7) % 900 }), ...(i % 10 === 0 && { cover: 'icons/icon-512.png' }) }],
    reads: read ? [{ id: `r${i}`, ed: 'e1', state: i % 50 === 1 ? 'abandoned' : 'finished', started: start, date: end, ...(i % 2 && { review: { text: 'Een boek dat ik niet kon wegleggen, al had het korter gekund.', rating: 3 + (i % 8) } }) }] : [],
  };
});
const E = (id, more) => ({ id, format: 'paper', language: 'nl', publisher: 'Uitgeverij Atlas Contact', date: '2019', pages: 412, isbn: '', added: at, ...more });
BOOKS.push(
  // One with everything: editions, people, a series, reads in several states, a note.
  { id: 'full', v: 2, title: 'De ontdekking van de verzamelde nalatenschap', author: 'Wilhelmina van der Wetering, Jan Janssens', added: at, modified: at, main: 'paper',
    series: 'De kronieken van het verzonken eiland 1', seriesNumber: 7, categories: ['literatuur', 'geschiedenis'], tags: ['alternatieve-geschiedenis', 'gent'],
    originalLanguage: 'de', originalTitle: 'Die Entdeckung des gesammelten Nachlasses', synopsis: 'Een familie, een kist en veel te veel brieven.', lists: {},
    editions: [E('paper', { isbn: '9780306406157', cover: 'icons/icon-512.png', lists: { library: { at } } }), E('ebook', { format: 'ebook' }),
      E('ear', { format: 'audiobook', pages: null, duration: '20u 27m', people: [{ name: 'Wilhelmina van der Wetering', role: '' }, { name: 'Bartholomeus Verschaffel', role: 'stem' }] })],
    reads: [{ id: 'one', ed: 'paper', state: 'finished', started: '2015-03-02', date: '2015-04-11', review: { text: 'De **eerste** keer vond ik het *lang*.', rating: 6 } },
      { id: 'two', ed: 'ear', state: 'finished', date: '2023-07-01', review: { text: 'Beter, voorgelezen.', rating: 9 }, listed: { at } }] },
  { id: 'going', v: 2, title: 'Halverwege het boek van de lange adem', author: 'Bo Li', added: at, modified: at, lists: {}, editions: [E('e1', { lists: { library: { at } } })],
    reads: [{ id: 'g', ed: 'e1', state: 'reading', started: '2026-12-10', date: '', listed: { at }, progress: { pagesRead: 91 }, review: { text: 'Tot nu toe', rating: null, draft: true } }] },
  { id: 'wanted', v: 2, title: 'Ooit nog eens te lezen', author: 'Bo Li', added: at, modified: at, lists: {}, editions: [E('e1')], reads: [{ id: 'w', ed: 'e1', state: 'planned', date: '', listed: { at } }] },
  { id: 'plain', v: 2, title: 'Zomaar een boek', author: 'Bo Li', added: at, modified: at, lists: {}, editions: [E('e1', { have: 'go', lists: { lent: { at, note: 'Jan-Willem uit Sint-Denijs-Westrem' } } })], reads: [] },
  // A series under two names, a number held twice and a book without one.
  ...[['het', 'In ’t spoor van de verdwenen boekhandelaars van de Lage Landen', 1], ['het', "In 't spoor van de verdwenen boekhandelaars van de Lage Landen", 2], ['de', 'De verzamelde brieven', 4], ['de', 'De verzamelde brieven', 4], ['de', 'De verzamelde brieven', null]]
    .map(([word, series, seriesNumber], i) => ({ id: `slip${i}`, v: 2, title: `Deel ${'abcde'[i]} van ${word} vervolgverhaal`, author: 'Bo Li', series, seriesNumber, added: '2012-01-01T10:00:00.000Z', modified: at, lists: {}, editions: [E('e1')], reads: [] })),
  { id: 'binned', v: 2, title: 'In de Vuilbak', author: 'Bo Li', added: at, modified: at, trashed: at, lists: {}, editions: [E('e1')], reads: [] },
);
const SHELF = BOOKS.filter((b) => !b.trashed);
const LISTS = [['library', 'Library', ''], ['to-read', 'To read', 'Reading status'], ['reading', 'Reading', 'Reading status'], ['read', 'Read', 'Reading status'], ['abandoned', 'Did not finish', 'Reading status'],
  ['lent', 'Lent out', '', 'Lent to'], ['zolder', 'Op zolder achter de kerstversiering', 'Plaats']]
  .map(([id, name, group, noteLabel = ''], order) => ({ id, name, group, noteLabel, order, modified: at }));

/* ── What must hold after every step ── */

const { ORIGIN, tab, finish } = await start(`folio-walk-${only}-`, { ms: 300000 });
const t = await tab(only);
const wrong = [], used = new Set();
let steps = 0;
const blame = (step, what) => {
  const known = KNOWN.find((k) => k.in.includes(only) && k.step.test(step) && k.what.test(what));
  if (known) used.add(known); else if (!wrong.includes(`${step}: ${what}`)) wrong.push(`${step}: ${what}`);
};

/** Run in the page: what is wrong with it as it stands. `ENGLISH`: sentences that have Dutch of their own. */
const LOOK = `(() => {
  const out = [], width = document.documentElement.clientWidth;
  const name = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + [...el.classList].map((c) => '.' + c).join('') + ' “' + (el.innerText || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 40) + '”';
  const seen = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && el.checkVisibility({ visibilityProperty: true, opacityProperty: true }); };
  // The panes that scroll down must not scroll sideways.
  for (const pane of [document.scrollingElement, ...document.querySelectorAll('#sheet, #sheetBody, .cover-room, .deck')]) {
    if (seen(pane) && pane.scrollWidth > pane.clientWidth + 1) out.push('wider than the window by ' + (pane.scrollWidth - pane.clientWidth) + ' px: ' + (pane.id || pane.className || 'the page'));
  }
  // Nothing sticks out at a side, unless in something made to be scrolled sideways, or cut off on purpose.
  const outside = (el) => { const r = el.getBoundingClientRect(); return r.right > width + 1 || r.left < -1; };
  const panes = new Set([document.documentElement, document.body, document.getElementById('sheet'), document.getElementById('sheetBody'), document.getElementById('app')]);
  for (const el of document.querySelectorAll('button, a, input, select, textarea, h1, h2, h3, p, span, small, label, svg:not([hidden] svg)')) {
    if (!outside(el) || !seen(el)) continue;
    let held = false;
    for (let up = el.parentElement; up && !held; up = up.parentElement) held = !panes.has(up) && getComputedStyle(up).overflowX !== 'visible' && !outside(up);
    if (!held) { out.push('sticks out of the window: ' + name(el)); break; }
  }
  // The main button of what is on top can be pressed without scrolling to it.
  const top = document.querySelector('.cover-room') || document.querySelector('#sheet.open');
  const main = top && [...top.querySelectorAll('.sheet-actions .btn-primary, .room-actions .btn-primary')].filter(seen).pop();
  if (main) {
    const r = main.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (r.top < 0 || r.bottom > innerHeight + 1) out.push('main button off screen: ' + name(main));
    else if (!main.disabled && !main.contains(hit)) out.push('main button covered: ' + name(main) + ' by ' + (hit ? name(hit) : 'nothing'));
  }
  // English left standing, though the dictionary has its Dutch.
  for (const el of document.querySelectorAll('button, h1, h2, h3, p, span, small, label, summary, option')) {
    if (el.children.length || !el.checkVisibility() || el.matches('.list-name small')) continue;   // (a word's name in the other language)
    if (window.ENGLISH.has(el.textContent.trim())) { out.push('English: ' + name(el)); break; }
  }
  return out;
})()`;
const ENGLISH = Object.entries(NL).filter(([en, dutch]) => en !== dutch && en.length > 3 && en !== 'English' && !Object.values(NL).includes(en)).map(([en]) => en);

/** Whatever moves has come to rest, and nothing is wrong. */
async function look(step) {
  steps += 1;
  await sleep(60);
  await t.eval(`Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime < 5000).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 1500))]).then(() => true)`);
  for (const what of await t.eval(LOOK)) blame(step, what);
  for (const error of t.errors.splice(0)) blame(step, `page error: ${error}`);
  if (process.env.SHOTS) {
    mkdirSync(join(process.env.SHOTS, only), { recursive: true });
    const { data } = await t.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(process.env.SHOTS, only, `${String(steps).padStart(3, '0')} ${step.replace(/[^\p{L}\p{N} ]+/gu, ' ').slice(0, 60).trim()}.png`), Buffer.from(data, 'base64'));
  }
}

const js = (value) => JSON.stringify(value);
const sheetOpen = () => t.eval(`!!document.querySelector('#sheet.open')`);
const title = () => t.eval(`document.querySelector('#sheet.open .sheet-title')?.textContent || ''`);
const sees = (selector) => until(selector, () => t.eval(`[...document.querySelectorAll(${js(selector)})].some((e) => e.offsetParent !== null)`));
const number = (text) => Number(String(text).replace(/\D/g, ''));
const depth = () => t.eval('history.state?.layer || 0');
/** Everything open is closed again, as Back does it. */
async function closeAll() {
  await until('everything closed', async () => {
    if (!(await sheetOpen()) && !(await depth())) return true;
    await t.key('Escape');
    await sleep(120);
    return false;
  });
  await sleep(300);   // the sheet is taken off the page after it has slid away (sheet.hide)
}
/** Opens what `open` opens, looks at it, does `more` in it, and closes it. */
async function sheet(step, open, more) {
  await open();
  await until(`${step}: a sheet`, sheetOpen);
  await look(step);
  await more?.();
  await closeAll();
}
/** To a place by its address, as a link to it goes there. */
async function to(hash, step) {
  await t.eval(`(() => { location.hash = ${js(hash)}; })()`);
  await until(step || hash, () => t.eval(`document.querySelector('#library').children.length > 0`));
  if (step) await look(step);
}
const book = async (id) => {
  await t.eval(`location.hash = '#/'`);
  await sleep(50);
  await t.load(`${ORIGIN}/#/?book=${id}`);
  await until(`the page of ${id}`, () => t.eval(`!!document.querySelector('#sheet.open .book-page')`));
};
/** Opens a form from the book's page, looks at it, and goes back to the page. */
async function form(step, open, more) {
  await open();
  await until(step, () => t.eval(`!!document.querySelector('#sheet.open') && !document.querySelector('.book-page')`));
  await look(step);
  await more?.();
}

try {
  await t.send('Emulation.setDeviceMetricsOverride', { width: setting.width, height: setting.height, deviceScaleFactor: 1, mobile: !!setting.touch });
  if (setting.touch) await t.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  if (setting.text) await t.send('Page.setFontSizes', { fontSizes: { standard: setting.text } });
  await t.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await t.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.ENGLISH = new Set(${js(ENGLISH)});` });
  await t.load(`${ORIGIN}/`);
  await until('the shelf to be drawn, empty', () => t.eval(`!document.getElementById('empty').hidden`));
  await t.eval(`localStorage.setItem('bookscan.lang', '"nl"'); ${process.env.THEME ? `localStorage.setItem('bookscan.theme', ${js(process.env.THEME)});` : ''}`);
  await t.load();
  await look('an empty shelf');
  await t.eval(seeding({ bookscan: BOOKS, 'bookscan-lists': LISTS }));
  await t.load(`${ORIGIN}/#/`);
  await until('the books', () => t.eval(`document.querySelectorAll('#library [data-id]').length > 10`));
  if (setting.text) check(await t.eval(`parseFloat(getComputedStyle(document.documentElement).fontSize)`) === setting.text, 'the text should be enlarged');
  check(number(await t.eval(`document.getElementById('count').textContent`)) === SHELF.length, `the shelf should say ${SHELF.length} books`);

  /* Places, each in every layout. */
  const SERIES = 'De kronieken van het verzonken eiland 1';
  const PLACES = [['#/', 'All books'], ['#/list/reading', 'Reading'], ['#/list/to-read', 'To read'], ['#/list/read', 'Read'], ['#/list/abandoned', 'Did not finish'], ['#/list/lent', 'Lent out'],
    ['#/list/zolder', 'a list without books'], ['#/series', 'every series'], [`#/series/${encodeURIComponent(SERIES)}`, 'a series'], [`#/author/${encodeURIComponent('Bo Li')}`, 'a writer']];
  for (const view of ['covers', 'cards', 'stats', 'list']) {
    await to('#/');
    await t.click(`#viewSeg [data-view="${view}"]`);
    for (const [hash, step] of PLACES) if (view === 'list' || ['All books', 'Read', 'a series', 'a writer'].includes(step)) await to(hash, `${step}, as ${view}`);
  }
  log('every place, in every layout');

  /* Statistics in each form, the journal by kind, and the year. */
  await to('#/');
  await t.click('#viewSeg [data-view="stats"]');
  for (const form of ['Charts', 'Journal', 'Calendar', 'Over the years']) {
    await t.click('.stats-head .seg button', nl(form));
    await look(`Statistics: ${form}`);
    if (form === 'Journal') {
      for (const n of [1, 2, 3, 0]) { await t.eval(`document.querySelectorAll('.stats-head .seg')[1].querySelectorAll('button')[${n}].click()`); await look(`Statistics: Journal, kind ${n}`); }
    }
  }
  await t.click('.stats-head .seg button', nl('Charts'));
  await to('#/?year=2024', 'Statistics of 2024');
  await t.click('.stat-year button', '2024');
  await until('the year', () => t.eval(`history.state?.layer > 0`));
  await look('Your 2024');
  await t.eval('history.back()');
  await until('the year closed', async () => !(await depth()));
  await to('#/');
  await t.click('#viewSeg [data-view="list"]');
  log('Statistics, in each form, and a year');

  /* A filter value chosen and one left out: the counts are what the books say. */
  await t.click('#filterBtn');
  await until('the filters', sheetOpen);
  await look('Filter');
  const face = (b) => b.editions.find((e) => e.id === b.main) || b.editions[0];
  const comics = SHELF.filter((b) => b.categories?.includes('comic'));
  const dutchComics = comics.filter((b) => b.editions.some((e) => e.language !== 'en'));
  check(comics.length > dutchComics.length && dutchComics.length, 'the shelf should tell the two filters apart');
  const promised = async () => number(await t.eval(`document.querySelector('#sheet .sheet-actions .btn-primary').innerText`));
  await t.click('[data-choice="category=comic"]');
  check(await promised() === comics.length, `Filter should promise ${comics.length} comics, says ${await promised()}`);
  await t.click('[data-choice="language=en"]');
  await t.click('[data-choice="language=en"]');
  check(await t.eval(`document.querySelector('[data-choice="language=en"]').dataset.state`) === 'out', 'the second tap should leave English out');
  check(await promised() === dutchComics.length, `Filter should promise ${dutchComics.length} comics not in English, says ${await promised()}`);
  await look('Filter, one chosen and one left out');
  await t.click('#sheet .sheet-actions .btn-primary');
  await until('the filters applied', async () => !(await sheetOpen()) && (await t.eval('location.hash')).includes('category=comic'));
  await closeAll();
  check(number(await t.eval(`document.getElementById('filterCount').textContent`)) === 2, 'the Filter button should say two');
  await look('All books, filtered');
  await sheet('Save search', () => t.click('.go-through', nl('Save search')));

  /* A search as well, some way down, a book opened: Back comes to the same place. */
  const placeNow = () => t.eval(`({ hash: location.hash, q: document.getElementById('search').value, y: Math.round(scrollY), first: [...document.querySelectorAll('#library [data-id]')].find((e) => e.getBoundingClientRect().bottom > 200)?.dataset.id })`);
  const topOf = (id) => t.eval(`document.querySelector('#library [data-id="${id}"]')?.getBoundingClientRect().top ?? null`);
  // The book that was at the top is where it was, give or take a row: the rows out of sight are only guessed at in height (content-visibility).
  const same = async (a, b) => a.hash === b.hash && a.q === b.q && Math.abs((await topOf(a.first) ?? 1e6) - a.top) < 80;
  await t.type('#search', 'geschiedenis');
  await until('the search', () => t.eval(`document.querySelectorAll('#library [data-id]').length > 5 && [...document.querySelectorAll('#library .book-title')].every((e) => /geschiedenis/i.test(e.textContent))`));
  await t.eval(`window.scrollTo(0, 900)`);
  await sleep(200);
  const left = await placeNow();
  left.top = await topOf(left.first);
  check(left.y > 300, 'the shelf should be scrolled down');
  await t.eval(`document.querySelector('#library [data-id="${left.first}"]').click()`);
  await until('a book', () => t.eval(`!!document.querySelector('#sheet.open .page-author button, #sheet.open .page-author a')`));
  await look('a book over a search');
  await t.eval('history.back()');
  await until('the book closed', async () => !(await sheetOpen()));
  const isBack = (from) => until('the same place', async () => same(left, await placeNow()), 2000)
    .catch(async () => { throw new Error(`Back from ${from} should return to ${js(left)}, is ${js(await placeNow())} with that book at ${await topOf(left.first)}`); });
  await isBack('a book');
  await sleep(300);
  await t.eval(`document.querySelector('#library [data-id="${left.first}"]').click()`);
  await sees('#sheet.open .page-author button, #sheet.open .page-author a');
  await t.click('#sheet.open .page-author button, #sheet.open .page-author a');
  await until('the writer', async () => (await t.eval('location.hash')).startsWith('#/author/'));
  await look('a writer, from a book');
  await t.eval('history.back()');
  await until('the place left', async () => (await t.eval('location.hash')) === left.hash);
  await isBack('a writer');
  log('filters count right, and Back returns to the place, the search and the scroll');

  /* A tag as a place, a search that says why, and one that finds nothing there. */
  const typed = async (q, step, test) => { await t.type('#search', q, { replace: true }); await until(step, () => t.eval(test)); await look(step); };
  await to('#/tag/gent', 'a tag');
  await typed('ruimtevaart', 'nothing found in a tag', `!!document.querySelector('.no-results button')`);
  await t.click('.no-results button');
  await until('the whole shelf, found by a tag', () => t.eval(`[...document.querySelectorAll('#library .book-meta')].some((e) => e.querySelector('.why')?.textContent === 'tag: ruimtevaart' && e.querySelector('.why').getBoundingClientRect().right <= e.getBoundingClientRect().right)`));
  await look('found by a tag');

  /* The other sheets of the shelf. */
  await t.eval(`(() => { const s = document.getElementById('search'); s.value = ''; s.dispatchEvent(new Event('input')); })()`);
  await to('#/');
  await sheet('Order', () => t.click('#sortBtn'));
  await sheet('Add a book', () => t.click(setting.touch ? '#addBtn' : '.side-add'));
  await sheet('Type the ISBN', async () => { await t.click(setting.touch ? '#addBtn' : '.side-add'); await t.click('.way', nl('Type the ISBN')); await sees('input[name="isbn"]'); });
  await sheet('Fill it in by hand', async () => { await t.click(setting.touch ? '#addBtn' : '.side-add'); await t.click('.way', nl('Fill it in by hand')); await sees('textarea[name="title"]'); });
  if (setting.touch) await sheet('More', () => t.click('.bar-item', nl('More')));
  await sheet('Edit lists', async () => { if (setting.touch) await t.click('.bar-item', nl('More')); await t.click('.nav-edit'); });
  await to(`#/series/${encodeURIComponent(SERIES)}`);
  await sheet('Look up a series', () => t.click('.series-look-up'));
  await to('#/');

  /* A tag on two selected books, and undone. */
  await t.click('#pickBtn');
  const picked = await t.eval(`[...document.querySelectorAll('#library [data-id]')].slice(0, 2).map((e) => e.dataset.id)`);
  for (const id of picked) await t.click(`#library [data-id="${id}"]`);
  await look('Select, two books');
  const tagsOf = () => Promise.all(picked.map(async (id) => (await t.stored(id)).tags || []));
  const tagsBefore = await tagsOf();
  await t.click('#pickBar .btn-primary');
  await until('the bulk sheet', () => t.eval(`!!document.querySelector('#sheet.open .bulk')`));
  await look('Edit two books');
  await t.type('#sheet input[list="bulkTags"]', 'proefdruk');
  await look('Edit two books, a tag typed');
  await t.click('#sheet .bulk button[type="submit"]');
  await until('the tag stored on both', async () => (await tagsOf()).every((tags) => tags.includes('proefdruk')));
  await until('the bulk sheet closed', async () => !(await sheetOpen()));
  await sleep(300);
  await look('two books changed');
  await t.click('#toast button', nl('Undo'));
  await until('the tag gone again', async () => js(await tagsOf()) === js(tagsBefore));
  // Once more, and taken back later: the bar of Select offers it.
  await t.click('#pickBtn');
  for (const id of picked) await t.click(`#library [data-id="${id}"]`);
  await t.click('#pickBar .btn-primary');
  await t.type('#sheet input[list="bulkTags"]', 'proefdruk');
  await t.click('#sheet .bulk button[type="submit"]');
  await until('the bulk sheet closed again', async () => !(await sheetOpen()));
  await until('the message gone', () => t.eval(`document.getElementById('toast').hidden`));
  await t.click('#pickBtn');
  await look('Select, with a change to take back');
  await t.click('.pick-undo');
  await until('the tag gone from the bar as well', async () => js(await tagsOf()) === js(tagsBefore));
  await t.click('#pickBtn');
  await closeAll();
  log('the sheets of the shelf; a tag on two books, and undone');

  /* A book's page in each state, and its forms. */
  for (const id of ['full', 'going', 'wanted', 'plain']) { await book(id); await look(`the page of ${id}`); }
  await book('full');
  await t.click('.page-title button.tag');
  await sees('#sheet .list-picker');
  await look('Where a copy is');
  await t.eval('history.back()');
  await until('the page of full again', () => t.eval(`!!document.querySelector('#sheet.open .book-page')`));
  const page = () => until('the page again', () => t.eval(`!!document.querySelector('#sheet.open .book-page')`));
  const cancel = async () => { await t.click('#sheet [data-cancel]'); await page(); };
  await form('Edit book, with editions', () => t.click('.page-edit'), cancel);
  await form('an edition', () => t.click('.edition-row'), cancel);
  await form('Add another edition', () => t.click('.editions .link-btn', nl('Add another edition')));
  await form('another edition, by hand', () => t.click('.way', nl('Fill it in by hand')), cancel);
  await form('Edit review', () => t.click(`button[aria-label="${nl('Edit review')}"]`), async () => { await t.click('.edition-box summary'); await look('Edit review, the editions open'); await cancel(); });
  await form('New review', () => t.click('.reads .link-btn', nl('Add review')), cancel);
  await form('Where details come from', () => t.click('.page-history .link-btn'));
  await book('full');
  await form('Combine with another book', async () => { await t.click('.page-edit'); await t.click('.form-combine .link-btn', nl('Combine with another book…')); });
  await book('full');
  await t.click('.page-edit');
  await t.click(`button[aria-label="${nl('Delete book')}"]`);
  await until('the book in the Trash', async () => !!(await t.stored('full')).trashed);
  await sleep(300);
  await look('a book in the Trash');
  await t.click('#toast button', nl('Undo'));
  await until('the book back', async () => !(await t.stored('full')).trashed);
  await book('wanted');
  await form('Drop a book', () => t.click('.book-actions .btn-danger'));
  await book('plain');
  await t.click('.cover-view');
  await until('the cover room', () => t.eval(`!!document.querySelector('.cover-room')`));
  await look('the cover room');
  await t.key('Escape');
  await until('the cover room closed', () => t.eval(`!document.querySelector('.cover-room')`));

  /* A save refused: said where it can be seen, and what was typed asks before it goes. */
  const said = async (step) => {
    await until(`${step}: said`, () => t.eval(`[...document.querySelectorAll('#sheet .field-error')].some((e) => !e.hidden && e.textContent)`));
    await sleep(200);
    await look(step);
    const hidden = await t.eval(`(() => { const e = [...document.querySelectorAll('#sheet .field-error')].find((x) => !x.hidden && x.textContent), r = e.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.x + 20, r.y + r.height / 2)) ? '' : e.textContent; })()`);
    if (hidden) blame(step, `refused, but not said on screen: ${hidden}`);
  };
  await form('Edit book', () => t.click('.page-edit'));
  await t.type('textarea[name="title"]', ' ', { replace: true });
  await t.click('#sheet button[type="submit"]');
  await said('Edit book, without a title');
  await t.click('#sheet [data-cancel]');
  await sees('.discard-ask');
  await look('Throw away what you wrote?');
  await t.click('.discard-ask .btn-danger');
  await page();
  check((await t.stored('plain')).title === 'Zomaar een boek', 'a refused save should store nothing');
  await form('New review of a book on no list', () => t.click('.reads .link-btn', nl('Add review')));
  await t.click('#sheet button[type="submit"]');
  await said('a review with nothing in it');
  await cancel();
  await closeAll();
  log('a book’s page and its forms, and a save refused');

  /* Every page of Settings, whatever pages there are: each row that opens one, and the first word or list on it. */
  const pages = [];
  await to('#/');
  const rows = () => t.eval(`[...document.querySelectorAll('#sheet .nav-row .list-name')].map((e) => e.querySelector('span').textContent)`);
  async function settings(trail) {
    const here = await title(), count = (await rows()).length;
    for (let i = 0; i < count; i += 1) {
      const name = (await rows())[i];
      const step = [...trail, name].join(' → ');
      await t.eval(`document.querySelectorAll('#sheet .nav-row .list-name')[${i}].click()`);
      await until(step, async () => (await title()) !== here);
      pages.push(name);
      await look(step);
      const inner = await title();
      // (The rows of Needs attention lead back to the shelf, narrowed.)
      if (name === nl('Needs attention')) { /* seen */ } else if ((await rows()).length) await settings([...trail, name]);
      else if (await t.eval(`!!document.querySelector('#sheet button.list-name')`)) {
        await t.eval(`document.querySelector('#sheet button.list-name').click()`);
        await until(`${step}: one of them`, async () => (await title()) !== inner);
        await look(`${step} → one of them`);
        await t.click('#sheet [data-cancel]');
        await until(`${step} again`, async () => (await title()) === inner);
      }
      await until(`Back to ${here}`, async () => {
        if ((await title()) === here) return true;
        await t.eval(`document.querySelector('#sheet .page-back')?.click()`);
        await sleep(150);
        return false;
      });
    }
  }
  await sheet('Settings', () => t.click('#settingsBtn'), () => settings([nl('Settings')]));
  for (const must of ['Account', 'Words', 'Tags', 'Roles', 'As a file', 'Trash', 'About']) check(pages.includes(nl(must)), `Settings should have led to ${must}: ${pages.join(', ')}`);

  /* A book found that says no format (from a public library, as the assistant finds them): asked. */
  await t.eval(`localStorage.setItem('bookscan.handover', JSON.stringify({ at: Date.now(), book: { title: 'De lange weg naar een onvindbaar boek', author: 'Ann Onbekend', pages: 312, language: 'nl' } }))`);
  await t.load(`${ORIGIN}/#/`);
  await until('the book found', () => t.eval(`!!document.querySelector('#sheet .describe-format')`));
  await look('A book found, its format asked');
  await t.eval('history.back()');
  await until('the sheet closed', async () => !(await sheetOpen()));

  /* The page for series behind Needs attention, and what a book scanned says you have of it. */
  const attention = async () => { await t.click('#settingsBtn'); await t.click('.nav-row .list-name', nl('Needs attention')); };
  await attention();
  await t.click('.attention-row .list-name', nl('Numbers and names in series'));
  await sees('.slip-names .btn');
  await look('Numbers and names in series');
  check((await t.eval(`document.querySelectorAll('.slip').length`)) === 3, 'three slips in series');
  await t.eval(`document.querySelector('.slips-page .sheet-section:last-child').scrollIntoView()`);
  await look('Numbers and names in series, further down');
  await closeAll();
  await t.click('button', nl('Add a book'));
  await t.click('.way', nl('Type the ISBN'));
  await sees('input[name="isbn"]');
  await t.type('input[name="isbn"]', '9780306406157');
  await t.click('#sheet button[type="submit"]');
  await sees('#scanCard .card-have');
  await look('A book scanned that is there already');
  check((await t.eval(`document.querySelectorAll('#scanCard .card-have > div').length`)) === 3, 'a line for each copy');
  await t.click('#scanTargetBtn');
  await t.click('#sheet .chip', nl('Can go'));
  await look('Scan onto Can go');
  await t.click('#sheet .sheet-done');
  await look('the scanner, marking');
  await t.key('Escape');
  await until('the scanner closed', () => t.eval(`document.getElementById('scanner').hidden`));
  log('series slips, and what the scanner says you have');

  /* Export, up to the file; and the pages behind the pages. */
  const filePage = async () => { await t.click('#settingsBtn'); await t.click('.nav-row .list-name', nl('As a file')); };
  for (const label of ['Export as JSON', 'Export for Goodreads, StoryGraph…']) {
    await filePage();
    await t.click('#sheet button', nl(label));
    await sees('#sheet .check-line');
    await look(label);
    await t.click('#sheet .check-line', nl('The books on these lists'));
    await look(`${label}: of chosen lists`);
    await t.click('#sheet .check-line', nl('The whole shelf'));
    await t.click('#sheet .btn-primary', nl('Continue'));
    await sees(`#sheet .btn-primary`);
    await until(`${label}: the file`, async () => (await t.eval(`document.querySelector('#sheet').innerText`)).includes(nl('Save file')));
    check((await t.eval(`document.querySelector('#sheet .sheet-head').innerText`)).replace(/\D/g, '').includes(String(SHELF.length)), `${label} should say ${SHELF.length} books`);
    await look(`${label}: the file`);
    await closeAll();
  }
  await sheet('Restore', async () => { await filePage(); await t.click('#sheet button', nl('Restore')); });
  await sheet('Release notes', async () => { await t.click('#settingsBtn'); await t.click('.nav-row .list-name', nl('About')); await t.click('#sheet button', 'Release notes'); });
  log(`Settings: ${pages.length} pages; Export for JSON and Goodreads`);

  for (const known of KNOWN) if (known.in.includes(only) && !used.has(known)) wrong.push(`no longer happens, take it out of KNOWN: ${known.step} ${known.what}`);
  if (wrong.length) throw new Error(`${wrong.length} wrong in ${steps} steps:\n  ${wrong.join('\n  ')}`);
  console.log(`ok: ${steps} steps in Dutch at ${setting.width} by ${setting.height}${setting.text ? ', text enlarged' : ''}`);
  await finish();
} catch (err) {
  if (wrong.length && !err.message.includes('wrong in')) console.error(`Wrong before that:\n  ${wrong.join('\n  ')}`);
  await finish(err);
}
