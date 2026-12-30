# Implementation Plan: Account and Navigation, Part 1

**Branch**: `023-account-and-navigation` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md) | **Tasks**: [tasks.md](tasks.md)

**Contract**: [the screens](contracts/screens.md), every section named "Part 1"

## Summary

Two things on every page they belong to: a round account button with a panel, and one bar of pages in Admin and in Support.
Only the web app changes. Nothing new is asked of the service, kept, or sent.

**This plan is for part 1 only.** Part 2 (picture and links) and part 3 (completions) are later work, each with its own plan.

The owner approved building and releasing part 1 to dev on 2026-12-30, with no review of the navigation. All three parts go
to production together, when the owner releases them. Sign-up is open there, so a fix may have to go out sooner and would
carry whatever is merged: `main` must be fit for production after this part alone.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19, TanStack Router and Query | **Dependencies**: existing only

**Storage**: none | **Testing**: Vitest, Playwright without AWS; Playwright on dev in a full release

**Constraints**: styles in CSS files only (the security headers forbid inline styles); from 320 px; WCAG 2.2 AA; the fast
tracks look and work exactly as now

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: USD 0 |
| II Infrastructure | Pass: no change under `infra/` |
| III, IV | Pass: no new service, table, index, or access pattern |
| V, VI | Pass: no handler or permission changes. The page only chooses what to show; the API decides access |
| VII | Pass: tested at each level it touches. **Not high-risk** (VII.8), see [Delivery](#delivery) |
| VIII.5 | Pass: no decision record is needed |
| IX.6 | Pass: production is in the spec, and the owner releases it |

**The architect is not needed.** There is no new service, resource type, or element. Re-checked after design: same result.

## Decisions

| # | Decision | Why, and what was not chosen |
|---|----------|------------------------------|
| D1 | One hook, `ui/use-disclosure.ts`, taken out of `site-menu.tsx`: open at this address only, Escape, press outside, focus leaving, focus back to the button. Each user of it has its own element, button, and state | The contract asks for it. **Menu** and the panel then close each other by the rules that exist (press outside, focus leaving), and nothing has to know of both. The menu's rule for a wider window stays in `site-menu.tsx`, because the round button never hides |
| D2 | One component, `routes/header-end.tsx`, holds `useMe`, `useStaffRule`, `SiteMenu`, and the account button. `public-header.tsx` and `signed-in.tsx` both give it `auth` and `onSignOut` | Today the two places each build the menu. With the button twice as well, they could differ. The same query key means no second request |
| D3 | `ui/account-button.tsx` gets plain values (name, session, `onSignOut`). `initialsOf(name)` is a function of its own in `ui/initials.ts` | The rule of FR-002 can then be tested as a table of names. With `session.role` set, the name is not used at all, whatever the account holds |
| D4 | `MemberLinks` loses **Account**. The home page's bar gives it in its place through a property (`withAccount`), in the present order | The contract keeps "Quick links" as it is. One list stays the source of both |
| D5 | One small function, `sitePages(abilities)`, says which links there are. `MemberLinks` draws them, and `SiteMenu` shows nothing when there are none | "At least one page besides Home" must not be a second copy of the rules. While the account loads, no **Menu** shows; the round button is there from the start and does not move |
| D6 | `PageFrame` gets `section` (a node between the support banner and `main`). `SignedInPage` gets `section(auth, account)` and calls it only where it shows the page's own content | So loading, refused sign-in, signing out, and failure have no bar, without a rule in each route. The route returns nothing for someone who may not see the section |
| D7 | `SectionBar` gets a name and pages (`to`, `title`, `line`, `exact`, `count`), and draws nothing for fewer than two | It knows nothing of roles. Admin's and Support's lists stand in their routes, and part 2 can add the account's |
| D8 | The count is `useInfiniteQuery` with the queue page's own options and `enabled: false`, both from one exported function. A failed read shows nothing | It watches what is kept and never asks. The same options, not a plain `useQuery` on that key, because a second kind of query on one key can break the page's own "Load more" |
| D9 | `.option-bar .option` and the section bar's styles go in `styles/option-bar.css`, loaded with the site's shared styles. The fast tracks keep only layout, border, and width in their own files | The fast tracks' styles load later and on demand, so the shared rule must win by its weight, not its place. See risk 1 |
| D10 | The fast tracks are guarded twice: pictures before and after, compared byte for byte, once; and a lasting browser test of each block's computed style and size | The pictures prove "exactly as now" and are thrown away. The test stays. Not chosen: pictures kept in the repository, because they differ between computers |

## 1. Access Patterns

One, as today: AP-1, a person reads their own account (`GET /api/me`). The bar's count reads only what the page already
keeps. No new read or write.

## 2. Data Model

No change. The page uses `name`, `abilities`, and `session` of the account as they are.

## 3. API Contract

No change to any route, request, or answer.

## 4. Infra Changes

None. The plan on dev must say **No changes**. A line about `estimated_number_of_users` under "Changed outside OpenTofu" is
harmless. Anything else stops the release.

## 5. IAM Changes

None.

## 6. Observability

No new metric, log, or alarm: no code that runs in AWS changes. The present alarms and the smoke test cover the release.

## 7. Cost Impact

USD 0 a month in both environments. No new request (SC-004), and a few kilobytes more of page files.

## 8. Scaling Limits and Failure Modes

Nothing here grows with the number of people. What can go wrong in the page:

| What fails | What a person sees |
|---|---|
| The account cannot be read | The round button with the plain sign, and **Your account** and **Sign out** in the panel. No **Menu**, no bar |
| The queue cannot be read | The bar without a count. Never "None waiting" |
| The name is very long, or in another script | It wraps in the panel. The first characters are as people see them |

Risks while building:

1. **The fast tracks change by accident.** The rules that compete with the shared one are `button`, `.on-dark button`, and
   their `:hover` in `base.css`; the contract's `.irenaeus button` and `.didache button` do not exist. Three things to
   watch: `.on-dark button:hover` weighs more and must keep its underline there; the shared `min-width: 0` is new for both
   bars, so they set `min-width: auto` if a width changes; and Didache's unchosen block has no background of its own today
   (the bar's Ink shows through), which looks the same. Hence D10, with hover and focus in the pictures.
2. **Sign out becomes harder to find or stops working somewhere.** It is tested from a member page, a public page, a support
   view, and with an account that cannot be read.
3. **A support view shows the wrong person.** `session.name` can be an email address, and a role view has no person. The
   button and panel use `session.role` to choose the plain sign, and never read `session.name`.
4. **A test is loosened while it is moved.** Each check that names **Account** or **Sign out** keeps what it proves, and
   first opens the panel.

## 9. Test Strategy

| Level | What it proves |
|---|---|
| Web (Vitest) | Initials (FR-002); the panel's words for a person, no name, loading, failure, person view, role view (FR-003, FR-004); which roles get which links, **Menu**, and bar (FR-001, FR-008); the present page marked; the count's four cases; no request for the queue from **People** (FR-006); where **Support** leads |
| Browser, no AWS | Each way to close and where the focus is; **Menu** and the panel never both open; the page not moving; 320 px, 200% text, a phone on its side; the automatic accessibility check with the panel open and closed (FR-027, SC-013); every Admin page one press from every other at 320, 390, and 1280 px (SC-003); the fast tracks' bars (D10) |
| On dev | The present `member` and `notes` tests, which find Your account and **Sign out** in their new place |

Contract and integration tests: nothing they cover changes.

## 10. Rollback

Revert the pull request and release, or release the commit before it. There is no data, setting, or infrastructure to undo.
A page that is open during the release keeps working, because the service does not change.

## Delivery

One pull request. Its commits can be read one by one: the guard for the fast tracks, the shared style, the section bar, the
account button, the words in the design documents.

- **Marker: none**, so the full release runs. The tests on dev name **Account** and **Sign out** and run only then, and
  production takes only a version with a full run on dev.
- **Not high-risk**, so no review: no `infra/`, workflow, script for AWS, permission check, or stored data changes, and
  `auth.signOut` stays as it is. **This holds only if no check is removed or loosened.** A check that moves with **Account**
  or **Sign out** must prove at least what it proved. If one has to go, the pull request says so and gets one review.
- **The owner has nothing to do** before the release. Afterwards they make their checks 1 and 2 on dev.
