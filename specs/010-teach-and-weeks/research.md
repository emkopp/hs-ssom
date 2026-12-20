# Research: Teach and Weeks

Items marked **tested** were tried on 2026-12-19 in Chrome with small throwaway pages, not in the
app. Firefox and Safari were not available; [quickstart.md](quickstart.md) covers them by hand.

## R1. Weeks are today's sections, with more fields

**Decision**: Keep the stored `sections` list and its one versioned record. Add `topic`, `date`, and
`open` to a section, and `thisWeek` and `syllabusOpen` to the course. A section without `open` is
open.

**Why**: Existing courses become open weeks with no migration (FR-022). One record still means one
conditional write for any change, so two teachers cannot overwrite each other.

**Alternatives**: One record for each week (reordering and "this week" would need multi-record
writes); renaming `sections` to `weeks` in storage (a migration for a word).

## R2. Unopened content is withheld in one place

**Decision**: The course store returns the full outline. One shared function, `forReaders`, makes the
reader's version: unopened weeks keep name, topic, and date, and lose their items. Every read route
uses the reader's version unless the request says `teaching=true` **and** the caller may edit that
course. Texts, documents, pictures, and the syllabus are served only if the outline in use lists them.

**Why**: The safe answer is the default, and forgetting the parameter can only show less. The
Courses pages never send it, so they show teachers exactly what students see (FR-002, FR-004).

**Alternatives**: Separate `/api/teach` addresses (duplicates every read route); hiding in the web
app (not a control, VI.5).

## R3. A whole week in one request

**Decision**: `GET …/sections/{sectionId}` returns the week, all its texts, and links for their
pictures. The function reads the outline, then the texts side by side with `GetItem`.

**Why**: Students see the full page at once. `GetItem` needs no new permission, and costs the same as
a batch read. The largest answer, 20 texts of 100 KB, is 2 MB; Lambda allows 6 MB.

## R4. The Teach list stays bounded

**Decision**: The list of classes includes each one's week counts only when there are 20 or fewer,
which is the most a teacher can have. Above that (administrators), it gives names only, and the
counts appear inside each class.

**Why**: At most 20 side-by-side reads, whatever the number of classes and years.

## R5. Size of the course record

**Decision**: Accept outline requests up to 256 KB, and refuse an outline over 350 KB as stored, with
a clear message.

**Why**: 40 weeks of 20 items with typical names is about 180 KB. Names in the longest characters
could pass DynamoDB's 400 KB limit, which would otherwise be an unexplained failure.

## R6. Keep Quill, and add formats to it

**Decision**: Stay with Quill 2.0.2 (ADR 0022). Add underline and highlight; alignment and boxes as
class names on a line; the dividing line, picture, video, and table as blocks of their own. A quote is
a kind of box.

**Why** (**tested**): all of these go into the editor and come back out unchanged, and add no inline
styles, so the style rule in the browser security policy stays. Neighboring lines with the same box
are one box, so two boxes of one kind side by side join; that is accepted.

## R7. Tables: a block with a real field in each cell

**Decision**: Hold a table as one block in the text. Each cell is a plain multi-line field. Cells hold
words and line breaks only. The block's buttons add and delete rows and columns. The stored format
does not change.

**Why** (**tested**): Quill's own table module was tried first. Adding, deleting, and undo worked, but
deleting across cells broke the grid, pasting into a cell scattered it, Backspace after a table pulled
the next line into the last cell, and a heading or list took its cell out of the table. With fields,
all of these behaved: typing, Enter, Tab, edges of a cell, undo of rows and of typing, pasting a
table, and deleting everything. Quill keeps its own copy of the text, so typed cells must be handed
back to it when the person leaves the table, and read live when saving; this was also tested.

**Old tables**: one with only words is edited like any other. One with joined cells, or with lists,
headings, links, or bold in a cell, is shown in the editor and kept exactly as it is, but can only be
deleted, not edited. Nothing is lost by saving, so today's warning goes away.

**Alternatives**: Quill's module with guards for each case (many guards, each a place to lose words);
a different editor (a third change of editor, for one feature).

## R8. Pictures are redrawn in the browser before they are sent

**Decision**: The browser draws the chosen picture at no more than 1,600 pixels on its longer side and
saves it as JPEG on white, then removes every optional part of the file. The service accepts only
JPEG files of up to 2 MB that hold no such parts.

**Why**: Redrawing drops the place and camera details, and makes the file small. Some browsers write
details of their own into the new file, hence the second step. Because one format is stored, the
service has one strict check, using the same shared code. A picture sent without the site is refused
if it holds details, so FR-026 does not depend on the browser.

**Alternatives**: Resizing in a function (a native image library, more memory and time); storing the
original (large, and holds the details).

## R9. Pictures wait in `pending/` until the text is saved

**Decision**: An added picture goes to `pending/`, as documents do. Saving the text copies the
pictures it newly mentions to the course's files, checks each copy, and deletes those it no longer
mentions. A picture's upload record is valid for 24 hours.

**Why**: A picture never saved is removed by the existing one-day rule. Checking the copy, not the
original, means a still-valid upload form cannot swap the file afterwards.

**Limit**: a text left unsaved for over a day loses its new pictures. Saving is refused with a message
that says so, and the writing stays on screen.

## R10. Pictures are shown by signed links

**Decision**: A week's answer includes a link for each picture its texts mention, valid for five
minutes. If a link has run out before a picture is shown, the page asks for the week again, once.
Browsers may keep a fetched picture for a day.

**Why**: Same privacy as documents, no new route, and no traffic through the function. `img-src` gains
only the files bucket's own address.

## R11. YouTube: its privacy-enhanced player, after a press

**Decision**: Store only the video's ID, start time, and title. Show our own Play button. On a press,
add a frame from `https://www.youtube-nocookie.com/embed/{id}` with
`referrerpolicy="strict-origin"`. `frame-src` gains only that address. No YouTube script is loaded.

**Why**: YouTube needs to be told which site it is on, or it shows "Error 153"
([requirements](https://developers.google.com/youtube/terms/required-minimum-functionality)), and
this site sends no such information. **Tested**: with the site's `no-referrer` header in place, the
attribute on the frame alone sends the site's address and not the page's. A frame without it sent
nothing. Some reports on the web say the attribute was not enough for them, so playing a real video on
dev is a release check.

**Alternatives**: Loading the player at once (tells YouTube about every reader); relaxing the header
for the whole site (tells every linked site).

## R12. Warning before writing is lost

**Decision**: TanStack Router's `useBlocker`, which covers links in the site, Back, and closing the
tab.

## R13. Browser tests without AWS

**Decision**: Add a second Playwright setup, `tests/browser`, run in the pull request checks. It
serves the built site with the real security headers, read from the OpenTofu file, and answers the API
from fixed data.

**Why**: jsdom cannot test selections, tables, drawing a picture, or the security policy. The existing
browser tests run only after a release, with two users who have no class. No AWS access is needed.

## Cost figures

Unit prices are those recorded in specs 001 and 009, not checked again today.
