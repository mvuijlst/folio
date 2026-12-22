/*
 * Your year in books (docs/plans/year-wrapped-plan.md): what a year of reading says that you would not
 * notice yourself. Pure functions, no DOM: the app imports them, the tests do, and so does the
 * report that shows Michel what each year would get.
 *
 *   readsOf(books)              every dated read on the shelf, as plain facts
 *   findings(reads, year)       the year's cards, each with a score (0–1) for how surprising it is
 *   deck(cards)                 the ones worth showing, in the order to show them
 *   describe(card, lang)        a card's words, in Dutch or English
 *   timelineOf(reads, …)        a writer's, series' or book's reads as dots on the years (the pictures)
 *   shelfOf(reads, year)        the year's books as spines, and shelve() puts them on shelves
 *
 * The pictures (docs/plans/year-visuals-plan.md) are worked out here too, as plain numbers:
 * wrapcards.js only draws them.
 *
 * Each rule looks at all the reads, not only the year's: a year means more beside the others. A
 * rule gives nothing, or one card. A card is { kind, family, score, ...what its words need }.
 */
import { editionOf, mainEdition, readsOfBook } from './works.js';
import { bulkDays, loggedOn } from './journal.js';

export { bulkDays, loggedOn };

const DAY = 86400000;
const dayOf = (date) => Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10)) / DAY;
const clamp = (x) => Math.max(0, Math.min(1, x));
const tally = (items) => { const m = new Map(); for (const x of items) m.set(x, (m.get(x) || 0) + 1); return m; };
const top = (map) => [...map].sort((a, b) => b[1] - a[1])[0];
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** "11u 36m", "11h 36m", "11:36", "36 min" → minutes, or 0. */
export function minutesOf(text) {
  const clock = String(text || '').trim().match(/^(\d+):([0-5]\d)$/);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const m = String(text || '').trim().toLowerCase().match(/^(?:(\d+)\s*(?:u|h|uur|uren))?\s*(?:(\d+)\s*(?:m|min))?$/);
  return m && (m[1] || m[2]) ? Number(m[1] || 0) * 60 + Number(m[2] || 0) : 0;
}

/**
 * Every dated read of every book, oldest first: { book, key, title, writers, series, number,
 * date, day, year, rating, dnf, format, pages, minutes, language, original, published, tags,
 * categories, comic, words, added }. `published` is the year of the book's earliest edition,
 * left empty when the only editions are audiobooks (their date is the recording's, not the book's).
 * With `years`, also the reads that say only their year (date 'YYYY', counted at its start, `yearOnly`):
 * for what a year is enough for (Over the years), never for days (the year deck).
 */
export function readsOf(books, { years: byYear = false } = {}) {
  const out = [];
  for (const book of books || []) {
    if (!book || book.trashed) continue;
    const editions = (book.editions || []).filter(Boolean);
    const years = editions.filter((e) => e.format !== 'audiobook').map((e) => parseInt(String(e.date || ''), 10)).filter((y) => y > 1000);
    const published = years.length ? Math.min(...years) : null;
    const writers = String(book.author || '').split(',').map((s) => s.trim()).filter(Boolean);
    // Its reads (works.js readsView: as the server keeps them), each with its review, if any.
    for (const read of readsOfBook(book)) {
      const review = read.review || {};
      const yearOnly = byYear && /^\d{4}$/.test(read.date || '');
      if (!yearOnly && !/^\d{4}-\d\d-\d\d/.test(read.date || '')) continue;
      const e = editionOf(book, read.ed) || mainEdition(book) || {};
      const format = e.format || (e.duration && !e.pages ? 'audiobook' : '');
      const issues = Number(e.issues) > 1 ? Number(e.issues) : 1;
      out.push({
        book: book.id, key: `${book.id}|${read.id || read.date}`, title: book.title || '', writers,
        series: book.series || '', number: Number.isFinite(Number(book.seriesNumber)) && book.seriesNumber !== '' ? Number(book.seriesNumber) : null,
        date: read.date.slice(0, 10), day: dayOf(yearOnly ? `${read.date}-01-01` : read.date), year: Number(read.date.slice(0, 4)),
        ...(yearOnly && { yearOnly: true }),
        rating: review.rating != null && review.rating !== '' && Number.isFinite(Number(review.rating)) ? Number(review.rating) : null,
        dnf: read.state === 'abandoned', format, pages: format === 'audiobook' ? 0 : (Number(e.pages) || 0) * issues,
        minutes: format === 'audiobook' ? minutesOf(e.duration) : 0,
        language: e.language || '', original: book.originalLanguage || '', published,
        tags: book.tags || [], categories: book.categories || [], comic: (book.categories || []).includes('comic'),
        words: review.text != null ? String(review.text).split(/\s+/).filter(Boolean).length : Number(read.more?.words) || 0,
        added: String(book.added || '').slice(0, 10),
        // Its cover, for the cards: the read edition's, else the book's (addresses as stored; the app makes them whole).
        ...(({ cover = '', coverFull = '', thumb = '', coverRatio = null }) => ({ cover, large: coverFull, thumb, ratio: coverRatio }))(
          [e, mainEdition(book), ...editions].find((x) => x && (x.coverFull || x.cover || x.thumb)) || {}),
      });
    }
  }
  return out.sort((a, b) => a.day - b.day || a.title.localeCompare(b.title));
}

// bulkDays (the days on which so many reads were finished that they were logged in one go, or were
// comics: no rhythm is read from them) is journal.js's, where every feature that says when finds it.

/* ───────────────────────── The pictures ───────────────────────── */

/**
 * Reads as dots on the years: one row per { name, of(read) }, each year with a read up to `year`
 * and how many. `marks`: the years the sentence names, labelled under their dots.
 * → { from, to, marks, rows: [{ name, years: [[year, count]] }] }
 */
export function timelineOf(reads, rows, year, marks = [year]) {
  const out = rows.map(({ name, of }) => ({ name, years: [...tally(reads.filter((r) => r.year <= year && of(r)).map((r) => r.year))].sort((a, b) => a[0] - b[0]) }));
  const from = Math.min(year, ...out.flatMap((r) => r.years.map(([y]) => y)));
  return { from, to: year, marks: [...new Set(marks)].filter((y) => y >= from && y <= year), rows: out };
}

const doy = (date) => dayOf(date) - dayOf(`${date.slice(0, 4)}-01-01`);
const dateOf = (year, d) => new Date((dayOf(`${year}-01-01`) + d) * DAY).toISOString().slice(0, 10);
const middle = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/**
 * A year's reads as its share finished by each day: [[day of the year (0 = 1 January), share]],
 * one step for each day something was finished.
 */
export function curveOf(rs, year) {
  const days = rs.filter((r) => r.year === year).map((r) => doy(r.date)).sort((a, b) => a - b);
  const out = [];
  days.forEach((d, i) => { if (out.length && out.at(-1)[0] === d) out.at(-1)[1] = (i + 1) / days.length; else out.push([d, (i + 1) / days.length]); });
  return out;
}

/** The share finished by day `d` (curveOf). */
export const shareAt = (curve, d) => { let s = 0; for (const [x, v] of curve) { if (x > d) break; s = v; } return s; };

/** An audiobook's length in pages: about 9,000 words an hour, 300 to a page. */
export const PAGES_AN_HOUR = 30;

/**
 * The year's books as spines, in the order read (comics apart: they lie in a pile at the end).
 * Each spine: { key, title, units (pages, or hours as pages), tall (from the cover's shape),
 * audio, best (★ 9 or 10), month }. → { spines, comics }
 */
