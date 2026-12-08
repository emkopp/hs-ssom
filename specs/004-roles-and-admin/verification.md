# Verification: Approval Queue, Roles, and Admin Section

Results and owner confirmations for this feature. No private values.

## Unproven items

| ID | Item | Result |
|----|------|--------|
| U1 | The post confirmation event carries the account ID and address | Not yet checked (release A) |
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

## Owner confirmations

- 2026-12-08: approved ADR 0019 and the page text changes.

- 2026-12-08: merged release A and approved it (T018). The release succeeded: 13 added,
  4 changed, 0 destroyed, and its 9 browser tests passed. Read-only check afterwards: the
  people table and its three indexes are active, both new functions are active, the user pool
  has both triggers, and all 8 alarms are OK.

## Cost checks
