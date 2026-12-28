---
description: "Task list for How Often a Class Meets"
---

# Tasks: How Often a Class Meets

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[contracts/pages.md](contracts/pages.md), [quickstart.md](quickstart.md), and the
[constitution](../../../.specify/memory/constitution.md)

**Grouping**: one pull request. Run it in one pass: `/speckit-implement T001-T012`.

**Tests**: Required by the constitution (VII). Write them first and see them fail.

**Labels**: `[P]` can be done at the same time as its neighbors (different files). `[US1]` and `[US2]`
name the story in spec.md.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Never mark one done without the owner's word.
- Agents MUST NOT apply, destroy, start or approve a release, or change AWS or OpenTofu state (II.6).
  Agents commit or push only when the owner asks, and never merge.
- A task is done only when tests, lint, and typecheck are clean, `tofu validate` and `tofu plan` are
  clean for infrastructure it touches, and the cost note is current (VII.5).
- The repository and its logs are public: no account IDs, ARNs, full bucket names, addresses, or real
  names in code, tests, documents, or output. Course material stays in `courses.local/`.
- Page wording comes from the "Wording" table of spec.md and [contracts/pages.md](contracts/pages.md).
  Do not change it without asking.
- Never log or return in an error a class, week, or value (spec 010, FR-021).
- "Every week" MUST give exactly today's dates (SC-004). Do not change an existing week-date test's
  expected result to make it pass.
- Change no infrastructure, permission, or library. If one seems needed, stop and ask.

## Phase 1: Setup

None. The project, its tools, and its tests are in place.

## Phase 2: Foundational (both stories need these)

- [X] T001 Tests first, in `apps/api/tests/unit/course-weeks.test.ts`, for the rules in
  [data-model.md](data-model.md) "Frequency and dates": `addedWeeks` and `nextWeekDate` for each value
  of `every`; the monthly examples of [research.md](research.md) R3 (from 2026-08-10, and from the
  fifth Monday 2026-08-31); across a year end; February in 2027 and 2028; each date counted from the
  first date, not the one before; and, with no `every` given, today's results unchanged
- [X] T002 Build the rules in `packages/shared/src/courses.ts`: `EVERY`, `everySchema`, and `type Every`
  (data-model.md Outline.every values); a private `stepFrom(date, every, steps)`; `nextWeekDate(sections,
  every = 'week')` and `addedWeeks(sections, { count, from, ids, every = 'week' })`. The package index
  already exports everything in this file

**Checkpoint**: T001 passes, and every existing test still passes.

## Phase 3: User Story 1, add weeks every 2 weeks or every month (P1)

**Goal**: a teacher chooses how often in Add weeks, and the weeks are added with those dates.

**Independent test**: in a class with no weeks, add 5 weeks every 2 weeks and 5 every month from a
Monday, and check the dates shown and saved (spec.md, Story 1).

- [X] T003 [US1] Web tests first, in `apps/web/tests/teach.test.tsx`: the dialog has a radio group named
  "How often" with "Every week", "Every 2 weeks", and "Every month", placed as in
  [contracts/pages.md](contracts/pages.md); "Every week" is chosen in a class with no frequency; the
  list shows the dates of each choice for 5 weeks from 2026-08-10 (spec.md Story 1, scenarios 2 and 3);
  the change sent on **Add weeks** holds exactly the weeks listed; no first date gives weeks with no date
- [X] T004 [US1] Build the group in `apps/web/src/features/teach/add-weeks.tsx`, between "How many weeks"
  and the date, with the approved words, passing the choice to `addedWeeks`. Add styles in the teach
  stylesheet only if the group needs them, and keep the dialog usable on a narrow screen
- [X] T005 [US1] Local browser test in `tests/browser/weeks.spec.ts`: as a teacher, add 5 weeks every 2
  weeks from 2026-08-10, then see Week 1 to Week 5 dated August 10 to October 5, not open (SC-001)

**Checkpoint**: Story 1 works on a computer, with every week as today.

