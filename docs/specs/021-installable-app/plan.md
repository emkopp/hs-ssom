# Implementation Plan: Installable App, Part 1 (Installing)

**Branch**: `021-installable-app` | **Date**: 2026-12-28 | **Spec**: [spec.md](spec.md) | **Design**:
[installable-app.md](../../design/installable-app.md)

**Scope**: Stories 1 and 2 only: FR-001 to FR-010, FR-025 for the note and buttons, and FR-027. The owner approved part 1
for **dev** on 2026-12-28. Part 2 is not planned here: it waits for the owner's try on phones. [ADR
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