export function shelfOf(reads, year) {
  const done = reads.filter((r) => !r.dnf && r.year === year);
  const books = done.filter((r) => !r.comic);
  const units = (r) => r.pages || (r.minutes ? Math.round((r.minutes / 60) * PAGES_AN_HOUR) : 0);
  const known = books.map(units).filter(Boolean).sort((a, b) => a - b);
  const usual = known.length ? known[known.length >> 1] : 300;
  return {
    spines: books.map((r) => ({
      key: r.key, title: r.title, units: units(r) || usual,
      // A cover narrower than usual (0.66 wide to 1 high) is a taller book; within a narrow range.
      tall: r.ratio > 0 ? Math.max(0.88, Math.min(1.1, 0.66 / r.ratio)) : 1,
      audio: r.format === 'audiobook', best: r.rating != null && r.rating >= 9, month: Number(r.date.slice(5, 7)),
    })),
    comics: done.length - books.length,
  };
}

/**
 * Puts a shelf's spines on as few shelves as `width` × `height` holds them at their largest, the
 * shelves about equally full. A spine is `perPage` of its height thick for each page, and never
 * thinner than `thin`; the comics' pile comes last. → { height (of a spine at tall 1), width (of
 * the fullest shelf), rows: [{ base (y of the shelf), spines: [{ i, x, w, h }], months: [{ x, month }] }],
 * pile: { x, w, base } | null }
 */
export function shelve({ spines, comics }, width, height, { gap = 3, under = 44, above = 26, most = 360, perPage = 0.00032, thin = 10 } = {}) {
  const lay = (n, limit) => {
    const h = Math.min(most, (height / n - under - above) / 1.1);
    // Shelves as far apart as their books need, the lot in the middle of the room.
    const room = Math.min(height / n, h * 1.1 + under + above), offset = (height - n * room) / 2;
    const pileW = comics ? Math.max(90, Math.min(180, h * 0.55)) : 0;
    const rows = [];
    let row = null, x = 0, month = 0;
    const place = (w) => {
      if (!row || (x > 0 && x + w > limit)) { row = { base: offset + rows.length * room + room - under, spines: [], months: [] }; rows.push(row); x = 0; }
      const at = x;
      x += w + gap;
      return at;
    };
    spines.forEach((s, i) => {
      const w = Math.max(thin, s.units * perPage * h), at = place(w);
      if (s.month !== month) { row.months.push({ x: at, month: s.month }); month = s.month; }
      row.spines.push({ i, x: at, w, h: h * s.tall });
    });
    const pile = comics ? { x: place(pileW + gap * 4) + gap * 4, w: pileW, base: row.base } : null;
    // How wide the case is: its fullest shelf.
    const used = Math.max(0, ...rows.map((r) => Math.max(0, ...r.spines.map((s) => s.x + s.w)))) || 0;
    return { height: h, rows, pile, width: Math.max(used, pile ? pile.x + pile.w : 0) };
  };
  for (let n = 1; ; n++) {
    const full = lay(n, width);
    // Fits, or as small as sense allows (a spine of 40 pixels can still be seen).
    if (full.rows.length > n && full.height >= 40) continue;
    if (n === 1 || full.rows.length > n) return full;
    // As many shelves, but the shortest line that still fits on them: the last shelf not left nearly empty.
    let lo = 0, hi = width;
    while (hi - lo > 4) { const mid = (lo + hi) / 2; if (lay(n, mid).rows.length <= n) hi = mid; else lo = mid; }
    return lay(n, hi);
  }
}

/* ───────────────────────── The rules ───────────────────────── */

// A group is what one decision to read made: a series, or one book on its own. A thread of six
// books that are one series is not a thread.
const groupOf = (r) => r.series || `#${r.book}`;
// A writer or a series: what "coming back to" means.
const threadsOf = (r) => [r.series && `s:${r.series}`, ...r.writers.map((w) => `w:${w}`)].filter(Boolean);
const nameOfThread = (id) => id.slice(2);

const STOP = new Set(('the a an of and in on to for with from at by is it its as or be this that these those de het een van en in op met '
  + 'voor uit aan bij door over naar is als of die dat dit book books boek boeken volume deel part tome vol series reeks '
  + 'chronicles saga trilogy collection complete edition novel story stories tales tale new one two three').split(' '));
const wordsOf = (text) => (String(text || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/\p{L}{4,}/gu) || []).filter((w) => !STOP.has(w));

/** What a read is about, for threads: its tags, and the words of its title and its series' name. */
function themesOf(r) {
  return new Set([...r.tags.map((t) => `tag:${t}`), ...wordsOf(r.title).map((w) => `word:${w}`), ...wordsOf(r.series).map((w) => `word:${w}`)]);
}

