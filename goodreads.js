// The CSV layout of a Goodreads export, which other reading sites import too: StoryGraph,
// BookWyrm, Hardcover, LibraryThing and Goodreads itself. One row per read, with the edition
// that was read (a book not read yet: one row, its main edition). The app (app.js exportGoodreads)
// gathers what each row says; how it is said there is decided here. Pure, no DOM and no network,
// so the tests (tests/goodreads.test.mjs) can run it.

export const COLUMNS = ['Book Id', 'Title', 'Author', 'Author l-f', 'Additional Authors', 'ISBN', 'ISBN13',
  'My Rating', 'Average Rating', 'Publisher', 'Binding', 'Number of Pages', 'Year Published',
  'Original Publication Year', 'Date Read', 'Date Added', 'Bookshelves', 'Bookshelves with positions',
  'Exclusive Shelf', 'My Review', 'Spoiler', 'Private Notes', 'Read Count', 'Owned Copies'];

const SHELF = { 'to-read': 'to-read', reading: 'currently-reading', read: 'read', abandoned: 'did-not-finish' };
/** The one shelf a book on reading list `status` goes on: to-read when it is on none, as Goodreads does with every book it is given. */
export const shelfOf = (status) => SHELF[status] || 'to-read';

/** A rating out of 10 as stars, by halves: a 7 is 3.5. 0 stars says "not rated" there, so the least is half a star. */
export const starsOf = (rating) => (rating == null || rating === '' ? 0 : Math.max(0.5, Math.min(5, Math.round(Number(rating)) / 2)));

const PARTICLES = new Set(['van', 'de', 'der', 'den', 'ter', 'ten', 'te', 'von', 'zu', 'du', 'des', 'le', 'la', 'di', 'da', 'del', 'della', 'el', 'al']);
/** Where the surname starts among the words of a name, its particles with it: 1 of "Ursula K. Le Guin" is not, 2 is. */
export function surnameAt(words) {
  let cut = words.length - 1;
  while (cut > 1 && PARTICLES.has(words[cut - 1].toLowerCase())) cut--;
  return cut;
}
/** "Ursula K. Le Guin" → "Le Guin, Ursula K.", the surname taking its particles along. */
export function lastFirst(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return words.join(' ');
  const cut = surnameAt(words);
  return `${words.slice(cut).join(' ')}, ${words.slice(0, cut).join(' ')}`;
}

/** A 13-digit ISBN as ISBN-10, where there is one ('' for 979-…). */
export function toIsbn10(isbn13) {
  if (!/^978\d{10}$/.test(isbn13 || '')) return '';
  const core = isbn13.slice(3, 12);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(core[i]) * (10 - i);
  const check = (11 - (sum % 11)) % 11;
  return core + (check === 10 ? 'X' : String(check));
}

const day = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? iso.slice(0, 10).replace(/-/g, '/') : '');
const quoted = (isbn) => (isbn ? `="${isbn}"` : '');   // as Goodreads writes them, so a spreadsheet keeps the zeros
const slug = (text) => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * One row. `x`: {title, series, number, writers: [name], others: [name], isbn13, rating (0–10), publisher,
 * format, pages, year, date (read on), added, lists: [{name, note}], status (the reading list), read, dnf, text, owned}.
 * The series goes in the title, "A Wizard of Earthsea (Earthsea, #1)", as Goodreads has it.
 */
export const rowOf = (x) => [
  '', x.series ? `${x.title} (${x.series}${x.number ? `, #${x.number}` : ''})` : x.title, x.writers[0] || '', lastFirst(x.writers[0]),
  [...x.writers.slice(1), ...x.others].join(', '), quoted(toIsbn10(x.isbn13)), quoted(x.isbn13),
  starsOf(x.rating), '', x.publisher || '', { ebook: 'ebook', audiobook: 'Audiobook' }[x.format] || '', x.pages || '', x.year || '', '',
  day(x.date), day(x.added), x.lists.map(({ name }) => slug(name)).filter(Boolean).join(', '), '',
  x.read ? (x.dnf ? 'did-not-finish' : 'read') : shelfOf(x.status), x.text?.trim() || '', '',
  x.lists.filter(({ note }) => note).map(({ name, note }) => `${name}: ${note}`).join('; '), x.read ? 1 : 0, x.owned ? 1 : 0,
];

const cell = (v) => { const text = String(v ?? ''); return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text; };
/** The file: the columns' names, and a line per row. */
export const csvOf = (rows) => `${[COLUMNS, ...rows].map((row) => row.map(cell).join(',')).join('\n')}\n`;
