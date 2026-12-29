# Implementation Plan: Installable App

**Part 1, installing**, is first: it is built and on dev. [Part 2, staying signed in](#part-2-staying-signed-in), follows it.

# Part 1: Installing

**Branch**: `021-installable-app` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md) | **Design**:
[installable-app.md](../../design/installable-app.md)

**Scope**: Stories 1 and 2 only: FR-001 to FR-010, FR-025 for the note and buttons, and FR-027. The owner approved part 1
for **dev** on 2026-12-28. Part 2 has [its own plan below](#part-2-staying-signed-in). [ADR
0031](../../adr/0031-keeping-a-sign-in-on-a-device.md), which it needs, was approved after this plan was carried out.
Production is not included.

## Summary

The site gets a web app manifest (the "app's description" that a phone reads when it installs a site) and four PNG icons,
all as plain files. Beside them come a help note on Your account, a **Load again** button by five messages, and three
small style and wording changes. Signing in does not change. There is no service worker, library, API, table, or
infrastructure change.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19, Node 24 | **Dependencies**: existing only

**Storage**: none | **Testing**: Vitest; Playwright without AWS (`tests/browser`)

**Constraints**: the present Content Security Policy (no `style=`, `<style>`, or `data:`); `viewport` stays as it is;
nothing in `apps/web/src/auth/` changes

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: about USD 0. See [Cost impact](#cost-impact) |
| II, III, IV | Pass: no resource, framework, library, table, or index. No architect's design is needed |
| V, VI | Pass: no write, handler, permission, or protected route changes |
| VII | Pass: tests are below. **High-risk** (VII.8), see [Delivery](#delivery) |
| VIII, IX | Pass: the slice needs no API, data, or infrastructure work, and task T007 checks that on dev. IX.6: dev only |

Re-checked after design: same result.

## Delivery

One pull request. The icons, the note, and the buttons are small, and are undone together.

**High-risk: yes, one review**, of these parts only:

- `scripts/publish-web.ts`, a script that changes AWS;
- the one present check that is narrowed, in `home.test.tsx` (D7);
- `apps/web/src/routes/auth-status.tsx`: only a button is added to what a failed start of sign-in shows.

**Marker: `[fast ci]`** (VII.6). It has to be released, so it cannot be skipped. It is not large, and the pull request's own
checks and browser tests cover it. What they cannot show is what CloudFront really sends, and the full release does not
test that either: T007 looks at it. The owner is changing the markers on another branch. `[fast ci]` stays right there,
because the publishing script is not a UI file.

**What the pull request leaves out**: [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md). It was Proposed then,
and the `senior-engineer` may not merge a new ADR that waits for the owner. It came to the repository after the owner
approved it, later the same day.

**After the merge**, no version with this work may go to production until the owner adds production to the spec
([Before Production](spec.md#before-production)).

## Decisions

There is no separate research document, data model, contract, or quickstart: they would hold only what is here.

| # | Decision | Why, and what was not chosen |
|---|----------|------------------------------|
| D1 | `scripts/app-icons.ts`, run by `npm run icons`, draws the two SVGs in `docs/design/assets/` with the Playwright browser that the tests already use, and writes four PNGs to `apps/web/public/icons/`. **The PNGs are committed**, and no build or release runs the script | No new dependency. Tried on 2026-12-28 with both SVGs: right sizes, no transparency (PNG color type 2), 51 KB in all. Not chosen: an image library (a new dependency), or drawing at each build (the release build would need a browser) |
| D2 | Fixed addresses: `/manifest.webmanifest`, and `/icons/app-180.png`, `app-192.png`, `app-512.png`, `app-maskable-512.png`. They stand in `apps/web/public/`, which Vite copies without a hash in the name | A phone remembers these addresses. The file names have a dot, so the CloudFront function leaves them alone |
| D3 | `scripts/publish-web.ts` gets two file types: `webmanifest` as `application/manifest+json`, and `png` as `image/png`. **The caching rule does not change**: whatever is outside `assets/` is already `no-cache`, so it is checked again each time | A later icon or name reaches new installs (FR-003). Every release already uploads every built file and clears CloudFront's cache |
| D4 | No service worker | Chrome no longer needs one to [install from its menu](https://developer.chrome.com/blog/update-install-criteria), which is what the note describes. Only Chrome's own prompt needs one, and that is out of scope |
| D5 | The note is left out inside the app by `matchMedia('(display-mode: standalone)')`, in `apps/web/src/lib/installed.ts`. If the browser cannot answer, the note shows | A style rule alone would do it, but the test browser cannot pretend to be an installed app, so nothing would prove it |
| D6 | **Load again** is one component. The reload itself is in a small object that a test can replace, as in `features/courses/downloads.ts` | jsdom cannot reload a page |
| D7 | The button stands outside the message's `role="alert"` | The spoken words, and the tests of them, stay as they are. One present check must be narrowed: `home.test.tsx` says that *every* button is off when sign-in is not available. It becomes every button except **Load again**, which must be on |

### The manifest

```json
{
  "id": "/",
  "name": "Holy Spirit Supernatural School of Ministry",
  "short_name": "HS-SSOM",
  "lang": "en",
  "start_url": "/",
  "scope": "/",
  "display": "standalone",
  "theme_color": "#FFFFFF",
  "background_color": "#FFFFFF",
  "icons": [
    { "src": "/icons/app-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/icons/app-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/icons/app-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

`id` names the app for good, so a later `start_url` does not make it a second app. No `orientation` (design). In
`apps/web/index.html`: links to the manifest and to `/icons/app-180.png` as `apple-touch-icon`, and
`apple-mobile-web-app-title` with "HS-SSOM". No `theme-color` or status bar tag, and no change to `viewport`.

## Access patterns

None for part 1. Those in the spec belong to part 2.

## Data model (keys, GSIs)

None: nothing is stored.

## API contract

None: no route or field changes.

## Infra changes (OpenTofu modules touched)

None. Checked in `infra/modules/web` on 2026-12-28:

- The security policy already has `manifest-src 'self'` and `img-src 'self'`, which cover both kinds of file.
- **A missing icon is not answered with the home page.** `path-rewrite.js` serves `index.html` only for a path whose last
  part has no dot, and there are no custom error pages. The bucket's policy lets CloudFront read files but not list them,
  so S3 answers a missing file with 403. Dev and production use this same module.

Dev's plan should show no change beyond what every release shows. No function's memory or timeout changes (IX.4).

## IAM changes

None. The release already uploads to the bucket and clears the cache.

## Observability

No new log, metric, or alarm. The landing alarm watches the delivery of the site, as today (V.4). A manifest or icon that
fails harms only new installs, so it gets no alarm; T007 checks it after the release.

## Cost impact

| Dimension | Idle | Light load (50 people install once) |
|-----------|------|------------|
| S3 storage | About 0: 51 KB of icons | The same |
| CloudFront transfer and requests | 0 | About 0: a phone fetches the manifest and one or two icons, about 30 KB, when it installs |
| API, Lambda, DynamoDB, Cognito | 0 | About 0: until part 2, the app asks for a sign-in after it was closed, by the same people as today |
| **Total added** | **About USD 0** | **About USD 0** |

This agrees with the spec. Prices were not looked up again, because the amounts are far below any allowance or cent.

## Scaling limits and failure modes

| Case | Handling |
|------|----------|
| Many people at once | Static files from CloudFront, as today. No concurrency, throttling, or cold start is involved |
| The manifest or an icon does not load | The site works as today. A phone installs it with a plain icon, or not as an app |
| **Load again** does not help | The message shows again, as after reloading today |
| Signing in leaves the app on some phone | "Sign-in did not finish", and the site in the browser goes on working. Tries 2 and 3 look for it, and part 2 waits |
| No connection | The phone's own page, as the spec says |

## Test strategy

Each fact is proven once, at the cheapest level that can prove it.

| What | Where |
|------|-------|
| `index.html` links the manifest and the iPhone icon and has the title tag; the manifest holds what is above; each icon it names exists, with its real pixel size and no transparency | `scripts/tests/app-icons.test.ts`, reading the committed files |
| File type and caching of the manifest and an icon | `scripts/tests/delivery.test.ts`, two more rows in its present table |
| The function leaves both kinds of address alone, so neither gets the home page | `scripts/tests/delivery.test.ts`, two more rows |
| Chromium finds the manifest from the page, reads it without an error, and may load every icon under the real security rules | `tests/browser/install.spec.ts` |
| The note: its words, for every status, last on the page, and not inside the app | `apps/web/tests/account.test.tsx` |
| **Load again** by each of the five messages, and that it reloads | The present test of each message |
| 44 px for both **← Week 1** links; the note and a **Load again** at 320 px, with no sideways scrolling and no accessibility problem | `tests/browser/install.spec.ts` |
| Signing in is unchanged | The present tests of `auth/`, not edited |
| What dev really sends | T007, once after the release |
| Icon, bars, notch, and signing in on real phones | The owner, T008 |

## Rollback

Revert the commit and release. Nothing is stored. Someone who installed the app keeps the icon on their phone, and it opens
the site as before. The old PNGs stay in the bucket, because releases never delete files, and do no harm.

## Project Structure

```text
apps/web/index.html                     # manifest, iPhone icon and title
apps/web/public/manifest.webmanifest    # new
apps/web/public/icons/                  # new: four PNGs
apps/web/src/lib/installed.ts           # new: inside the app or not
apps/web/src/ui/load-again.tsx          # new, with ui/page-load.ts for the reload
apps/web/src/ui/page-frame.tsx, .css    # Load again; the taller link back
apps/web/src/routes/                    # auth-status, on-demand: Load again
apps/web/src/features/account/          # install-note.tsx (new), account-page.tsx, account.css
apps/web/src/features/courses/item-page.tsx, features/teach/document-page.tsx   # the link back
apps/web/src/features/fast-tracks/      # note box padding, Load again in Irenaeus, one sentence in progress/pieces.tsx
scripts/app-icons.ts                    # new
scripts/publish-web.ts                  # two file types
```

**Structure Decision**: the present layout. What several pages use goes in `ui/` or `lib/`.

## Complexity Tracking

No violations to justify.

---

# Part 2: Staying Signed In

**Branch**: `021-part-2` | **Date**: 2026-12-28 | **Design**: [part 2](../../design/installable-app.md#part-2-staying-signed-in)
| **Decision record**: [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md)

**Scope**: Stories 3 and 4: FR-011 to FR-026, and FR-028 to FR-031. **For dev only.**

**Changed on 2026-12-28.** Pull request 115 released part 2 to dev with a box before signing in, on the home page and by the
messages. The owner then chose a page after signing in: "set it up as B. i dont like it at the top level i will take the
extra hop on the periodic sign-in operations", and "push this all the way to dev". The text below is now about that page.
What pull request 115 had, and what changes, is in [The question after signing in](#the-question-after-signing-in).

**Why it may start.** The owner wrote on 2026-12-28: "all three work on my phone, start part 2". The three were: signing in
with a password, signing out, and signing in with Amazon, each ending back in the app. That is one phone, and they did not
say which kind. **Not reported**: the other kind of phone, Amazon with and without its own app, and tries 1, 4, 5, and 6
(T008). The owner has also accepted ADR 0031 and approved all the words of part 2, both for dev, and wants to review the
result on dev.

## Summary (part 2)

When the person answers Yes after signing in, or ticks the box on Your account, the browser keeps
the refresh token in one `localStorage` entry. A new tab, or the app when it opens, asks Cognito about it before it shows who
is signed in. The change is in the web app only: one new small file for the entry, a wider `auth.ts`, the question's page, and the box on Your account. No API, table, infrastructure, or library changes.

## Constitution Check (part 2)

| Rule | Result |
|------|--------|
| I Cost | Pass: USD 0. See [Cost impact](#cost-impact-part-2) |
| II, III, IV | Pass: no resource, library, table, or index. The architect's design is ADR 0031, and this plan changes none of it |
| V, VI | Pass: the API still decides at each request. The token's rules are in [Keeping the token private](#keeping-the-token-private) |
| VII | Pass: tests are below. **High-risk**: sign-in code (VII.8) |
| VIII, IX | Pass: one slice, checked on dev by T015. IX.6: dev only |

## Delivery (part 2)

Pull request 115 brought all of it, with the box before signing in. **The change is a second pull request**, with its own
review points [below](#delivery-of-the-change). What follows here is the record of the first.

**Marker: none.** The changed end-to-end tests run only in a full release, and only there does real Cognito answer. So the
pull request's checks do not cover the risk, and VII.6 says that such a change should get neither marker.

**High-risk: yes, one review**, done, of these points:

1. The refresh token is only in the entry, the tab's `sessionStorage`, and memory. The library's error object never leaves
   `auth.ts`.
2. With the box empty, the path is today's: same requests, same storage, same answers. `auth.test.tsx` is not edited.
3. Only `invalid_grant` ends a kept sign-in. Every other failure leaves the entry.
4. Signing out: the entry goes first, then the revoking, then Cognito's page. An entry the tab does not use goes too.
5. A tab whose entry was removed or replaced sends nothing more, and a late renewal does not bring its tokens back.
6. An automatic start of sign-in does not leave the page in the four states of D13.
7. The tests that are changed: only those in [the spec's list](spec.md#what-this-changes-in-earlier-specs), and no weaker.
8. No change to the Content Security Policy, `infra/`, `package.json`, or the lock file.

## Decisions (part 2)

| # | Decision | Why |
|---|----------|-----|
| D8 | **`apps/web/src/auth/kept.ts` is the only file that touches the entry** `hs-ssom.kept-sign-in`: read, write, remove. Every access is in `try`. A write is read back, and counts only if it is the same. An entry that cannot be read as `{"v":1,"refreshToken":"…"}` is removed and counts as none | Storage can be blocked, full, or silent about failing. All three then mean an ordinary sign-in |
| D9 | **The tab's mark** is its own `sessionStorage` key, with no token in it. A marked tab belongs to the entry while the entry's token is the tab's own | ADR 0031, 2. A tab with no mark never compares, so it behaves as today |
| D10 | **The check at opening uses a second `UserManager`**, with the library's `InMemoryWebStorage`. Its `User` holds only the refresh token and the scope. When tokens come, and the entry is still the same, the user is stored in the tab with the mark | Nothing half-checked is ever in the tab. Without the scope, the library would not check the ID token |
| D11 | **The check does not hold up `load()`.** `Auth` gets a state that pages can subscribe to (`useSyncExternalStore`): see [The states](#the-states) | Public pages such as Privacy must not wait up to the request timeout for Cognito |
| D12 | **Only connecting Amazon passes a choice through the sign-in**, as the library's `state`: `signinRedirect({ state: { keep: true } })`, and only if the tab's sign-in is kept. It comes back as `user.state`. Every other sign-in passes nothing | ADR 0031, 4. The library keeps it in the tab, and puts only the attempt's ID in the address. *Pull request 115 passed the box's tick this way too* |
| D13 | **Buttons call `signIn('button')`; automatic callers go on calling `signIn()`.** Without `'button'`, it does nothing while the state is `checking`, `unreachable`, `expired`, or `elsewhere`. If the state is `none` and there is now an entry, it checks that first | About 15 places call `signIn()` by themselves when a request is refused. They would leave the page before the message is seen, or, in a tab with no sign-in, replace the one that another tab keeps. They need no edit. The buttons still have to say who asks, or **Sign in again** would do nothing. *Pull request 115 had `signIn({ keep })`* |
| D14 | **For a kept sign-in, a renewal that is neither tokens nor a refusal throws `SignInUnreachableError`**, and the tab keeps its tokens. `send()` in `features/notes/api.ts` turns it into its own `ApiError`, as for no connection | A page then says "could not be loaded" or "was not saved", not "expired", and typed text stays. For an ordinary sign-in the answer stays `false`, as today |
| D15 | **The date** is the `auth_time` in the tab's raw ID token plus 7 days, in the browser's time zone. If it cannot be read, the box is ticked and the sentence with the date is left out | By default the library leaves `auth_time` out of `profile` (checked in version 3.5.0). The date decides nothing (ADR 0031, 8). A test compares the 7 with `refresh_token_validity` in `infra/modules/auth/main.tf` |
| D16 | **Texts of earlier specs** change in the same pull request: see T013 | Two of them are not in the spec's list: the "Home, header" row in 014's `sign-up.md`, and the home page in `docs/design/README.md` |

### The states

| State | When | Home page | Inner page |
|-------|------|-----------|------------|
| `none` | No sign-in and no entry | The visitor's | Goes to the sign-in page, as today |
| `checking` | An entry is being asked about | "Loading…" where the buttons stand, and none in the header | "Loading…" |
| `signed-in` | Tokens in this tab | The member's | The page |
| `unreachable` | The check at opening got neither tokens nor a refusal | "Your account could not be loaded.", **Retry**, **Sign in again**; no buttons in the header | The same |
| `expired` | Cognito refused a kept sign-in, at opening or later | The visitor's | "Your sign-in has expired.", **Sign in again** |
| `elsewhere` | The entry of a marked tab is gone or another one | The visitor's, with no message | "You are signed out.", **Sign in again** |

An ordinary sign-in that ends keeps today's way: the API's refusal, then "Your sign-in has expired."

**No flash.** `load()` looks at the entry in the same step in which it reads the tab, before the sign-in object is given to
any page. So the first thing a page can show is already "Loading…", and never the visitor's buttons.

**On the way back from sign-in** (`/auth/callback`) no check starts. If finishing fails, the check starts then, so that the
next page is right.

### Cognito's three answers

| What comes back | How it is recognized | Then |
|---|---|---|
| Tokens | The library returns a user | Compare with the entry again. Same: `signed-in`. Different: drop the tokens, and look at the entry anew |
| A refusal | `ErrorResponse` with `error === 'invalid_grant'` | Remove the entry, only if it is still the one that was asked about. State `expired` |
| **Anything else** | Every other result: a time-out, no connection, 429, 5xx, a page that is not JSON, another `error` such as `invalid_client`, or tokens that the library does not accept | The entry stays. At opening: `unreachable`. Later: D14 |

Anything unknown counts as "could not be loaded", because a wrong "expired" would throw a good sign-in away. AWS documents
`invalid_grant` for a revoked token, not for one that is too old. **If Cognito answers something else after 7 days, the app
would say "could not be loaded" and offer Sign in again, which works.** Try 10 shows it.

### Several tabs, and the other cases

| Case | What happens |
|------|--------------|
| A tab learns of a change | It compares on `storage` (also when everything was cleared), when it is shown again (`visibilitychange`, `pageshow`), at each `accessToken()`, and after each renewal. `accessToken()` gives `null` at once; the rest is cleared just after, not while React draws |
| They differ | Clear the tab's user, mark, and link token, and everything read, as signing out does today. State `elsewhere`. **Nothing is revoked**: the tab that made the change has done it |
| Two tabs renew at once | Harmless: the refresh token does not change (ADR 0031, 9). Within a tab, one renewal is shared, as today |
| Signing out, in any tab | Remove the entry; wait for a renewal that is under way; revoke the tab's token; revoke the entry's token if it was another; clear the tab; go to Cognito's sign-out page. A failure to revoke stops nothing |
| A new sign-in | It first removes the entry and revokes it. Its other tabs show "You are signed out." The new one is ordinary until Yes |
| **Yes** | The same as ticking on Your account |
| Yes, but the browser cannot keep it | The question stays and says so. The sign-in is ordinary |
| Ticking on Your account | Write this tab's token and the mark. If the browser kept another sign-in, revoke that one. If writing fails, the box goes back to empty with "This browser could not keep your sign-in." |
| Clearing on Your account | Remove the entry and the mark. **Not revoked**, because this tab goes on with the same token |
| Connecting Amazon | `signInWithPassword()` passes the tab's present choice as `state`, only if it is kept (D12). The entry it replaces is revoked, and the new one is written at once |
| A support view | Neither the question nor the box shows while `account.session` exists. The banner and the 30 minutes come from the API, as today. A sign-in that is kept stays kept |
| A tab with its own ordinary sign-in beside an entry | It goes on as today, until it signs out, which ends both (FR-019). If its sign-in ends, it goes to the sign-in page as today, and finishing there with no tick replaces the entry (ADR 0031, 6). It does not switch to the entry by itself, which may be another person's |

### Keeping the token private

- **The library's `ErrorResponse` holds the form it sent, with the refresh token in it.** `auth.ts` looks at `error` and drops
  the object. It is never thrown on, logged, given as a `cause`, or left in the query cache. `SignInUnreachableError` carries
  nothing.
- The library's log stays off, as today. Our code writes nothing about a sign-in to the console.
- The token goes only to Cognito's token and revoke addresses, in the request's body. It is never in an address.
- `Auth` gives pages no refresh token: only the state, whether it is kept, and the date.
- Tests use made-up tokens. The end-to-end tests record no trace, picture, or video, as today, and ask the page for yes or
  no, never for the value: a failed comparison would print it in a public log.

## The question after signing in

The change to what pull request 115 released. It removes more than it adds. **`kept.ts`, Cognito's three answers, the tab
rules, and signing out do not change**, and there is no new table, route in the API, library, or AWS resource.

### Where it lives

**A page with its own address, `/signed-in`**, in the new `routes/stay-signed-in.tsx`, inside the present `SignedInPage`. Not
inside `/auth/callback`: the code in that address works once, so a refresh there would say that signing in failed, and the
code would stay in the address while the question waits.

One rule decides what the page does, each time it is drawn:

| Who | What happens |
|-----|--------------|
| Signed in, with an ordinary sign-in | Asked |
| The sign-in is kept, or `account.session` exists | On to `arrivalFor(account)`, replacing this step in the history |
| Signed out, expired, still loading, or an account that cannot be loaded | What `SignedInPage` shows everywhere |

So the cases of FR-029 and FR-030 need no code of their own:

- **Yes** calls `auth.setKept(true)`. The sign-in is then kept, and the rule leads on. If it answers `false`, the message shows
  and both buttons go on working.
- **Not now** goes to `arrivalFor(account)`, also replacing. It stores nothing.
- **A refresh** asks again, because the tab is still signed in. **Back after an answer** cannot meet it: the callback page
  replaces itself with the question, and the question with the next page. **Back on the question** stores nothing.
- **Opened directly** by someone signed out: they sign in, and are then asked as usual.
- **A new tab or the opened app** does not come here: nobody returned from Cognito.

**The callback page gets simpler.** When signing in is finished, it goes to `/account` if this tab is connecting Amazon
(`linkToken()`), and otherwise to `/signed-in`. It no longer reads the account: `SignedInPage` does that, with its own
**Retry**. So if the account cannot be read, the person sees the same message and button as before, but at `/signed-in`.

**Messages later** can be more content in this same page. Nothing is built for them: no empty space, component, or setting.
The rule above would then need a new decision, because people with a kept sign-in go past the page.

**Focus and words**: the design's [The question](../../design/installable-app.md#the-question). The row of buttons is the
present `connect-actions` class.

### What goes away

| Where | Removed |
|-------|---------|
| `auth.ts` | `SignInChoice`, and the choice in `signIn` and `signUp`. `carry` and `askedToKeep` stay for connecting Amazon only (D12) |
| `ui/keep.tsx`, `keep.css` | `SignInAgain`, the sentence for before signing in, and the styles for the orange panel |
| `routes/home.tsx` | The box. The header's **Sign in** and **Sign up** come back, with their style in `home.css` as before pull request 115, but not while a kept sign-in is checked or could not be (FR-031) |
| `signed-in.tsx`, `notes-page.tsx`, `auth-callback.tsx` | The box. Their plain button stays, and calls `signIn('button')` |

### Tests that change

Every check that goes away tests behavior that the owner had removed. Nothing else is loosened.

| File | Test | Change |
|------|------|--------|
| `auth.test.tsx` | "finishes sign-in at /auth/callback, goes to /courses, and can sign out"; "says it is signing out, quietly"; "goes to /account after sign-in when …", the three rows without the connection | Answer **Not now** first. Their other checks stay |
| `auth.test.tsx` | "goes to /account, which says so, when the account cannot be read" | The address is `/signed-in`, and the name says so. The message and **Retry** stay |
| `landing.test.tsx` | "finishes a sign-up that returns from the sign-up page …"; "links to the member's pages …" | Answer **Not now** first |
| `home.test.tsx` | "offers a visitor "Sign up" first …"; "offers a visitor only "Sign in" …" | Back to their text before pull request 115: buttons in the header too |
| `home.test.tsx` | "puts the empty box before the buttons, in the panel"; "has the box before "Sign in" while sign-up is closed"; "works before sign-in is ready, and keeps the choice for every button" | **Removed**: there is no box. One new check says so |
| `home.test.tsx` | The other tests of a kept sign-in | Without the box. While checking and when unreachable, also no button in the header |
| `kept-sign-in.test.tsx` | The helper `signIn(n, ticked)` | It signs in, and then calls `setKept(true)` if it is to be kept |
| `kept-sign-in.test.tsx` | "keeps the tick out of the address" | Kept for the one sign-in that still carries a choice, connecting Amazon |
| `kept-sign-in.test.tsx` | "passes the tick to AWS's sign-up page and back the same way"; "keeps the choice made with "Sign in again""; "gives the notes page's own "Sign in again" the box"; "offers the box above "Try again", and passes it on" | **Removed**: no choice travels. New: **Sign in again** leaves for the sign-in page in each of the states `unreachable`, `expired`, and `elsewhere`, and there is no box by any message |
| `kept-sign-in.test.tsx` | "revokes the kept sign-in it replaces, box …" | One case instead of two: whatever comes later, the old one is removed and revoked, and no entry is there |
| `tests/browser/kept-sign-in.spec.ts` | "the home page offers the box before the buttons" | **Removed**, and replaced by the question by keyboard. The others lose only their lines about the box by a message |
| `tests/e2e/sign-in.ts` | `signIn()`, which `member.spec.ts` uses twice, and `notes.spec.ts` through `openNotes` | It waits for the question and answers it, **Not now** unless told **Yes**, and then waits for the same two places as today |
| `tests/e2e/member.spec.ts` | "a kept sign-in opens a new tab, and signing out ends it" | It answers **Yes** instead of ticking the box, and sees the box ticked on Your account |

**No edit** in the other end-to-end steps: they look for **Sign in** in the panel, where it still stands. `landing.spec.ts` and
`brand.spec.ts` do not sign in.

### Delivery of the change

One pull request. **Marker: none**, and a full release: every end-to-end sign-in meets the question, and those tests run only
there. **High-risk: yes, one review** (VII.8: sign-in code, and removed tests), of these points:

1. No entry is written before **Yes**, or a tick on Your account. The one exception is connecting Amazon, and only if the tab's
   sign-in was kept.
2. A finished sign-in still ends the entry it finds, before the question is answered.
3. `/signed-in` holds nothing in its address, asks nobody with a kept sign-in or in a support view, and cannot send anyone
   around in a circle.
4. `signIn('button')` is only in buttons that a person presses, and the automatic callers are untouched (D13).
5. In `auth.ts`, only the travelling choice is removed. `kept.ts` is untouched.
6. The changed and removed tests are those in the list above, and no others.
7. The words, letter for letter, and the owner's yes to the privacy point.
8. No change to the security policy, `infra/`, `package.json`, or the lock file.

**The merge waited for the owner's yes** to the two changed phrases of the
[privacy point](spec.md#privacy-page), which they gave on 2026-12-28.

**Cost**: USD 0. **Rollback**: revert the commit and release. The site is then as in pull request 115, with its words. An entry
kept by **Yes** goes on working there, because its form is the same.

## Access patterns (part 2)

The four in [the spec](spec.md#access-patterns), all in the browser or at Cognito. AP-3 is the present `GET /api/me`. No table
or index is read in a new way.

## Data model (part 2)

Nothing in the school's data. In the browser: the entry (D8) and the mark (D9). There is no migration: an entry with another
`v` is removed.

## API contract (part 2)

None: no route or field changes. Cognito's `/oauth2/token` and `/oauth2/revoke` are used as today.

## Infra changes (part 2)

None. Already there: refresh tokens of 7 days, no rotation, revoking switched on, and the sign-in address in `connect-src`.
Dev's plan should show no change beyond what every release shows.

## IAM changes (part 2)

None: nothing runs in AWS.

## Observability (part 2)

No new log, metric, or alarm. A renewal goes from the browser to Cognito, so no alarm of ours sees one fail, as today
(ADR 0031). A log of failures from the browser is not added: it would be a new route, and it could carry private details.

## Cost impact (part 2)

| Dimension | Idle | Light load (50 people, each opens the app twice a day) |
|-----------|------|------------|
| Cognito | 0 | USD 0: a renewal has no charge of its own, and 50 active users are far below the 10,000 free ones (ADR 0031) |
| API, Lambda, DynamoDB | 0 | About 0: one `GET /api/me` at each opening, as after each sign-in today |
| CloudFront, S3 | 0 | About 0: a few KB more script |
| **Total added** | **USD 0** | **About USD 0** |

## Scaling limits and failure modes (part 2)

| Case | Handling |
|------|----------|
| Everyone opens the app at the same moment | One renewal each. If Cognito answers 429, the entry stays and the page offers **Retry**. There is no automatic repeat, which would add to the load |
| Cognito is down | Nobody loses a kept sign-in. Tabs that are open work until their access token ends, at most 60 minutes |
| Signing out without a connection | This device forgets the sign-in. A copy made before would work until its 7 days end (ADR 0031) |
| The browser clears its storage | The person signs in again |
| Rotation is switched on later | Tabs would end each other's sign-in. ADR 0031 forbids it, and T009 leaves a comment beside the comparison |
| No Lambda, concurrency, or cold start is involved | |

## Test strategy (part 2)

| What | Where |
|------|-------|
| **An ordinary sign-in is as before** (FR-018, SC-006) | `apps/web/tests/auth.test.tsx`. Its tests of tokens, storage, renewing, and signing out are **not edited**. Those that arrive on a page answer the question first: [the list](#tests-that-change) |
| The entry, Cognito's three answers, the cases of several tabs, the order at sign-out, late answers, blocked and full storage, automatic starts, and the token staying out of the console, the page, the address, and the query cache | New `apps/web/tests/kept-sign-in.test.tsx` |
| The question, the messages, focus, and the box on Your account | `kept-sign-in`, `home`, and `account.test.tsx` |
| The privacy point and date | `apps/web/tests/privacy.test.tsx` |
| Real tabs, no flash while Cognito is slow, 320 px, keyboard, `axe`, and the real security rules | New `tests/browser/kept-sign-in.spec.ts`, with made-up answers for Cognito |
| Real Cognito keeps, refuses after sign-out, and ends the other tab | `tests/e2e/member.spec.ts`, only in the full release |
| Closing the app, 7 days, and a password reset | The owner, T016 |

## Rollback (part 2)

Revert the commit and release. People with a kept sign-in then sign in as before. The old version ignores the entry, which is
useless after its 7 days (ADR 0031). The privacy page would then no longer mention an entry that some browsers still hold for
up to 7 days. If the reason is a leak of tokens, ending the sign-ins at Cognito is the owner's step.

## Project Structure (part 2)

```text
apps/web/src/auth/kept.ts               # new: the entry and the mark
apps/web/src/auth/auth.ts, use-auth.ts  # the states, the check, the comparison
apps/web/src/features/notes/api.ts      # SignInUnreachableError becomes an ApiError
apps/web/src/ui/keep.tsx, keep.css      # the box, on Your account only
apps/web/src/routes/                    # stay-signed-in.tsx (the question); router, signed-in, auth-callback, home, privacy
apps/web/src/features/account/          # account-page, staying-signed-in.tsx (new), account.css
apps/web/src/features/notes/notes-page.tsx   # its own Sign in again
```

No violations to justify.