const RULES = {
  /** 1. A series or writer picked up again on the day it was left, years later. */
  toTheDay({ year, done, before }) {
    let best = null;
    for (const id of new Set(done.flatMap(threadsOf))) {
      const first = done.find((r) => threadsOf(r).includes(id));
      const last = before.filter((r) => threadsOf(r).includes(id)).pop();
      if (!last || first.year - last.year < 3) continue;
      const off = Math.abs(dayOf(`2000${first.date.slice(4)}`) - dayOf(`2000${last.date.slice(4)}`));
      if (off > 3) continue;
      const years = first.year - last.year;
      const score = clamp(0.75 + (off === 0 ? 0.2 : 0) + Math.min(years, 20) / 200);
      if (!best || score > best.score || (score === best.score && id.startsWith('s:'))) {
        best = { kind: 'toTheDay', family: 'time', score, thread: nameOfThread(id), series: id.startsWith('s:'), years, off, left: last.date, back: first.date, leftTitle: last.title, leftNumber: last.number, backTitle: first.title, books: done.filter((r) => threadsOf(r).includes(id)).map((r) => r.key),
          timeline: timelineOf([...before, ...done], [{ name: nameOfThread(id), of: (r) => threadsOf(r).includes(id) }], year, [last.year, year]) };
      }
    }
    return best;
  },

  /** 2. The longest wait: between two reads of one book, or before a writer came back. */
  longWait({ year, done, before }) {
    let best = null;
    for (const r of done) {
      const prev = before.filter((x) => x.book === r.book).pop();
      if (prev) {
        const years = (r.day - prev.day) / 365.25;
        if (years >= 8 && (!best || years > best.years)) best = { kind: 'longWait', family: 'time', what: 'reread', years, title: r.title, then: prev.date, now: r.date, books: [r.key] };
      }
    }
    for (const w of new Set(done.flatMap((r) => r.writers))) {
      const prev = before.filter((x) => x.writers.includes(w)).pop();
      const now = done.find((x) => x.writers.includes(w));
      if (!prev || before.some((x) => x.book === now.book)) continue;   // a reread is said above
      const years = (now.day - prev.day) / 365.25;
      if (years >= 8 && (!best || years > best.years + 3)) best = { kind: 'longWait', family: 'time', what: 'writer', years, writer: w, title: now.title, then: prev.date, now: now.date, books: [now.key] };
    }
    if (!best) return null;
    // Its picture: the book's reads, or the writer's, on the years, with the two the sentence names.
    // A reread also shows its writer's years, when there are a few: the book among the rest of them.
    const read = done.find((x) => x.key === best.books[0]);
    const writer = read.writers[0];
    const rows = best.what === 'reread'
      ? [{ name: best.title, of: (r) => r.book === read.book },
        ...(writer && new Set([...before, ...done].filter((r) => r.writers.includes(writer)).map((r) => r.year)).size >= 3 ? [{ name: writer, of: (r) => r.writers.includes(writer) }] : [])]
      : [{ name: best.writer, of: (r) => r.writers.includes(best.writer) }];
    const timeline = timelineOf([...before, ...done], rows, year, [Number(best.then.slice(0, 4)), Number(best.now.slice(0, 4))]);
    return { ...best, score: clamp(0.45 + best.years / 40), timeline };
  },

  // 3. (Waited on the shelf) and 11. (Read out of order) are left out, Michel's choice (2026-12-05).

  /** 4 and 5. Several books of one series or writer read close together; the ratings falling all the way. */
  binge({ done, bulk }) {
    let best = null;
    const days = done.filter((r) => !loggedOn(r, bulk));
    for (const id of new Set(days.flatMap(threadsOf))) {
      const run = days.filter((r) => threadsOf(r).includes(id));
      // The longest stretch with no more than 10 days between one book and the next.
      let from = 0;
      for (let i = 1; i <= run.length; i++) {
        if (i < run.length && run[i].day - run[i - 1].day <= 10) continue;
        const part = run.slice(from, i);
        from = i;
        // At least three books on three different days: three comics logged one evening are no binge.
        if (part.length < 3 || new Set(part.map((r) => r.date)).size < 3) continue;
        const span = part.at(-1).day - part[0].day + 1;
        const rated = part.map((r) => r.rating);
        const sliding = part.length >= 4 && rated.every((x) => x != null) && rated.every((x, k) => k === 0 || x <= rated[k - 1]) && rated[0] - rated.at(-1) >= 3;
        const score = clamp(0.35 + part.length / 15 + Math.min(1, part.length / span) * 0.25 + (sliding ? 0.25 : 0));
        if (!best || score > best.score || (score === best.score && id.startsWith('s:'))) {
          best = { kind: sliding ? 'slide' : 'binge', family: 'pace', score, thread: nameOfThread(id), series: id.startsWith('s:'), comic: part.every((r) => r.comic), count: part.length, span, from: part[0].date, to: part.at(-1).date, ratings: rated, books: part.map((r) => r.key) };
        }
      }
    }
    return best;
  },

  /**
   * 6 and 7, and the curve (year-visuals plan): the year's pace against the other years. The
   * strongest of: ahead or behind (the day this year's share of its books is furthest from the
   * usual), a sprint (six weeks holding much of the year), a silence (the longest stretch with
   * nothing finished, against the usual longest). Books only, and never from bulk days. Silent
   * until December of the year: before that the year's share of itself means nothing.
   */
  rhythm({ year, done, bulk, byYear, today }) {
    if (today < `${year}-12-01`) return null;
    const rs = done.filter((r) => !loggedOn(r, bulk));
    // A year logged only in part (all its reads in a few months) has no pace to speak of.
    if (rs.length < 12 || new Set(rs.map((r) => r.date.slice(5, 7))).size < 6) return null;
    const line = curveOf(rs, year);
    const others = [...byYear].filter(([y]) => y !== year).map(([y, all]) => [y, all.filter((r) => !loggedOn(r, bulk))])
      .filter(([, xs]) => xs.length >= 15 && new Set(xs.map((r) => r.date.slice(5, 7))).size >= 6).map(([y, xs]) => curveOf(xs, y));
    const ways = [];
    // Ahead or behind: from 30 January to 31 October, against the middle of the other years, and
    // only on a day no other year was as far ahead (or behind): his years are all lumpy, so being
    // off the middle alone says little.
    if (others.length >= 5) {
      let best = null;
      for (let d = 29; d <= 303; d++) {
        const share = shareAt(line, d), theirs = others.map((o) => shareAt(o, d)), usual = middle(theirs);
        const most = share > usual ? share > Math.max(...theirs) : share < Math.min(...theirs);
        if (most && (!best || Math.abs(share - usual) > Math.abs(best.share - best.usual))) best = { d, share, usual };
      }
      const diff = best ? best.share - best.usual : 0;
      if (Math.abs(diff) >= 0.25) ways.push({ way: diff > 0 ? 'ahead' : 'behind', score: clamp(0.35 + Math.abs(diff)), date: dateOf(year, best.d), share: best.share, usual: best.usual, mark: { day: best.d } });
    }
    // A sprint: six weeks holding a large part of the year.
    {
      let best = null;
      for (const r of rs) {
        const six = rs.filter((x) => x.day >= r.day && x.day < r.day + 42);
        if (!best || six.length > best.count) best = { count: six.length, from: r.date, to: six.at(-1).date };
      }
      const share = best.count / rs.length;
      if (share >= 0.35) ways.push({ way: 'burst', score: clamp(0.25 + share * 0.7), ...best, of: rs.length, mark: { from: doy(best.from), to: doy(best.to) } });
    }
    // A silence: the longest stretch with nothing finished, when it stands out.
    {
      const gapOf = (xs) => { let g = null; for (let i = 1; i < xs.length; i++) { const d = xs[i].day - xs[i - 1].day; if (!g || d > g.days) g = { days: d, after: xs[i - 1], until: xs[i] }; } return g; };
      const gap = gapOf(rs);
      const usual = [...byYear].filter(([y, xs]) => y !== year && xs.length >= 8).map(([, xs]) => gapOf(xs.filter((r) => !loggedOn(r, bulk)))?.days).filter(Boolean).sort((a, b) => a - b);
      const median = usual.length ? usual[usual.length >> 1] : gap?.days;
      if (gap && gap.days >= 45 && gap.days >= median * 1.3) {
        ways.push({ way: 'silence', score: clamp(0.4 + (gap.days / median - 1) / 4), days: gap.days, after: gap.after.title, afterDate: gap.after.date, until: gap.until.title, untilDate: gap.until.date, mark: { from: doy(gap.after.date), to: doy(gap.until.date) } });
      }
    }
    if (!ways.length) return null;
    ways.sort((a, b) => b.score - a.score);
    // A year that was all three at once is the more striking.
    return { kind: 'rhythm', family: 'pace', ...ways[0], score: clamp(ways[0].score + 0.05 * (ways.length - 1)), also: ways.slice(1).map((w) => w.way), books: [],
      curve: { year, line, others } };
  },

  /** 8. The weekday books were finished on, when it is far ahead. (A date is when the read was logged.) */
  weekday({ done, bulk }) {
    const rs = done.filter((r) => !loggedOn(r, bulk));
    if (rs.length < 20) return null;
    const [day, n] = top(tally(rs.map((r) => new Date(r.day * DAY).getUTCDay())));
    return n >= (rs.length / 7) * 2 ? { kind: 'weekday', family: 'pace', score: clamp(0.2 + n / rs.length), weekday: day, count: n, of: rs.length } : null;
  },

  /** 9. A subject that runs through many separate books of the year. */
  thread({ done }) {
    const books = [...new Map(done.map((r) => [r.book, r])).values()];
    if (books.length < 8) return null;
    const by = new Map();
    for (const r of books) for (const t of themesOf(r)) (by.get(t) || by.set(t, []).get(t)).push(r);
    let best = null;
    for (const [theme, rs] of by) {
      const groups = new Set(rs.map(groupOf)).size;
      if (groups < 4 || rs.length / books.length < 0.15) continue;
      const score = clamp(0.3 + rs.length / books.length + groups / 25);
      if (!best || score > best.score) best = { kind: 'thread', family: 'thread', score, theme: theme.replace(/^\w+:/, ''), by: theme.split(':')[0], count: rs.length, of: books.length, groups, books: rs.map((r) => r.key) };
    }
    if (best) {
      // Read close together: the most separate books (not one series) of the thread within three weeks.
      const rs = best.books.map((k) => done.find((r) => r.key === k));
      let close = 1;
      for (const r of rs) close = Math.max(close, new Set(rs.filter((x) => x.day >= r.day && x.day < r.day + 21).map(groupOf)).size);
      best.close = close;
    }
    return best;
  },

  /** 10. What the year's lowest-rated books have in common. */
  lowest({ done }) {
    const rated = done.filter((r) => r.rating != null);
    if (rated.length < 8) return null;
    const low = Math.min(...rated.map((r) => r.rating));
    let worst = rated.filter((r) => r.rating === low);
    if (worst.length < 2) worst = rated.slice().sort((a, b) => a.rating - b.rating).slice(0, 2);
    if (worst.at(-1).rating > 5 || new Set(worst.map(groupOf)).size < 2) return null;
    const shared = [...worst.map(themesOf).reduce((a, b) => new Set([...a].filter((x) => b.has(x))))];
    const writer = worst.every((r) => r.writers.some((w) => worst[0].writers.includes(w))) && worst[0].writers[0];
    const category = worst.map((r) => r.categories).reduce((a, b) => a.filter((c) => b.includes(c)))[0];
    // A theme that runs through the year (rule 9) says most; a category says least.
    const thread = RULES.thread({ done });
    const theme = thread && shared.includes(`${thread.by}:${thread.theme}`) ? thread.theme : shared[0]?.replace(/^\w+:/, '');
    if (!theme && !writer && !category) return null;
    return { kind: 'lowest', family: 'thread', score: theme ? (thread?.theme === theme ? 0.85 : 0.65) : writer ? 0.6 : 0.4,
      rating: low, theme: theme || null, writer: !theme && writer || null, category: !theme && !writer ? category : null,
      titles: worst.map((r) => r.title), books: worst.map((r) => r.key) };
  },

  /** 12. How the year was read: on paper, as e-books, listened to; against the years before. */
  formats({ year, done, byYear }) {
    if (done.length < 8) return null;
    const paper = (rs) => rs.filter((r) => r.format && r.format !== 'ebook' && r.format !== 'audiobook').length;
    const counts = tally(done.map((r) => r.format || 'paper'));
    if (paper(done) === 0) {
      let streak = 1;
      for (let y = year - 1; byYear.get(y)?.length && paper(byYear.get(y)) === 0; y--) streak++;
      const before = [...byYear].filter(([y]) => y < year).some(([, rs]) => paper(rs) > 0);
      if (before) return { kind: 'noPaper', family: 'years', score: clamp(0.6 + streak * 0.08), streak, ebook: counts.get('ebook') || 0, audio: counts.get('audiobook') || 0, of: done.length };
    }
    const share = (rs) => rs.filter((r) => r.format === 'audiobook').length / rs.length;
    const others = [...byYear].filter(([y, rs]) => y !== year && rs.length >= 8).map(([, rs]) => share(rs));
    const now = share(done);
    if (others.length && now >= 0.3 && now > Math.max(...others)) return { kind: 'mostListened', family: 'years', score: 0.6, share: now, audio: counts.get('audiobook') || 0, of: done.length };
    return null;
  },

  /** 13. The kindest or the hardest year of all; anything in between says nothing (Michel, 2026-12-05). */
  kinder({ year, done, byYear }) {
    const avg = (rs) => mean(rs.map((r) => r.rating).filter((x) => x != null));
    const rated = (rs) => rs.filter((r) => r.rating != null).length >= 10;
    if (!rated(done)) return null;
    const years = [...byYear].filter(([y, rs]) => y !== year && rated(rs)).map(([y, rs]) => [y, avg(rs)]);
    if (years.length < 3) return null;
    const now = avg(done);
    const higher = years.filter(([, a]) => a >= now);
    const lower = years.filter(([, a]) => a <= now);
    if (!higher.length) return { kind: 'kinder', family: 'years', score: 0.6, average: now, way: 'kindest', years: years.length + 1 };
    if (!lower.length) return { kind: 'kinder', family: 'years', score: 0.6, average: now, way: 'hardest', years: years.length + 1 };
    return null;
  },

  /** 14. Writers read for the first time, when unusually many or few. */
  newVoices({ year, done, before, byYear, all }) {
    const fresh = (rs, earlier) => { const known = new Set(earlier.flatMap((r) => r.writers)); return new Set(rs.flatMap((r) => r.writers).filter((w) => !known.has(w))); };
    const now = fresh(done, before);
    const writers = new Set(done.flatMap((r) => r.writers)).size;
    if (writers < 6) return null;
    const share = now.size / writers;
    const others = [...byYear].filter(([y, rs]) => y < year && rs.length >= 8).map(([y, rs]) => { const w = new Set(rs.flatMap((r) => r.writers)).size; return fresh(rs, all.filter((r) => r.year < y)).size / w; });
    if (others.length < 3) return null;
    const most = share > Math.max(...others), fewest = share < Math.min(...others);
    return most || fewest ? { kind: 'newVoices', family: 'years', score: 0.55, way: most ? 'most' : 'fewest', count: now.size, writers, share } : null;
  },

  /** 15. The year's languages, when they differ from the usual. */
  languages({ year, done, byYear }) {
    // Only reads whose edition has a language count, and only a year where most have one: a gap in
    // the data must not look like a change in reading.
    const known = (rs) => rs.filter((r) => r.language);
    const enough = (rs) => rs.length >= 8 && known(rs).length >= rs.length * 0.8;
    if (!enough(done)) return null;
    const [lang, n] = top(tally(known(done).map((r) => r.language))) || [];
    if (!lang) return null;
    const share = n / known(done).length;
    const others = [...byYear].filter(([y, rs]) => y !== year && enough(rs)).map(([, rs]) => known(rs).filter((r) => r.language === lang).length / known(rs).length);
    if (!others.length) return null;
    const usual = mean(others);
    const translated = done.filter((r) => r.original && r.language && r.original !== r.language);
    if (Math.abs(share - usual) < 0.2) return null;
    return { kind: 'languages', family: 'years', score: clamp(0.35 + Math.abs(share - usual)), language: lang, count: n, of: known(done).length, usual, translated: translated.length };
  },

  /** 16. Books of their year, and the oldest. */
  ofItsTime({ year, done }) {
    const books = [...new Map(done.map((r) => [r.book, r])).values()];
    const fresh = books.filter((r) => r.published === year);
    const known = books.filter((r) => r.published);
    const oldest = known.slice().sort((a, b) => a.published - b.published)[0];
    const bestRating = Math.max(...done.map((r) => r.rating ?? -1));
    const bestFresh = fresh.find((r) => r.rating === bestRating && bestRating >= 9);
    if (fresh.length >= 4 || bestFresh) {
      return { kind: 'ofItsTime', family: 'books', score: clamp(0.3 + fresh.length / 20 + (bestFresh ? 0.15 : 0)), count: fresh.length, of: books.length, best: bestFresh?.title || null, bestRating: bestFresh ? bestRating : null, books: fresh.map((r) => r.key) };
    }
    if (oldest && year - oldest.published >= 60) return { kind: 'oldest', family: 'books', score: clamp(0.35 + (year - oldest.published) / 300), title: oldest.title, published: oldest.published, books: [oldest.key] };
    return null;
  },

  /** 17. The longest book, when it was a let-down or the best. */
  longest({ done }) {
    const paged = done.filter((r) => r.pages > 0 && !r.comic);
    if (paged.length < 6) return null;
    const long = paged.slice().sort((a, b) => b.pages - a.pages)[0];
    if (long.rating == null) return null;
    const ratings = done.map((r) => r.rating).filter((x) => x != null);
    const avg = mean(ratings);
    const way = long.rating <= avg - 2 ? 'letDown' : long.rating >= Math.max(...ratings) ? 'best' : null;
    return way ? { kind: 'longest', family: 'books', score: way === 'letDown' ? 0.55 : 0.5, way, title: long.title, pages: long.pages, rating: long.rating, average: avg, books: [long.key] } : null;
  },

  /** 18. Where the listening went: one series or writer that took most of the hours. */
  hours({ done }) {
    const heard = done.filter((r) => r.minutes > 0);
    const total = heard.reduce((s, r) => s + r.minutes, 0);
    if (total < 20 * 60) return null;
    // The series, when one holds half the hours on its own (Malazan, not all of Erikson); else the writer.
    const most = (prefix) => {
      let b = null;
      for (const id of new Set(heard.flatMap(threadsOf).filter((x) => x.startsWith(prefix)))) {
        const minutes = heard.filter((r) => threadsOf(r).includes(id)).reduce((s, r) => s + r.minutes, 0);
        if (!b || minutes > b.minutes) b = { id, minutes };
      }
      return b;
    };
    const series = most('s:');
    const best = series && series.minutes / total >= 0.5 ? series : most('w:');
    const share = best.minutes / total;
    return share >= 0.5 ? { kind: 'hours', family: 'books', score: clamp(0.3 + share * 0.6), thread: nameOfThread(best.id), series: best.id.startsWith('s:'), minutes: best.minutes, total, share,
      books: heard.filter((r) => threadsOf(r).includes(best.id)).map((r) => r.key) } : null;
  },

  /** 19. What was written about the year's books. */
  wrote({ year, done, byYear }) {
    const words = done.reduce((s, r) => s + r.words, 0);
    if (words < 2000) return null;
    const most = done.slice().sort((a, b) => b.words - a.words)[0];
    const others = [...byYear].filter(([y]) => y !== year).map(([, rs]) => rs.reduce((s, r) => s + r.words, 0)).filter((w) => w > 0);
    const rank = others.filter((w) => w > words).length + 1;
    return { kind: 'wrote', family: 'books', score: clamp(0.3 + words / 40000 + (rank === 1 ? 0.2 : 0)), words, most: most.title, mostWords: most.words, rank, years: others.length + 1, books: [most.key] };
  },

  /** Year visuals: the year's writers you had read ten years or more before, each as a row of dots. */
  oldFriends({ year, done, before }) {
    const firsts = new Map();
    for (const r of before) for (const w of r.writers) if (!firsts.has(w)) firsts.set(w, r.year);
    const old = [...new Set(done.flatMap((r) => r.writers))].filter((w) => firsts.get(w) <= year - 10)
      .sort((a, b) => firsts.get(a) - firsts.get(b) || a.localeCompare(b));
    if (old.length < 3) return null;
    const since = firsts.get(old[0]);
    const shown = old.slice(0, 7);
    return { kind: 'oldFriends', family: 'time', score: clamp(0.35 + old.length / 25 + (year - since) / 200), count: old.length, first: old[0], since, before: year - 9, writers: old, books: [],
      timeline: timelineOf([...before, ...done], shown.map((w) => ({ name: w, of: (r) => r.writers.includes(w) })), year, [year]) };
  },

  /**
   * Year visuals: the year's ratings, one point a book, against his own average. The strongest of:
   * a run of books at 8 or more (or 6 or less) as long as any year's, a jump of 7 points from one
   * book to the next, or a second half a point better or worse than the first.
   */
  ratings({ year, done, bulk, byYear }) {
    const rated = (rs) => rs.filter((r) => r.rating != null && !loggedOn(r, bulk));
    const rs = rated(done);
    if (rs.length < 12) return null;
    const all = [...byYear.values()].flatMap(rated);
    const average = mean(all.map((r) => r.rating));
    const runOf = (xs, good) => { let best = null, from = 0; xs.forEach((r, i) => { if (good(r.rating)) { if (i === 0 || !good(xs[i - 1].rating)) from = i; if (!best || i - from + 1 > best.n) best = { n: i - from + 1, from, to: i }; } }); return best; };
    const ways = [];
    for (const [way, good] of [['goodRun', (x) => x >= 8], ['badRun', (x) => x <= 6]]) {
      const run = runOf(rs, good);
      if (!run || run.n < 8) continue;
      const part = rs.slice(run.from, run.to + 1);
      if (way === 'badRun' && new Set(part.map(groupOf)).size < 3) continue;   // one series going down is a slide
      const theirs = [...byYear].filter(([y]) => y !== year).map(([, xs]) => runOf(rated(xs), good)?.n || 0);
      const record = run.n > Math.max(0, ...theirs);
      if (run.n < Math.max(0, ...theirs) - 1) continue;
      ways.push({ way, score: clamp(0.5 + (run.n - 8) / 20 + (record ? 0.1 : 0)), count: run.n, record, from: part[0].date, to: part.at(-1).date, mark: { from: run.from, to: run.to }, books: [part[0].key, part.at(-1).key] });
    }
    let jump = null;
    for (let i = 1; i < rs.length; i++) { const d = rs[i].rating - rs[i - 1].rating; if (Math.abs(d) >= 7 && (!jump || Math.abs(d) > Math.abs(jump.d))) jump = { d, i }; }
    // Seven points apart happens most years; eight or nine is a card.
    if (jump) ways.push({ way: 'jump', score: clamp(0.45 + (Math.abs(jump.d) - 7) / 10), before: rs[jump.i - 1].title, after: rs[jump.i].title, from: rs[jump.i - 1].rating, to: rs[jump.i].rating, mark: { at: [jump.i - 1, jump.i] }, books: [rs[jump.i - 1].key, rs[jump.i].key] });
    const first = rs.filter((r) => r.date < `${year}-07-01`), second = rs.filter((r) => r.date >= `${year}-07-01`);
    if (first.length >= 8 && second.length >= 8 && Math.abs(mean(second.map((r) => r.rating)) - mean(first.map((r) => r.rating))) >= 1) {
      const a = mean(first.map((r) => r.rating)), b = mean(second.map((r) => r.rating));
      ways.push({ way: 'turn', score: clamp(0.45 + Math.abs(b - a) / 5), first: a, second: b, mark: { halves: [a, b] }, books: [] });
    }
    if (!ways.length) return null;
    ways.sort((a, b) => b.score - a.score);
    return { kind: 'ratings', family: 'years', ...ways[0], also: ways.slice(1).map((w) => w.way), average,
      points: rs.map((r) => [doy(r.date), r.rating]) };
  },
};

