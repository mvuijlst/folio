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
