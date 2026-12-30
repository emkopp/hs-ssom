# Verification: Open Sign-up on Production

Results only. No name or address of a person is written here.

## Released to dev

| Pull request | Commit | Dev run | Result |
|---|---|---|---|
| 119, deletion and restores | `fa2ce15b92ab3548f21b6bcb730bb05120d4f2d4` | 52589666456, `[fast ci]` | Passed. Function code only |
| 120, pages, staff rule, live check | `ece6e402d887fc2bdfefa7fe053287c7c2d520fa` | 52591920496, full | Passed. Function code only. End-to-end tests: 9 passed, 1 skipped |

## Deletion on dev (T011, SC-003)

Tried by the owner with accounts made for it, reported on 2026-12-29: "all four worked and the last Amazon check worked".

| Person | Result |
|---|---|
| With a password | Worked |
| Who never finished signing up | Worked |
| With Amazon only | Worked |
| With both | Worked |
| Signing up again by Amazon after the deletion of the one with both | Worked: the Amazon connection is really removed (D11) |

## Production, still closed

| Step | Date | Result |
|---|---|---|
| Release of `ece6e402d887fc2bdfefa7fe053287c7c2d520fa` (T023) | 2026-12-29 | Run 52601344154 passed. 0 to add, 6 to change, 0 to destroy. "sign-up is closed: ok" and "sign-up is refused: ok" |
| Test alert from production (T025; the production half of 014, T069) | 2026-12-29 | The owner: "the test alert email came through" |
| Restore practice (T026, SC-004) | 2026-12-29 | A practice person was made, deleted, and brought back by a restore. The restore ended with "Matches the chosen time". `without-account` found the record, removed it, and then said "Every record has an account". Reported by the owner |
| Release of `c7f78ea871c5384fb7c567633428107e4d1d6a5c`, the accepted words | 2026-12-29 | Run 52663226718. The plan: "No changes". Sign-up stayed closed |

What was open before the opening (T022) is settled in the owner's words, in
[spec.md](spec.md#open-before-the-opening): all students are adults; the contact, whose mailbox works; the four fast track
reviews; and the AWS plan with row 5.

**Not done**: the second administrator (T024, FR-017). The owner put it off until after the beta on 2026-12-29: "I am going into a beta release to prod so i dont need any of these actions. the email works, that is confirmed."

