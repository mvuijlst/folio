# The app on reads: a plan

From the outside review of 3.7.0 (section 4: Work, Edition, Reading, Review, Synopsis and
Publication as separate concepts) and Michel's request of 2026-12-19: *"write a plan for the app on
reads, if this takes into account books I have possibly read but not logged, books on the to read
list, books like cooking books and dictionaries that are more reference works than books to read
from cover to cover, etc."* Status: **decided, 2026-12-19** (answers at the end): the cases he named first (stage 4), then stages 1 to 3. Stage 4 built as 3.10.0: *Read, I don’t know when*, a year-only date, the Reference mark with its proposals; To read needed nothing yet (a planned read without a copy comes with stage 3). Stage 1 built as 3.11.0: the operations on reads in reading.js, the app's calls through toReads/fromReads, the same book as before on every sequence of up to three steps (27,797 runs; ten differ only before the sync stores them, the start day of a read finished with its date cleared, which the round trip folds into the list entry when the two are equal); `fromReads` keeps a read that says nothing when no list speaks of it (a book given up, when not known), on both sides. Stage 2 built as 3.12.0: `works.js readsView` (toReads once per version of a book) and everything that looks at a book's history reading it; checked on a copy of his shelf (4,026 books) against 3.11.0: the reading lists of every book, the year deck of five years, Over the years, the journal (all and 2020), last read, years read, review begun and the exports' reads the same in node; in the browser 46 views (13 places and filters, list and every Statistics form), both exports and twelve book pages the same. Stage 3 built as 3.13.0: books stored as reads on the device (the old copy in a database of its own, `bookscan-kept`, rather than a store with the version raised), sync schema 5, the server storing a book as it comes and giving it out as stored, `merge.js` keeping one listed read, backups format 2. Found on the way: the kept shape could not say a read finished with words alone (no day, no rating), which it took for the sentence; `fromReads`/`from_reads` now mark it (`read: true`) where it would be, so every path through the kept shape (the server's jobs, the booklog) keeps it, and every book kept before comes back the same; and words alone are the note only where the app writes them as one, as 3.12 showed them. Checked on his shelf as in stage 2, plus the actions, an old backup restored and the two-device journey. Stage 5 built as 3.14.0 (it earned it: publishing still guessed between the note and words begun, and could publish words begun as a new post's text): publishing and the import read a view made from the reads that says what each row is (`works.booklog_view`), and write onto the reads by id (`works.onto_reads`); their planning and merging still speak the flat view, which the tests (1,100 lines) hold to. The plan is done.

## Where it stands

| Concept | Where Folio is |
|---|---|
| Work / Edition | apart since 2.0: a book and its copies |
| Reading | one record per read on the server and in sync since 3.0 (state, days, edition, progress) |
| Review | on its read, on the server |
| Synopsis | `synopsis` on the book, on the server |
| Publication | the booklog post's fields on the read (`boeken`, `url`, `sum`), and the book's page on it (`boeken`, `boekenState`) |

What is left is **the app itself**. On the phone and the computer a book is still kept in the
shape before 3.0: `reviews` plus the reading lists (`to-read`, `reading`, `read`, `abandoned`)
plus progress on the book. It is turned into reads at its edges: sync (`asReads`/`asKept`), the
book's page and the journal (`toReads` on every drawing), and on the server `Book.data` for
publishing and the import. In the app:

- `app.js` reads `reviews` in 47 places and the reading lists in 91;
- `reading.js` does every operation on a read on that shape, finding the read by id;
- `merge.js` merges two copies of a book by review id; backup files hold that shape; `site.js`
  (the public library) reads the lists.

All three bugs of the review of 3.7.0 came from this layer: *Mark as read* took the book's
sentence for the review begun, a book given up without words lost its read, and the journal
didn't follow *Year read*. Each was a guess between rows that look alike in the old shape and are
different things in reads.

## His shelf, measured (production, read-only, 2026-12-19)

4,009 books (17 more in the Trash).

| | Books | |
|---|---:|---|
| No read at all, no reading status | 2,402 | 60% of the shelf; 538 of them have a sentence |
| … of which comics | 466 | |
| … cooking, design, art, computing, language (`koken`, `design`, `kunst`, `informatica`, `taal`) | ≈395 | |
| … everything else (novels, history, science…) | ≈1,540 | most read, never logged: unlogged is not unread (2026-11-19) |
| On *Read* | 1,478 | 1,513 finished reads |
| … read, when unknown (a finished read without a date) | 49 | 50 such reads; none has a booklog post |
| On *To read* | 120 | 103 with a to-read post on the booklog, 108 with a sentence, none read before |
| On *Reading* | 9 | each with its progress (pages, time left, percent) |
| Read more than once | 32 | |
| Given up | 0 | *Did not finish* has not been used on production yet |

