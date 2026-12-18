# Your year in books, drawn: a plan

**Status, 2026-12-18:** planned on Michel's "Plan those four", from an outside proposal of 14
visualisations for the year deck (kept beside the repo as `Folio-year-in-review-visualisations.md`,
not committed). His three questions answered the same day. Release 1 (timelines and the
bookshelf) live as 3.2.0 since 2026-12-18. Release 2 (the rhythm card) live as 3.3.0 since
2026-12-18: tightened on his data to speak only where no other year was as far ahead or behind
(not merely 25 points off the middle: that fired in 13 of 22 years), and silent for years logged in
part (reads in fewer than 6 months). Release 3 (ups and downs, old friends, deck up to 10) live as 3.4.0
since 2026-12-18: a jump is said from 8 points (7 happened in most years, so it was no news);
a low run needs three different series or writers (one series falling is a slide); old friends
leave out the long wait's writer, and go when fewer than three remain. Release 4 (docs) done as
3.4.2: `docs/screenshots/year-deck.webp`, four 2024 cards, in the README and `docs/using.md`.
Nothing of the plan is left. This follows [year-wrapped-plan.md](year-wrapped-plan.md), whose deck
(`wrapped.js`, `wrapcards.js`) is live since 2.49.0.

## Why

The deck finds good things to say, but almost every card shows them the same way: a large line,
a sentence and covers. The proposal's point holds: some findings are better *seen* than read. A
curve that runs away from every other year, or a row of dots that starts in 1988, shows something
before the sentence says it.

Four were chosen for this plan, because the data for them is already there and each one makes a
card the deck can already show better:

1. **The year's curve** against his other years, on a new *rhythm* card.
2. **Writers over the decades**: a timeline of dots, on the *long wait* and *to the day* cards
   and on a new *old friends* card.
3. **Ratings over the year**: every rated book as a point across the year, on a new *ups and
   downs* card.
4. **The year as a bookshelf**: every book as its spine, in the order read, as the close.

What stays: 1080 × 1920, the deep dark colours, Fraunces and Instrument Sans, amber for the one
thing to look at, no boxes with one coloured edge, nothing that looks generated. Drawn on the
device, kept and sent nowhere, works signed out, Dutch first with four-digit counts.

## What the data allows (production, read-only, 2026-12-18)

- 1,474 dated reads, 1981 to 2026, in 40 years; 926 rated books, his average **★ 6.96**.
- Only years from 2012 have enough books for a curve: before that a year holds 1 to 20 books.
  Dates are real days (2025: 39 books on 34 different days), not one date per year.
- **Pages** are known for every paper book and e-book read since 2012 but one (2012); **hours**
  for every audiobook but two (2012, 2026). Enough for spine widths.
- **Covers:** every cover of a read since 2015 is on Folio's own server (761 of 761), so its
  colours can be read off the canvas. (`loadImage` only gives back pictures the canvas may read.)
- **Writers:** in 2025, 10 of 21 writers had been read in other years; six of them 10 years or
  more before (Pratchett from 1988, Abercrombie and Baxter 2009, Sanderson 2012, Erikson and
  Lynch 2014). In 2026, 14 of 40.
- **Ratings:** 2026 has 12 books in a row at ★ 8 or more (10 May to 15 July); 2024 also 12 (May
  to August); 2025's longest is 7. The largest jumps between one book and the next are 7 points:
  2025 *Duke* ★ 2 then *Fourth Wing* ★ 9.
- **The curve:** by 17 February he had read 44% of 2025's books. In the other years with 15
  books or more, the median share by that day is 7%; only 2023, 2022 and 2024 came near (45%,
  39%, 34%).

Which cards the deck shows now, per year: *long wait* in 7 of the 9 years checked (2013, 2015, 2017, 2021 to 2026), so a
timeline on it will be seen almost every year. *burst* and *silence* almost never: in 2025 they
scored 0.56 and 0.49 and were left out for stronger cards. A curve drawn only on them would
hardly ever be shown; hence the one *rhythm* card below.

