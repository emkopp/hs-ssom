# Contract: Reading Progress

What the shared code offers, what each place shows, and how it looks. The format of what is kept is
[ADR 0030](../../../adr/0030-reading-progress-in-the-browser.md) and is not repeated here. The decisions (D1 to D14) are in
[plan.md](../plan.md#decisions). The words are in [spec.md](../spec.md#wording), word for word.

## The shared code

All in `apps/web/src/features/fast-tracks/progress/`:

| File | Holds |
|------|-------|
| `progress.ts` | Plain functions, with no React and no browser: the Zod schemas, reading one kept value, the time of a new act, `merge`, `completedAt`, and the words of a count |
| `store.ts` | Keys, `localStorage`, the memory, and `openProgress`. The only file that names a key or `localStorage` |
| `context.tsx` | The provider that `FastTrackRoute` puts around the page, and `useProgress()` |
| `pieces.tsx` | What both pages show: the mark, the check control, the counts, the part count, the offer, and "Your progress" |
| `progress.css` | Their look. Every class starts with `ft-` |

What a page gets from `useProgress()`. It never sees a key, the account, or `localStorage`:

| Name | Shape | Rule |
|------|-------|------|
| `read` | set of section names | Marked and not undone. May hold names that the fast track no longer has: a page counts only its own |
| `last` | section name or `null` | |
| `keeping` | `'browser'`, `'nowhere'`, or `'support'` | Chooses the sentence under the count |
| `mark(section, read)` | | Writes read or unread **as the reader chose it**. It never flips what is stored |
| `goneTo(section)` | | Replaces the last chapter |

- `merge(a, b)` takes and gives the entries of one account and fast track. `completedAt(entries, stops)` gives the time of the
  latest confirmation among the stops, or `null` if one is not read.
- `useProgress()` throws where there is no provider, so that a page can never share one memory by mistake.
- `Auth` gets one new function, `accountId(): string | null`: the `sub` of the signed-in user's profile, and `null`
  whenever `accessToken()` is.

## Opening and writing

| Step | What happens |
|------|--------------|
| Open, in a support view | Empty memory. `localStorage` is not touched at all, not even by the trial write |
| Open, otherwise | 1. If any entry of this account and fast track has a `v` above 1: nothing is used, and the memory starts empty. 2. Else valid entries are read. 3. The trial write, under `fast-tracks.progress.trial`, as long as a real entry, and removed at once. If any step fails, what was read still shows, and new acts go to memory |
| `mark`, `goneTo` | Look for a higher `v` again; read the stored entry; time the new one after it; write that one entry. If this fails, the act stays in memory, and so does everything until the page is loaded again |
| Leaving the page and coming back without a reload | From the browser: read again. From memory: the same memory, by account and fast track. In a support view: empty |

An entry that is not JSON, fails its schema, or has a `v` below 1 is damaged: ignored, and replaced only when that section is
next marked. Times are exactly as `toISOString()` writes them, so that comparing the text compares the times.

## What shows where

| Place | Not read | Read |
|-------|----------|------|
| End of the text, above Back and On, inside the chapter's section. Only when its text is there | Empty circle | Green check |
| Heading, on the line of "Chapter 8" | As today | The mark and "Read" |
| Entry in the chapter bar, row, grid, and list | As today | The mark on its top right corner; ", read" at the end of its name |
| Phone's box, for the present chapter | As today | The mark before the arrow; ", read" after the subtitle |
| Stop in the picture | As today | The mark; ", read" at the end of its name |
| Part button | None read: as today | "4 of 26 read"; with all, the mark and "All read". Irenaeus: at the right of the book's name, and at 50em or narrower on a line of its own under the name, above the subtitle; there, once any button has a count, all start at the top. Didache: at the right of "Chapters 1 to 6", and at 50em or narrower on a line of its own below it |
| Line under the picture, above the part buttons | "0 of 9 stops read", then "Check off each chapter when you have read it." | Main count; in Irenaeus the second count in place of that sentence. With all stops, the mark before the main count |
| Beside the control, not in **Read it all** | The count that this control changes | The same |

**As today** means the same elements, words, and names, so that the present tests hold unchanged.

- The control is a real checkbox in a label. Checking it moves nothing: no scroll, no focus change, no new address.
- **The new count is spoken** by one hidden element for each page, always there, with `aria-live="polite"` and **without**
  `role="status"` (D9). It is empty until a check or undo, then holds the count that this control changes, also in **Read it
  all**, and is emptied on going to another chapter. The count seen beside the control is plain text.

## The last chapter and the offer

| Choice | Is it the last chapter now? |
|--------|------------------------------|
| Entry, stop, part button, Back, On, search result, the offer itself, also when it was already open | Yes |
| Irenaeus: opening the address of a chapter or preface, or Back and Forward to one | Yes |
| I.8 or chapter 1 under **Start here** on arrival; **Read it all**, its book buttons, and the address of a whole book; leaving **Read it all** by its own button; checking off a chapter | No |

- **When it shows**: there is a last chapter that the fast track has, and in Irenaeus the address is the plain one; in the
  Didache no chapter was chosen since the page was opened.
- **Where**: under **Start here**, directly after its first paragraph. A main button, with the words beside it.
- **Words beside it**: the subtitle or name, a full stop unless it already ends in `?`, `!`, or `.`, a space, the main
  count, and a full stop: "Who can forgive sins? 4 of 9 stops read."

## The look

From the approved pictures. Sizes in `rem` unless in the drawing's own units.

| Part | Look |
|------|------|
| **Token** | `--color-green: #1e7b34; /* "read" only */` in `tokens.css` |
| **Mark** | One `<svg viewBox="0 0 20 20" aria-hidden="true">`: round, green ground, white ring `box-shadow: 0 0 0 2px`, and `M5.4 10.4l3.1 3.1 6.2-6.6` in white, 2.6 wide, round ends, no fill. 1.25 wide; 1.125 on an entry; 1 in a part button. `forced-color-adjust: none`, so that it shows in a high contrast mode |
| **On an entry** | On the `<li>`, not the button: `position: absolute; top: -0.4375rem; right: -0.25rem; pointer-events: none`, with the `<li>` `position: relative`. `.ir-all` and `.dd-entries` need `margin: -0.625rem; padding: 0.625rem` in place of 0.25, or their scrolling cuts the mark off. The first line of a read Irenaeus entry gets `padding-right: 0.5rem`, so that "Stop 4" is not covered |
| **On a stop** | A green circle, radius 11, white line 3, at `x + 18` and `y - 17`, or `y + 17` in Irenaeus when the label is above; the check, from its center, `M-5 .4l3.6 3.6 6.6-7.2`, 3 wide. All marks in one `<g aria-hidden="true">` after the last stop, with no pointer events: inside a stop's own group, the rules for its circle would recolor them |
| **Control** | Outline 1px `--color-field-line`, radius 1.5, at least `--height-action` high, padding `0.375 1.375 0.375 0.625`, gap 0.75, weight 600. Circle 1.75 with a 2px Stone line. Checked: outline and circle green, white check 2.4 wide |
| **Its check** | An `<svg>` over the checkbox, shown by `:checked`. **Not** a `data:` picture as in the design's drawing: the security rules and a test refuse those |
| **Its focus** | 3px Ink outline around the whole shape, 3px away |
| **On the dark chapter 5** | No fill, white words, lines, and outline; the checked circle is green with a white line; the count beside in `--road-quiet-on-dark` |
| **Row of control and count** | Wraps; gap `0.5 1.125`; `margin-top: --space-section`. The count is Stone, `--size-detail` |
| **Heading** | "Read" in Ink, white in the dark, 0.75 to the right, on the same line. `.ir-ch span` and `.ch span` would make it a line of its own, so each page's style file says otherwise with one class more |
| **Part count** | White, `--size-detail`, 600, body font; the line is a wrapping row with its ends apart, gap `0 0.5` |
| **Line under the picture** | White, `padding-block: 0.75`, as wide as the page's text. Main count: heading font, `--size-body`, 800. The rest Stone, `--size-detail`. Gap `0 1.25`, wrapping; the sentence on a line of its own |
| **Offer** | Button and words in a wrapping row, gap `0.625 1.125`, `margin-top: 1.25`; the words in Stone |
