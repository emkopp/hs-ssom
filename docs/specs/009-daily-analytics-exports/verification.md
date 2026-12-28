# Verification: spec 009

## Before the pull request (2026-12-10)

| Check | Result |
|-------|--------|
| `npm run check` | Pass |
| `npm test` | Pass (2,302 tests, including the job's and its metric's) |
| `npm run build` | Pass; builds `analytics.zip` |
| `npm run infra:check` | Pass, including the bootstrap tests (17) and the security scan |
| `tofu plan` for dev (read-only) | 23 to add (the analytics module), 8 to change, 0 to destroy |

The 8 changes are continuous backup turned on for the people and courses tables, and new code
for the six existing functions, which all share the changed logger. Nothing is replaced.

Cost: about USD 0.15 a month added, as in [plan.md section 7](plan.md#7-cost-impact). Nothing in
the build changed it.

## Found and changed while building

- The alarm checks each hour, and hours with no data count as fine. A one-day period counting no
  data as failure would not line up with the 10:00 run and could email every morning. So a job
  that stops running altogether sends no email ([research R8](research.md#r8-failure-email));
  SC-002 now says so.
- The shared function module takes one resource per permission statement, so the job's
  permissions are one statement per table and catalog resource.

## Not proven until the first release

The ready-made queries cannot run locally, and the export layout, its timing, and the alarm are
first seen in dev. See [research.md](research.md#not-proven-until-the-first-release) and
[quickstart.md](quickstart.md).

## After the release

- Pull request 59 was merged with no marker on 2026-12-10, after the owner applied bootstrap.
  The full release succeeded: 23 added, 8 changed, 0 destroyed, as planned (T012, T013).
- Read back from dev: continuous backup on for both tables, both schedules on, the alarm OK,
  four saved queries, and the two catalog tables.
- The owner ran the job by hand the same evening, a day `2026-12-11` in UTC. Both exports were
  complete in under 3 minutes (30 people items, 2 courses items). The finish step published a
  partition for each table at the expected `AWSDynamoDB/<export ID>/data/` folder, and the
  alarm stayed OK.
- The owner ran all four saved queries, and they worked. This proves the folder layout, reading
  the gzip files as text, and the export time (research "Not proven" items 1 and 2).

- Failure-email test (quickstart step 4), the same evening: the owner ran the finish step for
  `2026-01-01`, a day with no export. Both tables were reported `not-complete`, no partition was
  added, and today's copy was untouched. The alarm went from OK to ALARM about two minutes later
  and the owner received the email. This proves research item 3, except the return to OK an
  hour later, which was not watched.

Still to do (T014): the month of daily copies and its cost (step 5). The other parts are recorded in
[the checks on 2026-12-20](#scheduled-copies-queries-and-prices-2026-12-20).

## Added after the release (2026-12-10)

- Two saved queries written by the owner, `people-all-items` and `courses-all-items`, and a view
  for each of the six saved queries. The views' column names and order were checked against
  each query's final `SELECT`.
- An "ETL and analytics" view of the interactive architecture diagram, with a toggle page.
- Pull request 61 was merged with no marker. The full release succeeded on 2026-12-10: 9 added
  (the six views, two saved queries, and `approval-waits` recreated), 7 changed (the functions'
  variables marked sensitive, values unchanged), 1 destroyed (the old `approval-waits`). A
  read-only plan afterwards showed no changes.
- The owner ran all six views, and they worked, so their declared columns match their queries.

## Scheduled copies, queries, and prices (2026-12-20)

Read from dev:

| Check | Result |
|-------|--------|
| Copies that can be queried | One for every day from 2026-12-11 to 2026-12-20, for both tables |
| Exports | All 10 for each table completed |
| The run on 2026-12-20 | Started at 08:00 UTC and published at 10:00 UTC, with no failure |
| Alarm `analytics-copy` | OK. After the failure test it returned to OK in 3 hours, not one |
| The site's other alarms | OK |

The alarm's return to OK proves the rest of research "Not proven" item 3.

The owner reported that:

- The saved queries checked out (quickstart step 3).
- The Ohio prices checked out against [plan.md](plan.md#7-cost-impact) (step 1).

Copies older than 30 days can first be removed around 2027-01-11, so that part is not yet proven.

