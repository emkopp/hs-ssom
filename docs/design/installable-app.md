# Design: the installable app

The design for [spec 021](../specs/021-installable-app/spec.md), in the order it is built. Made on 2026-12-28. The owner
reviews it on dev instead of from pictures, so each choice stands here with its reason. The words are the spec's
[wording](../specs/021-installable-app/spec.md#wording), which says what the owner has approved.

**Updated on 2026-12-28**, after the owner approved [ADR 0031](../adr/0031-keeping-a-sign-in-on-a-device.md), the header
change, and both suggested wordings. What the home page shows when the sign-in service cannot be reached now follows
that record.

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

The app gets no back bar of its own. Every kind of page already has a way up and a way home:

| Page | To the page above | To the home page |
|------|-------------------|------------------|
| Course week, syllabus | **Courses** in the header; the list of weeks | On every page: the dove and "HS-SSOM" at the top, and **Home** in the footer |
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

### The help note on Your account

The last part of the page, for everyone signed in, whatever their status. Not shown inside the app.

- Section title (h2) "Put HS-SSOM on your phone", then the first paragraph.
- **iPhone** and **Android** are headings (h3), Montserrat 17 px, 800, without the colon, so that a person or a screen reader
  can go straight to their phone. The words are the spec's.
- Both phones always show. Guessing the phone can be wrong, and people read this on a computer too.
- 12 px between paragraphs, 24 px above each h3. No card, picture, or button.

## Part 2: staying signed in

### The box

One shared component, used everywhere the box appears.

```html
<div class="keep">
  <label><input type="checkbox" aria-describedby="keep-help" /> Keep me signed in on this device</label>
  <p id="keep-help">For up to 7 days. Leave this empty on a device you share.</p>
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
/* On the home panel: a white box with a Deep flame check. */
.on-dark .keep input {
  border-color: var(--color-white);
}
.on-dark .keep input:checked {
  background: var(--color-white);
}
.on-dark .keep input:checked::before {
  border-color: var(--color-deep-flame);
}
.on-dark .keep p {
  color: var(--color-white);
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
- **Contrast**: box and sentence are 7.50 to 1 on white, and 5.96 on Deep flame.

### Home page, signed out

In the Deep flame panel: headline, purpose, **the box**, then **Sign up** and **Sign in**, then the note about new accounts.
**The header's Sign in and Sign up are left out on this page.**

Why: the header's buttons come first for the keyboard and a screen reader, so people would meet Sign in before the box. On a
phone the same two buttons stand twice on one screen. One box beside one pair of buttons cannot be missed. "Ready to
start?" at the end keeps its **Sign up**, which follows the same box.

This changes what [spec 008](../specs/008-bright-flame-branding/contracts/pages-and-text.md) approved. The owner
approved the change on 2026-12-28.

| State | The panel shows |
|-------|-----------------|
| Signed out, or a kept sign-in has ended | The box, empty, and the buttons |
| Sign-in is getting ready | The same, with the buttons off. The box already works, and keeps what was chosen |
| Sign-up is closed | The box and **Sign in** |
| A kept sign-in is being checked | "Loading…" where the box and buttons stand. Never the buttons first and the member's links after |
| The check could not reach the service | "Your account could not be loaded." and **Retry**, as on other pages. Then the box, empty, and **Sign in again**. Retry comes first, because the person is not signed out. No Sign up |

An inner page does the same when a kept sign-in cannot be checked: the message, **Retry**, the box, and **Sign in
again** (ADR 0031, decision 7).

### Sign in again, and signed out in another tab

Both have the page's general title (such as "Courses"), a message, the box (empty), and **Sign in again** as the main button.

| | Sign-in expired | Signed out in another tab |
|---|---|---|
| Message | "Your sign-in has expired.", in Alert, as today | "You are signed out.", in Ink: it is what the person asked for, not an error |
| Header | As today | The dove and name only |
| Spoken | At once (`role="alert"`), as today | When there is a pause (`role="status"`) |

- When a page is replaced this way, the focus goes to its title if it was on something that is gone. Otherwise it stays.
- Everything private goes in the same moment: the page, open boxes and notes, and the support banner.
- The home page in another tab turns into the visitor's page, with no message.
- **Signing in**, when it did not finish: the box stands above **Try again** too, empty.

### Your account

After "Class and year", before the help note: the title (h2) "Staying signed in", the box, and the sentence about a lost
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
