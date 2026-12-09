# Verification: Course management

## PR 1: course outline and access (T001–T003)

- 2026-12-08: the new tests (access rule, API, database, pages) were seen failing before the
  code.
- 2026-12-08: `npm run check` passed; `npm test` 56 files, 1110 tests; integration 8 files,
  95 tests; `npm run build` and `npm run infra:check` passed (bootstrap tests: 14).
- 2026-12-08: read-only dev plan: 11 to add (the courses table, function with its role and
  log group, 3 routes, 2 invoke permissions), 5 to change (the alarm description and the code
  of four functions), 0 to destroy.
- 2026-12-08: read-only bootstrap plan: 4 to change (the boundary and the policies
  `ci-deploy-edge`, `ci-dev-read`, `ci-no-user-data`), 0 to add or destroy.
- The existing rule that no CI role is allowed stored-data actions now leaves out the new
  denial of course files, which applies to one bucket. A new test requires that denial on
  every CI role, and that the boundary reaches objects in that bucket only.
- The prod configuration was given the same wiring so that it still validates. Not applied.
- `mayUsePlacement`, which nothing used, and its tests were replaced by `courseAccess`.
- Cost note in `plan.md` unchanged.
- Open from spec 004: the owner's check of release E (T057) and the polish tasks T058–T062.
