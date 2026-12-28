# Feature Specification: Production

**Feature Branch**: `014-production`

**Created**: 2026-12-22

**Status**: Approved by the owner on 2026-12-22, with the [plan](plan.md)'s ten decisions. The address was changed
later that day by the owner's decision (Clarifications). Not built

**Input**: User description: "Production environment: a first production site, released safely, used only by
the owner until a later spec opens it to students." The owner's decisions, scope, and closing conditions are
kept below under Assumptions, Out of Scope, and Done When.

## Clarifications

### Session 2026-12-22

- Q: Production is at a public address. Should sign-up there, by password and by Amazon, stay closed to everyone
  but the owner until spec 015 opens the site to students? → A: Yes, closed
- Q: Which of the three proposed constitution changes are approved? → A: None for now. After the plan, the owner
  approved the first and confirmed that the other two are
  [not needed](#constitution-conflicts-and-proposed-changes)
- After the plan, the owner accepted the architect's proposals, which also settle how these are read:
  - `restore` is the one exception to FR-018: it can remove data that came after the chosen time. It asks first and
    keeps the state it replaces.
  - FR-020 and FR-023 together give the owner 30 days to confirm a restore.
  - The first production release is checked at the assigned address only (FR-004, FR-025).
  - A `[fast ci]` version can get its full dev run only while it is the newest on `main` (Story 2).
- Later that day the owner wrote: "actually i want to leave DNS on squarespace for now. adjust plans for that".
- Q: DNS stays managed at Squarespace in every option. Today `hs-ssom.org` and `www` show "Coming Soon". What address
  should production use for now? → A: `app.hs-ssom.org`
  - Until then, this spec put production at `hs-ssom.org`, in place of "Coming Soon". FR-001 to FR-004 and Story 1
    now follow the new answer.
  - `hs-ssom.org`, `www`, the "Coming Soon" page, and the domain's DNSSEC setting stay exactly as they are. The owner
    only adds records for the new name, as for dev.
  - Moving to the bare name `hs-ssom.org` is a later change.

### Session 2026-12-27

- The owner decided that `hs-ssom.org` and `www.hs-ssom.org` no longer show "Coming Soon". Both permanently redirect to
  `https://app.hs-ssom.org`, by Squarespace's own domain forwarding.
  - This replaces the 2026-12-22 answer for those two names only. Story 1, the edge cases, FR-004, and Out of Scope now
    follow it. Production is still served only at `app.hs-ssom.org`, and the DNSSEC setting still stays as it is.
  - As set up that day, the forwarding does not keep the page asked for: every path leads to the home page.

## Why

Only dev exists. It can be torn down with all its data, so nothing real can be kept there. The school needs a
site at an address under its own name whose data is protected and which changes only when the owner decides.

**Features included** (constitution IX.6): this spec includes `prod` for specs 001 to 008 and 010 to 013. Notes
stay hidden, as spec 011 left them, and sign-up is closed to everyone but the owner (FR-006). The daily
analytics copies (spec 009) are not included.

## User Scenarios & Testing *(mandatory)*

**Production** is the new site, and **dev** is the present one. A **version** is one state of `main`. A **full
dev run** is a release of a version to dev in which every check and every browser test passed.

### User Story 1 - Open the site at an address of the school's own (Priority: P1)

A visitor types `app.hs-ssom.org` and gets the school's site.

**Why this priority**: Without a lasting address there is no production, and everything else protects what is behind it.

**Independent Test**: From a browser that has never visited the site, open each form of the address, with and
without a page path. Try to sign up as a stranger, by password and with Amazon. Then open dev.

**Acceptance Scenarios**:

1. **Given** any visitor, **When** they open `https://app.hs-ssom.org`, **Then** the home page loads over a
   secure connection with no browser warning.
2. **Given** any visitor, **When** they open the `http://` form or the address the hosting provider assigned,
   **Then** they arrive at `https://app.hs-ssom.org`, on the page they asked for.
3. **Given** production is live, **When** someone uses `dev.hs-ssom.org`, **Then** it works as before, with the
   same accounts and data, and sign-up there stays open.
4. **Given** a stranger on production, **When** they look for a way to sign up, **Then** they read that sign-up is not
   open yet, and the site does not ask for their name or email address to join.
5. **Given** a stranger who tries anyway, by password, with Amazon, or without using the pages, **When** the attempt
   reaches the site, **Then** it is refused, and no account, name, or email address is kept.
6. **Given** any visitor, **When** they open `hs-ssom.org` or `www.hs-ssom.org`, **Then** they arrive at
   `https://app.hs-ssom.org`. The page asked for need not be kept.

---

### User Story 2 - Release a tested version by hand (Priority: P1)

The owner chooses a version that passed on dev, reads what would change in production, and approves it. What
was tested is what goes live.

**Why this priority**: Production changes only when the owner decides, and only to something that works.

**Independent Test**: Try to release a version with a full dev run, one with only a fast release, and one that
is not on `main`. Only the first reaches the approval, and nothing changes before it is given.

**Acceptance Scenarios**:

1. **Given** a version with a full dev run, **When** the owner starts a production release of it, **Then** they
   see the version and the planned changes, and nothing has changed yet.
2. **Given** that release, **When** the owner approves it, **Then** exactly the changes shown are made, with the
   same built site that dev tested.
3. **Given** that release, **When** the owner rejects it or does nothing, **Then** production is unchanged.
4. **Given** a version released to dev with `[fast ci]`, or whose dev run failed, **When** the owner starts a
   production release of it, **Then** it is refused with the reason. After a full dev run of that version
   passes, it is accepted.
5. **Given** any pull request, **When** it is merged to `main`, **Then** production does not change.

---

### User Story 3 - Dev and production cannot touch each other (Priority: P1)

The owner releases, tears down, rebuilds, and tests dev without a thought for production.

**Why this priority**: Dev is where things are meant to break. That must never reach real data.

**Independent Test**: Record production's state, release dev and run its tests, and compare. Then, with the
access that dev releases and pull requests have, try to read and change production.

**Acceptance Scenarios**:

1. **Given** a running production, **When** dev is released, tested, torn down, or rebuilt, **Then** production's
   site, accounts, data, files, secrets, and settings are unchanged.
2. **Given** a production release, **When** it finishes, **Then** dev is unchanged.
3. **Given** a pull request, whatever its code does, **When** its checks run, **Then** it cannot read
   production's data, secrets, or stored settings.
4. **Given** an account on dev, **When** its owner tries to use it on production, **Then** it does not exist there.

---

### User Story 4 - Nothing deletes production's data by accident (Priority: P1)

No release or command can lose production's accounts, records, or course files by accident.

**Why this priority**: Keeping real data safely is the reason for production.

**Independent Test**: Prepare a release that would delete or replace each kind of stored data, and run teardown
and rebuild against production. Each is refused, and nothing is lost.

**Acceptance Scenarios**:

1. **Given** a release that would delete or replace production's accounts, records, or course files, **When** the
   owner starts it, **Then** it stops before asking for approval and says why.
2. **Given** production, **When** teardown or rebuild is run against it, **Then** it refuses, with no option to
   continue.

---

### User Story 5 - Go back in time (Priority: P2)

After a mistake, the owner returns the people, courses, and course files to how they were at a chosen time, or
puts back the version of the site that ran before.

**Why this priority**: Protection stops accidents by releases and commands, not a mistaken edit or delete on the
site, or a bad version.

**Independent Test**: With practice material, note the time, then change the owner's own record, a course, and a file,
and delete another file. Restore to that time and compare. Separately, return to the previous version and back.

**Acceptance Scenarios**:

1. **Given** a time in the last 30 days, **When** the owner follows the written steps, **Then** people, courses,
   and course files are as they were at that time, and agree with each other.
2. **Given** a class that an administrator deleted on the site 29 days ago, **When** the owner restores to just
   before the delete, **Then** its weeks, texts, syllabus, pictures, and documents all open again.
3. **Given** a restore to the wrong time, **When** the owner notices, **Then** they can still choose another time
   or return to the state before the restore.
4. **Given** a bad version in production, **When** the owner puts back the previous one, **Then** the site is that
   version again after their approval, and people, courses, and files are unchanged.

---

### User Story 6 - Know that it works (Priority: P2)

Each release checks the live site by itself, and the owner gets an email when production has a problem.

**Why this priority**: Without it, the owner hears of a fault from a visitor.

**Independent Test**: Release, and read the result of the checks. Then set off a test alert for each environment.

**Acceptance Scenarios**:

1. **Given** an approved release, **When** its changes are made, **Then** the live site is checked at
   `https://app.hs-ssom.org` without signing in, and the release shows as failed if a check fails.
2. **Given** a problem in production, **When** the alert email arrives, **Then** it says "prod" before the owner
   opens any link. An alert about dev says "dev".

---

### User Story 7 - Set it up and sign in for the first time (Priority: P2)

The owner follows one set of written steps, from no production at all to being signed in as its first
administrator.

**Why this priority**: It happens once, but nothing can be used before it.

**Independent Test**: The owner follows the steps in order, without help that is not written in them.

**Acceptance Scenarios**:

1. **Given** nothing of production exists, **When** the owner follows the steps in order, **Then** each step
   succeeds with what the earlier ones made, and they end signed in as administrator at
   `https://app.hs-ssom.org`.
2. **Given** the production site is registered with Amazon, separately from dev, **When** the owner chooses
   Continue with Amazon, **Then** they reach their production account.
3. **Given** sign-up is closed, **When** the owner follows the written way in, **Then** their own account is made, and
   sign-up is still closed to everyone else, during the step and after it.
4. **Given** an owner command that changes production, **When** it is run, **Then** it does nothing until the owner
   has typed production's name.

### Edge Cases

- **Someone types `hs-ssom.org` or `www`**: they are sent to `https://app.hs-ssom.org`, perhaps to the home page instead
  of the page they asked for.
- **Names take time to spread**: just after its record is added, `app.hs-ssom.org` may not open for some visitors. The
  owner is told to expect it.
- **A stranger chooses Continue with Amazon on the sign-in page**: they are told that sign-up is not open yet.
  Whatever Amazon sent about them is not kept.
- **A stranger tries the owner's email address**: they gain nothing, and the owner's account is unchanged.
- **The owner's account must be made again**, for example after a mistake in the first setup: the written way in works
  again.
- **`main` has moved on since the version was tested**: the owner can still release the tested one. Later versions
  do not come with it.
- **Production changed after the planned changes were shown**: the approved release stops, and a new one is needed.
- **A release fails halfway**: it says which steps were done. The owner can try again or put back the previous
  version, and no data is lost.
- **Two production releases are started**: they run one after the other, never together.
- **The previous version is older than the last data change**: it is put back only if it can work with the present
  data. If it cannot, the owner is told before approving.
- **Someone lost access or a role after the chosen time**: a restore would give it back. The steps make the owner
  check this before the site is used again. It matters once the site is open to others.
- **Someone joined after the chosen time**: their record is gone after a restore. They have no access until an
  administrator approves them.
- **A restore to a time before the owner was administrator**: the first-administrator step works again.
- **A person asks for their details to be deleted**: kept history still holds them until it expires (FR-023).
- **Dev uses up something the whole AWS project shares**, such as a spend limit that pauses it: this can affect
  production, and is on the list in FR-015.

## Requirements *(mandatory)*

### Functional Requirements

**The site**

- **FR-001**: Production MUST be reachable at `https://app.hs-ssom.org`, its one main address.
- **FR-002**: The `http://` form and any address the hosting provider assigns MUST lead to the main address and keep
  the page asked for.
- **FR-003**: `dev.hs-ssom.org` MUST keep working unchanged, and security rules set for production's name MUST
  NOT be applied to other names under the domain.
- **FR-004**: The domain and its records MUST stay at Squarespace, and its declaration that it sends no mail MUST
  be kept. `hs-ssom.org` and `www.hs-ssom.org` MUST permanently redirect to `https://app.hs-ssom.org`, by Squarespace's
  forwarding; the page asked for need not be kept. The DNSSEC setting MUST stay as it is. Apart from that forwarding, the
  owner only adds records for `app.hs-ssom.org`. The record that leads visitors to production MUST be added only once
  the site works, by written steps that include a way back.
- **FR-005**: Production MUST offer the features listed under "Why", with notes hidden and sign-up closed
  (FR-006), and no others.
- **FR-006**: Until a later spec opens it, sign-up on production MUST be closed to everyone but the owner, by
  password and by Amazon. The service MUST refuse it, not only the pages. Strangers MUST be told that sign-up is
  not open yet. The site MUST NOT ask for their names or email addresses to sign up, and MUST NOT keep any, in
  logs either. Sign-up on dev MUST stay as it is.
- **FR-034**: The words that strangers see in place of sign-up MUST be approved by the owner before they are built.

**Releasing**

- **FR-007**: A production release MUST start only when the owner starts it, for a version they choose. Nothing
  else, including a merge, a dev release, or a schedule, may start one.
- **FR-008**: A release MUST be refused unless the version is on `main` and has a full dev run. A `[fast ci]`
  release MUST NOT count as one.
- **FR-009**: The site and service released MUST be the same build that the full dev run tested. Only settings that
  must differ between environments, such as the address and whether sign-up is open, may differ.
- **FR-010**: Before approval, the owner MUST see the version, the version now live, and the planned changes. After
  approval, only those changes may be made.
- **FR-011**: The approval MUST be impossible to skip, for administrators too, and MUST be in force before
  anything is able to change production.

**Separation**

- **FR-012**: Production MUST have its own accounts, data, files, secrets, and stored settings.
- **FR-013**: Dev's releases, teardown, rebuild, tests, and running site MUST NOT be able to read or change
  production, and the reverse.
- **FR-014**: Pull requests MUST NOT be able to read production's data, secrets, or stored settings, including any
  kept with the setup that both environments share.
- **FR-015**: Where the hosting provider makes it impossible to rule out an effect between dev and production, it
  MUST be written down, and the owner MUST accept it before the first production release.

**Protecting data**

- **FR-016**: A production release that would delete or replace accounts, records, or course files MUST be refused.
  The override that dev has for this MUST NOT exist for production.
- **FR-017**: Teardown and rebuild MUST refuse production.
- **FR-018**: Every other owner command that could delete production's data MUST refuse production.

**Recovery**

- **FR-019**: The owner MUST be able to return people, courses, and course files, together, to any time in the last
  30 days, or since production began if that is later.
- **FR-020**: A restore MUST keep the state it replaces until the owner confirms the result.
- **FR-021**: A restore MUST NOT give anyone access without the owner's check. The steps MUST show what to check.
- **FR-022**: The owner MUST be able to put back the previous version of the site, with the same approval as a
  release and without changing data. That version MUST stay available however long ago it was released.
- **FR-023**: History kept for recovery MUST be private to the owner, and MUST expire at most 35 days after the
  data was changed or deleted.
- **FR-024**: Both kinds of recovery MUST be written down and practised once in production before this spec is
  closed.

**Knowing it works**

- **FR-025**: Each release, and each return to a previous version, MUST check the live site without signing in: the
  home page, the forms of the address, and that the service refuses someone who is not signed in.
- **FR-026**: Production MUST have no test users. Browser tests that sign in MUST run only on dev.
- **FR-027**: The owner MUST get an email when production's site or sign-in stops working or its service fails.
  Each email about one environment MUST name that environment in its subject.
- **FR-028**: The cost alert MUST cover dev and production together and warn when the month's actual or expected
  cost passes USD 5 before credits.

**First use and owner commands**

- **FR-029**: Written steps MUST take the owner from nothing to being signed in as the first administrator,
  including the name records, the first release, the alert email, Amazon, and how the owner gets an
  account while sign-up is closed (FR-006). No step may need something that only a later step makes.
- **FR-030**: Continue with Amazon MUST be registered for production separately from dev, with its own secret.
- **FR-031**: The owner commands needed for this spec MUST work on production: showing its status, making the first
  administrator, showing a person, and setting up Amazon. One that changes production MUST first make the owner
  type production's name.
- **FR-032**: Commands for test users and for loading prepared classes MUST refuse production.
- **FR-033**: No account ID, email address, assigned address, or storage name of production may appear in the
  repository or in public release output.

### Out of Scope

Serving production at the bare name `hs-ssom.org` or at `www`, which only redirect (FR-004); opening sign-up on production; real
students' details; privacy wording and self-service account deletion; a new email sender; the daily analytics copies
(spec 009); copying data from dev; loading prepared classes into production; a staging environment.

### Access Patterns

None new on the site. Production serves the same features as dev, with the same reads and writes, so the access
patterns of specs 001, 004 to 006, 010, and 013 apply unchanged. Closed sign-up only refuses, and stores nothing
about the person. A restore is not a request on the site: the owner reads and writes back all people, courses, and
files at once, a few times a year at most, with no filter or order.

### Key Entities

- **Version**: one state of `main`, with its dev result (full, fast, or failed) and the build that dev tested.
- **Production release**: a version, its planned changes, the owner's approval, and the result of each step.
- **Kept history**: the earlier states of people, courses, and course files that a restore can return to.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of the tested forms of the address, each with and without a page path, end on the secure main
  address and the right page, in current desktop and mobile browsers.
- **SC-002**: In tests, 100% of releases of a version that does not qualify are refused, and 0 changes reach
  production without the owner's approval.
- **SC-003**: After a dev release with its tests, 0 differences are found in production.
- **SC-004**: 100% of tested attempts by dev or a pull request to read or change production are refused, apart from
  those the owner accepted under FR-015.
- **SC-005**: 100% of tested releases and commands that would lose production's data are refused.
- **SC-006**: In the practised restore, 100% of the compared people, courses, and files match the chosen time. The
  time it took is recorded.
- **SC-007**: In the practised return to the previous version, the site is that version again and 0 records or files
  differ. The time it took is recorded.
- **SC-008**: A test alert from production reaches the owner within 15 minutes and names production.
- **SC-009**: The owner completes the first setup from the written steps alone.
- **SC-010**: Dev and production together cost at most USD 5 for the month before credits.
- **SC-011**: In tests of every way to sign up on production, 100% of attempts by anyone but the owner are refused,
  and 0 names or email addresses are kept.

### Done When

The owner is signed in as administrator at `https://app.hs-ssom.org`, a second release has gone through the full
path, a restore and a return to the previous version have both been practised, a test alert has reached the owner, and
a dev release has left production unchanged.

## Cost Impact

USD 5 a month before credits, for dev and production together, is the owner's ceiling. The figures below are
planning targets, **not a checked price estimate**; the plan checks them against current prices (I.1).

**Billable dimensions touched**: production's own requests, processing time, records, files, and logs; alarms,
because dev already uses the whole free allowance; continuous backup of records; earlier copies of course files
for 30 days; kept builds of earlier versions; and regular checks of the live site.

| Scenario | Target expected cost per month, dev and production together |
|----------|--------------------------------------------------------------|
| Idle: production deployed, no visitors | Under USD 3. Production's alarms are the largest part, roughly USD 1 |
| Light load: the owner, with up to 1 GB of course files | At most USD 5 |

If the plan's estimate passes USD 5, work stops and the owner decides. The budget alert only sends an email. It
does not stop spending.

## Constitution Conflicts and Proposed Changes

This spec first proposed three changes. After the plan, the owner settled them on 2026-12-22.

| # | Rule | Requirements affected | Result |
|---|------|-----------------------|--------|
| 1 | I.5: every experiment can be destroyed with a single command | **FR-017** (teardown and rebuild refuse production) | **Approved.** Constitution 2.2.0 adds: "`prod` is not an experiment. Teardown and rebuild MUST refuse it. Removing it needs the owner's written decision." |
| 2 | II.5: every pull request runs a `plan` | **FR-014** (pull requests cannot read production's stored settings) | **Not needed.** The owner confirmed that a plan of production from an empty state meets II.5 on pull requests. The plan against the real state runs in the release and is shown before approval ([research R5](research.md)) |
| 3 | II.5: changes are applied only from `main` through CI, apart from four listed operations | **FR-019**, **FR-020**, and the restore in **FR-024** | **Not needed.** The owner confirmed that a restore, which changes data and no resource, is not an "apply" |

## Assumptions

Decided by the owner on 2026-12-22:

- Production is in the same AWS project as dev.
- The domain and its records stay at Squarespace.
- Production's address is `app.hs-ssom.org` for now.
- Production has no test users.
- The cost ceiling is USD 5 a month before credits, and the budget alert changes to match.
- Production is not an "experiment". Constitution 2.2.0 says so (I.5).
- Sign-up on production is closed to everyone but the owner until spec 015.

Added while writing this spec:

- A restore returns everything to one time. Bringing back a single class or file, while keeping later changes to
  the rest, is not promised.
- A restore covers the site's records of people: status, roles, placement, and history. Sign-in accounts and
  passwords are protected from deletion (FR-016) but are not returned to an earlier time.
- The site may be closed to use while a restore runs. No time limit is set; the practice shows how long it takes.
- "This cannot be undone" stays on the site's delete pages. It is true for the person deleting, because only the
  owner can restore, and only everything at once. The operations guide says what the owner can do.
- The 5 extra days in FR-023 leave room for history that does not expire to the day.
- The practice material is made by hand in production and holds no one's real details but the owner's.
- Production shows the same pages as dev, including the present privacy page, until the later spec. Only what
  invites people to sign up differs.
- The sign-in page stays, with Continue with Amazon, because the owner uses both. If a stranger uses Amazon there,
  Amazon may send their details before the site can refuse. The site then keeps none of them.
- Alert, verification, and approval emails keep their present senders.

## Dependencies

- **Squarespace**: the owner can add records for a name under the domain there, as was done for dev.
- **Spec 002**: dev's name and the rules for the domain. Its rule that `hs-ssom.org` and `www` are left unchanged
  still holds.
- **Specs 001, 004, 005, 006, and 010** left production out. This spec includes it. Specs 004 and 006 let anyone
  sign up. Production does not, until a later spec. Real students' details, which spec 004 also left to a later
  decision, still wait.
- **Spec 013**: a delete leaves nothing behind. In production, what was deleted now stays in the kept history until
  it expires. Its checks on dev are still open, and need to pass before production has it.
- **ADR 0011** records that dev's releases can reach some things outside dev. FR-013 and FR-015 need this narrowed
  or accepted before the first production release.
- **A later spec (015)** opens sign-up and production to students: privacy, account deletion, and an email sender.
