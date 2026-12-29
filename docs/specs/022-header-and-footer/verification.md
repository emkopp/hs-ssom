# Verification: Header, Menu and Footer

Built on 2026-12-28 and released to dev on 2026-12-29. Not accepted: the [owner's check on dev](spec.md#the-owners-check-on-dev) is open.

## Proof on the developer's computer (Windows, 2026-12-28)

| Command | Result |
|---------|--------|
| `npm run check` | Passed: formatting, lint, and types |
| `npm test` | 108 files, 4860 tests passed |
| `npm run build` | Passed |
| `npm run test:browser` | 150 tests passed |

The home page (visitor and member), Your account, Privacy, a course week, the text editor, a support view, and both fast
tracks were looked at on the local test site at 320, 390, 820, 1024, and 1280 px wide and at 844 × 390, with the menu open
and closed, in Chromium. No picture was kept.

## Release to dev, 2026-12-29 (T006)

| What | Result |
|------|--------|
| Pull request 117 | Merged without a marker as `7c724623e4006b55cf7d406529d1b32d3b9561d0` |
| Release to dev | Run 52461002348, in full: every job passed |
| Plan | "No changes", so no new resource, log, or alarm |
| End-to-end tests | 9 passed, 1 skipped |

## Success criteria

| | Where it is shown |
|---|---|
| SC-001, footer | `frame.test.tsx`; `header.spec.ts` "the header stays at the top, and the footer is one row" |
| SC-002, header at the top | The same browser test, at 320, 390, 844 × 390, and 1280 |
| SC-003, nothing behind the header | `header.spec.ts`: a chosen chapter, Shift+Tab, the week list, the editor's tools; `irenaeus.spec.ts` |
| SC-004, at most 2 presses | The header is always in sight, so the menu is one press and its link another |
| SC-005, menu | `header.spec.ts` (no movement, each way to close, the focus after); `header.test.tsx` |
| SC-006, links per person | `header.test.tsx` and `header.spec.ts`: five roles, not approved, a support view, a visitor |
| SC-007, accessibility and width | `header.spec.ts`: "axe" with the menu open, 320 px, and text at 200% |

## Cost

USD 0. Nothing under `infra/`, `apps/api/`, `packages/`, `.github/`, or `apps/web/src/auth/` changed, and no library was
added. The one new request is the read of their own account when someone signed in opens an unknown address.

## Present tests that changed

None was removed or skipped.

| Test | Change | Why |
|---|---|---|
| `frame.test.tsx` | The footer test now expects the copyright with the year and only **Privacy**, no group, heading, or button. The title of the link test says "header or footer" | The footer changed |
| `home.test.tsx` | The dark bar is found as "Quick links"; "no member links" now checks for both groups | The landmark's name |
| `landing.test.tsx`, `fast-tracks.test.tsx` | The dark bar is found as "Quick links" | The landmark's name |
| `arrival.test.tsx` | The header's first two links are Home, then Fast Tracks. On the home page **Courses** is found twice | Home is in the menu; the home page now has the links in the header too |
| `fast-tracks.spec.ts` | The dark bar is "Quick links". On the narrow screen the test opens **Menu** to find Fast Tracks, and checks width both ways | The links fold into the menu |
| `kept-sign-in.spec.ts`, `weeks.spec.ts` | The dark bar is "Quick links" | The landmark's name |
| `irenaeus.spec.ts` | "At the top" is measured from the header's lower edge. The low window went from 370 to 434 px high, and a new test covers 370 | The header takes 64 px |

`tests/e2e/member.spec.ts`, `sign-in.ts`, and the other tests that run only on dev were read before the release: they use a 1280 px
window, where the links stand in a row, and need no change. They passed on dev.

## Where the design was changed

- The menu's list is no taller than the window less the header also where the header does not stay. Without this, at 320 px
  with text at 200%, **Sign out** was not seen when the menu opened (FR-014).
- In a very low wide window, such as 1280 × 370, a fast track's chapter bar now gives way to the heading (spec 018's rule).

## Not checked

- What the [design lists](../../design/header-and-footer.md#not-checked-without-a-real-phone): no real phone, Safari,
  installed app, or screen reader was used.
- On the home page, Privacy, and Page not found, someone signed in without "Keep me signed in" sees the visitor's buttons,
  off, on a full load until the settings arrive, as the home page has done since spec 021.
