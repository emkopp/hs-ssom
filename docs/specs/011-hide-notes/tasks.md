---
description: "Task list for Hide Notes"
---

# Tasks: Hide Notes

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[contracts/pages-and-access.md](contracts/pages-and-access.md), [quickstart.md](quickstart.md), and the
[constitution](../../../.specify/memory/constitution.md)

**Grouping**: one pull request. Run it in one pass: `/speckit-implement T001-T010`.

**Tests**: Required by the constitution (VII). Write them first and see them fail.

**Labels**: `[P]` can be done at the same time as its neighbors (different files). `[US1]` and `[US2]`
name the story in spec.md.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Never mark one done without the owner's word.
- Agents MUST NOT apply, destroy, start or approve a release, or change AWS or OpenTofu state (II.6).
  Agents commit or push only when the owner asks, and never merge.
- A task is done only when tests, lint, and typecheck are clean, `tofu validate` and `tofu plan` are
  clean for infrastructure it touches, and the cost note is current (VII.5). If a real plan is not yet
  possible, leave it unchecked and note "awaiting plan". One allowance: between T002 and T007, tests may
  fail only because notes are now hidden.
- The repository and its logs are public: no account IDs, ARNs, full bucket names, addresses, or real
  names in code, tests, documents, or output.
- Page wording comes from the "Wording" table of spec.md. Do not change it without asking.
- Delete nothing that makes notes work, and no saved note (FR-006, FR-007). Do not weaken a notes test to
  make it pass: run it with notes shown.
- Change no infrastructure, permission, or library. If one seems needed, stop and ask.

## Phase 1: Setup

None. The project, its tools, and its tests are in place.

## Phase 2: Foundational (both stories need these)

- [X] T001 Tests first, in `apps/api/tests/unit/access.test.ts`: with notes hidden, every role has its
  row without `notes.own` and nothing else changes (FR-010); with notes shown, every role has exactly the
  row it has today. Switch by replacing `packages/shared/src/notes-shown.ts` (research.md R2)
- [X] T002 Build the switch: `NOTES_SHOWN = false` in `packages/shared/src/notes-shown.ts` (new), with a
  comment on how to show notes again; `abilitiesOf` in `packages/shared/src/access.ts` leaves out
  `notes.own` while it is `false`, and the table of roles keeps it; export it from
  `packages/shared/src/index.ts`

**Checkpoint**: T001 passes.

## Phase 3: User Story 1, use the site without notes (P1)

**Goal**: people arrive at Courses or their account page, and nothing offers or accepts notes.

**Independent test**: sign in as each role. Notes appear nowhere but in the privacy page's statement.

- [X] T003 [P] [US1] Service tests. In `apps/api/tests/contract/access-matrix.test.ts`, with notes hidden,
  every role and status gets the answer in the contract's "Access" table from each notes route, and the
  store is not touched (SC-002). In `apps/api/tests/contract/me.test.ts`, the abilities no longer list
  `notes.own`. No service code changes
- [X] T004 [US1] Web tests first, in `apps/web/tests/`: every row of the contract's "Arriving" table, with
  no request for notes and no "Your notes" on the way, in `arrival.test.tsx` (new) and `auth.test.tsx`; no
  link to notes for any role, a visitor, or a support view (SC-001) in `account.test.tsx`,
  `home.test.tsx`, and `support.test.tsx`; the approved words in `home.test.tsx` and `privacy.test.tsx`.
  Tests that open `/notes` only as an example of a page that needs signing in use `/account` instead
- [X] T005 [US1] Build the pages in `apps/web/src/routes/`: `arrival.tsx` (new) with `arrivalFor` and the
  page for old links; `auth-callback.tsx`; `/notes` in `router.tsx`; the approved words in `home.tsx` and
  `privacy.tsx`, with the privacy date set to the pull request's date. Update the sources of the words:
  `docs/specs/003-site-branding/contracts/home-page.md` and
  `docs/specs/006-amazon-sign-in/contracts/pages-and-text.md`
- [X] T006 [US1] Browser and after-release tests. In `tests/browser/weeks.spec.ts`: no notes link for a
  student or a teacher, `/notes` leads to Courses, and a student reaches this week's page in one press
  after signing in (SC-003). In `tests/e2e/`: `sign-in.ts` arrives at the account page; `member.spec.ts`
  (new) as plan.md "Test strategy" says, keeping the accessibility and narrow-screen checks that
  `notes.spec.ts` makes today; `notes.spec.ts` opens `/notes` itself and is skipped while `NOTES_SHOWN` is
  `false` (FR-009, FR-011)

**Checkpoint**: Story 1 works on a computer, and the `landing` check's tests pass unchanged (FR-011).

## Phase 4: User Story 2, bring notes back later (P2)

**Goal**: one changed line shows notes again, with every saved note as it was.

**Independent test**: the steps under "The switch works both ways" in quickstart.md.

- [X] T007 [US2] Keep the notes tests running with notes shown (FR-009): `notes.test.ts`,
  `notes-delete.test.ts`, and `support.test.ts` in `apps/api/tests/contract/`; `access-check.test.ts`,
  `support-session.test.ts`, `notes-metrics.test.ts`, and `notes-delete-metrics.test.ts` in
  `apps/api/tests/unit/`; `notes.test.tsx` and `notes-delete.test.tsx` in `apps/web/tests/`; and any other
  that fails only because notes are hidden. Add to `apps/api/tests/integration/notes.test.ts`: a note
  saved while shown is the same after list, add, and delete are refused while hidden, and is listed when
  shown again (SC-004)
- [X] T008 [P] [US2] Documents: "Showing notes again" in `docs/operations.md`, with the line to change, the
  release, the tests that start again by themselves, and the two separate decisions of FR-008; what
  changed in `README.md`, the notes section of `docs/design/README.md`, and the `notes.own` row of
  `docs/specs/004-roles-and-admin/contracts/access.md`

**Checkpoint**: all tests pass with nothing skipped but `tests/e2e/notes.spec.ts`.

## Phase 5: Polish and finish

- [X] T009 Run quickstart.md "On a computer", with the integration tests and the switch both ways, leaving
  it at `false`. Change it to `true` for one full test run and confirm that no test fails, so that
  showing notes again needs only the one line (SC-005)
- [X] T010 Final checks. Infrastructure: `npm run infra:check` and a read-only plan for dev, expecting 0 to
  add, 0 to destroy, and only function code to change (up to five). Observability: the notes alarms are OK
  and count only server failures. Cost: plan.md "Cost impact" still holds at USD 0. Then search changed
  files for private values, record the results and what still needs dev in
  `docs/specs/011-hide-notes/verification.md` (new), and set the status in spec.md
- [ ] T011 **OWNER** Add a note on dev as yourself, then merge with no marker, approve the release, and do
  [quickstart "On dev"](quickstart.md#on-dev-after-the-release-owner). The results go in the next pull
  request, whatever it is for

## Dependencies

```text
T001 → T002 → T003
            → T004 → T005 → T006
            → T007
            → T008
T003, T006, T007, T008 → T009 → T010 → T011
```

Story 2 needs only the switch (T002), not Story 1's pages. Both ship together, because the switch alone
would leave people arriving at a page that refuses them.

## Parallel examples

- After T002: T003, T004, and T008 touch different files.
- T007's service tests can go beside T005.

## Implementation strategy

**First useful result (MVP)**: Stories 1 and 2 together, in the one pull request. Story 1 alone would hide
notes but leave their tests failing.
