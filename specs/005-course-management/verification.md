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

## PR 1 release (#37)

- 2026-12-08: merged and approved by the owner. The release succeeded: 11 added, 6 changed,
  0 destroyed; the 9 browser tests and the 14 bootstrap tests passed.
- Read-only check afterwards: the three course routes exist, the courses table is active, the
  `courses` function has 256 MB and a 5-second limit, all 9 alarms are OK, the site serves the
  new page, and the API refuses a request with no token (401).
- Read-only bootstrap plan afterwards: no changes, so the owner's bootstrap apply is done.
- The owner's signed-in check of quickstart PR 1 (T004) is not yet recorded.

## PR 2: written text (T005–T007)

- 2026-12-08: the new tests (text schema, API, database, pages) were seen failing before the
  code: 114 of 117 in the first run.
- 2026-12-08: `npm run check` passed; `npm test` 59 files, 1219 tests; integration 9 files,
  103 tests; `npm run build` and `npm run infra:check` passed.
- Pinned exact versions, chosen with the 7-day rule (ADR 0009): `@tiptap/react`,
  `@tiptap/pm`, `@tiptap/starter-kit`, and `@tiptap/extension-table`, all 3.35.1. No advisories
  reported by `npm install`.
- The editor is its own file in the build (about 450 kB, 143 kB compressed) and loads only when
  someone writes. The main file grew by 13 kB.
- Security rules (U1): the editor is set not to add a style element, and the built code has no
  call that makes one. A page test records every style written into the page while pasting and
  editing, and it must be none. Setting a style through an element's own properties, which the
  rules allow, is how the editor sizes a table. The owner still checks the browser console
  (quickstart PR 2).
- Pasting is checked in tests: an image, a script, styles, classes, underline, a level 1
  heading, and a `javascript:` link are all dropped before saving; bold and a web link stay.
- Permissions are unchanged: `courses` already has `GetItem`, `Query`, `PutItem`, and
  `DeleteItem` on its table. Texts are removed one delete at a time because functions may not
  use batch writes.
- 2026-12-08: read-only dev plan: 3 to add (the three text routes), 5 to change (the code of
  five functions), 0 to destroy. Cost note unchanged.
- Added without being in the approved wording: the editor's accessible name "Text", the
  toolbar name "Formatting", and a link address that is not allowed is simply not applied.
  Approved by the owner on 2026-12-09.
