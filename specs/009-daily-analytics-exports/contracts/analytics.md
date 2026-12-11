# Contract: Analytics Job and Queries

The site gains no API route or page (FR-007). This covers the job's input, its logs, and what
the owner can query.

## Job input

The schedules invoke function `hs-ssom-<env>-analytics` with one of these, checked with Zod
(VI.4). Anything else is refused and logged, and nothing is done.

| Input | When | Does |
|-------|------|------|
| `{"step": "start"}` | 08:00 UTC | Asks for a full export of people and of courses, for today's UTC date |
| `{"step": "finish"}` | 10:00 UTC | Publishes today's complete copies and removes partitions older than 30 days |
| `{"step": "finish", "day": "YYYY-MM-DD"}` | Owner, by hand | As above, for that day: a real date, not in the future. Used to check the failure email (quickstart) |

**Start**: one export request per table, prefix `exports/<table>/<day>`, client token
`<table>-<day>`, full export, DynamoDB JSON, S3-managed encryption. A request refused because
the same export already exists counts as started.

**Finish**, for each table:

| Export for that table and day | Result |
|-------------------------------|--------|
| Complete | Create the day's partition, or point the existing one at this export |
| Running, failed, or none | No partition; the table counts as failed |

Then remove partitions with `day` more than 30 days before the run's day, and report
`AnalyticsCopyFailure`: 1 if either table failed, else 0.

## Logs

JSON lines, with the run's correlation ID (V.2). Only these fields: step, table, day, outcome,
export status, and the error's name. Never item contents, names, addresses, export IDs, or the
bucket name (FR-013).

| Event | Outcome |
|-------|---------|
| `analytics.export` | `requested`, `already-requested`, `failed` |
| `analytics.publish` | `published`, `not-complete`, `failed` |
| `analytics.cleanup` | `removed` with a count, `failed` |
| `analytics.refused` | Input that does not match the table above |

## Query tables

Database `hs_ssom_<env>_analytics`, workgroup `hs-ssom-<env>-analytics`. See
[data-model.md](../data-model.md) for the tables and item kinds.

The latest copy is `day = (SELECT max(day) FROM people_items)`.

## Ready-made queries

Saved in the workgroup, defined in OpenTofu (FR-008). Each uses the latest copy unless noted.

| Name | Returns, one row each | Answers |
|------|-----------------------|---------|
| `students-per-class-and-year` | class name, year name, count of approved people with the student role placed there, sorted by class then year order | US1 scenario 1 |
| `approval-waits` | person ID, decision (`approve` or `decline`), queued at, decided at, wait in hours, sorted by decided at, newest first. From the person's first `approve` or `decline` change record and their `queuedAt` | US1 scenario 2 |
| `recent-changes` | person ID, actor ID, action, time, before and after as JSON, for change records from the last 30 days, newest first | US1 scenario 3 |
| `course-contents` | class name, year name, sections, texts, documents, sorted by class then year order | US1 scenario 4 |

Queries return IDs rather than names or addresses unless they need the name of a class or year.
The owner can join to a person's `name` or `email` when needed (FR-011).
