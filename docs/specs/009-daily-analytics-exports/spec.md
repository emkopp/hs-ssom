# Feature Specification: Daily Analytics Exports

**Feature Branch**: `009-daily-analytics-exports`

**Created**: 2026-12-10

**Status**: Draft

**Input**: User description: "Is there a process that I could implement that would pull the data
out of Dynamo on a daily basis and put it in a structure that I could query over and do analytics
on cheaply? ... yes, start the spec for daily analytics exports." Discussed approach: a daily copy
of the People and Courses data into private storage, queried with SQL; Notes left out because they
are people's private notes; old copies deleted after a set time; near-zero cost.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ask questions of the site's data (Priority: P1)

The owner writes a SQL query against yesterday's copy of the site's data and gets an answer, such
as how many students are placed in each class and year, without touching the live site.

**Why this priority**: This is the whole point of the feature. The live data is designed for the
site's own lookups and cannot answer questions that cut across people, classes, and courses.

**Independent Test**: The morning after release, run each ready-made query and check its answer
against what the admin pages show.

**Acceptance Scenarios**:

1. **Given** a copy made today, **When** the owner asks how many approved students are placed in
   each class and year, **Then** the answer matches the people and placements shown in the admin
   section at the time of the copy.
2. **Given** a copy, **When** the owner asks how long people waited between joining the approval
   queue and being approved or declined, **Then** each decided person is listed with their wait.
3. **Given** a copy, **When** the owner asks which changes were made to people in the last 30
   days, by whom, **Then** each change record is listed with who made it, what changed, and when.
4. **Given** a copy, **When** the owner asks how many sections, texts, and documents each course
   has, **Then** the counts match the course pages.
5. **Given** any query, **When** it runs, **Then** the live site's data is not read or changed and
   the site works as usual.

---

### User Story 2 - A fresh copy every day, without effort (Priority: P2)

Each day the site's People and Courses data is copied automatically. The owner is told by email
if a day's copy fails.

**Why this priority**: Questions are only useful if the data is recent, and a silent failure would
lead to wrong answers.

**Independent Test**: Over three days, check that a new dated copy appears each day, and force one
copy to fail to see the email arrive.

**Acceptance Scenarios**:

1. **Given** the feature is released, **When** a day passes, **Then** a new copy for that date
   exists and queries can choose the latest copy or a copy for a given date.
2. **Given** a day's copy fails or does not finish, **When** the failure is detected, **Then** the
   owner gets an email, and queries still use the last complete copy.
3. **Given** a copy is still being made, **When** the owner runs a query, **Then** it reads only
   complete copies.

---

### User Story 3 - Old copies are removed (Priority: P3)

Copies older than the keeping period are deleted on their own, so personal data is not kept
longer than needed.

**Why this priority**: It limits how long personal data exists outside the live site, and keeps
storage cost flat.

**Independent Test**: Check that no copy older than the keeping period exists.

**Acceptance Scenarios**:

1. **Given** a copy older than 30 days, **When** the daily clean-up runs, **Then** that copy is
   gone.
2. **Given** a person is removed from the live data, **When** 30 days pass, **Then** no copy
   holds them.

### Edge Cases

- A table is empty: the copy is still made, and queries return no rows rather than an error.
- Items gain new fields in a later spec: queries over older copies still run, with the new fields
  empty.
- Two copies are started for the same day (for example, a retry): queries still see each item
  once for that date.
- A copy is made during heavy site use: the site's speed and error rates do not change.
- The environment is torn down: all copies and query results are removed with it.
- A query reads a lot of data by mistake: the cost of any single query is capped.

## Requirements *(mandatory)*

### Functional Requirements

**Daily copy**

- **FR-001**: Once a day, at a fixed time, the system MUST copy every item of the People data
  (profiles, change records, class and year lists, and other items) and the Courses data
  (outlines and texts) into private storage, in a folder for that date.
- **FR-002**: The copy MUST NOT include the Notes data or the approved-emails data.
- **FR-003**: Making a copy MUST NOT slow the site, use the capacity the site needs, or change any
  live data.
- **FR-004**: A copy MUST become visible to queries only when it is complete.
- **FR-005**: If a day's copy fails or has not finished within a set time, the owner MUST be
  emailed through the site's existing alarm email.

**Querying**

- **FR-006**: The owner MUST be able to query the copies with SQL, including joining people,
  placements, classes, years, and courses, and choosing the latest copy or a given date.
- **FR-007**: The owner MUST run queries in the AWS console's query editor (the owner's choice).
  The site gets no new page or API.
- **FR-008**: Ready-made queries MUST be provided for the four questions in User Story 1, saved so
  the owner can pick them in the query editor. They are defined in code, not made in the console.
