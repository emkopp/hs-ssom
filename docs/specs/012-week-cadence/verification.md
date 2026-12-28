# Verification: How Often a Class Meets

## On a computer, 2026-12-20 (T012)

| Check | Result |
|-------|--------|
| `npm run check` (format, lint, types) | Pass |
| `npm run build` | Pass |
| `npm test` | 3,165 tests in 79 files pass |
| `npm run test:browser` | 26 pass, including "a teacher adds weeks for a class that meets every 2 weeks" |
| Integration tests against DynamoDB Local | 164 pass, run once Docker was started. Two are new: the frequency is saved with the weeks and kept by a change without it, and an outline stored without one reads as every week |
| `npm run infra:check` | All infrastructure checks pass |
| Read-only plan for dev | 0 to add, 5 to change (the admin, courses, notes, and people functions, and post_confirmation: function code only), 0 to destroy |
| Dev alarms | All 10 OK |
| Cost | USD 0 added, as plan.md says: no new request, and at most 20 bytes more on each class's outline |
| Private values in changed files | None found |

What the tests cover:

- **Dates** (`course-weeks.test.ts`): each frequency; every month on the same weekday in the same
  place, from a second Monday and from a fifth Monday; across a year end; February 2027 and 2028;
  counted from the first date; the offered date for each frequency; "Every week" unchanged (SC-004).
- **Service** (`courses.test.ts`): saved with a change that has it; kept when a change leaves it out;
  a wrong value refused with `400 invalid_request`, naming no value; given to a teaching view only.
- **Pages** (`teach.test.tsx`): the "How often" group and its place; the dates listed and added for
  each choice; the class's choice and next date when the dialog opens; the date following the choice
  until changed by hand; saved in the same change as the weeks; nothing saved by Cancel or by any
  other change.
- **Browser** (`weeks.spec.ts`): 5 weeks every 2 weeks from August 10, saved with those dates, not
  open; opened again, "Every 2 weeks" and October 19; "Every month" offers November 2; Cancel keeps
  the class's choice (SC-005). The accessibility and narrow-screen checks pass with the new group.

Changed beyond plan.md: the mocks of a stored outline in five other course contract test files gained
`every: 'week'`, because the stored outline now always has it.

## On dev, after the release

Still to come (T013): [quickstart "On dev"](quickstart.md#on-dev-after-the-release-owner).

## Release of pull request 71 (2026-12-20)

Merged with the fast marker. The plan, apply, publish, and smoke test passed; the tests after a
release were skipped, as the marker intends. The dev checks (T013) are still to come.
