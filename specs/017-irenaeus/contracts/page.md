# Contract: The Irenaeus Page

New wording is in [spec.md](../spec.md#wording), and is not repeated here. Everything else keeps the mockup's words.
Access, address, title, and list are as [spec 016](../../016-fast-tracks/contracts/pages.md) has them.

## Order and headings

| Part | Heading |
|------|---------|
| Page title, for screen readers only | 1: Irenaeus: Against Heresies |
| Start here | 2: Who was Irenaeus, and when? Below it 3: Time line; What he wrote |
| The scene, then the book buttons | 2: Five books, five peaks |
| Search, **Read it all**, results | None |
| Chapter | 2: "Book III, chapter 18" with the edition's heading; "Book III" with "Preface". Below it 3: Scripture in this chapter |
| Topic, beside the chapter, or below it on a narrow screen | 3: its name. Below it 4: From class study; Read with care; Compare |
| About this text; About the links, with "Open Bible links in" | 2 each |
| Note box | 2 |

## Behavior

| Part | Behavior |
|------|----------|
| Begin the walk | Moves to the scene, with focus on its heading |
| Stop | A button named "Stop 5: Christ sums up all things". Enter and Space work. The present one has `aria-current="step"`; none has in **Read it all** |
| Book button | Opens the book's first stop. Pressed while the present stop is in that book |
| Back, On | "Back to 4", "On to 6: The law". None before 1 or after 9 |
| Any move to a stop or book | The chapter's heading takes focus and is scrolled into view **at once**, before the book has loaded: "Book III, chapter 18" is known. The same element stays when the edition's heading arrives, so focus is not lost |
| Read it all | One book, from its preface, with five buttons marked with `aria-pressed`. Opens at Book I the first time, and at the last one chosen after that. **Go stop by stop** returns to the stop |
| Search | At least 3 letters in all, not counting quotation marks. Fewer: nothing is searched, fetched, or marked. The count is announced (`role="status"`), the results are not |
| Result | Opens the chapter's stop, or the chapter by itself with "Back to stop 5". The passage takes focus, is scrolled into view, and lights up briefly, or is outlined where motion is reduced |
| Note number, ✝ | Named "Note 12" and "Bible reference 12". Opens the box, with focus on its heading. Close or Escape returns focus |
| Bible link | New tab, `rel="noopener"`. Its name says that it opens a Bible site. Always the King James Version. A book that YouVersion has no code for opens at Bible Gateway |

The stop, the search, and the view are not kept in the address.

## Loading

| State | Shown | Fetched |
|-------|-------|---------|
| Page opened | All that needs no book, and Book I's loading line where the chapter will be | Book I only |
| Stop or book not loaded | Its heading and loading line (`role="status"`). The topic is there | That book |
| Book failed | Its message (`role="alert"`) and **Try again**, which moves focus to the chapter's heading | That book, again |
| First search | The search's loading line (`role="status"`), then results for what the box says now | Books not yet loaded |
| Search failed | Its message (`role="alert"`) and **Try again**, which moves focus to the search box. No results | Only the missing books |