- **FR-009**: Each query MUST have a cost cap that stops it if it reads far more data than the
  copies hold.

**Privacy and safety**

- **FR-010**: Copies and query results MUST be private, encrypted, and reachable only by the owner
  and the daily copy job. Nothing about them is public, and they MUST NOT be reachable through the
  site.
- **FR-011**: Copies MAY hold people's names and email addresses as stored (the owner's choice),
  protected by FR-010 and FR-012.
- **FR-012**: Copies and query results older than 30 days MUST be deleted automatically.
- **FR-013**: Nothing about the copies (addresses, names, IDs, or storage names) may appear in the
  repository, its logs, or test output.
- **FR-014**: The copies MUST be removed by the environment's single teardown command.

### Out of Scope

Live or same-day data, dashboards or charts, reports emailed on a schedule, the Notes data,
copying the course document files, changing the live tables' design, letting anyone but the owner
query, and prod.

### Access Patterns

| ID | Who | What | How often |
|----|-----|------|-----------|
| AP-1 | Daily copy job | Read every People item and every Courses item as one copy, without using the site's read capacity | Once a day |
| AP-2 | Owner | Ad-hoc SQL over one day's copy, joining people, placements, lists, and courses; filters by status, role, class, year, and date; sorted as the query asks | A few times a week |
| AP-3 | Clean-up | Delete copies and query results older than 30 days | Once a day |

The site's own reads and writes are unchanged. No request path reads every item of a table.

### Key Entities

- **Daily copy**: everything in the People and Courses data at one point in time, labeled with its
  date. Complete or not yet complete.
- **Query table**: a description of a copy's items that lets SQL treat people, change records,
  class and year lists, outlines, and texts as tables.
- **Ready-made query**: a saved SQL query for one of the User Story 1 questions.
- **Query result**: the answer to one query, kept for 30 days.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Each of the four User Story 1 questions is answered by one ready-made query in under
  a minute.
- **SC-002**: On at least 29 of 30 days, a complete copy for that day exists within 2 hours of its
  start time, and every day the job reports a missed copy produces an email. (A job that does not
  run at all sends no email; see [research R8](research.md#r8-failure-email).)
- **SC-003**: No copy or query result older than 30 days exists at any time.
- **SC-004**: The site's error alarms and health checks show no change on days with a copy
  compared with days without.
- **SC-005**: Added monthly cost stays under $0.50 at today's data size and a few queries a week.

## Cost Impact

Billable dimensions touched (exact prices confirmed in the plan for the project's Region):

- **Continuous backup** on the People and Courses data, which the daily copy needs. Billed per GB
  stored each month. Both tables are a tiny fraction of a GB.
- **Each daily copy**, billed per GB copied: about 30 copies a month of a few MB each.
- **Storage** of up to 30 days of copies and query results: a few hundred MB at most.
- **Queries**, billed by data read. Each query reads only a few MB, with a cap per query.
- **The daily job**: one short function run and one scheduled trigger a day.
- **The failure alarm**: one more alarm on the existing alarm email.

Expected added monthly cost: about $0.15 at idle and at light load (a few queries a week), most
of it the alarm. See [plan.md](plan.md#7-cost-impact) for current prices.

## Assumptions

- The owner chose the approach: the database's built-in daily copy to private file storage, a
  catalog that describes the copies as tables, and a serverless SQL query service. These are new
  managed services, so the plan needs an owner-approved decision record (constitution III.5).
- The owner raised the need for ad-hoc reporting (constitution IV.7) and chose to meet it with
  copies rather than a relational database. The live data stays as it is.
- The copy needs continuous backup on the People and Courses data, which is off today to avoid
  its storage charge. Turning it on also lets those tables be restored to an earlier time, which
  is a side benefit and not part of this spec's tests.
- The copy runs at 08:00 UTC, early morning in the United States.
- The keeping period is 30 days.
- Only the owner queries. Other administrators keep using the admin section.
- Running a query in the console only reads the copies and saves a result file, so it fits the
  rule that the console is read-only (constitution II.1). Everything the queries need, including
  the ready-made queries, is defined in code.
- With no new page or API, this spec's end-to-end slice (constitution VIII.2) is the daily job,
  its storage, its alarm, and the ready-made queries, deployed through the normal release.
- Copies hold item fields as stored, so queries reach some fields through their stored type (for
  example, a status read as text). The ready-made queries hide this. Converting copies into a
  cleaner form is left for later.
- Course document files are not copied: the outlines already hold each document's title, type,
  and size.
- Deploys to dev only, like the rest of the site.

## Delivery

One pull request covering the decision record, infrastructure, the daily job, the alarm, the
ready-made queries, tests, and the cost note.
