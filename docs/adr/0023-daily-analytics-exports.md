# ADR 0023: Daily copies of the data for analytics

- Status: Accepted (approved by the owner with pull request 59 on 2026-12-10)
- Date: 2026-12-10

## Context

The owner wants to ask questions that cut across people, classes, and courses (spec 009). The
live tables answer only the site's own lookups, and the constitution asks that a need for ad-hoc
reporting be raised with the owner (IV.7). The owner chose to keep DynamoDB and query daily
copies instead of moving to a relational database. Athena and Glue are new managed services, so
they need an approved ADR (III.5).

## Decision

1. Each day at 08:00 UTC, DynamoDB **exports** the people and courses tables to a private S3
   bucket. An export reads the table's continuous backup, so it uses no read capacity. Notes and
   approved emails are not copied.
2. At 10:00 UTC the same function registers each complete export as that day's partition in a
   **Glue Data Catalog** table, and removes partitions older than 30 days.
3. Each catalog table has one text column holding an item as DynamoDB JSON. Queries read fields
   with JSON functions, so a field added later never breaks them.
4. The owner queries in **Athena**, in one workgroup that caps each query at 100 MB, with saved
   queries and views defined in OpenTofu.

Details: `docs/specs/009-daily-analytics-exports/research.md`.

## Consequences

- Continuous backup is on for the people and courses tables. Exports need it, and it also allows
  restoring either table to an earlier time.
- The new failure alarm is the eleventh alarm metric, so it costs USD 0.10 a month. All of this
  costs about USD 0.15 a month at today's size.
- The alarm emails when the job reports a missing copy, but not when the job stops running.
- Copies hold names and email addresses as stored for up to 31 days, readable only by the owner.
  CI roles can never read them.
- Copies are a day old. Nothing on the site depends on them.
- A spec that adds item fields should update the saved queries if they need the new fields.
- Each saved query is also an Athena view, stored in the catalog by OpenTofu, because CI cannot
  run queries. Changing a query's columns means changing the view's column list too.

## Alternatives

Aurora DSQL or Postgres as the main store (the constitution's recorded route, but a rewrite of
the data layer); a function that reads every item and writes files (uses read capacity, more
code); zero-ETL into Redshift or SageMaker Lakehouse (a warehouse cost far past the target).
