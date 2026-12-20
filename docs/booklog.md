# The booklog (boeken.tsuk.org)

The books of the booklog at [boeken.tsuk.org](https://boeken.tsuk.org) (the
[mvuijlst/boeken](https://github.com/mvuijlst/boeken) repository) can be brought into an
account's shelf:

```bash
cd server
venv/bin/python manage.py import_boeken /path/to/boeken --user NAME --dry-run   # what would happen
venv/bin/python manage.py import_boeken /path/to/boeken --user NAME
venv/bin/python manage.py import_boeken --user NAME --remove                    # undo
```

- Each post becomes a book on *To read*, *Reading*, *Read* or *Did not finish* (the list
  `abandoned`, as the booklog calls the status; the import makes it on the server when first
  needed), dated as in the booklog. A reread is the same book, not a second one:
  a book is one `rereadOf` group of posts.
- A book comes with its rating, series, how far along it is, and a link to its page in the
  booklog. Every read becomes a **review** of the book: the day it was read, the rating, the
  text (Hugo shortcodes for images and videos become plain Markdown), and which **edition** of
  the book it was of. A book that is not read yet gets its note as a review without a date. A
  read given up (`status: "abandoned"`) is marked so (`dnf`).
- **A post titled otherwise than the book** (a translation) is of an edition with that title.
- **Each post is of an edition** of the book (see [Books and their
  editions](using.md#books-and-their-editions)), with the publisher, year, pages or length,
  ISBN, language, format, people and cover that post states, nothing filled in from other
  posts. Which edition, in this order: the one its review already points at; for the post of a
  read not done yet, the book's main edition; an edition with the same facts that no post
  saying otherwise has claimed; otherwise a new one (`ed-<slug>`). An edition that no post
  describes (a copy in your library you never read) is left alone, and so is whatever only the
  app knows of an edition (the lists it is on, your own photograph).
- A booklog book that is already on the shelf (same ISBN) is joined with it and keeps its other
  lists and notes. A booklog book deleted in the app stays deleted.
- The book's title stays as the app has it while any post of the group has that title;
  otherwise it becomes the first post's.
- Covers are written as small images to `covers/boeken/` next to the app (the booklog's own are
  full-size) and served as plain files.
- The import and publishing (below) keep out of each other's way: whatever was changed in the
  app and is not published yet is left as the app has it; everything else follows the booklog.
  Other lists, notes and scanned books are never touched.

## Publishing back to the booklog

What is changed in the app about a booklog book is written back to the booklog, so
boeken.tsuk.org follows without anyone editing Markdown:

```bash
venv/bin/python manage.py sync_boeken --user NAME --dry-run   # say what would be published
venv/bin/python manage.py sync_boeken --user NAME             # fetch, publish, push, import
```

| In the app | In the booklog |
| --- | --- |
| a review is edited | its post gets the new text, rating and reading date (a date in another month keeps the old address as an alias) |
| an edition is changed | the posts of every read of it get the publisher, year, pages or length, ISBN, language and cover; an edition nobody read changes nothing there |
| an edition gets a publication line in words (*In words*) | `publication` on the posts of its reads, shown there in place of publisher, year and pages; imported back |
| what an edition is (paper, e-book, audiobook) changes | `format` on the posts of its reads; an audiobook gets its length instead of pages |
| the people of an edition change | `authors` and `roles` of the posts of its reads; someone new gets an author page, and people who didn't change keep the page they had |
| *To read* → *Reading* | the post's status, with progress started |
| the page reached changes (on the book's page) | `pagesRead` and a line in `progressLog` |
| a book being read moves to *Read* (*Mark as read*) | the post is finished: no status, the reading date, rating and text; a book finished straight from *To read* with its note made the review keeps that review's reading date (since 2.52.2; before, the day it was published), and a post that moves to another month keeps its old address as an alias |
| a review is written while the book is still on *Reading* | nothing yet: it is the read in progress, and goes along when the book is marked as read (since 2.49.1; before, a date said on it finished the post) |
| a read gets a start day, or another one (3.1) | `started: YYYY-MM-DD` on that read's post, under `date`; taken off when it is taken off in the app; imported back. A read finished, reviewed or reread in the app carries it along. Books whose state is from before 3.1 have theirs published once |
| a read book gets another dated review | a new post, a reread of the first, with the edition read that time |
| a read book goes back to *To read* or *Reading* | a new post, a reread of the first, with the facts and cover of the edition to be read (the audiobook, after the e-book); the posts of the reads before are left exactly as they are |
| a book being read is marked *Did not finish* | the post's status becomes `abandoned` |
| a book that was only marked as read gets its review later | that same post gets the text and rating: no reread is made of it |
| a book to read or being read is taken off every reading list (Reading unticked) | its post saying *to read* or *reading* is deleted (*Verwijderd: …*), as a read deleted; otherwise the import would put the book back on that list. Posts of reads that ended stay |
| a book to read is dropped | its post is deleted, with its cover and the author, tag and series pages nothing else uses. Never a book that was read: that is refused |
| *Remove from boeken.tsuk.org*, on a book or on one read | those posts are deleted (*Verwijderd: …*), with what nothing else uses; the book and its reads stay in the app and are never published again. When the first read's post goes, the next becomes the first |
| a book is deleted (it goes to the Trash) | nothing: its posts stay, in the Trash and after it is deleted for good |
| title or series change | the front matter of every read of the book (a read of an edition with a title of its own, a translation, keeps that title) |
| an edition has a title of its own | the posts of its reads carry it; the linter allows another title in another language (D-054) |
| a book is combined with another, or an edition with reads is made a book of its own | the posts are regrouped (*Samengevoegd: …*, *Gesplitst: …*): the earliest post the first read, the others rereads of it; a group that loses its first post gets the earliest left as its first. Of two posts waiting to be read, the book's own stays |
| the main edition changes (*I'm reading this one*) | the post of the read not done yet gets that edition's facts |
| categories or tags change | `categories` and `tags` on every read's post that has any, and the latest's; a new tag gets its page, and a category the booklog doesn't have is refused |
| the cover is replaced | the picture goes into `media/` and the post points at it (named apart from the covers there whatever the case: `bone-2.jpg` beside an old `Bone.jpg`); the same picture as one of the book's posts already has is named again, not put up a second time |
| a tag is merged, removed or given another Dutch name (Settings → *Words*) | one commit, *Woorden uit Folio*, once no post has the old tag: a merged tag's page goes and its address leads to the other, a removed tag loses its page, a renamed one gets the new title |

- **Only what changed is written.** Posts are edited line by line, as boeggn did, never
  re-serialised; a post nobody touched in the app stays byte for byte as it was. Each book is
  one commit, worded as the booklog's always were (*Uitgelezen: …*, *Voortgang … (p. 210)*).
- **Checked first.** Every post touched goes through the booklog's own `scripts/check_books.py`;
  what it turns down is not committed, and the book's page in the app says why.
- **Back from the booklog.** `#/book/<slug>` opens the book whose page in the booklog has that
  slug. The booklog's own edit link on a book's page (its *bewerkstand*, and the key *E*) points
  there, so a book is one step from its public page to where it is edited.
- **Not at once.** A book is published once it has been left alone for two minutes
  (`--delay`), so a tap on the wrong list can be undone before it is public.
- **Never over a newer change.** A run reads the books, publishes, then stores what it did
  (`save_row` in shelf/publish.py). A book saved in the app meanwhile is not overwritten: what
  publishing did is laid over the newer copy, which waits for the next run. The import that
  follows keeps the book's `modified` and stores the booklog's copy only if the app didn't save
  the book meanwhile; else it waits for the next run too (2.51.1: a review edited on the phone
  just after *Mark as read* was lost to the import's copy).
- **A read keeps its id.** When the import brings back the post of a read published from the
  app, the read keeps the id it had in the app. A device that changed the book before it heard
  it was published sends it back as it knew it; the server finds the read again by that id and
  keeps its link to the post, so the next import makes no second edition or read of it.
- **Begun, or the sentence.** A review begun in the app while reading is marked `begun`, which
  the post doesn't hold; the import keeps the mark while the read is undated, so *Mark as read*
  still finishes it as it is rather than opening the form as for the book's sentence. Words
  begun are never published (3.14.0): not as a new post's text (before, a book added to the
  booklog while being read took them for its note), nor onto a post the read already has.
- **When a read started** is the post's `started` (since 3.1; the day a read on *Reading*
  started is still the post's `date`). Until it is published the import keeps the app's (3.0.1),
  and the book stays pending: its state says what start days the posts hold (`starts`, tracks 5).
- **Not yet:** a review without a reading date on a book that is already read stays in the app.

## Adding a book to the booklog

A book that is only in the app (scanned, typed in) is never published by itself. Its page has
*Add to boeken.tsuk.org*, which asks what a post there needs: where you are with it (*To read*,
*Reading* or *Read*), the language of the edition, one or more of the booklog's categories, and
optionally tags. Saying yes there is what makes the book public; a few minutes later it has a
post of its own, and from then on it is a booklog book like the others.

- The post gets the book's title, authors, series, publisher, year, pages, ISBN and cover. A
  read book takes its first dated review along: reading date, rating and text. A book being
  read starts at the page the app has for it.
- Authors are matched to the booklog's author pages by name; an author it doesn't have yet
  gets a page, filed by surname (*Ursula K. Le Guin* → `le-guin-ursula-k`). New tags and a new
  series get their pages too. Categories are the booklog's own, fixed set.
- The cover is the picture you gave the book, or the catalogue's cover fetched once more at
  full size.
- A book the booklog already has (same ISBN, or the same title by the same author) is not
  added a second time: the app says which book on your shelf it is, to combine them there.
- A book with several editions goes in as its main edition; its other reads follow as
  rereads, each with the edition it was of.
- While a book waits to be regrouped (combined or split in the app), the import leaves it,
  and the groups of the books combined into it, as the app has them.

## Books with editions, and what a "version" was

Since Folio 2.0 a book on the shelf holds its editions (`editions`), and each read points at
the edition it was of; publishing and importing read a book through a flat view of it, the old
shape with the main edition's facts at the top and each read's edition beside it, so a post is
still a read and a group of posts still a book. Since 3.14.0 that view is made from the reads
(`works.booklog_view`) and says what each row is there: the book's note, words begun on the read
going on, a read and its state. What publishing and the import change goes onto the reads by id
(`works.onto_reads`): a read's post (`boeken`, `url`, `sum`), `local`, a read whose post went,
the book's own keys and editions; the rest stays as the app stored it (no read renamed, no
progress moved). Where the booklog changed a book's status or a read's words, the import's
result is converted back whole, as before. From 1.26 to 1.29 the audiobook of an e-book you
had was a second book on the shelf, *another version* (`versionOf`), whose posts were taken out
of the first book's group on import. That is gone: such a version is an edition of the book.

`manage.py to_works [--user NAME] [--dry-run]` converts a shelf (once, at the cut-over; a
second run changes nothing): every book in the old shape is upgraded, a version becomes an
edition of the book it was a version of (with its reads, and its reading status when it was
on *To read* or *Reading*), books with the same ISBN become one book (when at most one of
them is in the booklog), and books that only look alike are listed, not merged. A booklog
book that had nothing waiting to be published stays in step; one that had something waiting
still has that, and nothing else. While any book is still in the old shape, `sync_boeken` and
`import_boeken` refuse to run. The steps are in [work-edition-plan.md](plans/work-edition-plan.md),
section 8.

Settings, in `server/.env`: `BOEKEN_REPO_PATH` (a clone of the booklog that only this server
writes to, outside the web root), `BOEKEN_GIT_AUTHOR` (`Name <address>` for its commits) and
`BOEKEN_PUSH=1` (without it commits are made but not pushed, so nothing is public). For the
assistant: `OPENAI_API_KEY` and `OPENAI_MODEL`; without a key the app does not offer it. On the
server a systemd timer runs `sync_boeken` every two minutes.
