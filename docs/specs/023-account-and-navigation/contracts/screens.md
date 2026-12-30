# Contract: The Screens

How the account button, its panel, the bar of a section, and the account pages look and work, for [spec 023](../spec.md).
Made on 2026-12-30. The owner trusts the navigation chosen here without a review. **All wording marked "new" is a draft**
that the owner sees on dev.

| Part | What is here | New stored data |
|---|---|---|
| **1** | [The account button and panel](#part-1-the-account-button-and-panel), with initials, and [the bar of a section](#part-1-the-bar-of-a-section) in Admin and Support | None. The account and the queue that the pages read today are enough |
| **2** | [The picture](#part-2-the-picture) and [the links](#part-2-the-links) | Picture, links |
| **3** | [Completions](#part-3-completions) | Completions |
| **2 or 3**, whichever is first | [The bar in the account](#parts-2-and-3-the-pages-of-the-account) | None of its own |

## The Pattern

The classic pair of most large sites:

- **The site's pages** stand in the header, and **what is about me** stands behind one round button at its right end.
- **The pages of a section** stand in one bar directly below the header, with the present one marked.

Why: people know both from elsewhere, each thing has one place, and the bar is the one that the fast tracks have already
taught. The bar holds links, not ARIA tabs, because each page has its own address, and Back and Forward must work.

## Part 1: The Account Button and Panel

### The Button

- At the far right of the header, at every width, to the right of **Menu** or the row of links. It never moves.
- A 36 px circle in a 44 px target. Deep flame with white letters, one color for everyone.
- With the panel open, or on an account page, it has a Flame ring.

| The account | In the circle | Spoken name |
|---|---|---|
| A name of two or more words | The first character of the first and the last word: "AM" | "Your account, AM" |
| A name of one word | One character: "T" | "Your account, T" |
| No name yet, a role is viewed, loading, or cannot be read | A plain sign for a person | "Your account" |

- A character is what people see as one (`Intl.Segmenter`, by grapheme), in capitals. Spaces at the ends and double spaces
  do not count.
- Never made from the email address, also not from `session.name`, which can be an address.
- The spoken name holds the letters, because the visible label must be part of it (WCAG 2.5.3).

### The Panel

From top to bottom, centered:

1. **Close**: a cross at the right, 44 px. Spoken "Close".
2. The circle again, 80 px, hidden from screen readers.
3. The name. Without one: "No name yet". While the account loads or cannot be read, no line.
4. In a support view only, the [line below](#in-a-support-view).
5. **Your account**: a link to `/account` that looks like a button.
6. **Sign out**: a button, as today.

No email address: the page does not have it, and part 1 sends nothing new (FR-006). The name is enough.

### What Moves

| | Today | From part 1 |
|---|---|---|
| **Account** | In the header's row, and in **Menu** | Only in the panel, as **Your account** |
| **Sign out** | At the end of both | Only in the panel |
| **Home** | First in **Menu** | Stays |
| The home page's bar "Quick links" | Has **Account** | Stays as it is. It is part of the page, not a menu |
| **Support**, for someone who has only Architecture (administrators) | Leads to `/support` | Leads to `/support/architecture`, in the header and in "Quick links" |

**Menu** and its row show only when there is at least one page to put in them besides Home. So someone new, waiting,
declined, or suspended has the dove and the round button, and nothing else. Visitors keep **Sign in** and **Sign up**. Where
the header has only the dove and name today (signing out, checking a kept sign-in, an ended sign-in), there is no round
button either.

### How It Works

The same as **Menu** in [header-and-footer.md](../../../design/header-and-footer.md#the-menu). Take that behavior out of
`site-menu.tsx` into one shared hook, so that the two cannot differ.

| What happens | Result |
|---|---|
| The button is pressed | The panel opens or closes. The page does not move. The focus stays on the button |
| Tab | From the button to **Close**, then on through the panel. Going past **Sign out**, or back past the button, closes it |
| Escape, or **Close** | Closes it, with the focus on the button. An open note on the page stays open |
| A press outside | Closes it. The focus is not moved, and what was pressed works |
| **Your account** | Closes it and goes there. Already there: closes it, with the focus on the button |
| Back or Forward | Closes it |
| **Menu** is pressed | Closes it and opens the menu, and the other way around. Never both |
| **Sign out** | As today: everything private goes at once |

- The panel stands directly after the button in the page's code. It is `role="group"` with the name "Your account", not a
  dialog: the page behind is not locked or dimmed.
- Screen reader: "Your account, AM, button, collapsed" or "expanded" (`aria-expanded`, `aria-controls`).
- No motion, so nothing to reduce.
- From 600 px the panel is 20rem wide at the right, and below that as wide as the window. On a phone on its side it has two
  columns, so that both buttons show. When it is taller than the window it scrolls inside itself.

### In a Support View

Everything in the button and panel is about the person viewed, as the rest of the page is. Nothing about the support person
is shown. One line says whom **Sign out** is for:

| Viewed | Name line | Line below |
|---|---|---|
| A person | Their name, or "No name yet" | "You are viewing as this person. Sign out signs you out, not them." |
| A role | "Student role" (the role's name as in the banner) | "You are viewing as this role. Sign out signs you out." |

**Stop** stays in the banner.

## Part 1: The Bar of a Section

### Who Has It

| Section | Pages in the bar: **title** and small line | |
|---|---|---|
| Admin, "Admin pages" | **Approval requests**, "People who asked to join" | `/admin` |
| | **People**, "Find a person" | `/admin/people` |
| | **Classes**, "Classes and year levels" | `/admin/classes` |
| Support, "Support pages" | **View as someone**, "See the site as a role or a person" | `/support` |
| | **Architecture**, "How this site is built" | `/support/architecture` |
| The account, "Account pages" | [With part 2 or 3](#parts-2-and-3-the-pages-of-the-account), not in part 1 | |

The words "Admin pages" and so on are the bar's name, which only screen readers speak. "Admin pages" is as today.

- **Only with two or more pages.** One page alone is no choice, so the bar is left out. Administrators therefore see no bar
  on Architecture.
- **Support**: `/support` shows the heading "View as someone" to those who may use it, and no longer the Architecture link
  below, which the bar replaces. For someone with Architecture only who types `/support`, the page stays as today.
- **Admin's own headings do not change**, and the old line of links goes.

**Not** in the bar: Courses, Teach, and Fast Tracks are lists of any length, and a course has its list of weeks at the side,
which already is its navigation. The switch between diagrams on Architecture changes one page and stays. The home page and
Privacy have nothing beside them.

### Look and Place

- Below the header, and below the support banner when there is one. From edge to edge, outside `main`, on Ink. It scrolls
  away with the page.
- Equal blocks in one row: the title, and the small line under it. The open one is Deep flame, **with its title underlined**,
  so that it is not marked by color alone.
- It shows once the account is known, with the page's content. While loading, when refused, or when the account cannot be
  read, there is no bar.
- Under 600 px the blocks stay in one row with the title only. The small lines are hidden there, for screen readers too: the
  page's heading says the same. With very large text the blocks stand below each other.

**The count.** On **Approval requests**, at the right of the title, or under it when narrow. It comes only from the list
that the page has already read and still keeps (`['admin', 'queue']`). The bar never asks for it.

| Known | Shown |
|---|---|
| Nobody | "None waiting" |
| Some, and no more to load | "3 waiting" |
| Some, and more to load | "25+ waiting", with the number loaded |
| Not read yet, or failed | Nothing. So nothing never stands for zero |

### A Page Inside Another

The page of one person has **People** marked. Above the person's name stands the way back, **← People** (`.way-back`, as
"← Week 1" in courses). Both lead to the list.

### Keyboard and Screen Reader

- Links, in the order seen, each one stop of Tab. No arrow keys.
- "Admin pages, navigation", then "Approval requests, 3 waiting, People who asked to join, link, current page".
- `aria-current="page"` comes from the router. `/admin` and `/support` need `activeOptions={{ exact: true }}`, or they are
  marked on every page of their section. **People** must not be exact.
- After choosing, the page and focus behave as with any link of the site.

### One Look for This Bar and the Fast Tracks

The fast tracks **must look and work exactly as now**: pictures of both before and after must be the same.

- The look of one block (colors, type, height, small line, open state) becomes one shared style, `.option`. The bars of
  Irenaeus and Didache use it in place of their own copies. Their divider color, today written twice, becomes the token
  `--color-ink-line`.
- They keep their own layout, class names, IDs, buttons with `aria-pressed`, and counts. The underline is only for the
  section bar.
- The section bar is one component, `ui/section-bar.tsx`, given a name and its pages. `PageFrame` and `SignedInPage` get a
  place for it.

## Part 1: Words

| New | Where |
|---|---|
| "Your account, AM", "Your account" | The round button, spoken only |
| "Close" | The cross, spoken only |
| "No name yet" | The panel |
| "You are viewing as this person. Sign out signs you out, not them." | The panel, in a support view of a person |
| "Student role"; "You are viewing as this role. Sign out signs you out." | The panel, in a role view |
| "View as someone" | Support: a page's heading and block. It was "Support" |
| The small lines, and "Support pages" | The bars |
| "3 waiting", "25+ waiting", "None waiting" | The bar in Admin |
| "← People" | A person's page |

## Part 1: Styles

Checked in a drawing with the site's real style files. New token in `tokens.css`, the color that the fast tracks have now:
`--color-ink-line: #4b423c; /* between blocks on Ink */`

```css
/* One block of a bar. The fast tracks use it too. */
.option-bar .option {
  display: block;
  min-width: 0;
  min-height: 4.25rem;
  padding: var(--space-related);
  border-radius: 0;
  background: var(--color-ink);
  color: var(--color-white);
  font-family: var(--font-heading);
  font-weight: 800;
  line-height: 1.25;
  text-align: left;
  text-decoration: none;
}

.option-bar .option small {
  display: block;
  color: var(--color-flame-light);
  font-family: var(--font-body);
  font-size: var(--size-detail);
  font-weight: 400;
}

.option-bar .option:is([aria-current], [aria-pressed='true']) {
  background: var(--color-deep-flame);
}

.option-bar .option:is([aria-current], [aria-pressed='true']) small {
  color: var(--color-white);
}

/* The bar of a section. It also has the classes "option-bar" and "on-dark". */
.section-bar {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 6.25rem), 1fr));
  overflow: clip; /* hides the first block's divider */
  background: var(--color-ink);
}

.section-bar .option {
  box-shadow: -1px -1px 0 var(--color-ink-line);
}

.section-bar .option:hover .option-title {
  text-decoration: underline;
}

.section-bar .option[aria-current] .option-title {
  text-decoration: underline 2px;
  text-underline-offset: 0.2em;
}

.section-bar .option:focus-visible {
  outline-offset: -6px;
}

.option-line {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 0.5rem;
}

.option-count {
  font-family: var(--font-body);
  font-size: var(--size-detail);
  font-weight: 600;
}

/* The round picture or initials. */
.face {
  display: inline-grid;
  flex: none;
  place-items: center;
  overflow: hidden;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 50%;
  background: var(--color-deep-flame);
  color: var(--color-white);
  font-family: var(--font-heading);
  font-size: 0.9375rem;
  font-weight: 800;
  line-height: 1;
}

.face svg {
  width: 60%;
  height: 60%;
  fill: currentcolor;
}

.face-large {
  width: 5rem;
  height: 5rem;
  font-size: 1.75rem;
}

/* The right end of the header: the menu, the round button, and the panel. */
.header-end {
  display: flex;
  align-items: center;
  gap: 1.25rem;
  margin-left: auto;
}

.account-button,
.account-button:hover {
  width: var(--height-target);
  height: var(--height-target);
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: none;
}

.account-button:is([aria-expanded='true'], [data-here='true']) .face {
  box-shadow:
    0 0 0 2px var(--color-white),
    0 0 0 4px var(--color-flame);
}

.account-panel {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  width: 20rem;
  max-width: 100%;
  max-height: calc(100vh - var(--height-header));
  max-height: calc(100dvh - var(--height-header));
  padding: var(--space-related) var(--space-section) 0;
  border: 2px solid var(--color-ink);
  border-top: 0;
  border-right: 0;
  border-radius: 0 0 0 var(--radius-card);
  background: var(--color-white);
  text-align: center;
}

.account-close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--height-target);
  height: var(--height-target);
  margin: 0 -0.75rem 0 auto;
  padding: 0;
  border-color: transparent;
  color: var(--color-ink);
}

.account-close svg {
  width: 1.5rem;
  height: 1.5rem;
  fill: none;
  stroke: currentcolor;
  stroke-linecap: round;
  stroke-width: 2.5;
}

.account-name {
  margin: var(--space-related) 0 0;
  font-family: var(--font-heading);
  font-size: var(--size-note);
  font-weight: 800;
  line-height: 1.25;
  overflow-wrap: anywhere;
}

.account-note {
  margin: 0;
  color: var(--color-stone);
  font-size: var(--size-detail);
}

/* Holds "Your account" and "Sign out", always in sight. */
.account-end {
  position: sticky;
  bottom: 0;
  padding-block: var(--space-related) var(--space-section);
  background: var(--color-white);
}

.account-end > * {
  width: 100%;
  margin-top: var(--space-related);
}

/* Under 1024 px. The round button is now the header's right end. */
@media (max-width: 63.9375em) {
  .header-end {
    gap: 0.25rem;
  }

  .site-menu {
    margin-right: 0;
  }
}

/* A phone on its side. */
@media (min-width: 37.5em) and (max-width: 63.9375em) and (max-height: 30em) {
  .account-panel {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: center;
    column-gap: var(--space-section);
    width: 30rem;
  }

  .account-close {
    grid-column: 1 / -1;
  }

  /* Holds the circle and the lines under it. */
  .account-who {
    padding-bottom: var(--space-related);
  }

  .account-end {
    position: static;
  }
}

/* Under 600 px. */
@media (max-width: 37.4375em) {
  .account-panel {
    width: 100%;
    padding-inline: 1rem;
    border-inline: 0;
    border-radius: 0 0 var(--radius-card) var(--radius-card);
  }

  .site-menu-button {
    padding-inline: 0.5rem;
  }

  .section-bar .option {
    min-height: 3.5rem;
    padding: 0.5rem;
    font-size: 0.9375rem;
  }

  .section-bar .option small {
    display: none;
  }
}

/* Where the header does not stay, the panel is part of the page and scrolls with it. */
@media (max-width: 16em), (max-height: 16em) {
  .account-panel {
    max-height: none;
  }

  .account-panel .face-large {
    width: 2.75rem;
    height: 2.75rem;
    font-size: 1.125rem;
  }

  .account-end {
    position: static;
  }
}
```

The panel is placed against `.site-header`, not `.header-end`, which therefore has no `position`. In the Irenaeus and Didache
bars the rule for one block is to win over `.irenaeus button` and `.didache button`, as their own rules do today.

`.site-menu-end` and its rules go, with **Sign out**.

## Part 1: Tests That Name What Moves

- **Account** or **Sign out** in the header: the web tests `header`, `home`, `arrival`, `fast-tracks`, `auth`, `connect`, and
  `account`; the browser tests `header`, `weeks`, `kept-sign-in`, and `install`; the end-to-end tests `member` and `notes`.
- Admin's links, and the heading "Support": the admin and support tests.
- New, in the browser: each way to close the panel and the focus after it; **Menu** and the panel never both open; the page
  not moving; the button and bar for each role, someone waiting, and a support view; and the fast tracks' bars unchanged.

## Parts 2 and 3: The Pages of the Account

With whichever part is released first, the account gets the bar ("Account pages"), because Your account becomes long:

| Title | Small line | Holds, in this order |
|---|---|---|
| **Your account**, `/account` | "Your picture, class, and links". With part 3 alone: "Your class, and what you completed". Not approved: "Where your account stands" | The status and connecting Amazon, or giving a name, as today; Your picture; Class and year; Completed; Your links |
| **Sign-in and devices**, `/account/devices` | "Stay signed in, and use your phone" | "Staying signed in" and "Put HS-SSOM on your phone", moved here with their words unchanged |

- Both are for everyone signed in, whatever their status.
- If Sign-in and devices would be empty, it is left out, and so is the bar: for example staff on production inside the
  installed app. Its address then says "There is nothing to set here on this device."
- The round button has its ring on both.
- **The name** is shown in the panel and cannot be changed here (spec, "Out of Scope").

## Part 2: The Picture

It takes the place of the initials wherever the site shows them. Today that is the button, the panel, Your account, and the
person's page in Admin, so only the person, administrators, and support staff see it. The lists of people and requests stay
as they are, with no initials and no pictures.

- **A saved picture** is an ordinary `<img>` in the same `.face` circle. Only **the preview** before saving is a `<canvas>`
  ([why](pictures.md#in-the-browser)).
- **Text alternative.** In the button, the panel, and Admin the picture has `alt=""`, because the name stands with it. The
  button is then "Your account", without letters. On Your account it is `alt="Your picture"`, and the preview is `role="img"`
  with the name "Your new picture". Initials are hidden from screen readers.
- **The initials show whenever the picture does not**: until it has loaded, and when it cannot be loaded, for example
  because its link has expired. Nobody ever sees a broken picture. After the first failure the page gets a new link once, by
  itself, and the picture then takes the place of the initials. A picture already on the screen stays when its link expires.
- No message about this in the button, the panel, or Admin. On Your account, if the second try fails too, the sentence is
  "Your picture could not be loaded.", so that nobody thinks it was removed. **Change picture** and **Remove picture** stay.

**In the panel** a small round pencil lies on the edge of the large circle, and the two together are one link, "Change your
picture" (spoken), to Your picture on Your account, with the focus on that heading. Only for an approved person, and not in a
support view. It is the way people know from Google.

### Your Picture, on Your Account

A 96 px circle, the buttons beside it, and the sentence of the table below. On a phone the buttons go below the circle when
there is no room. Last, in every state except a support view:

> Your picture takes the place of your initials on this site. Today only you, administrators, and support staff see it.

A later spec that shows pictures to more people changes this sentence with the privacy page (FR-016).

| State | Buttons | Sentence |
|---|---|---|
| No picture | **Choose a picture** | "JPEG, PNG, or WebP, up to 10 MB. Location details are removed." |
| Being prepared | The same, disabled | "Preparing your picture…" (`role="status"`) |
| Chosen, not saved | **Save picture** (main), **Cancel** | "This is how it will look. Only a square from the middle of the picture is kept, and it is shown as a circle. If your face is cut off, crop the picture on your device and choose it again." |
| Saving | Both disabled, the first says "Saving…" | The same |
| Saved | **Change picture**, **Remove picture** (quiet) | As with no picture |
| Someone not approved, with a picture from before | **Remove picture** | "You can add a picture when your account is approved." |
| Someone not approved, without one | The whole part is left out | |
| Support view | None | None |

**No crop tool.** A phone's own photo app crops better than we could, by touch and by keyboard, and a tool would be the
largest part of this spec to build and to make accessible. The preview shows the result before anything is kept.

| What happens | Then |
|---|---|
| A file is chosen | The preview shows, and the focus goes to **Save picture**, described by the sentence. The round button keeps the old picture until it is saved |
| **Save picture** | Everything shows the new picture. On Your account the preview stays until the saved one has loaded. Focus on **Change picture**. Status: "Your picture is saved." |
| **Cancel** | What was there is back. Focus on **Choose a picture** or **Change picture** |
| **Remove picture** | At once, with no question, because it can be added again. Focus on **Choose a picture**. Status: "Your picture was removed." |

| Problem, spoken as an alert. What they had stays | Words |
|---|---|
| Too large | "This picture is larger than 10 MB." (as in courses) |
| Not a picture, or a kind not accepted | "This picture could not be read. Try a JPEG or PNG." (as in courses) |
| Not saved. The preview stays | "The picture was not saved. Try again." with the reference number |
| Not removed | "The picture was not removed. Try again." with the reference number |
| The account changed meanwhile | "Your account was changed somewhere else. Nothing was saved. Try again." |

## Part 2: The Links

**Your links**, on Your account, in this order:

1. "All optional. Paste the address of each page."
2. The box **Keep my links private**, with one sentence under it. It covers all four links, and stands before the fields so
   that people know who will see a link before they paste it.
3. Four fields, each with its label above: **Facebook**, **X (Twitter)**, **LinkedIn**, **Instagram**.
4. **Save links**, one button for all four.

### The Box

It looks and works like "Keep me signed in on this device" (`ui/keep.tsx`): the same component, with its label given to it. It
works at once, with no Save button, so nobody can tick it and then forget to save.

| State | The box | Under it (`role="status"`) |
|---|---|---|
| Private. So it begins | Ticked | "Only you can see your links on this site." |
| Not private | Empty | "Administrators and support staff can see your links too." |
| Saving | As the person set it. Another press does nothing until it is saved | "Saving…" |
| Saved | The same | The sentence of the new state, which is spoken. Nothing else says that it is saved |
| Not saved | Back to what is saved | The sentence of that state. Below it, as an alert: "Your choice was not saved. Try again." with the reference number |

- The focus stays on the box. It is never `disabled`, which would lose the focus.
- What is typed in the fields and not yet saved stays as it is, and is not saved with the box.
- The box shows only what the service has said. Until the links are loaded, or if they cannot be, there is no box and there
  are no fields: "Your links could not be loaded." with the reference number and **Retry**.
- Turning private **on** always works, also when something was changed in another window.
- **Save links** never changes the box. If private was turned off in another window after this page was loaded, saving is
  refused as "changed somewhere else". Otherwise a link would be seen by others while this page says "Only you".

### The Fields

- Fields use `type="text"`, `inputmode="url"`, `autocomplete="off"`, and no capitals or spelling help. An address without
  "https://" is accepted.
- An empty field removes that link. All four are saved, or none.
- Under a field with a saved link stands **Open your Facebook page**, in a new tab, with `rel="noopener noreferrer"`, so that
  the person can test it. It opens what is saved, not what is typed.
- X is one field. An old twitter.com address is accepted, and afterward the field shows the x.com address.

| What happens | Words |
|---|---|
| Saving | The button says "Saving…" |
| Saved | "Your links are saved." (`role="status"`). The fields show the addresses as they are kept. The focus stays on the button |
| Another site, or not a page there | Under the field: "This is not the address of a LinkedIn page. Copy it from your page there." For X: "an X page". For the others "a Facebook page", "an Instagram page". The focus goes to the first such field. Nothing that was typed is lost |
| Not saved | "Your links were not saved. Try again." with the reference number |
| Changed in another window | "Your links were changed somewhere else. Nothing was saved. Load the page again to see them." |

### Others Who Open It

- **Someone not approved, with links from before**: the box, working as above, then the links in a list, each with **Remove**,
  and no fields. After removing, "Your link was removed." (`role="status"`), with the focus on the heading Your links. When
  the page is opened without any links, the part is left out.
- **A support view**: the heading Your links always stands, whatever the person's status. Links that are not private stand
  below it in a list, with no buttons. Otherwise: "No links to show." **The same words for no links and for private ones**,
  and no box, no field, and no sentence about who sees them, because each of these would tell the choice.

## Part 3: Completions

**Completed**, on Your account, after Class and year. For an approved person, and for anyone with completions from before.
Newest first, one card each:

> **Foundations · Year 1**
> Completed 12 December 2026 · Fall 2026

The semester is left out when there is none. The date is written as on the privacy page. Below the list, always:

> The school's own records are the official ones. If something here is missing or wrong, tell the school.

With none: "No completions yet.", and the same sentence. If they cannot be loaded: "Your completions could not be loaded."
with the reference number and **Retry**. The rest of the page still works.

## Parts 2 and 3: One Person, in Admin

In this order: **← People**; the circle (96 px) beside the name and email address; status, roles, and Class and year, as today;
**Completed**; **Links**; **History**. Support staff see the same as administrators, without the buttons and the form.

| Part | For administrators |
|---|---|
| Picture | **Remove picture** (quiet), under the name, only when there is one. Nobody can add one for someone else |
| Links | The service and its address, which opens in a new tab with `rel="noopener noreferrer"`, and **Remove**. With none, or when they are private: "No links to show.", and nothing else |
| Completed | The cards, each with **Remove**. With none: "No completions yet." Below them the form, for an approved person |

**The form**: **Class**, **Year level**, **Date completed**, **Semester (optional)** with the example "Such as Fall 2026" below
it, and **Record completion**. It starts with the person's own class and year, if they have exactly one, and with today's
date, so that most need one press. Retired classes and year levels stand last, with "(retired)", because people completed
them too. The lists look like the others in Admin, 44 px high.

- **Private links leave no trace here**: the heading Links always stands, "No links to show." is the same in both cases, and
  neither History nor any message says that a person changed their links or the choice. This holds also for staff who look at
  their own page. If a link is made private while an administrator removes it, they read "This person was changed by someone
  else. The page has been refreshed.", as for any other change.
- **Remove** is spoken with what it removes: "Remove Facebook link", "Remove Foundations · Year 1".
- Nothing asks "Are you sure?". Each of these can be recorded or added again, and the history says who did it.
- After recording, the form keeps what it has and the focus stays on the button. After removing, the focus goes to the
  heading of that part, or to the person's name after the picture.

| What happened | Words |
|---|---|
| Done (`role="status"`) | "The completion is recorded." "The completion was removed." "The link was removed." "The picture was removed." |
| The same class, year level, and semester is there | "This completion is already recorded." |
| No date, or one that is not possible | "Choose a date." |
| A date after today | "The date cannot be after today." |
| It failed | "The change was not saved. Try again." with the reference number (as today) |
| Changed by someone else | "This person was changed by someone else. The page has been refreshed." (as today) |
| In History | "Completion recorded", "Completion removed", "Picture removed", "Link removed" |

## Parts 2 and 3: Styles

```css
/* One part of a page: its heading and what belongs to it. */
.account-part {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-related);
  width: 100%;
}

.account-part form {
  display: flex;
  flex-direction: column;
  gap: var(--space-related);
  width: 100%;
  max-width: 28rem;
}

.account-part form button {
  align-self: flex-start;
}

.account-part label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.picture-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-section);
}

.picture-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-related);
}

/* A saved picture, or the preview. */
.face :is(img, canvas) {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.face-page {
  width: 6rem;
  height: 6rem;
  font-size: 2.125rem;
}

/* Completions and links. The columns keep a long word from widening the page. */
.done-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-related);
  width: 100%;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-wrap: anywhere;
}

/* The pencil in the panel. */
.account-picture {
  position: relative;
  display: inline-block;
  border-radius: 50%;
}

.account-pencil {
  position: absolute;
  right: -0.375rem;
  bottom: -0.25rem;
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border: 2px solid var(--color-deep-flame);
  border-radius: 50%;
  background: var(--color-white);
  color: var(--color-deep-flame);
}
```

## Rules It Follows

- **[Brand style](../../../design/README.md)**: its fonts, sizes, and colors. No new font, color, or library. `--color-ink-line`
  is a name for a color already in use. The README describes the round button, the panel, and the bar when they are built
  (FR-028), and [header-and-footer.md](../../../design/header-and-footer.md) and the fast track style say what moved.
- **Contrast**: white on Deep flame 6.0, white on Ink 17.2, Light flame on Ink 8.2, Stone on white 7.5. All text needs 4.5.
  The Flame ring is only 2.5 on white, so nothing depends on it: the open panel and the page's heading say the same.
- **Targets** of 44 px. The pencil is smaller, but the whole 80 px circle is the link.
- **320 px, and text at 200%**: nothing scrolls sideways.
- **Reduced motion**: nothing moves.

## What Was Checked

A drawing with the site's real style files, in Chromium, at 320, 390, 820, 1024, and 1280 px, on its side (667 × 320), and
all of these again with text at 200%: the panel, both bars, one person in Admin, and Your account with initials, a preview, and a
saved picture, with a 40-character name. No sideways scrolling and no cut titles. The automatic accessibility check, at 390
and 1280 px, found no serious fault.

The box for private links was drawn later in the same way, at 320, 390, and 1280 px and with text at 200%, ticked, empty, and
not saved, with the same result.

**Not checked**, because it is not built: the keyboard and focus, the pencil on a real page, Sign-in and devices, the fast tracks
before and after, a real phone, VoiceOver, and TalkBack.