## Phase 4: User Story 2, carry on later at the same pace (P2)

**Goal**: each class remembers its frequency, and the next Add weeks starts with it and its next date.

**Independent test**: in a class whose weeks were added every 2 weeks, open Add weeks again. "Every 2
weeks" is chosen and the next date is offered (spec.md, Story 2).

- [X] T006 [P] [US2] Service tests first. In `apps/api/tests/unit/course-weeks.test.ts`: the schemas of
  [contracts/api.md](contracts/api.md) "Schemas" accept the three values and refuse any other, and an
  outline stored without `every` reads as `week`. In `apps/api/tests/contract/courses.test.ts`: a change
  with `every` saves it; a change without it keeps it; a wrong value is `400 invalid_request`, saves
  nothing, and names no value; a teaching view and the reply to a change have it; a reader's view does
  not. In `apps/api/tests/integration/courses.test.ts`: saved in DynamoDB Local in the same write as the
  weeks, kept by a later change without it, and `week` for an outline stored without it
- [X] T007 [US2] Build the field (data-model.md Outline.every): `storedOutlineSchema`, `saveCourseSchema`,
  and `courseSchema` in `packages/shared/src/courses.ts` as contracts/api.md "Schemas" says;
  `saveOutline` in `apps/api/src/data/courses.ts` takes `every` from the change or else from the stored
  outline; the course reply in `apps/api/src/routes/courses/app.ts` has `every` only in a teaching view
- [X] T008 [US2] Web tests first, in `apps/web/tests/teach.test.tsx`: the dialog starts with the class's
  `every`, or "Every week" when the reply has none; the offered date is one step of the choice after the
  last dated week and follows the choice until the date is changed by hand, then stays (Story 2,
  scenarios 1 to 3); **Add weeks** sends the weeks and `every` in one change; Cancel and Escape send
  nothing; other changes of the class send no `every`
- [X] T009 [US2] Build it in `apps/web/src/features/teach/add-weeks.tsx`: start from
  `course.every ?? 'week'`; keep whether the date was changed by hand; set `every` in the change that
  adds the weeks. `outlineOf` in `use-changes.ts` stays without `every`
- [X] T010 [US2] Local browser test in `tests/browser/weeks.spec.ts`: after T005's weeks, open Add weeks
  again and find "Every 2 weeks" chosen and October 19 offered; cancel, open again, and find the same
  (SC-005)

**Checkpoint**: both stories work on a computer.

## Phase 5: Polish and finish

- [X] T011 [P] Documents: FR-006 of `docs/specs/010-teach-and-weeks/spec.md` and the Add weeks line of
  `docs/specs/010-teach-and-weeks/contracts/pages.md` take the approved words and point to this spec
- [X] T012 Final checks. Run quickstart.md "On a computer", with the integration tests. Infrastructure:
  `npm run infra:check` and a read-only plan for dev, expecting 0 to add, 0 to destroy, and only
  function code to change. Observability: the courses alarms are OK. Cost: plan.md "Cost impact" still
  holds at USD 0. Then search changed files for private values, record the results and what still needs
  dev in `docs/specs/012-week-cadence/verification.md` (new), and set the status in spec.md
- [ ] T013 **OWNER** Merge with the **fast** marker, approve the release, and do
  [quickstart "On dev"](quickstart.md#on-dev-after-the-release-owner). The results go in the next pull
  request, whatever it is for

## Dependencies

```text
T001 → T002 → T003 → T004 → T005
            → T006 → T007
T004, T007 → T008 → T009 → T010
T005, T010, T011 → T012 → T013
```

Story 2 builds on Story 1's dialog. Story 1 alone is deployable: it adds weeks at any frequency, but the
class would not remember it.

## Parallel examples

- After T002: T003 and T006 touch different files.
- T011 can go beside any task.

## Implementation strategy

**First useful result (MVP)**: Story 1 (T001 to T005). Both stories ship in the one pull request, since
Story 2 is small and the owner asked for both.