## The four

### 1. The year's curve: the *rhythm* card

**Rule** (`rhythm`, replacing `burst` and `silence`): books only (comics apart, as before); days
with 5 or more finished reads are left out of anything said about pace, as now. It looks for
three things and says the strongest:

- **Ahead or behind:** the day of the year (from 30 January to 31 October) where this year's
  share of its books is furthest from the median of his other years (15 books or more). Said
  when the difference is 25 points or more: *Op 17 februari had je al 44% van je jaar gelezen.
  Meestal is dat dan 7%.* Behind: *Op 30 juni had je nog maar 26% gelezen …*
- **The sprint** (today's `burst`): six weeks holding 35% or more of the year.
- **The silence** (today's `silence`): the longest stretch with nothing finished, against his
  usual longest.

Score: the strongest of the three, plus a little for each other one that also holds (2025 has
all three). Family `pace`, so it never follows *binge* or *slide*.

**Picture:** January to December across, 0 to 100% of the year's books up; month initials under
it. Each other year with 15 books or more as a thin faint line; this year as a strong cream
line; the part the sentence is about in amber (the stretch up to the day, the six weeks, or the
flat silence). A dot and a small label at the point the sentence names. Shares, not counts: 2021
(222 books) and 2025 (39) are then the same height, and it is the shape that is compared.

### 2. Writers over the decades: timelines

**Picture** (one drawing function, three uses): years across, from the first year in the rows to
this year, a faint tick and year at each decade. One row per writer (or series, or book): a thin
line from the first read to the last, a dot for each year with a read, larger for two or more,
this year's dot in amber. The name above the row, left.

- **Long wait, a writer:** that writer's row, large, above the book's cover. The ten empty years
  are the picture.
- **Long wait, a reread:** the book's row: two dots, 23 years apart.
- **To the day:** the series' row, a dot per book, with the two dates the sentence names marked.
- **Old friends** (new rule `oldFriends`, family `time`): writers of this year first read 10 or
  more years before. Said when there are 3 or more: *Zes schrijvers van dit jaar las je al
  tien jaar of langer.* Up to 7 rows, the longest acquaintance first. Score by how many and how
  far back; it gives way to *long wait* when both are about one writer.

### 3. Ratings over the year: the *ups and downs* card

**Rule** (`ratings`, family `years`): books with a rating, at least 12 in the year. Three
things, the strongest said:

- **A run:** the longest run of books at ★ 8 or more in a row, said when it is 8 or more and the
  longest of his years or near it: *12 boeken op rij kregen een 8 of meer, van 10 mei tot 15 juli.*
  (The same for ★ 6 or less, when it is not a binge: the *slide* card already tells that one.)
- **A jump:** two books one after the other 7 points apart: *Na Duke (★ 2) kwam Fourth Wing (★ 9).*
- **A turn:** the second half of the year a point or more above or below the first, with 8 rated
  books in each.

Not when the deck already has a *slide* card for the same books.

**Picture:** the year across, ratings up (1 to 10); a faint level line at his own average (★ 7);
each book a small dot, above the line in cream, below it faint. The run, the jump or the two
halves in amber, with the covers of the books the sentence names beside their points.

### 4. The year as a bookshelf: the close

The close card keeps its year and its line (*39 boeken · 12.979 bladzijden · 218 uur geluisterd*);
under it, in place of the covers, the year's books as spines on shelves, in the order read.

- **Width** from length: pages, and for an audiobook its hours × 30 (about 9,000 words an hour,
  300 a page). One without either gets the year's median. At least 10 pixels.
- **Height** from the cover's shape (a taller cover, a taller book), within a narrow range.
- **Colour** from the cover: drawn small onto a canvas, the most common colour that is not near
  white or near black (both when there is nothing else). A book without a cover gets the tile
  colour with its title.
- **Title** up the spine in Instrument Sans when the spine is wide enough (26 pixels and up), in
  black or white, whichever reads on that colour.
- **Audiobooks** carry a thin band near the top of the spine in a lighter shade of its colour.
- **Books rated ★ 9 or 10** get a small amber mark under the spine (the *best* card has shown
  them just before).
- **Shelves:** a thin line under each row; as many rows as needed, the spines as large as fit
  (2025: three shelves; 2021, 222 books: about five). A month's initial under the shelf where its
  first book stands.
- **Comics** are not on the shelves: they lie flat in one pile at the end of the last shelf,
  a thin line each, with the count beside it (*143 comics*). This keeps the books, as the counts
  do, apart from a year of comics (2011: 20 books, 143 comics).

The spines and their places are worked out in `wrapped.js` (`shelfOf`, no canvas, tested); only
the colour and the drawing are in `wrapcards.js`.

## Building it

- **`wrapped.js`**: the rules `rhythm` (replacing `burst` and `silence`), `oldFriends` and
  `ratings`, and pure helpers for the pictures: `curveOf(reads, year)` (this year and the others
  as shares by day), `timelineOf(reads, who)` (years and counts), `shelfOf(reads, year)` (spines
  with width, height and row, month marks, the comics pile). The cards carry what their picture
  needs, so `wrapcards.js` does no counting.
- **`wrapcards.js`**: `drawCurve`, `drawTimeline`, `drawRatings`, `drawShelf`, and `spineColour(img)`.
- **Words** in `describe()`, Dutch and English.
- **Tests** in `tests/wrapped.test.mjs`, made-up reads: each rule fires on a clear case and stays
  silent on a near miss; `rhythm` ignores bulk days; `ratings` stays silent beside a *slide*;
  `oldFriends` gives way to *long wait*; `shelfOf` never puts a spine past the shelf's end, gives
  an audiobook its width from hours, and piles comics apart.

## Releases

Each on the session branch first; pictures of his own years go to Michel before anything goes
to `main`.

1. **Timelines and the bookshelf.** The two that change no rule: the timeline on *long wait* and
   *to the day*, the shelf as the close. Decks of 2021 to 2026 drawn headless from his data, sent
   as pictures.
2. **The rhythm card and the curve.** `burst` and `silence` become `rhythm`. Shown per year with
   which of the three it says and its score, beside the picture, as the findings were tuned in
   December.
3. **Ups and downs, and old friends.** The two new rules, tuned the same way; the deck takes up
   to 10 findings from here.
4. **Docs:** `docs/using.md` (Statistics), a screenshot, the release notes, the README.

**Done when:** each of the four, on his 2025 and 2026, shows something before the sentence says
it, and every card still saves as a picture.

## Questions for Michel, answered (2026-12-18)

1. **Comics on the shelf:** a flat pile at the end, as above. *Michel: "Comics in flat pile is OK."*
2. **Shares or counts** for the curve: shares of the year, as above (a 222-book 2021 would
   flatten every other line in counts). *Michel: "shares of the year."*
3. **Deck length:** up to 10 findings, from 7 (`deck()`'s `most`). The floor stays, so a quiet
   year still gets fewer cards, never filler. *Michel: "I'm fine with up to 10."*

## Left for later, from the proposal

- **The reading score** (books as strokes from start to finish): needs start days, which only a
  few hundred reads have (from Goodreads, and `fill_started`); `readsOf` doesn't carry `started`
  yet. Worth counting how many reads of 2025 and 2026 have one before planning it.
- **Your year in the history of literature:** needs the year a work first appeared, which Folio
  doesn't store (`published` is the earliest edition that isn't an audiobook).
- **Taste over the years** and **which year this one was most like**: for a year report to
  browse, beside the deck, not in it. Categories are complete since 2026-11-21.
- **Languages** as ribbons: most years are nearly all English; the *languages* rule already
  speaks only when a year differs.
- **A bookcase of all years** (one shelf per year): follows from `shelfOf` once the close is
  liked.
- Not to be made: the constellation (half the reads have tags, and it suggests one book led to
  another), planned against read (no history of To read before 2.54.0), and the year without X.
