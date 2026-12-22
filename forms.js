// What a form changed. A form shows a record as it was when it was opened; while it is open the record can
// change under it (another tab, a sync). So a form is read twice, as it opened and as it is saved, and only what
// differs between the two is written, on what the record is by now: a field nobody touched never puts an old
// value back. A field changed here and elsewhere holds what the form says (review of 3.27.3). The lists of a copy
// and its mark: places.js changeCopy; a review: reading.js saveReview. Pure, no DOM and nothing saved.
import { same } from './bulk.js';

/** Nothing said: absent, null, an empty text or an empty list are one thing. */
const orNull = (x) => (x == null || x === '' || (Array.isArray(x) && !x.length) ? null : x);
export const unchanged = (a, b) => same(orNull(a), orNull(b));

/** The fields of a form that were changed in it: `opened` and `said` are its values as it opened and now. A field emptied is null where `said` leaves it out. */
export function changedIn(opened, said) {
  const out = {};
  for (const key of new Set([...Object.keys(opened), ...Object.keys(said)])) {
    if (!unchanged(opened[key], said[key])) out[key] = said[key] ?? null;
  }
  return out;
}

/** A list of words (tags, categories) by now, with what the form added and without what it took off. */
export function wordsNow(now, opened, said) {
  const was = new Set(opened || []), is = new Set(said || []);
  return [...new Set([...(now || []).filter((x) => is.has(x) || !was.has(x)), ...[...is].filter((x) => !was.has(x))])];
}

/** A name in two languages, {nl, en}: the one changed in the form, and the other as it is by now. */
export const namesNow = (now, opened, said) => Object.fromEntries(['nl', 'en'].map((code) => [code, (unchanged(opened?.[code], said[code]) ? now?.[code] : said[code]) || '']));

/** Whether a form left the reading lists, {listId: {note}}, as they were: the same lists with the same notes, whenever the book was put there. */
export function sameLists(opened, said) {
  const plain = (on) => Object.fromEntries(Object.entries(on || {}).map(([id, entry]) => [id, String(entry?.note || '')]));
  return same(plain(opened), plain(said));
}

/**
 * What a book's form changed of the book `now`: its fields, ready to be written. A series, the number in it and the
 * label shown instead of that number go together: a book without a series has no number. A number changed here
 * brings its series along where that was taken off elsewhere meanwhile, and the other way round.
 */
export function bookChanges(now, opened, said) {
  const out = changedIn(opened, said);
  for (const key of ['tags', 'categories']) if (key in out) out[key] = wordsNow(now[key], opened[key], said[key]);
  if ('seriesNumber' in out || 'seriesLabel' in out) Object.assign(out, { seriesNumber: said.seriesNumber ?? null, seriesLabel: said.seriesLabel || '' });
  if (!['series', 'seriesNumber', 'seriesLabel'].some((key) => key in out)) return out;
  const numbered = orNull(said.seriesNumber) != null || !!said.seriesLabel;
  const taken = !now.series && ('series' in out || numbered);   // off the book by now: as the form has it, whole
  if (taken) Object.assign(out, { series: said.series || '', seriesNumber: said.seriesNumber ?? null, seriesLabel: said.seriesLabel || '' });
  if (!('series' in out ? out.series : now.series)) Object.assign(out, { seriesNumber: null, seriesLabel: '' });
  return out;
}

/**
 * What a form changed of the edition `now`. An audiobook has a length and no pages, paper and an e-book pages and
 * no length: the one that doesn't go with the format goes, and pages or a length typed here bring the
 * format they were typed for along, where that was changed elsewhere meanwhile.
 */
export function editionChanges(now, opened, said) {
  const out = changedIn(opened, said);
  if (!['format', 'pages', 'duration'].some((key) => key in out)) return out;
  const audio = (format) => format === 'audiobook';
  const typed = ['pages', 'duration'].some((key) => key in out && orNull(out[key]) != null);
  if (typed && !('format' in out) && audio(now.format) !== audio(said.format)) out.format = said.format;
  const format = 'format' in out ? out.format : now.format;
  if (audio(format)) out.pages = null;
  else if (format) out.duration = null;
  return out;
}
