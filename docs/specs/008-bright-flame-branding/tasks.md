# Tasks: Bright Flame Branding (008) and Courses Cleanup (007)

One list for both specs: one branch (`007-008-courses-and-branding`), one pull request.

**Input**: this folder's spec.md, plan.md, research.md, contracts/pages-and-text.md,
quickstart.md; and [spec 007](../007-courses-cleanup/)'s spec.md, plan.md, research.md,
data-model.md, contracts/pages.md, quickstart.md.

**Labels**: [US1] to [US3] are spec 008's user stories. [007] is all of spec 007, kept as one
task because the owner asked for that.

**Tests**: both plans have a test strategy, so each task includes its tests. A task is done only
when tests, lint, and typecheck are clean (VII.5).

## Rules

- **OWNER** marks tasks only the owner performs. Agents MUST NOT merge, release, apply, or change
  anything in AWS (II.6). Agents commit or push only when the owner asks.
- Page wording and control names come from the two contract files. Do not change them without
  asking.
- Control names, access, API, and stored data do not change (008 FR-012, 007 FR-009).
- The Content Security Policy is not changed, and nothing adds inline styles.
- New styles use tokens from `tokens.css`, not color values.
- Pin new libraries to exact versions.
- The repository and its logs are public: no addresses, IDs, or other private values.

## Phase 1: Setup

- [X] T001 Copy `docs/design/assets/dove-white.svg`, unchanged, to
  `apps/web/src/assets/dove-white.svg` (FR-004)

## Phase 2: Foundational (shared style, before everything else)

- [X] T002 In `apps/web/src/styles/tokens.css`, set the colors of spec.md FR-001: rename
  `--color-ember` and `--color-ember-dark` to `--color-deep-flame` and `--color-deep-flame-dark`,
  add `--color-peach` and `--color-flame-light`, remove `--color-mist` (page background becomes
  white). Add a fully round button radius and a larger card radius; fields keep 8px (FR-003).
  Replace every use of the old names in `base.css`, `ui/page-frame.css`, and
  `features/support/support.css`. Update `apps/web/tests/tokens.test.ts` with the new values, the
  contrast pairs of research.md R2, and the white focus outline on Deep flame and Ink; keep the
  "Flame is never text" test
- [X] T003 In `apps/web/src/styles/base.css`: round buttons, large-cornered cards, heading
  weights 800 and 900 (research.md R4), and one class for dark backgrounds giving a white focus
  outline and inverted buttons (research.md R3). No capitals here: only the home page uses them
- [X] T004 New header and footer in `apps/web/src/ui/page-frame.tsx` and `page-frame.css`
  (contracts/pages-and-text.md "Header" and "Footer"): white header with the Flame line below;
  Ink footer with the school's name and the "School" and "Members" columns, which stack on narrow
  screens. Update `apps/web/tests/frame.test.tsx`, including that each footer link leads to a
  real page, also for a signed-out visitor

**Checkpoint**: every page has the new colors, buttons, header, and footer.

## Phase 3: Spec 007, course editor and PDF reader

**Goal**: a compact Quill editor, and a PDF reader that scrolls inside the page.

**Independent test**: 007 quickstart.md.

- [X] T005 [007] Build all of spec 007 as designed in `docs/specs/007-courses-cleanup/` (plan.md
  "Design" and "Test strategy", research.md R1 to R5, data-model.md, contracts/pages.md):
  - `apps/web/package.json`: add `quill` 2.0.2 exactly; remove the four `@tiptap/*` packages
  - `apps/web/src/features/courses/text.ts`: the two conversions between stored text and Quill,
    with round-trip tests for every row of data-model.md "Conversion between stored text and the
    editor"; results pass `textBodySchema`
  - `text-editor.tsx`: rewrite around `quill/core`, same props, our own toolbar and link box
  - `text-page.tsx`: the confirmation before editing a text with a table
  - `pdf-viewer.tsx` and `pdf-settings.ts`: controls, fixed-height scrolling box, zoom, and
    drawing pages only when near view
  - `courses.css`: styles for both, replacing the `.ProseMirror` rules. Toolbar buttons override
    the round 44px button style so the toolbar is one row on a laptop (007 SC-003)
  - `apps/web/tests/course-text.test.tsx` and `pdf-viewer.test.tsx`: the cases in 007 plan.md
    "Test strategy"; the existing no-inline-style and security policy tests pass

