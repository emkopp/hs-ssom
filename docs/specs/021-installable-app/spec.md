# Feature Specification: Installable App

**Feature Branch**: `021-installable-app`

**Created**: 2026-12-28

**Status**: All of this is for **dev only**; production is not approved. **Part 1, installing**: approved on 2026-12-28
and released to dev (pull request 113). The owner's tries on real phones are open. **Part 2, staying signed in**: on
2026-12-28 the owner approved its decision record, [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md), the
change of the home page's header, and one new message: "yes to all, add the iPhone sentence and approve ADR 0031"
([Clarifications](#clarifications)). It is not planned or built until the tries on phones have shown that signing in
works inside the app. Some of its words still need the owner's yes ([Open for Part 2](#open-for-part-2)).

**Input**: The owner, 2026-12-28: "i want to start transitioning this site to a Progressive Web App. What steps do i need
to strart making for this to happen." They were shown three stages (installable, staying signed in, offline reading) and
asked whether the first two should become this spec, with three suggestions. They answered "yes". The suggestions:

1. A person stays signed in for up to 7 days, the present limit, and only if they tick "Keep me signed in on this
   device".
2. Offline comes later, and only for the fast tracks.
3. Dev only at first. Sign-up is still closed on production.

## In Short

A Progressive Web App is a website that a phone can put on its home screen and open like an app, with no store.

| Today | With this spec |
|---|---|
| The site is a page in the phone's browser | It can be added to the home screen of an iPhone or Android phone. It has the dove as its icon and opens without the browser's bars |
| Closing the tab ends the sign-in, so an app would ask for it at almost every opening | A person can tick **Keep me signed in on this device**, and stays signed in for up to 7 days |
| Nothing says how to install it, and iPhones do not offer it | A short note on **Your account** says how |

### The Two Parts

Each is released to dev by itself. Part 1 shows on real phones whether signing in works inside the app, which part 2
needs. Nothing in part 1 depends on part 2.

| | Part 1: installing | Part 2: staying signed in |
|---|---|---|
| Stories | 1 and 2 | 3 and 4 |
| Requirements | FR-001 to FR-010, FR-025 for the note and buttons, FR-027 | FR-011 to FR-024, FR-025 for the box, FR-026, FR-028 |
| Success criteria | SC-001 to SC-004, SC-011 | SC-005 to SC-010, SC-011 |
| Tries on phones | 1 to 6 | 7 to 11 |

With part 1 alone, signing in is as today: it ends when the person closes the app, as it does with a tab.

## Clarifications

### Session 2026-12-28

The owner was shown six questions, each with a recommendation, and asked "Do you agree with all six recommendations, and
should I start the UX design and the sign-in decision?" They answered: "yes to all six, start the UX design and sign-in
decision".

- Q: Where does the tick box appear? The sign-in service's own pages cannot hold it. → A: On the home page with Sign in,
  and on Your account. It also shows by **Sign in again**. A person who follows a link to an inner page goes straight to
  signing in, as today, and can tick it on Your account afterward (FR-011)
- Q: Is the tick remembered for the next sign-in? → A: No, the box always starts empty, because a tick left by one person
  would keep the next one signed in on a shared device (FR-012)
- Q: Do the 7 days count from signing in, or from the last use? → A: From signing in. Someone who signs in on Monday at
  noon signs in again the next Monday at noon, however often they used it. That gives a lost phone a fixed end (FR-014)
- Q: May administrators and support staff use it too? → A: Yes on dev. It is decided again before production (FR-028)
- Q: Is suspending the account enough for a lost phone? → A: Yes, for now. An administrator suspends the person, which
  works at their next request, and restores them after the 7 days. "Sign out on all my devices" is out of scope. An
  administrator who loses their own phone needs a second administrator for this
- Q: Which icon? → A: The white dove on Deep flame, as the direction. The owner confirms it on dev (FR-002)

Later the same day the owner wrote: "you can skip showing me pictures. I want to drive this to dev and review there".
They were told that this was taken as approval to build this spec for dev with the wording shown and in the spec, that
part 2 also needs their try of part 1 on a phone and their approval of the sign-in decision, and that nothing goes to
production. They answered: "release part 1 to dev when ready".

- Q: What is approved? → A: Part 1, with its wording, for dev. Not part 2, ADR 0031, or production
- Q: How does the owner review the design? → A: On dev, not from pictures. They may change the icon and the words then

After part 1 was released, the owner was asked the four questions below. They were told that part 2 still waits for
their results on phones, and that all of this is for dev only. They answered: "yes to all, add the iPhone sentence and
approve ADR 0031".

- Q: May "Leave Open as Web App on" be added to the iPhone steps? → A: Yes ([the note](#the-note-on-your-account-part-1))
- Q: Is [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md) approved, with its rule for signing out and new
  words on the privacy page? → A: Yes. Signing out in any tab also ends a kept sign-in that this tab does not use
  (FR-019). The browser keeps only a code that renews the sign-in (FR-023)
- Q: May Sign in and Sign up move from the header into the orange panel on the home page? → A: Yes, so that nobody
  passes them before the box (FR-011)
- Q: May the message "This browser could not keep your sign-in." be added? → A: Yes (FR-015)

## User Scenarios & Testing *(mandatory)*

**The app** is the site opened from its icon on a phone's home screen. A **kept sign-in** is one for which the person
ticked the box. An **ordinary sign-in** is one without it, as today.

### User Story 1 - Open the school from my home screen (Priority: P1)

A student adds the site to their phone. The dove stands among their apps, and opens the school on the whole screen.

**Why this priority**: It is what the owner asked for.

**Independent Test**: On a real iPhone and a real Android phone, add dev to the home screen, open it, sign in with a
password and with Amazon, sign out, and visit every kind of page in both directions of the screen.

**Acceptance Scenarios**:

1. **Given** the site in Safari on an iPhone or Chrome on Android, **When** the person adds it to the home screen,
   **Then** the phone suggests the name "HS-SSOM" and the icon is the dove, whole and not on a black square.
2. **Given** the icon, **When** they open it, **Then** the home page shows without the browser's address bar or buttons.
   The phone's own clock and battery stay.
3. **Given** the app, **When** they sign in with a password or with Amazon, **Then** they end up signed in, in the app,
   and not in the browser. **When** they sign out, **Then** they are at the home page, still in the app.
4. **Given** any page in the app, **When** they want to go back, **Then** something on the page leads to the page above
   it or to the home page.
5. **Given** a phone with a notch and a home bar, upright or on its side, **When** they use any page, **Then** nothing
   they read or tap is under either.
6. **Given** a Bible link, a video's link, or a course document, **When** they open or download it and close it again,
   **Then** they are in the app where they were.

---

### User Story 2 - Learn how to install it (Priority: P2)

A student who has never done this finds the steps for their phone.

**Why this priority**: An iPhone does not offer it, so without help few would find it. The app works without the note.

**Independent Test**: Give the note to someone who has not done it before, once for each kind of phone.

**Acceptance Scenarios**:

1. **Given** a signed-in person in a browser, **When** they open Your account, **Then** a note says how to add the site
   on an iPhone and on Android, and that it needs an internet connection.
2. **Given** the iPhone part, **When** they read it, **Then** it says that sign-in and green checks from Safari do not
   come along.
3. **Given** the app, **When** they open Your account, **Then** the note is not there.

---

### User Story 3 - Stay signed in on my own phone (Priority: P1)

A student ticks the box once, and for a week opens the app straight to their school.

**Why this priority**: Without it, the app asks for a sign-in almost every time, which is worse than a website.

**Independent Test**: Sign in with the box ticked, close the app or browser fully, and open it an hour, a day, and 8 days
later. Do the same without the tick.

**Acceptance Scenarios**:

1. **Given** the home page, signed out, **When** the person looks at Sign in, **Then** the box is by it, empty, with a
   sentence about the 7 days and shared devices.
2. **Given** a ticked box, **When** they sign in by password or Amazon, or make a new account, and later close and reopen
   the app or browser within 7 days, **Then** they are signed in.
3. **Given** a kept sign-in, **When** 7 days have passed since they signed in, **Then** it has ended, and the site offers
   Sign in with an empty box.
4. **Given** an empty box, **When** they sign in, **Then** everything is as today: closing the tab or app ends it, and a
   new tab asks again.
5. **Given** a person who signed in from a link and saw no box, **When** they tick it on Your account, **Then** that
   sign-in is kept until 7 days after they signed in. If they clear it, the sign-in is ordinary again.
6. **Given** a kept sign-in and a sign-in service that cannot be reached, **When** they open any page that asks who they
   are, the home page included, **Then** they are told that it could not be loaded, and can try again or sign in again.
   They are not told that the sign-in expired, and it is not lost.
7. **Given** a browser that cannot keep the sign-in, **When** they tick the box on Your account, **Then** it goes back
   to empty and says so.

---

### User Story 4 - Be sure it ends when I say so (Priority: P1)

A person signs out, or loses their phone, and nobody goes on using their account there.

**Why this priority**: Keeping people signed in is safe to offer only with this.

**Independent Test**: With a kept sign-in in three tabs, sign out in one. Sign in again, suspend the person from another
device, and use the app. Change their role, and look again. Sign out in a tab with an ordinary sign-in, beside a kept
one.

**Acceptance Scenarios**:

1. **Given** a kept sign-in open in several tabs, **When** the person signs out in one, **Then** the others show nothing
   private and say "You are signed out", at the latest when they are next looked at. Reopening does not sign in.
2. **Given** a kept sign-in, **When** an administrator suspends the person or changes their role, **Then** the change
   holds from the next request, on every device, as today.
3. **Given** a support person with a kept sign-in who is viewing the site as someone else, **When** they close and reopen
   it, **Then** the view still ends 30 minutes after it began, and its banner shows until then.
4. **Given** a kept sign-in, and a tab with an ordinary one, **When** the person signs out in that tab, **Then** both
   have ended.
5. **Given** a shared browser where one person signed out, **When** another signs in, **Then** no tab shows or sends
   anything as the first person.

### Edge Cases

- **The phone closes the app in the background**: a kept sign-in survives. An ordinary one may not, as with a tab.
- **The browser removes what it kept**: the person is signed out sooner. No error.
- **The browser keeps nothing**: the sign-in is ordinary, and the box on Your account is empty. If the person ticks it
  there, it empties again and says why.
- **The device's clock is wrong**: the sign-in service decides when the 7 days are over, not the device.
- **The 7 days end while the page is open**: at the next request, "Your sign-in has expired" shows as today, with the box
  by **Sign in again**.
- **A kept sign-in is being checked as the app opens**: the home page says "Loading…" where the box and buttons stand.
  It never shows the buttons first and the member's links after.
- **It has ended**: the home page looks as it does for a visitor. Today it would treat an expired sign-in as signed in,
  and offer no Sign in.
- **The sign-in service cannot be reached, is busy, or fails**: the kept sign-in stays. The page says that the account
  could not be loaded, with **Retry**, and **Sign in again** with the empty box.
- **Signing out without a connection**: this device forgets the sign-in at once, as today ([Honest
  Limits](#honest-limits)).
- **Several tabs renew a kept sign-in at the same moment**: none of them is signed out by it.
- **An ordinary sign-in in one tab, and a kept one made later in another**: each tab goes on as its own. A new tab uses
  the kept one. Signing out in either ends the kept one.
- **A new sign-in in a browser that has a kept one**: it takes its place. With the box ticked, the new one is kept; with
  the box empty, none is. Tabs that used the earlier one say "You are signed out".
- **A person connects Amazon to a password account**, which signs them in again: the sign-in stays kept or ordinary, as
  it was.
- **A person waiting for approval, or declined**: the box and the note work for them too. They see no more than today.
- **The same phone has the app and the browser**: on Android both share one sign-in. On an iPhone they are separate
  ([Honest Limits](#honest-limits)).
- **A link to the site in an email or message**: the phone decides whether the app or the browser opens it.
- **The app is opened with no connection at all**: the phone's own "no connection" page shows. Offline comes later.
- **The site was released again while the app was open**: the new version comes at the next opening, as with a tab.

## Requirements *(mandatory)*

### Functional Requirements

**The app**

- **FR-001**: The site MUST be installable from Safari on iPhone and Chrome on Android, under the name "HS-SSOM", and
  open without the browser's bars. The phone's status bar stays.
- **FR-002**: The icons MUST be made from the existing dove, not redrawn or stretched, on a solid background. They show
  the white dove on Deep flame, which the owner confirms on dev. They MUST cover 192 and 512 pixels, 180 pixels for
  iPhone, and an Android version with margins, so that no part of the dove is cut whatever shape the phone gives the
  icon.
- **FR-003**: Each release MUST publish the icons and the app's description by itself, in the form that phones accept,
  and so that a later change reaches new installs.
- **FR-004**: The app MUST open at the home page, signed in or not.
- **FR-005**: On every page, nothing to read or tap may be under a notch, rounded corner, or home bar, in both
  directions of the screen. This includes what stays fixed to the bottom, such as the fast tracks' note boxes. Zoom,
  larger text, and turning the phone MUST keep working.
- **FR-006**: Every page MUST offer its own way to the page above it or the home page, without the browser's Back.
- **FR-007**: **Load again**, a button that loads the page again, MUST stand by the five messages where that can help,
  because the app has no such button: sign-in is not available right now, sign-in could not start, a page could not be
  loaded, and the two in Irenaeus, for a book and for the search. The message to a teacher whose text someone else
  changed gets none: it asks them to copy their writing first, and a quick tap would lose it.
- **FR-008**: Signing in, by password and by Amazon, and signing out MUST begin and end in the app. Links to other sites
  and downloads MUST leave a way back to the same place in the app.
- **FR-009**: In a browser, every page MUST look and work as today, apart from what this spec adds, and one thing for
  the app that shows everywhere: the link back to the week above a text or document, such as "← Week 1", in courses and
  in teaching, MUST be at least 44 pixels high.

**The note**

- **FR-010**: Your account MUST show the note for iPhone and Android to everyone who is signed in, except inside the app.

**Keeping the sign-in**

- **FR-011**: The box MUST stand on the home page, on Your account, by **Sign in again**, and by **Try again** wherever
  a sign-in ended or did not finish. On the home page, a visitor MUST find one box in the orange panel, before **Sign
  up** and **Sign in**, and neither button in the header. The **Sign up** at the end of the page follows the same box.
  By eye, keyboard, and screen reader, the box MUST come before every one of these buttons.
- **FR-012**: Before signing in, the box MUST always start empty. On Your account it MUST show how things are.
- **FR-013**: A sign-in MUST be kept only if the person ticked the box, whichever way they signed in.
- **FR-014**: A kept sign-in MUST end 7 days after the person signed in. Use MUST NOT extend it. The service, not the
  device, MUST enforce this. What was opened just before the end may work for up to one hour more, as today.
- **FR-015**: Ticking the box on Your account MUST keep the present sign-in, with its first end date, which is shown.
  Clearing it MUST make the sign-in ordinary in that tab, and end it in the others. If the browser cannot keep it, the
  box MUST go back to empty and say so.
- **FR-016**: When the app or a tab opens with a kept sign-in, the site MUST ask the sign-in service about it before it
  shows who is signed in. Until the answer, it MUST show neither anything private nor the visitor's buttons. If the
  sign-in has ended, the home page MUST look as for a visitor, and an inner page MUST say that it expired and offer
  signing in again.
- **FR-017**: If the service cannot be reached, is busy, or fails, the kept sign-in MUST stay, and MUST NOT be reported
  as expired. The page MUST say that it could not be loaded, and offer another try and signing in again.
- **FR-018**: With the box empty, signing in, staying signed in, tabs, and closing MUST work exactly as today, and
  nothing about the sign-in may stay in the browser after the tab closes.

**Keeping it safe**

- **FR-019**: Signing out in any tab MUST end that tab's sign-in, and also any sign-in the browser keeps, even one that
  the tab does not use, so that nobody is signed in on the next page. All tabs that use the kept one end. With a
  connection, no copy of either may renew it afterward. The person's other devices stay signed in, as today.
- **FR-020**: When a kept sign-in ends or is replaced, no tab may go on showing or sending anything as the earlier
  person.
- **FR-021**: What a person may see and do MUST be decided by the service at each request, as today, never by what is
  kept.
- **FR-022**: Support views MUST keep their own 30-minute limit and banner. The box MUST NOT show on Your account in a
  support view.
- **FR-023**: Of a kept sign-in, the browser MUST keep only the code that renews it: no name, email address, account ID,
  or password. The site MUST remove it at sign-out, when the box is cleared, when a new sign-in takes its place, and
  when the site is next opened after the end.
- **FR-024**: Keeping the sign-in MUST NOT loosen any present protection of the site against foreign code in its pages.
- **FR-028**: On dev, people in every role MUST be able to keep their sign-in, administrators and support staff included.

**Quality and rules**

- **FR-025**: The box, the note, and the buttons MUST work by touch, keyboard, and screen reader, with tap areas at least
  44 pixels high. At 320 pixels wide, no page may scroll sideways because of them.
- **FR-026**: The privacy page MUST say what a kept sign-in leaves on the device, before or together with that part's
  release.
- **FR-027**: The brand style MUST describe the app icons and their use.

### The Decision Record for Part 2

**[ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md), on keeping the sign-in in the browser, was approved by
the owner on 2026-12-28, for dev only.** It amends [ADR 0004](../../adr/0004-browser-tokens-and-approved-emails.md),
whose rule that closing the tab clears the sign-in now holds only with the box empty. How it is done is there, not here.
Part 1 needs no record: it adds no library, service, or AWS resource.

### Open for Part 2

- **The owner's tries 1 to 6 on real phones.** Tries 2 and 3 decide: if signing in or out does not come back to the app,
  part 2 waits, and the fallback in [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md) is looked at.

What the design and the decision record raised is now in the requirements. **Some words still need the owner's yes before
part 2 is released**: the privacy point after its first sentence, which they have not seen, and the rows without
"Approved" in the [table for part 2](#on-the-site-part-2).

### What This Changes in Earlier Specs

| Where | What it says | Now |
|---|---|---|
| [ADR 0004](../../adr/0004-browser-tokens-and-approved-emails.md) and the [sign-in contract](../001-walking-skeleton/contracts/web-and-auth.md) of 001 | The sign-in is held for one tab | True for an ordinary sign-in only |
| [008](../008-bright-flame-branding/contracts/pages-and-text.md), the header | A visitor on the home page has **Sign in** and **Sign up** in the header | They are only in the page, in the orange panel and at its end (FR-011) |
| [019](../019-irenaeus-place/spec.md#clarifications), Clarifications | "each new browser tab asks for sign-in" | Not with a kept sign-in |
| [020](../020-reading-progress/spec.md#wording), "Your progress" | How the checks are kept | One sentence is added for the iPhone ([Wording](#wording)), with part 1 |

The first three rows come with part 2, which also changes the texts of 001 and 008 that they name.

**Tests that the header change affects**, for the plan of part 2. They look for the buttons in the header of the home
page:

| File | Test | What it expects today |
|---|---|---|
| `tests/e2e/member.spec.ts` | the step "after sign-out, the account page needs a new sign-in" | **Sign in** in the header |
| `tests/e2e/notes.spec.ts` | the step "after sign-out, notes need a new sign-in" | The same. Skipped while notes are hidden |
| `apps/web/tests/home.test.tsx` | "offers a visitor "Sign up" first, then "Sign in", with the note" | Both in the header, and three main buttons on the page |
| `apps/web/tests/home.test.tsx` | "offers a visitor only "Sign in", and says that sign-up is not open yet" | **Sign in** twice, once in the header |

The two end-to-end files run only against dev, after a full release, so a pull request's checks do not show that they
broke. `tests/e2e/landing.spec.ts` looks in the panel, and should go on passing.

### Access

Unchanged. Installing gives nobody more than the site does. On dev, everyone who can sign in can tick the
box (FR-028).

### Honest Limits

- **On an iPhone, the app and Safari keep their data apart.** A person signs in again in the app, and
  green checks made in Safari do not show there until progress is saved to the site, which is a
  [future idea](../../future-ideas.md). Removing the app removes the checks made in it. The note says so before they
  install.
- **Whoever can unlock the phone can use the account**, for up to 7 days, unless the person signs out or is suspended. A
  suspension shuts the person out on all their devices, until it is lifted.
- **Resetting the password may not help with a lost phone.** We have to assume that it does not end a kept sign-in, or
  one of today's. Try 11 shows it.
- **Signing out without a connection reaches only this device.** If someone copied the kept code before, the copy works
  until the 7 days end. With a connection, signing out ends every copy; what was already open may work for up to an
  hour, as today.
- **Foreign code in a page would have more chances.** It could copy the kept code at any visit in the 7 days, not only
  in a tab where the person signed in. The present protections stay (FR-024).
- **Signing out covers one device.** There is no "sign out everywhere".
- **7 days is the most, not a promise.** A browser may clear what it keeps sooner.
- **Until part 2, the app asks for a sign-in after it was closed**, also when the phone closed it by itself.
- **An empty box is not a sign-out.** As today, for up to an hour after signing in, the sign-in service can let someone
  in that browser sign in again without a password, even if the tab was closed. On a shared device, choose Sign out.
- **The icon does not update by itself everywhere.** Someone who installed the app earlier may keep the old icon.

### Out of Scope

- Offline reading, anything that works in the background, and "a new version is ready". They come in a later spec.
- Notifications, the app stores, and an install button or banner of our own.
- Signing out all devices, a list of devices, a PIN or fingerprint, and a different limit for each role.
- Saving progress to the site, or moving it from Safari to the app.
- Opening the app where the person left off; a share or copy-link button.
- Computers and tablets as installed apps: it may work there, but is not designed or checked.
- Production ([below](#before-production)).

### Access Patterns

The school stores nothing new, and no table or index changes. Part 1 has no pattern of its own; these belong to part 2.

| # | Who | Operation | How often | Where |
|---|-----|-----------|-----------|-------|
| AP-1 | Person with a kept sign-in | Reads it | At each opening of the app or a tab, and before each request | Their browser |
| AP-2 | The same | Renews it at the sign-in service | At each opening of the app or a new tab, and about once an hour of use | The sign-in service, as today |
| AP-3 | The same | Reads their own account by their ID | At each opening, as today | The service, no new pattern |
| AP-4 | The same | Removes it | At sign-out, when the box is cleared, when another sign-in takes its place, or after the end | Their browser |

### Key Entities

- **Kept sign-in**: a code that renews one person's sign-in. It does not say whose it is or when it ends, which only the
  sign-in service knows. It is in one browser, never in the school's data.
- **App description**: the name, colors, icons, and first page that a phone reads when it installs the site.

## Wording

**Part 1's words are approved by the owner for dev** (2026-12-28), and they may change them when they review it there.
**Of part 2's words, some are approved and some are only proposed**, as marked below. Nothing else is reworded. The steps
for phones have to be checked on both phones (try 1).

### On the Site: Part 1

| Where | Text |
|-------|------|
| Name under the icon | HS-SSOM |
| Full name, where a phone shows it | Holy Spirit Supernatural School of Ministry |
| Button by the five messages of FR-007 | Load again |

### The Note on Your Account: Part 1

> **Put HS-SSOM on your phone**
>
> Add the school to your home screen, and it opens like an app. It needs an internet connection.
>
> **iPhone**: Open this site in Safari. Choose Share, then Add to Home Screen. Leave Open as Web App on, then choose Add.
> If you do not see Share, choose the three dots first.
>
> On an iPhone the app and Safari do not share anything. Sign in again in the app. Green checks you made in Safari do not
> show in the app, and removing the app removes the checks you made there.
>
> **Android**: Open this site in Chrome. Choose the three dots, then Add to Home screen or Install app, and follow the steps.

"Leave Open as Web App on" was approved by the owner on 2026-12-28, after the first release of part 1, which still says
"then Add to Home Screen, then Add". The next release brings it. Since iOS 26 an iPhone shows this switch, and turned
off, the icon only opens the browser.

### In the Fast Tracks: Part 1

One sentence at the end of "Your progress" (spec 020):

> On an iPhone, the app on your home screen and Safari each keep their own.

### On the Site: Part 2

Two rows are approved by the owner (2026-12-28). The new words in the others are proposed.

| Where | Text |
|-------|------|
| Tick box. **Approved**, with the first suggestion above | Keep me signed in on this device |
| Under it, before signing in | For up to 7 days. Leave this empty on a device you share. |
| Your account, heading over the box | Staying signed in |
| Under the box there, when empty | You are signed in until you close this tab or the app. |
| Under the box there, when ticked | You stay signed in here until 4 January 2027, unless you sign out. |
| Under the box there, when it emptied itself, before the sentence for empty. **Approved** | This browser could not keep your sign-in. |
| Below that, always | If you lose this device, tell the school. An administrator can pause your access. |
| A tab whose sign-in was ended in another tab | You are signed out. |
| Button there, as today | Sign in again |
| When the service cannot be reached, as today | Your account could not be loaded. |
| Buttons there, as today | Retry · Sign in again |

### Privacy Page

**Part 1 changes nothing here**: the site keeps nothing on the device that it does not keep today.

**Part 2.** One new point at the end of "Who can see it", where the page lists what is kept on the device:

> - If you tick Keep me signed in on this device, this site keeps on your device a code that signs you in. It stops working
>   7 days after you signed in. Until then, anyone who can use that browser or app can use your account. Signing out removes
>   it, and so does clearing this site's data. If you do not tick it, your sign-in is removed when you close the tab.

The owner approved new privacy wording together with [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md) on
2026-12-28. **They were shown only the first sentence. They have not seen the rest**, and have to before part 2 is
released.

"Last updated" becomes the date it is published. The [page's source
text](../006-amazon-sign-in/contracts/pages-and-text.md) changes with it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On 1 real iPhone and 1 real Android phone, the site installs with the right name and a whole dove, and
  opens without the browser's bars.
- **SC-002**: On both phones, 2 of 2 ways of signing in end in the app, signed in, and signing out ends in the app.
- **SC-003**: From 100% of the site's pages, the page above or the home page is reachable without the browser's Back.
- **SC-004**: After a release, 100% of the icons and the app's description load from dev as the right kind of file.
- **SC-005**: With the box ticked, reopening after 1 hour and after 6 days needs 0 sign-ins. After 7 days and 1 hour, 0
  requests succeed without a new sign-in, however much it was used.
- **SC-006**: With the box empty, all present tests of signing in, tabs, and signing out pass, changed only where they
  look for the buttons in the home page's header, and after the tab closes 0 items about the sign-in are left in the
  browser.
- **SC-007**: After signing out in one of three tabs with a kept sign-in, 0 of 3 show anything private when looked at,
  and 0 can renew the sign-in. After signing out in a tab with an ordinary one, 0 kept sign-ins are left in the browser.
- **SC-008**: After a person is suspended, 0 later requests from a kept sign-in succeed.
- **SC-009**: With the service unreachable, busy, or failing, 0 kept sign-ins are lost or reported as expired, and 2 of
  2 ways on are offered: another try, and signing in again.
- **SC-010**: From where the app opens, a person can sign out in at most 2 choices.
- **SC-011**: Everything new can be done with only a keyboard, no page scrolls sideways at 320 pixels, and the automatic
  accessibility check finds 0 problems.

### The Owner's Try on Real Phones

Automatic tests cannot show how a real phone installs the site, or keeps its data. On an iPhone and an Android phone, on
dev. A result that differs from the third column goes back to the spec.

| # | After part | Try | Expected |
|---|---|---|---|
| 1 | 1 | Follow the note, and look at the icon among the others | The steps match the phone. The dove is whole and clear, and you like the icon and the words |
| 2 | 1 | **Sign in with a password in the app, sign out, and sign in with Amazon** | Each of the three ends in the app. If not, part 2 waits |
| 3 | 1 | The same with Amazon, once with Amazon's own app installed on the phone and once without | Both end in the app |
| 4 | 1 | Visit the home page, a course week, both fast tracks with a note open, and Your account, upright and on its side | Nothing is under the notch or home bar, and there is always a way back |
| 5 | 1 | Open a Bible link, play a video, and download a document. Return each time | The app is where it was |
| 6 | 1 | iPhone: check off a chapter in Safari, and look in the app | It does not show |
| 7 | 2 | Tick the box, sign in, close the app fully, and restart the phone | Still signed in |
| 8 | 2 | The same with the box empty | Asked to sign in |
| 9 | 2 | Sign out in the app, and reopen it | Signed out |
| 10 | 2 | Open the app after 8 days | Asked to sign in, with an empty box |
| 11 | 2 | With a kept sign-in on the phone, reset the password on another device. Open the app more than an hour later | Not known. Note whether it is still signed in, because it matters for a lost phone |

If try 2 or 3 fails, the person sees "Sign-in did not finish", and nobody is signed in in the wrong place. The site in
the phone's browser goes on working.

## Cost Impact

No new AWS service or resource. Billable dimensions touched: delivery of web files, by a few small pictures; and a few
more requests to the service, because people open the site more often. Renewing a sign-in has no charge of its own, and
the number of people who sign in does not change. Expected added monthly cost: USD 0 at idle, and almost 0 at light
load. The app stores' fees do not apply.

## Before Production

This spec covers dev only (constitution IX.6). A production release takes a whole version of the site, and part 1 is on
`main`, so **no version from pull request 113 on can go to production until this is settled**. Specs 019 and 020 are not
held back: the version that contains both, the last one before this work, was released to production on 2026-12-28.

- [ ] The owner adds production to this spec, or not, after the try on real phones.
- [ ] Before part 2 goes there, the owner decides again about administrators and support staff
  ([Clarifications](#clarifications)).
- [ ] Dev's and production's icons can be told apart, if both are on one phone.

## Assumptions

- On an iPhone, a site on the home screen has its data apart from Safari's, and both kinds of phone install a site
  without offline support. Documented by Apple, WebKit, and Chrome; [ADR
  0031](../../adr/0031-keeping-a-sign-in-on-a-device.md) has the sources. Tries 1 and 6 show both.
- Signing in and out through other sites' pages, Amazon's among them, returns to the app on both phones. Only partly
  documented. Tries 2 and 3 test it before part 2 is built.
- People use a current version of the phone's system, with Safari or Chrome.
- The home page is the right place to open, because it works for visitors and members, and can hold the box of part 2.
- A note on Your account is enough to be found by a small group of testers, who can also be told.

## Dependencies

- **[The design](../../design/installable-app.md)**, finished on 2026-12-28, for both parts. The owner confirms the icon
  and the look on dev, not from pictures.
- **For part 2: [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md)**, approved on 2026-12-28, and the [tries on
  phones](#open-for-part-2).
- **Specs [019](../019-irenaeus-place/spec.md) and [020](../020-reading-progress/spec.md)**, whose pages this touches.
- **Real phones**, an iPhone and an Android phone, which only the owner has.

## Done When

**Part 1**: on dev, the owner has the dove on the home screen of an iPhone and an Android phone, opens the school from it
without the browser's bars, and signs in and out there.

**Part 2**: on dev, the owner stays signed in there for up to 7 days if they ticked the box and not if they did not, and
signs out for certain when they choose to.
