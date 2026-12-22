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

/**
 * `now` without what changed it from `before` to `after`. Facts are looked at one by one, those of
 * an edition too; one that says something else by now than the change made of it stays as it is.
 * The reads are taken as a whole: half of one state and half of another is a read that never was.
 */
export function takenBack(before, after, now, key = '') {
  if (same(before, after)) return copy(now);
  if (key && same(after, now)) return copy(before);
  if (key === 'reads') return copy(now);
  if (key === 'editions' && byId(before) && byId(after) && byId(now)) {
    const was = new Map(before.map((x) => [x.id, x])), made = new Map(after.map((x) => [x.id, x]));
    return now.map((x) => (was.has(x.id) && made.has(x.id) ? takenBack(was.get(x.id), made.get(x.id), x) : copy(x)));
  }
  if (isObj(before) && isObj(after) && isObj(now)) {
    const out = {};
    for (const k of new Set([...Object.keys(now), ...Object.keys(before)])) {
      const value = APART.has(k) ? copy(now[k]) : takenBack(before[k], after[k], now[k], k);
      if (value !== undefined) out[k] = value;
    }
    return out;
  }
  return copy(now);
}

/** Whether something of the change stays because it was changed again since: `back` is what takenBack made. */
export function partly(before, after, back) {
  const left = (a, b, c, k) => {
    if (same(a, b) || APART.has(k)) return false;
    if (isObj(a) && isObj(b) && isObj(c)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].some((x) => left(a[x], b[x], c[x], x));
    if (k === 'editions' && byId(a) && byId(b) && byId(c)) return a.some((x) => { const y = b.find((e) => e.id === x.id), z = c.find((e) => e.id === x.id); return y && z && left(x, y, z, ''); });
    return !same(a, c);
  };
  return left(before, after, back, '');
}