## Phase 4: User Story 1, a bold, warm welcome (P1)

**Goal**: the new home page for visitors and members.

**Independent test**: open the home page signed out, then signed in, on wide and narrow screens.

- [X] T006 [US1] Move the member links from `apps/web/src/routes/signed-in.tsx` into a new
  `apps/web/src/ui/member-links.tsx`, used by the header with no change in behavior; existing
  tests pass
- [X] T007 [US1] Rebuild `apps/web/src/routes/home.tsx` and `apps/web/src/styles/home.css` as in
  contracts/pages-and-text.md "Home page, in order", with Sign in and Sign up in the header for
  visitors, and the browser tab title unchanged. Let `ui/page-frame.tsx` show full-width bands.
  The headline panel and closing band are sections named by their headings (research.md R5).
  Capitals come from CSS on the main headings only. Cards are built so a photo can replace the
  dove panel (FR-010). Update the file's header comment to point to this contract. Rewrite
  `apps/web/tests/home.test.tsx`: order of parts; visitor; member; few permissions; account
  unreadable (Account link only); sign-in unavailable
- [X] T008 [US1] Update `tests/e2e/landing.spec.ts`, `brand.spec.ts`, and `notes.spec.ts` (and
  `sign-in.ts` if it presses these buttons): the home heading is now the headline, and "Sign in"
  and "Sign up" are found inside a named section. In `landing.spec.ts`, check for HTTPS only when
  the site is not on localhost, so T013 can run it

## Phase 5: User Story 2, members work in the same style (P2)

**Goal**: the member pages match, and stay calm to work in.

**Independent test**: use each page as a student, teacher, administrator, and support.

- [X] T009 [US2] Restyle `apps/web/src/features/account/account.css`, `admin/admin.css`,
  `courses/courses.css` (parts T005 did not write), `notes/notes.css`, `support/support.css`
  (banner on Peach with a Deep flame border), and `routes/privacy.css`: new shapes and headings,
  no flame panels, nothing in forced capitals, long titles wrap, no sideways scrolling at 320px.
  Existing page tests pass with the same control names

## Phase 6: User Story 3, signing in matches (P3)

**Goal**: Cognito's sign-in pages use the new colors and button shape.

**Independent test**: after release, open sign in, sign up, and password reset.

- [X] T010 [P] [US3] In `infra/modules/auth/branding/settings.json`, replace the old colors with
  FR-001's, set the page background to white, and set button corners to 22 (research.md R7).
  `npm run infra:check` passes

## Phase 7: Polish and checks

- [X] T011 [P] Rewrite `docs/design/README.md` to describe this style (FR-015), including what the
  sign-in pages cannot show (FR-011)
- [X] T012 Run `npm run check`, `npm test`, `npm run build`, `npm run infra:check`, and a
  read-only `tofu plan` for dev. Expected from this work: only the sign-in page style resource
  changes. Confirm both plans' cost notes are still right ($0 added; no new observability)
- [X] T013 Run `landing.spec.ts` and `brand.spec.ts` against the built site served locally
  (`vite preview`), using a temporary Playwright config in the scratchpad with no global setup,
  so no test user is read; delete it afterwards. Record results of T012 and T013 in
  `docs/specs/008-bright-flame-branding/verification.md`
- [X] T014 **OWNER** Merge the pull request with no skip or fast marker (a full release, so the
  browser tests run) and approve the release
- [X] T015 **OWNER** On dev, do the steps in [quickstart.md](quickstart.md) and
  [007's quickstart](../007-courses-cleanup/quickstart.md), and approve the look (SC-007)

## Dependencies

```text
T001 → T002 → T003 → T004 → T005 → T006 → T007 → T008 → T009 → T011 → T012 → T013 → T014 → T015
                       T010 (any time) ─────────────────────────────────────┘
```

- T005 needs the tokens and buttons of T002 and T003.
- T009 comes after T005 because both edit `courses.css`.
- US3 depends on nothing else.

## Parallel opportunities

Little, as most work shares style files. T010 can run alongside anything; T011 alongside T009.

## Implementation strategy

Do T001 to T013 in order and open one pull request. To see progress early, stop after T004 (new
look everywhere) or T008 (new home page) and run `npm run dev`. Nothing is released until the
whole pull request merges.
