# Verification: spec 010

## PR 1, weeks: before the pull request (2026-12-19)

| Check | Result |
|-------|--------|
| `npm run check` | Pass |
| `npm test` | Pass (2,631 tests) |
| Integration tests, on a separate local database | Pass (132 tests) |
| `npm run build` | Pass |
| `npm run test:browser` (new) | Pass (4 tests) |
| `npm run infra:check` | Pass |
| `tofu plan` for dev (read-only) | 3 to add, 7 to change, 2 to destroy |

The browser tests use the built site with its real security headers and the real course service over
a table in memory. They cover the main journey: add weeks, write, open, and read as a student. Every
page on the way had no serious accessibility fault and no sideways scrolling, at 320 and 1280 pixels
wide, and the security rules blocked nothing. A second test does the week controls by keyboard only.

The plan changes only what was expected. It adds the new route, updates the two views, and replaces
their two saved queries, which Athena cannot change in place: that is the 2 to destroy. It gives new
code to five functions, because they share the changed rules. No stored data is touched.

- **Alarms, logs, and tracing**: the new route uses the existing courses function, so its logs,
  tracing, and the alarm for failed API requests cover it. Nothing was added.
- **Cost**: as in [plan.md](plan.md#cost-impact). The build added no service.
- **Saved queries**: the columns of both changed views match their queries, in order. The queries
  themselves can run only in Athena, so they are first proven after the release (quickstart step 8).

## Found and changed while building

- Local development needed no change: its server already passes on every course address, and it
  holds no made-up data.
- Buttons at the end of their range, such as "Move earlier" on the first week, are marked as
  unavailable rather than disabled, because a browser takes the keyboard away from a disabled button.
- Two messages were added to [contracts/pages.md](contracts/pages.md): 20 items in a week, and a
  week that cannot be loaded. The owner approved all the wording PR 1 uses on 2026-12-19 (T010).

## Not proven until the release

That existing courses still show students everything (SC-006), reading a real PDF from an open week,
the support views on dev, and both Athena views. See [quickstart.md](quickstart.md#pr-1-weeks).