/** The cards a year could have, best first. `reads`: readsOf(all books). */
// Comics are counted apart (Michel, 2026-12-05): a year of 140 comics would make every other year
// look thin, and a share or a sprint of comics says little. Only these rules, about time and
// series rather than amounts, look at comics as well as books.
const WITH_COMICS = new Set(['toTheDay', 'longWait', 'binge', 'hours', 'wrote']);

/** What a year holds, comics apart: { books, comics, pages, minutes } (pages of the books). */
export function summary(reads, year) {
  const done = reads.filter((r) => !r.dnf && r.year === year);
  const books = new Set(done.filter((r) => !r.comic).map((r) => r.key)).size;
  return { books, comics: done.length - books, pages: done.filter((r) => !r.comic).reduce((s, r) => s + r.pages, 0), minutes: done.reduce((s, r) => s + r.minutes, 0) };
}

function contextOf(reads, year, bulk, today) {
  const all = reads.filter((r) => !r.dnf);
  const done = all.filter((r) => r.year === year);
  const byYear = new Map();
  for (const r of all) (byYear.get(r.year) || byYear.set(r.year, []).get(r.year)).push(r);
  const before = all.filter((r) => r.year < year);
  const others = [...byYear].filter(([y, rs]) => y !== year && rs.length >= 8).map(([, rs]) => rs.filter((r) => !loggedOn(r, bulk)));
  return { year, all, done, before, byYear, bulk, others, today };
}

