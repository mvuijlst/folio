// What looks wrong in how the books of a series are numbered and named (Needs attention, app.js
// openSlipsPage). Each slip has a key that says exactly what was seen, so "Right as it is" (`asis`
// on the series' word record) holds for that and nothing else: a third book on the number, or
// another book without one, is said again.
import { fold, twins } from './works.js';

/** The number a book shows in its series: what it is called there ("4/5"), else the number; '' for none. */
export const seriesNo = (b) => String(b.seriesLabel || (b.seriesNumber ?? ''));

/** A series' name for comparing: "Vrouwen in ’t Wit" is "Vrouwen in 't wit". '' where nothing is left of it (三体). */
const sameName = (name) => fold(name).replace(/ /g, '');

/**
 * The slips in the series of `books`, series by series:
 *   {kind: 'same', series, number, books, key}   more than one book with that number. Two that may be one book
 *                                                (works.js twins) are left to Possibly the same book.
 *   {kind: 'none', series, books, numbered, key} books without a number, where others of the series have one
 *   {kind: 'names', series, names, key}          one series under names that differ in no letter: [{name, n}], the fullest first
 * `asis(name)`: the keys said to be right on that series. `series` is where such a key is kept.
 */
export function seriesSlips(books, asis = () => []) {
  const series = new Map(), names = new Map(), out = [];
  for (const b of books) if (b.series) (series.get(b.series) || series.set(b.series, []).get(b.series)).push(b);
  for (const [name, members] of [...series].sort(([a], [b]) => a.localeCompare(b))) {
    const said = new Set(asis(name) || []);
    const by = new Map();
    for (const b of members) if (seriesNo(b)) (by.get(seriesNo(b)) || by.set(seriesNo(b), []).get(seriesNo(b))).push(b);
    for (const [number, held] of by) {
      if (held.length < 2 || held.every((a, i) => held.every((b, j) => j <= i || twins([a, b]).size))) continue;
      const key = `#${number}|${held.map((b) => b.id).sort().join('|')}`;
      if (!said.has(key)) out.push({ kind: 'same', series: name, number, books: held, key });
    }
    const without = members.filter((b) => !seriesNo(b) && !said.has(`-|${b.id}`));
    if (by.size && without.length) out.push({ kind: 'none', series: name, books: without, numbered: members.filter(seriesNo).length, key: without.map((b) => `-|${b.id}`) });
    const plain = sameName(name);
    if (plain) (names.get(plain) || names.set(plain, []).get(plain)).push({ name, n: members.length });
  }
  for (const group of names.values()) {
    if (group.length < 2) continue;
    const sorted = group.map((x) => x.name).sort(), key = `=|${sorted.join('|')}`;
    if (!(asis(sorted[0]) || []).includes(key)) out.push({ kind: 'names', series: sorted[0], names: [...group].sort((a, b) => b.n - a.n), key });
  }
  return out;
}

/** The keys of a series' `asis` with those of `slip` added. */
export const rightAsIs = (asis, slip) => [...new Set([...(asis || []), ...[slip.key].flat()])];

/** How many things to look at `slips` are: a number held twice, a name written two ways, each book without a number. */
export const slipCount = (slips) => slips.reduce((n, x) => n + (x.kind === 'none' ? x.books.length : 1), 0);

/**
 * What is known of a series (its word record: how long it is, what it is at Hardcover and Wikidata, what is
 * right as it is) when it goes on under the name `into`'s record is of: `into`'s where it says so, the rest from `from`.
 */
export function oneRecord(into, from) {
  const { id, kind, value, gone, modified, ...facts } = from || {};
  const both = (key) => [...new Set([...(from?.[key] || []), ...(into?.[key] || [])])];
  const out = { ...facts, ...into };
  for (const key of ['asis', 'notSame']) if (both(key).length) out[key] = both(key);
  return out;
}
