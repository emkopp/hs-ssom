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
