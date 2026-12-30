# Design: the installable app

The design for [spec 021](../specs/021-installable-app/spec.md), in the order it is built. Made on 2026-12-28. The owner
reviews it on dev instead of from pictures, so each choice stands here with its reason. The words are the spec's
[wording](../specs/021-installable-app/spec.md#wording), which says what the owner has approved.

**Updated on 2026-12-28**, after the owner approved [ADR 0031](../adr/0031-keeping-a-sign-in-on-a-device.md), the header
change, and both suggested wordings. What the home page shows when the sign-in service cannot be reached now follows
that record.

**Changed on 2026-12-28, after the owner saw part 2 on dev**: a page after signing in asks whether to keep the sign-in
([The question](#the-question)). The box is only on Your account now, and the home page has its header buttons again.
The question has not been drawn: it uses the look of the present pages.

**Changed by [spec 023](../specs/023-account-and-navigation/contracts/screens.md#parts-2-and-3-the-pages-of-the-account)**:
the box and the help note are on **Sign-in and devices** (`/account/devices`), a page beside Your account. Their words and
rules stay.

It was drawn into the real pages on the local test site and looked at 320, 390, 820, and 1280 px wide. The home page and Your
account were also checked at 200% text. Nothing scrolled sideways, and the automatic accessibility check found nothing in the
new parts. Four things were not drawn: the taller **← Week 1**, the home page while a kept sign-in is checked and when that
fails, and the box on Signing in. No real phone was used.

## Part 1: installing

### Icon

The white dove on Deep flame. White on Deep flame has a contrast of 5.96 to 1; the orange dove on white has 2.53.

| File | Make from it | Shape |
|------|--------------|-------|
| [assets/app-icon.svg](assets/app-icon.svg) | PNG at 180 px (iPhone), 192 px, and 512 px (purpose `any`) | The dove is 72% of the width |
| [assets/app-icon-maskable.svg](assets/app-icon-maskable.svg) | PNG at 512 px (purpose `maskable`) | The dove is 61% of the width, a little up and to the right, because its tail reaches furthest |

- The dove's path is that of `dove-white.svg`, unchanged. Both files are square, with no transparent part and no rounded
  corners of their own: the phone cuts the shape.
- Android may cut to a circle of 80% of the width ([web.dev](https://web.dev/articles/maskable-icon)). The dove's furthest
  point is 39.0% from the middle, inside the 40% allowed. Do not enlarge or center it again.
- The browser tab's icon stays as it is.

### Colors and start-up

| Setting | Value | Why |
|---------|-------|-----|
| `theme_color` | `#FFFFFF` | The phone's clock and battery stand on white, and run on into the white header |
| `background_color` | `#FFFFFF` | Android's start-up picture is then the icon and name on white, and the page follows without a flash of color |
| `display` | `standalone` | The clock and battery stay |
| `orientation` | Left out | Turning the phone keeps working |

- Put the theme color in the app's description only. A `theme-color` tag in the page would also color Chrome's address bar,
  and the browser is to look as today.
- iPhone: `apple-mobile-web-app-title` is "HS-SSOM". Leave out `apple-mobile-web-app-status-bar-style`: the usual style
  gives dark text on white, and `black-translucent` would put white text on the white header.
- No start-up pictures for iPhone. Each model needs its own, and without them the screen should only be plain for a moment.

### Notch and home bar

**Leave the page's `viewport` tag as it is. Do not add `viewport-fit=cover`.** The phone then keeps the whole page inside the
[safe area](https://webkit.org/blog/7929/designing-websites-for-iphone-x/) and fills the rest with the page's background,
which is white. Nothing can be covered on any page, the browser looks as today, and no page needs styles for it. The cost is a
plain white strip by the home bar, and at the sides when the phone is turned.

One precaution, for what is fixed to the bottom: in `.notebox` and `.ir-notebox`, the bottom padding becomes
`calc(var(--space-related) + env(safe-area-inset-bottom, 0px))`. It adds nothing where the phone reports no inset.

If try 4 on a real phone shows something covered, stop and bring it back to this design.

### Ways back

The app gets no back bar of its own. Every kind of page already has a way up and a way home. Under 1024 px,
what stands "in the header" here is in its menu ([header-and-footer.md](header-and-footer.md)):

| Page | To the page above | To the home page |
|------|-------------------|------------------|
| Course week, syllabus | **Courses** in the header; the list of weeks | On every page: the dove and "HS-SSOM" at the top, always in sight. For someone signed in, also **Home** in the menu |
| Text or document in a week | **← Week 1** | |
| Teaching a week, syllabus, or document | **Teach** in the header; the list of weeks; **← Week 1** | |
| Fast track | **Fast Tracks** in the header | |
| A person, or a list in Admin | **People** and the other Admin links | |
| Architecture | **Support** in the header | |
| Privacy, Page not found, Signing in | The home page is the page above | |

One change: **← Week 1** is only 24 px high, and in the app it is the main way back. Make both of them (reading and teaching)
`display: inline-flex; align-items: center; min-height: var(--height-target)`.

### Load again

A secondary button, **Load again**, directly after the message. It loads the same address again, so an Irenaeus reader
returns to the same chapter. It shows in the browser too.

| Message | Where the button stands |
|---------|-------------------------|
| "Sign-in is not available right now." | Below it, on every page. On the home page both get the page's usual margins |
| "Sign-in could not start. Reload the page." | Below it: white outline on the home panel, Deep flame outline elsewhere |
| "The page could not be loaded. Load it again." | Below it |
| "Book I could not be loaded…" and "The search needs all five books…" | To the right of **Try again**, 12 px apart, wrapping below it when there is no room. Try again stays first, because it keeps everything on the page |

The message stays an alert, so a screen reader speaks it; the focus does not move to the button. After loading, the page
starts as at any opening.

### The help note on Sign-in and devices

The last part of the page, for everyone signed in, whatever their status. Not shown inside the app.

- Section title (h2) "Put HS-SSOM on your phone", then the first paragraph.
- **iPhone** and **Android** are headings (h3), Montserrat 17 px, 800, without the colon, so that a person or a screen reader
  can go straight to their phone. The words are the spec's.
- Both phones always show. Guessing the phone can be wrong, and people read this on a computer too.
- 12 px between paragraphs, 24 px above each h3. No card, picture, or button.

## Part 2: staying signed in

### The question

A page of its own, after every finished sign-in, with the frame of every page for members: the header with their pages
and **Sign out**, one column, white background. The browser tab says "Signing in", as on the page before it.

| In order | Look |
|----------|------|
| "Keep me signed in on this device?" | The page title (h1) |
| "For up to 7 days. Choose Not now on a device you share." | Body text |
| **Yes**, **Not now** | Main button, then secondary button, side by side 12 px apart, wrapping when there is no room: the row that "Connect Amazon" and "Not now" use on Your account |

- **Focus** goes to the title when the question appears. From there Tab reaches **Yes**, then **Not now**. The header's
  links come before the title, as on every page. Nothing is chosen beforehand, and Enter on the title does nothing.
- **Screen reader**: the title and the sentence, then the buttons by their words. The sentence describes both buttons.
- **After an answer** the next page takes this one's place in the browser's history, so Back does not return here.
- **If the browser cannot keep it**: "This browser could not keep your sign-in." appears between the sentence and the
  buttons, in Alert, spoken at once (`role="alert"`). The focus stays on **Yes**, which tries again. **Not now** goes
  on. No new button or words.
- **While the account loads, or cannot be loaded**, and for someone signed out or with an expired sign-in: as on every
  page for members.
- No picture, card, or box to tick. The page has room below for messages from the school, which are a
  [future idea](../future-ideas.md): leave no empty space for them now.

### The box

On Sign-in and devices only.

```html
<div class="keep">
  <label><input type="checkbox" aria-describedby="keep-help" /> Keep me signed in on this device</label>
  <p id="keep-help" role="status">You are signed in until you close this tab or the app.</p>
</div>
```

```css
.keep {
  display: flex;
  flex-direction: column;
  max-width: 28rem;
}
.keep label {
  display: flex;
  align-items: center;
  gap: var(--space-related);
  min-height: var(--height-target);
  cursor: pointer;
}
.keep input {
  display: grid;
  flex: none;
  place-content: center;
  width: 1.75rem;
  height: 1.75rem;
  min-height: 0;
  margin: 0;
  padding: 0;
  border: 2px solid var(--color-stone);
  border-radius: 6px;
  background: var(--color-white);
  appearance: none;
  cursor: pointer;
}
.keep input:checked {
  border-color: var(--color-deep-flame);
  background: var(--color-deep-flame);
}
.keep input:checked::before {
  width: 0.5rem;
  height: 0.95rem;
  margin-top: -0.2rem;
  border: solid var(--color-white);
  border-width: 0 3px 3px 0;
  rotate: 45deg;
  content: '';
}
.keep p {
  padding-left: calc(1.75rem + var(--space-related));
  color: var(--color-stone);
}
/* High contrast settings draw their own box. */
@media (forced-colors: active) {
  .keep input {
    appearance: auto;
  }
}
```

- **Touch**: the words are part of the target, 44 px high. **Keyboard**: Tab reaches it, Space changes it. The focus outline
  is the site's own.
- **Screen reader**: the name, "checkbox", ticked or not, then the sentence below.
- **Contrast**: box and sentence are 7.50 to 1 on white.

### Home page, signed out

As [spec 008](../specs/008-bright-flame-branding/contracts/pages-and-text.md) has it: **Sign in** and **Sign up** in the
header, **Sign up** and **Sign in** in the Deep flame panel, and **Sign up** at the end. No box. Under 360 px the
header has **Sign in** only. Only the states of a kept sign-in are new:

| State | The panel shows | The header |
|-------|-----------------|------------|
| Signed out, or a kept sign-in has ended | The buttons | **Sign in**, **Sign up** |
| Sign-in is getting ready | The buttons, off | The same, off |
| Sign-up is closed | **Sign in** | **Sign in** |
| A kept sign-in is being checked | "Loading…" where the buttons stand. Never the buttons first and the member's links after | No buttons |
| The check could not reach the service | "Your account could not be loaded.", **Retry**, and **Sign in again**. Retry comes first, because the person is not signed out. No Sign up | No buttons |

An inner page does the same when a kept sign-in cannot be checked: the message, **Retry**, and **Sign in again** (ADR
0031, decision 7).

### Sign in again, and signed out in another tab

Both have the page's general title (such as "Courses"), a message, and **Sign in again** as the main button.

| | Sign-in expired | Signed out in another tab |
|---|---|---|
| Message | "Your sign-in has expired.", in Alert, as today | "You are signed out.", in Ink: it is what the person asked for, not an error |
| Header | As today | The dove and name only |
| Spoken | At once (`role="alert"`), as today | When there is a pause (`role="status"`) |

- When a page is replaced this way, the focus goes to its title if it was on something that is gone. Otherwise it stays.
- Everything private goes in the same moment: the page, open boxes and notes, and the support banner.
- The home page in another tab turns into the visitor's page, with no message.
- **Signing in**, when it did not finish: the message and **Try again**, as before part 2.

### Sign-in and devices

Before the help note: the title (h2) "Staying signed in", the box, and the sentence about a lost
device. 12 px between them.

| State | Under the box |
|-------|---------------|
| Empty | "You are signed in until you close this tab or the app." |
| Ticked | "You stay signed in here until 4 January 2027, unless you sign out." The date is written as on the privacy page |
| It emptied itself, because the browser keeps nothing | "This browser could not keep your sign-in.", then the sentence for empty |

- It works at once, with no Save button. The sentence below changes and is spoken once (`role="status"`). The focus stays.
- Not shown in a support view. The help note is.

## Sources for the wording

"Leave Open as Web App on" is in the iPhone steps because an iPhone [shows this
switch](https://www.macrumors.com/how-to/save-safari-bookmark-web-app-iphone-home-screen/) since iOS 26. Turned off, the
icon only opens the browser.

## Not checked without a real phone

- How the icon looks among others, and with an iPhone's dark or tinted icons.
- That the clock stands on white, that nothing is covered, and what shows at start-up.
- The names of the steps in the help note, which change with the phone's version.
- What the sign-in service's pages show around them inside the app, and how someone who opened them by mistake gets back.
- VoiceOver and TalkBack.
- How the question looks and reads inside the app.
