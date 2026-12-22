# Decision log

What was decided in Folio, when, and why, oldest first. It includes what was later reversed, replaced or dropped. Reconstructed on 2026-12-21 from the commit messages, the plans in [plans/](plans/), the outside reviews, the booklog's own decision log, and notes kept during the working sessions. Where Michel's own words were recorded, they are quoted.

Each entry has a number (F-001…), a date, its status and the version it shipped in.

- **In force**: still how Folio works.
- **Superseded by F-…**: replaced by a later decision.
- **Reverted**: undone.
- **Dropped**: decided against, sometimes after it was built.
- **Done**: a one-off job.

*Claude's call* marks a choice Claude made and told Michel about, rather than one he made.

The booklog (boeken.tsuk.org) keeps its own log, `boeken/docs/decisions.md`, numbered D-001 to D-057. Booklog decisions that Folio made or caused are summarised here with their D-number.

When a decision is made, add an entry at the end with the next number. When a later decision changes an earlier one, change the earlier entry's status to point to it.

## Index

| # | Date | Decision | Status |
|---|---|---|---|
| [F-001](#f-001) | 2026-11-14 | One books app instead of three | in force |
| [F-002](#f-002) | 2026-11-14 | An offline PWA that catalogues books by barcode | in force, except the cover OCR ([F-060](#f-060)) |
| [F-003](#f-003) | 2026-11-14 | Read the printed ISBN beside a shop barcode, strictly | in force |
| [F-004](#f-004) | 2026-11-14 | Installed copies pick up a new deploy by themselves | in force |
| [F-005](#f-005) | 2026-11-14 | Every push deploys to the VPS from GitHub Actions | in force (from `main` only since [F-056](#f-056)) |
| [F-006](#f-006) | 2026-11-14 | Optional accounts that sync the shelf | in force; the conflict rule is superseded by [F-154](#f-154) and [F-159](#f-159) |
| [F-007](#f-007) | 2026-11-14 | Lists of books, with either-or sets and a note per book | in force, reshaped by [F-032](#f-032) and [F-052](#f-052) |
| [F-008](#f-008) | 2026-11-14 | Rename to Folio; English or Dutch is the user's choice | in force |
| [F-009](#f-009) | 2026-11-14 | Import the booklog, repeatably | in force (it now runs inside [F-014](#f-014) and works on reads since [F-176](#f-176)) |
| [F-010](#f-010) | 2026-11-14 | Reviews on the book, a page per book, three views | views in force; reviews superseded by [F-162](#f-162) |
| [F-011](#f-011) | 2026-11-14 | Covers kept on the server, from known sources only | in force; sources widened by [F-136](#f-136) |
| [F-012](#f-012) | 2026-11-14 | A series is the books that share a series name | in force |
| [F-013](#f-013) | 2026-11-14 | Replace a cover by pasting, dropping or choosing | in force; the copy inside the record was removed by [F-147](#f-147) |
| [F-014](#f-014) | 2026-11-14 | Folio publishes its changes to the booklog by itself | in force |
| [F-015](#f-015) | 2026-11-14 | A new book reaches the booklog only through an explicit step | in force, made stricter by [F-068](#f-068) |
| [F-016](#f-016) | 2026-11-14 | "The assistant": boeggn's AI intake, inside Folio | in force |
| [F-017](#f-017) | 2026-11-14 | Back works the same everywhere | in force, refined by [F-090](#f-090) and [F-129](#f-129) |
| [F-018](#f-018) | 2026-11-14 | Each read carries the edition read, with its own cover | superseded by [F-052](#f-052) |
| [F-019](#f-019) | 2026-11-14 | Folio is a share target | in force |
| [F-020](#f-020) | 2026-11-14 | Fixed reading lists, each offering the next step | in force; the lists became derived from reads in [F-174](#f-174) |
| [F-021](#f-021) | 2026-11-14 | boeggn retired; the booklog's edit link opens Folio (D-052) | in force |
| [F-022](#f-022) | 2026-11-14 | Turn from book to book; empty lists leave the menu | in force |
| [F-023](#f-023) | 2026-11-14 | Progress as a percentage too | in force |
| [F-024](#f-024) | 2026-11-14 | The look comes from his picture, and nothing may look AI-made | in force |
| [F-025](#f-025) | 2026-11-15 | Calmer and squarer; colours that mean something | in force |
| [F-026](#f-026) | 2026-11-15 | "Add a book", with every way of adding | in force on phones; desktop changed by [F-113](#f-113) |
| [F-027](#f-027) | 2026-11-15 | The assistant reads a photographed cover, at low effort | in force |
| [F-028](#f-028) | 2026-11-15 | Author pages, a page tinted by its cover, a picture search | in force |
| [F-029](#f-029) | 2026-11-15 | People with roles, per read | in force; vocabulary added by [F-073](#f-073) |
| [F-030](#f-030) | 2026-11-15 | A book goes to the booklog only from a reading list | in force, extended by [F-179](#f-179) |
| [F-031](#f-031) | 2026-11-15 | Paper, e-book or audiobook | in force |
| [F-032](#f-032) | 2026-11-15 | Places, then filters, then order | in force |
| [F-033](#f-033) | 2026-11-15 | Categories that meant a format are gone; comics under one name (D-053) | in force |
| [F-034](#f-034) | 2026-11-15 | The booklog shows each read's format, and its search filters by it | in force |
| [F-035](#f-035) | 2026-11-15 | A book with no format is paper | done |
| [F-036](#f-036) | 2026-11-15 | A new book starts on the lists the last one went on | in force |
| [F-037](#f-037) | 2026-11-15 | No hourly limit on the assistant | in force |
| [F-038](#f-038) | 2026-11-15 | Another copy, and another version, is a book of its own | superseded by [F-052](#f-052) the next day |
| [F-039](#f-039) | 2026-11-15 | "Format", not "Read as"; *audioboek*, not *luisterboek* | in force |
| [F-040](#f-040) | 2026-11-15 | Install offered only on a phone or tablet | in force |
| [F-041](#f-041) | 2026-11-15 | An Audible link adds the audiobook, with no model call | in force |
| [F-042](#f-042) | 2026-11-15 | The server keeps what publishing added | in force |
| [F-043](#f-043) | 2026-11-15 | A cover opens large, with every way to replace it | in force |
| [F-044](#f-044) | 2026-11-15 | Deleting a booklog book offers to delete its pages, ticked | superseded by [F-110](#f-110) |
| [F-045](#f-045) | 2026-11-16 | Bulk edit, modelled on Stash | in force, extended by [F-115](#f-115) |
| [F-046](#f-046) | 2026-11-16 | Language, categories and tags are Folio's to edit and publish | in force |
| [F-047](#f-047) | 2026-11-16 | A short README; the manual in docs/; MIT | in force |
| [F-048](#f-048) | 2026-11-16 | A Goodreads-format CSV as the way to every other site | in force |
| [F-049](#f-049) | 2026-11-16 | The toolbar stays at hand while scrolling | in force |
| [F-050](#f-050) | 2026-11-16 | Escape is Cancel | in force |
| [F-051](#f-051) | 2026-11-16 | Series sort without their leading article | in force |
| [F-052](#f-052) | 2026-11-16 | Books and their editions (Folio 2.0) | in force |
| [F-053](#f-053) | 2026-11-16 | In Dutch an edition is a *kopie* | in force |
| [F-054](#f-054) | 2026-11-16 | One upgrade on both sides; old copies refused | in force |
| [F-055](#f-055) | 2026-11-16 | Shape changes are rehearsed on a production copy, and Michel starts the cut-over | in force as a pattern |
| [F-056](#f-056) | 2026-11-16 | The default branch is `main`; only `main` deploys | in force |
| [F-057](#f-057) | 2026-11-16 | A translation is a reread with a title of its own (D-054) | in force |
| [F-058](#f-058) | 2026-11-16 | A scan sets the language | in force, made a rule by [F-140](#f-140) |
| [F-059](#f-059) | 2026-11-16 | Opening Folio to friends: weighed, not started | not built |
| [F-060](#f-060) | 2026-11-16 | Text recognition only for printed ISBNs; small hardening | in force |
| [F-061](#f-061) | 2026-11-16 | The page and the script are always the same version | in force |
| [F-062](#f-062) | 2026-11-16 | The assistant must say when it doesn't know a book | in force |
| [F-063](#f-063) | 2026-11-16 | A proposal can be edited before it is added | in force |
| [F-064](#f-064) | 2026-11-17 | A better cover is offered for scanner photos, not for chosen pictures | in force |
| [F-065](#f-065) | 2026-11-17 | Fifteen categories, at most two per book (D-055) | superseded by [F-101](#f-101) |
| [F-066](#f-066) | 2026-11-17 | Data corrections are guarded one-off commands | in force as a pattern |
| [F-067](#f-067) | 2026-11-17 | Combining translations keeps each copy's title | in force |
| [F-068](#f-068) | 2026-11-17 | Publishing a new book is never on by default | in force |
| [F-069](#f-069) | 2026-11-17 | Statistics as a view inside Folio, not a public catalogue | in force |
| [F-070](#f-070) | 2026-11-17 | Year read is one span, from–to | in force |
| [F-071](#f-071) | 2026-11-17 | Charts: robust to outliers, colours that separate, no outlines | in force |
| [F-072](#f-072) | 2026-11-17 | FRBR and RDA: keep two levels, borrow two ideas | in force as guidance |
| [F-073](#f-073) | 2026-11-17 | Roles in two languages; books keep the booklog's Dutch word | in force |
| [F-074](#f-074) | 2026-11-17 | Everything works signed out; an account only adds | in force |
| [F-075](#f-075) | 2026-11-17 | Each release needs its own go-ahead | in force, softened by [F-095](#f-095) |
| [F-076](#f-076) | 2026-11-17 | Filters can leave books out: three-state chips | in force, extended by [F-128](#f-128) |
| [F-077](#f-077) | 2026-11-17 | A sheet holds still while you use it; choices are worded positively | in force |
| [F-078](#f-078) | 2026-11-17 | Original language and title, at the book level, in Folio only | in force |
| [F-079](#f-079) | 2026-11-17 | LibraryThing is not scraped | in force |
| [F-080](#f-080) | 2026-11-17 | The Audible history, imported by rules | done |
| [F-081](#f-081) | 2026-11-17 | A compact header on phones | in force |
| [F-082](#f-082) | 2026-11-17 | Settings as a hub of pages; every word in two languages (D-056) | in force |
| [F-083](#f-083) | 2026-11-17 | A barcode is a paper copy; volumes and different works are never one book | in force |
| [F-084](#f-084) | 2026-11-17 | "Remove all" redundant tags, reverted to "only where redundant" | in force (2.10.0 behaviour reverted) |
| [F-085](#f-085) | 2026-11-17 | "Not the same book" | in force |
| [F-086](#f-086) | 2026-11-17 | The assistant proposes tag merges; only the sure ones are applied | done; the method is in force |
| [F-087](#f-087) | 2026-11-18 | Ordering by author keeps a writer's series together | in force |
| [F-088](#f-088) | 2026-11-18 | One ISBN/ASIN field; borrowed ISBNs removed | in force |
| [F-089](#f-089) | 2026-11-18 | On a wide screen a sheet is a dialog in the middle | in force |
| [F-090](#f-090) | 2026-11-18 | The open book is in the address | in force |
| [F-091](#f-091) | 2026-11-18 | A public, read-only library per account | in force |
| [F-092](#f-092) | 2026-11-18 | Three panes on a desktop: built, then taken out | reverted |
| [F-093](#f-093) | 2026-11-18 | Every cover is also kept large | in force |
| [F-094](#f-094) | 2026-11-19 | No reading status does not mean unread | in force |
| [F-095](#f-095) | 2026-11-19 | Uncontroversial changes go straight to `main` | in force (CLAUDE.md) |
| [F-096](#f-096) | 2026-11-19 | Covers straightened in the app, keeping the original photo | in force |
| [F-097](#f-097) | 2026-11-19 | Layouts are checked in Dutch, with four-digit counts | in force |
| [F-098](#f-098) | 2026-11-19 | Statistics about the collection, not only the reading | in force |
| [F-099](#f-099) | 2026-11-19 | Series audits; the official name wins over the majority | in force |
| [F-100](#f-100) | 2026-11-19 | A series drawn book by book, on series and author pages | in force; the length is now set by [F-126](#f-126) |
| [F-101](#f-101) | 2026-11-19 | Seventeen categories; young adult is a tag (D-057) | in force |
| [F-102](#f-102) | 2026-11-19 | A scan takes its categories from the writer's other books | in force |
| [F-103](#f-103) | 2026-11-19 | Propose categories in bulk, only for books without one | reversed by [F-127](#f-127) |
| [F-104](#f-104) | 2026-11-19 | A scan fills in a blank copy; places live on the paper copy | in force |
| [F-105](#f-105) | 2026-11-19 | Books from his order history, added with no status | done |
| [F-106](#f-106) | 2026-11-20 | Eight ideas from Shelf, as ideas only | done (two stages dropped) |
| [F-107](#f-107) | 2026-11-20 | To read is the wishlist | in force |
| [F-108](#f-108) | 2026-11-20 | A real backup: a file to restore, and nightly copies | in force |
| [F-109](#f-109) | 2026-11-20 | A screensaver, hidden behind three clicks | in force |
| [F-110](#f-110) | 2026-11-20 | The booklog holds what he read | in force |
| [F-111](#f-111) | 2026-11-20 | Keep / can go / gone, instead of a list and instead of deleting | in force |
| [F-112](#f-112) | 2026-11-20 | A Trash, kept until emptied | in force |
| [F-113](#f-113) | 2026-11-20 | On a desktop, Add is a quiet row in the sidebar | in force |
| [F-114](#f-114) | 2026-11-20 | Several sessions share the checkout: fetch first, stage only your own | in force |
| [F-115](#f-115) | 2026-11-20 | One selection across several searches | in force |
| [F-116](#f-116) | 2026-11-20 | National catalogues: the KB and the BnF | in force |
| [F-117](#f-117) | 2026-11-20 | Scanning books off a list: built, then dropped | dropped |
| [F-118](#f-118) | 2026-11-20 | A comic run is its issues times their pages | in force |
| [F-119](#f-119) | 2026-11-20 | Collections split into volumes; a publication line "in words" | in force |
| [F-120](#f-120) | 2026-11-20 | Booklog cover file names never differ only in case | in force |
| [F-121](#f-121) | 2026-11-20 | No cover links to another site | in force |
| [F-122](#f-122) | 2026-11-20 | Page counts from Hardcover, with the key kept on the server | in force |
| [F-123](#f-123) | 2026-11-20 | A queue through the books without a cover | in force |
| [F-124](#f-124) | 2026-11-20 | Missing series volumes from Hardcover, checked monthly | superseded by [F-126](#f-126) |
| [F-125](#f-125) | 2026-11-21 | Database copies made by hand don't stay around | in force |
| [F-126](#f-126) | 2026-11-21 | Series: one quiet Look up, and a window with the whole series | in force |
| [F-127](#f-127) | 2026-11-21 | Propose categories for any selection | in force; reverses [F-103](#f-103) |
| [F-128](#f-128) | 2026-11-21 | More than three values become one chip; every filter has "none" | in force |
| [F-129](#f-129) | 2026-11-21 | Back returns to the list as you left it | in force |
| [F-130](#f-130) | 2026-11-21 | Numbered releases with release notes, and docs in every release | in force |
| [F-131](#f-131) | 2026-11-21 | A photo of a whole shelf: dropped | dropped |
| [F-132](#f-132) | 2026-11-21 | The year as one picture: design B | superseded by [F-141](#f-141) |
| [F-133](#f-133) | 2026-11-21 | README pictures may show his real shelf | in force |
| [F-134](#f-134) | 2026-11-22 | Exports ask which lists, and whether review text goes in | in force |
| [F-135](#f-135) | 2026-11-25 | Your reading as a website | in force |
| [F-136](#f-136) | 2026-11-25 | The server keeps covers from any public https host | in force; replaces the host list of [F-011](#f-011) and [F-121](#f-121) |
| [F-137](#f-137) | 2026-11-25 | Nothing deploys that hasn't passed its checks | in force |
| [F-138](#f-138) | 2026-11-27 | Folio to Hardcover, one way | in force |
| [F-139](#f-139) | 2026-12-04 | Typed text is never thrown away without asking | in force |
| [F-140](#f-140) | 2026-12-05 | Every book has a language | in force |
| [F-141](#f-141) | 2026-12-05 | The year as a deck of findings, like Wrapped | in force |
| [F-142](#f-142) | 2026-12-05 | What the year deck may say; comics counted apart | in force |
| [F-143](#f-143) | 2026-12-05 | A review begun while reading doesn't finish the book | in force, refined by [F-155](#f-155) and [F-162](#f-162) |
| [F-144](#f-144) | 2026-12-05 | A saved review is read back before the form closes | in force |
| [F-145](#f-145) | 2026-12-05 | Five living documents; plans in docs/plans | in force |
| [F-146](#f-146) | 2026-12-05 | One cache entry per public library | in force |
| [F-147](#f-147) | 2026-12-06 | Covers no longer ride inside the book records | in force; replaces part of [F-013](#f-013) |
| [F-148](#f-148) | 2026-12-06 | Fully offline use is an edge case | in force; refines [F-001](#f-001) |
| [F-149](#f-149) | 2026-12-06 | "Shelf synced" must be true | in force |
| [F-150](#f-150) | 2026-12-14 | A read that comes back from the booklog keeps Folio's id | in force |
| [F-151](#f-151) | 2026-12-15 | Page counts by title, from a list he ticks | in force |
| [F-152](#f-152) | 2026-12-16 | A book shared from Goodreads is read from that page | in force |
| [F-153](#f-153) | 2026-12-17 | A server job never writes over what a device saved | in force |
| [F-154](#f-154) | 2026-12-17 | When two devices disagree, the losing copy is kept aside | in force; refined by [F-159](#f-159) |
| [F-155](#f-155) | 2026-12-17 | Mark as read opens the book's sentence; only a begun review is finished as it is | in force; narrows [F-143](#f-143) |
| [F-156](#f-156) | 2026-12-17 | Goodreads brought in line by hand, through its CSV | done |
| [F-157](#f-157) | 2026-12-18 | Data safety, from the outside review of 2.52.2 | in force |
| [F-158](#f-158) | 2026-12-18 | Each book keeps its history, through a database trigger | in force |
| [F-159](#f-159) | 2026-12-18 | A book changed on two devices keeps both changes | in force |
| [F-160](#f-160) | 2026-12-18 | Saved searches | in force |
| [F-161](#f-161) | 2026-12-18 | Where each detail came from; what he set by hand stays | in force |
| [F-162](#f-162) | 2026-12-18 | A book has reads | in force |
| [F-163](#f-163) | 2026-12-18 | 3.0: the server stores reads; the booklog code stays on the old shape | superseded by [F-176](#f-176) |
| [F-164](#f-164) | 2026-12-18 | The booklog records the day a read began | in force |
| [F-165](#f-165) | 2026-12-18 | Four of fourteen proposed year pictures | done |
| [F-166](#f-166) | 2026-12-18 | Rules for reads, from the outside review of 3.0.1 | in force |
| [F-167](#f-167) | 2026-12-18 | "Do all open issues": visitor preview, journal, calendar, read operations | in force |
| [F-168](#f-168) | 2026-12-18 | Outside reviews: verify, fix, deploy, draft a reply | in force as a practice |
| [F-169](#f-169) | 2026-12-18 | Journal and Calendar belong inside Statistics | in force; reverses 3.6.0 |
| [F-170](#f-170) | 2026-12-19 | Nothing made up, everything counted by the read | in force |
| [F-171](#f-171) | 2026-12-19 | Over the years: discoveries across a whole reading life | in force |
| [F-172](#f-172) | 2026-12-19 | A line must say what the page can't already show | in force as a rule; the lines were reverted |
| [F-173](#f-173) | 2026-12-19 | The cases first: read but not when, a year alone, reference works | in force |
| [F-174](#f-174) | 2026-12-19 | The app works on reads, and stores them | in force |
| [F-175](#f-175) | 2026-12-19 | Worktrees and branches go once their work is live | in force |
| [F-176](#f-176) | 2026-12-20 | The booklog code moves onto reads after all: drafts are never published | in force; reverses [F-163](#f-163) |
| [F-177](#f-177) | 2026-12-20 | Four invariants of reads, tested at random; reads keep their ids | in force |
| [F-178](#f-178) | 2026-12-20 | Discoveries show their books; "Higher ratings", not "kinder" | in force |
| [F-179](#f-179) | 2026-12-20 | A book off every reading list loses its open booklog post | in force |
| [F-180](#f-180) | 2026-12-20 | Release notes in the app, called "Release notes" in Dutch too | in force |
| [F-181](#f-181) | 2026-12-20 | Two tabs, restore, exports, Start reading | in force |
| [F-182](#f-182) | 2026-12-20 | What Folio knows of when: six levels | in force |
| [F-183](#f-183) | 2026-12-20 | On this date first | in force |
| [F-184](#f-184) | 2026-12-20 | Notes while reading: dropped | dropped; don't propose again |
| [F-185](#f-185) | 2026-12-20 | Saved means saved | in force |
| [F-186](#f-186) | 2026-12-20 | Reads that may have been logged afterwards are drawn hollow | in force |
| [F-187](#f-187) | 2026-12-20 | Comics and short books are read in a day | in force |
| [F-188](#f-188) | 2026-12-20 | In one go: series read straight through | in force |
| [F-189](#f-189) | 2026-12-20 | Four "how you read" questions: no card earned | not built |
| [F-190](#f-190) | 2026-12-21 | An audiobook's length: 20h 27m in English, stored as the booklog has it | in force |
| [F-191](#f-191) | 2026-12-21 | A decision log, kept current with every decision | in force |
| [F-192](#f-192) | 2026-12-21 | A fresh look at 3.21.2: the plan first, nothing fixed yet | done; answered in [F-193](#f-193) |
| [F-193](#f-193) | 2026-12-21 | The fresh look answered: both big files stay whole | in force; the plan is closed at 3.27.0 ([F-201](#f-201)); order and Dutch words completed in [F-195](#f-195) |
| [F-194](#f-194) | 2026-12-21 | New work: rules in tested modules, compound selectors, development.md as it is now | in force |
| [F-195](#f-195) | 2026-12-21 | The reviewer's order, the start day first, ten Dutch words, and a search that says why | in force; the plan is closed at 3.27.0 ([F-201](#f-201)) |
| [F-196](#f-196) | 2026-12-22 | A review with a day puts a book on Read | in force |
| [F-197](#f-197) | 2026-12-22 | Six of the seven matters of taste; the journal's rows of controls stay | in force |
| [F-198](#f-198) | 2026-12-22 | Three more of stage 6: scanning as can go or gone, exporting what is on screen, the server's jobs in About | in force |
| [F-199](#f-199) | 2026-12-22 | No review of the previous volume, no voice in Over the years | in force |
| [F-200](#f-200) | 2026-12-22 | A book's own form doesn't say *Not a reference work* | in force |
| [F-201](#f-201) | 2026-12-22 | The fresh look plan is closed | in force |
| [F-202](#f-202) | 2026-12-22 | The review of 3.27.0: a change to several books is of the copy each row shows | in force; *Remove* and *Replace* since [F-203](#f-203) |
| [F-203](#f-203) | 2026-12-22 | *Remove* and *Replace* for several books take only the copy shown off a list | in force; also beside an e-book since [F-204](#f-204) |
| [F-204](#f-204) | 2026-12-22 | The review of 3.27.2: a selection is of the copy selected, and a copy is gone or in a place | in force |
| [F-205](#f-205) | 2026-12-22 | The review of 3.27.3: every form saves only what was changed in it | in force |
| [F-206](#f-206) | 2026-12-22 | The review of 3.27.4: a book deleted for good comes back only on purpose | in force |
| [F-207](#f-207) | 2026-12-22 | The review of 3.27.5: its two findings mended now, not left on the list | in force |
| [F-208](#f-208) | 2026-12-22 | Two books combined: the number in a series and its label come from one of them | in force |
| [F-209](#f-209) | 2026-12-22 | The review of 3.27.7: its three small cases mended together, and the rules of a series tested over every combination | in force |

---

## Before Folio

Folio began on 2026-11-14. By then the booklog had a history of its own:

- **Hugo, Markdown in git, nginx on the VPS, GitHub Actions** (D-001 to D-005).
- **boeggn** (D-034), a Django + HTMX app that edited the booklog through git. By 2026-11 it had an AI intake, a share target and a review editor.
- **D-046 (2026-07-17)**: a greenfield plan for a book / edition / read model, in phases. The stack stays static. A dynamic site, a database as the source, an off-the-shelf git CMS and a native app were all rejected.
- **D-047 (2026-07-18)**: stable `isbn` and `olid` on posts, filled by machine where they could be checked. A 632-row correction round was rejected: ids are "hulp, geen vereiste" (a help, not a requirement). Those borrowed ISBNs came back to haunt Folio in F-063.
- **D-048 (2026-07-18)**: no bundle folders. A post without rereads is one book with one read, and a `rereadOf` group *is* the book. Did not finish became the status `abandoned`. Folio kept this shape of the booklog through 2.0 ([F-052](#f-052)).
- **D-049 to D-051**: stacked categories per year on /stats/, an edit mode linking each book page to the editing app, and two RSS feeds.

Every edit to the booklog still meant a Markdown commit and a one-to-two-minute build. That is what Folio was made to end.

---

## 2026-11-14 · Bookscan becomes Folio

<a id="f-001"></a>
### F-001 · 2026-11-14 · One books app instead of three
**Status:** in force · **Version:** —

There were three separate pieces: a barcode scanner (bookscan), the public booklog (boeken) and its editor (boeggn). The scanner grows into one app at folio.yusupov.cloud that takes over editing, while boeken.tsuk.org stays the public site. Folio follows the booklog's model (to read, reading, read, abandoned, rating, review, progress), uses its `status:` values as list ids and its Dutch words as list names. It stays offline-first: a PWA with the shelf on the device, synced.

- **In his words:** boeken and boeggn "roughly do what I want", but editing "is very clunky". "Offline-first is OK."
- **Later:** refined by [F-074](#f-074) and [F-148](#f-148).

<a id="f-002"></a>
### F-002 · 2026-11-14 · An offline PWA that catalogues books by barcode
**Status:** in force, except the cover OCR ([F-060](#f-060)) · **Version:** 1.0

A scanned barcode is looked up in Open Library and Google Books and stored on a shelf on the device. Without a barcode, a cover photo is read on the device (OCR) and searched. Failing that, a form opens, filled from the cover's text. The shelf exports as JSON, and the app installs and works offline.

- **Sources:** fab5979

<a id="f-003"></a>
### F-003 · 2026-11-14 · Read the printed ISBN beside a shop barcode, strictly
**Status:** in force · **Version:** 1.0–1.1

Older paperbacks carry a UPC shop barcode and print the ISBN beside it. Folio reads the strips above and below the barcode, maps the measured OCR-A look-alikes, and accepts a number only if it has exactly 10 or 13 digits and a valid check digit.

- **Rejected:** the lenient decoder that skipped unreadable characters and could return a wrong number with a valid checksum.
- **Sources:** f42caa6, 588af3c, fea3238

<a id="f-004"></a>
### F-004 · 2026-11-14 · Installed copies pick up a new deploy by themselves
**Status:** in force · **Version:** 1.1.0

The service worker compares each refreshed file with its cached copy and tells the app. The app reloads, or offers to if a sheet or the scanner is open. Settings shows the version.

- **Rejected:** silent stale-while-revalidate, where a deploy showed only on a later launch.
- **Later:** [F-061](#f-061); the reload waits for typed text since [F-139](#f-139).
- **Sources:** 3796bff

<a id="f-005"></a>
### F-005 · 2026-11-14 · Every push deploys to the VPS from GitHub Actions
**Status:** in force (from `main` only since [F-056](#f-056)) · **Version:** 1.2.0

rsync over SSH, then migrate and restart. The deploy never touches the server's `.env`, virtualenv, database or static files. It refuses a path that doesn't already hold the site. rsync runs without `--times`, so ETags stay put and installed copies don't reload for nothing.

- **In his words:** "make sure a push redeploys the site (and makes sure there are no issues with cached PWA ID and stuff)"
- **Sources:** 6e57bad, d53b2bd

<a id="f-006"></a>
### F-006 · 2026-11-14 · Optional accounts that sync the shelf
**Status:** in force; the conflict rule is superseded by [F-154](#f-154) and [F-159](#f-159) · **Version:** 1.2.0

A small Django JSON API syncs each book on its own: last write wins, and deletions leave tombstones. There is no public sign-up; accounts are made in the Django admin, by design. The service worker never caches `/api/` or `/admin/`.

- **In his words:** "Optionally make the catalog persistent. If a user has a login and a password, they can save to the server and open from other places. Put this in a small Django app."
- **Sources:** a6f9f8f

<a id="f-007"></a>
### F-007 · 2026-11-14 · Lists of books, with either-or sets and a note per book
**Status:** in force, reshaped by [F-032](#f-032) and [F-052](#f-052) · **Version:** 1.3.0

A book can be on any number of lists. Lists in one set are either-or, and a list can ask for a note per book (who it was lent to). Lists live in an IndexedDB database of their own, so an upgrade of the books database can't be held up by an old open tab.

- **Sources:** 8408b2d

<a id="f-008"></a>
### F-008 · 2026-11-14 · Rename to Folio; English or Dutch is the user's choice
**Status:** in force · **Version:** 1.4.0

The app is called Folio and the old address points to the new one. Storage keys, databases and caches keep their `bookscan` names, so existing shelves stay connected. The language is English, Dutch or the device's. The code stays in English, and `lang-nl.js` is a dictionary keyed by the English sentences. On 2026-11-16 the GitHub repository was renamed `folio`; the local folder kept its name.

- **In his words:** "Rename now."
- **Sources:** 47dbcf0

<a id="f-009"></a>
### F-009 · 2026-11-14 · Import the booklog, repeatably
**Status:** in force (it now runs inside [F-014](#f-014) and works on reads since [F-176](#f-176)) · **Version:** 1.5.0

`import_boeken` can be run again. The booklog is the source for what it knows, and everything else about a book is left alone. A reread is the same book. A scanned book with the same ISBN is joined. A book deleted in the app stays deleted.

Before the import, Michel asked for four things: booklog reviews become reviews on the book with an optional reading date, covers are kept on the server, three views (list, covers, cards), and covers in their own shape.

- **Sources:** ebc6767, 7ae1d44

<a id="f-010"></a>
### F-010 · 2026-11-14 · Reviews on the book, a page per book, three views
**Status:** views in force; reviews superseded by [F-162](#f-162) · **Version:** 1.6.0

A book can have any number of reviews, each with an optional date and rating. Reviews are written in Markdown and never read as HTML. Tapping a book opens its page, with the form behind Edit details. There are three views: list, covers (by year) and cards (by month). The import turns every read into a review, and reviews edited in the app survive a later import.

- **In his words:** "add the reviews as reviews to the books, with an optional reading date". "allow multiple visualisations: list, as it is now, covers only (cover + rating), cards"
- **Sources:** 42a098c

<a id="f-011"></a>
### F-011 · 2026-11-14 · Covers kept on the server, from known sources only
**Status:** in force; sources widened by [F-136](#f-136) · **Version:** 1.6.0

The server keeps a WebP copy of every catalogue cover, and only Open Library, Google Books and the booklog are ever asked. Covers keep the shape they were published or photographed in, never cropped to a standard one (his rule), and say it up front so nothing jumps while loading.

- **In his words:** "keep the covers to their original aspect ratio"
- **Sources:** 42a098c

<a id="f-012"></a>
### F-012 · 2026-11-14 · A series is the books that share a series name
**Status:** in force · **Version:** 1.7.0

There is a Series place, a series page in order, and a series and number on each book. Numbers sort numerically (4.5 falls between 4 and 5). A label such as "4/5" is kept and shown, as the booklog does for an omnibus.

- **In his words:** "We're missing the concept of series."
- **Sources:** 0870aed

<a id="f-013"></a>
### F-013 · 2026-11-14 · Replace a cover by pasting, dropping or choosing
**Status:** in force; the copy inside the record was removed by [F-147](#f-147) · **Version:** 1.8.0

The cover is a button that opens the picture chooser; on a desktop you can paste or drop. A small copy is stored inside the book record so it shows at once and offline. The large one goes to the server.

- **Sources:** a461042

<a id="f-014"></a>
### F-014 · 2026-11-14 · Folio publishes its changes to the booklog by itself
**Status:** in force · **Version:** 1.9.0

`sync_boeken` runs every two minutes. It fetches the booklog, publishes Folio's changes as one commit per book in the booklog's own commit style, pushes, and imports what changed there. Posts are edited line by line with boeggn's code and checked by the booklog's linter. A refused change is left out and its reason shows on the book. A book is published only after two quiet minutes. An edit to a booklog book in Folio becomes a public commit with no further confirmation.

- **In his words:** "Now build publishing from Folio back to boeken." "Yes, switch on."
- **Sources:** e085bb4, 038e3a1

<a id="f-015"></a>
### F-015 · 2026-11-14 · A new book reaches the booklog only through an explicit step
**Status:** in force, made stricter by [F-068](#f-068) · **Version:** 1.10.0

The book's page has *Add to boeken.tsuk.org*, which asks for status, language, categories and tags. The post is written as one linted commit with any missing author, tag and series pages. A book is never added twice.

- **Rejected:** publishing every book on a reading list automatically. Michel was told it could work that way and didn't ask for it. *Claude's call*, to keep anything from going public by accident.
- **In his words:** "Now build adding new books to boeken from Folio"
- **Sources:** b46718c

<a id="f-016"></a>
### F-016 · 2026-11-14 · "The assistant": boeggn's AI intake, inside Folio
**Status:** in force · **Version:** 1.11.0

`/api/suggest` asks a language model with boeggn's prompt and strict answer format. Categories come only from the booklog's list. ISBN and cover are checked against Open Library, and authors, series and tags are fitted to the booklog. Nothing is saved or published until Michel says so. The assistant appears only where the server has a key. Keeping boeggn's provider (OpenAI), so it runs on the key he already had, was *Claude's call*.

- **Sources:** c13e34c

<a id="f-017"></a>
### F-017 · 2026-11-14 · Back works the same everywhere
**Status:** in force, refined by [F-090](#f-090) and [F-129](#f-129) · **Version:** 1.11.0

Michel reported that Back sometimes left the app. Now every list, series or sheet opened is a step in the browser history, and a sheet on top closes first.

- **Sources:** c13e34c, 902c1ea

<a id="f-018"></a>
### F-018 · 2026-11-14 · Each read carries the edition read, with its own cover
**Status:** superseded by [F-052](#f-052) · **Version:** 1.12.0

Three covers Michel replaced all went to the latest read's post, but a reread may be another edition (A Game of Thrones, 2013 and 2018). A review now carries its edition: publisher, year, pages, ISBN, language and cover. The covers view stacks the editions read, as the booklog's series page does. The booklog's look stays the reference for such views.

- **Sources:** a2e78b5

<a id="f-019"></a>
### F-019 · 2026-11-14 · Folio is a share target
**Status:** in force · **Version:** 1.13.0

Rebuilt from boeggn:

- A shared picture becomes a cover.
- A shared booklog page opens its book.
- Anything else is looked up: an ISBN through Open Library, and the assistant only when there is none.
- A shared page is fetched only over https from a public address.

- **Sources:** f15b11b

<a id="f-020"></a>
### F-020 · 2026-11-14 · Fixed reading lists, each offering the next step
**Status:** in force; the lists became derived from reads in [F-174](#f-174) · **Version:** 1.14.0

To read, Reading, Read and Did not finish are always there, form one either-or set, and can't be renamed or removed. Did not finish was *Claude's* addition to the three Michel asked for. To read offers Start reading or Drop. Reading offers progress, Mark as read and Did not finish. Drop deletes after asking, and for a booklog book also deletes its to-read post.

- **In his words:** Drop should "remove from the database, needs to be confirmed".
- **Rejected:** "Drop: Folio only". It was offered; he deployed it as built.
- **Sources:** 16d5716

<a id="f-021"></a>
### F-021 · 2026-11-14 · boeggn retired; the booklog's edit link opens Folio (D-052)
**Status:** in force · **Version:** 1.15.0

The booklog's `<link rel="edit">` and its E key point to Folio's page for the book. boeggn's service is off and its address redirects to Folio. Nothing was deleted.

- **In his words:** "Now retire boeggn and have the [edit] link on boeken.tsuk.org go to Folio."
- **Sources:** 204044d; booklog D-052

<a id="f-022"></a>
### F-022 · 2026-11-14 · Turn from book to book; empty lists leave the menu
**Status:** in force · **Version:** 1.16.0

On a book's page, swiping (or the arrow keys) moves through the list it was opened from, like the booklog does. Hiding the arrows on touch screens was *Claude's call*. The menu shows only lists that have books.

- **In his words:** "the function I have on boeken.tsuk.org"
- **Sources:** 8d3eb81

<a id="f-023"></a>
### F-023 · 2026-11-14 · Progress as a percentage too
**Status:** in force · **Version:** 1.17.0

Pages and percentage are linked fields. The one typed last decides how that read is kept until it ends. The booklog still gets pages, or time left for an audiobook.

- **In his words:** "pages/time read and percentage read should be synchronised; once I have chose one of the two for a certain book's read, that should remain the default for that book's read"
- **Sources:** 3b66a11

<a id="f-024"></a>
### F-024 · 2026-11-14 · The look comes from his picture, and nothing may look AI-made
**Status:** in force · **Version:** 1.18.0

The icon and palette come from `icons/folio-art.jpg`: an indigo night with amber-to-coral accents. The active sidebar item has a straight left edge. The dark theme is deep but keeps bright text. The name is plain "Folio".

- **Rejected:** Claude's first pass, with rounded boxes with a coloured edge, a half-italic "io", and darker surfaces with lower contrast.
- **In his words:** "Do not use those rounded corners with one coloured edge -- they look too much AI-generated. Use a straight edge on the left." "Lose the italic 'io' in the name of the site. That too is very AI-like."
- **Sources:** def0de3, 4eca501, bbc3463

---

## 2026-11-15 to 2026-11-16 · Shape of the shelf

<a id="f-025"></a>
### F-025 · 2026-11-15 · Calmer and squarer; colours that mean something
**Status:** in force · **Version:** 1.19.0

Corners are 6 or 8 px, with no pills. Only a screen's main button is filled, in a quieter amber. The reading lists have colours: blue for To read, gold for Reading, mint for Read. Rare actions such as Export as JSON move into Settings.

- **Rejected:** red for Read.
- **In his words:** "the buttons are incredibly present in dark mode; can we tone them down a bit?" "the border-radius is too large, this too gives me a 'designed by AI' feel". "I am not sure red is a semantic good fit for 'read'." "'export as json' is not that important it warrants a constant place on screen."
- **Sources:** 902c1ea

<a id="f-026"></a>
### F-026 · 2026-11-15 · "Add a book", with every way of adding
**Status:** in force on phones; desktop changed by [F-113](#f-113) · **Version:** 1.19.0–1.20.0

The main button is *Add a book*: scan, photograph the cover, describe it, type the ISBN, or fill in by hand. Gradients were taken out everywhere and then brought back on this one button: the icon's mint-to-blue.

- He also said: "I actually preferred the gradient on the add button."
- **In his words:** "now the app is much more than it initially was, the huge 'scan a book' button feels out of place -- I think 'add a book' is a better option, with an immediate choice to scan or add in a different way". And "if I don't have an ISBN code I should be able to add a book using an AI search".
- **Sources:** 902c1ea, 709df94

<a id="f-027"></a>
### F-027 · 2026-11-15 · The assistant reads a photographed cover, at low effort
**Status:** in force · **Version:** 1.20.0

Measured on 30 covers: 27 exactly right and none wrong. Low reasoning effort did as well in a third of the time.

- **Rejected:** another cheap Google API for recognising covers.
- **In his words:** "is there a way to improve the cover recognition? it is really basic now, with very bad OCR. Can we leverage another cheap Google API?" Then: "Go with the assistant I already have. Run some tests with known covers and see if we need to move to a better model."
- **Sources:** 709df94

<a id="f-028"></a>
### F-028 · 2026-11-15 · Author pages, a page tinted by its cover, a picture search
**Status:** in force · **Version:** 1.20.0

An author's name leads to all their books. A book's page takes a little of its cover's colour, as the booklog's pages do.

- **Sources:** 709df94

<a id="f-029"></a>
### F-029 · 2026-11-15 · People with roles, per read
**Status:** in force; vocabulary added by [F-073](#f-073) · **Version:** 1.21.0

`people` holds a name and role for each person, in the booklog's Dutch words, where no role means writer. Each read's edition has its own people (Roy Dotrice as *stem* on the 2018 audiobook). Per read rather than per book was *Claude's* proposal, which Michel accepted.

- **In his words:** "Books may have writers (=author without role, default role), illustrators, voice artists, inkers, letterers, etc." "Yes, build it."
- **Sources:** e5ec6bb

<a id="f-030"></a>
### F-030 · 2026-11-15 · A book goes to the booklog only from a reading list
**Status:** in force, extended by [F-179](#f-179) · **Version:** 1.21.1–1.21.2

Taking a book off every reading list drops the wish to publish it.

- **Sources:** 7520f6e, bfb6ff0

<a id="f-031"></a>
### F-031 · 2026-11-15 · Paper, e-book or audiobook
**Status:** in force · **Version:** 1.22.0

A book and each read's edition say their format. An audiobook has a length, not pages, and its progress is time left. The booklog gets a new front-matter key, `format` (*Claude's call*; the booklog only marked audiobooks before).

- **In his words:** "there is currently no way to say that something is an audiobook, an e-book or a paper book … An audiobook is measured in time, not in pages."
- **Sources:** df7494a

<a id="f-032"></a>
### F-032 · 2026-11-15 · Places, then filters, then order
**Status:** in force · **Version:** 1.23.0

Ordering by date added and browsing by lists weren't enough, and a scrolling row of tabs was unwieldy on a phone. Now there are three layers:

1. **Places**: Reading, To read, Read, All, Series and hand-kept lists. A sidebar on wide screens, a bottom bar on a phone.
2. **Filters** per place, each value with its count, kept in the address. Lists in a set (Plaats) become a filter, and so does format.
3. **An order** for each place.

New browsing features have to fit these three layers.

- **Rejected (Claude's extra proposals):** filters in the desktop sidebar, syncing the order, saved filtered views (built later after all, [F-160](#f-160)), and a hand-ordered To read queue.
- **In his words:** "'By time added descending' is not enough." "The lists alone are not enough to filter by, and it's a little unwieldy in the mobile app." "Place can be a filter. Implement all this." "The media type can also be a filter."
- **Sources:** b7308cb

<a id="f-033"></a>
### F-033 · 2026-11-15 · Categories that meant a format are gone; comics under one name (D-053)
**Status:** in force · **Version:** 1.23.1

The audiobook and kindle categories go, and format is no longer guessed from categories. bd, manga and strip merge into `comic`.

- **Rejected:** keeping the retired names as tags.
- **In his words:** "The audiobook category can go." "Also Kindle can go, and bd, comic, manga and strip can be combined." "The audiobook tags can go too."
- **Sources:** 5064e85; booklog D-053

<a id="f-034"></a>
### F-034 · 2026-11-15 · The booklog shows each read's format, and its search filters by it
**Status:** in force · **Version:** — (booklog)

Once Folio knew the format, the public site was to show it too: on each book page, and as a filter in the booklog's search.

- **In his words:** "Show the format on the booklog's book pages too". "Add a format filter to the booklog's search."
- **Sources:** booklog 9c75a7fa

<a id="f-035"></a>
### F-035 · 2026-11-15 · A book with no format is paper
**Status:** done · **Version:** —

On his own suggestion, Michel marked every booklog read's format in a spreadsheet. It went into the booklog as one commit rather than one per book (*Claude's call*). Everything still without a format became paper, including 244 books that were only in Folio.

- **In his words:** "The easiest way for me to indicate whether a book is an ebook, an audiobook or a paper book is to download the contents of the database to excel". "All the books that have no format, are in paper."
- **Sources:** 8cf2b2f

<a id="f-036"></a>
### F-036 · 2026-11-15 · A new book starts on the lists the last one went on
**Status:** in force · **Version:** 1.24.0

A pile of books mostly goes to the same place. That the remembered lists win over the list that is open was *Claude's* reading, which Michel was told about rather than asked.

- **In his words:** "when I add a book, remember the list(s) I added it to for the next book"
- **Sources:** 58b1ae7

<a id="f-037"></a>
### F-037 · 2026-11-15 · No hourly limit on the assistant
**Status:** in force · **Version:** 1.24.0–1.25.0

The hourly limit was first made a real hourly window, then removed the same day. Michel is the only user, a question costs a few cents, and the key's spending cap is enough. Opening Folio to others would need a per-user cap again ([F-059](#f-059)).

- **Sources:** 72ae663, ab9f200

<a id="f-038"></a>
### F-038 · 2026-11-15 · Another copy, and another version, is a book of its own
**Status:** superseded by [F-052](#f-052) the next day · **Version:** 1.25.0–1.26.2

Asked how the audiobook of a book he has as an e-book should exist, Michel chose "a book of its own". It carries `versionOf`, takes the first book's language, categories, tags and series, and is published as a reread post in its own format. "Another copy" (1.25.0) is likewise a separate book.

- **Rejected at the time:** "another edition of the same book", which is what 2.0 became.
- **Sources:** 45bcab7, f43a534, bcdb29a

<a id="f-039"></a>
### F-039 · 2026-11-15 · "Format", not "Read as"; *audioboek*, not *luisterboek*
**Status:** in force · **Version:** 1.25.1–1.25.3

- **In his words:** "I may *have* a book but not yet read it."
- **Sources:** f01b5d7, 56dae06

<a id="f-040"></a>
### F-040 · 2026-11-15 · Install offered only on a phone or tablet
**Status:** in force · **Version:** 1.25.2

On a desktop the browser tab does fine and has its own install button.

- **Sources:** a14ca26

<a id="f-041"></a>
### F-041 · 2026-11-15 · An Audible link adds the audiobook, with no model call
**Status:** in force · **Version:** 1.26.0

The ASIN is looked up through Audible's public catalogue API, in the link's own store and then .com. Narrators get the role *stem*.

- **Sources:** 20874e6

<a id="f-042"></a>
### F-042 · 2026-11-15 · The server keeps what publishing added
**Status:** in force · **Version:** 1.26.2

A device sent a book back without its post, and the book was published twice. Now the server keeps the post, address, state and read links that publishing wrote.

- **Sources:** bcdb29a

<a id="f-043"></a>
### F-043 · 2026-11-15 · A cover opens large, with every way to replace it
**Status:** in force · **Version:** 1.27.0

The catalogues' covers, a photo, a picture, the clipboard, a web search and straightening are all in one place.

- **In his words:** "a more unified and elegant experience to add/replace a cover. These are three cases that all need a new cover: a photo I took, no cover after ISBN search, incorrect cover after isbn add."
- **Sources:** 4fa8330

<a id="f-044"></a>
### F-044 · 2026-11-15 · Deleting a booklog book offers to delete its pages, ticked
**Status:** superseded by [F-110](#f-110) · **Version:** 1.27.0

Deleting a booklog book offered to delete its pages, ticked by default, and deleting a booklog read deleted its post. This went beyond [F-020](#f-020), where only a dropped To read book left the booklog.

- **In his words:** "I'd like a way to remove something from boeken.tsuk.org when it has been published there."
- **Sources:** 4fa8330

<a id="f-045"></a>
### F-045 · 2026-11-16 · Bulk edit, modelled on Stash
**Status:** in force, extended by [F-115](#f-115) · **Version:** 1.28.0

The usual case is adding a pile of books and then sorting them out. Select books (Select, Ctrl-click, long press, Shift-click for a range) and one sheet sets status, lists, series, authors, publisher, format, language, categories and tags, with add, remove or replace. Only what was touched changes, and one Undo reverts it.

- **In his words:** "Keep this elegant and understated, it is not the star of the show but it needs to be very carefully designed."
- **Sources:** fa2ecfa

<a id="f-046"></a>
### F-046 · 2026-11-16 · Language, categories and tags are Folio's to edit and publish
**Status:** in force · **Version:** 1.28.0

For booklog books these could be neither published nor protected from the import. Now they are edited in Folio. The rule since: a new per-book field is editable, published when the book is on the booklog, and available in bulk edit.

- **In his words:** it is "more consistent to add language, categories and tags to the books in Folio".
- **Sources:** fa2ecfa

<a id="f-047"></a>
### F-047 · 2026-11-16 · A short README; the manual in docs/; MIT
**Status:** in force · **Version:** 1.28.x

The README had grown to 470 lines and still described the early scanner. Now it says what Folio is and how far along it honestly is. The manual is split by reader (using, server, booklog, development), and docs/ is not deployed.

- **Sources:** 22f53de, 6b3be97, 4718ed8

<a id="f-048"></a>
### F-048 · 2026-11-16 · A Goodreads-format CSV as the way to every other site
**Status:** in force · **Version:** 1.29.0

Booklog publishing is built for one person's Hugo site. A CSV in Goodreads' layout is what StoryGraph, BookWyrm, Hardcover, LibraryThing and Goodreads all import.

- **Sources:** 7d676bf

<a id="f-049"></a>
### F-049 · 2026-11-16 · The toolbar stays at hand while scrolling
**Status:** in force · **Version:** 1.29.0; phones 2.41.2

On wide screens, search, filter and view stay at the top, and the filter chips slide away while scrolling down. On 2026-11-21 phones and tablets got the same: the header slides away on scrolling down and comes back on scrolling up.

- **Sources:** c14004b, b5a2f02, 89a0c46

<a id="f-050"></a>
### F-050 · 2026-11-16 · Escape is Cancel
**Status:** in force · **Version:** 1.29.0

Escape does what the Cancel of whatever is on top does.

- **Sources:** 61408e1

<a id="f-051"></a>
### F-051 · 2026-11-16 · Series sort without their leading article
**Status:** in force · **Version:** 1.29.0

*The Expanse* sorts under E and *De Kronieken* under K. *L'* and *'t* count as articles too.

- **Sources:** 2010b89

<a id="f-052"></a>
### F-052 · 2026-11-16 · Books and their editions (Folio 2.0)
**Status:** in force · **Version:** 2.0.0

Michel asked to separate the work (Equal Rites) from its copies (hardcover, audiobook, e-book, translations). "The same book in another form" existed in three unrelated ways: an edition inside a review ([F-018](#f-018)), a `versionOf` record ([F-038](#f-038)), and an unlinked second book. A staged plan (plans/work-edition-plan.md) settled it:

- **Two levels, book and edition**, and no third "copy" level. The interface says *book* and *edition*; "work" is a word for the code only.
- **The existing record becomes the book**, with its editions nested inside it.
- **A read is of one edition.** An edition's facts are edited on the edition, not inside a read.
- **Reading status belongs to the book; every other list belongs to an edition.**
- **A row on the shelf is always a book.** The place and filters decide which edition is its face.
- **A finished book stays on Read** while another read is planned or going on.
- **Adding never asks.** The same ISBN means "already on your shelf". The same work means another edition is attached, with Keep separate in the toast. A translation is never matched by title.
- **The booklog doesn't change shape:** one post per read in a `rereadOf` group, read through a flat view. `versionOf` goes.
- **Every edition-level change can be undone** where it was made.
- **The migration** merges only `versionOf` pairs and books sharing an ISBN. Pairs with the same title are listed for Michel to decide.
- **Rejected:** a separate record per edition (every list, count and filter would have to group records); editions as rows in Library; attaching only on the same Open Library work and asking on a title match; rewriting publishing on the new shape.
- **In his words:** it "would need to be very carefully executed so we keep excellent UX". He took the default on each of the plan's questions 1–5. On scale: "I have just started scanning the books in the library, so I expect more books to be multi-edition -- but not hundreds."
- **Sources:** 7ca9b07, c944253, 881373f, bc0467b; plans/work-edition-plan.md §3, §9–10

<a id="f-053"></a>
### F-053 · 2026-11-16 · In Dutch an edition is a *kopie*
**Status:** in force · **Version:** 2.0.0

*Nog een kopie toevoegen*, *Apart boek van maken*, *Apart houden*, *Samenvoegen met een ander boek*. A second copy of one edition is *Nog een exemplaar*.

- **Rejected:** *editie*.
- **Sources:** plans/work-edition-plan.md §10

<a id="f-054"></a>
### F-054 · 2026-11-16 · One upgrade on both sides; old copies refused
**Status:** in force · **Version:** 2.0.0

`works.js` and `works.py` upgrade old records the same way and are proven equal by shared fixtures. A sync without the current `schema` gets a 409, and the app says it is out of date. The same mechanism was used at every later shape change: schema 3 for the Trash, 4 for reads on the server, 5 for reads on the device.

- **Sources:** 7ca9b07, c944253

<a id="f-055"></a>
### F-055 · 2026-11-16 · Shape changes are rehearsed on a production copy, and Michel starts the cut-over
**Status:** in force as a pattern · **Version:** 2.0.0

A deploy runs `migrate` by itself, with no backup and the timers running. So the data change is a management command run by hand. It is rehearsed first on a copy of the production database against a booklog clone that has no remote. A runbook (plans/cutover-2.0.md) says what each step should print. Other working rules: build on a branch, deploy only from `main`, never write to the booklog clone by hand, and no production reads without his go-ahead.

- **Rejected:** a Django migration on deploy. 3.0 did use a migration, but rehearsed in the same way.
- **In his words:** "Run it now."
- **Sources:** e6ef900, 2c42f49

<a id="f-056"></a>
### F-056 · 2026-11-16 · The default branch is `main`; only `main` deploys
**Status:** in force · **Version:** —

- **Sources:** ce5a740

<a id="f-057"></a>
### F-057 · 2026-11-16 · A translation is a reread with a title of its own (D-054)
**Status:** in force · **Version:** 2.1.0

A read in another language may carry its own title within the same `rereadOf` group, and the booklog's linter allows it. Books combined or split in Folio are regrouped in the booklog. *Add another edition* moves from beside Edit details to the bottom of the form.

- **Rejected:** a translation as a second book.
- **In his words:** "if I reread a book in a translation, it should be a second page on the booklog but not a second book." "I do not need 'Add another edition' next to 'Edit details'."
- **Sources:** 91e3a0f, f337dba, 1253c6c; booklog D-054

<a id="f-058"></a>
### F-058 · 2026-11-16 · A scan sets the language
**Status:** in force, made a rule by [F-140](#f-140) · **Version:** 2.1.1–2.1.2

The language comes from the catalogue, or failing that from the ISBN's registration group (978-90/94 is Dutch, and so on). 474 books were filled in afterwards.

- **In his words:** "I'd like the add via AI or ISBN scan to also set the language." "Deploy and backfill."
- **Sources:** a9871c2, 660204f

<a id="f-059"></a>
### F-059 · 2026-11-16 · Opening Folio to friends: weighed, not started
**Status:** not built · **Version:** —

Michel asked what it would take for a few friends, unpaid and with no guarantees. The gaps were listed:

- The assistant uses his booklog and his key, with no per-user cap.
- There are no backups.
- There is no password change.
- No second account has been tested.

The work was estimated at three to five days. Only the smaller hardening was done ([F-060](#f-060)). Backups came later for their own sake ([F-108](#f-108)).
- **In his words:** "if I do not care to make money out of this and I wanted to open this to a few of my friends on a no-guarantees basis, how much extra work do I need to ensure security and such?" "Are there any risks to making the no-login version available to a larger audience?"

<a id="f-060"></a>
### F-060 · 2026-11-16 · Text recognition only for printed ISBNs; small hardening
**Status:** in force · **Version:** 2.2.0

OCR now only reads the ISBN printed beside a shop barcode, in English only. A cover photo goes to the assistant. Without the assistant, the photo becomes the cover of a book filled in by hand. The Dutch, French and German OCR data are purged from devices. From the same review: a content security policy with no inline scripts, a privacy note, "as is, no guarantees", and persistent storage.

- **Rejected:** on-device cover OCR (from [F-002](#f-002)); a bring-your-own key in the browser (possible, not built).
- **In his words:** "Do we really need the OCR language files? Can we not ask users to enter their OpenAI API keys to offload the OCR to that?" "Yes, slim it down." "Add some of the smaller points."
- **Sources:** 9b06fae

<a id="f-061"></a>
### F-061 · 2026-11-16 · The page and the script are always the same version
**Status:** in force · **Version:** 2.2.1

A new service worker taking over mid-load gave old HTML with a new app.js, and a blank app. `index.html` now carries `folio-version`, and app.js reloads once if it isn't its own. The tests and the deploy refuse the two apart. This is where the rule in CLAUDE.md comes from: bump `APP_VERSION` and `folio-version` together.

- **In his words:** "Yes, fix it."
- **Sources:** a6dbb14

<a id="f-062"></a>
### F-062 · 2026-11-16 · The assistant must say when it doesn't know a book
**Status:** in force · **Version:** 2.2.2

For a cover it could read but a book it didn't know, the model made up a sentence that became the book's review. Now it reports `known`. If it doesn't know the book, the sentence and tags are dropped and the app says so.

- **Sources:** f8ab71f

<a id="f-063"></a>
### F-063 · 2026-11-16 · A proposal can be edited before it is added
**Status:** in force · **Version:** 2.2.3

Each proposal opens in the full book form, filled in. Cancel goes back to the proposals.

- **Sources:** b38c68e

---

## 2026-11-17 to 2026-11-18 · Words, categories, a public library

<a id="f-064"></a>
### F-064 · 2026-11-17 · A better cover is offered for scanner photos, not for chosen pictures
**Status:** in force · **Version:** 2.2.4

On 2026-11-15 he asked: "Books with only a photo of a cover made by me should also get a link to google to search for potentially a better cover." Since 1.21.3, *Search for a better cover* was tied to whether the cover had been uploaded. That made it vanish from real photos once they reached the server, while it stayed on pictures he had chosen himself. Now an edition marks a scanner photo (`coverPhoto`) until another cover is chosen. 158 old photos were marked by the viewfinder's shape.

- **In his words:** "It is more logical to only show the 'find better cover' link if the cover is a photo I made." Then, widening it again: show it "both when there's only a thumbnail and when there's only a photo I took". "Deploy and mark."
- **Sources:** 91247ff

<a id="f-065"></a>
### F-065 · 2026-11-17 · Fifteen categories, at most two per book (D-055)
**Status:** superseded by [F-101](#f-101) · **Version:** —

*fictie* and *non-fictie* were used inconsistently, crime, detective and thriller overlapped, and large parts of the house had no category. Fifteen categories replaced them:

- *literatuur*, *fantasy*, *science-fiction*, *horror*, *crime*, *romance*
- *comic*
- *geschiedenis*, *biografie*, *wetenschap*, *religie*, *taal*, *design*, *kunst*
- *non-fictie*, only as the leftover

At most two per book, and *fictie* never again. Michel checked a sheet per book before it was applied.

- **In his words:** "I'm not happy with the categories. I would like to streamline them, based on the books I have". On the first proposal: "I seem to be missing romance."
- **Sources:** 29e1d51; booklog D-055

<a id="f-066"></a>
### F-066 · 2026-11-17 · Data corrections are guarded one-off commands
**Status:** in force as a pattern · **Version:** —

From the data audit: a fix takes a file and changes a field only where it still holds the stated old value. Booklog books are left to the import. Changed books are stamped so every device fetches them. Every run has a dry run first and a backup before. In the audit itself, *Claude's calls* were to credit anthologies to their editors and to file Jean Giraud as Moebius.

- **In his words:** "I agree with your assessments… please implement them."
- **Sources:** 91fc219, 29e1d51

<a id="f-067"></a>
### F-067 · 2026-11-17 · Combining translations keeps each copy's title
**Status:** in force · **Version:** 2.2.5

Combining *Hoeksteen van de Foundation* with *Foundation's Edge* gave the English copy the Dutch title. Now each copy keeps its own title, and Combine asks which title the book goes by.

- **Sources:** 6e9417e

<a id="f-068"></a>
### F-068 · 2026-11-17 · Publishing a new book is never on by default
**Status:** in force · **Version:** 2.2.6

Four books reached the booklog unasked, through the assistant sheet's pre-ticked *Also add to boeken.tsuk.org* box. The box now starts unticked, and the four posts were removed. The rule: nothing defaults to publishing.

- **In his words:** "Untick it, remove posts."
- **Sources:** 05a419b

<a id="f-069"></a>
### F-069 · 2026-11-17 · Statistics as a view inside Folio, not a public catalogue
**Status:** in force · **Version:** 2.3.0

A proposal on a branch was for a second, public, static catalogue site with charts. It was revised: build the charts privately in Folio first. Statistics sits beside list, covers and cards. It counts what the place shows, with its filters and search, and tapping a bar sets that filter.

- **Rejected:** a second public front end. If anything ever goes public, it would be a client-side page of the booklog with an allow-list of fields.
- **In his words:** "Revise the note." "Start the stats in Folio."
- **Sources:** 2873ff2, 97be55b

<a id="f-070"></a>
### F-070 · 2026-11-17 · Year read is one span, from–to
**Status:** in force · **Version:** 2.3.0, then 2.6.0

First, Year read stopped meaning only the last read and matched any year a book was read (2.3.0). The same day it became a single span (`?year=2015-2024`), chosen with a two-handle slider over a column per year.

- **Rejected:** picking separate years.
- **In his words:** it "is only ever going to be a from-to filter".
- **Sources:** 97be55b, 2b4e3e7

<a id="f-071"></a>
### F-071 · 2026-11-17 · Charts: robust to outliers, colours that separate, no outlines
**Status:** in force · **Version:** 2.3.1, 2.5.0

The axis fits all but the oldest 5%, and older editions get a strip of their own. Format colours are tokens checked for colour blindness in both themes. A chosen year is marked by its label, not by an outline. There is a Columns or Stream choice.

- **Rejected:** the icon's teal, mint and gold for charts; accent outlines.
- **In his words:** the squashed chart was "not very useful". "don't add a yellow outline, choose more contrasting colours"
- **Sources:** d4decec, 5236311

<a id="f-072"></a>
### F-072 · 2026-11-17 · FRBR and RDA: keep two levels, borrow two ideas
**Status:** in force as guidance · **Version:** —

Michel asked how relevant RDA and FRBR are. The answer was to keep book and edition, as Open Library does, and to borrow two things: a fixed role vocabulary ([F-073](#f-073)) and an original language at the work level ([F-078](#f-078)). Aggregates such as omnibuses and collected comics are worth watching.

- **Rejected:** FRBR's expression and item levels; RDA as a standard.
- **In his words:** "Clean up roles."

<a id="f-073"></a>
### F-073 · 2026-11-17 · Roles in two languages; books keep the booklog's Dutch word
**Status:** in force · **Version:** 2.4.0

Role words had drifted ("tekst en beeld" and "tekst, beeld"; "auteur" and no role). Settings → Words → Roles tidies them. Books keep the Dutch word, so publishing is unchanged, and English is a display label. Your own roles are synced records. A suggested translation is kept only when he accepts it.

- **Sources:** b39128b, 9298ac2

<a id="f-074"></a>
### F-074 · 2026-11-17 · Everything works signed out; an account only adds
**Status:** in force · **Version:** —

New data lives on the device first and syncs as a record kind when signed in. Anything that needs the server (the assistant, Hardcover) appears only when it is there. Nothing may need the server to work.

- **In his words:** "all you do also needs to work for non-logged in users. Any enhancements for logged in users need to be progressive."

<a id="f-075"></a>
### F-075 · 2026-11-17 · Each release needs its own go-ahead
**Status:** in force, softened by [F-095](#f-095) · **Version:** —

A push to `main` is a deploy. After "Commit and deploy" for 2.3.0, pushing the 2.3.1 fix without asking was blocked. Since then each release asks "Commit and deploy?". A go-ahead for a data job or a "fix it" doesn't cover the push.

Plans built in stages go the same way: "Start stage 2" … "Deploy 3.12.0" … "Start stage 5", one at a time, never batched.

- **In his words:** "Commit and deploy."

<a id="f-076"></a>
### F-076 · 2026-11-17 · Filters can leave books out: three-state chips
**Status:** in force, extended by [F-128](#f-128) · **Version:** 2.7.0

Michel wanted "not in Mag weg and not in Van Sandra" and picked option 1 of several. Tap once for *in*, again for *not* (struck through), a third time for off. In the address, a left-out value is `-value`.

- **Sources:** aedd8ab

<a id="f-077"></a>
### F-077 · 2026-11-17 · A sheet holds still while you use it; choices are worded positively
**Status:** in force · **Version:** 2.7.1–2.7.2

The filter sheet jumped as choices came and went. Now what it shows is settled when it opens, and after that only the numbers change: choices with nothing left go faint, and numbers keep a fixed width. Choices are worded positively ("On boeken.tsuk.org"), with separate wording for the left-out form, after he got "not Not on boeken.tsuk.org".

- **Sources:** 2108f70, ce94d3d

<a id="f-078"></a>
### F-078 · 2026-11-17 · Original language and title, at the book level, in Folio only
**Status:** in force · **Version:** 2.8.0

When a book is added, the original language is looked up in Open Library, then Wikidata (on the device, so it works signed out), then the assistant when signed in. It is not published to the booklog. The backfill put 312 doubtful cases on a sheet for Michel; for the 74 rows he removed, nothing was stored. In 2.20 the label "Written in" became "Original language", languages are named in the app's language ("Engels"), and an original title that repeats the title is not kept.

- **Rejected:** storing every guess automatically.
- **In his words:** "tackle a work-level originalLanguage (and possibly originalTitle)… go over the data… fill it out at creation time". "I could perhaps quickly judge books by eye?"
- **Sources:** 31fe637, af0d438, bf7bd17, 4a365e5, 47d9976

<a id="f-079"></a>
### F-079 · 2026-11-17 · LibraryThing is not scraped
**Status:** in force · **Version:** —

Michel suggested using LibraryThing "very carefully and gently". Its robots.txt forbids `/isbn/`, `/work/` and `/api/`. So he imported his books there himself, and his own export was compared with Folio. The same rule held later for Flemish catalogues ([F-116](#f-116)) and reading sites ([F-138](#f-138)).

- **Rejected:** automated lookups.

<a id="f-080"></a>
### F-080 · 2026-11-17 · The Audible history, imported by rules
**Status:** done · **Version:** —

- New titles became books in Folio only.
- Later listens of booklog books became audiobook editions, published as reread posts.
- Booklog reads that were really listens became audiobook editions in place.
- The rest of the library was added with no reading status.

The export lists everything ever opened, not only what was finished. 21 older listens it showed without a date he dated by hand.

- **In his words:** "Add the ones that aren't yet on Folio (or that I have deleted in the meanwhile). They should get no read, to read or unread status." "I see. These were from other devices or without cloud sync. Here's when I finished these books"

<a id="f-081"></a>
### F-081 · 2026-11-17 · A compact header on phones
**Status:** in force · **Version:** 2.8.1

Name and count go on one line. Filter, order and views go on one line. Adding a book is a plus in the corner.

- **Sources:** d659e4f

<a id="f-082"></a>
### F-082 · 2026-11-17 · Settings as a hub of pages; every word in two languages (D-056)
**Status:** in force · **Version:** 2.9.0, 2.10.0, 2.45.2

Settings became a list of pages. Categories and tags stay on books as the booklog's slugs and are shown in the app's language. Tags get search and a *To tidy* section with merge, take off and name, each with Undo. Publishing gives the booklog the Dutch names as page titles and turns merged tags into aliases. The set of categories itself stays a booklog decision.

Lists followed on the same day: a list's stored name never changes, and term records give it English and Dutch names (in Dutch a set is a *groep*). On 2026-11-25, Lists, Categories, Tags and Roles moved under one *Words* row.

- **Rejected:** "Categories only first"; putting everything in the Settings pane.
- **In his words:** "Build it, but make sure the UX and UI are state of the art -- don't shove everything in the Settings pane but restructure that so it stays elegant." "Now do the same for lists."
- **Sources:** b28b70c, 0ef8358, 23cd429; booklog D-056

<a id="f-083"></a>
### F-083 · 2026-11-17 · A barcode is a paper copy; volumes and different works are never one book
**Status:** in force · **Version:** 2.9.1–2.9.2

A scan matched an audiobook that carried a paperback's borrowed ISBN (D-047): his abridged paper Gibbon was folded into the audiobook. Now a barcode finds or creates a paper copy, and a volume named in a title counts like a series number. Two different Open Library works stay two books even with the same bare title (Delbrück's volumes 1 and 2).

- **In his words:** "I scanned in an abridged version I have on paper, and somehow that automatically got folded into the audiobook". "Fix the Gibbon and Delbrück records yourself." "Yes, add that rule."
- **Sources:** 9c630d8, a7bff22

<a id="f-084"></a>
### F-084 · 2026-11-17 · "Remove all" redundant tags, reverted to "only where redundant"
**Status:** in force (2.10.0 behaviour reverted) · **Version:** 2.10.1

2.10.0 took tags that repeat a category or series off every book, and 24 tag uses were lost where nothing else said it. Now such a tag comes off only where it really is redundant. The 24 were restored, and books carrying a series as a tag got the series instead.

- **In his words:** "Restore and deploy." "Give those books their series too."
- **Sources:** ab998e8

<a id="f-085"></a>
### F-085 · 2026-11-17 · "Not the same book"
**Status:** in force · **Version:** 2.11.0

Look-alikes kept being suggested as duplicates. A book's page lists possible duplicates with *Combine* or *Not the same book*, which leaves a synced `apart` mark on both.

- **In his words:** "None of the books that are shown as 'possibly the same book' are actually duplicates. How can I make sure these books don't stay there forever?"
- **Sources:** 1c36ad4

<a id="f-086"></a>
### F-086 · 2026-11-17 · The assistant proposes tag merges; only the sure ones are applied
**Status:** done; the method is in force · **Version:** —

The model timed out on 658 tags, and sometimes reversed directions and chained groups. It now runs at low effort, and the server keeps the tag used on most books, with each tag in one group at most. Of 52 proposed groups, 38 sure ones were applied. The ambiguous ones (jezus / historical-jesus, games / gamelit) were left to Michel.

- **In his words:** "Ask the assistant for tags that mean the same thing." "Merge and deploy."
- **Sources:** c116bb9

<a id="f-087"></a>
### F-087 · 2026-11-18 · Ordering by author keeps a writer's series together
**Status:** in force · **Version:** 2.12.0

His rule: a writer's series start with the one whose first book came out earliest, and books in no series go by date. His example puts a standalone that came out while a series was running after that series. On an author's page, half an hour later, he asked for series in order of their first book and every book in no series at the end. Both went into 2.12.0. There is no first-publication date, so the earliest edition stands in.

- **In his words:** "If an author has books in series A and B, start with the series whose first book is chronologically published earliest." "A1, A2, A3, C, B1, D, B2, E, B3: show them as A1, A2, A3, C, B1, B2, B3, D, E". "Make the series order on author pages chronological by first book of series, but put all books not in a series at the end."
- **Sources:** 99c7371

<a id="f-088"></a>
### F-088 · 2026-11-18 · One ISBN/ASIN field; borrowed ISBNs removed
**Status:** in force · **Version:** 2.13.0

797 booklog ISBNs from the title-based backfill (D-047) were really paperback ISBNs sitting on e-books and audiobooks, and they were removed. One field on screen stores what is typed where it belongs: an ISBN as ISBN-13, a B… number as `asin`. The ASIN stays in Folio. ASINs came from his Audible export. His Kindle library was added too, user guides excepted, with Kindle covers fetched by ASIN. 98 booklog audiobooks kept their square covers, because changing them would have republished 98 posts.

- **In his words:** "Why not make the ISBN field an ISBN/ASIN field?" "Yes, go ahead." "Add all Kindle books except the user guides."
- **Sources:** 426bfbe

<a id="f-089"></a>
### F-089 · 2026-11-18 · On a wide screen a sheet is a dialog in the middle
**Status:** in force · **Version:** 2.14.0

- **Sources:** 262d1c6

<a id="f-090"></a>
### F-090 · 2026-11-18 · The open book is in the address
**Status:** in force · **Version:** 2.15.0

`book=…` is in the address, so a reload returns to it, Back closes it, and turning to the next book replaces the step.

- **Sources:** 6036c74

<a id="f-091"></a>
### F-091 · 2026-11-18 · A public, read-only library per account
**Status:** in force · **Version:** 2.16.0

Michel wanted an account holder to be able to show their library. The plan (plans/public-library-plan.md) and his answers:

- Each list has a public switch, and only books on a public list are visible.
- Reviews, ratings and dates show only when the book's reading-status list is public.
- List notes and the booklog link never go out. Photographed covers are public.
- The address is `/u/<slug>`. The slug starts as the username but can be changed.
- The page is rendered in the browser and not indexed. Every refusal gives the same 404.
- What leaves the server is an allow-list, so a new field is private until named. Editions that are only on private lists are hidden.
- A visitor's read-only state is enforced where data is stored, not only by hiding buttons. *Add to my own Folio* hands a book over.
- Sharing is granted by hand in the admin. The title and introduction come in two languages.

- **Rejected:** the username in the address (half a login); server-rendered pages; indexing; showing every edition with its private lists stripped.
- **Sources:** 0170cc7, 376529f, 98bf3fa, 062cbdb; plans/public-library-plan.md §7

<a id="f-092"></a>
### F-092 · 2026-11-18 · Three panes on a desktop: built, then taken out
**Status:** reverted · **Version:** 2.17.0–2.18.0, reverted in 2.19.0

Michel asked for an "Outlook-like" layout: lists, books and the open book side by side from 1200 px, with a draggable divider, for visitors and then for his own shelf. It was taken out the same day because it "did not look as hoped". Instead, the book dialog keeps its top at one height, so turning from book to book doesn't make it jump. The code is in the history (9d2b42d, 21ae4f1).

- **Sources:** d06d417, 95a3168, 73c82f5

<a id="f-093"></a>
### F-093 · 2026-11-18 · Every cover is also kept large
**Status:** in force · **Version:** 2.19.3–2.19.4

So that a public library can show covers large, in a lightbox.

- **Sources:** 3b249d6, c2e5163

---

## 2026-11-19 to 2026-11-21 · The whole house on the shelf

<a id="f-094"></a>
### F-094 · 2026-11-19 · No reading status does not mean unread
**Status:** in force · **Version:** —

A "read / not read" chart was sketched. Most books in the house have no reading status, but Michel has read most of them, just never logged them. So nothing is ever worded or counted as "unread", "owned but not read", a pile of shame, or a share read. Collection statistics rest on what every book has. Reading statistics say they cover logged reads. Many later decisions repeat the rule: [F-138](#f-138), [F-141](#f-141), [F-171](#f-171) and [F-173](#f-173).

- **Rejected:** the read / not-read chart.
- **In his words:** "the vast majority of those books I *have* read, just not reviewed or put on my booklog."

<a id="f-095"></a>
### F-095 · 2026-11-19 · Uncontroversial changes go straight to `main`
**Status:** in force (CLAUDE.md) · **Version:** —

A fix or small feature that does what was asked goes to `main` without asking. A judgement call goes to a branch and is asked about. In practice a go-ahead is still asked for most releases ([F-075](#f-075)).

- **Sources:** 65f2e97

<a id="f-096"></a>
### F-096 · 2026-11-19 · Covers straightened in the app, keeping the original photo
**Status:** in force · **Version:** 2.21.0–2.21.2, 2.33.1

Michel photographed a batch of comics and chose to have them cropped in the app rather than by a one-off script. `corners.js` finds the cover, and bulk Straighten is in the selection bar, with Undo. After *Alarm in de Rode Baai* came out too tight, the original photo and frame are kept, so Straighten can be redone. The 126 earlier crops were relinked to their photos. Since 2.33.1, the cover's shape is worked out from its four corners with perspective, rather than taken from the sides as drawn.

- **In his words:** "Yes, build it." "Yes, link them."
- **Sources:** 3a4c1cc, 7ec37a0, 36b1187, 674a714

<a id="f-097"></a>
### F-097 · 2026-11-19 · Layouts are checked in Dutch, with four-digit counts
**Status:** in force · **Version:** 2.22.1

The selection bar cut its count to "4…" in Dutch. Making it a rule for every layout was *Claude's call*.
- **In his words:** "There is room enough to show the count and not have to trim it to '4...'"

<a id="f-098"></a>
### F-098 · 2026-11-19 · Statistics about the collection, not only the reading
**Status:** in force · **Version:** 2.22.0, 2.22.2

Seven sketches were drawn from production. He chose two: *Published per year* and *In translation*. *Series book by book* went to the series pages ([F-100](#f-100)). *What is where*, *Phases*, *Rhythm* and *How you rate* stayed ideas, and the last three later found their way into [F-141](#f-141) and [F-171](#f-171). The writers chart was removed from Statistics.

- **In his words:** "Year and translation." "In Folio stats, I don't need Writers."
- **Sources:** ce19058, fc6c7cc

<a id="f-099"></a>
### F-099 · 2026-11-19 · Series audits; the official name wins over the majority
**Status:** in force · **Version:** —

Series numbers read off cover photos were often wrong: 12 of 32 for Suske en Wiske, 10 for Jommeke, 3 for Jerom. An audit compares the series with a Wikipedia-style list, read-only, reports, and writes only after his yes. When one series goes by several names, the name on the covers or Wikipedia wins over the most common one ("Jommeke", "De Kiekeboes"). A saga with sub-series is one series numbered through (Southern Victory). Sub-series that Wikipedia treats as series of their own keep their names.

- **Rejected:** the majority spelling ("De belevenissen van Jommeke", "Kiekeboe").
- **In his words:** "De Rode Ridder is correct. I am more worried about the Harry Turtledove books. They are a jumble of series." "Yes, fix them." "De Kiekeboes."

<a id="f-100"></a>
### F-100 · 2026-11-19 · A series drawn book by book, on series and author pages
**Status:** in force; the length is now set by [F-126](#f-126) · **Version:** 2.23.0–2.24.0

There is a square for each book at its number: bluer the higher the rating, grey with none, and a dot or "+n" for what is missing. It sits under the series head, and under each series on an author's page. A series' length could be typed in, so missing books show before the first and after the last.

- **Rejected:** the strip in Statistics.
- **In his words:** "I would show it on the author and series lists rather than in stats." "I'd like to see '+6' at the start and '+10' at the end."
- **Sources:** d213dc6, 418d641

<a id="f-101"></a>
### F-101 · 2026-11-19 · Seventeen categories; young adult is a tag (D-057)
**Status:** in force · **Version:** 2.22.3

Two days after D-055 the house was mostly scanned: 3,386 books. 122 cookbooks sat in *non-fictie*, and *design* had come to hold programming. So:

- *koken* and *informatica* were added, and *design* is design again.
- Young adult and children's books are tags (`young-adult`, `jeugd`), because they say who a book is for, not what it is about.
- Alternate history is *science-fiction*.
- No book is without a category, and none has three.

Michel reviewed a sheet and overrode nine rows.

- **Rejected:** children's books as a category.
- **In his words:** "with the shape of the data as it is now, do the categories chosen still hold up?" "Yes, draft the sheet." "Yes, apply it all."
- **Sources:** 633a881; booklog D-057

<a id="f-102"></a>
### F-102 · 2026-11-19 · A scan takes its categories from the writer's other books
**Status:** in force · **Version:** 2.25.0

Measured first: the writer and series already on the shelf were right 93% of the time, while Open Library's subjects managed about 58%. A scanned book gets the categories of its writer's other books when there are at least three and three in four agree. That covers about 30% of scans at 97% right, offline and signed out too.

- **Rejected:** Open Library subjects as the main source.
- **In his words:** "Yes, build it."
- **Sources:** f25eee1, 51b96d1

<a id="f-103"></a>
### F-103 · 2026-11-19 · Propose categories in bulk, only for books without one
**Status:** reversed by [F-127](#f-127) · **Version:** 2.26.0

For the selected books, proposals come from the shelf, then the assistant, then the shelf less strictly, then catalogue subjects. Each says its source. When Michel couldn't find the button (all his selected books had categories), he was asked whether it should always show.

- **In his words:** "Leave it."
- **Sources:** 51f9594

<a id="f-104"></a>
### F-104 · 2026-11-19 · A scan fills in a blank copy; places live on the paper copy
**Status:** in force · **Version:** 2.27.0–2.28.2

Paper copies added from shop orders had no ISBN, and old scans and bulk edits had put e-books and audiobooks on place lists. Now a scan fills in a copy of its format that says nothing yet, and bulk edit puts a place on the paper copy. Settings → Paper copies offers covers from a book's other copies and lists the copies to scan again. That list was narrowed to copies read and logged that have no ISBN and no photo of their own: a copy added in Folio without an ISBN never came from a barcode.

- **In his words:** "I won't be adding ISBN numbers to the books I scanned in via the cover. I only would do that for the books added via ISBN scan." "Yes, all of it." "Fill the blank paper editions from the catalogues by title."
- **Sources:** ecf66a1, b173a3d, 6be74a5

<a id="f-105"></a>
### F-105 · 2026-11-19 · Books from his order history, added with no status
**Status:** done · **Version:** —

His Amazon and bol.com orders were compared with Folio. 65 missing books were added with no list or status, and 17 books he had in another format got an extra edition. As with the rest of the Audible and Kindle libraries, a book only owned gets no reading status ([F-094](#f-094)).

- **In his words:** "Yes, add them."

<a id="f-106"></a>
### F-106 · 2026-11-20 · Eight ideas from Shelf, as ideas only
**Status:** done (two stages dropped) · **Version:** —

Michel asked which ideas from dgahagan/shelf, a self-hosted library app, suit Folio. Shelf is AGPL, so only its ideas were taken, never its code. Eight stages were planned (plans/shelf-ideas-plan.md):

1. Backup and restore
2. Trash
3. National catalogues
4. Scanning off a list
5. A cover queue
6. Hardcover series
7. A photo of a whole shelf
8. A picture of the year

- **Turned down:** a look-only "do I have this?" mode for shops; auditing a place by scanning everything in it; purchase date, place and price, and valuation; importing other sites' exports. Not offered, as they don't fit Folio: other media, several users, labels, feature switches, dashboards, API tokens.
- **In his words:** "This project has a different remit -- completely offline in a docker container -- which I don't need". "push it"
- **Sources:** d21c5e9

<a id="f-107"></a>
### F-107 · 2026-11-20 · To read is the wishlist
**Status:** in force · **Version:** —

No list of its own: a wanted book is on To read and on no place. Since [F-173](#f-173) it has a planned read with no edition until a copy exists.

- **Rejected:** a Wishlist or To buy list.
- **In his words:** "To read is the wishlist."

<a id="f-108"></a>
### F-108 · 2026-11-20 · A real backup: a file to restore, and nightly copies
**Status:** in force · **Version:** 2.29.0–2.30.0

There were no backups. Settings → As a file → Back up saves everything. Restore shows what is new, the same, different, or deleted since, lets him choose, and writes nothing until confirmed, with one Undo. The server copies its database every night, keeps 14, and makes no copy on a night when nothing changed (his wish). His PC pulls a copy every day. About says when the last copy was made.

- **In his words:** "Go ahead with part B."
- **Sources:** 5f5d592, 5c1c43c

<a id="f-109"></a>
### F-109 · 2026-11-20 · A screensaver, hidden behind three clicks
**Status:** in force · **Version:** 2.31.0–2.31.8

Three clicks on the mark show a drifting wall of the covers in view, seen like a floor from above, as in his picture. Only a key, click or touch ends it; moving the mouse doesn't (his rule). It keeps the screen on, and no cover appears near a copy of itself. On a public library the mark stopped being a link home, which he didn't want there.

- **In his words:** "triple-clicking the logo should start a screensaver. I am thinking of a 3D moving Ken Burns masonry-style flat wall of covers … Make this very lightweight." "should only quit on click or keypress"
- **Sources:** 105ef86 … 7d6f529

<a id="f-110"></a>
### F-110 · 2026-11-20 · The booklog holds what he read
**Status:** in force · **Version:** 2.33.0

Asked what deleting a book in Folio should do to its booklog pages: nothing. Only dropping a To read book removes its page. A read with a booklog page can be deleted only after it has been deliberately taken off the booklog. This replaces [F-044](#f-044).

- **In his words:** "boeken.tsuk.org holds what I read. Giving a book away does not change that. Only deleting from 'to read' should remove the book from boeken.tsuk.org."

<a id="f-111"></a>
### F-111 · 2026-11-20 · Keep / can go / gone, instead of a list and instead of deleting
**Status:** in force · **Version:** 2.32.0–2.32.1

A paper copy is marked *keep* (no mark), *can go* (a soft amber bookmark) or *gone* (a ghost, its cover at 75%). Marking a copy gone takes it off its place. This replaced the *Mag weg* list: 547 books were moved and the list deleted. In list and cards views *can go* became a tag the same day, a change of mind. Deleting is for mistakes and dropped To read books.

- **Rejected:** the *Mag weg* list; deleting books given away.
- **In his words:** "I changed my mind about the bookmark icon on the list and cards view -- just show it as a tag next to the list tags." "A book I read is a book I once had, per definition."
- **Sources:** 7653ce5, a7aa55b

<a id="f-112"></a>
### F-112 · 2026-11-20 · A Trash, kept until emptied
**Status:** in force · **Version:** 2.33.0

Undo only lasted as long as the toast. Now a deleted book, copy or review goes to the Trash, *Vuilbak* in Dutch, with everything it had. It is synced, kept out of everything else at one point, and never shown publicly. Nothing goes by itself; Settings offers to empty what is older than 90 days. Sync schema 3.

- **Rejected:** *Prullenmand* as the Dutch word.
- **In his words:** "A read whose page is on the booklog can be deleted only after first removing it from the booklog."
- **Sources:** 9220714

<a id="f-113"></a>
### F-113 · 2026-11-20 · On a desktop, Add is a quiet row in the sidebar
**Status:** in force · **Version:** 2.33.2

A floating button is a phone pattern, and on a desktop it sat over the covers. Now there is a plus row at the top of the sidebar, like the lists. The gradient button stays below 900 px.

- **Rejected:** a gradient block heading the sidebar.
- **In his words:** "too 'in your face'. I prefer the application stay more quiet." "Ship it."
- **Sources:** b098481

<a id="f-114"></a>
### F-114 · 2026-11-20 · Several sessions share the checkout: fetch first, stage only your own
**Status:** in force · **Version:** —

Several working sessions edit the same folder and push to `main`. Fetch and rebase before every push, stage only your own lines, and take the next free version number. Never force-push.

<a id="f-115"></a>
### F-115 · 2026-11-20 · One selection across several searches
**Status:** in force · **Version:** 2.34.0, 2.37.3

Stash swaps search and filter for the bulk tools so nothing selected is hidden. Folio keeps them, and the bar says "2 not shown", which shows them under a *Selected* chip. The bar first sat beside the toolbar, and the books jumped a row on the first pick, so it got a row of its own (2.37.3).

- **Rejected:** Stash's way.
- **In his words:** Stash's way "makes sense, since otherwise you could remove the very selection you're working on from view", but keeping the filter lets you "search for 'series S', select all, then search for 'author A', select all". He asked Claude's opinion, then: "Go with your proposal, build it." "Ship it."
- **Sources:** bf6236f, 94cae0b

<a id="f-116"></a>
### F-116 · 2026-11-20 · National catalogues: the KB and the BnF
**Status:** in force · **Version:** 2.35.0

Open Library and Google Books are thin for Dutch and Flemish books. The KB was measured first: it knows 85% of his 978-90/94 ISBNs, but its year is often a later printing. Now 978-90/94 is also asked of the KB, and 978-2/979-10 of the BnF. Their publisher, year, pages and language win, while their title and writers fill in only where the others know nothing (*Claude's call*, explained). Years too, by his choice. A scan names any catalogue that didn't answer. 110 books were filled.

- **Rejected:** the DNB (it refused); bibliotheek.be and KBR, whose robots.txt bars them, and Open Vlacc, which needs an agreement.
- **In his words:** "Years too." "Yes, write it."
- **Sources:** 125e685

<a id="f-117"></a>
### F-117 · 2026-11-20 · Scanning books off a list: built, then dropped
**Status:** dropped · **Version:** built, never shipped

Shelf has a mode that checks lent books back in. Michel first said yes, then dropped it. Moving a copy is scanning it onto its new place, so *Uitgeleend* (Lent out) joined the places' either-or set and lending and returning are moves too. The lesson: one mode that moves beats a pair of add and remove.

- **In his words:** "it's always going to be a change in location … adding complexity to have adding and removing." "Yes, drop it."
- **Sources:** 89fefa7, 46394ff

<a id="f-118"></a>
### F-118 · 2026-11-20 · A comic run is its issues times their pages
**Status:** in force · **Version:** 2.35.1

Sorted by pages, he found "completely unrealistic" counts: an 84-issue run sorted as a 28-page book. Now it reads "84 × 28 pp", and its whole length counts. Eight wrong Open Library counts were corrected.

- **In his words:** "Yes, fix them."
- **Sources:** 11c9b5a

<a id="f-119"></a>
### F-119 · 2026-11-20 · Collections split into volumes; a publication line "in words"
**Status:** in force · **Version:** 2.36.0

The booklog's old WordPress publication lines held things that publisher, year and pages can't say. Collections of separate albums became books of their own, each with the set's date, rating and post (Bone 1–9). An edition can carry a free line, opened from a small pen, that replaces the generated one on its page and is published as `publication:`.

- **Rejected:** a separate line visible everywhere.
- **In his words:** "I realise the original really only worked because this was an unstructured text field". "Let's discuss first." "Split Strangers in Paradise into its volumes, let the first volume be the one with the review on boeken.tsuk.org." "a small icon to add an exception". "Ask me book by book if you're not sure."
- **Sources:** 5d7f960

<a id="f-120"></a>
### F-120 · 2026-11-20 · Booklog cover file names never differ only in case
**Status:** in force · **Version:** 2.36.1

`bone.jpg` and `Bone.jpg` are one file on Windows and Mac. A new cover takes the next free name whatever its case.

- **Sources:** e89646b

<a id="f-121"></a>
### F-121 · 2026-11-20 · No cover links to another site
**Status:** in force · **Version:** 2.38.0, widened by [F-136](#f-136)

Every kept cover points at the server's own copy. Catalogue covers are copied at once or in the background.

- **In his words:** "I do not want any images to link to outside sources. They should all be on the VPS."

<a id="f-122"></a>
### F-122 · 2026-11-20 · Page counts from Hardcover, with the key kept on the server
**Status:** in force · **Version:** 2.37.0–2.37.2

After a scan without pages, the server asks Hardcover with its own token. Failing that, it takes the median of the Open Library work. A count that is already there is never changed.

- **Sources:** 148f4b5, 627a60d

<a id="f-123"></a>
### F-123 · 2026-11-20 · A queue through the books without a cover
**Status:** in force · **Version:** 2.38.0

*Go through them* walks the coverless copies one at a time. *No cover exists* is remembered on the copy and takes it out of the queue for good. Amazon's picture by ISBN-10 is one more candidate.

- **Sources:** ca38de0

<a id="f-124"></a>
### F-124 · 2026-11-20 · Missing series volumes from Hardcover, checked monthly
**Status:** superseded by [F-126](#f-126) · **Version:** 2.39.0–2.39.1

Measured first: strong on novels, weak on Flemish comics. A series could look itself up on Hardcover. The strip's dots got names and *Want it*, and a monthly timer looks for new volumes. His numbers always win: a different number is said, never applied.

- **Rejected:** having the assistant read Wikipedia (offered; he chose Hardcover).
- **In his words:** "Yes, both."
- **Sources:** 3179c7e, 0bb6caf

<a id="f-125"></a>
### F-125 · 2026-11-21 · Database copies made by hand don't stay around
**Status:** in force · **Version:** —

55 copies made before bulk changes (8.2 GB) had piled up. A copy is still made before each bulk change, and deleted once the change is checked. The nightly copies are the history.

- **In his words:** "Yes, delete them."

<a id="f-126"></a>
### F-126 · 2026-11-21 · Series: one quiet Look up, and a window with the whole series
**Status:** in force · **Version:** 2.40.0–2.44.0

The series page was "much too busy". Now one *Look up* asks Hardcover (signed in) and Wikidata (from the device, signed out too). It opens a window with the whole series by number, where each volume can go on To read, or all at once.

- A series' length is never shown below his own highest number.
- *Finished* (*afgelopen*) and *Done with it* (*ik stop ermee*) are his own marks, not Hardcover's guess. Done with it wins, and the monthly check skips both.
- A #0 counts.
- The Wikidata item can be corrected.
- Books without a number can be numbered from the sources.
- Titles match with or without brackets. A near-match asks "Maybe your X?", and a no is remembered.

- **Rejected:** *Want it* on the strip's dots ([F-124](#f-124)); a To buy list; the names *complete / voltooid / gestopt*; automatic fuzzy matching.
- **In his words:** "This UI is much too busy. Replace 'How many in the series' and 'Look up on Hardcover' with 'Look up'." "when I am done with a series it is not relevant whether it is finished". "if items plausibly match I'd like to say yes and change them".
- **Sources:** b3fb3b6, 1b7e93b, 03ea88d, 9b1024b, 3a0917d, 46c6b9d

<a id="f-127"></a>
### F-127 · 2026-11-21 · Propose categories for any selection
**Status:** in force; reverses [F-103](#f-103) · **Version:** 2.40.2

Since [F-101](#f-101) no book lacked a category, so the button never showed. Now it is offered for any selection. A book's own categories are shown, never ticked by themselves, and replaced only on a tick.

- **In his words:** "Yes, deploy both."
- **Sources:** 4eaefc8

<a id="f-128"></a>
### F-128 · 2026-11-21 · More than three values become one chip; every filter has "none"
**Status:** in force · **Version:** 2.41.0

Seventeen left-out categories filled the screen. Now they fold into "n left out". Each filter that can be empty gets a value for books with none (No category, `=none`).

- **In his words:** "If a lot of items have been selected in a filter with multiple values, don't just list them al like this -- make it 'n selected'. Also, add a metacategories 'no category', 'no language' etc."
- **Sources:** 52064b3

<a id="f-129"></a>
### F-129 · 2026-11-21 · Back returns to the list as you left it
**Status:** in force · **Version:** 2.43.0, corrected in 2.44.1

Back lost searches and scroll positions. In 2.43.0 each view kept its search, scroll and open book, and Back from an author or series reopened the book. The same day it was corrected: Back from a book's author or series shows the list the book was opened from, with its filters, order and scroll.

- **Rejected:** reopening the book.
- **Sources:** 56fcab9, 2842a4c

<a id="f-130"></a>
### F-130 · 2026-11-21 · Numbered releases with release notes, and docs in every release
**Status:** in force · **Version:** —

The release notes were written back to 1.0 from the commit history. From 2026-11-25, every version bump carries its release-notes entry and the matching docs and README in the same commit (CLAUDE.md). Docs-only commits don't bump the version.

- **In his words:** "Make a note to always update release notes and to make sure the documentation is not out of date."
- **Sources:** a754df6, e092912

<a id="f-131"></a>
### F-131 · 2026-11-21 · A photo of a whole shelf: dropped
**Status:** dropped · **Version:** —

Stage 7 of [F-106](#f-106). He had first said yes. Photographing one cover with the assistant stays.

- **In his words:** "I won't be doing the entire shelf scan."
- **Sources:** dcba934

<a id="f-132"></a>
### F-132 · 2026-11-21 · The year as one picture: design B
**Status:** superseded by [F-141](#f-141) · **Version:** built, never deployed

Three designs were drawn from his 2025: every cover in order, the best larger, or a row per month. He chose B, the books he rated 9 or more large and the rest small. On 2026-12-05 he found it "a little light", and it became the last card of the year deck.

- **In his words:** "the best larger"
- **Sources:** 409f667

<a id="f-133"></a>
### F-133 · 2026-11-21 · README pictures may show his real shelf
**Status:** in force · **Version:** —

This covers screenshots, not copying production data in general.

- **In his words:** "there are no data sensitivity issues"

---

## 2026-11-22 to 2026-12-06 · Out to other sites; losing nothing

<a id="f-134"></a>
### F-134 · 2026-11-22 · Exports ask which lists, and whether review text goes in
**Status:** in force · **Version:** 2.45.0–2.45.1, tightened 2.53.1 and 3.17.0

The JSON and Goodreads exports show the lists first, all ticked. Ratings, reads and dates always go in, and review text can be left out. Since 2.53.1, a book no longer carries the names and notes of lists that weren't ticked. Since 3.17.0, a review still being written stays out unless it is asked for.

- **Sources:** cf0a73a, af9b403, a3114a2

<a id="f-135"></a>
### F-135 · 2026-11-25 · Your reading as a website
**Status:** in force · **Version:** 2.46.0–2.47.0

Settings → As a file → As a website exports a zip: either plain HTML that can be browsed (home, A–Z, a page per list, book, author, series, category and tag), or Markdown with front matter for Hugo or Eleventy.

- **Rejected:** 2.46.0's first HTML, one page per reading status.
- **Sources:** 595fd82, 62e7c33

<a id="f-136"></a>
### F-136 · 2026-11-25 · The server keeps covers from any public https host
**Status:** in force; replaces the host list of [F-011](#f-011) and [F-121](#f-121) · **Version:** 2.46.0

Covers linked from elsewhere still need a copy on the server. Instead of adding hosts one by one, the server takes any https host on the public web, checking on connecting and on every redirect that it isn't on its own network. An hourly timer fetches what is waiting.

- **Sources:** 595fd82, 0c54935

<a id="f-137"></a>
### F-137 · 2026-11-25 · Nothing deploys that hasn't passed its checks
**Status:** in force · **Version:** from 2.45.3

2.45.2 shipped missing a bracket, and app.js didn't load. The checks were added in steps:

1. From then on, the deploy refuses a script that doesn't parse.
2. Since 2.49.8, both test suites run before every deploy.
3. Since 2.49.10, an end-to-end journey in headless Chrome runs too: add offline, reload, sync, a second device.
4. Since 3.18.1, browser regression scenarios run, each written to fail on the bug it guards.

A change under server/ also runs the Django tests before it is offered for deploy. That was missed once, for 2.48.4.

- **Sources:** ddb2a10, 918ce43, 0808088, f43e126

<a id="f-138"></a>
### F-138 · 2026-11-27 · Folio to Hardcover, one way
**Status:** in force · **Version:** 2.48.0

Michel wanted Folio's reading to reach Hardcover, LibraryThing, Goodreads and StoryGraph without his help. Only Hardcover can be written by a program. So the sync runs one way, Folio to Hardcover, nightly, and nothing comes back. The others keep the CSV ([F-048](#f-048)). His answers to the plan (plans/hardcover-sync-plan.md):

- Only books with a reading status go.
- Ratings go, reviews don't.
- Books that can't be matched are left out and counted.

Books are matched by ISBN or ASIN, and also by title, but only against his own Hardcover library: exactly one book with a writer of the same surname. What is already on Hardcover is adopted, never deleted. A read within a month of Folio's date is the same read.

- **Rejected:** scripting the other sites (it breaks their terms and breaks on every redesign); sending reviews (they would be public); title search across the whole catalogue; a screen for matching by hand (waits for the counts).
- **In his words:** "Yes, as recommended." "Yes, add it."
- **Sources:** ab666a0, 5e730ac, 91b3352, 7421d3d

<a id="f-139"></a>
### F-139 · 2026-12-04 · Typed text is never thrown away without asking
**Status:** in force · **Version:** 2.48.1–2.48.2, 2.49.4

A half-written review was lost to a click beside the sheet, and later ("I lost text I typed AGAIN") to the new-version Reload. Now:

- A tap beside a sheet with typed text does nothing.
- Cancel, ×, Escape and Back ask "Throw away what you wrote?". Save never asks.
- The new-version offer waits until the sheet is closed, and Reload asks first.

- **In his words:** "this kind of thing should NEVER happen. I do NOT want to lose text I wrote without explicitly giving my consent."
- **Sources:** 0e3b7aa, d2a7d42, b96e1e4

<a id="f-140"></a>
### F-140 · 2026-12-05 · Every book has a language
**Status:** in force · **Version:** 2.48.4–2.48.5

102 of 4,181 editions had none. A book or edition is not saved without one, and every edition was filled from the catalogues, the ISBN, or the original language. The three left unknown he set to English. The side effect of moving 86 booklog covers was fixed in 2.48.5.

- **In his words:** "A book can't not have a language — if books are missing their language, they need to be amended."
- **Sources:** fefd431, 1f9f62e

<a id="f-141"></a>
### F-141 · 2026-12-05 · The year as a deck of findings, like Wrapped
**Status:** in force · **Version:** 2.49.0

Shown the year picture ([F-132](#f-132)), Michel found it "a little light" and wanted surprises. Now Statistics narrowed to one year opens *Jouw 2025*: full-screen story cards to save or share. Each card is a finding scored over all his dated reads, never filler. It is drawn on the device and sent nowhere, and the words are written in Dutch first. Days on which many books were logged at once are kept out of anything about pace. The picture became the last card (plans/year-wrapped-plan.md).

- **In his words:** "a little light for a year in review". "more like Spotify's Wrapped, with surprising insights and connections you might not obviously make". "Yes, plan it."
- **Sources:** cd55d17, 138c6bd, e6b82e5

<a id="f-142"></a>
### F-142 · 2026-12-05 · What the year deck may say; comics counted apart
**Status:** in force · **Version:** 2.49.0

From his verdicts on the first findings:

- *Kinder or harder* speaks only for the kindest or hardest year of all, never "kindest since".
- *Out of order* and *waited on the shelf* are left out.
- Comics are counted beside books ("39 boeken en 12 comics"). Some years are mostly comics (2011: 140 of 160). Only the rules about time and series see them.
- In Dutch they are *comics*.

- **Rejected:** "kindest since X"; comics in every figure; *strips*.
- **In his words:** "Call it 'comics' in Dutch too. I would call 'strips' things like Suske en Wiske or Tintin, and Paper Girls is a comic. I almost only read comics."
- **Sources:** 8e91edc, da6ccf8, 4791c94

<a id="f-143"></a>
### F-143 · 2026-12-05 · A review begun while reading doesn't finish the book
**Status:** in force, refined by [F-155](#f-155) and [F-162](#f-162) · **Version:** 2.49.1, 2.49.6

He often starts a review halfway (The Fisherman at 41%), and a dated review closed the booklog post. Now a review on a Reading book has no date, and publishing holds it back while the book is open. Since 2.49.6, *Mark as read* finishes an already-written review without reopening the form, with Undo.

- **In his words:** "sometimes I start writing a review while reading, without having finished the book yet."
- **Also:** "I put the % read to 100%; I _just_ completed a review; I click 'mark as read'. I am prompted for a another review. That seems not logical." That led to 2.49.6.
- **Sources:** 19b17f1, 44e38f5

<a id="f-144"></a>
### F-144 · 2026-12-05 · A saved review is read back before the form closes
**Status:** in force · **Version:** 2.49.2

His finished review of The Fisherman was saved as its old text, and it couldn't be recovered. Now Save writes into the book as it is stored now, by review id, and reads it back. If it isn't there, the form stays open with a warning. Typed text is kept as a draft until it is safe. The booklog publisher no longer writes a stale copy over a book saved in the meantime.

- **In his words:** "I'd like it back."
- **Sources:** 100c4ac

<a id="f-145"></a>
### F-145 · 2026-12-05 · Five living documents; plans in docs/plans
**Status:** in force · **Version:** —

docs/ keeps using, server, booklog, development and release notes. Plans, finished or not, live in docs/plans as records of what was decided. Every branch except `main` and `gh-pages` was deleted.

- **In his words:** "All of them."
- **Sources:** 1d10d97

<a id="f-146"></a>
### F-146 · 2026-12-05 · One cache entry per public library
**Status:** in force · **Version:** 2.49.5

The 1.3 GB database was 1.2 GB of stale public-library cache, one entry per version of the shelf. Now there is one per library, and the database was compacted.

- **In his words:** "isn't 1.3 GB very large?" "Yes, fix it and clean up the cache."
- **Sources:** ffff4e5

<a id="f-147"></a>
### F-147 · 2026-12-06 · Covers no longer ride inside the book records
**Status:** in force; replaces part of [F-013](#f-013) · **Version:** 2.49.7

Inline thumbnails were 26 of the shelf's 37 MB. Where the server keeps a cover as a file, sync leaves the copy out, and old ones were removed: book data went to 6 MB. The cost was raised with him: offline, your own covers show only from the browser's cache.

- **Rejected:** keeping them as an offline fallback.
- **In his words:** "Move the inline thumbnails out."
- **Sources:** 6b3bfdd

<a id="f-148"></a>
### F-148 · 2026-12-06 · Fully offline use is an edge case
**Status:** in force; refines [F-001](#f-001) · **Version:** —

Don't keep duplicates or build machinery only for working entirely offline. Signed-out use still has to work ([F-074](#f-074)).

- **In his words:** "What exactly do you mean by 'offline covers'? Book covers that are shown in my phone app when I have no connection to the internet?" "Working completely offline is a very distant edge case."

<a id="f-149"></a>
### F-149 · 2026-12-06 · "Shelf synced" must be true
**Status:** in force · **Version:** 2.49.8–2.49.12

An outside review of 2.49.7 found four sync bugs, all fixed:

- The server says what it refused and why, and the device keeps refused records waiting and names them.
- A change that fails to save on the device stops the sync before the cursor moves.
- Uploads go in batches, so a 5,000-book first sync gets through.
- Sign-out says separately whether the server heard it and whether the device was emptied.

The sync rules moved into `sync.js`. A deletion from the server always reaches storage.

- **In his words:** "Yes, fix those."
- **Sources:** 918ce43, b605461, add5601, e1bca52

<a id="f-150"></a>
### F-150 · 2026-12-14 · A read that comes back from the booklog keeps Folio's id
**Status:** in force · **Version:** 2.49.13

How to Stop Time appeared twice after it was added to the booklog.

- **Sources:** 456d346

---

## 2026-12-14 to 2026-12-18 · From reviews to reads

<a id="f-151"></a>
### F-151 · 2026-12-15 · Page counts by title, from a list he ticks
**Status:** in force · **Version:** 2.50.0

387 editions without an ISBN-13 had no page count. `pages_by_title` proposes counts and their source:

- a comic gets its series' shared album count;
- other books are looked up at the KB, Hardcover and Open Library, by title and the writer's surname.

The proposals go into a list, and only ticked rows are written.

- **In his words:** "some books miss their page count; build the lookup by title". "ok with all"
- **Sources:** 870eacd

<a id="f-152"></a>
### F-152 · 2026-12-16 · A book shared from Goodreads is read from that page
**Status:** in force · **Version:** 2.51.0

Sharing Spread Me lost its cover, publisher and pages. Now the server reads the Goodreads page's own data, then fills gaps from Open Library and the national catalogue.

- **Rejected:** taking only an ISBN from it and leaving the rest to the assistant.
- **Sources:** cdb4546

<a id="f-153"></a>
### F-153 · 2026-12-17 · A server job never writes over what a device saved
**Status:** in force · **Version:** 2.51.1, tightened 2.53.0

A review and rating of Spread Me, written on the phone, were lost: the booklog import had stamped the book as just modified, so the phone's change looked stale. Now every server job writes through one guard. The job keeps the book's modified time and writes only if no device saved since it read; otherwise it waits for the next run. That covers the import, covers, series checks and every command run by hand.

- **In his words:** "Fix it", and "make sure there are no other bugs of the same type".
- **Sources:** 100514c

<a id="f-154"></a>
### F-154 · 2026-12-17 · When two devices disagree, the losing copy is kept aside
**Status:** in force; refined by [F-159](#f-159) · **Version:** 2.52.0

The later change still wins, but the other copy is kept, and a toast says so. The book page shows the differences, with *Use mine* and *Keep the newer one*.

- **Rejected:** silently dropping the loser.
- **In his words:** "keep the losing copy when two devices change the same book"
- **Sources:** a95a800

<a id="f-155"></a>
### F-155 · 2026-12-17 · Mark as read opens the book's sentence; only a begun review is finished as it is
**Status:** in force; narrows [F-143](#f-143) · **Version:** 2.52.1

2.49.6 finished the assistant's one-line summary as if it were his review. Now only a review begun in the form while reading counts as begun. Otherwise *Mark as read* opens the form on the sentence.

- **In his words:** "if there is a summary, open it so I can edit it, to make it a review if I want"
- **Sources:** 8ecbbc8

<a id="f-156"></a>
### F-156 · 2026-12-17 · Goodreads brought in line by hand, through its CSV
**Status:** done · **Version:** 2.52.2

The goal, in his words: "make sure the books I have marked as read on Folio are also marked as read on Goodreads". Goodreads has no write API, so its CSV import was used:

- A review goes over only where Goodreads has none.
- A Folio read Goodreads doesn't know goes over only with an ISBN or if it was read since 2021.
- Ratings were first rounded down. When it turned out Goodreads takes half stars, all 279 were set to Folio's value the same evening.

The other way, Goodreads' reads and reviews came into Folio. Only the five most recent went on to the booklog, and Seven Husbands too; the rest stayed in Folio only. The next day, on his idea ("some 'started reading this' dates could also be got from Goodreads"), 391 start days were taken from Goodreads' reading sessions, leaving out five spans longer than six months.

- **Rejected:** overwriting Goodreads reviews; rounding ratings.
- **In his words:** "Yes, use half stars." "I'm fine adding any reads on Goodreads to Folio, especially if they have reviews." "Only the recent 5." "All but the five."

<a id="f-157"></a>
### F-157 · 2026-12-18 · Data safety, from the outside review of 2.52.2
**Status:** in force · **Version:** 2.53.0–2.53.1

Six data bugs were reproduced, and fixed in two releases:

- If the device's storage can't be read at start, the app doesn't sync, and only books really deleted here are sent as deleted.
- Server jobs check both modified times.
- Begun reviews stay off the public library.
- A recovered draft keeps its rating, date and edition.
- Exports drop the lists that weren't ticked (2.53.1).

Not taken up: splitting app.js into modules, caching for search, explicit offline readiness, and a staging server. Claude advised against the last two.

- **Rejected:** the reviewer's server-side revision number for every write; checking both times does the job.
- **In his words:** "fix those four"
- **Sources:** 2b7814e, af9b403; Folio-review-2.52.2.md

<a id="f-158"></a>
### F-158 · 2026-12-18 · Each book keeps its history, through a database trigger
**Status:** in force · **Version:** 2.54.0

A trigger copies the old row on any write, whoever makes it: sync, jobs, publishing or raw SQL. It keeps the last 20 copies and everything from the last 30 days. *Earlier versions* offers *Bring this back*.

- **Rejected:** versioning in the app, which would miss writes that don't go through it.
- **Origin:** a month earlier, after data was lost on paper copies, he had asked: "If the backend is Django -- does that not keep an audit or record that we could get the lost data from?"
- **Sources:** 49f2c5d

<a id="f-159"></a>
### F-159 · 2026-12-18 · A book changed on two devices keeps both changes
**Status:** in force · **Version:** 2.55.0, 3.4.1

*Use mine* brought back the whole copy and dropped the other device's tag. Now each change remembers the version it started from, and the two copies are merged against it:

- reviews and editions matched by id, field by field;
- tags and categories as sets;
- one value per either-or list group.

He is asked only when both changed the same thing. 3.4.1 made it independent of arrival order: a change on a stale copy is no longer kept just because its clock was later. The server answers with its own copy, and the device merges.

- **Rejected:** taking a whole copy; last-writer-wins by timestamp.
- **In his words:** "do the conflict merging". "then do the sync fix"
- **Sources:** 4e806a3, 8f5b1bb

<a id="f-160"></a>
### F-160 · 2026-12-18 · Saved searches
**Status:** in force · **Version:** 2.56.0

A place, its filters and search text can be saved, named and synced, and are never shown publicly. On 2026-11-15 saved views had been left out of [F-032](#f-032); the outside review brought them back.

- **In his words:** "do them all"
- **Sources:** 1f157f1

<a id="f-161"></a>
### F-161 · 2026-12-18 · Where each detail came from; what he set by hand stays
**Status:** in force · **Version:** 2.57.0

Editions record where their publisher, year, pages and language came from, and books where their original language and categories came from. A value changed by hand is marked as his and never filled again, even when emptied, until *Unlock*. Settings → *Needs attention* counts gaps, duplicates, failures, begun reviews and copies kept aside, with *Later* and *Don't check*.

- **Sources:** 991dd1f

<a id="f-162"></a>
### F-162 · 2026-12-18 · A book has reads
**Status:** in force · **Version:** 2.58.0–3.0.0

"Reviews" stood for finished reads, given-up reads, drafts, the book's sentence and open booklog posts all at once. The lost reviews of The Fisherman and Spread Me came from guessing between them. Now a book has reads: each with an id, an edition, a state (planned, reading, finished or abandoned), a start and end day, progress, an optional review, and its booklog post. Michel's answers to the plan (plans/reading-records-plan.md):

1. Yes: the assistant's sentence becomes the book's *synopsis*, and stays the text of open posts until there is a review.
2. No private note: tags and list notes do that.
3. Yes: progress belongs to the read, so a reread starts at 0.
4. Yes: a read records its start day, and past ones come from the booklog's git history (his suggestion).
5. Yes: a 2.x copy of the app can't sync after the cut-over.

- **In his words:** "1 yes, 2 no, 3 yes, 4 yes, 5 yes". "continue with the next stages, no need to wait for my confirmation"
- **Rejected:** "reads as a lens" first, which Claude recommended; he chose to go as planned.
- **Sources:** 31ae2d0, 14fe359, 0f52d00, e83832b

<a id="f-163"></a>
### F-163 · 2026-12-18 · 3.0: the server stores reads; the booklog code stays on the old shape
**Status:** superseded by [F-176](#f-176) · **Version:** 3.0.0

Once the old shape could carry a read's start day and unknown keys, the two shapes were exact copies of each other. So rewriting about 600 lines of booklog code would have changed nothing. The server stores reads, and gives publishing and the import the old shape. Sync schema 4.

- **Sources:** e83832b

<a id="f-164"></a>
### F-164 · 2026-12-18 · The booklog records the day a read began
**Status:** in force · **Version:** 3.0.1–3.1.0

The booklog is the record of what was read, so a post carries `started:` and the import reads it back. 429 posts were republished. A read's dates show as one span ("16–17 December 2026"). After a data job, a dry run of the import comes before the timer starts again, because the next import would have wiped the 43 new start days.

- **Rejected:** the import merely keeping a day the post doesn't hold (3.0.1's first fix).
- **In his words:** "if it's better to update the booklog, by adding the start reading date, do so"
- **Sources:** bbf3189, ad50694

<a id="f-165"></a>
### F-165 · 2026-12-18 · Four of fourteen proposed year pictures
**Status:** done · **Version:** 3.2.0–3.4.2

An outside proposal offered fourteen visualisations for the deck. Four were built, from data that already exists:

- the year's rhythm against other years, replacing the burst and silence cards;
- writers' timelines, and *old friends*;
- the ups and downs of ratings;
- the year as a bookshelf of spines, as the closing card.

Thresholds were tuned on his own years, so a card speaks only when no other year was as far off. His answers: comics lie in a flat pile, the curve shows shares of the year, and a deck takes up to ten cards.

- **Left for later:** a reading score (too few start days), the year in literary history (no first-publication year), taste over the years, languages as ribbons, all years as one bookcase.
- **Not to be made:** the constellation, planned against read, the year without X.
- **In his words:** "Plan those four." "Comics in flat pile is OK." "shares of the year." "I'm fine with up to 10."
- **Sources:** 981e763, 278c89f, 81b415b, 44979cb, 4481056, 29dea90; Folio-year-in-review-visualisations.md

<a id="f-166"></a>
### F-166 · 2026-12-18 · Rules for reads, from the outside review of 3.0.1
**Status:** in force · **Version:** 3.3.1

- *Add review* while rereading writes on the read going on.
- *Did not finish* with a review begun gives one read.
- The public rating comes only from reviews visitors can see.
- A start day is the calendar day where you are, not in UTC.
- Every new edition gets an id of its own, so merges never fuse two editions.

Making *Add review* quieter (a pencil per ended read) was *Claude's call*.

- **In his words:** "Yes, start with 2–6."
- **Sources:** 7c1cb6f; Folio-review-3.0.1.md

<a id="f-167"></a>
### F-167 · 2026-12-18 · "Do all open issues": visitor preview, journal, calendar, read operations
**Status:** in force · **Version:** 3.5.0–3.6.1

- *See it as a visitor* shows the public library exactly as the server would serve it, even before sharing.
- A journal of reading events and a calendar of reads were added. A read that only says when it ended is a dot, never a made-up span.
- `reading.js` holds the operations on a read, each on one read found by its id: start, reread, progress, draft, finish, give up, edit.
- In Dutch the journal says *Uitgelezen*, because *Afgelopen* belongs to series.

- **In his words:** "Do all open issues. No need to wait for my approval."
- **Sources:** a88460b, 751a4ff, a148b1d

<a id="f-168"></a>
### F-168 · 2026-12-18 · Outside reviews: verify, fix, deploy, draft a reply
**Status:** in force as a practice · **Version:** —

From 3.0.1 on, Michel had Folio reviewed from outside and pasted each review in, often without a word. Every finding is reproduced before it counts. The real ones are fixed and deployed on his "Deploy x.y.z". Claude then drafts a reply to the reviewer for him to pass on, and the reviewer's answer comes back as the next round. This is read from how the sessions went, not a rule he stated.

- **In his words:** "First draft a concise reply to the review for the original reviewer." "Draft a reply to the reviewer"

<a id="f-169"></a>
### F-169 · 2026-12-18 · Journal and Calendar belong inside Statistics
**Status:** in force; reverses 3.6.0 · **Version:** 3.7.0

In 3.6.0 they were a fifth view. A view button is for what works on any list, and these only work with read books. So they are a choice inside Statistics, shown only when the books in view include a finished read.

- **In his words:** "they don't warrant a view mode of their own, they only work with read books; inside Statistics, and only when the statistics include read books"
- **Sources:** ebd3983

---

## 2026-12-19 to 2026-12-21 · The app on reads; what Folio knows of when

<a id="f-170"></a>
### F-170 · 2026-12-19 · Nothing made up, everything counted by the read
**Status:** in force · **Version:** 3.8.0–3.8.1

From the outside review of 3.7.0:

- *Mark as read* finishes the begun review, not the sentence.
- A book given up with nothing written is a read of its own and is never given a made-up day. Old given-up books were left without one.
- The journal and calendar count by the read, as the charts do.
- With one Year read chosen, the calendar shows only that year, with no arrows.

- **Rejected:** filling in a day for old given-up books.
- **In his words:** "Leave them." "Deploy 3.8.1."
- **Sources:** a35516d, 2888b93

<a id="f-171"></a>
### F-171 · 2026-12-19 · Over the years: discoveries across a whole reading life
**Status:** in force · **Version:** 3.9.0

The review suggested looking beyond the year. Measured on production first: *writers found again* is strong, *rerating* weak. His answers (plans/lifetime-discoveries-plan.md):

- It is a page to scroll, not a deck.
- Comics are kept out of every discovery.
- The plainer name: *Door de jaren* / *Over the years*.
- It is offered from ten years and a hundred reads.

From his verdicts on the findings:

- Phases come from categories, never from tags: a tag dates the word, not the taste.
- Gaps count only from the year the log is reliably kept (2011 for him).
- No months or seasons.
- How he rates comes first.

- **Rejected:** a deck; a fancier name; tags as phases.
- **In his words:** "Romantasy certainly is not new. It may have different categories in the past, like Romance + fantasy, or romance alone." "I didn't log them; count gaps after 2011 only." "Leave months out." "Nothing really new to me, except perhaps how I rate. The better ratings may be due to better information about the books I want to read (e.g. recommendations online, etc.)", which is why the card later said *Higher ratings* rather than *kinder*.
- **Sources:** 8f704a3, 56693f5, 66b6c1d, 66fa1ec

<a id="f-172"></a>
### F-172 · 2026-12-19 · A line must say what the page can't already show
**Status:** in force as a rule; the lines were reverted · **Version:** built as "3.10.0", reverted; 3.9.1

As he had asked, release 3 put the strongest lifetime line on writer and book pages ("35 books in 16 years"). It was taken out the same day, because the page already showed it. Only its counting fix shipped. Since then, a line earns its place only by comparing with something off-screen.

- **In his words:** "this doesn't seem useful, I could already _see_ what the sentence says before my eyes." "Drop them, ship the counting fix as 3.9.1."
- **Sources:** aa784e4, f69b0b1

<a id="f-173"></a>
### F-173 · 2026-12-19 · The cases first: read but not when, a year alone, reference works
**Status:** in force · **Version:** 3.10.0

He asked for a plan that allows for books probably read but never logged, To read, and books like cookbooks and dictionaries (plans/app-on-reads-plan.md). His answers:

1. Yes to *Read, I don't know when*. It puts a book on Read and counts it among books, never in a year. It gets no booklog post, because the booklog holds what was read when.
2. Yes to a read with only its year. It counts in that year and is never placed on a day.
3. A reference work (*Naslagwerk*) is a mark on the book, with a filter of its own. Proposed from tags and categories, confirmed book by book, and not for poetry.
4. To read without a copy is fine.
5. Cases first, then the move.

- **Rejected:** the Kitchen place, a tag or a category alone for reference works (*Kitchen Confidential* is read cover to cover); doing the move to reads first.
- **In his words:** "1. yes 2. yes 3. mark 4. fine 5. cases first"
- **Sources:** 3089193, 2897ac1, 3c503de

<a id="f-174"></a>
### F-174 · 2026-12-19 · The app works on reads, and stores them
**Status:** in force · **Version:** 3.11.0–3.13.0

1. The operations work on reads. The old operations are kept as an oracle in the tests and compared with the new ones over 27,797 sequences (3.11.0).
2. Everything that reads history goes through one view of a book's reads (3.12.0).
3. The device stores reads (3.13.0). The old rows are kept in a database of their own for one version. A reading list is now worked out from the latest read and no longer stored, and a To read book has a planned read. Sync schema 5; backup format 2, which still reads format 1.

- **Rejected:** the server converting through the old shape (books could change without the device hearing of it); keeping the old rows in the same database.
- **In his words:** "Deploy 3.13.0."
- **Sources:** 716a310, 2b9f110, 5b8d4ee

<a id="f-175"></a>
### F-175 · 2026-12-19 · Worktrees and branches go once their work is live
**Status:** in force · **Version:** —

On 2026-12-05 every branch but `main` and `gh-pages` was deleted ([F-145](#f-145)). After 3.14.0 went live, the leftover worktrees went too, and their branches on GitHub.

- **In his words:** "clean up the other worktrees". "Delete them." "delete the remote branches too"

<a id="f-176"></a>
### F-176 · 2026-12-20 · The booklog code moves onto reads after all: drafts are never published
**Status:** in force; reverses [F-163](#f-163) · **Version:** 3.14.0

Stage 5 was to be built only "if it earns it". It did: publishing still guessed between the sentence and the words begun, and could publish a draft as a post's text. Now publishing and the import see what each read is and write back onto reads by id. New posts take the sentence, never words begun.

- **In his words:** "start stage 5"
- **Sources:** 918a341

<a id="f-177"></a>
### F-177 · 2026-12-20 · Four invariants of reads, tested at random; reads keep their ids
**Status:** in force · **Version:** 3.14.1–3.16.1

From the outside review of 3.14.0:

- A draft finished on one device while edited on another is a conflict.
- A finished read stays when the book is planned or started again.
- Given-up reads keep their edition.

Then four invariants were checked over random sequences of operations, across two devices too: a recorded read survives, editions are kept, drafts behave, earlier reads are untouched. The checks found four more bugs: a start day leaking to an earlier read, reused ids, and first words becoming a new read. Since then reads keep their ids, which reverses 3.14.1's choice to give list-only reads new ones.

- **In his words:** "write the property-based tests for the four invariants". "Fix all four."
- **Sources:** 4c7505e, 88afa96, c4bf2a0

<a id="f-178"></a>
### F-178 · 2026-12-20 · Discoveries show their books; "Higher ratings", not "kinder"
**Status:** in force · **Version:** 3.15.0–3.15.1

"14 of 19" opens the nineteen. A higher average could as well mean better-chosen books, so the kicker says *Higher ratings* / *Hogere scores*, with the counts on each side.

- **Rejected:** *Kinder* / *Milder*.
- **In his words:** "make the Over the years discoveries clickable". "rename Milder to Higher ratings"
- **Sources:** d74cb41, 051b5d8

<a id="f-179"></a>
### F-179 · 2026-12-20 · A book off every reading list loses its open booklog post
**Status:** in force · **Version:** 3.15.2

Unticking Reading on The Ancient Mind never stuck, because the post kept `status: reading` and the import put it back. Now, when a book leaves every reading list, its to-read or reading post is deleted. The posts of finished reads stay ([F-110](#f-110)).

- **In his words:** "remove the post when a book leaves every list"
- **Sources:** a5d9613

<a id="f-180"></a>
### F-180 · 2026-12-20 · Release notes in the app, called "Release notes" in Dutch too
**Status:** in force · **Version:** 3.16.0

Settings → About shows the latest ten. Familiar English terms are kept rather than forcing a Dutch phrase.

- **Rejected:** *Wat er nieuw is*.
- **In his words:** "Wat er nieuw is is awkward."
- **Sources:** 202f05b, a52eeb0

<a id="f-181"></a>
### F-181 · 2026-12-20 · Two tabs, restore, exports, Start reading
**Status:** in force · **Version:** 3.17.0

From the outside review of 3.16.1:

- Every write reads the stored book and writes in one transaction, merging what another tab wrote. The tabs tell each other.
- A restore writes to storage before memory.
- Drafts stay out of every export unless asked.
- *I'm reading this one* acts on the read going on.
- *Type the ISBN* opens no camera.
- A book on no reading list gets *Start reading* and *To read*.

Set aside as clashing with earlier decisions: onboarding and imports for strangers, statistics as its own navigation, "bought twelve years ago, still waiting" ([F-094](#f-094)), rerating across rereads, separate physical copies, and dropping the required language ([F-140](#f-140)).

- **In his words:** "fix the five bugs and add Start reading"
- **Sources:** a3114a2

<a id="f-182"></a>
### F-182 · 2026-12-20 · What Folio knows of when: six levels
**Status:** in force · **Version:** 3.18.0

The reviewer asked for the principle to be stated before Folio says more about a life. There are six levels:

1. a day
2. a span
3. a year or month
4. a day logged but not read (a bulk day)
5. read, with no day
6. nothing

A day is named only from level 1, a period only from level 2, and an overlap only when two spans cross. Nothing recorded counts as nothing. Every feature asks `whenKnown`.

- **Sources:** 79ff475; plans/marginalia-and-on-this-date-plan.md

<a id="f-183"></a>
### F-183 · 2026-12-20 · On this date first
**Status:** in force · **Version:** 3.18.0–3.19.0

A band at the top of the journal shows what was finished, started or going on this day in other years. The day can be moved. It leaves out bulk days and today, and makes no comment on what sits side by side. Then *Around this date*: a quiet link under each read opens the journal at that read.

- **Rejected:** notes first, as the reviewer ranked them.
- **In his words:** "On this date first." "build Rond deze datum"
- **Sources:** 321ee87, 96fd0ef

<a id="f-184"></a>
### F-184 · 2026-12-20 · Notes while reading: dropped
**Status:** dropped; don't propose again · **Version:** —

The plan had private notes on a read, a Quote button in the review form, journal events and sync schema 6. None of it is to be built. What it taught stays: a new field on a read must be kept on both sides.

- **In his words:** "This sounds like too much hassle. It's something I wouldn't ever do, I think."
- **Sources:** bf76b03

<a id="f-185"></a>
### F-185 · 2026-12-20 · Saved means saved
**Status:** in force · **Version:** 3.18.1, 3.19.1

From the follow-up review of 3.18.0 and its retest, every bug reproduced and fixed:

- Every write goes through one path. When storage refuses, memory and the sync marks go back, the page says so, and no toast claims success.
- Deleting goes to storage first.
- The review form writes only the fields changed since it opened, so a change made in another tab stays.

- **In his words:** "fix them all". "Fix all four."
- **Sources:** f43e126, 543a415

<a id="f-186"></a>
### F-186 · 2026-12-20 · Reads that may have been logged afterwards are drawn hollow
**Status:** in force · **Version:** 3.20.0

A read ending on a day when five or more books were marked as read is shown as a hollow dot, "possibly logged afterwards". The recorded day is never changed or hidden.

- **In his words:** "build them"
- **Sources:** fbbfa97

<a id="f-187"></a>
### F-187 · 2026-12-20 · Comics and short books are read in a day
**Status:** in force · **Version:** 3.20.1

Christmas Eve 2011 was seven Terry Moore comics. Comics and books under 150 pages (his number) don't count toward a bulk day. All 25 of his bulk days turned out to be mostly comics, so none is left, and those days count again in On this date and the year deck.

- **In his words:** "If the book read is a comic or very short, it seems logical I started and ended it on the same day." "Yes, deploy it."
- **Sources:** 37cdebd

<a id="f-188"></a>
### F-188 · 2026-12-20 · In one go: series read straight through
**Status:** in force · **Version:** 3.21.0–3.21.1

A discovery: four or more books of one series, each finished within two days of the one before. Books only. It uses the reviewer's wording: where the runs fall, not when a habit began. He noted that since 2021 he mostly picks finished series, so the runs show opportunity as well as habit.

- **In his words:** "books only". "Yes, I picked mostly complete series since 2021." "use the reviewer's wording"
- **Sources:** 964b0d6, 7e09087

<a id="f-189"></a>
### F-189 · 2026-12-20 · Four "how you read" questions: no card earned
**Status:** not built · **Version:** —

The reviewer suggested four: reading two books at once, staying with a writer, what follows a doorstopper, and what follows a disappointment. The rule is to calculate privately first and build a card only if the result surprises. None did, and overlap depends on start days that are recorded unevenly.

- **In his words:** "Calculate the first four on my library." "Yes, read them."

<a id="f-190"></a>
### F-190 · 2026-12-21 · An audiobook's length: 20h 27m in English, stored as the booklog has it
**Status:** in force · **Version:** 3.21.2

It is stored as "20u 27m", shown in the app's language, and can be typed as 20:27.

- **In his words:** "In English, the duration of an audiobook should be xxh yym -- entry should also work as hh:mm."
- **Sources:** 7e83490

<a id="f-191"></a>
### F-191 · 2026-12-21 · A decision log, kept current with every decision
**Status:** in force · **Version:** —

This log was rebuilt from the commits, plans, reviews, the booklog's log and his own messages in the sessions, so his thinking over the project can be looked up, reversals included. From now on CLAUDE.md asks for each new decision to get its entry in the same commit as the change, and for the entry it changes to point to it.

- **In his words:** "recreate a list of ADRs in chronological order. This should allow me to refer to past decisions (including reverted ones) to have a log of my thinking over the development time." "add a CLAUDE.md rule to keep the decision log current"
- **Sources:** c3b7e97, cf74035

<a id="f-192"></a>
### F-192 · 2026-12-21 · A fresh look at 3.21.2: the plan first, nothing fixed yet
**Status:** done; answered in [F-193](#f-193) · **Version:** —

Michel asked for a fresh look at the whole project. Thirty-one readers went over 3.21.2 and every finding was checked by a second one. Offered the fix of the one data bug found (a reread can end up with two reads under one id, and lose the earlier review) or the plan, he took the plan (plans/fresh-look-plan.md). Nothing in it was decided at that point: its answer on size (do not split `app.js` or `styles.css`; move rules into tested modules one at a time), its order of work and its lists of UX points and features were Claude's recommendations, with ten questions for him at the end.

- **Set aside for now:** fixing the reread bug first; it is stage 0 of the plan.
- **In his words:** "Take a fresh look at this project. Are there opportunities for refactoring? Should I be concerned about the huge app.js and the very large css file? Do you have input about the UX/UI? Any ideas for features?" "Write the plan first"
- **Sources:** plans/fresh-look-plan.md

<a id="f-193"></a>
### F-193 · 2026-12-21 · The fresh look answered: both big files stay whole
**Status:** in force; the plan is closed at 3.27.0 ([F-201](#f-201)); order and Dutch words completed in [F-195](#f-195) · **Version:** —

His answers to the ten questions of the plan (plans/fresh-look-plan.md):

1. `app.js` and `styles.css` are not split. Rules move out into tested modules one at a time. Not splitting was Claude's recommendation, weighed from three assigned positions; he agreed.
2. The three rules for new work go into CLAUDE.md ([F-194](#f-194)).
3. The eight CSS declarations that never applied are deleted, so the screen stays as it is.
4. Statistics is dropped only on a fresh start; tapping another place stays in Statistics.
5. Dutch wording: *boeklog* (his own word, for both *boekenlog* and *booklog*), *opslaan*, *kopie*, *Lengte* for the order, and *Gelezen* stays as the heading over a book's reads. The other pairs are not answered yet.
6. A session may look at production, read only, for books with two reads under one id and for the book with original language `myz`.
7. The VPS visit is cleared, in one go.
8. Three features beyond the search of stage 3: Needs attention learns series slips and translations held twice; "Already on your shelf" says what he has; the Goodreads export sends half stars, which he chose in [F-156](#f-156).
9. The light theme's faint text is darkened.
10. On a desktop, covers, cards and statistics may grow wider; the list keeps its column.

- **Rejected:** making the two visible dead declarations work (tinted active filter chips, a narrow Number field); leaving Statistics when another place is tapped; *boekenlog* and *booklog*; *bewaren*; *Omvang*; *Lezingen*; leaving the light theme as it is.
- **In his words:** "1. yes" "2. add all three as written" "3. delete all" "4. only fresh start" "5. booklog: boeklog; save: opslaan; edition: kopie; length: lengte; reads: gelezen" "6. yes" "7. yes" "8. all three" "9. darken light text" "10. yes"
- **Sources:** plans/fresh-look-plan.md

<a id="f-194"></a>
### F-194 · 2026-12-21 · New work: rules in tested modules, compound selectors, development.md as it is now
**Status:** in force · **Version:** —

Three rules in CLAUDE.md, proposed by the fresh look to hold the growth of `app.js` without splitting it. A rule that decides what is stored, sent, published, exported or listed is written in a module with a node test and called from `app.js`, never inside a sheet's closure. A CSS modifier that must beat its component is written as a compound selector under that component's banner, not at the end of the file. `docs/development.md` says how things are now, never since when. The wording is Claude's; he took it as written.

- **In his words:** "add all three as written"
- **Sources:** plans/fresh-look-plan.md, stage 4

<a id="f-195"></a>
### F-195 · 2026-12-21 · The reviewer's order, the start day first, ten Dutch words, and a search that says why
**Status:** in force; the plan is closed at 3.27.0 ([F-201](#f-201)) · **Version:** —

An outside reviewer read the fresh-look plan ([F-192](#f-192), [F-193](#f-193)) and endorsed it with amendments; Claude checked each against 3.21.2 and folded the technical ones into the plan (a reread's id must survive, not only be unique; a look back through earlier versions for reviews already lost; the search cache cleared with the terms). Four were his to decide:

1. **Order:** the reviewer's. Stage 0, stage 1 with three Dutch settings, stage 2, the search, then four points of stage 5 (the start day, error messages on screen, focus in sheets, another edition by hand), then his three features. The six moves of rules into tested modules are not six releases in a row: each comes just before the change that needs it.
2. **Correcting and clearing a read's start day** moves up, first of stage 5; a start day Folio inferred wrongly can be removed and stays removed through an import.
3. **Dutch words:** *bespreking*, *reeks*, *boekenkast*, *score*, *bladzijde* for a book's page and *pagina* for a page of the app, *Zo laten*, *Geen dubbel*, *Onbekend*, *ISBN typen*, *Zoeken…*. With [F-193](#f-193) every word pair of the plan is decided. Applied in 3.21.4 (*ISBN typen*, *Zoeken…*) and 3.25.1 (the rest). *Claude's call* in applying them: it is *het* boeklog; *bewaren* stays where Folio keeps something and nobody presses Save; *exemplaar* stays for a copy he holds; the start day's *Niet bekend* stays.
4. **A search that reaches reviews, notes and tags** keeps his Order; a row found only through one of them says so in its meta line.

- **Rejected:** the plan's own order (stages 0 to 3, then his features, then the rest of stage 5); moving *Export what the view shows* up (it stays in stage 6); *recensie*, *serie*, *plank*, *beoordeling*, *Laten zo*, *Niet gezegd*, *Niet misschien hetzelfde boek*, *Typ het ISBN*, *Aan het zoeken…*; ordering search results by relevance. The reviewer's *exemplaar* for an edition was not taken up: *kopie* stands.
- **In his words:** "Reviewer's order (Recommended)" "Start day (Recommended)" "Take all ten" "Mark why found (Recommended)" (his choices in the question dialog)
- **Sources:** plans/fresh-look-plan.md, *Questions from the review*

<a id="f-196"></a>
### F-196 · 2026-12-22 · A review with a day puts a book on Read
**Status:** in force · **Version:** 3.25.0

A review with the day it was read, on a book that is on no reading list, left the book off *Read*, with *Start reading* still offered. The day says it was read, so the book now goes on *Read* by itself. Claude suggested it with the list of what was left of stage 5 ([F-193](#f-193)), as one of two points that were his to decide; he chose all eight without changing it. The other, leaving Statistics when another place is tapped, he had answered before (no). No reading status still doesn't mean unread ([F-094](#f-094)): this is about a day he gives.

*Claude's call:* only a day given now counts, so a correction of an old review doesn't put back a book he took off *Read*; a book on *To read* stays there; a review without a day changes nothing.

- **Rejected:** leaving the status to be set by hand.
- **In his words:** "The eight fixes" (his choice of what to start with)
- **Sources:** plans/fresh-look-plan.md, stage 5

<a id="f-197"></a>
### F-197 · 2026-12-22 · Six of the seven matters of taste; the journal's rows of controls stay
**Status:** in force · **Version:** 3.26.0

The last of stage 5 of the fresh look ([F-193](#f-193)), shown to him with pictures of his own books and a recommendation for each. Built: a desktop's width used by covers, cards and statistics (his answer 10 already); the rating never cut off in a phone's list (it was, on 404 of 1,407 rated rows of *Read*); *Year read* and *Rating* first among the filters on *Read*; a way to the latest year at the top of the charts; Back in a form opened from a book's page returns to that page; a copy moved by tapping its list on the page.

*Claude's call:* the frame is 1,440 px in every view, with the list at its 692 px on the left, so the view buttons don't move when the view changes; the journal keeps that width too, as it is read as text. The way to the latest year is only on *All books* and *Read*, unfiltered, and waits for five books finished in a year. On the page only the lists of where a copy is can be tapped; the reading status has its own buttons there.

- **Rejected:** folding away the journal's rows of controls on a phone, as each does something and hiding one costs a tap.
- **In his words:** "Do the six"
- **Sources:** plans/fresh-look-plan.md, stage 5, *Matters of taste*

<a id="f-198"></a>
### F-198 · 2026-12-22 · Three more of stage 6: scanning as can go or gone, exporting what is on screen, the server's jobs in About
**Status:** in force · **Version:** 3.27.0

He asked to see the rest of stage 6 of the fresh look ([F-193](#f-193)): twelve rows, of which Claude recommended three to build first, four as nice to have and five to skip. He chose the three. A pile can be scanned as *Can go* or *Gone*; a copy that was gone and is scanned onto a place is here again (it stayed marked gone). An export can be of what is on screen or of the selection. Settings → *About* says when each of the server's jobs last worked. The rules of stage 4 these needed moved into `places.js` and `exports.js`.

*Claude's call:* a mark chosen in the scanner lasts until it is closed and is never remembered for the next book; choosing *Can go* clears the lists, so a copy is only marked and stays where it is; an export of what is on screen names the books' lists and notes unless unticked, as the export of the whole shelf always did; a job is late after a time of its own (the booklog half an hour), and only then does Settings say so, under *About*.

- **Not chosen yet** (the first two turned down since, [F-199](#f-199)): his review of the previous volume when a series is picked up again; the voice in *Over the years*; a series' own list from Wikipedia or pasted text; *Can go* on the public library.
- **In his words:** "Build the three"
- **Sources:** plans/fresh-look-plan.md, stages 4 and 6

<a id="f-199"></a>
### F-199 · 2026-12-22 · No review of the previous volume, no voice in Over the years
**Status:** in force · **Version:** none, nothing was built

Two features of stage 6 of the fresh look that Claude recommended to build next. The first would show what he wrote about the previous volume when he picks a series up again after 90 days or more (54 such reads since 2011). The second would say in *Over the years* which voice read him books by several writers (Simon Vance, 9 books by 5 writers, rated 9.2 against 7.44 for his other audiobooks). He needs neither.

- **In his words:** "I don't need the previous review and the voice."
- **Sources:** plans/fresh-look-plan.md, stage 6; [F-198](#f-198)

<a id="f-200"></a>
### F-200 · 2026-12-22 · A book's own form doesn't say *Not a reference work*
**Status:** in force · **Version:** none, nothing was built

A book proposed under *Maybe reference works* is said not to be one with *Select*, then *Edit*. In a book's own form *Reference work* is a tick: left empty, it says nothing about a book never asked about, so the book stays in that list. Claude offered to add the no there; he doesn't need it.

- **In his words:** "No need"

<a id="f-201"></a>
### F-201 · 2026-12-22 · The fresh look plan is closed
**Status:** in force · **Version:** none, nothing was built

The plan of [F-192](#f-192) ends at 3.27.0. Asked whether to build *Can go* on the public library or to close the plan, he closed it. Built in two days, 3.21.3 to 3.27.0: stages 0 to 3, stage 5 but for one matter of taste, six features of stage 6, and the rules of stage 4 these needed in modules of their own.

- **Not built:** *Can go* on the public library; a series' own list from Wikipedia or pasted text; the numbers he lacks in a series as a line of text; a go-to box; new books by writers he keeps reading; a rating in company; how far a given-up read got, the server writing the backup format, his reviews as an e-book. Turned down before: [F-199](#f-199).
- *Claude's call:* the moves of stage 4 not made (ISBN and dates, bulk edit's rules, a test for bringing back an earlier version) are no task of their own any more; each waits for the next change that touches its code, as the rule for new work asks ([F-194](#f-194)).
- **In his words:** "Close the fresh look plan here"
- **Sources:** plans/fresh-look-plan.md

<a id="f-202"></a>
### F-202 · 2026-12-22 · The review of 3.27.0: a change to several books is of the copy each row shows
**Status:** in force; *Remove* and *Replace* since [F-203](#f-203) · **Version:** 3.27.1

An outside review of 3.27.0 found four bugs; Claude reproduced them and found four more nearby. He had all eight fixed, with a line in the export sheet saying what goes in of each book. A selection moved to a place, or lent, changes the copy each row shows and no other. *Undo* takes an either-or set, and the reading status, as one fact. The two days of a read are checked against what is stored when the form is saved, and a merge of two devices that would end a read before it began is a conflict. A phrase between quotes is found within one fact.

*Claude's call:* the counts beside a set of places are of the copies shown, as the change is; a list that asks for a note (*Lent out*) takes the copy shown, while any other list a copy of the book is on already counts as having the book; *Remove* and *Replace* for lists outside a set still take every copy off; when the two days clash, the form takes over the day changed elsewhere, so that both can be seen and corrected; the line in the export sheet is only there for part of the shelf.

- **Not taken up:** an export of the matching copies, until he needs one; only the matching copy's places on a filtered row, and a shorter name on the order button (*Toegevoegd* is still cut short on a phone with a filter on), neither of which was part of what he was asked.
- **In his words:** "Fix them all"
- **Sources:** the outside review of 3.27.0; [F-201](#f-201)

<a id="f-203"></a>
### F-203 · 2026-12-22 · *Remove* and *Replace* for several books take only the copy shown off a list
**Status:** in force; also beside an e-book since [F-204](#f-204) · **Version:** 3.27.2

[F-202](#f-202) left one exception: for the lists outside an either-or set, *Remove* and *Replace* under *Select* → *Edit* still took every copy of a book off, so replacing the lists of the copy at home could end the loan of the other. Claude pointed it out and suggested the same rule as for places; he asked for it.

*Claude's call:* the counts beside these lists are of the copies shown when removing or replacing; *Replace* puts what is chosen on the copy shown, even when another copy is on it; *Add* stays as it was in F-202.

- **Rejected:** taking every copy off, as it was meant until now.
- **In his words:** "Limit Remove and Replace to the copy shown"
- **Sources:** [F-202](#f-202)

<a id="f-204"></a>
### F-204 · 2026-12-22 · The review of 3.27.2: a selection is of the copy selected, and a copy is gone or in a place
**Status:** in force · **Version:** 3.27.3

An outside review of 3.27.2 found three bugs left in what [F-202](#f-202) and [F-203](#f-203) set out to do; Claude reproduced all three. Its three rules are followed: a selection keeps the identity of the copy selected; what is done to one copy doesn't change another without saying so; a copy that is gone is in no place, however the change arrived. Michel passed the review on without choosing among its proposals.

*Claude's call:* a row that shows another copy than the one selected isn't marked, and a tap on it selects that one instead; a book whose copy selected isn't there any more is left alone whole, its tags and reading status too, and named; *Replace* with the e-book selected puts what is chosen on the e-book; a form saves only what was changed in it, so a place chosen there makes a copy marked gone meanwhile here again, and a form saved without choosing one leaves it gone; between two devices it is a conflict, as the review proposed, unless only one of them changed where the copy is.

- **Kept:** with the e-book selected, a place (*None* too), *This copy*, and what is added under *Lists* still go to the paper copy, as a shelf holds paper. The review left that open ("where appropriate").
- **Sources:** the outside review of 3.27.2; [F-202](#f-202), [F-203](#f-203)

### F-205 · 2026-12-22 · The review of 3.27.3: every form saves only what was changed in it
**Status:** in force · **Version:** 3.27.4

An outside review of 3.27.3 found that *Edit details* wrote every field it showed, changed or not, so that a title corrected in one tab undid what another tab had done to the book meanwhile: a read begun, a read ended, a tag. Claude reproduced all three. Followed as proposed: a form is compared with itself as it opened, and only the difference is written on the record as it is by now; the reading status is left alone unless it was changed; where both changed the same field, the form wins, as before. The review's rule, that every editable form preserves the fields left untouched, is Folio's now. Michel passed the review on without choosing among its proposals.

*Claude's call:* it covers the forms of a book, an edition, *Add to* the booklog, lists, saved searches, roles, tags, categories and the public library; tags and categories are put together word by word rather than the form's list winning; pages typed for a paper book bring *paper* along when another tab made it an audiobook meanwhile, as the two go together; an edition deleted meanwhile is said to be, instead of coming back.

- **Sources:** the outside review of 3.27.3; [F-204](#f-204)

### F-206 · 2026-12-22 · The review of 3.27.4: a book deleted for good comes back only on purpose
**Status:** in force · **Version:** 3.27.5

An outside review of 3.27.4 found that a form still open in one tab brought back, into the Trash, a book deleted for good in another; Claude reproduced it for the book's form, the sheet of an edition, a review and a button on the page. Followed as proposed, at the storage itself: a change to a book needs the book to be there still. It also found a number left of a series taken off meanwhile, which the next series took: a series, its number and its label are one fact now. Michel passed the review on without choosing among its proposals.

*Claude's call:* *Undo* of a change doesn't bring a deleted book back either, *Undo* of *Combine* does; a number corrected in the form brings back the series another tab took off, as pages bring their format along ([F-205](#f-205)), but a series given another name elsewhere keeps that name; between two devices it is a conflict.

- **Left, as the review advises:** two tabs that change the title or introduction of the public library in different languages; the server takes both languages at once, so the second save puts the first one's back. To be mended (send and store only the language changed) with the next change to those settings.
- **Left at first too:** the two findings of the review of 3.27.5; mended in [F-207](#f-207).
- **Not undertaken, as it advises:** one collection of consistency checks for a whole book, run against every operation that changes one.
- **Sources:** the outside review of 3.27.4; [F-205](#f-205)

### F-207 · 2026-12-22 · The review of 3.27.5: its two findings mended now, not left on the list
**Status:** in force · **Version:** 3.27.6

An outside review of 3.27.5 found two more edge cases and advised to keep both for later. Claude reproduced them and put them on the list; Michel: "Fix them now". A form whose book was deleted for good never saves again, also when the book has been restored since: it would write the old book over the restored one, in the Trash. The number in a series and the label shown instead of it always come from one side, between two devices (a conflict) and when a change to several books is taken back; a series renamed on one side and a number corrected on the other still go together.

*Claude's call:* a review is the exception: it is written on the book as restored, found by its id, so that the words typed aren't lost; an *Undo* from before the deletion is refused as a form is; leaving the old form, or a page still open, shows the restored book.

- **Still left:** the public library's title in two languages ([F-206](#f-206)). Combining two books, and adding an edition to a book, still mixed the number of one with the label of the other; mended in [F-208](#f-208).
- **Sources:** the outside review of 3.27.5; [F-206](#f-206)

### F-208 · 2026-12-22 · Two books combined: the number in a series and its label come from one of them
**Status:** in force · **Version:** 3.27.7

What [F-207](#f-207) had left. Michel: "fix the label mismatch when combining books too". Number 6 combined with *4/5* gave a book that showed *4/5* and sorted as 6. The two now come from the book that stays, or from the other where that one has neither, or where the book goes by the other's title. The server's `combine` does the same, and so does a book found that becomes another edition of one on the shelf.

*Claude's call:* where both have the same number, a label only one of them has does come along; a number left of no series goes when the other book brings the series.

- **Not changed:** a book in a series without a number still takes the number of the other book, also where that one names the series otherwise (a translation).
- **Still left:** the public library's title in two languages ([F-206](#f-206)).
- **Sources:** [F-207](#f-207)

### F-209 · 2026-12-22 · The review of 3.27.7: its three small cases mended together, and the rules of a series tested over every combination
**Status:** in force · **Version:** 3.27.8

An outside review of 3.27.7 found three small cases and advised to mend them together. *Claude's call,* following that advice: a series taken off a single selected book takes its number and label along (`works.js setSeries`; it was done only for two books or more); number 0 is a number when a change to several books is taken back; and combining tells number 0 from no number, as the server already did.

Its other advice, to test what must always be so over combinations of a few values, is taken up for a book's place in a series: combining, two devices, a change taken back, and the app against the server.

- **Not undertaken:** such tests for the other rules it names (a deleted book, a copy that is gone), which have examples of their own; and, as it advises, another general review.
- **Still left:** the public library's title in two languages ([F-206](#f-206)).
- **Sources:** the outside review of 3.27.7; [F-208](#f-208)
