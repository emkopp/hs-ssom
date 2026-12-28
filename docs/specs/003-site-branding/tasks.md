---
description: "Task list for school branding"
---

# Tasks: School Branding

**Input**: Design documents in `docs/specs/003-site-branding/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/brand.md](contracts/brand.md),
[contracts/home-page.md](contracts/home-page.md), [quickstart.md](quickstart.md),
[ADR 0018](../../adr/0018-site-styling.md), the
[brand style](../../design/README.md), and the
[constitution](../../../.specify/memory/constitution.md)

**Tests**: Required by the constitution (VII). Write each test first and see it fail.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Agents may prepare instructions and check
  results with read-only access, but MUST NOT perform them (II.6). Never mark one done
  without the owner's confirmation. Stop and ask when a task is blocked by one.
- Agents MUST NOT apply, destroy, change AWS or OpenTofu state, or start or approve a
  release. Agents commit or push only when the owner asks.
- A task is done only when its tests, lint, and typecheck are clean, `tofu validate` and
  `tofu plan` are clean for infrastructure it touches, and the cost note is current
  (VII.5). If a real plan is not yet possible, finish the work, leave the box unchecked, and
  note "awaiting plan" in `verification.md`.
- A test task stays unchecked until the matching code makes it pass.
- The home page text is approved. Do not change or add to it without asking the owner.
- The Content Security Policy in `infra/modules/web/main.tf` MUST NOT change (FR-018). No
  `style` attributes, inline styles, `data:` files, or files from other addresses.
- This is a public repository and its logs are public. Never write emails, account IDs,
  ARNs, the assigned address, credentials, state, or plan files into it. Browser tests MUST
  NOT print note text, page content, or addresses.
- Record checks and owner confirmations in `docs/specs/003-site-branding/verification.md`. U1–U4
  are the [unproven items](plan.md#unproven-items). If a check fails, follow its fallback;
  ask before changing the design (VIII.6).
- Run `npm test` from PowerShell. Explain non-obvious conventions briefly (VIII.7).

## Format: `- [ ] ID [P?] [Story?] Description with file path`

**[P]** means it can run alongside neighboring [P] tasks.

## Releases

| Pull request | Tasks | Release |
|--------------|-------|---------|
| A: brand and home page | T001–T017 | Owner approves |
| B: notes page | T018–T022 | Owner approves |
| C: the rest and sign-in pages | T023–T032 | Owner approves |
| Close-out | T033–T036 | Documents only |

A and B are released together in pull request #22 (owner, 2026-12-05), so T016 and T021 are
one merge and release.

---

## Phase 1: Setup

- [X] T001 Create `docs/specs/003-site-branding/verification.md` with sections for U1–U4, SC-001–SC-008, owner confirmations, and cost checks
- [X] T002 Add `@fontsource-variable/montserrat` 5.3.0 and `@fontsource-variable/source-sans-3` 5.3.1 to `apps/web/package.json`, and `@axe-core/playwright` 4.14.1 to the root `package.json`, pinned exactly; update `package-lock.json` under the 7-day rule of ADR 0009 ([research R2, R6](research.md#r2-fonts))
- [X] T003 [P] Copy `logo-full.svg` and `dove.svg` from `docs/design/wip/assets/` to `apps/web/src/assets/`, `favicon.svg` to `apps/web/public/favicon.svg`, and each font package's license file to `apps/web/public/licenses/`, unchanged (FR-003, FR-019)

---

## Phase 2: Foundational (shared style and page frame)

**Purpose**: What every story uses: tokens, fonts, the page frame, tab titles, and a build
and publish step that handle the new files. Blocks all stories.

### Tests

- [X] T004 [P] Write failing tests in `apps/web/tests/tokens.test.ts`: `apps/web/src/styles/tokens.css` defines the draft's colors; every text and background pair the draft uses meets WCAG 2.2 AA contrast; Flame is not used as a text color in any file under `apps/web/src/` (FR-004, FR-016)
- [X] T005 [P] Write failing tests in `scripts/tests/delivery.test.ts` ("web publishing"): `svg` uploads as `image/svg+xml` and `woff2` as `font/woff2`, license files get a text type, and hashed and unhashed files keep the existing caching rules
- [X] T006 [P] Write failing tests in `apps/web/tests/build.test.ts`: `apps/web/vite.config.ts` sets `build.assetsInlineLimit` to 0, and no file under `apps/web/src/` or `apps/web/index.html` has a `style` attribute, a `data:` address, or an `http` address for a style, font, or image (FR-007, FR-018)
- [X] T007 [P] Write failing tests in `apps/web/tests/frame.test.tsx` for the [page frame and pages table](contracts/brand.md#page-frame): on every route, a header whose name links home, a decorative dove (empty `alt`), the narrow-screen name "HS-SSOM", a main area with exactly one `h1`, a footer with the school's name, and the browser tab title for that route

### Implementation

- [X] T008 Create `apps/web/src/styles/tokens.css` from `docs/design/wip/tokens.css`, and `apps/web/src/styles/base.css` with the two fonts (shown with a fallback until loaded), type sizes, 720 px column, buttons, links, fields, cards, 3 px focus outline, minimum target heights, and wrapping of long words; import both from `apps/web/src/main.tsx` (FR-001, FR-005, FR-016, FR-017)
- [X] T009 Set `build.assetsInlineLimit: 0` in `apps/web/vite.config.ts`, and add the new file types in `scripts/publish-web.ts`
- [X] T010 Create the page frame in `apps/web/src/ui/page-frame.tsx` (with `page-frame.css`; each page supplies its title and one optional header action) and the tab-title helper in `apps/web/src/ui/use-page-title.ts`; use them in every route under `apps/web/src/routes/`, moving the header out of `root.tsx` and keeping the "Sign-in is not available right now." notice; set the title and `favicon.svg` link in `apps/web/index.html` (FR-002, [research R7](research.md#r7-layout))

**Checkpoint**: every page has the shared style and frame; behavior is unchanged.

---

## Phase 3: User Story 1 - A visitor recognizes the school and knows what to do (Priority: P1) 🎯 MVP

**Goal**: A calm school home page with the name, logo, approved text, and clear sign-in.

**Independent Test**: Open the home page signed out, on a desktop and a phone: name, logo,
purpose, both actions, the note, three sections, footer, and no sideways scrolling.

### Tests

- [X] T011 [P] [US1] Write failing tests in `apps/web/tests/home.test.tsx` against [contracts/home-page.md](contracts/home-page.md), word for word: title, purpose line, full logo, the three headed sections in order; signed out, "Sign in" as the only main action, "Sign up" second, and the note; signed in, "Your notes" as the main action; with sign-in unavailable, the content still shows with the notice (FR-005, FR-008–FR-010)
- [X] T012 [P] [US1] Change the home heading expected in `apps/web/tests/shell.test.tsx`, `apps/web/tests/landing.test.tsx`, and `tests/e2e/landing.spec.ts` to "Holy Spirit Supernatural School of Ministry"
- [X] T013 [P] [US1] Write the release brand checks in `tests/e2e/brand.spec.ts`, signed out, on `/` and an unknown address: an axe scan with no serious or critical finding; no sideways scrolling at 320 px; on the home page, at most 500 KB transferred on a first visit and first text within 2 seconds; every request goes to the site's own address. Failures report only rule names, counts, and sizes (SC-002–SC-005, [research R6](research.md#r6-accessibility-checks))

### Implementation

- [X] T014 [US1] Build the home page in `apps/web/src/routes/home.tsx` with `apps/web/src/styles/home.css`: approved text, full logo beside the title and below it on narrow screens, actions by sign-in state, and the existing sign-in behavior (FR-008, FR-009, FR-014, FR-015)
- [X] T015 [US1] Run `npm run check`, `npm test`, `npm run build`, and `npm run infra:check`; confirm in `apps/web/dist/` that fonts, images, and licenses are separate files; view the home page with `npm run dev` at wide and 320 px widths; record results and the first-visit size in `docs/specs/003-site-branding/verification.md`

### Release

- [X] T016 [US1] **OWNER** Merge pull request A and approve its release; its browser tests, including the brand checks, pass
- [X] T017 [US1] **OWNER** Perform [quickstart step 1](quickstart.md#step-1-home-page-after-change-a); an agent records the answers in `docs/specs/003-site-branding/verification.md` (SC-001, SC-003)

**Checkpoint**: the site presents the school. This is a usable stopping point.

---

## Phase 4: User Story 2 - A member uses their notes in the same style (Priority: P2)

**Goal**: The notes page looks like part of the school's site, with every state written out.

**Independent Test**: Sign in, then add, list, and delete notes, and provoke the loading,
empty, and failure states.

### Tests

- [X] T018 [P] [US2] Add failing tests to `apps/web/tests/notes.test.tsx`, `apps/web/tests/notes-delete.test.tsx`, and `apps/web/tests/auth.test.tsx`: "Other students cannot see your notes." under the title; "Sign out" in the header when signed in; every state and its wording in the "Screens" table of `docs/design/wip/README.md`; the [unchanged names](contracts/brand.md#names-that-must-not-change); each note still a list item, newest first, with its date and "Delete" (FR-011, FR-014, FR-015)
- [X] T019 [P] [US2] Add to `tests/e2e/notes.spec.ts` an axe scan and a 320 px width check of the signed-in notes page, reporting only rule names (SC-002, SC-003)

### Implementation

- [X] T020 [US2] Restyle the notes page in `apps/web/src/features/notes/notes-page.tsx`, `add-note-form.tsx`, and `notes.css`, and move "Sign out" into the header in `apps/web/src/routes/notes.tsx`, with no change to requests or data (FR-011, FR-014, FR-016); then run `npm run check`, `npm test`, and `npm run build`, and record results in `docs/specs/003-site-branding/verification.md`

### Release

- [X] T021 [US2] **OWNER** Merge pull request B and approve its release; the sign-in, add, refresh, delete, and sign-out journey passes (SC-006)
- [X] T022 [US2] **OWNER** Perform [quickstart step 2](quickstart.md#step-2-notes-after-change-b), including that earlier notes are still there; an agent records it in `docs/specs/003-site-branding/verification.md`

**Checkpoint**: home and notes pages are branded.

---

## Phase 5: User Story 3 - The rest of the site matches (Priority: P3)

**Goal**: Sign-in pages, unknown addresses, and waiting and failure screens match.

**Independent Test**: Go through sign-in and password reset, and open an address that does
not exist.

### Tests

- [X] T023 [P] [US3] Add failing tests to `apps/web/tests/shell.test.tsx` and `apps/web/tests/auth.test.tsx`: not-found, "Signing in", "Sign-in did not finish.", loading, signing-out, and sign-in-failed screens keep the frame, have one `h1`, say their state in words, and offer the way forward where there is one (FR-012)
- [X] T024 [P] [US3] Write failing tests in `scripts/tests/sign-in-style.test.ts`: the settings in `infra/modules/auth/branding/settings.json` match the [sign-in page settings](contracts/brand.md#sign-in-page-settings); their colors equal those in `apps/web/src/styles/tokens.css` (as `rrggbbaa`); the logo and favicon beside them equal the web app's copies, ignoring line endings, and are under 1 MB (FR-003, FR-013)

### Implementation

- [X] T025 [US3] Style the screens in `apps/web/src/routes/not-found.tsx`, `auth-callback.tsx`, `auth-status.tsx`, and `notes.tsx` using the page frame, with shared rules in `apps/web/src/styles/base.css` (FR-012)
- [X] T026 [US3] Add `infra/modules/auth/branding/` with `settings.json`, `logo-full.svg`, and `favicon.svg`, and in `infra/modules/auth/main.tf` replace `use_cognito_provided_values` in `aws_cognito_managed_login_branding.web` with `settings` and `asset` blocks; update the comment. Take setting names from the dev pool's current style, read with `aws cognito-idp describe-managed-login-branding-by-client --return-merged-resources` (read-only) ([research R5](research.md#r5-sign-in-pages))
- [X] T027 [US3] Run `npm run check`, `npm test`, `npm run build`, and `npm run infra:check`, then a read-only dev plan: the sign-in style changes in place, nothing is replaced or destroyed, and no new permission is evident (U1, U3). If it would be replaced, stop and ask. Record the result, without private values, in `docs/specs/003-site-branding/verification.md`
- [X] T028 [P] [US3] Move `docs/design/wip/` to `docs/design/` with `git mv`; rewrite `docs/design/README.md` as the settled style, naming `apps/web/src/styles/tokens.css` as the source of values, recording what the sign-in pages cannot show (fonts, wording) and that the logo is a reconstruction; fix links in `docs/specs/003-site-branding/` (FR-020)

### Release

- [X] T029 [US3] **OWNER** Merge pull request C and approve its release; the release's browser tests still sign in (U3, U4)
- [X] T030 [US3] After release C, run a read-only dev plan and confirm the sign-in style shows no further change; record U2 in `docs/specs/003-site-branding/verification.md`
- [X] T031 [US3] **OWNER** Perform [quickstart step 3](quickstart.md#step-3-sign-in-pages-and-the-rest-after-change-c): sign-in, sign-up, and password pages, an unknown address, and approval of the look (U4, SC-007)
- [X] T032 [US3] Record the owner's answers and U1–U4 outcomes in `docs/specs/003-site-branding/verification.md`

**Checkpoint**: the whole site matches.

---

## Phase 6: Polish and Cross-Cutting

- [X] T033 [P] Update `README.md` briefly: the site's name and a link to `docs/design/README.md` (VIII.8)
- [ ] T034 [P] Observability check: with read-only access, confirm the `landing` and `auth-pages` alarms are not in alarm after release C, and record it in `docs/specs/003-site-branding/verification.md` (V.4)
- [ ] T035 **OWNER** After billing data has caught up, check the month's cost before credits (SC-008); an agent records the result and updates the cost note in `docs/specs/003-site-branding/verification.md`
- [X] T036 Final checks: search the tracked changes for private values and confirm no local-only file is included; mark SC-001–SC-008 in `docs/specs/003-site-branding/verification.md`; set the status in `docs/specs/003-site-branding/spec.md`

---

## Dependencies

```text
Setup (T001–T003)
  └─ Foundational (T004–T010)
       └─ US1 (T011–T017)  release A
            └─ US2 (T018–T022)  release B
                 └─ US3 (T023–T032)  release C
                      └─ Polish (T033–T036)
```

- The stories only need the foundation to be built, but are released in order: B and C
  share `routes/notes.tsx` and the test files, and each release is approved on its own.
- Within a phase, tests come before the code that makes them pass.
- T015 follows T011–T014. T026 follows T024.
- T028 moves the draft folder, so it comes after T008 and T018, which read from
  `docs/design/wip/`.
- T030 and T031 follow T029. T035 follows release C by at least a day.

## Parallel examples

- **Setup**: T003 alongside T002.
- **Foundational**: T004, T005, T006, T007 (four separate test files).
- **US1**: T011, T012, T013.
- **US2**: T018, T019.
- **US3**: T023, T024; T028 alongside T025.

## Implementation strategy

- **MVP**: Setup, Foundational, and US1 (release A): the site carries the school's name and
  brand and has its home page.
- **Then** B for the notes page, and C for sign-in pages and the remaining screens. Each
  release leaves a working site.
- Until C, the sign-in pages keep Cognito's default look, and the notes and error screens
  have the shared frame and base style but not their final layout.
- **Rollback**: revert the pull request and approve the release
  ([plan](plan.md#rollback)).
