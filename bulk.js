/*
 * Taking a change to many books back, also when some of them were changed since (by hand, by a
 * sync, by the booklog): what the change did goes, what came after it stays.
 */
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const copy = (x) => (x === undefined ? undefined : structuredClone(x));

/** The same content, whatever the order of the keys (a sync may write them in another one). */
export function same(a, b) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => same(a[k], b[k]));
}

// When a book was last changed is not something the change did.
const APART = new Set(['modified']);
const byId = (xs) => Array.isArray(xs) && xs.every((x) => isObj(x) && x.id);
/** The lists of the set `ids` in a {listId: entry} map. */
const among = (on, ids) => Object.fromEntries(Object.entries(on || {}).filter(([id]) => ids.includes(id)));
const STATUS = ['to-read', 'reading', 'read', 'abandoned'];
const NUMBER = ['seriesNumber', 'seriesLabel'], SERIES = ['series', ...NUMBER];

/**
 * `now` without what changed it from `before` to `after`. Facts are looked at one by one, those of
 * an edition too; one that says something else by now than the change made of it stays as it is.
 * The reads are taken as a whole: half of one state and half of another is a read that never was.
 * So is where a copy stands in an either-or set (`groups`, as in merge.js: each an array of list ids),
 * and what the book's reading list is: one of your own among its lists, or the one its reads speak of
 * (review of 3.27.0, 1.2).
 */
export function takenBack(before, after, now, { groups = [] } = {}) {
  const status = groups.find((g) => g.includes('read')) || STATUS;
  const places = groups.filter((g) => g !== status);
  const listed = (book) => { const r = (book.reads || []).find((x) => isObj(x?.listed)); return r ? [r.id, r.state] : null; };
  const own = (book) => among(book.lists, status);
  const moved = !same(own(after), own(now)) || !same(listed(after), listed(now))
    || (!same(before.reads, after.reads) && !same(after.reads, now.reads));
  // A series and the number in it are one fact, where the change was of the series: numbered since, it stays.
  const series = (book) => SERIES.map((key) => (book[key] === '' ? null : book[key] ?? null));   // 0 is a number
  const numbered = !same(before.series || null, after.series || null) && !same(series(after), series(now));
  // So are the number and the label shown instead of it, where the change was of those (review of 3.27.5).
  const number = (book) => series(book).slice(1);
  const renumbered = !same(number(before), number(after)) && !same(number(after), number(now));
  return facts(before, after, now, (key) => {
    if ((numbered && SERIES.includes(key)) || (renumbered && NUMBER.includes(key))) return copy(now[key]);
    if (key === 'reads' && moved) return copy(now.reads);
    if (key === 'lists') return listsBack(before.lists, after.lists, now.lists, groups, (set) => set === status && moved);
    if (key === 'editions' && byId(before.editions) && byId(after.editions) && byId(now.editions)) {
      const was = new Map(before.editions.map((x) => [x.id, x])), made = new Map(after.editions.map((x) => [x.id, x]));
      return now.editions.map((x) => (was.has(x.id) && made.has(x.id) ? editionBack(was.get(x.id), made.get(x.id), x, places) : copy(x)));
    }
    return back(before[key], after[key], now[key], key);
  });
}

function back(before, after, now, key = '') {
  if (same(before, after)) return copy(now);
  if (same(after, now)) return copy(before);
  if (key !== 'reads' && isObj(before) && isObj(after) && isObj(now)) return facts(before, after, now, (k) => back(before[k], after[k], now[k], k));
  return copy(now);
}

/** Every fact `now` or `before` has, as `of` gives it back. */
function facts(before, after, now, of) {
  const out = {};
  for (const k of new Set([...Object.keys(now), ...Object.keys(before)])) {
    const value = APART.has(k) ? copy(now[k]) : of(k);
    if (value !== undefined) out[k] = value;
  }
  return out;
}

/** A copy that is gone is in no place, so the two are one fact: moved since, it isn't gone again; gone since, it isn't back in its place. */
function editionBack(before, after, now, places) {
  const gone = (e) => e.have === 'gone';
  const went = gone(after) !== gone(now), moved = places.some((set) => !same(among(after.lists, set), among(now.lists, set)));
  return facts(before, after, now, (key) => {
    if (key === 'lists') return listsBack(before.lists, after.lists, now.lists, places, () => went);
    if (key === 'have' && moved && gone(before) !== gone(after)) return copy(now.have);
    return back(before[key], after[key], now[key], key);
  });
}

/** The lists of a book or a copy: each either-or set as a whole, any other list by itself. `stays(set)`: that one is as it is now, whatever its lists say. */
function listsBack(before, after, now, sets, stays) {
  const out = {};
  const done = new Set();
  for (const set of sets) {
    const [b, a, n] = [before, after, now].map((on) => among(on, set));
    Object.assign(out, copy(same(b, a) || stays(set) || !same(a, n) ? n : b));
    for (const id of set) done.add(id);
  }
  for (const id of new Set([...Object.keys(now || {}), ...Object.keys(before || {})])) {
    if (done.has(id)) continue;
    const value = back(before?.[id], after?.[id], now?.[id]);
    if (value !== undefined) out[id] = value;
  }
  // None left: no lists at all where there were none before, or are none now.
  return Object.keys(out).length || (before && now) ? out : undefined;
}

/** Whether something of the change stays because it was changed again since: `back` is what takenBack made. */
export function partly(before, after, back) {
  const left = (a, b, c, k) => {
    if (k === 'lists') { a ||= {}; b ||= {}; c ||= {}; }
    if (same(a, b) || APART.has(k)) return false;
    if (isObj(a) && isObj(b) && isObj(c)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].some((x) => left(a[x], b[x], c[x], x));
    if (k === 'editions' && byId(a) && byId(b) && byId(c)) return a.some((x) => { const y = b.find((e) => e.id === x.id), z = c.find((e) => e.id === x.id); return y && z && left(x, y, z, ''); });
    return !same(a, c);
  };
  return left(before, after, back, '');
}
