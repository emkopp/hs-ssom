# Contract: The Address, Read It All, and the Two Links

This adds to [spec 018's contract](../../018-irenaeus-chapters/contracts/page.md) and
[spec 017's](../../017-irenaeus/contracts/page.md#behavior), and replaces them where they differ. The decisions (D1 to D10)
are in [plan.md](../plan.md#decisions). The words are in [spec.md](../spec.md#wording).

## The address

| Shown | Address |
|-------|---------|
| A chapter | `/fast-tracks/irenaeus#III.11` |
| A preface | `/fast-tracks/irenaeus#III.preface` |
| A whole book, in **Read it all** | `/fast-tracks/irenaeus#III` |
| **Start here**, with I.8 below | `/fast-tracks/irenaeus`, the plain address |

Any other text after the `#` names nothing: `#II.99`, `#VI.1`, `#iii.11`, `#III.0`, `#III.011`. The page opens as from the
plain address, which replaces it with no step.

## Opening, loading again, Back, and Forward

| Address | Result |
|---------|--------|
| A chapter or preface | Its heading has the focus, and the page scrolls as for a chosen chapter |
| A whole book | The heading of its preface has the focus and is at the top |
| Plain | On opening: the top of the page, no focus moved, I.8 below |

- Only the book of the address is fetched, and it is right from the first drawing: I.8 never shows first.
- The list of chapters closes. The words in the search box and its results stay on Back and Forward.
- An address typed over the present one in the same tab works like Back.

## Steps

| Choice | Steps |
|--------|-------|
| Book button, entry, stop, Back, On, result, **Read it all**, **Go chapter by chapter** | One, if it changes what is shown |
| Any of them that leads to what is already shown | None. The reader goes to its start, or to the passage |
| Arrows, lists, notes, typing a search, **Show more**, **Try again**, **Begin the walk**, the Bible site, and the two new links | None |

The first choice from the plain address also gives the present entry the name of what is shown, I.8 (D5). So after I.9 and
III.1 from the plain address, Back shows I.9, then I.8, then leaves the page.

## Read it all

| Action | Result |
|--------|--------|
| **Read it all** | The whole of the book being read. No scrolling or focus change, as today |
| Dark book button, while it is on | That whole book. The heading of its preface has the focus. **Read it all** stays on |
| Which dark button is pressed | The book shown, in both ways of reading |
| **Go chapter by chapter** | The chapter last read, if it is in the book shown; else that book's first stop. No scrolling or focus change, as today |
| Stop or search result | Opens chapter by chapter, as today |

The round row of book buttons, `.ir-shelf`, is gone. A book reached whole by loading again, or by Back from a chapter of
another book, has no chapter to go back to: **Go chapter by chapter** opens its first stop.

## The link to the picture

- At the nine stops' chapters, in a line of its own below Back and On, also while the book loads. Not in **Read it all**.
- Focus goes to the marked stop in the picture, whose id is `ir-stop-1` to `ir-stop-9`. The title of the picture goes to
  the top of the screen; then, if the stop is not in view, it comes into view, inside the picture too.

## "Back to the results"

- Shown while the search has at least one result and a chapter is shown: after the chapter's heading and its caption, and
  between Back and On. On a narrow screen it may take a line of its own there. Both do the same.
- Focus goes to the button of the result opened last, in the middle of the screen. If none was opened since the search
  words last changed, it is the first result.
- The list is as it was left, with what **Show more** added.

## Both links

Buttons that look like links: Deep flame, underlined, no fill or border, at least 44 px high.

## The line in the fast track style

In "Technical rules" of `docs/fast-tracks/style/2026-fast-track-style.md`:

> - **The page address names the chapter being read**, after the `#`, so that loading the page again, the browser's Back
>   and Forward, and a copied link all lead to it. It holds nothing else: no search words, and nothing about the reader.
