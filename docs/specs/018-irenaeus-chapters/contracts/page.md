# Contract: The Chapter Bar and Moving by Chapter

This replaces the rows "Stop", "Book button", "Back, On", "Any move to a stop or book", "Read it all", and "Result" of
[spec 017's contract](../../017-irenaeus/contracts/page.md#behavior) where they differ. All else there still holds. The
words are in [spec.md](../spec.md#wording); on the page, apostrophes are the curly ones used there already.

## The chapter bar

It stands between the book buttons and the search, and is not there in **Read it all**.

| Part | Contract |
|------|----------|
| The bar | `<nav id="ir-chapters">`, named by its visible line "Chapters in Book I". That line is not a heading, so the order of headings does not change |
| Entry | A button in a list, on both layouts: "Chapter 8" or "Preface", "Stop 1" where there is one, and the subtitle, all as text. The present one has `aria-current="true"` and the filled look. At least 44 px high. The subtitle wraps and is never cut |
| Row, from 64em | Six entries between two arrows. It starts two before the present chapter, or as near as the ends of the book allow: I.8 shows 6 to 11, the preface shows Preface to 5, I.31 shows 26 to 31 |
| Arrows | Buttons named "Earlier chapters" and "Later chapters". Each moves the row by six, or to the end of the book if fewer are left. Focus stays on the arrow. At an end: `aria-disabled="true"`, looks inactive, does nothing |
| List button, from 64em | "All 31 chapters" (35, 25, 41, 36), and "Close the list" while it is open. The list stands in place of the row |
| Box, below 64em | One button with "Book I, chapter 8" and the subtitle, with `aria-expanded`. The list opens directly below it. No row, arrows, or list button |
| List | Every entry of the book: six in a line from 64em, one below. It scrolls inside itself when it is taller than its limit |
| Opening the list | Focus goes to the present chapter's entry, which comes into view inside the list |
| Closing it with its button, or Escape while focus is in the bar | Focus goes to the button that opened it. Nothing else changes. That Escape does not also close a note |
| Choosing an entry | A move to that chapter. The list closes |

Looking through the row or the list fetches nothing.

## Moving

| Way | Goes to |
|-----|---------|
| Book button | The book's first stop: I.8, II.1, III.1, IV.15, V.2. Pressed while the chapter being read is in that book, and none in **Read it all** |
| Stop | Its chapter. `aria-current="step"` only while that chapter is being read |
| Entry | Its chapter or preface, also when it is already open |
| Back, On | The chapter before or after, over the five books in one line: "Back to chapter 7", "Back to the preface", "On to chapter 9". Across books: "Back to Book I, chapter 31", "On to Book II, preface". No Back at the preface of Book I, no On at V.36 |
| Search result | Its passage, in the middle of the screen and lit up, as today. The bar and book buttons show its chapter |
| **Go chapter by chapter** | Out of **Read it all**, to the chapter that was left. No scrolling or focus change, as today |

After any of these except the last two, the chapter's heading takes focus **at once**, before its book has loaded. From
64em, where the row shows, the page scrolls the five book buttons to the top of the screen, so that the buttons, the
bar, and the heading are all in view. Below 64em it scrolls the bar to the top. If the first line of the heading is then
not on the screen, it tries the bar (from 64em), and then the heading itself. After every one, the row is around the
chapter and the list is closed. This scrolling is immediate.

## The picture, on a narrow screen

Where the picture scrolls sideways inside itself, a new current stop that is not wholly in view is brought to the middle
of the picture. Neither the page nor the focus moves for it. It is smooth, or immediate for a reader who asks for less
motion. A chapter without a stop leaves the picture as it is.

## Note buttons and the full list

A note or Bible reference button takes a tap in an area 44 px wide and one line of the text high (28.8 px at the usual
text size), so that the areas of two lines never cover each other; the one beside a chapter's heading is 44 px both ways.
The look and the lines do not change. In the full list, the boxes of one line are equally high.

## Topic beside the chapter

At the nine stops, and beside III.3, III.11, III.22, III.24, IV.39, and V.16. III.21, IV.4, IV.18, IV.28, and IV.36 have
a "Read with care" box alone in the same place, titled one level below the chapter's heading
([spec 015](../../015-open-sign-up/spec.md#accepted-before-the-opening)). Any other chapter has the page's width, and
no trace of a topic. Back and On stand below the text in both.

In one column (50em and narrower) the topic stands directly under the heading and the line "The edition's heading",
before the first passage, and under the heading while the book is loading or after it failed. It is there in the page's
own order, once, so that reading and focus order are what is seen.
