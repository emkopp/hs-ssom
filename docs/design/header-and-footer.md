# Design: the header, the menu, and the footer

The design for [spec 022](../specs/022-header-and-footer/spec.md): what every page shares. Made on 2026-12-28 from the owner's request of that day: a footer with only the copyright and the
Privacy link, a header that always stays at the top, and a good hamburger menu on phones. The owner accepted these choices in
advance and reviews them on dev, so each one stands here with its reason. The code is in
[page-frame.tsx](../../apps/web/src/ui/page-frame.tsx), its style file, and a new `site-menu.tsx` beside them.

It was drawn into the real pages on the local test site, in Chromium, and looked at 320, 360, 390, 820, 1023, 1024, and
1280 px wide, on its side (844 × 390 and 667 × 320), at 200% text, and at 400% zoom: the home page, Your account, Privacy, a
long course page, the text editor, a support view, and both fast tracks. It added no sideways scrolling, and the automatic
accessibility check found no serious fault. No real phone was used.

## Words

| Word | Where | |
|------|-------|---|
| **Menu** | The button that opens the menu | New |
| **© 2026 Holy Spirit Supernatural School of Ministry**, on phones **© 2026 HS-SSOM** | Footer | New |
| **Quick links** | The name of the home page's Ink bar, which only screen readers speak. It was "Your pages" | New |
| "School", "Members", "Your account" | Footer | Removed |
| "Home" | From the footer to the menu | Moved |

All else keeps its words: Privacy, Sign in, Sign up, Sign out, and the names of the pages.

## Footer

One Ink row: the copyright at the left, **Privacy** at the right. It is 52 px high; it was 349 to 794 px at 200% text, and is
now at most 106.

- The year is the present one, from the reader's device, so that nobody has to change it each January.
- Under 600 px it says "HS-SSOM", as the header does. The full name would need two lines. Both
  names are in the page, and the style file shows one (`.footer-wide`, `.footer-narrow`), also as the header does.
- One link needs no navigation landmark or heading.

