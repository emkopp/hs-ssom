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

## PR 2 release (#38)

- 2026-12-09: merged and released. Apply: 3 added, 6 changed, 0 destroyed. Browser tests: 9
  passed. Bootstrap tests: 14 passed. The live site serves the new text code, a text request
  with no sign-in answers 401, the three text routes exist, and all 9 alarms are OK
  (read-only checks).
- Not yet recorded: the owner's signed-in check of quickstart PR 2, including the browser
  console (T008).

## PR 3: documents (T009–T010)

- Tests were written with the code and all pass: file checks and the signed form's limits
  (unit), every route and refusal (contract), uploads, checking, retries, expiry, and removal
  with their items (database and in-memory files), the pages and the PDF viewer with a
  stand-in library, the security rules, the plan guard, and the content type of module files.
- 2026-12-09: `npm run check` passed; `npm test` 63 files, 1344 tests (plus the new local
  file tests); integration 10 files, 121 tests; `npm run build` and `npm run infra:check`
  passed.
- Pinned exact versions, chosen with the 7-day rule (ADR 0009): `@aws-sdk/client-s3`,
  `@aws-sdk/s3-presigned-post`, `@aws-sdk/s3-request-presigner`, all 3.1175.0 (as the other
  AWS libraries); `pdfjs-dist` 6.5.438. No advisories reported by `npm install`.
- The PDF reader is its own file in the build (about 444 kB, 134 kB compressed) plus a worker
  file of about 1.27 MB, both loaded only when a PDF is opened.
- Decisions to confirm: a document is downloaded under its title with the right ending, so
  the original file name is not stored (FR-016); its title starts as the file name without
  the ending; uploads keep no file name. Pages are all drawn, so a very long PDF may be heavy
  on a phone.
- Security rules (U2): the reader draws fonts as shapes, uses no WebAssembly, and is given the
  file's bytes, so the worker needs no connection. The rules gain `worker-src 'self'` and the
  files bucket in `connect-src`. Whether PDF.js draws under them is for the owner to see on
  dev, including the console (quickstart PR 3).
- The release guard now also stops a plan that deletes or replaces the files bucket.
- Module files (`.mjs`) are published as JavaScript, so the worker starts.
- Infrastructure: the bucket is private, encrypted, HTTPS only, with cross-origin rules for the
  site, and `pending/` removed after a day. The `courses` function gains read, write, and
  delete on the bucket's objects only, and three routes. Checked offline by
  `npm run infra:check`.
- 2026-12-09: after the owner signed in again, the read-only dev plan showed 10 to add (the
  files bucket with its settings, and the new routes and permissions), 7 to change, 0 to
  destroy; the read-only bootstrap plan showed no changes, so the bootstrap permissions are in
  place. Cost note unchanged.

## PR 3 release (#39)

- 2026-12-09: merged and approved by the owner. Apply: 10 added, 8 changed, 0 destroyed (one
  more change than the plan counted; none destroyed, and the release guard passed). Browser
  tests: 9 passed. Bootstrap tests: 14 passed.
- Read-only checks afterwards: the live site serves the new PDF reader as a separate file and
  its worker file, the new document routes exist, and a request with no sign-in answers 401.
- Not yet recorded: the owner's signed-in check of quickstart PR 3, including a phone and the
  browser console (T012).

## PR 4: finish (T013)

- 2026-12-09, access (SC-003): a new test, `course-access-matrix.test.ts`, sends a request to
  every course route (8 routes: read the course, save the outline, add and read and save a
  text, start an upload, add a document, get a document link) straight to the service, as
  every role (placed there and not), every status other than approved, someone unknown, and
  support viewing as each role and as a member of each role. 217 results, all matching the
  table in `contracts/access.md`. A refusal never reaches the store, and a change during a
  support view is always refused.
- 2026-12-09, signed out (SC-005), read-only checks on dev: every course route answers 401
  with no sign-in (list, course, text, document link, upload). The files bucket blocks all
  public access, its policy is not public, objects are encrypted, and it is not an origin of
  the site, so the only way to a file is a short-lived link given to a signed-in member. Its
  cross-origin rules allow only the site's two addresses, and `pending/` expires after a day.
- 2026-12-09, alarms and cost, read-only: all 9 alarms are OK. Cost before credits for
  December so far (to the 9th) is under USD 0.01, all of it storage; the month's check against
  the USD 1 limit (SC-006) is the owner's (T014). The files bucket has been in place since the
  release, so the cost of real use is not yet seen.
- 2026-12-09: `npm run check` passed; `npm test` 64 files, 1567 tests, twice. In one earlier
  full run the page test that adds a text failed, and it passed alone and in both reruns; it
  looks like a slow moment under load, not a fault, and is watched. No code changed in this
  block, so the build, plans, and database tests of PR 3 stand.
- The README now describes courses, the files bucket, and the new records.
- Search of tracked files for private values (account, state bucket, addresses, identifiers):
  nothing found.
- The spec's status is set to built and released to dev, not closed: closing is the owner's
  decision.

## Owner checks and cost (2026-12-09)

- The owner reported on 2026-12-09 that the signed-in checks are done: T004 (quickstart
  PR 1), T008 (quickstart PR 2, with the browser console), and T012 (quickstart PR 3, on a
  computer and a phone, with the browser console). No problem was raised with it, so no fifth
  pull request has been needed.
- T014: PR 4 (#40) is merged and its release succeeded. Cost before credits for December from
  the 1st to the 9th, read-only from Cost Explorer with credits and refunds left out: about
  USD 0.008 (storage, API, database, secrets). That is far under the USD 1 limit, but the
  month is not over, so SC-006 is met so far and not yet for the whole month.
- 2026-12-09: the owner asked for the spec to be set as done, and its status is now closed.
  Not checked: the whole month's cost, and real use of the files bucket over time.
- Still open from spec 004: T057 (check of release E) and the polish tasks T058-T062.
