# Research: Daily Analytics Exports

Prices are from AWS's public pricing pages, read on 2026-12-10. The pages show US East figures
and name no Ohio price. The owner confirms Ohio in the
[AWS Pricing Calculator](https://calculator.aws/) (quickstart step 1).

## R1. How the data is copied

**Decision**: DynamoDB's built-in **export to S3**, as a **full export** of the people and
courses tables each day, in DynamoDB JSON.

**Rationale**: an export reads the table's continuous backup, not the table, so it uses none of
the table's read capacity and cannot slow the site (FR-003). No request path reads a whole
table (IV.5). It costs $0.10 per GB, and the tables are a few MB. A full export each day is
simpler than incremental exports, which need a starting export and a chain of later ones, and
which have a 10 MB minimum charge each.

Exports need **point-in-time recovery** (continuous backup) on each exported table. It is
billed at $0.20 per GB a month of table size. It also lets the two tables be restored to an
earlier time.

**Alternatives considered**:

- A scheduled function that reads every item and writes files itself. It would use read
  capacity, needs paging and its own file format, and is code to maintain. It would let fields
  be dropped, which the owner did not want (FR-011).
- Zero-ETL integration into Redshift or SageMaker Lakehouse. Live data, but an always-on or
  per-hour warehouse cost (I.3), far past the target.
- Incremental exports. Cheaper only for large tables.

## R2. Knowing when a copy is complete

**Decision**: two daily runs of one small function. **Start** at 08:00 UTC asks for both
exports. **Finish** at 10:00 UTC looks up each export. A complete one is registered as that
day's copy. One that is still running, failed, or missing is reported as a failure.

**Rationale**: an export runs in the background for minutes; asking for it returns at once.
Waiting inside one run would pay for idle time and could pass Lambda's 15-minute limit. Two
timed runs need no new service, and two hours is the spec's limit (SC-002).

**Alternatives considered**: Step Functions waiting in a loop (a new service for a two-step
job); an event when the export finishes (DynamoDB publishes none that EventBridge can use
directly); a run every 15 minutes (more runs and more code, for a copy that is wanted daily).

## R3. Making copies visible to queries

**Decision**: one Glue Data Catalog database with two tables, `people_items` and
`courses_items`, partitioned by `day`. The finish run adds a day's partition only for a
complete export, pointing at that export's `data/` folder. It also removes partitions older
than 30 days.

**Rationale**: a copy is visible only once its partition exists (FR-004). Each export's folder
includes a random export ID, so Athena's "partition projection", which works out folders from
a pattern, cannot find it. A Glue crawler, which finds tables on its own, is billed per run.
The catalog's free allowance is a million objects and a million requests a month, and this
uses about a hundred of each.

## R4. Reading DynamoDB JSON

**Decision**: each table has one text column, `line`, holding one item as DynamoDB JSON. Queries
read fields with Athena's JSON functions, for example
`json_extract_scalar(line, '$.Item.status.S')`. The ready-made queries hide this.

**Rationale**: DynamoDB JSON wraps every value in its type (`{"S": "approved"}`), and items of
several kinds share each table, with nested lists of maps. Typed columns would need a deep,
fixed structure that breaks when a later spec adds a field. A text column reads any item, and a
missing field is just empty (spec edge case). Parquet is not an export format.

**Alternative considered**: a nightly step that rewrites copies into typed Parquet tables. Nicer
to query, but more code and storage. Left for later, as the spec says.

## R5. Repeats

**Decision**: each export request carries a client token made from the table and the day, so a
retried start run gets the same export back, not a second one. The finish run takes the newest
complete export for that table and day, and creates the partition or, if it exists, points it
at that export. A day therefore has exactly one copy of each item (spec edge case).

## R6. Query cost cap and results

**Decision**: one Athena workgroup, `hs-ssom-dev-analytics`, whose settings queries cannot
override. Results go to the analytics bucket's `results/` folder, encrypted with S3-managed
keys. Each query is stopped after reading **100 MB** (FR-009). The allowed minimum is 10 MB.
Athena engine version 3.

**Rationale**: Athena charges $5 per TB read, with a 10 MB minimum per query, so a query costs
about $0.00005. Thirty days of copies are tens of MB, so 100 MB stops only a mistake. Failed
queries and table definitions are not charged.

## R7. Keeping period

**Decision**: the finish run removes partitions older than 30 days. S3 removes `exports/` after
31 days, so a partition never points at deleted files, and `results/` after 30 days. Unfinished
uploads are removed after a day.

## R8. Failure email

**Decision**: the finish run reports metric `AnalyticsCopyFailure`, 1 or 0, each day. A new
alarm watches its maximum over one-hour periods and fires on a 1. Hours with no data count as
fine, because the metric arrives only once a day; a one-day period counting no data as failure
would not line up with the 10:00 run and could email every morning. The cost is that a job
which stops running altogether sends no email: the owner notices when `SHOW PARTITIONS` stops
gaining days. It uses the existing alert topic (FR-005).

**Cost**: the free ten alarm metrics are in use, so this one is $0.10 a month.

## R9. Permissions

**Decision**:

- The job's role can export only the people and courses tables, write only under `exports/`,
  and change partitions only in this database. It cannot read table items or copies.
- The permissions boundary gains the same actions, limited the same way.
- CI roles keep their denial of exports. They gain the reads and changes needed to manage the
  bucket, catalog, and workgroup, and a denial of every object in the analytics bucket, as for
  course files.
- The owner queries with their own console sign-in, which AWS manages. Nothing is added for it.

## R10. Region and plan

Everything is in the project's Region, `us-east-2`; the bucket must be in the same Region as
the tables. Athena, Glue, and DynamoDB are on the supported-services list for the free plan.
EventBridge Scheduler is already in use, with 14 million free runs a month.

## Not proven until the first release

1. The export's folder layout (`AWSDynamoDB/<export ID>/data/`) and gzip files read as text.
2. How long a few-MB export takes. Two hours is the expected margin.
3. The alarm firing on a reported failure and returning to OK an hour later, with no email on
   days the copy works.