Dates of reads are a whole day (1,463) or none (179); no read says only a year or a month,
though the app already reads such a date (the journal puts it under its year).

What already marks a book as something to look things up in: the tags *kookboek* (20),
*woordenboek* (12), *encyclopedie* (5), *naslagwerk* (2), *natuurgids*, *game-guide*; the category
*koken* (137); the *Kitchen* place. The category is not enough on its own: the three books in
*koken* that are on *Read* are food writing read from start to end (*Kitchen Confidential*,
*Medium Raw*, *A History of Food in 100 Recipes*). Poetry (*poezie*, 8) is read, not consulted:
*The Odyssey* and *Les Fleurs du Mal* are on *Read*.

The book's own `rating` (1,383 books) is a copy of its latest rated read's, for sorting and the
booklog; one book differs.

## What a book is, on reads

The shape is 3.0's: a book has `reads[]`, each with an `id`, `ed`, `state` (*planned*, *reading*,
*finished*, *abandoned*), `started`, `date`, `progress`, `review` and its post, and `synopsis` on
the book. The plan does not change it. What it adds is how each kind of book Michel named lives in
it, because a book is not always something read once from the first page to the last.

1. **A book without reads says nothing.** It is on none of *Reading*, *To read* or *Read*, as now.
   It is never shown or counted as unread: there are no "unread" figures, as decided on
   2026-11-19. The charts, the journal, the calendar and Over the years count dated reads, as now.
   Nothing here asks him to log the 2,402.

2. **Read, when unknown.** For a book read but never logged, a finished read without a date: the
   49 books that have one already work this way. What is new is a quick way to say it:
   - *Read, I don't know when* on a book's page, beside *Mark as read*, and in *Edit selected* for
     many books at once (all of Discworld, a run of comics, a shelf of history);
   - the book goes on *Read* and counts in "books" on the stats, never in a year: not in the
     charts by year, the journal, the calendar, Your year in books or Over the years;
   - it gets no post on the booklog, which holds what was read *when* (decided
     2026-11-20); giving it a date or words later makes it a read like any other, published or not
     as he chooses.
   - **Optionally, roughly when**: a year only (`1995`), for a read remembered by its year. It
     would count in that year where a year is enough (*Year read*, Over the years) and never on
     a day (journal, calendar). See question 2.

3. **To read is a planned read.** A book on *To read* has one read in state *planned*, which holds
   its to-read post on the booklog (103 have one) and nothing else.
   - *Start reading* turns that same read into *reading* (same id, same post, which moves on the
     booklog from to-read to reading as now); *Mark as read* finishes it.
   - Dropping a book from *To read* deletes the planned read, and with it its page on the booklog:
     the one case where taking something away in Folio removes a post (decided 2026-11-20).
   - Planning to read a book again adds a planned read beside the ones before; they are left as
     they are, and their ratings and words stay theirs.
   - A book wanted but not owned (To read is the wishlist) has a planned read with no edition
     until a copy is chosen or bought.
   - The sentence about the book is the book's (`synopsis`), not the planned read's, so it stays
     when the read starts, ends or is dropped (108 of the 120 have one).

4. **Reference works: used, not read.** Cookbooks, dictionaries, encyclopedias, field guides,
   manuals: books you look things up in. Proposed: a mark on the book, *Reference*
   (*Naslagwerk*), not a read state, and never worked out from the category by itself.
   - Its page shows no *Start reading* or *Mark as read* at the top; they stay in its menu, since
     a cookbook can be read from start to end (*Kitchen Confidential*).
   - Nothing that asks about reads asks about it: *Needs attention*, a later sweep for books read
     but not logged, the *Read, I don't know when* proposal in bulk.
   - A read of it, when there is one, counts like any other.
   - It is a filter (*Reference*, and its "not"), so the shelf can show the cookbooks together
     wherever they stand, and leave them out of everything else.
   - It is proposed for him to confirm, as categories were (*Propose categories*): the books
     tagged *kookboek*, *woordenboek*, *encyclopedie*, *naslagwerk*, *natuurgids*, *game-guide*,
     and the *koken*, *taal* and *informatica* books without a read. Not poetry.

