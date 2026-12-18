# Reading records (3.0): a plan

From the outside review of 2.52.2 (section 2). Status: **decided, 2026-12-18** (answers at the end). Stage 1 built as 2.58.0; stages 2 to 4 as 3.0.0.

## What is wrong now

A book's `reviews` hold several different things under one shape `{id, ed, date, rating, text,
dnf, begun, boeken, url, sum}`:

| What it really is | How it is told apart today |
|---|---|
| a finished read, with or without words | `date` set |
| a read given up | `date` and `dnf` |
| a review being written while reading | no `date`, `begun` |
| the book's one sentence (from the assistant, or typed when it went to the booklog) | no `date`, no `begun`, `text` |
| a to-read or reading post on the booklog with words on it | no `date`, `boeken`, `text` |
| a reread | a second item with its own `date` |

Which read is open, and how far along, is not on the read at all: it is the book's lists
(`to-read`, `reading`, `read`, `abandoned`) and its `pagesRead` / `durationLeft`. Every recent
loss came from guessing between these rows: *The Fisherman* (a draft written into a detached
copy), *Spread Me* (the import's copy stamped newer than a phone's review), *Light from
Uncommon Stars* (a to-read post's text taken as the review of a finished read, dated the day it
was published).

The booklog already has the right shape: **one post per read**, each with its own status
(to-read, reading, read, abandoned), day, rating and text. The app flattens that into
reviews-plus-lists and the import and publishing unflatten it again.

## The shape proposed

```
book (work)
  synopsis      the one sentence about the book; not your opinion
  reads[]       one per time you (mean to) read it
    id, ed      which edition
    state       planned | reading | finished | abandoned
    started     day it went to reading (optional)
    date        day it was finished or given up
    progress    {pages} or {left} while reading
    review      {text, rating, draft: true while unfinished} or absent
    boeken, url, sum   its post on the booklog
  editions[]    as now
```

- *Mark as read* finishes the open read: `state: finished`, `date` today; its draft review, if
  any, stops being a draft. Nothing is guessed from undated text.
- A review written weeks later goes on the read it is about (the latest finished one, or the
  one chosen when there are several). A finished read without a review is simply that.
- Starting a reread adds a read in `reading`; the earlier ones keep their reviews.
- The reading lists stay, but they are worked out from the latest read's state (a book is on
  *Reading* because its latest read is `reading`), so the two can't disagree.
- The book's sentence is `synopsis`. On the booklog it is the text of a post that has no
  review yet (to-read, reading), as it is now. Publishing reads it from there, not from an
  undated review.

## Stages

1. **Shapes and the upgrade, on their own.** `works.js` / `works.py` learn v3: `upgradeReads`
   from today's reviews + lists to reads, and back (`flattenReads`, for the booklog and old
   exports). Fixtures from the real cases: Light from Uncommon Stars, Spread Me, The
   Fisherman, a reread, a DNF, a begun review, a book with only a sentence, a to-read post with
   text, the Goodreads books with half stars. Tests that a whole production backup upgrades
   and flattens back to the same booklog posts. No behaviour changes.
   *Built as 2.58.0: `toReads`/`fromReads`, `to_reads`/`from_reads`, tests/fixtures/reads/,
   `manage.py check_reads`. On production's 4,012 books (2026-12-18) all come back the same.
   Found on the way: no book has a `begun` or `dnf` review yet; 652 sentences (537 on books
   without a status, 111 as the text of an open post); 45 read books without any review; one
   book with two sentences (the combined Jommeke), whose second becomes an undated read.*
2. **The server.** Sync stores v3; `publish.py` and the import (`boeken.py`) read and write
   reads directly: a post is a read. The history (2.54) and the merge (2.55) match reads by id,
   as they do reviews.
   *Built in 3.0.0: the server stores reads (`Book.stored`, migration 0007), and `Book.data`
   gives every part of the server the book as before, exactly (all 4,117 rows of production);
   the history converts its copies. Publishing and the import were **not** rewritten on reads:
   once the old shape could hold all a read has (a review's `started`, a list entry's
   `started`, any key of a review it doesn't know) the two shapes are exact copies of each
   other, and rewriting 600 lines of booklog code would have changed nothing they do.*
3. **The app.** A book's page lists reads, each with its state, dates, edition and review;
   *Start reading*, *Mark as read*, *Did not finish* act on the open read; the review form is
   the read's. Stats and *Your year in books* count reads.
   *Built in 3.0.0: the book's page lists reads (`W.toReads`); *Mark as read* and *Did not
   finish* keep the day it started; *Start reading* starts at 0. Statistics already counted
   dated reads, given-up ones apart. The review form is still the review's.*
4. **Cut-over**, as 2.0 was (see [cutover-2.0.md](cutover-2.0.md)): a backup, the upgrade run
   on the server, the sync schema raised so a copy older than 3.0 is told to update before it
   syncs, the booklog checked post by post against the flattened copy before and after.
   *Built in 3.0.0: sync schema 4 carries reads; migration 0007 converts on deploy (3 s on a
   copy of production, no book's `modified` or `changed` touched); `fill_started` fills past
   start days from the booklog's git history; publishing as a dry run planned the same on the
   copy before and after the conversion.*

Each stage is its own release on a branch, and goes to `main` only after you say so.

## Decisions needed

1. **The sentence.** Is it right that the assistant's sentence (and the one typed when adding a
   book to the booklog) is the book's `synopsis`, separate from any review, and that it stays
   the text of to-read and reading posts until there is a review?
2. **A personal note.** Do you want a private `note` on the book at all (never published), or
   is that what tags and list notes already do?
3. **Progress per read.** Pages read / time left belong to the read (a reread starts at 0). Fine?
4. **Started.** Record the day a read starts (when it goes to *Reading*)? The booklog has it as
   the reading post's day; the app throws it away now.
5. **Old copies.** After the cut-over, a device still on 2.x can't sync until it updates (it
   says so), as after 2.0. Acceptable?

### His answers (2026-12-18)

1. **Yes**: the sentence is the book's `synopsis`, apart from any review, and stays the text of
   to-read and reading posts until there is a review.
2. **No** private note: tags and list notes do that. (Dropped from the shape above.)
3. **Yes**: progress belongs to the read; a reread starts at 0.
4. **Yes**: a read records the day it started (`started`), as the booklog's reading post has it.
   Past reads get theirs from the booklog's git history (his suggestion): the commit that put a
   post on *Reading* (`Lezende: <title>`, `Herlezen …`, or the first commit whose front matter
   says `status: reading`) is the day it started. The history begins on 2026-07-07 (33 *Lezende*
   and 11 *Herlezen* commits in the local clone of 2026-11-20); reads before that stay without a
   start day. Done at the cut-over, on the server's own clone, which is current.
5. **Yes**: after the cut-over a 2.x copy can't sync until it updates.