/** The cards a year could have, best first. `reads`: readsOf(all books); `today` (YYYY-MM-DD) for a year not yet over. */
export function findings(reads, year, { today = new Date().toISOString().slice(0, 10) } = {}) {
  const bulk = bulkDays(reads);
  const everything = contextOf(reads, year, bulk, today);
  if (!everything.done.length) return [];
  const books = contextOf(reads.filter((r) => !r.comic), year, bulk, today);
  const cards = [];
  for (const [name, rule] of Object.entries(RULES)) {
    try {
      const context = WITH_COMICS.has(name) ? everything : books;
      if (!context.done.length) continue;
      const card = rule(context);
      if (card) cards.push({ rule: name, ...card });
    } catch (err) {
      // One rule that trips on odd data must not take the year with it.
      cards.push({ rule: name, kind: 'error', family: 'error', score: 0, error: String(err?.message || err) });
    }
  }
  // Two cards about the same books or writer: one says it. Ups and downs are not told beside a
  // slide of the same books; old friends leave out the writer a long wait is about.
  const slide = cards.find((c) => c.kind === 'slide'), wait = cards.find((c) => c.kind === 'longWait' && c.what === 'writer');
  const out = cards.filter((c) => !(c.kind === 'ratings' && slide && c.books.some((k) => slide.books.includes(k))));
  const friends = out.findIndex((c) => c.kind === 'oldFriends');
  if (friends >= 0 && wait && out[friends].writers.includes(wait.writer)) {
    const writers = out[friends].writers.filter((w) => w !== wait.writer);
    if (writers.length < 3) out.splice(friends, 1);
    else {
      const f = out[friends];
      out[friends] = { ...f, writers, count: writers.length, first: writers[0], since: f.timeline.rows.find((r) => r.name === writers[0])?.years[0]?.[0] ?? f.since,
        timeline: { ...f.timeline, rows: f.timeline.rows.filter((r) => r.name !== wait.writer) } };
    }
  }
  return out.filter((c) => c.kind !== 'error' || c.error).sort((a, b) => b.score - a.score);
}

