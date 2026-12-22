// Every pairing of two books' places in a series, with what works.js seriesFrom makes of it: for series.test.mjs,
// and printed as JSON for the server's test (server/shelf/test_works.py), whose series_from must say the same.
import { pathToFileURL } from 'node:url';
import { seriesFrom } from '../works.js';

const NOT_THERE = undefined;
export const places = (names, numbers, labels) => names.flatMap((series) => numbers.flatMap((seriesNumber) => labels.map((seriesLabel) =>
  Object.fromEntries(Object.entries({ series, seriesNumber, seriesLabel }).filter(([, v]) => v !== NOT_THERE)))));

/** Also as nothing should be stored any more, but may be: a number of no series. */
export const EVERY = places([NOT_THERE, '', 'Hainish', 'Dune'], [NOT_THERE, null, 0, 1, 4, 4.5], [NOT_THERE, '', '4/5', 'special']);

export function* pairs() {
  for (const work of EVERY) for (const from of EVERY) for (const over of [false, true]) yield { work, from, over, made: seriesFrom({ ...work }, from, { over }) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) process.stdout.write(JSON.stringify([...pairs()]));
