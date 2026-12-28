# Data Model: Daily Analytics Exports

No change to any table's keys, items, or indexes. Point-in-time recovery is turned on for
`hs-ssom-<env>-people` and `hs-ssom-<env>-courses`. Notes and approved emails are unchanged and
not copied.

## Bucket `hs-ssom-<env>-analytics-<random>`

Private, encrypted with S3-managed keys, HTTPS only.

| Key | Written by | Removed |
|-----|------------|---------|
| `exports/<table>/<day>/AWSDynamoDB/<export ID>/data/*.json.gz` | DynamoDB export | After 31 days |
| `exports/<table>/<day>/AWSDynamoDB/<export ID>/manifest-*.json`, `_started` | DynamoDB export | After 31 days |
| `results/...` | Athena, one file per query | After 30 days |

`<table>` is `people` or `courses`. `<day>` is the UTC date, `YYYY-MM-DD`. Keys hold no names,
addresses, or other values.

## Catalog database `hs_ssom_<env>_analytics`

| Table | Column | Partition | Points at |
|-------|--------|-----------|-----------|
| `people_items` | `line` (text): one item as DynamoDB JSON, `{"Item": {...}}` | `day` (text, `YYYY-MM-DD`) | The `data/` folder of that day's complete people export |
| `courses_items` | `line` (text) | `day` | The same, for courses |

A partition exists only for a complete export, and only for the last 30 days.

The database also holds six views, one for each saved query, named like
`students_per_class_and_year` ([contract](contracts/analytics.md#ready-made-queries)). They
store no data.

## Item kinds in the copies

From [spec 004](../004-roles-and-admin/data-model.md) and
[spec 005](../005-course-management/data-model.md). Values are wrapped in their type: `S` text,
`N` number as text, `L` list, `M` map, `BOOL`.

| Table | Kind | `pk` | `sk` | Fields used by the ready-made queries |
|-------|------|------|------|----------------------------------------|
| people | Person | `PERSON#<userId>` | `PROFILE` | `status`, `roles` (L of S), `placements` (L of M: `classId`, `yearId`), `queuedAt`, `name`, `email` |
| people | Change record | `PERSON#<userId>` | `CHANGE#<time>#<id>` | actor ID, `action`, before, after, time |
| people | Class | `LIST#CLASS` | `<classId>` | `name`, `retired` |
| people | Year level | `LIST#YEAR` | `<yearId>` | `name`, `order`, `retired` |
| courses | Outline | `COURSE#<classId>#<yearId>` | `OUTLINE` | `sections` (L of M, each with `items`: L of M with `kind`) |
| courses | Text | `COURSE#<classId>#<yearId>` | `TEXT#<itemId>` | not used |

Other kinds (sessions, counts, uploads, repeat records) are copied too; queries leave them out
by `sk`.

## Job metric

| Metric | Dimensions | Value |
|--------|------------|-------|
| `AnalyticsCopyFailure` (namespace `HsSsom`) | `Environment` | Each finish run: 1 if either table has no complete copy for the day, else 0 |