**Home** is the dove and name at the top of every page, now always in sight, and also the first line of the menu. **Your
account** is in the panel behind the round button at the right of the header, on every page, for someone signed in
([spec 023](../specs/023-account-and-navigation/contracts/screens.md#part-1-the-account-button-and-panel)). For someone signed
out it is behind **Sign in**, which is now in the header of every page that can be read signed out.

## What the header holds

It depends on who is looking, no longer on the page. The home page, Privacy, and Page not found therefore get what the other
pages have.

| Who | Under 1024 px | From 1024 px |
|-----|---------------|--------------|
| Visitor on the home page, Privacy, or Page not found | **Sign in**, **Sign up**. Under 360 px, **Sign in** only | **Sign in**, **Sign up** |
| The same, while sign-up is closed, or not known | **Sign in** | **Sign in** |
| Guest | **Menu**: Home, Fast Tracks. The round button | The same in a row, without Home. The round button |
| Student | **Menu**: Home, Fast Tracks, Courses. The round button | The same |
| Teacher | **Menu**: Home, Fast Tracks, Courses, Teach. The round button | The same |
| Administrator | **Menu**: Home, Fast Tracks, Courses, Teach, Admin, Support. The round button | The same |
| Support | **Menu**: Home, Fast Tracks, Courses, Admin, Support. The round button | The same |
| New, waiting, declined, or suspended; or the account is loading or cannot be read | The round button only | The same |
| Support, during a view | What the person or role they view would see | The same |
| A kept sign-in is being checked, or cannot be; signing out; Signing in, until it is finished; a member page whose sign-in ended | The dove and name only | The same |

- The dove and name are always there, at the left.
- **The round button** is at the far right. It opens a panel with the person's name, **Your account**, and **Sign out**:
  [the screens contract](../specs/023-account-and-navigation/contracts/screens.md#part-1-the-account-button-and-panel).
  **Menu** and the row show only when there is a page to put in them besides Home.
- **Visitors get no menu.** They have two things to do, and both fit. A menu would add a tap to the most important buttons
  of the site. Under 360 px **Sign up** gives way: the home page has it twice, and the sign-in pages offer it too.
- **1024 px**, because the longest row (administrator) with the school's name just fits there. One width for everyone keeps
  the header the same for all roles. In "em", so larger text gets the menu sooner.
- **Home** is in the menu because not everyone knows that a logo leads home. In the wide header the full name stands there.
- The page a person is on is marked: Ink and bold, with a Flame line. The router already sets `aria-current="page"`, also on
  the pages below it, such as a week under Courses. The dove's link and Home need `activeOptions={{ exact: true }}`, or they
  count as the present page everywhere.
- The home page keeps its Ink bar of links: the owner chose it. From 1024 px it repeats the header, which does no harm.
  The header's links are called "Your pages", and the bar "Quick links" (`aria-label`): two landmarks on a page need two
  names.

## The header that stays

| | Under 1024 px | From 1024 px |
|---|---|---|
| Height, with the Flame line | 56 px (3.5rem) | 64 px (4rem). It was 72 |
| Dove | 36 px | 44 px |

- **Use `position: fixed`, not `sticky`.** With `sticky`, each press of **Menu** moved the page up by 424 px on the test
  site: the browser took the button for something hidden behind the header, and scrolled to it. `fixed` does not do this.
- **One rule keeps things from hiding behind it.** `--height-cover` is the height that the header covers.
  `scroll-padding-top` on the page uses it, and the browser then respects it for every `scrollIntoView`, every link to a part
  of a page, and every focus. The fast tracks' code and scroll margins stay as they are.
- What stays in sight by itself starts below the header: the list of weeks and the editor's toolbar add `--height-cover`.
- **When it does not stay**: if the window is lower or narrower than 16em (256 px at the usual text size). It is for 400%
  zoom and for 200% text on a phone, where a header would cover a fifth of the screen or more, or need two lines. It then
  scrolls away as before. A phone on its side keeps it: 56 of about 340 px.
- **A very low wide window**: the header takes 64 px of it, so a fast track's book buttons and chapter bar give way to
  the heading sooner, as they already do when they would push it off the screen
  ([spec 018](../specs/018-irenaeus-chapters/spec.md)). In a 1280 × 370 window Irenaeus now shows the heading alone.
- **Layers**: the header and its menu are 20, above the fast tracks' notes (15). Dialogs are above everything by themselves.
- **The support banner scrolls away**, as today. Its height changes with the person's name (up to 160 px on a phone), and
  two bars would leave too little. A view only looks and changes nothing, and **Stop** is at the top of every page.
- **Installed app**: nothing to add. Without `viewport-fit=cover` the page begins below the notch
  ([installable-app.md](installable-app.md)).
- **Printing**: the rule is for screens only, so on paper the header stands once, at the start.

## The menu

A button that shows and hides links, not `role="menu"`, and no library. One set of links serves both widths; the style file
alone chooses.

```html
<nav class="site-menu" aria-label="Your pages" data-open="false">
  <button type="button" class="site-menu-button" aria-expanded="false" aria-controls="(id)">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
    Menu
  </button>
  <div class="site-menu-list" id="(id)">
    <a href="/" class="site-menu-home">Home</a>
    <!-- MemberLinks -->
  </div>
</nav>
```

**Look**: three lines and the word "Menu", because the lines alone are not known to everyone. Open, the lines become a cross
(`M5 5l14 14M19 5L5 19`) on Peach. The list hangs below the Flame line, with the notes' 2 px Ink edge and round corners: the
full width under 600 px, 20rem at the right above that. Rows are 48 px high, the button 44.

| What happens | Result |
|--------------|--------|
| **Menu** is pressed | The list opens, or closes. The page does not move, and the focus stays on **Menu** |
| Tab | Goes to Home and through the list. Going on past the last link, or back past **Menu**, closes the list |
| Escape | Closes it, with the focus on **Menu**. An open note stays open (`stopPropagation`, as the chapter bar does) |
| A press outside (`pointerdown`) | Closes it. The focus is not moved, and what was pressed works |
| A link is chosen | Closes it. A new page starts at its top, as with any link on the site. On the same page the focus goes to **Menu** |
| Back or Forward | Closes it. Keep the address at which it was opened, and count it as open only there |
| The round button is pressed | Closes it and opens the panel. **Menu** does the same to the panel. Never both |

**Sign out** is not in the menu: it is in the panel behind the round button. The menu and the panel behave alike, from one
shared hook (`ui/use-disclosure.ts`).

- **Close on Tab** only when `relatedTarget` is an element outside: Safari gives none when a button is tapped.
- **Screen reader**: "Your pages, navigation", "Menu, button, collapsed" or "expanded", then the links, with "current page"
  on one. The word stays "Menu" when open, because the state is already spoken.
- **Motion**: none, so there is nothing to reduce. The page behind is not dimmed or locked.
- **Short screens**: the list scrolls inside itself. On a phone on its side the links stand in two columns, and all of them
  fit. The list is never taller than the window less the header, also where the header does not stay (200% text on a
  phone).

## Styles

In `tokens.css`: `--height-header: 4rem;` and `--height-cover: 0rem;`. Light flame is no longer for footer headings, but the
fast tracks use it: change its comment.

| File | Change |
|------|--------|
| `courses.css`, `.week-list` | `top: calc(var(--height-cover) + 1rem)`; `max-height: calc(100vh - var(--height-cover) - 2rem)` |
| `teach.css`, `.text-tools` | `top: var(--height-cover)`. Under 600 px it stays `static` |
| `home.css` | `.home-header-actions` goes: `.header-visitor` takes its place, on every page |

The styles of the round button and its panel, and what spec 023 changed here, are in
[the screens contract](../specs/023-account-and-navigation/contracts/screens.md#part-1-styles).

In `page-frame.css`, `.header-links` and the old footer rules go. These come in, in this order. The blocks for smaller
screens stand at the end of the file, and the last two add to the block that is there now.

```css
.site-header {
  position: relative;
  z-index: 20;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0 var(--space-related);
  min-height: var(--height-header);
  padding: 0 var(--space-page);
  border-bottom: 4px solid var(--color-flame);
  background: var(--color-white);
}

/* The header stays at the top, unless the window is so small that it would cover too much. */
@media screen and (min-width: 16em) and (min-height: 16em) {
  :root {
    --height-cover: var(--height-header);
  }

  .page {
    padding-top: var(--height-header);
  }

  .site-header {
    position: fixed;
    inset: 0 0 auto;
  }
}

:root {
  scroll-padding-top: var(--height-cover);
}

/* The signed-in person's pages: a row. */
.site-menu-button {
  display: none;
}

.site-menu-list {
  display: flex;
  align-items: center;
  gap: 1.25rem;
}

.site-menu-list a {
  display: inline-flex;
  align-items: center;
  min-height: var(--height-target);
}

/* The name beside it leads home. */
.site-menu-list .site-menu-home {
  display: none;
}

.site-menu-list a[aria-current] {
  color: var(--color-ink);
  font-weight: 700;
  text-decoration: underline 3px var(--color-flame);
  text-underline-offset: 0.4em;
}

.header-visitor {
  display: flex;
  gap: 0.5rem;
}

.header-visitor .button-primary {
  min-height: var(--height-target);
}

.site-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-section);
  padding: 0.25rem var(--space-page);
  background: var(--color-ink);
  font-size: var(--size-detail);
}

.site-footer a {
  display: inline-flex;
  align-items: center;
  min-height: var(--height-target);
}

.footer-narrow {
  display: none;
}

/* Under 1024 px: the member's pages fold into a menu. */
@media (max-width: 63.9375em) {
  :root {
    --height-header: 3.5rem;
  }

  .site-mark img {
    width: 36px;
    height: 36px;
  }

  .site-menu-button {
    display: inline-flex;
    gap: 0.5rem;
    padding: 0 0.75rem;
  }

  .site-menu-button,
  .site-menu-button:hover {
    border-color: transparent;
    color: var(--color-ink);
  }

  .site-menu-button[aria-expanded='true'] {
    background: var(--color-peach);
  }

  .site-menu-button svg {
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    fill: none;
    stroke: currentcolor;
    stroke-linecap: round;
    stroke-width: 2.5;
  }

  .site-menu-list {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    display: none;
    overflow-y: auto;
    overscroll-behavior: contain;
    width: 20rem;
    /* Also where the header does not stay. */
    max-height: calc(100vh - var(--height-header));
    max-height: calc(100dvh - var(--height-header));
    max-width: 100%;
    padding: 0.5rem 0 0;
    border: 2px solid var(--color-ink);
    border-top: 0;
    border-right: 0;
    border-radius: 0 0 0 var(--radius-card);
    background: var(--color-white);
  }

  .site-menu[data-open='true'] .site-menu-list {
    display: block;
  }

  .site-menu-list .site-menu-home {
    display: flex;
  }

  .site-menu-list a {
    display: flex;
    min-height: var(--height-action);
    padding: 0 1.5rem;
    border-left: 6px solid transparent;
    color: var(--color-ink);
    font-size: var(--size-note);
    font-weight: 600;
    text-decoration: none;
  }

  .site-menu-list a:hover {
    background: var(--color-peach);
  }

  .site-menu-list a[aria-current] {
    border-left-color: var(--color-flame);
    background: var(--color-peach);
    text-decoration: none;
  }

  .site-menu :focus-visible {
    outline-offset: -3px;
  }
}

/* A phone on its side: two columns, so that every page shows. */
@media (min-width: 37.5em) and (max-width: 63.9375em) and (max-height: 30em) {
  .site-menu-list {
    width: 30rem;
  }

  .site-menu[data-open='true'] .site-menu-list {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0;
  }
}

/* Under 600 px at the usual text size. */
@media (max-width: 37.4375em) {
  .site-menu-list {
    width: 100%;
    border-inline: 0;
    border-radius: 0 0 var(--radius-card) var(--radius-card);
  }

  .site-menu-list a {
    padding-inline: 0.625rem;
  }

  .site-mark {
    gap: 0.5rem;
  }

  .header-visitor button {
    padding-inline: 0.875rem;
  }

  .footer-wide {
    display: none;
  }

  .footer-narrow {
    display: inline;
  }
}

/* Under 360 px "Sign up" gives way: the pages it matters on have it. */
@media (max-width: 22.4375em) {
  .header-visitor .button-primary {
    display: none;
  }
}
```

## What this replaces

- [Spec 008's text](../specs/008-bright-flame-branding/contracts/pages-and-text.md): the footer's words and columns, and
  who sees what in the header. In its [spec](../specs/008-bright-flame-branding/spec.md), FR-006 (the
  footer), and in FR-005 the pages on which visitors get **Sign in** and **Sign up**.
- [installable-app.md](installable-app.md), "Ways back": **Home** is in the menu, not the footer. Its table "Home page, signed
  out" stands, and its header column now holds for Privacy and Page not found too.
- [Spec 016](../specs/016-fast-tracks/spec.md) still holds: Fast Tracks is the first of the member links. Home, above it in the
  menu, is not one of them.

## Tests

None of the present checks is dropped, apart from the old footer's. A trial run of the draft showed which ones need a change:

| Tests | Why |
|-------|-----|
| `apps/web/tests/frame.test.tsx` | The footer: now the copyright with the year, and one link |
| `home`, `landing`, `arrival`, and `fast-tracks` in `apps/web/tests/`; `fast-tracks`, `kept-sign-in`, and `weeks` in `tests/browser/` | On the home page the bar is now "Quick links", and "Your pages" is the header's list, so a test that means the bar looks for its new name. Home stands before Fast Tracks in the page's code |
| `tests/browser/irenaeus.spec.ts` (lines 547, 579, 778) | "At the top" now means at the header's lower edge, not at 0. The low window where the bar is at the top is 434 px high, not 370: the same room below the header |
| `tests/browser/fast-tracks.spec.ts`, the narrow screen | The member's pages are in the menu, so the test opens it |

New ones worth having, in the browser: **Menu** does not move a page that is scrolled down; each way to close it, and the
focus after; the header at 0 after scrolling; a chapter's heading not behind it; no focus behind it when going back with
Shift+Tab; and each role's list.

## Not checked without a real phone

- Safari: that a focus, and a chapter chosen in a fast track, stop below the header; and that the header stays still while the
  address bar shrinks and at the bounce at the top.
- The clock and the header together in the installed app, upright and on its side, and the menu's lower edge there.
- A phone's own text size setting, which some browsers apply without telling the page.
- VoiceOver and TalkBack.