5. **Comics** live as every other book. 466 of them have no read, which is case 1 or 2; Over the
   years keeps them out, as it does now.

6. **Rereads and books given up** are as since 3.0 and 3.8: each read its own, with its own
   review and days; giving up keeps the read, dated the day it was given up.

7. **What the lists become.** *Reading*, *To read*, *Read* and *Did not finish* are worked out from
   the book's latest read (a book is on *Reading* because its latest read is *reading*) and are no
   longer stored, so they can't disagree with the reads. Places (*Bibliotheek*, *Kitchen*, the
   other lists on copies) and ownership (*keep*, *can go*, *gone*) stay what they are: where a
   copy is and whether it stays, not reads.

8. **The book's `rating`** stays a copy of the latest rated read's, worked out, never edited on its
   own; the one book that differs is looked at by hand.

## Stages

Each is a release of its own on a branch, and goes to `main` only after he says so. The first
three change nothing he sees; the fourth is what he asked for.

1. **The operations on reads.** `reading.js` works on a book with reads: start, plan, drop a plan,
   progress, draft, finish, give up, *read, when unknown*, edit a read's review by id. The app
   still keeps the old shape, so for now each operation goes in and out through
   `toReads`/`fromReads`, and must give the same book as today's code. Tests on
   `tests/fixtures/reads/` and on fixtures for each case above.

2. **The app reads reads.** Everything that looks at a book's history does it on reads: the
   reading lists (`shelves`), *Year read* and the other filters on a read, the charts, Your year
   in books, Over the years, the journal and the calendar (no `toReads` on every drawing), the
   book's page, the export, the public library. Still stored in the old shape. Checked on a copy of
   his shelf: every list, count and chart the same before and after.

3. **Stored as reads, and the cut-over.** IndexedDB holds reads (its version raised, the books
   converted on opening, the old copy kept in a store of its own for one version); sync sends reads
   as they are; `merge.js` merges reads by id, as the server already does; backup files are written
   with reads and old ones still read. As for 2.0 and 3.0: a backup first, the sync schema raised so
   an older copy is told to update before it syncs, the two-device journey test in the deploy, and
   his whole shelf checked to come back the same (`manage.py check_reads`).

4. **The cases he named**, each on his yes: *Read, I don't know when* (book page and *Edit
   selected*) and, if he wants it, a year only; *Reference* with its filter and the proposals;
   To read as described in 3 (mostly true already: checked against the booklog's to-read posts).
   These don't depend on stages 1 to 3 and could come first (question 5).

5. **The booklog code on reads** (publishing and the import, about 2,000 lines on the server):
   only if it earns it. In 3.0 the two shapes were shown to be exact copies of each other, so it can
   go on reading `Book.data` for as long as nothing breaks there.

**Done when:** no reading list is stored apart from the reads; the app calls `toReads`/`fromReads`
only for old files and old copies; his whole shelf comes back the same through the cut-over; a
review can no longer be taken for the book's sentence, or a read lost by giving up, because the
shape has no row that could be either.

## Risks

- **His words.** Reviews have been lost before (*The Fisherman*, *Spread Me*). Stage 3 keeps the
  old copy on the device for one version, keeps the overruled-copy rule of 2.52 and the per-book
  history of 2.54, and is checked on a copy of production before it goes out.
- **Two devices on two versions** during the cut-over: handled as in 3.0, by the sync schema.
- **Size.** Stages 1 to 3 are about as large as 3.0 was. Stage 4 is small and could ship first.

## Questions for Michel, answered (2026-12-19)

1. **Read, I don't know when.** Do you want a quick way to mark books as read without a date, on a
   book's page and for many at once? Should they show on *Read* (the 49 do now)? *Michel: "yes".*
2. **Roughly when.** Should a remembered read be able to say only its year (*about 1995*), and
   count in that year on *Year read* and Over the years, though never on a day? *Michel: "yes".*
3. **Reference works.** A mark on the book (proposed), or is your *Kitchen* place, a tag, or a
   category enough? Which kinds: cookbooks, dictionaries, encyclopedias, field guides, manuals; art
   and design books? *Michel: "mark".* Which kinds: the ones proposed above, confirmed book by
   book when the marks are proposed.
4. **To read without a copy.** A planned read with no edition until you have one: fine? *Michel: "fine".*
5. **Order.** The cases you named first (small, visible, stage 4), or the move to reads first
   (stages 1 to 3, nothing visible)? *Michel: "cases first".*
