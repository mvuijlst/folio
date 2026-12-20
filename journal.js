// The reading journal and the reading calendar (an idea from the outside review of 3.0.1): your reads
// told in time. The journal lists what happened, newest first: a read started, finished or given up.
// The calendar draws a year of reads as periods side by side, so reads that overlapped stand one above
// the other. It shows what is known as known: a period has both its days only when the read said when
// it started; a read with only the day it ended is a mark on that day, never a span made up for it.
//
// Both take the books the place shows (app.js: its filters and search) and their reads as works.js
// works.js readsView gives them, and the filters that are about one read rather than the book (`within`): Year
// read and the filters of a copy, as the charts count reads (outside review of 3.7.0, 2.3). A book
// read in 2020 and in 2026 shows under Year read 2020 only what happened in 2020. Nothing here draws;
// app.js does (statsPage).
import { readsView, localDay } from './works.js';

export const KINDS = ['started', 'finished', 'abandoned'];
const FULL = /^\d{4}-\d{2}-\d{2}$/;
const PARTIAL = /^\d{4}(-\d{2})?(-\d{2})?$/;

/** The reads of `book` (works.js readsView), with the book; with `keep(book, read)`, those it keeps. */
const readsOf = (book, keep) => (readsView(book).reads || []).filter((read) => !keep || keep(book, read)).map((read) => ({ book, read }));

/**
 * What a filter says of reads: `span` [from, to] (years: Year read), `keep(book, read)` (the filters
 * of a copy, on the edition read). Either can be left out.
 */
const inSpan = (day, span) => !span || (Number(day.slice(0, 4)) >= span[0] && Number(day.slice(0, 4)) <= span[1]);

/**
 * What happened, newest first: {day, kind, book, read, rating}. `day` is as the read says it,
 * a whole day or only a year or month ("2019", "2019-05"). A read started and still going is one
 * event (started); one finished or given up is two when it said when it started.
 */
export function eventsOf(books, { span = null, keep = null } = {}) {
  const out = [];
  for (const book of books) {
    for (const { read } of readsOf(book, keep)) {
      const rating = read.review?.rating ?? null;
      if (FULL.test(read.started || '')) out.push({ day: read.started, kind: 'started', book, read, rating: null });
      if ((read.state === 'finished' || read.state === 'abandoned') && PARTIAL.test(read.date || '')) {
        out.push({ day: read.date, kind: read.state, book, read, rating });
      }
    }
  }
  // Newest first; on one day an end before a start (the order in which you'd tell it, backwards).
  const order = { finished: 0, abandoned: 0, started: 1 };
  return out.filter((e) => inSpan(e.day, span)).sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : order[a.kind] - order[b.kind]));
}

/** Events grouped by month ('YYYY-MM', or 'YYYY' for those that say only a year), in the order given. */
export function byMonth(events) {
  const groups = [];
  for (const e of events) {
    const key = e.day.slice(0, 7);
    if (groups.at(-1)?.key !== key) groups.push({ key, events: [] });
    groups.at(-1).events.push(e);
  }
  return groups;
}

const DAY = 86400000;
const ms = (day) => Date.parse(`${day}T12:00:00Z`);
export const daysBetween = (from, to) => Math.round((ms(to) - ms(from)) / DAY);

/**
 * Each read as a period: {book, read, from, to, known, open}. `known`: it said when it started and it
 * ended on a whole day (or goes on: `open`, to `today`). Otherwise only its end is known (`from` null).
 * Reads with neither a whole day of start nor of end are left out.
 */
export function periodsOf(books, today = localDay(), { keep = null } = {}) {
  const out = [];
  for (const book of books) {
    for (const { read } of readsOf(book, keep)) {
      const ended = (read.state === 'finished' || read.state === 'abandoned') && FULL.test(read.date || '') ? read.date : null;
      const started = FULL.test(read.started || '') ? read.started : null;
      const open = read.state === 'reading' && !!started;
      if (started && (ended || open) && (open || started <= ended)) {
        out.push({ book, read, from: started, to: open ? today : ended, known: true, open });
      } else if (ended) {
        out.push({ book, read, from: null, to: ended, known: false, open: false });
      }
    }
  }
  return out;
}

/** The years that have a period in them, newest first; with `span`, only those in it. */
export function yearsOf(periods, span = null) {
  const years = new Set();
  for (const p of periods) {
    const last = Number(p.to.slice(0, 4));
    for (let y = Number((p.from || p.to).slice(0, 4)); y <= last; y += 1) if (!span || (y >= span[0] && y <= span[1])) years.add(y);
  }
  return [...years].sort((a, b) => b - a);
}

