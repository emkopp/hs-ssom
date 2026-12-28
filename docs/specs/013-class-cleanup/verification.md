# Verification: Class Cleanup

## On a computer, 2026-12-21 (T020, T023, T024)

| Check | Result |
|-------|--------|
| `npm run check` (format, lint, types) | Pass |
| `npm run build` | Pass. The new bundle is `class-delete.zip` |
| `npm test` | 3,322 tests in 81 files pass |
| `npm run test:browser` | 28 pass, 2 of them new (`classes.spec.ts`) |
| Integration tests against DynamoDB Local | 190 pass, 23 of them in `class-delete.test.ts` |
| `npm run infra:check` | All infrastructure checks pass |
| Read-only plan for dev | 13 to add (the function with its log group, role, and rights, 1 integration, 4 routes, and 4 permissions for the gateway), 7 to change (function code only), 0 to destroy |
| Read-only plan for bootstrap | 0 to add, 1 to change (the permissions boundary, with one new statement, `ListCourseFiles`), 0 to destroy |
| Dev alarms | All 10 OK, `people-failures` among them |
| Listing files | No function on dev may list a bucket today. The limit to `files/` reaches the new function's policy; the plan cannot show it, because the policy is only known after apply |
| Cost | USD 0 added, as plan.md says |
| Private values in changed files | None found |

What the tests cover:

- **Nothing else is lost** (SC-002): a class with two year levels is deleted, and another class, its files,
  its people, and the year levels are compared before and after. The same for a year level in two classes.
- **Refusing** (SC-004): someone of each of the five statuses placed; an active entry; a change after the
  numbers were shown; a placement, a course save, and a new file that arrive during the 10 seconds.
- **Stopping** (SC-005): a delete is stopped before each of its 10 changes in turn, and another request
  finishes it every time. The entry stays in the list until the very end.
- **Two at once**: two administrators, and a class and a year level that share a course.
- **Who may** (FR-011): every role, every status, no record, no sign-in, and support views, on all 4 routes.
- **Privacy** (FR-013): no name, text, or address in a reply or a log line, also when something fails.
- **The page**: every row of [contracts/pages.md](contracts/pages.md), and in a real browser the whole
  journey with the keyboard, the accessibility check, and a narrow screen.

To see that the tests notice a fault, three safeguards were taken out one at a time: the second check, the
rule that a late check cannot take the mark off, and the deletion of files. Tests failed each time.

Changed beyond plan.md:

- `infra/modules/function` lets a right carry a condition. Without this, OpenTofu would have dropped the
  limit to names that begin with `files/`, and the function could have listed the whole bucket.
- The number of people in a refusal is in its message, because every error reply has one fixed shape.
- On a narrow screen, the buttons on this page go below the name, which was squeezed before.

## On dev, after the release (T025, T026), recorded 2026-12-27

| Check | Result |
|-------|--------|
| Bootstrap update: the permissions boundary has `ListCourseFiles`, `s3:ListBucket` limited to `files/*` | Applied (read from AWS, read only) |
| [quickstart "On dev"](quickstart.md#on-dev-after-the-release-owner), rows 1 to 8 | The owner reports that all pass |
