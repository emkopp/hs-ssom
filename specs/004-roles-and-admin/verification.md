# Verification: Approval Queue, Roles, and Admin Section

Results and owner confirmations for this feature. No private values.

## Unproven items

| ID | Item | Result |
|----|------|--------|
| U1 | The post confirmation event carries the account ID and address | Confirmed 2026-12-08: a test sign-up got a record |
| U2 | CI needs no new permission | Confirmed 2026-12-08: release A applied with no bootstrap change |
| U3 | Alarm metrics stay within the free 10 after the swap | Not yet checked (release B) |
| U4 | Reserved concurrency fits the account's limit | Read 2026-12-08: limit 400, 380 unreserved, so 10 and 5 more fit. Release B's apply confirms it |
| U5 | The daily verification email limit | Checked 2026-12-08 ([research](research.md#checked-limits)) |

## Success criteria

| ID | Result |
|----|--------|
| SC-001 | Not yet checked |
| SC-002 | Not yet checked |
| SC-003 | Not yet checked |
| SC-004 | Not yet checked |
| SC-005 | Not yet checked |
| SC-006 | Not yet checked |
| SC-007 | Not yet checked |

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

## Cost checks