/**
 * The periods of `year`, each on a lane: those that overlap stand on different lanes, the earliest
 * first, each on the lowest lane free from its first day. Marks (end only) take a day, or `room` days
 * (what a dot needs on the screen). → [{...period, lane}], and how many lanes.
 */
export function lanesOf(periods, year, room = 0) {
  const first = `${year}-01-01`, last = `${year}-12-31`;
  const inYear = periods.filter((p) => (p.from || p.to) <= last && p.to >= first)
    .sort((a, b) => ((a.from || a.to) < (b.from || b.to) ? -1 : (a.from || a.to) > (b.from || b.to) ? 1 : a.to < b.to ? -1 : 1));
  const ends = [];   // the last day taken on each lane
  const plus = (day, n) => new Date(ms(day) + n * DAY).toISOString().slice(0, 10);
  const out = inYear.map((p) => {
    const from = p.from || p.to;
    const taken = p.from || !room ? p.to : plus(p.to, room);
    let lane = ends.findIndex((end) => end < from);
    if (lane < 0) { lane = ends.length; ends.push(taken); } else ends[lane] = taken;
    return { ...p, lane };
  });
  return { placed: out, lanes: ends.length };
}

/**
 * The most known periods going on at once, and the first day it was so: {n, day}. Reads still going
 * on are left out: a book left on Reading for years would be "at once" with everything since.
 */
export function mostAtOnce(periods) {
  const steps = [];
  for (const p of periods) {
    if (!p.known || p.open) continue;
    steps.push([p.from, 1], [p.to, -1]);
  }
  // A read that ends on the day another starts was read with it that day: starts count first.
  steps.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : b[1] - a[1]));
  let now = 0, best = { n: 0, day: null };
  for (const [day, step] of steps) {
    now += step;
    if (now > best.n) best = { n: now, day };
  }
  return best;
}

/** The known period that took longest: {period, days}, or null. */
export function longest(periods) {
  let best = null;
  for (const p of periods) {
    if (!p.known || p.open) continue;
    const days = daysBetween(p.from, p.to) + 1;
    if (!best || days > best.days) best = { period: p, days };
  }
  return best;
}

/* ───────────────────────── What is known of when ─────────────────────────
   One rule for every feature that says *when* (docs/plans/marginalia-and-on-this-date-plan.md):
   a day is named only when the read said that day and it is not a day the log was caught up on;
   a period only when both its days were said. A year or a month stays a year or a month, a read
   with no day has none, and a book with no read says nothing at all. */

/**
 * The days on which so many reads were finished (`floor`, five) that the day is the day they were
 * logged, not the days they were read. Reads as journal.js takes them ({date, state}) or as
 * wrapped.js makes them ({date, dnf, yearOnly}); only those finished on a whole day count.
 */
/**
 * A comic, or a book under 150 pages: read in a day, likely enough, so finishing it on a day of many
 * is no sign of logging afterwards (Michel, 2026-12-20: "If the book read is a comic or very short,
 * it seems logical I started and ended it on the same day"). It doesn't count toward a bulk day,
 * and isn't `logged` on one. `r` as wrapped.js readsOf makes reads ({comic, pages}), or with
 * `quick` said (quickOf, for a read of a book as kept). Pages unknown: not short.
 */
export const SHORT_PAGES = 150;
export const quickRead = (r) => !!r && (r.quick === true || r.comic === true || (Number(r.pages) > 0 && Number(r.pages) < SHORT_PAGES));
/** The same for `read` of `book` (its edition's pages times its issues; an audiobook has none). */
export function quickOf(book, read) {
  if ((book?.categories || []).includes('comic')) return true;
  const eds = (book?.editions || []).filter(Boolean);
  const e = eds.find((x) => x.id === read?.ed) || eds.find((x) => x.id === book?.main) || eds[0];
  if (!e || e.format === 'audiobook') return false;
  const pages = (Number(e.pages) || 0) * (Number(e.issues) > 1 ? Number(e.issues) : 1);
  return pages > 0 && pages < SHORT_PAGES;
}
/** Whether `r` (a read as quickRead takes it) ended on a bulk day as one of those logged in one go. */
export const loggedOn = (r, bulk) => bulk.has(String(r?.date || '').slice(0, 10)) && !quickRead(r);

export function bulkDays(reads, floor = 5) {
  return new Set(bulkCounts(reads, floor).keys());
}

