# Tasks: Account and Navigation, Part 1

From the [plan](plan.md) and the [screens](contracts/screens.md), sections "Part 1". Parts 2 and 3 get their own tasks.

One pull request, marker **none**, not high-risk. Nothing is blocked. Paths without a start are under `apps/web/`.

**Who**: `engineer`, `minion`, `senior-engineer`, `product-expert`, **OWNER**.

## Before Anything Changes

- [X] T001 `engineer` **The lasting guard of the fast tracks' bars** (D10; contract, "One Look"). In
  `tests/browser/fast-tracks.spec.ts`, for each block of `.ir-partbar` and of the Didache's `.partbar`, at 390 and 1280 px:
  background, letter color, font, size and weight, padding, left border, width and height, and the small line's color and
  size, for a chosen and an unchosen block. Write the values as the present site gives them. An unchosen block of the
  Didache is transparent on the bar's Ink today: test the color that shows, so that Ink of its own passes too.
  **Check**: passes on the unchanged code. Commit it first
- [X] T002 `engineer` **Pictures before.** A temporary file, `tests/browser/bar-pictures.spec.ts`, **never committed**. It
  takes only the two bars, at 320, 390, 820, and 1280 px: at rest, another block chosen, with counts (Irenaeus: `keepRead`,
  as in `irenaeus.spec.ts`; the Didache likewise), and one block with the mouse over it and one with keyboard focus. Wait
  for `document.fonts.ready`. It writes to the folder in `BAR_PICTURES`, outside the repository. Run `npm run build`, then
  this file, **twice** into two folders.
  **Check**: the two runs are the same byte for byte, so that a later difference means something

## The Shared Style and the Section Bar (story 2)

- [X] T003 `engineer` **One style for a block** (D9; FR-028). `--color-ink-line` in `src/styles/tokens.css`, in place of
  `--ir-divider` and `--road-divider`; new `src/styles/option-bar.css` with `.option-bar .option` from the contract; the
  buttons in `src/features/fast-tracks/irenaeus/irenaeus-page.tsx` and `didache/didache-page.tsx` get `option`, their `nav`
  gets `option-bar`; `irenaeus.css` and `didache.css` lose the copied lines and keep layout, border, and widths. See the plan, risk 1, for what can differ.
  **Check**: T001 passes unchanged; `apps/web/tests/tokens.test.ts` has the new color's pairs if it needs them
- [X] T004 `engineer` **Pictures after.** Build, run the file of T002 into a third folder, compare byte for byte.
  **Check**: no picture differs. If one does, correct the style, not the picture. Write only the result in the pull request
  ("n pictures, 0 differ"), and delete the file and the folders
- [X] T005 `engineer` **The bar** (D6, D7; FR-007, FR-008). New `src/ui/section-bar.tsx`, its styles in `option-bar.css`;
  `section` in `src/ui/page-frame.tsx`, between the support banner and `main`; `section(auth, account)` in
  `src/routes/signed-in.tsx`, called only where the page's own content shows.
  **Check**: new `tests/section-bar.test.tsx`: nothing with fewer than two pages; the present page has `aria-current`, and
  only that one; no bar while loading, on failure, when signing out, or when refused
- [X] T006 `engineer` **Admin** (D8). `src/routes/admin.tsx`: the bar in place of `.admin-links`, which also goes from
  `src/features/admin/admin.css`; the count from `src/features/admin/queue-page.tsx`'s options with `enabled: false`;
  "← People" (`.way-back`) above the name in `src/features/admin/people/person-page.tsx`, also while loading and on failure.
  `/admin` exact, **People** not.
  **Check**: `tests/admin-queue.test.tsx`, `admin-people.test.tsx`, and `admin-classes.test.tsx`: "None waiting", "3
  waiting", "25+ waiting", and nothing when unread or failed; opening **People** first sends no request for the queue;
  "Load more" and approving still work with the bar there; one person's page marks **People**
