# ADR 0025: Pictures, tables, and YouTube videos in course text

- Status: Proposed (pull request 3 of spec 010 waits for the owner's approval)
- Date: 2026-12-19

## Context

The owner wants teachers to add pictures, tables, and YouTube videos to course text (spec 010).
[ADR 0020](0020-course-content-editor-pdf-and-files.md) and the site's security policy allow no
outside content, and [ADR 0022](0022-quill-editor.md) gave up writing tables. YouTube's player is
an outside service shown inside the site's pages.

## Decision

1. **Security policy**: `img-src` gains the files bucket's own address. `frame-src` becomes
   `https://www.youtube-nocookie.com`. Nothing else changes, and no YouTube script is loaded.
2. **Videos**: store the video's ID, start, and title only. Load the player when the reader presses
   Play. The frame alone is told the site's address, not the page's, because YouTube refuses to play
   otherwise. The site's `no-referrer` header stays.
3. **Pictures**: redrawn in the browser as JPEG of at most 1,600 pixels, without place or camera
   details. The service refuses any that still hold them. Kept in the private files bucket and shown
   by five-minute links.
4. **Tables**: keep Quill, and hold a table as one block with a plain field in each cell. This
   replaces ADR 0022's "tables can no longer be written".

## Consequences

- After Play, YouTube learns the reader's network address and which site they are on, and may show
  advertising. The privacy page says so.
- A fault in YouTube's player stays inside its frame and cannot read the site's pages or sign-in.
- Table cells hold words and line breaks, not bold or links. Old tables with more than that are kept
  but cannot be edited.
- A video can disappear if its owner removes it.

## Alternatives

Loading the player with the page (tells YouTube about every reader); uploading videos (storage and
transfer cost); any site in a frame (much wider risk); Quill's own table module (tested; it loses or
scatters words in common cases); another editor.