/** The same days, each with how many reads were finished on it (the calendar says so: review of 3.19.0). */
export function bulkCounts(reads, floor = 5) {
  const n = new Map();
  for (const r of reads || []) {
    if (!r || r.dnf || r.yearOnly || (r.state && r.state !== 'finished') || quickRead(r)) continue;
    const day = String(r.date || '').slice(0, 10);
    if (FULL.test(day)) n.set(day, (n.get(day) || 0) + 1);
  }
  return new Map([...n].filter(([, k]) => k >= floor));
}

/**
 * How much a read says of when: 'span' (both days said; or started and still going on), 'day' (the
 * day it ended), 'month', 'year', 'logged' (it ended on a bulk day: read before it, no day of its
 * own) or 'undated'. A read started and not ended that said its day is a 'span' still open.
 */
export function whenKnown(read, bulk = new Set()) {
  const date = String(read?.date || '');
  const started = FULL.test(read?.started || '') ? read.started : null;
  const ended = read?.state === 'finished' || read?.state === 'abandoned';
  if (!ended) return read?.state === 'reading' && started ? 'span' : 'undated';
  if (FULL.test(date)) {
    if (bulk.has(date) && !quickRead(read)) return 'logged';
    return started && started <= date ? 'span' : 'day';
  }
  if (/^\d{4}-\d{2}$/.test(date)) return 'month';
  if (/^\d{4}$/.test(date)) return 'year';
  return 'undated';
}

/* ───────────────────────── On this date ─────────────────────────
   What was read on this day in other years: finished, given up or started on it, or going on
   through it, the latter only when both its days are known. Never from a bulk day, never a read
   placed on a day it didn't say. */

const KIND_ORDER = { finished: 0, abandoned: 1, started: 2, reading: 3 };

/** Whether 'YYYY-MM-DD' is a day that exists: '2023-02-29' isn't. */
const isDay = (day) => { const d = new Date(`${day}T12:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day; };

/**
 * The years in which `monthDay` ('MM-DD') had something, newest first: [{year, events}], each event
 * {kind: finished|abandoned|started|reading, book, read, rating, from?, to?}. Only days before
 * `today` (today's own are the journal's); `span` and `keep` as eventsOf takes them; `bulk` the
 * bulk days of the whole shelf (bulkDays); `kinds` narrows what is shown ('reading' is the read
 * going on through the day).
 */
export function onThisDay(books, monthDay, { today = localDay(), span = null, keep = null, bulk = new Set(), kinds = null } = {}) {
  const at = (year) => `${year}-${monthDay}`;
  const byYear = new Map();
  const add = (year, e) => {
    // Begun and ended on the day is one event, of either kind (review of 3.19.0, 3).
    if (kinds && !kinds.includes(e.kind) && !(e.begun && kinds.includes('started'))) return;
    if (span && (year < span[0] || year > span[1])) return;
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push(e);
  };
  for (const book of books) {
    for (const { read } of readsOf(book, keep)) {
      const how = whenKnown(quickOf(book, read) ? { ...read, quick: true } : read, bulk);
      const started = FULL.test(read.started || '') ? read.started : null;
      const endsHere = (how === 'day' || how === 'span') && read.state !== 'reading' && read.date.slice(5) === monthDay && read.date < today;
      const begun = !!started && endsHere && started === read.date;
      // Its start, when it said it (begun and ended that day: said with the end, `begun`).
      if (started && !begun && started.slice(5) === monthDay && started < today) add(Number(started.slice(0, 4)), { kind: 'started', book, read, rating: null });
      // Its end, on a day known.
      if (endsHere) add(Number(read.date.slice(0, 4)), { kind: read.state, book, read, rating: read.review?.rating ?? null, ...(begun && { begun: true }) });
      // Going on through the day: both days known, and the day strictly between them. A read still
      // going on isn't: it would stand on every day since it began.
      if (how === 'span' && read.state !== 'reading') {
        for (let y = Number(started.slice(0, 4)); y <= Number(read.date.slice(0, 4)); y += 1) {
          const day = at(y);
          if (!isDay(day)) continue;   // 29 February of a year without one (review of 3.18.0, 3.1)
          if (day > started && day < read.date && day < today && day.slice(5) === monthDay) add(y, { kind: 'reading', book, read, rating: null, from: started, to: read.date });
        }
      }
    }
  }
  return [...byYear].sort((a, b) => b[0] - a[0])
    .map(([year, events]) => ({ year, events: events.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]) }));
}

/** The day `n` days from 'MM-DD', through the 366 days of a leap year ('02-29' included). */
export function nextMonthDay(monthDay, n) {
  const d = new Date(Date.UTC(2024, Number(monthDay.slice(0, 2)) - 1, Number(monthDay.slice(3)) + n));
  return `${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
