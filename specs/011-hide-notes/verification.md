# Verification: spec 011

## Before the pull request (2026-12-20)

| Check | Notes hidden (as released) | Notes shown (one line changed) |
|-------|----------------------------|--------------------------------|
| `npm test` (unit, web, contract) | Pass (3,138 tests) | Pass (3,138 tests) |
| Integration tests, on a separate local database | Pass (162 tests) | Pass (162 tests) |
| `npm run build` | Pass | Pass (website only) |
| `npm run test:browser` | Pass (25 tests) | Pass (23 tests; the 2 about hidden notes are skipped) |
| `npm run check` | Pass | Not run |
| `npm run infra:check` | Pass | Not run |
| `tofu plan` for dev (read-only) | 0 to add, 5 to change, 0 to destroy | Not run |

The five changes are new code for the functions that share the rules: notes, people, courses, admin, and
the one that records a sign-up. No table, permission, route, or alarm changes.

- **Alarms, logs, and tracing**: nothing added. All ten dev alarms were OK on 2026-12-20. The three for
  notes count only answers of 500 and above, so refusals cannot set them off.
- **Cost**: USD 0 added, as in [plan.md](plan.md#cost-impact).

## Success criteria

| Criterion | Shown by | Still needs dev |
|-----------|----------|-----------------|
| SC-001, no links to notes | Web tests: five roles on seven pages, a visitor on two, a support view; browser tests for a student and a teacher | Quickstart steps 2 and 6 |
| SC-002, all requests refused | `access-matrix.test.ts`: every role, status, and support view, with the store untouched | The release's own test, as a guest |
| SC-003, this week in one press | Browser test: from Courses, one press opens this week | Quickstart step 4 |
| SC-004, saved notes unchanged | Integration test: the stored items are the same while hidden, and the list is the same when shown again | |
| SC-005, shown again from the written step | Every test passes with only the one line changed | When it is done for real |

## Not tested yet

- `tests/e2e/member.spec.ts` (new) and the changed sign-in step run only against a released site, so this
  release is their first run.
- `tests/e2e/notes.spec.ts` is skipped while notes are hidden. It now opens the notes page itself after
  signing in, and that change is first proven when notes are shown.
- The steps under "The switch works both ways" in [quickstart.md](quickstart.md) were covered by the
  automated tests, not by hand with `npm run dev`.

## Found and changed while building

- `apps/api/tests/unit/auth.test.ts` and `apps/web/tests/frame.test.tsx` also needed notes shown. They were
  not named in the plan.
- `docs/setup.md` said that the tests after a release check notes. It now says what they do.

## Release of pull request 70 (2026-12-20)

| Step | Result |
|------|--------|
| Checks, plan, apply, publish | Pass |
| Smoke test | Pass |
| Tests after the release | 8 passed, 1 skipped (`notes.spec.ts`, as planned), 1 failed: `member.spec.ts` |

The failure was in the test, not the site. On dev, both test users had been made students in a class,
so signing in took them to Courses, while the test expected the account page that a guest arrives at.
The owner chose on 2026-12-20 to keep them as students and let the test accept either: it now opens
the account page itself after signing in, and checks that an old notes link leads where signing in
did. `docs/setup.md` now allows test users to be guests or students, but never administrators or
support. The next release without the fast marker proves the fix.

The release of pull request 71 (spec 012) followed with the fast marker, so it ran no tests after
the release.

## Release of pull request 72 (2026-12-20)

A full release. Apply, publish, the smoke test, and the tests after the release passed, including
`member.spec.ts`, which proves the fix above.
