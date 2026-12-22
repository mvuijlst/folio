// What a search finds, and why: the search box of a place, a saved search, and the sheets that
// ask for a book (Combine, Whose cover is this?) all go through this.
//
// What is typed is taken apart into words, and a book is found when every one of them occurs
// somewhere in what it says of itself, in any order: "pratchett guards". Words between quotes
// are one phrase, letter for letter: "the last hero". Capitals, accents and curly quotes make no
// difference.
//
// Pure functions only, no DOM: the app imports them, and so do the tests (node --test tests/).

/** For comparing: no case, no accents, and one kind of quote, apostrophe and hyphen. */
export const fold = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[‘’‛′]/g, "'").replace(/[“”„‟«»]/g, '"').replace(/[‐‑‒–—]/g, '-');

/** What is typed → what each has to occur: its words, and its phrases between quotes. A phrase
    still being typed runs to the end; a quote inside a word (12") is part of the word. */
export function asked(query) {
  const out = [];
  for (const [whole, phrase] of fold(query).matchAll(/"([^"]*)(?:"|$)|\S+/g)) {
    const part = (phrase ?? whole).replace(/\s+/g, ' ').trim();
    if (part && !out.includes(part)) out.push(part);
  }
  return out;
}

/** Does a text, folded, have everything that is asked? */
export const has = (parts, text) => parts.every((part) => text.includes(part));

/**
 * All a search looks through in a book, folded once: `text` is everything, `shown` what its row
 * can show, and the rest what it can't: the original title, tags and categories
 * ([{slug, words}], `words` every way of writing it, in both languages), and the reviews. Between one
 * fact and the next stands a line break, which nothing typed has (asked): a phrase is found within one
 * fact, never from the end of the author into the review (review of 3.27.0, 1.4).
 */
export function fields(book, { editions = [], notes = [], reviews = [], tags = [], categories = [] } = {}) {
  const join = (list) => list.filter((x) => x != null && x !== '').map((x) => fold(x).replace(/\s+/g, ' ')).join('\n');
  const head = join([book.title, book.author, book.series, ...notes]);
  const copies = join(editions.flatMap((e) => [e.title, e.publisher, e.publication, e.isbn, e.date, ...(e.people || []).map((person) => person.name)]));
  const words = (list) => list.map(({ slug, words }) => ({ slug, words: join(words) }));
  const out = { shown: `${head}\n${copies}`, original: join([book.originalTitle]), tags: words(tags), categories: words(categories), review: join(reviews) };
  out.text = [head, out.review, copies, out.original, ...out.tags.map((x) => x.words), ...out.categories.map((x) => x.words)].join('\n');
  return out;
}

/** Is the book of these `fields` found? (With nothing asked, every book is.) */
export const finds = (parts, of) => has(parts, of.text);

/**
 * Why a book was found, as far as its row can't show it: [{kind: 'original'}, {kind: 'tag', slug},
 * {kind: 'category', slug}, {kind: 'review'}], each once. A word the row shows needs no reason.
 */
export function why(parts, of) {
  const out = [];
  for (const part of parts) {
    if (of.shown.includes(part)) continue;
    const among = (list) => list.find((x) => x.words.includes(part));
    const tag = !of.original.includes(part) && among(of.tags), category = !tag && among(of.categories);
    const reason = of.original.includes(part) ? { kind: 'original' }
      : tag ? { kind: 'tag', slug: tag.slug }
        : category ? { kind: 'category', slug: category.slug }
          : of.review.includes(part) ? { kind: 'review' } : null;
    if (reason && !out.some((x) => x.kind === reason.kind && x.slug === reason.slug)) out.push(reason);
  }
  return out;
}