- [X] T007 `engineer` **Support** (D7; the spec's change of 016). `src/routes/support.tsx`, `architecture.tsx`, and
  `src/features/support/support-page.tsx`: the bar, the heading "View as someone" for those with `support.impersonate`, and
  no Architecture link for them. With `architecture.view` only: no bar, and `/support` as today.
  **Check**: `tests/support.test.tsx` and `architecture.test.tsx` for both kinds of person, and someone with neither

## The Account Button and Panel (story 1)

- [X] T008 `engineer` **The shared behavior** (D1). New `src/ui/use-disclosure.ts` out of `src/ui/site-menu.tsx`. Nothing a
  person sees changes yet. A commit of its own.
  **Check**: `tests/header.test.tsx` and `tests/browser/header.spec.ts` at the root pass with no change to either
- [X] T009 `engineer` **Initials** (D3; FR-002). New `src/ui/initials.ts` with `Intl.Segmenter`.
  **Check**: new `tests/initials.test.ts`: two, one, and four words; spaces at the ends and double; small letters; an accent
  made of two characters; a letter outside the basic range; an emoji as one; empty and missing
- [X] T010 `engineer` **Button and panel** (D2, D3; FR-001, FR-003, FR-004, FR-006). New `src/ui/account-button.tsx` and
  `src/routes/header-end.tsx`, the second used by `src/routes/signed-in.tsx` and `public-header.tsx`; the styles in
  `src/ui/page-frame.css`. No button for visitors, or while signing out, checking, or after the sign-in ended.
  **Check**: new `tests/account-button.test.tsx`: the words and the spoken name for a name, no name, loading, failure, a
  person viewed, and a role viewed; never `session.name`; ring on `/account`; **Sign out** calls `auth.signOut` once
- [X] T011 `engineer` **What moves** (D4, D5; FR-001, FR-005). `src/ui/member-links.tsx`, `src/ui/site-menu.tsx`, and
  `src/routes/home.tsx`: **Account** and **Sign out** leave the row and **Menu**; "Quick links" keeps **Account**;
  **Support** leads to `/support/architecture` for `architecture.view` only; no **Menu** without a page besides Home;
  `.site-menu-end` and its rules go.
  **Check**: `tests/header.test.tsx` has the new table for each of the 5 roles, someone waiting, and each support view;
  `tests/home.test.tsx` has "Quick links" as now
- [X] T012 `engineer` **The tests that name what moved** (plan, risk 4). Web: `home`, `arrival`, `fast-tracks`, `auth`,
  `connect`, `courses`, `teach`, `account`. Root `tests/browser/`: `header`, `weeks`, `kept-sign-in`, `install`. Root
  `tests/e2e/`: `member`, `notes`. Change only the ones that fail or look in the old place. One helper for each level opens
  the panel. **Remove or loosen no check.** If one cannot stay, stop and say so.
  **Check**: all web and browser tests pass; the end-to-end ones pass the type check, and run in T016
- [X] T013 `engineer` **In a real browser** (FR-005, FR-007, FR-027; SC-001 to SC-004, SC-013). Root
  `tests/browser/header.spec.ts`, and new `tests/browser/section-bar.spec.ts`:
  - each row of the contract's "How It Works", with the focus after it; **Menu** and the panel in both orders
  - opening the panel does not move a scrolled page and sends no request
  - button and bar for each role, someone waiting, and a view as a role, with **Sign out** pressed in that view
  - Admin's three pages from each other at 320, 390, and 1280 px
  - nothing cut off or scrolling sideways at 320 px, at 200% text, and at 740 × 360 with both buttons in sight
  - `seriousAccessibilityFaults` is empty with the panel closed and open, and on a page with a bar, at 320 and 1280 px

  The test server calls everyone "Test Person" and knows no support view. For no name, a long name, and a view, answer
  `/api/me` in the test (`page.route`). When the window changes size, wait for the menu's `data-open`, as the present
  test does.
  **Check**: they pass three times in a row

## Documents, Release, and Acceptance

- [X] T014 `engineer` **The brand style** (FR-028). `docs/design/README.md`: the button, the panel, the section bar, and
  `--color-ink-line`. `docs/design/header-and-footer.md`: the table "What the header holds", "The menu" with its code and
  its row for **Sign out**, "Styles", and where **Account** is found; link to the screens contract, do not copy it.
  **Check**: no sentence in either still puts **Account** or **Sign out** in the row or **Menu**
- [ ] T015 `engineer` **The pull request.** Everything of part 1, with the spec's documents. The description has the marker
  (none) and its reason, "not high-risk" and its condition, the result of T004, and a list of every changed old test with
  what it still proves. No private details.
  **Check**: `gate` passes
- [ ] T016 `senior-engineer` **Merge and release to dev**, with the `merge-and-release` skill, without a marker. A review
  only if T015 lists a check that was removed or loosened.
  **Check**: the plan on dev says **No changes** (this is also the cost check: USD 0); the smoke and end-to-end tests pass
- [ ] T017 **OWNER** The checks 1 and 2 of the spec, on dev. The release to production waits for all three parts
- [ ] T018 `product-expert` Accepts part 1 against FR-001 to FR-008, FR-027, and FR-028 in `verification.md`. The whole spec
  is accepted once, after part 3

## Order

T001, T002, T003, T004 in this order: the pictures before are lost once T003 is built. Then T005, T006, T007, and
T008 to T011. T009 can be done at any time. T012 and T013 come after T011, T014 any time after it. One engineer does T001 to
T015: the tasks share `signed-in.tsx`, `page-frame.tsx`, and `page-frame.css`, so two at once would be in each other's way.
