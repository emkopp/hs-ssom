# Verification: Approval Queue, Roles, and Admin Section

Results and owner confirmations for this feature. No private values.

## Unproven items

| ID | Item | Result |
|----|------|--------|
| U1 | The post confirmation event carries the account ID and address | Confirmed 2026-12-08: a test sign-up got a record |
| U2 | CI needs no new permission | Confirmed 2026-12-08: release A applied with no bootstrap change |
| U3 | Alarm metrics stay within the free 10 after the swap | Confirmed 2026-12-08: 9 alarms in dev, 10 alarm metrics |
| U4 | Reserved concurrency fits the account's limit | Read 2026-12-08: limit 400, 380 unreserved, so 10 and 5 more fit. Confirmed 2026-12-08: release B applied |
| U5 | The daily verification email limit | Checked 2026-12-08 ([research](research.md#checked-limits)) |

## Success criteria

| ID | Result |
|----|--------|
| SC-001 | Not timed. The sign-up and waiting page work (owner, 2026-12-08) |
| SC-002 | Not timed. Approving works (owner, 2026-12-08) |
| SC-003 | Passed 2026-12-09 for every route, in tests ([record](#polish-t058t062)) |
| SC-004 | Not timed. Role changes and suspension work (owner, 2026-12-08) |
| SC-005 | Not seen on dev: left open when closed ([record](#close-2026-12-09)) |
| SC-006 | Passed 2026-12-08: the owner found all earlier notes |
| SC-007 | Read to 2026-12-09 only: about USD 0.008 before credits (read-only); the month's check is the owner's (T061) |

## Local checks

### Release A, 2026-12-08

| Check | Result |
|-------|--------|
| `npm run check` | Passed |
| `npm test` (unit, web, contract) | Passed: 43 files, 921 tests |
| `npm run test:integration` | Passed: 4 files, 50 tests (a first run, just after the database started, lost one connection) |
| `npm run build` | Passed, including `people.zip` and `post-confirmation.zip` |
| `npm run infra:check` | Passed |
| Read-only dev plan | 13 to add, 2 to change (user pool and notes function, both in place), 0 to destroy |

### Release B, 2026-12-08

| Check | Result |
|-------|--------|
| `npm run check` | Passed |
| `npm test` (unit, web, contract) | Passed: 45 files, 919 tests |
| `npm run test:integration` | Passed: 5 files, 61 tests |
| `npm run build`, `npm run infra:check` | Passed |
| Read-only dev plan | 12 to add, 7 to change, 6 to destroy: the pre sign-up function, its role, log group, and permission, and the old sign-up alarm. No table or user pool is deleted or replaced |
| Alarm metrics in the code | 10: three note alarms, API errors, landing, sign-in pages, sign-in failures (2), sign-up record, people failures |
| Browser tests, and the new pages in a real browser | Not yet run; the release runs the browser tests |

The admin function has no `DeleteItem` permission yet, though the plan lists it: nothing
deletes until support sessions (release E), which adds it.

Cost note: the plan's estimate still holds (USD 0 idle, under USD 0.10 a month at light
load). One function and two alarms are added and one of each removed; alarm metrics stay
at 10. Not a fresh price check.

### Release C, 2026-12-08

| Check | Result |
|-------|--------|
| `npm run check` | Passed |
| `npm test` (unit, web, contract) | Passed: 47 files, 974 tests |
| `npm run test:integration` | Passed: 6 files, 72 tests |
| `npm run build`, `npm run infra:check` | Passed |
| Read-only dev plan | 4 to add (the new admin routes), 4 to change (function code), 0 to destroy |
| The new pages in a real browser | Not yet viewed |

Cost note: unchanged. Four routes are added; no function, table, or alarm. Not a fresh
price check.

### Release D, 2026-12-08

| Check | Result |
|-------|--------|
| `npm run check` | Passed |
| `npm test` (unit, web, contract) | Passed: 50 files, 1023 tests |
| `npm run test:integration` | Passed: 7 files, 85 tests |
| `npm run build`, `npm run infra:check` | Passed |
| Read-only dev plan | 5 to add (the new admin routes), 4 to change (function code), 0 to destroy |
| The new pages in a real browser | Not yet viewed |

No page uses the class and year access check yet: no feature has anything limited to a class
or year. Unit tests cover it.

Cost note: unchanged. Five routes are added; no function, table, permission, or alarm. Not a
fresh price check.

## Owner confirmations

- 2026-12-08: approved ADR 0019 and the page text changes.

- 2026-12-08: merged release A and approved it (T018). The release succeeded: 13 added,
  4 changed, 0 destroyed, and its 9 browser tests passed. Read-only check afterwards: the
  people table and its three indexes are active, both new functions are active, the user pool
  has both triggers, and all 8 alarms are OK.

- 2026-12-08: ran `import` and `make-admin` in dev (part of T019). The sign-up check of
  quickstart release A step 3 (U1) was still to do.
- 2026-12-08: signed up a test address; `show` gave status `new` (T019 done).

- 2026-12-08: approved the added wording for the account and admin pages.

- 2026-12-08: merged release B and approved it (T033). The release succeeded: 12 added,
  7 changed, 6 destroyed, and its 9 browser tests passed, including the admin refusal for a
  guest. Read-only check afterwards: the admin function exists, the pre sign-up trigger and
  function are gone, and all 9 alarms are OK.
- 2026-12-08: added a test user and approved them as a student (part of T034).

- 2026-12-08: declining a test user failed with `400`. Cause: the decision route required a
  standard UUID, and most Cognito account IDs are not (1 of 7 in dev passed). Tests used
  standard ones. Fixed by checking the shape only; the fix is not yet released.
- 2026-12-08: the fix was released. The owner declined the test user, found their earlier
  notes, saw a waiting account refused the notes and admin pages, and checked the home page
  text (T034 done).

- 2026-12-08: approved the wording for the people pages.
- 2026-12-08: merged release C and approved it as a fast release, without the browser tests.
  The release succeeded: 4 added, 5 changed, 0 destroyed. Read-only check afterwards: the six
  admin routes exist, the site serves the new pages, and all 9 alarms are OK.
- 2026-12-08: changed a role, suspended and restored a test person, was refused removing their
  own administrator role, saw the changes under History, and checked the layout, including
  narrow (T042 done).

- 2026-12-08: approved the wording for classes and placements.
- 2026-12-08: merged release D and approved it as a fast release, without the browser tests.
  The release succeeded: 5 added, 5 changed, 0 destroyed. Read-only check afterwards: the 11
  admin routes exist, the site serves the new pages, and all 9 alarms are OK.
- 2026-12-08: added a class and a year level, placed a test student and a test teacher (two
  placements), filtered by class and year, saw the placement on the account page, and checked
  the pages on a narrow screen (T050 done).

## Release E: support (T051–T056)

- 2026-12-08: new tests were seen failing before the code (API unit and contract, and all 11
  web tests). The database tests for sessions were written with the code.
- 2026-12-08: `npm run check` passed; `npm test` 53 files, 1072 tests; integration 7 files,
  89 tests; `npm run build` and `npm run infra:check` passed.
- 2026-12-08: read-only dev plan: 3 to add (two routes and one invoke permission), 5 to change
  (admin permissions and the code of four functions), 0 to destroy.
- Permissions match `plan.md`: only `admin` gained `DeleteItem`, for ending a session. `people`
  and `notes` read sessions with the `GetItem` they already had. Cost note unchanged.
- The home page now asks the API for the account when someone is signed in, so that the
  banner shows there too. Signed-out visitors still cause no API call.
- 2026-12-08: the owner approved the wording for support.
- 2026-12-08: release E was merged and released: 3 added, 6 changed, 0 destroyed, and the 9
  browser tests passed. Read-only check afterwards: 18 routes, including the two for support,
  and all 9 alarms OK. The owner's check (T057) is not yet recorded.

## Cost checks

## Polish (T058–T062)

- 2026-12-09, access (SC-003, T058): a new test, `access-matrix.test.ts`, sends a request to
  every protected route straight to the service (19: the admin queue, people lists and detail,
  decision, roles, status, placements, classes and years lists and saves, notes list and add and
  delete, starting and ending a support session, and the caller's own account and name), as
  each role, a person with several roles, every status other than approved, an unknown
  person, a signed-out caller, and support viewing as each role and as a member of each role.
  402 results, all matching the access table in `contracts/access.md`, which the test writes out
  separately. A refusal never reaches the store, and during a view nothing changes and no note
  text is returned.
  Summary of the table as tested:

  | Needs | Allowed |
  |-------|---------|
  | `notes.own` (and not during a view) | every approved role |
  | `admin.view` | administrator, support |
  | `admin.change` | administrator |
  | `support.impersonate` | support |
  | own account | everyone signed in, any status (the name cannot be set during a view) |

- 2026-12-09, README (T059): added a short "Who can do what" section (sign-up, approval,
  roles, support) and a link to this feature's records.
- 2026-12-09, alarms (T060), read-only: all 9 alarms are OK, and they use 10 alarm metrics,
  which is the free limit (U3 still holds; one alarm, `sign-in-failures`, uses two).
- 2026-12-09, final checks (T062): `npm run check` passed and `npm test` passed three times in a row (65 files, 1969 tests); a search of tracked
  files for private values found nothing. The spec's status is set to built and released to
  dev, not closed. Open and the owner's: T057 (check of release E) and T061 (the month's
  cost).
- A page test for adding a text (spec 005) failed twice in full runs on a busy computer, because
  the editor loads on first use and the first test waited for it. The test now loads it first;
  the three full runs above followed that change.

## Close 2026-12-09

The owner closed this spec on 2026-12-09. Left unchecked, with no recorded result:

- T057: the owner's check of release E (support view as a role and as a person).
- SC-005: that every impersonation and access change appears in the records, which that check
  would have shown (the database tests cover it, but it was not seen on dev).
- T061 and SC-007: the whole month's cost. December to the 9th was about USD 0.008 before
  credits (read-only).
- SC-001, SC-002, SC-004: not timed.

