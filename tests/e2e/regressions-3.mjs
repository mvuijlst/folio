// What was wrong and stays right, in a real browser: goes on from regressions-2.mjs, with a shelf of
// its own, so that the three can run side by side.
//
//   node tests/e2e/regressions-3.mjs
//
// 27. Back in a form opened from a book's page comes back to that page, as Cancel and Save do; × closes all.
// 28. Back in a form you typed in asks first, and then comes back to the page.
// 29. Where a copy is, changed from the book's page.
// 30. On a phone the rating is on every row and card, however long the publisher.
// 31. On Read, the year read and the rating are the first filters.
// 32. The charts lead to the latest year, unless something narrows the shelf.
// 33. On a wide screen covers grow, the list keeps its column and the buttons stay in place.
// 34. Scanned onto a place, a copy that was gone is here again; scanned as Can go it is marked, and stays where it is.
// 35. An export of what is on screen, of the selection, and one that doesn't say which lists a book is on.
// 36. About says what the server does by itself, and Settings says it when something has stopped.
//
// Needs Chrome (CHROME=path, else the usual places): chrome.mjs serves the app and drives it.
import { start, seeding, log, until, check } from './chrome.mjs';

const at = '2026-12-10T08:00:00.000Z';
const { ORIGIN, tab, tabs, finish } = await start('folio-regress3-', { ms: 100000 });
const BOOKS = [
  { id: 'here', v: 2, title: 'Moved Book', rating: 8, author: 'Mo Tester', added: '2026-12-03T10:00:00.000Z', lists: {}, modified: at,
    editions: [{ id: 'e1', format: 'paper', language: 'en', publisher: 'A Publisher With a Remarkably Long Name', date: '2019', pages: 412, added: '2026-12-03T10:00:00.000Z', lists: { library: { at } } }],
    reads: [{ id: 'r', ed: 'e1', state: 'finished', date: '2026-12-05', listed: { at }, review: { text: 'Fine.', rating: 8 } }] },
  ...[1, 2, 3, 4].map((n) => ({ id: `b${n}`, v: 2, title: `Another ${n}`, rating: 6, author: 'Al Tester', added: '2026-11-03T10:00:00.000Z', lists: {}, modified: at, categories: [n === 1 ? 'crime' : 'fantasy'],
    editions: [{ id: 'e1', format: n === 1 ? 'audiobook' : 'ebook', language: 'en', publisher: 'International Consolidated Audio Publishers', date: '2022', ...(n === 1 ? { duration: '28u 40m' } : { pages: 1384 }), added: '2026-11-03T10:00:00.000Z' }],
    reads: [{ id: 'r', ed: 'e1', state: 'finished', date: `${n === 4 ? 2024 : 2026}-0${n}-05`, listed: { at }, review: { text: '', rating: 6 } }] })),
];

