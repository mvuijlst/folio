/*
 * Discoveries across a reading life (docs/plans/lifetime-discoveries-plan.md): what all the dated
 * reads say together that no single year does. Pure functions, no DOM, as wrapped.js and
 * journal.js are: the app imports them, the tests do, and so does the report that shows Michel
 * what his reads give.
 *
 *   offered(reads)            whether there is a reading life to speak of (10 years, 100 reads)
 *   lifeOf(reads)             the whole in numbers, for the line at the top
 *   erasOf(reads, options)    the years in a few eras of comparable size, for comparing then and now
 *   findingsOf(reads)         the discoveries, strongest first, each with a score (0–1)
 *   describe(finding, lang)   a discovery's words, in Dutch or English
 *
 * `reads` are readsOf(books) from wrapped.js, already narrowed to what the place and its filters
 * show. Everything here is about dated reads only: a book without a read was most likely read,
 * just not logged, so nothing is said about what was not read.
 *
 * Writers, series and rereads use every dated read, but a gap counts only in the years the log is
 * kept (keptFrom). New writers per year leave out bulk days, on which the date is the day of
 * logging, not of reading. No rule about the months: Michel had them left out (2026-12-19). Comics
 * are kept out of every discovery (Michel, 2026-12-19); lifeOf counts them apart.
 */
import { bulkDays, loggedOn, timelineOf, readsOf as datedReads } from './wrapped.js';

/** The reads lifetime.js takes: every dated one, those that say only their year included (a read remembered by its year). */
export const readsOf = (books) => datedReads(books, { years: true });

const clamp = (x) => Math.max(0, Math.min(1, x));
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const group = (items, key) => {
  const m = new Map();
  for (const x of items) for (const k of [].concat(key(x))) if (k != null && k !== '') (m.get(k) || m.set(k, []).get(k)).push(x);
  return m;
};
const yearsOf = (rs) => [...new Set(rs.map((r) => r.year))].sort((a, b) => a - b);
/** The longest stretch without a read between two years that have one, from `kept` on: { before, after, gap }. */
const widest = (years, kept = -Infinity) => years.slice(1).reduce((best, y, i) => (years[i] >= kept && y - years[i] > (best?.gap ?? 0) ? { before: years[i], after: y, gap: y - years[i] } : best), null);

export const LEAST_YEARS = 10;
export const LEAST_READS = 100;

/**
 * The year from which the log is kept: the latest year before which the log is thin, holding
 * under a tenth of all finished reads (comics too) at under a third of the yearly rate since.
 * Michel's: 123 reads in the thirty years before 2011, 85 a year after. Years without a writer
 * in a thin stretch say nothing: he read them, just did not log them (2026-12-19). So a gap
 * counts only when it starts in this year or later. A log kept evenly is kept from its first year.
 */
export function keptFrom(reads) {
  const done = (reads || []).filter((r) => !r.dnf);
  if (!done.length) return null;
  const years = yearsOf(done), first = years[0], last = years.at(-1);
  let kept = first, before = 0;
  for (const y of years) {
    const rateBefore = y > first ? before / (y - first) : Infinity, rateAfter = (done.length - before) / (last - y + 1);
    if (y > first && before < done.length * 0.1 && rateBefore < rateAfter / 3) kept = y;
    before += done.filter((r) => r.year === y).length;
  }
  return kept;
}

/** Whether the reads hold a reading life: finished books (not comics) in a span of 10 years or more, 100 of them at least. */
export function offered(reads) {
  const done = (reads || []).filter((r) => !r.dnf && !r.comic);
  if (done.length < LEAST_READS) return false;
  const years = yearsOf(done);
  return years.at(-1) - years[0] + 1 >= LEAST_YEARS;
}

/** The whole in numbers: { reads, books, comics, first, last, pages, minutes, tens } (pages, hours and ★ 10s of the books: comics only counted). */
export function lifeOf(reads) {
  const done = (reads || []).filter((r) => !r.dnf);
  const books = done.filter((r) => !r.comic);
  const years = yearsOf(done);
  return {
    reads: done.length, books: books.length, comics: done.length - books.length, first: years[0] ?? null, last: years.at(-1) ?? null,
    pages: books.reduce((s, r) => s + r.pages, 0), minutes: books.reduce((s, r) => s + r.minutes, 0),
    tens: books.filter((r) => r.rating === 10).length,
  };
}

/**
 * The years cut into eras of about the same number of reads (a sixth of them, by default), so that then and now are compared
 * on enough books: each era holds at least `least` reads and `years` calendar years (a year is
 * never split). Counted from now backwards, so the latest era is whole; the oldest years, when
 * they fall short, join the era after them. → [{ from, to, reads }], oldest first
 */
export function erasOf(reads, { count = 6, least = 30, years = 3 } = {}) {
  const size = Math.max(least, Math.ceil((reads?.length || 0) / count));
  const byYear = group(reads || [], (r) => r.year);
  const out = [];
  let cur = null;
  for (const y of [...byYear.keys()].sort((a, b) => b - a)) {
    if (!cur) cur = { from: y, to: y, reads: [] };
    cur.from = y;
    cur.reads.unshift(...byYear.get(y));
    if (cur.reads.length >= size && cur.to - cur.from + 1 >= years) { out.unshift(cur); cur = null; }
  }
  if (cur) {
    if (out.length && (cur.reads.length < size || cur.to - cur.from + 1 < years)) { const first = out[0]; first.from = cur.from; first.reads.unshift(...cur.reads); }
    else out.unshift(cur);
  }
  return out;
}

const shareOf = (rs, test) => (rs.length ? rs.filter(test).length / rs.length : 0);
const span = (era) => ({ from: era.from, to: era.to, n: era.reads.length });