/** The cards to show: those above `floor`, at most `most`, strongest first but never two of one family in a row. */
export function deck(cards, { floor = 0.5, most = 10 } = {}) {
  const left = cards.filter((c) => c.kind !== 'error' && c.score >= floor).sort((a, b) => b.score - a.score);
  const out = [];
  // The strongest card that is not of the family just shown; only when none is left, one that is.
  while (left.length && out.length < most) {
    const i = left.findIndex((c) => c.family !== out.at(-1)?.family);
    if (i < 0 && out.length) break;
    out.push(...left.splice(i < 0 ? 0 : i, 1));
  }
  return out;
}

/** Which of `rs` are the best: rated 9 or 10, else 8 and up; at most `most`, best first, then in the order read. */
export function bestOf(rs, most = 6) {
  for (const floor of [9, 8]) {
    const best = rs.filter((r) => r.rating != null && r.rating >= floor);
    if (best.length) return best.map((r, i) => [r, i]).sort(([a, i], [b, j]) => b.rating - a.rating || i - j).slice(0, most).map(([r]) => r);
  }
  return [];
}

/**
 * The deck for a year, in the order shown: the year opening it, the findings (deck), the best
 * books, and the whole year as one picture to close. → [{ kind: 'open' | 'finding' | 'best' |
 * 'close', … }], empty for a year with nothing finished. Reads are named by `key` (readsOf).
 */
/** The latest year worth a deck: with five books finished or more (in January that is last year), or else the latest with any; null without one. */
export function latestYear(reads) {
  const books = new Map();
  for (const r of reads) if (!r.dnf && !r.yearOnly) books.set(r.year, (books.get(r.year) || new Set()).add(r.book));
  const years = [...books.keys()].sort((a, b) => b - a);
  return years.find((year) => books.get(year).size >= 5) ?? years[0] ?? null;
}

export function slides(reads, year, options) {
  const done = reads.filter((r) => !r.dnf && r.year === year);
  if (!done.length) return [];
  const seen = new Set();
  const once = done.filter((r) => !seen.has(r.book) && seen.add(r.book));
  const books = once.filter((r) => !r.comic);
  const [writer, times] = top(tally(books.flatMap((r) => r.writers.slice(0, 1)))) || [];
  const best = bestOf(books);
  const s = summary(reads, year);
  const cards = deck(findings(reads, year, options));
  // Where the lowest ratings meet in the year's thread, the thread is told first.
  const thread = cards.findIndex((c) => c.kind === 'thread'), lowest = cards.findIndex((c) => c.kind === 'lowest');
  if (thread >= 0 && lowest >= 0 && lowest < thread && cards[lowest].theme === cards[thread].theme) cards.splice(thread + 1, 0, ...cards.splice(lowest, 1));
  return [
    { kind: 'open', year, ...s, writer: times > 1 ? writer : null, times: times > 1 ? times : 0, covers: once.map((r) => r.key) },
    ...cards.map((card) => ({ kind: 'finding', year, card })),
    best.length && { kind: 'best', year, books: best.map((r) => r.key) },
    { kind: 'close', year, ...s, best: best.map((r) => r.key), rest: once.filter((r) => !best.includes(r)).map((r) => r.key), shelf: shelfOf(reads, year) },
  ].filter(Boolean);
}

/* ───────────────────────── Words ───────────────────────── */