try {
  const a = await tab('A');
  await a.load(`${ORIGIN}/`);
  await a.eval(seeding({ bookscan: BOOKS }));
  await a.eval(`localStorage.setItem('bookscan.lang', '"en"')`);
  const page = (what) => until(`[A] the book's page ${what}`, () => a.eval(`!!document.querySelector('#sheet.open .book-page')`));
  const form = () => until('[A] the form', () => a.eval(`!!document.querySelector('#sheet.open textarea[name="title"]')`));
  const closed = (what) => until(`[A] everything closed ${what}`, () => a.eval(`!document.querySelector('#sheet.open')`));
  const depth = () => a.eval('history.state?.layer || 0');
  const edit = async () => { await a.click('#sheet button', 'Edit details'); await form(); };

  // 27.
  await a.load(`${ORIGIN}/#/list/read`);
  await a.click('#library [data-id="here"]');
  await page('');
  await edit();
  await a.eval('history.back()');
  await page('after Back');
  check((await depth()) === 1 && await a.eval(`location.hash.includes('book=here')`), '[A] the page is the step it was, with its address');
  await edit();
  await a.click('#sheet button', 'Cancel');
  await page('after Cancel');
  check((await depth()) === 1, `[A] Cancel leaves no step behind: ${await depth()}`);
  await edit();
  await a.click('#sheet button[type="submit"]', 'Save');
  await page('after Save');
  check((await depth()) === 1, `[A] nor does Save: ${await depth()}`);
  await a.click('#sheet button', 'Where details come from');
  await until('[A] where they come from', () => a.eval(`!document.querySelector('#sheet .book-page')`));
  await a.eval('history.back()');
  await page('after its details');
  await a.eval('history.forward()');
  await new Promise((ok) => setTimeout(ok, 400));
  check(await a.eval(`!!document.querySelector('#sheet.open .book-page')`) && (await depth()) === 1, '[A] Forward leads nowhere');
  await a.eval('history.back()');
  await closed('after Back on the page');
  check(await a.eval(`location.hash === '#/list/read'`), '[A] back on the list');
  await a.click('#library [data-id="here"]');
  await page('');
  await edit();
  await a.click('#sheet [data-cancel]');
  await page('');
  await a.click('#sheet button', 'Add review');
  await until('[A] the review', () => a.eval(`!!document.querySelector('#sheet input[name="date"]')`));
  await a.eval(`document.getElementById('backdrop').click()`);
  await closed('by a tap beside a form');
  check((await depth()) === 0 && await a.eval(`location.hash === '#/list/read'`), '[A] all steps gone');
  log('27. Back, Cancel and Save in a form come back to the book');

  // 28.
  await a.click('#library [data-id="here"]');
  await page('');
  await edit();
  await a.type('#sheet textarea[name="title"]', 'Something else');
  await a.eval('history.back()');
  await a.see('Throw away what you wrote?');
  await a.click('.discard-ask button', 'Keep writing');
  check((await a.eval(`document.querySelector('#sheet textarea[name="title"]').value`)).includes('Something else'), '[A] what was typed is still there');
  await a.eval('history.back()');
  await a.click('.discard-ask button', 'Throw away');
  await page('after throwing it away');
  check((await a.stored('here')).title === 'Moved Book' && (await depth()) === 1, '[A] nothing was saved');
  log('28. a form typed in asks first');

  // 29.
  await a.click('.page-title button.tag', 'Library');
  await a.see('Where it is');
  await a.click('#sheet .chip', 'Library');
  await a.click('#sheet .chip', 'Lent out');
  await a.type('#sheet .list-picker input', 'Jan');
  await a.click('#sheet button[type="submit"]', 'Save');
  await page('after moving');
  await a.see('Lent out: Jan');
  const moved = (await a.stored('here'));
  check(Object.keys(moved.editions[0].lists).join() === 'lent' && moved.editions[0].lists.lent.note === 'Jan', `[A] where it is now: ${JSON.stringify(moved.editions[0].lists)}`);
  check(moved.reads[0].listed && moved.reads[0].state === 'finished', '[A] what was read of it stays');
  check(await a.eval(`![...document.querySelectorAll('.page-title button.tag')].some((e) => e.textContent === 'Read')`), '[A] a reading status is no place');
  await a.eval('history.back()');
  await closed('');
  log('29. a copy was moved from the page of its book');

  // 30.
  await a.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 800, deviceScaleFactor: 1, mobile: true });
  for (const mode of ['list', 'cards']) {
    await a.click(`#viewSeg [data-view="${mode}"]`);
    const lines = await until(`[A] the ${mode}`, () => a.eval(`(() => { const all = [...document.querySelectorAll('.library.mode-${mode} .book-meta')]; return all.length === 5 && all.map((e) => {
      const end = e.querySelector('.meta-end'), box = end.getBoundingClientRect(), whole = e.getBoundingClientRect(), facts = e.querySelector('.meta-facts');
      return { text: end.textContent, seen: end.scrollWidth <= end.clientWidth && box.right <= whole.right + 1, facts: facts.scrollWidth <= facts.clientWidth }; }); })()`));
    check(lines.every((l) => /★ \d/.test(l.text) && l.seen), `[A] ${mode}: the rating on each: ${JSON.stringify(lines)}`);
    check(mode !== 'list' || lines.every((l) => l.facts), '[A] the publisher gives way before the facts');
  }
  log('30. the rating is seen on every row');

  // 31.
  const facets = async () => { await a.click('#filterBtn'); const names = await until('[A] the filters', () => a.eval(`(() => { const all = [...document.querySelectorAll('#sheet.open .facet h3, #sheet.open .span h3, #sheet.open .sheet-section h3')].map((e) => e.firstChild.textContent); return all.length && all; })()`)); await a.key('Escape'); await closed(''); return names; };
  const onRead = await facets();
  check(onRead[0] === 'Year read' && onRead[1] === 'Rating', `[A] the filters on Read: ${onRead}`);
  await a.load(`${ORIGIN}/#/`);
  const onAll = await facets();
  check(onAll[0] !== 'Year read' && onAll.includes('Rating'), `[A] the filters of all books: ${onAll}`);
  log('31. on Read, the year and the rating come first');

  // 32.
  const leads = () => a.eval(`document.querySelector('.stat-year')?.textContent || ''`);
  const charts = (what) => until(`[A] the charts ${what}`, () => a.eval(`!!document.querySelector('.library.mode-stats .stats')`));
  await a.click('#viewSeg [data-view="stats"]');
  await charts('');
  check((await leads()) === 'Your 2026', `[A] the latest year: ${await leads()}`);
  await a.click('.stat-year button');
  await until('[A] the year', () => a.eval('history.state?.layer > 0'));
  await a.key('Escape');
  await until('[A] the year closed', () => a.eval('!history.state?.layer'));
  await a.load(`${ORIGIN}/#/?category=fantasy`);
  await a.click('#viewSeg [data-view="stats"]');
  await charts('of a category');
  check((await leads()) === '', '[A] no year for a part of the shelf');
  log('32. the charts lead to the latest year');

  // 33.
  await a.send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await a.load(`${ORIGIN}/#/`);
  const widths = {};
  for (const mode of ['list', 'covers', 'cards', 'stats']) {
    await a.click(`#viewSeg [data-view="${mode}"]`);
    widths[mode] = await until(`[A] ${mode}`, () => a.eval(`document.querySelector('.library.mode-${mode}') && [document.getElementById('library').clientWidth, Math.round(document.querySelector('#viewSeg').getBoundingClientRect().right)]`));
  }
  check(widths.list[0] === 692 && ['covers', 'cards', 'stats'].every((m) => widths[m][0] > 1000), `[A] the widths: ${JSON.stringify(widths)}`);
  check(['covers', 'cards', 'stats'].every((m) => Math.abs(widths[m][1] - widths.list[1]) <= 8), `[A] the buttons stay where they are: ${JSON.stringify(widths)}`);
  log('33. a wide screen is used');

  // 34.
  await a.eval(seeding({ bookscan: [
    { id: 'was', v: 2, title: 'Gone Book', author: 'Go Tester', added: at, lists: {}, modified: at, editions: [{ id: 'e1', format: 'paper', isbn: '9780306406157', language: 'en', have: 'gone', added: at }], reads: [] },
    { id: 'may', v: 2, title: 'Spare Book', author: 'Go Tester', added: at, lists: {}, modified: at, editions: [{ id: 'e1', format: 'paper', isbn: '9780140328721', language: 'en', added: at, lists: { lent: { at, note: 'Jan' } } }], reads: [] },
  ] }));
  await a.eval(`localStorage.setItem('bookscan.scanTarget', '["library"]')`);
  await a.load(`${ORIGIN}/#/`);
  const scan = async (isbn, said) => {
    await a.click('#scanner button', 'Type ISBN');
    await until('[A] the ISBN field', () => a.eval(`!!document.querySelector('#sheet.open input[name="isbn"]')`));
    await a.type('#sheet input[name="isbn"]', isbn);
    await a.click('#sheet button', 'Look up');
    await until(`[A] the card says ${said}`, () => a.eval(`(document.getElementById('scanCard').textContent || '').includes(${JSON.stringify(said)})`));
  };
  const target = () => a.eval(`document.getElementById('scanTargetName').textContent`);
  await a.click('button', 'Add a book');
  await a.click('#sheet button', 'Type the ISBN');
  await until('[A] the ISBN field', () => a.eval(`!!document.querySelector('#sheet.open input[name="isbn"]')`));
  await a.type('#sheet input[name="isbn"]', '9780306406157');
  await a.click('#sheet button', 'Look up');
  await until('[A] the card says so', () => a.eval(`document.getElementById('scanCard').textContent.includes('Here again')`));
  const back = (await a.stored('was')).editions[0];
  check(!back.have && back.lists?.library, `[A] here again: ${JSON.stringify(back)}`);
  await a.click('#scanCard button', 'Undo');
  await until('[A] taken back', async () => (await a.stored('was')).editions[0].have === 'gone');
  await a.click('#scanTargetBtn');
  await a.click('#sheet .chip', 'Can go');
  check(await a.eval(`!document.querySelector('#sheet .list-picker .chip[aria-pressed="true"]')`), '[A] marking moves nothing by itself');
  await a.click('#sheet .sheet-done');
  await until('[A] the scanner says so', async () => (await target()) === 'Can go');
  await scan('9780140328721', 'Marked: Can go');
  const spare = (await a.stored('may')).editions[0];
  check(spare.have === 'go' && Object.keys(spare.lists).join() === 'lent' && spare.lists.lent.note === 'Jan', `[A] marked, where it is: ${JSON.stringify(spare)}`);
  await scan('9780140328721', 'Already marked: Can go');
  check((await a.eval(`localStorage.getItem('bookscan.scanTarget')`)) === '["library"]', '[A] the next book goes where it always did');
  await a.eval('history.back()');
  await until('[A] the scanner closed', () => a.eval(`document.getElementById('scanner').hidden`));
  await a.click('button', 'Add a book');
  await a.click('#sheet button', 'Type the ISBN');
  await until('[A] the scanner again', async () => (await target()) === 'Library');
  await a.load(`${ORIGIN}/#/?have=go`);
  log('34. copies were scanned back, and as can go');

  // 35.
  await a.eval(`URL.createObjectURL = (blob) => { blob.text().then((x) => { window.__file = x; }); return '#'; }; HTMLAnchorElement.prototype.click = function () {}`);
  const exportOf = async (scope, { lists = true } = {}) => {
    await a.eval('window.__file = null');
    await a.click('#settingsBtn');
    await a.click('#sheet button', 'As a file');
    await a.click('#sheet button', 'Export as JSON');
    await a.click('#sheet .check-line', scope);
    if (!lists) await a.click('#sheet .check-line', 'Say which lists');
    await a.click('#sheet button', 'Continue');
    await a.click('#sheet button', 'Save file');
    const text = await until('[A] the file', () => a.eval('window.__file'));
    for (let i = 0; i < 4 && await a.eval(`!!document.querySelector('#sheet.open')`); i++) { await a.key('Escape'); await new Promise((ok) => setTimeout(ok, 300)); }
    await closed('after the export');
    return JSON.parse(text);
  };
  const go = await exportOf('What is on screen now');
  check(go.map((b) => b.title).join() === 'Spare Book' && go[0].editions[0].lists[0].note === 'Jan', `[A] what is on screen: ${JSON.stringify(go)}`);
  const quiet = await exportOf('What is on screen now', { lists: false });
  check(quiet.length === 1 && !JSON.stringify(quiet).includes('Jan') && !JSON.stringify(quiet).includes('Lent'), `[A] without the lists: ${JSON.stringify(quiet)}`);
  check((await exportOf('The whole shelf')).length === BOOKS.length + 2, '[A] the whole shelf');
  log('35. what is on screen was exported');

  // 36.
  const job = (name, done, more = {}) => ({ name, done, ran: done, error: '', late: false, ...more });
  const jobs = (late) => JSON.stringify([job('booklog', at, late ? { late: true, error: 'the booklog did not answer' } : {}), job('covers', at, { late }), job('series', null)]);
  for (const late of [false, true]) {
    await a.eval(`localStorage.setItem('bookscan.syncUser', '"tester"'); localStorage.setItem('bookscan.serverJobs', ${JSON.stringify(jobs(late))})`);
    await a.load(`${ORIGIN}/#/`);
    await a.click('#settingsBtn');
    await a.see(late ? 'Not working on the server: Keeping in step with the booklog, Fetching covers' : 'About');
    if (!late) check(!(await a.text()).includes('Not working on the server'), '[A] nothing is said while all is well');
    await a.click('#sheet button', 'About');
    await until('[A] what the server does', () => a.eval(`!!document.querySelector('#sheet .server-jobs')`));
    await a.see('Nothing heard of it yet');
    check((await a.text()).includes('the booklog did not answer') === late && (await a.text()).includes('it may have stopped') === late, '[A] what is wrong is said');
    await a.key('Escape');
  }
  log('36. a job that stopped is said');

  for (const t of tabs) check(!t.errors.length, `[${t.name}] page errors: ${t.errors.join(' | ')}`);
  console.log('ok: and these stay right too');
  await finish();
} catch (err) {
  await finish(err);
}