/* ───────────────────────── The rules ───────────────────────── */

const RULES = {
  /** The writer read over the longest stretch of years: 15 years and 5 books at least (books: one read twice counts once). */
  companion({ books }) {
    let best = null;
    for (const [writer, rs] of group(books, (r) => r.writers)) {
      const count = new Set(rs.map((r) => r.book)).size;   // books, a reread once
      if (count < 5) continue;
      const ys = yearsOf(rs), stretch = ys.at(-1) - ys[0];
      if (stretch >= 15 && (!best || stretch > best.stretch || (stretch === best.stretch && count > best.count))) best = { writer, first: ys[0], last: ys.at(-1), stretch, count, years: ys.length, rs };
    }
    if (!best) return null;
    const { rs, ...told } = best;
    return { kind: 'companion', score: clamp(0.35 + best.stretch / 80 + best.count / 150), ...told, evidence: [{ about: 'writer', name: best.writer, reads: rs }],
      timeline: timelineOf(books, [{ name: best.writer, of: (r) => r.writers.includes(best.writer) }], best.last, [best.first, best.last]) };
  },

  /** Writers come back to after 10 years or more without them, in the years the log is kept; longest gap first, up to seven. */
  foundAgain({ books, kept }) {
    const rows = [];
    for (const [writer, rs] of group(books, (r) => r.writers)) {
      const gap = widest(yearsOf(rs), kept);
      if (gap && gap.gap >= 10) rows.push({ writer, ...gap, count: rs.length, reads: rs });
    }
    if (!rows.length) return null;
    rows.sort((a, b) => b.gap - a.gap || b.count - a.count || a.writer.localeCompare(b.writer));
    const shown = rows.slice(0, 7);
    const to = Math.max(...shown.map((r) => r.after));
    return { kind: 'foundAgain', score: clamp(0.35 + rows.length / 30 + shown[0].gap / 60), count: rows.length, writers: shown,
      timeline: timelineOf(books, shown.map((r) => ({ name: r.writer, of: (x) => x.writers.includes(r.writer) })), to, [shown[0].before, shown[0].after]) };
  },

  /** Series continued after 5 years or more without them, in the years the log is kept; longest gap first, up to five. */
  seriesAgain({ all, kept }) {
    const rows = [];
    for (const [series, rs] of group(all, (r) => r.series)) {
      const gap = widest(yearsOf(rs), kept);
      if (gap && gap.gap >= 5) rows.push({ series, ...gap, count: rs.length, reads: rs });
    }
    if (!rows.length) return null;
    rows.sort((a, b) => b.gap - a.gap || b.count - a.count || a.series.localeCompare(b.series));
    const shown = rows.slice(0, 5);
    return { kind: 'seriesAgain', score: clamp(0.3 + rows.length / 40 + shown[0].gap / 60), count: rows.length, series: shown,
      timeline: timelineOf(all, shown.map((r) => ({ name: r.series, of: (x) => x.series === r.series })), Math.max(...shown.map((r) => r.after)), [shown[0].before, shown[0].after]) };
  },

  /**
   * Series read straight through: four books or more of one series, each finished at most two days
   * after the one before (a run), from the year the log is kept, on days of their own (not logged
   * in one go: loggedOn). Books only, as every discovery. Said with 8 runs at least: when most
   * (60%) fall within a third of the logged years (three at least), as a time of them, going on
   * if that stretch reaches the last year; else as a habit of long standing (sketched 2026-12-20
   * on Michel's public library: 25 runs, 23 since 2021).
   */
  runs({ books, kept, bulk }) {
    const DAY = 86400000;
    const dayNum = (d) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`) / DAY;
    const dated = books.filter((r) => !r.yearOnly && /^\d{4}-\d\d-\d\d/.test(r.date) && r.year >= (kept ?? -Infinity) && !loggedOn(r, bulk));
    const runs = [];
    for (const [series, rs] of group(dated, (r) => r.series)) {
      const sorted = rs.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      for (let i = 0; i < sorted.length;) {
        let j = i;
        while (j + 1 < sorted.length && dayNum(sorted[j + 1].date) - dayNum(sorted[j].date) <= 2) j += 1;
        const reads = sorted.slice(i, j + 1), n = new Set(reads.map((r) => r.book)).size;
        if (n >= 4) runs.push({ series, from: reads[0].date, to: reads.at(-1).date, year: reads[0].year, n, days: dayNum(reads.at(-1).date) - dayNum(reads[0].date) + 1, reads });
        i = j + 1;
      }
    }
    if (runs.length < 8) return null;
    const ys = yearsOf(books.filter((r) => !r.yearOnly && r.year >= (kept ?? -Infinity)));
    const first = ys[0], last = ys.at(-1), width = Math.max(3, Math.ceil((last - first + 1) / 3));
    let best = null;
    for (let a = first; a + width - 1 <= Math.max(last, first + width - 1); a += 1) {
      const k = runs.filter((r) => r.year >= a && r.year < a + width).length;
      if (!best || k > best.k) best = { a, k };
    }
    const inside = runs.filter((r) => r.year >= best.a && r.year < best.a + width);
    const bunched = inside.length / runs.length >= 0.6;
    const ofYears = yearsOf(inside);
    const most = runs.slice().sort((x, y) => y.n - x.n || x.days - y.days || (x.from < y.from ? 1 : -1))[0];
    return {
      kind: 'runs', way: !bunched ? 'always' : ofYears.at(-1) >= last - 1 ? 'since' : 'then',
      score: clamp(0.3 + runs.length / 80 + (bunched ? inside.length / runs.length - 0.5 : 0) / 2),
      count: runs.length, within: inside.length, from: ofYears[0], to: ofYears.at(-1), first, last, most,
      others: runs.filter((r) => !inside.includes(r)).map((r) => r.year).sort((a, b) => a - b),
      runs: runs.sort((x, y) => (x.from < y.from ? 1 : -1)),
    };
  },

  /**
   * How many of a year's books are by a writer new to the log, from the years where the log has
   * 100 books behind it (before that, every writer is new because the log is). Years with 10
   * books or more, bulk days left out. Said when the last three years differ from the first
   * three by 20 points or more.
   */
  settling({ books, bulk }) {
    const seen = new Set();
    const byYear = new Map(), counted = new Map();
    let behind = 0;
    for (const r of books) {
      if (!r.writers.length) continue;
      const fresh = r.writers.some((w) => !seen.has(w));
      if (behind >= 100 && !loggedOn(r, bulk)) {
        const y = byYear.get(r.year) || byYear.set(r.year, [0, 0]).get(r.year); y[0] += fresh ? 1 : 0; y[1]++;
        (counted.get(r.year) || counted.set(r.year, []).get(r.year)).push({ r, fresh });
      }
      r.writers.forEach((w) => seen.add(w));
      behind++;
    }
    const points = [...byYear].filter(([, [, n]]) => n >= 10).map(([y, [k, n]]) => [y, k / n]).sort((a, b) => a[0] - b[0]);
    if (points.length < 6) return null;
    const first = mean(points.slice(0, 3).map(([, s]) => s)), last = mean(points.slice(-3).map(([, s]) => s));
    if (Math.abs(first - last) < 0.2) return null;
    // What was counted in the first three years and the last three: the books by a writer new then.
    const stretch = (ys) => { const xs = ys.flatMap(([y]) => counted.get(y)); return { about: 'new', from: ys[0][0], to: ys.at(-1)[0], n: xs.length, reads: xs.filter((x) => x.fresh).map((x) => x.r) }; };
    return { kind: 'settling', way: last < first ? 'settled' : 'exploring', score: clamp(0.3 + Math.abs(first - last)), first, last,
      from: [points[0][0], points[2][0]], to: [points.at(-3)[0], points.at(-1)[0]], points,
      evidence: [stretch(points.slice(0, 3)), stretch(points.slice(-3))] };
  },

  /**
   * Books read more than once with a rating each time (5 at least): whether the rating held.
   * One that moved 3 points or more is told; else, when most kept theirs, that they did.
   */
  rereads({ all }) {
    const pairs = [];
    for (const rs of group(all, (r) => r.book).values()) {
      const rated = rs.filter((r) => r.rating != null);
      if (rated.length < 2) continue;
      const a = rated[0], b = rated.at(-1);
      pairs.push({ book: a.book, title: a.title, first: { year: a.year, rating: a.rating, key: a.key }, last: { year: b.year, rating: b.rating, key: b.key }, change: b.rating - a.rating, gap: b.year - a.year, reads: rs });
    }
    if (pairs.length < 5) return null;
    pairs.sort((x, y) => Math.abs(y.change) - Math.abs(x.change) || y.gap - x.gap);
    const same = pairs.filter((p) => p.change === 0);
    const moved = pairs.filter((p) => Math.abs(p.change) >= 3);
    // Every book read again, each with all its reads: the same rating, and the others.
    const kept = { about: 'same', n: same.length, reads: same.flatMap((p) => p.reads) };
    const other = { about: 'other', n: pairs.length - same.length, reads: pairs.filter((p) => p.change !== 0).flatMap((p) => p.reads) };
    if (moved.length) return { kind: 'rereads', way: 'changed', score: clamp(0.5 + moved.length / 10 + Math.abs(moved[0].change) / 20), count: pairs.length, same: same.length, moved, pairs, evidence: [other, kept].filter((g) => g.n) };
    if (same.length / pairs.length < 0.6) return null;
    const longest = same.slice().sort((x, y) => y.gap - x.gap)[0];
    return { kind: 'rereads', way: 'constant', score: clamp(0.3 + (same.length / pairs.length) * 0.3 + longest.gap / 100), count: pairs.length, same: same.length, longest, most: Math.max(...pairs.map((p) => Math.abs(p.change))), pairs, evidence: [kept, other].filter((g) => g.n) };
  },

  /**
   * Categories, alone or two together (fantasy + romance), with an era of their own: 8 reads or
   * more, 80% of them within five years, in years that hold at most half of all reads (so a big
   * year alone doesn't make an era), in a log of 15 years or more. Up to four, the most
   * concentrated first. Not tags: a tag is dated by when its word came into use, not by when its
   * kind of book did (romantasy is tagged only from 2026, while fantasy + romance goes back to
   * 2005; 43 of 279 tags were first used in 2025 or later). Categories are on every book.
   */
  phases({ all }) {
    const years = yearsOf(all);
    if (years.length < 2 || years.at(-1) - years[0] < 15) return null;
    const perYear = group(all, (r) => r.year);
    const within = (from, to) => [...perYear].filter(([y]) => y >= from && y <= to).reduce((s, [, rs]) => s + rs.length, 0);
    const kinds = (r) => {
      const cs = [...new Set(r.categories)].filter((c) => c !== 'comic').sort();
      return [...cs.map((c) => [c]), ...cs.flatMap((a, i) => cs.slice(i + 1).map((b) => [a, b]))].map((parts) => parts.join('+'));
    };
    const rows = [];
    for (const [key, rs] of group(all, kinds)) {
      if (rs.length < 8) continue;
      const ys = rs.map((r) => r.year).sort((a, b) => a - b);
      let inside = [];
      for (const from of new Set(ys)) { const x = ys.filter((y) => y >= from && y <= from + 4); if (x.length > inside.length) inside = x; }
      const share = inside.length / rs.length;
      const from = inside[0], to = inside.at(-1);
      const base = within(from, to) / all.length;
      if (share < 0.8 || base > 0.5) continue;
      rows.push({ name: key, parts: key.split('+'), from, to, count: rs.length, share, lift: share / base, going: to >= years.at(-1) - 1, reads: rs });
    }
    // Two together that are the same reads as one of them alone say nothing more.
    const alone = new Map(rows.filter((r) => r.parts.length === 1).map((r) => [r.name, r]));
    const kept = rows.filter((r) => r.parts.length === 1 || !r.parts.some((p) => alone.get(p)?.count === r.count));
    if (!kept.length) return null;
    kept.sort((a, b) => b.lift - a.lift || b.count - a.count);
    const shown = kept.slice(0, 4);
    const of = (row) => (r) => row.parts.every((p) => r.categories.includes(p));
    return { kind: 'phases', score: clamp(0.3 + kept.length / 20 + Math.min(shown[0].lift, 8) / 20), count: kept.length, rows: shown,
      timeline: timelineOf(all, shown.map((row) => ({ name: row.name, of: of(row) })), years.at(-1), []) };
  },

  /** A category whose share moved 10 points or more between the first era and the latest (30 books each). */
  shares({ eras }) {
    if (eras.length < 2) return null;
    const a = eras[0], b = eras.at(-1);
    if (a.reads.length < 30 || b.reads.length < 30) return null;
    const names = new Set([...a.reads, ...b.reads].flatMap((r) => r.categories));
    const moved = [...names].map((category) => ({ category, first: shareOf(a.reads, (r) => r.categories.includes(category)), last: shareOf(b.reads, (r) => r.categories.includes(category)) }))
      .filter((m) => Math.abs(m.last - m.first) >= 0.1).sort((x, y) => Math.abs(y.last - y.first) - Math.abs(x.last - x.first));
    if (!moved.length) return null;
    const shown = moved.slice(0, 2);
    const of = (e) => ({ about: 'share', category: shown[0].category, from: e.from, to: e.to, n: e.reads.length, reads: e.reads.filter((r) => r.categories.includes(shown[0].category)) });
    return { kind: 'shares', score: clamp(0.3 + Math.abs(shown[0].last - shown[0].first)), moved: shown, then: span(a), now: span(b), evidence: [of(a), of(b)],
      eras: eras.map((e) => ({ ...span(e), shares: Object.fromEntries(shown.map((m) => [m.category, shareOf(e.reads, (r) => r.categories.includes(m.category))])) })) };
  },

  /**
   * The latest era's ratings against all the years before it, overall and per category, with 20
   * rated books on each side: said when one differs by 0.6 or more (the largest).
   */
  ratingsOver({ eras }) {
    if (eras.length < 2) return null;
    const now = eras.at(-1), before = eras.slice(0, -1).flatMap((e) => e.reads);
    const rated = (rs) => rs.filter((r) => r.rating != null);
    const names = [null, ...new Set(now.reads.flatMap((r) => r.categories))];
    const out = [];
    for (const category of names) {
      const of = (rs) => rated(rs).filter((r) => category == null || r.categories.includes(category));
      const x = of(before), y = of(now.reads);
      if (x.length < 20 || y.length < 20) continue;
      const then = mean(x.map((r) => r.rating)), since = mean(y.map((r) => r.rating));
      if (Math.abs(since - then) >= 0.6) out.push({ category, then, now: since, n: [x.length, y.length], reads: [x, y] });
    }
    if (!out.length) return null;
    out.sort((p, q) => Math.abs(q.now - q.then) - Math.abs(p.now - p.then));
    const { reads: [x, y], ...best } = out[0];
    return { kind: 'ratingsOver', score: clamp(0.3 + Math.abs(best.now - best.then) / 2), ...best, since: now.from, others: out.slice(1, 3).map(({ reads, ...o }) => o),
      evidence: [{ about: 'before', since: now.from, average: best.then, reads: x }, { about: 'since', since: now.from, average: best.now, reads: y }],
      eras: eras.map((e) => ({ ...span(e), average: mean(rated(e.reads).filter((r) => best.category == null || r.categories.includes(best.category)).map((r) => r.rating)) })) };
  },

  /** From paper to a screen to the ear: the format most read in each era, said when it changed, or when listening grew by 15 points. */
  formats({ fine }) {
    if (fine.length < 2) return null;
    const kinds = ['paper', 'ebook', 'audiobook'];
    const eras = fine.map((e) => ({ ...span(e), shares: Object.fromEntries(kinds.map((k) => [k, shareOf(e.reads, (r) => r.format === k)])) }));
    for (const e of eras) e.main = kinds.reduce((a, k) => (e.shares[k] > e.shares[a] ? k : a), kinds[0]);
    const path = eras.reduce((p, e) => (p.at(-1)?.format === e.main ? (p.at(-1).to = e.to, p) : [...p, { format: e.main, from: e.from, to: e.to }]), []);
    const listened = eras.at(-1).shares.audiobook - eras[0].shares.audiobook;
    if (path.length < 2 && listened < 0.15) return null;
    const evidence = fine.map((e) => ({ about: 'formats', from: e.from, to: e.to, counts: Object.fromEntries(kinds.map((k) => [k, e.reads.filter((r) => r.format === k).length])), reads: e.reads, show: 'format' }));
    return { kind: 'formats', score: clamp(0.3 + (path.length - 1) / 6 + Math.max(0, listened)), path, listened: eras.at(-1).shares.audiobook, eras, evidence };
  },

  /** A stretch of years (25 books at least) whose languages differ from the usual by 15 points or more. */
  languages({ small, books }) {
    const known = books.filter((r) => r.language);
    if (small.length < 2 || !known.length) return null;
    const usualLang = [...group(known, (r) => r.language)].sort((a, b) => b[1].length - a[1].length)[0][0];
    const usual = shareOf(known, (r) => r.language === usualLang);
    let best = null;
    for (const e of small) {
      const rs = e.reads.filter((r) => r.language);
      if (rs.length < 20) continue;
      const share = shareOf(rs, (r) => r.language === usualLang);
      if (usual - share >= 0.15 && (!best || share < best.share)) {
        const others = [...group(rs.filter((r) => r.language !== usualLang), (r) => r.language)].map(([language, xs]) => ({ language, share: xs.length / rs.length })).sort((a, b) => b.share - a.share).slice(0, 2);
        best = { ...span(e), share, others, reads: rs.filter((r) => r.language !== usualLang), known: rs.length };
      }
    }
    if (!best) return null;
    const { reads: away, known: n, ...era } = best;
    return { kind: 'languages', score: clamp(0.25 + (usual - best.share)), language: usualLang, usual, era,
      evidence: [{ about: 'language', language: usualLang, from: era.from, to: era.to, n, reads: away, show: 'language' }] };
  },
};

/**
 * The discoveries in `reads`: how he rates first (what was news to Michel, 2026-12-19: the rest he
 * knew), then the strongest first. `kept`: the year the log is kept from (keptFrom), best taken
 * from the whole log when `reads` are narrowed by a filter.
 */
const FIRST = new Set(['rereads', 'ratingsOver']);
export function findingsOf(reads, { kept = keptFrom(reads) } = {}) {
  const all = (reads || []).filter((r) => !r.dnf);
  if (!all.length) return [];
  // Comics are kept out of every discovery: `all` and `books` are the same reads.
  const books = all.filter((r) => !r.comic);
  const context = { all: books, books, bulk: bulkDays(all), kept, eras: erasOf(books), fine: erasOf(books, { count: 8, least: 25 }), small: erasOf(books, { count: Infinity, least: 25 }) };
  const out = [];
  for (const [name, rule] of Object.entries(RULES)) {
    try {
      const found = rule(context);
      if (found) out.push({ rule: name, ...found });
    } catch (err) {
      // One rule that trips on odd data must not take the others with it.
      out.push({ rule: name, kind: 'error', score: 0, error: String(err?.message || err) });
    }
  }
  // The companion is not told again among the writers found again, while others are left.
  const companion = out.find((f) => f.kind === 'companion'), again = out.findIndex((f) => f.kind === 'foundAgain');
  if (companion && again >= 0 && out[again].writers.some((w) => w.writer === companion.writer)) {
    const writers = out[again].writers.filter((w) => w.writer !== companion.writer);
    if (!writers.length) out.splice(again, 1);
    else out[again] = { ...out[again], writers, count: out[again].count - 1, timeline: { ...out[again].timeline, rows: out[again].timeline.rows.filter((r) => r.name !== companion.writer) } };
  }
  return out.sort((a, b) => FIRST.has(b.rule) - FIRST.has(a.rule) || b.score - a.score);
}

/* ───────────────────────── Words ───────────────────────── */

const LANGS = {
  nl: { en: 'het Engels', nl: 'het Nederlands', fr: 'het Frans', de: 'het Duits', es: 'het Spaans', it: 'het Italiaans' },
  en: { en: 'English', nl: 'Dutch', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian' },
};
const NAMES = {
  nl: { en: 'Engels', nl: 'Nederlands', fr: 'Frans', de: 'Duits', es: 'Spaans', it: 'Italiaans' },
  en: LANGS.en,
};
const FORMATS = { nl: { paper: 'op papier', ebook: 'op een scherm', audiobook: 'met je oren' }, en: { paper: 'on paper', ebook: 'on a screen', audiobook: 'by ear' } };
// "Met je oren" is said to the reader only.
const byFormat = (lang, format, guest) => (guest && lang === 'nl' && format === 'audiobook' ? 'als luisterboek' : FORMATS[lang][format]);
const pct = (x) => `${Math.round(x * 100)}%`;
const dec = (x, lang) => x.toFixed(1).replace('.', lang === 'nl' ? ',' : '.');
const NUMBERS = { nl: new Intl.NumberFormat('nl-BE'), en: new Intl.NumberFormat('en-GB') };
const num = (n, lang) => NUMBERS[lang === 'nl' ? 'nl' : 'en'].format(Math.round(n));
const list = (xs, lang) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${lang === 'nl' ? 'en' : 'and'} ${xs.at(-1)}`);
const era = (e) => (e.from === e.to ? `${e.from}` : `${e.from}–${e.to}`);
const name = (c, labels) => (labels && labels[c]) || c;

/**
 * A discovery's words: { kicker, big, text }. `labels`: how categories and tags are called in
 * the language shown (the app's own names); the stored name otherwise. `guest`: read by a
 * visitor of the public library, who is not the one who read these books.
 */
export function describe(f, lang = 'nl', labels = null, { guest = false } = {}) {
  const nl = lang === 'nl';
  // In Dutch and English to the reader; where that says "you", the same to a visitor.
  const S = (a, b, c = a, d = b) => (guest ? (nl ? c : d) : nl ? a : b);
  switch (f.kind) {
    case 'companion': return { kicker: S('Je trouwste schrijver', 'Your longest companion', 'De trouwste schrijver', 'The longest companion'), big: `${f.first}–${f.last}`,
      text: S(`${f.writer}: ${f.count} boeken in ${f.years} verschillende jaren.`, `${f.writer}: ${f.count} books in ${f.years} different years.`) };
    case 'foundAgain': {
      const [a, ...rest] = f.writers;
      return { kicker: S('Teruggevonden', 'Found again'), big: S(`${a.gap} jaar`, `${a.gap} years`),
        text: S(`zat er tussen ${a.writer} in ${a.before} en in ${a.after}.${rest.length ? ` Ook ${list(rest.slice(0, 3).map((w) => `${w.writer} (${w.gap})`), lang)} las je pas na tien jaar of langer weer.` : ''}`,
          `between ${a.writer} in ${a.before} and in ${a.after}.${rest.length ? ` ${list(rest.slice(0, 3).map((w) => `${w.writer} (${w.gap})`), lang)} you also came back to after ten years or more.` : ''}`,
          `zat er tussen ${a.writer} in ${a.before} en in ${a.after}.${rest.length ? ` Ook ${list(rest.slice(0, 3).map((w) => `${w.writer} (${w.gap})`), lang)} ${rest.length > 1 ? 'werden' : 'werd'} pas na tien jaar of langer weer gelezen.` : ''}`,
          `between ${a.writer} in ${a.before} and in ${a.after}.${rest.length ? ` ${list(rest.slice(0, 3).map((w) => `${w.writer} (${w.gap})`), lang)} also came back after ten years or more.` : ''}`) };
    }
    case 'seriesAgain': {
      const [a, ...rest] = f.series;
      return { kicker: S('Verder gelezen', 'Picked up again'), big: S(`${a.gap} jaar`, `${a.gap} years`),
        text: S(`na ${a.before} las je verder in ${a.series}, in ${a.after}.${rest.length ? ` Ook ${list(rest.slice(0, 2).map((s) => s.series), lang)} nam je na jaren weer op.` : ''}`,
          `after ${a.before} you went on with ${a.series}, in ${a.after}.${rest.length ? ` ${list(rest.slice(0, 2).map((s) => s.series), lang)} you also took up again after years.` : ''}`,
          `na ${a.before} ging het verder met ${a.series}, in ${a.after}.${rest.length ? ` Ook met ${list(rest.slice(0, 2).map((s) => s.series), lang)} ging het na jaren weer verder.` : ''}`,
          `after ${a.before}, ${a.series} went on in ${a.after}.${rest.length ? ` So did ${list(rest.slice(0, 2).map((s) => s.series), lang)}, after years.` : ''}`) };
    }
    case 'settling': return { kicker: f.way === 'settled' ? S('Bij wie je kent', 'With those you know', 'Bij bekenden', 'With known names') : S('Op zoek', 'Exploring'), big: `${pct(f.first)} → ${pct(f.last)}`,
      text: S(`van je boeken was van een schrijver die je nog niet had gelezen: ${pct(f.first)} in ${f.from[0]}–${f.from[1]}, ${pct(f.last)} in ${f.to[0]}–${f.to[1]}.`,
        `of your books were by a writer new to you: ${pct(f.first)} in ${f.from[0]}–${f.from[1]}, ${pct(f.last)} in ${f.to[0]}–${f.to[1]}.`,
          `van de boeken was van een schrijver die nog niet gelezen was: ${pct(f.first)} in ${f.from[0]}–${f.from[1]}, ${pct(f.last)} in ${f.to[0]}–${f.to[1]}.`,
          `of the books were by a writer not read before: ${pct(f.first)} in ${f.from[0]}–${f.from[1]}, ${pct(f.last)} in ${f.to[0]}–${f.to[1]}.`) };
    case 'rereads': return f.way === 'changed'
      ? { kicker: S('Anders gelezen', 'Read differently'), big: `★ ${f.moved[0].first.rating} → ★ ${f.moved[0].last.rating}`,
        text: S(`${f.moved[0].title}, in ${f.moved[0].first.year} en in ${f.moved[0].last.year}.`, `${f.moved[0].title}, in ${f.moved[0].first.year} and in ${f.moved[0].last.year}.`) }
      : { kicker: S('Hetzelfde oordeel', 'The same verdict'), big: S(`${f.same} van ${f.count}`, `${f.same} of ${f.count}`),
        text: S(`herlezen boeken kregen opnieuw dezelfde score${f.most ? `, de andere hooguit ${f.most} ${f.most === 1 ? 'punt' : 'punten'} anders` : ''}. ${f.longest.title} na ${f.longest.gap} jaar: ★ ${f.longest.last.rating}, net als in ${f.longest.first.year}.`,
          `books ${guest ? '' : 'you '}read again got the same rating${f.most ? `, the others at most ${f.most} ${f.most === 1 ? 'point' : 'points'} apart` : ''}. ${f.longest.title} after ${f.longest.gap} years: ★ ${f.longest.last.rating}, as in ${f.longest.first.year}.`) };
    case 'phases': {
      const [a, ...rest] = f.rows;
      const when = (r) => (r.from === r.to ? `${r.from}` : `${r.from}–${r.to}`);
      const named = (r) => r.parts.map((p) => name(p, labels)).join(' + ');
      return { kicker: S('Een tijd van', 'A time for'), big: named(a),
        text: S(`${a.going ? `Sinds ${a.from}` : `Alleen in ${when(a)}`}: ${a.share === 1 ? 'alle' : pct(a.share) + ' van de'} ${a.count} keer.${rest.length ? ` Ook ${list(rest.slice(0, 2).map((r) => `${named(r)} (${when(r)})`), lang)}.` : ''}`,
          `${a.going ? `Since ${a.from}` : `Only in ${when(a)}`}: ${a.share === 1 ? 'all' : pct(a.share) + ' of the'} ${a.count} times.${rest.length ? ` Also ${list(rest.slice(0, 2).map((r) => `${named(r)} (${when(r)})`), lang)}.` : ''}`) };
    }
    case 'shares': {
      const [a] = f.moved;
      return { kicker: S('Wat je las', 'What you read', 'Wat er gelezen werd', 'What was read'), big: `${pct(a.first)} → ${pct(a.last)}`,
        text: S(`van je boeken was ${name(a.category, labels)}: in ${era(f.then)} en in ${era(f.now)}.`, `of your books were ${name(a.category, labels)}: in ${era(f.then)} and in ${era(f.now)}.`,
          `van de boeken was ${name(a.category, labels)}: in ${era(f.then)} en in ${era(f.now)}.`,
          `of the books were ${name(a.category, labels)}: in ${era(f.then)} and in ${era(f.now)}.`) };
    }
    // Said as what it is, not why: a higher average may be kinder rating or better chosen books
    // (review of 3.14.0); how many books each side rests on is part of it.
    case 'ratingsOver': {
      const [x, y] = f.n;
      const counts = S(`${num(x, lang)} boeken voor ${f.since}, ${num(y, lang)} sindsdien`, `${num(x, lang)} books before ${f.since}, ${num(y, lang)} since`);
      return { kicker: f.now > f.then ? S('Hogere scores', 'Higher ratings') : S('Lagere scores', 'Lower ratings'), big: `★ ${dec(f.then, lang)} → ★ ${dec(f.now, lang)}`,
        text: f.category == null ? S(`gemiddeld: ${counts}.`, `on average: ${counts}.`)
          : S(`gemiddeld voor ${name(f.category, labels)}: ${counts}.`, `on average for ${name(f.category, labels)}: ${counts}.`) };
    }
    case 'formats': {
      const steps = f.path.length < 2
        ? [S(`Tot ${f.eras[0].to} was dat ${pct(f.eras[0].shares.audiobook)}`, `Until ${f.eras[0].to} it was ${pct(f.eras[0].shares.audiobook)}`)]
        : f.path.map((p, i) => (i === 0 ? S(`Tot ${p.to} las je vooral ${FORMATS.nl[p.format]}`, `Until ${p.to} you read mostly ${FORMATS.en[p.format]}`,
          `Tot ${p.to} was dat vooral ${byFormat('nl', p.format, guest)}`,
          `Until ${p.to} it was mostly ${FORMATS.en[p.format]}`) : S(`daarna ${byFormat('nl', p.format, guest)}`, `then ${FORMATS.en[p.format]}`)));
      return { kicker: S('Papier, scherm, oor', 'Paper, screen, ear'), big: pct(f.listened),
        text: S(`van je boeken beluister je nu. ${steps.join(', ')}.`, `of your books you now listen to. ${steps.join(', ')}.`,
          `van de boeken wordt nu beluisterd. ${steps.join(', ')}.`,
          `of the books are now listened to. ${steps.join(', ')}.`) };
    }
    case 'languages': {
      const others = f.era.others.map((o) => `${pct(o.share)} ${(NAMES[lang] || NAMES.en)[o.language] || o.language}`);
      return { kicker: S('Taal', 'Language'), big: pct(1 - f.era.share),
        text: S(`van je boeken in ${era(f.era)} was niet in ${LANGS.nl[f.language] || f.language} (${list(others, lang)}). Meestal is dat ${pct(1 - f.usual)}.`,
          `of your books in ${era(f.era)} were not in ${LANGS.en[f.language] || f.language} (${list(others, lang)}). Usually it is ${pct(1 - f.usual)}.`,
          `van de boeken in ${era(f.era)} was niet in ${LANGS.nl[f.language] || f.language} (${list(others, lang)}). Meestal is dat ${pct(1 - f.usual)}.`,
          `of the books in ${era(f.era)} were not in ${LANGS.en[f.language] || f.language} (${list(others, lang)}). Usually it is ${pct(1 - f.usual)}.`) };
    }
    // Where the runs fall, not when a habit began (the reviewer, after 3.21.0): the other years
    // named when they are few, and the run that went furthest.
    case 'runs': {
      const what = S('minstens vier boeken uit een reeks in één ruk las (telkens hoogstens twee dagen ertussen)', 'read at least four books of a series in one go (at most two days apart)',
        'er minstens vier boeken uit een reeks in één ruk gelezen werden (telkens hoogstens twee dagen ertussen)', 'at least four books of a series were read in one go (at most two days apart)');
      const most = S(`Het verst ging je met ${f.most.series}: ${f.most.n} boeken in ${f.most.days} ${f.most.days === 1 ? 'dag' : 'dagen'}.`,
        `You went furthest with ${f.most.series}: ${f.most.n} books in ${f.most.days} ${f.most.days === 1 ? 'day' : 'days'}.`,
          `Het verst ging het met ${f.most.series}: ${f.most.n} boeken in ${f.most.days} ${f.most.days === 1 ? 'dag' : 'dagen'}.`,
          `The longest run was ${f.most.series}: ${f.most.n} books in ${f.most.days} ${f.most.days === 1 ? 'day' : 'days'}.`);
      const when = f.from === f.to ? `${f.from}` : `${f.from}–${f.to}`;
      const years = (ys) => list([...new Set(ys)].map(String), lang);
      const earlier = f.way === 'since';
      const others = !f.others?.length || f.others.length > 3 ? ''
        : f.others.length === 1 ? S(` De enige ${earlier ? 'eerdere' : 'andere'} keer was in ${f.others[0]}.`, ` The only ${earlier ? 'earlier' : 'other'} time was in ${f.others[0]}.`)
        : S(` De ${earlier ? 'eerdere' : 'andere'} keren waren in ${years(f.others)}.`, ` The ${earlier ? 'earlier' : 'other'} times were in ${years(f.others)}.`);
      if (f.way === 'always') return { kicker: S('In één ruk', 'In one go'), big: `${f.count}×`,
        text: S(`las je minstens vier boeken uit een reeks in één ruk (telkens hoogstens twee dagen ertussen), verspreid over ${f.first}–${f.last}. ${most}`, `you ${what}, spread over ${f.first}–${f.last}. ${most}`,
          `werden minstens vier boeken uit een reeks in één ruk gelezen (telkens hoogstens twee dagen ertussen), verspreid over ${f.first}–${f.last}. ${most}`,
          `${what}, spread over ${f.first}–${f.last}. ${most}`) };
      return { kicker: S('In één ruk', 'In one go'), big: S(`${f.within} van ${f.count}`, `${f.within} of ${f.count}`),
        text: f.way === 'since'
          ? S(`keer dat je ${what}, vielen sinds ${f.from}.${others} ${most}`, `times you ${what} were since ${f.from}.${others} ${most}`,
          `keer dat ${what}, vielen sinds ${f.from}.${others} ${most}`,
          `times that ${what} were since ${f.from}.${others} ${most}`)
          : S(`keer dat je ${what}, vielen in ${when}.${others} ${most}`, `times you ${what} were in ${when}.${others} ${most}`,
          `keer dat ${what}, vielen in ${when}.${others} ${most}`,
          `times that ${what} were in ${when}.${others} ${most}`) };
    }
    case 'life': return { kicker: S('Sinds ' + f.first, 'Since ' + f.first), big: num(f.reads, lang),
      text: [S(`${num(f.books, lang)} boeken`, `${num(f.books, lang)} books`), f.comics && `${num(f.comics, lang)} comics`,
        f.pages > 0 && S(`${num(f.pages, lang)} bladzijden`, `${num(f.pages, lang)} pages`), f.minutes >= 60 && S(`${num(f.minutes / 60, lang)} uur geluisterd`, `${num(f.minutes / 60, lang)} hours listened`),
        f.tens && S(`${f.tens} keer ★ 10`, `${f.tens} times ★ 10`)].filter(Boolean).join(' · ') };
    default: return { kicker: f.kind, big: '', text: f.error || '' };
  }
}

/* ───────────────────────── The evidence ───────────────────────── */

/**
 * The reads behind a discovery, in groups that say what they show: [{ about, reads, … }] (the
 * review of 3.14.0: every discovery is something to look into). `reads` in the order they were
 * read; `show` what each read adds besides its day and rating ('format', 'language').
 */
export function evidenceOf(f) {
  switch (f.kind) {
    case 'foundAgain': return f.writers.map((w) => ({ about: 'writer', name: w.writer, before: w.before, after: w.after, reads: w.reads || [] }));
    case 'seriesAgain': return f.series.map((s) => ({ about: 'series', name: s.series, before: s.before, after: s.after, reads: s.reads || [] }));
    case 'phases': return f.rows.map((r) => ({ about: 'phase', parts: r.parts, from: r.from, to: r.to, reads: r.reads || [] }));
    case 'runs': return f.runs.map((r) => ({ about: 'run', name: r.series, from: r.from, to: r.to, n: r.n, days: r.days, reads: r.reads || [] }));
    default: return f.evidence || [];
  }
}

/** How many books an evidence holds (a book read twice once). */
export const booksIn = (groups) => new Set(groups.flatMap((g) => g.reads.map((r) => r.book))).size;

/** A group's title, in Dutch or English; null when the discovery itself says it (one writer). */
export function evidenceTitle(g, lang = 'nl', labels = null, { guest = false } = {}) {
  const nl = lang === 'nl';
  const S = (a, b) => (nl ? a : b);
  const k = g.reads.length;
  switch (g.about) {
    case 'writer': return g.before == null ? null : `${g.name}: ${g.before} → ${g.after}`;
    case 'series': return `${g.name}: ${g.before} → ${g.after}`;
    case 'new': return S(`${era(g)}: ${k} van ${g.n} van een schrijver die nieuw was`, `${era(g)}: ${k} of ${g.n} by a ${guest ? 'new writer' : 'writer new to you'}`);
    case 'same': return S(`Dezelfde score (${g.n})`, `The same rating (${g.n})`);
    case 'other': return S(`Een andere score (${g.n})`, `Another rating (${g.n})`);
    case 'phase': return `${g.parts.map((p) => name(p, labels)).join(' + ')} (${era(g)})`;
    case 'share': return S(`${era(g)}: ${k} van ${g.n} boeken`, `${era(g)}: ${k} of ${g.n} books`);
    case 'before': return S(`Voor ${g.since}: ${k} boeken, gemiddeld ★ ${dec(g.average, lang)}`, `Before ${g.since}: ${k} books, ★ ${dec(g.average, lang)} on average`);
    case 'since': return S(`Sinds ${g.since}: ${k} boeken, gemiddeld ★ ${dec(g.average, lang)}`, `Since ${g.since}: ${k} books, ★ ${dec(g.average, lang)} on average`);
    case 'formats': return `${era(g)}: ${Object.entries(g.counts).filter(([, n]) => n).map(([f, n]) => `${n} ${byFormat(nl ? 'nl' : 'en', f, guest)}`).join(', ')}`;
    case 'run': return S(`${g.name}: ${g.n} boeken in ${g.days} ${g.days === 1 ? 'dag' : 'dagen'} (${g.from.slice(0, 4)})`, `${g.name}: ${g.n} books in ${g.days} ${g.days === 1 ? 'day' : 'days'} (${g.from.slice(0, 4)})`);
    case 'language': return S(`${era(g)}: ${k} van ${g.n} niet in ${LANGS.nl[g.language] || g.language}`, `${era(g)}: ${k} of ${g.n} not in ${LANGS.en[g.language] || g.language}`);
    default: return null;
  }
}