const MONTHS = {
  nl: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
// Under the shelves of the close.
const rateWords = (c, lang, how) => describe({ ...c, kind: 'ratingsWords' }, lang, how);
const SHORT_MONTHS = {
  nl: ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
const WEEKDAYS = { nl: ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'], en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] };
const LANGS = { nl: { en: 'het Engels', nl: 'het Nederlands', fr: 'het Frans', de: 'het Duits' }, en: { en: 'English', nl: 'Dutch', fr: 'French', de: 'German' } };
const day = (date, lang, withYear = true) => `${Number(date.slice(8, 10))} ${MONTHS[lang][Number(date.slice(5, 7)) - 1]}${withYear ? ` ${date.slice(0, 4)}` : ''}`;
const NUMBERS = { nl: new Intl.NumberFormat('nl-BE'), en: new Intl.NumberFormat('en-GB') };
const num = (n, lang) => NUMBERS[lang === 'nl' ? 'nl' : 'en'].format(Math.round(n));
const pct = (x) => `${Math.round(x * 100)}%`;
const yrs = (y, lang) => { const whole = Math.floor(y + 0.25), half = y - Math.floor(y) >= 0.25 && y - Math.floor(y) < 0.75; return lang === 'nl' ? `${Math.floor(y)}${half ? '½' : ''} jaar` : `${half ? `${Math.floor(y)}½` : whole} years`; };

/**
 * A card's words: { kicker, big, text } (`big` the line set large, `text` a sentence or two).
 * `guest`: read by a visitor of the public library, who is not the one who read these books.
 */
export function describe(c, lang = 'nl', { guest = false } = {}) {
  const nl = lang === 'nl';
  // In Dutch and English to the reader; where that says "you", the same to a visitor.
  const S = (a, b, c = a, d = b) => (guest ? (nl ? c : d) : nl ? a : b);
  switch (c.kind) {
    case 'toTheDay': return {
      kicker: S('Terug', 'Back'), big: c.off === 0 ? S(`${c.years} jaar later, op de dag`, `${c.years} years later, to the day`) : S(`${c.years} jaar later`, `${c.years} years later`),
      text: S(`Op ${day(c.left, lang)} legde je ${c.thread} weg${c.leftNumber != null ? `, na deel ${c.leftNumber}` : ''}. Op ${day(c.back, lang)} was je terug, met ${c.backTitle}.`,
        `On ${day(c.left, lang)} you put ${c.thread} down${c.leftNumber != null ? `, after book ${c.leftNumber}` : ''}. On ${day(c.back, lang)} you were back, with ${c.backTitle}.`,
          `Op ${day(c.left, lang)} werd ${c.thread} weggelegd${c.leftNumber != null ? `, na deel ${c.leftNumber}` : ''}. Op ${day(c.back, lang)} ging het verder, met ${c.backTitle}.`,
          `On ${day(c.left, lang)} ${c.thread} was put down${c.leftNumber != null ? `, after book ${c.leftNumber}` : ''}. On ${day(c.back, lang)} it went on, with ${c.backTitle}.`) };
    case 'longWait': return c.what === 'reread'
      ? { kicker: S('Opnieuw', 'Again'), big: yrs(c.years, lang), text: S(`zaten er tussen je twee keer ${c.title}: ${day(c.then, lang)} en ${day(c.now, lang)}.`, `between your two reads of ${c.title}: ${day(c.then, lang)} and ${day(c.now, lang)}.`,
          `zaten er tussen twee keer ${c.title}: ${day(c.then, lang)} en ${day(c.now, lang)}.`,
          `between two reads of ${c.title}: ${day(c.then, lang)} and ${day(c.now, lang)}.`) }
      : { kicker: S('Een oude bekende', 'An old friend'), big: yrs(c.years, lang), text: S(`had je niets van ${c.writer} gelezen, tot ${c.title}.`, `since you last read ${c.writer}, until ${c.title}.`,
          `zonder iets van ${c.writer}, tot ${c.title}.`,
          `without ${c.writer}, until ${c.title}.`) };
    case 'binge': return { kicker: S('In één ruk', 'In one go'), big: S(`${c.count} ${c.comic ? 'comics' : 'boeken'} in ${c.span} dagen`, `${c.count} ${c.comic ? 'comics' : 'books'} in ${c.span} days`),
      text: S(`${c.series ? `${c.count} delen ${c.thread}` : `${c.count} keer ${c.thread}`}, van ${day(c.from, lang, false)} tot ${day(c.to, lang, false)}, het ene na het andere.`, `${c.count} ${c.series ? `of ${c.thread}` : `by ${c.thread}`}, from ${day(c.from, lang, false)} to ${day(c.to, lang, false)}, one after the other.`) };
    case 'slide': return { kicker: S('Doorzetten', 'Keeping on'), big: S(`${c.count} ${c.comic ? 'comics' : 'boeken'} in ${c.span} dagen`, `${c.count} ${c.comic ? 'comics' : 'books'} in ${c.span} days`),
      text: S(`Je las ${c.thread} van ${day(c.from, lang, false)} tot ${day(c.to, lang, false)}. Elk deel vond je minder goed dan het vorige (${c.ratings.join(', ')}). Je las toch door.`,
        `You read ${c.thread} from ${day(c.from, lang, false)} to ${day(c.to, lang, false)}. Each one you liked less than the last (${c.ratings.join(', ')}). You kept going.`,
          `${c.thread}, gelezen van ${day(c.from, lang, false)} tot ${day(c.to, lang, false)}. Elk deel kreeg een lagere score dan het vorige (${c.ratings.join(', ')}), en toch ging het door.`,
          `${c.thread}, read from ${day(c.from, lang, false)} to ${day(c.to, lang, false)}. Each one got a lower rating than the last (${c.ratings.join(', ')}), and still it went on.`) };
    case 'silence': return { kicker: S('Stilte', 'Quiet'), big: S(`${c.days} dagen`, `${c.days} days`),
      text: S(`zonder een boek uit, na ${c.after} (${day(c.afterDate, lang, false)}). ${c.until} brak de stilte, op ${day(c.untilDate, lang, false)}.`, `without finishing a book, after ${c.after} (${day(c.afterDate, lang, false)}). ${c.until} broke the silence, on ${day(c.untilDate, lang, false)}.`) };
    case 'rhythm': {
      const months = SHORT_MONTHS[lang] || SHORT_MONTHS.en;
      if (c.way === 'ahead' || c.way === 'behind') return { kicker: S('Je ritme', 'Your pace', 'Het ritme', 'The pace'), big: pct(c.share), months,
        text: c.way === 'ahead'
          ? S(`van je boeken had je al uit op ${day(c.date, lang, false)}. Meestal is dat dan ${pct(c.usual)}.`, `of your books you had finished by ${day(c.date, lang, false)}. Usually it is ${pct(c.usual)} by then.`,
            `van de boeken was al uit op ${day(c.date, lang, false)}. Meestal is dat dan ${pct(c.usual)}.`, `of the books were finished by ${day(c.date, lang, false)}. Usually it is ${pct(c.usual)} by then.`)
          : S(`van je boeken had je pas uit op ${day(c.date, lang, false)}. Meestal is dat dan al ${pct(c.usual)}.`, `of your books you had finished by ${day(c.date, lang, false)}. Usually it is ${pct(c.usual)} by then.`,
            `van de boeken was pas uit op ${day(c.date, lang, false)}. Meestal is dat dan al ${pct(c.usual)}.`, `of the books were finished by ${day(c.date, lang, false)}. Usually it is ${pct(c.usual)} by then.`) };
      return { ...describe({ ...c, kind: c.way }, lang, { guest }), months };
    }
    case 'oldFriends': return { kicker: S('Oude vrienden', 'Old friends'), big: S(`${c.count} schrijvers`, `${c.count} writers`),
      text: S(`van dit jaar las je al vóór ${c.before}. ${c.first} al sinds ${c.since}.`, `of this year you were reading before ${c.before}. ${c.first} since ${c.since}.`,
          `van dit jaar werden al vóór ${c.before} gelezen. ${c.first} al sinds ${c.since}.`,
          `of this year were read before ${c.before} too. ${c.first} since ${c.since}.`) };
    case 'ratings': return { ...rateWords(c, lang, { guest }), months: SHORT_MONTHS[lang] || SHORT_MONTHS.en, level: `★ ${c.average.toFixed(1).replace('.', nl ? ',' : '.')}` };
    case 'ratingsWords': {
      const f = (x) => x.toFixed(1).replace('.', nl ? ',' : '.');
      if (c.way === 'goodRun' || c.way === 'badRun') return { kicker: c.way === 'goodRun' ? S('Een goede reeks', 'A good run') : S('Een mindere reeks', 'A bad patch'), big: S(`${c.count} op rij`, `${c.count} in a row`),
        text: S(`boeken kregen ${c.way === 'goodRun' ? 'een 8 of meer' : 'een 6 of minder'}, van ${day(c.from, lang, false)} tot ${day(c.to, lang, false)}.${c.record ? ' Zo lang nog nooit.' : ''}`,
          `books got ${c.way === 'goodRun' ? '8 or more' : '6 or less'}, from ${day(c.from, lang, false)} to ${day(c.to, lang, false)}.${c.record ? ' Never for so long.' : ''}`) };
      if (c.way === 'jump') return { kicker: S('Van het ene naar het andere', 'From one to the next'), big: `★ ${c.from} → ★ ${c.to}`,
        text: S(`Na ${c.before} kwam meteen ${c.after}.`, `After ${c.before} came ${c.after}.`) };
      return { kicker: S('Twee helften', 'Two halves'), big: `★ ${f(c.first)} → ★ ${f(c.second)}`,
        text: S(`gemiddeld, van de eerste helft van het jaar naar de tweede.`, `on average, from the first half of the year to the second.`) };
    }
    case 'burst': return { kicker: S('Een sprint', 'A sprint'), big: S(`${c.count} van ${c.of}`, `${c.count} of ${c.of}`), text: S(`boeken las je in zes weken, van ${day(c.from, lang, false)} tot ${day(c.to, lang, false)}.`, `books you read in six weeks, from ${day(c.from, lang, false)} to ${day(c.to, lang, false)}.`,
          `boeken werden in zes weken gelezen, van ${day(c.from, lang, false)} tot ${day(c.to, lang, false)}.`,
          `books read in six weeks, from ${day(c.from, lang, false)} to ${day(c.to, lang, false)}.`) };
    case 'weekday': return { kicker: S('Je dag', 'Your day', 'De dag', 'The day'), big: WEEKDAYS[lang][c.weekday], text: S(`${c.count} van je ${c.of} boeken las je uit op een ${WEEKDAYS.nl[c.weekday]}.`, `You finished ${c.count} of your ${c.of} books on a ${WEEKDAYS.en[c.weekday]}.`,
          `${c.count} van de ${c.of} boeken raakten uit op een ${WEEKDAYS.nl[c.weekday]}.`,
          `${c.count} of the ${c.of} books were finished on a ${WEEKDAYS.en[c.weekday]}.`) };
    case 'thread': return { kicker: S('Een rode draad', 'A thread'), big: `${c.count} ${S('van', 'of')} ${c.of}`,
      text: S(`boeken hadden iets met “${c.theme}”${c.close >= 3 ? `, ${c.close} ervan binnen drie weken` : ''}.`, `books had to do with “${c.theme}”${c.close >= 3 ? `, ${c.close} of them within three weeks` : ''}.`) };
    case 'lowest': return { kicker: S('Waar het misging', 'Where it went wrong'), big: `★ ${c.rating}`,
      text: S(`Je laagste scores, ${c.titles.join(' en ')}, hadden iets gemeen: ${c.theme ? `“${c.theme}”` : c.writer || c.category}.`, `Your lowest ratings, ${c.titles.join(' and ')}, had something in common: ${c.theme ? `“${c.theme}”` : c.writer || c.category}.`,
          `De laagste scores, ${c.titles.join(' en ')}, hadden iets gemeen: ${c.theme ? `“${c.theme}”` : c.writer || c.category}.`,
          `The lowest ratings, ${c.titles.join(' and ')}, had something in common: ${c.theme ? `“${c.theme}”` : c.writer || c.category}.`) };
    case 'noPaper': return c.streak > 1
      ? { kicker: S('Geen papier', 'No paper'), big: S(`${c.streak} jaar op rij`, `${c.streak} years running`), text: S(`geen enkel boek op papier uitgelezen. Dit jaar ${c.ebook} e-books en ${c.audio} luisterboeken.`, `without finishing a book on paper. This year ${c.ebook} e-books and ${c.audio} audiobooks.`) }
      : { kicker: S('Geen papier', 'No paper'), big: '0', text: S(`boeken op papier uitgelezen: ${c.ebook} e-books en ${c.audio} luisterboeken.`, `books finished on paper: ${c.ebook} e-books and ${c.audio} audiobooks.`) };
    case 'mostListened': return { kicker: S('Met je oren', 'By ear', 'Geluisterd', 'By ear'), big: pct(c.share), text: S(`van je boeken beluisterde je: meer dan in elk ander jaar.`, `of your books you listened to: more than in any other year.`,
          `van de boeken werd beluisterd: meer dan in elk ander jaar.`,
          `of the books were listened to: more than in any other year.`) };
    case 'kinder': return { kicker: S('Je scores', 'Your ratings', 'De scores', 'The ratings'), big: `★ ${c.average.toFixed(1).replace('.', nl ? ',' : '.')}`,
      text: c.way === 'kindest' ? S(`gemiddeld: je mildste jaar van de ${c.years}.`, `on average: your kindest of ${c.years} years.`,
          `gemiddeld: het mildste jaar van de ${c.years}.`,
          `on average: the kindest of ${c.years} years.`) : S(`gemiddeld: je strengste jaar van de ${c.years}.`, `on average: your hardest of ${c.years} years.`,
          `gemiddeld: het strengste jaar van de ${c.years}.`,
          `on average: the hardest of ${c.years} years.`) };
    case 'newVoices': return { kicker: S('Nieuwe namen', 'New names'), big: `${c.count}`, text: c.way === 'most' ? S(`schrijvers las je voor het eerst: nooit was dat aandeel zo groot.`, `writers you read for the first time: a bigger share than ever.`,
          `schrijvers voor het eerst gelezen: nooit was dat aandeel zo groot.`,
          `writers read for the first time: a bigger share than ever.`) : S(`nieuwe schrijvers maar: je bleef bij wie je kende.`, `new writers only: you stayed with those you knew.`,
          `nieuwe schrijvers maar: verder bekende namen.`,
          `new writers only: the others were known names.`) };
    case 'languages': return { kicker: S('Taal', 'Language'), big: pct(c.count / c.of), text: S(`van je boeken las je in ${LANGS.nl[c.language] || c.language}; anders is dat ${pct(c.usual)}.`, `of your books were in ${LANGS.en[c.language] || c.language}; usually it is ${pct(c.usual)}.`,
          `van de boeken werd in ${LANGS.nl[c.language] || c.language} gelezen; anders is dat ${pct(c.usual)}.`,
          `of the books were in ${LANGS.en[c.language] || c.language}; usually it is ${pct(c.usual)}.`) };
    case 'ofItsTime': return { kicker: S('Van nu', 'Of now'), big: `${c.count}`, text: S(`boeken verschenen dit jaar zelf${c.best ? `, ook je beste: ${c.best} (★ ${c.bestRating})` : ''}.`, `books came out this very year${c.best ? `, your best among them: ${c.best} (★ ${c.bestRating})` : ''}.`,
          `boeken verschenen dit jaar zelf${c.best ? `, ook het beste: ${c.best} (★ ${c.bestRating})` : ''}.`,
          `books came out this very year${c.best ? `, the best among them: ${c.best} (★ ${c.bestRating})` : ''}.`) };
    case 'oldest': return { kicker: S('De oudste', 'The oldest'), big: `${c.published}`, text: S(`${c.title} was het oudste boek van je jaar.`, `${c.title} was the oldest book of your year.`,
          `${c.title} was het oudste boek van het jaar.`,
          `${c.title} was the oldest book of the year.`) };
    case 'longest': return { kicker: S('Het dikste', 'The longest'), big: S(`${num(c.pages, lang)} bladzijden`, `${num(c.pages, lang)} pages`),
      text: c.way === 'letDown' ? S(`${c.title} was je langste boek, en kreeg ★ ${c.rating}.`, `${c.title} was your longest book, and got ★ ${c.rating}.`,
          `${c.title} was het dikste boek, en kreeg ★ ${c.rating}.`,
          `${c.title} was the longest book, and got ★ ${c.rating}.`) : S(`${c.title} was je langste boek, en je beste.`, `${c.title} was your longest book, and your best.`,
          `${c.title} was het dikste boek, en het beste.`,
          `${c.title} was the longest book, and the best.`) };
    case 'hours': return { kicker: S('Je oren', 'Your ears', 'Geluisterd', 'Listened'), big: S(`${num(c.minutes / 60, lang)} uur`, `${num(c.minutes / 60, lang)} hours`), text: S(`${c.thread}: ${pct(c.share)} van alles wat je beluisterde.`, `${c.thread}: ${pct(c.share)} of everything you listened to.`,
          `${c.thread}: ${pct(c.share)} van alles wat beluisterd werd.`,
          `${c.thread}: ${pct(c.share)} of everything listened to.`) };
    case 'wrote': return { kicker: S('Je schreef', 'You wrote', 'Geschreven', 'Written'), big: S(`${num(c.words, lang)} woorden`, `${num(c.words, lang)} words`),
      text: S(`over je boeken${c.rank === 1 ? ', meer dan in elk ander jaar' : ''}. Het meest over ${c.most}.`, `about your books${c.rank === 1 ? ', more than in any other year' : ''}. Most about ${c.most}.`,
          `over de boeken${c.rank === 1 ? ', meer dan in elk ander jaar' : ''}. Het meest over ${c.most}.`,
          `about the books${c.rank === 1 ? ', more than in any other year' : ''}. Most about ${c.most}.`) };
    // The deck's own slides (slides()): the year, the best, the whole year.
    case 'open': case 'close': return {
      kicker: c.kind === 'open' ? S(`Jouw ${c.year}`, `Your ${c.year}`, `${c.year} in boeken`, `${c.year} in books`) : S(`Gelezen in ${c.year}`, `Read in ${c.year}`), big: String(c.year),
      text: [S(`${num(c.books, lang)} ${c.books === 1 ? 'boek' : 'boeken'}`, `${num(c.books, lang)} ${c.books === 1 ? 'book' : 'books'}`),
        c.comics && `${num(c.comics, lang)} ${c.comics === 1 ? 'comic' : 'comics'}`, c.pages > 0 && S(`${num(c.pages, lang)} bladzijden`, `${num(c.pages, lang)} pages`),
        c.minutes >= 60 && S(`${num(c.minutes / 60, lang)} uur geluisterd`, `${num(c.minutes / 60, lang)} hours listened`)].filter(Boolean).join(' · '),
      more: c.writer ? S(`Meest gelezen: ${c.writer} (${c.times})`, `Read most: ${c.writer} (${c.times})`) : '',
      ...(c.kind === 'close' && { months: SHORT_MONTHS[lang] || SHORT_MONTHS.en }) };
    case 'best': return { kicker: S('Het beste', 'The best'), big: '', text: '' };
    case 'finding': return describe(c.card, lang, { guest });
    default: return { kicker: c.kind, big: '', text: c.error || '' };
  }
}
