# Quickstart: Daily Analytics Exports

Checks that the feature works on dev. Steps marked **owner** are for the owner only: agents do
not apply, release, invoke functions, or run queries on AWS (II.6).

## Before merging

```powershell
npm run check
npm test
npm run build
npm run infra:check
```

All clean. The pull request's plan shows: point-in-time recovery turned on for the people and
courses tables (an update, not a replacement), and the new bucket, catalog, workgroup, saved
queries, function, two schedules, and alarm. No other changes.

## 1. Owner: prices for Ohio

In the [AWS Pricing Calculator](https://calculator.aws/), with US East (Ohio), check DynamoDB
continuous backup and export, Athena per TB, and the alarm price against
[plan.md](plan.md#7-cost-impact).

## 2. Owner: release

1. Merge the pull request.
2. From an unmodified checkout of `main`, apply bootstrap: `npm run infra:bootstrap`. Confirm
   that its plan changes only CI policies and the permissions boundary.
3. Then approve the dev release.

If the release is approved first, its apply stops at the first new resource. Apply bootstrap and
run the release again.

## 3. Owner: the next morning (after 10:00 UTC)

In the Athena console, choose workgroup `hs-ssom-dev-analytics` and database
`hs_ssom_dev_analytics`.

| Check | Expected |
|-------|----------|
| `SHOW PARTITIONS people_items` and `courses_items` | Today's date in each |
| Saved query `students-per-class-and-year` | Matches the admin section's people and placements |
| Saved query `approval-waits` | Each decided person, with a wait |
| Saved query `recent-changes` | The last 30 days of changes |
| Saved query `course-contents` | Matches the course pages |
| `SELECT * FROM <view>` for each of the six views | The same rows as its saved query, in any order |
| Each query's "data scanned" | A few MB at most |
| CloudWatch alarm `hs-ssom-dev-analytics-copy` | OK |
| The site's other alarms and the health check | Unchanged |

## 4. Owner: the failure email

Invoke `hs-ssom-dev-analytics` once with `{"step": "finish", "day": "2026-01-01"}`, a day with
no export. Expected: no partition for that day, and the alarm emails the owner. It returns to OK
within a few hours (3 in the test on 2026-12-10).

## 5. Owner: over the following days

- A new partition each day (US2).
- After 31 days, `SHOW PARTITIONS` lists no day older than 30 days, and the bucket holds no older
  `exports/` folder (US3).
- The month's bill for the new items stays under USD 0.50 (SC-005).

## Teardown

`npm run infra:destroy -- dev` also removes the bucket with its copies, the catalog, and the
workgroup. "Check what is left" in [docs/operations.md](../../docs/operations.md) must list none
of them.
