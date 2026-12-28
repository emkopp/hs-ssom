# Feature Specification: Approval Queue, Roles, and Admin Section

**Feature Branch**: `004-roles-and-admin`

**Created**: 2026-12-08

**Status**: Closed by the owner on 2026-12-09. Some checks have no recorded result
([record](verification.md#close-2026-12-09))

**Input**: User description: "add /admin section and the data driven role selection. I want to
be able to let people that sign up just go into a queue for approval by an admin. I also want
to assign roles and access to people. the roles that I want to start with are student, guest,
and administrator, and teacher. the guest will have certain access in the ui and backend the
student will have class and year level access, teacher will have class and year access with
some teacher tools eventually, and the administrator will have all the different types of
access. I would also like to create a role for support which will have a way to switch to all
the other modes and impersonate people to help with problems."

## Clarifications

### Session 2026-12-08

- Q: What are "class" and "year level"? → A: Year is the level (first, second, and so on).
  Class is the intake group, such as "2026-27". A student has one of each. A teacher can have
  several.
- Q: What can support do while impersonating? → A: Look only, with the member's private notes
  hidden.
- Q: What does "data driven" cover? → A: Who has which role is data that administrators
  change. What each role allows changes only through a release.

## User Scenarios & Testing *(mandatory)*

"Applicant" means someone who has an account that no one has approved yet. "Member" means
someone whose account is approved. "Owner" means the person who runs this project.

### User Story 1 - Sign up and wait for approval (Priority: P1)

Anyone can sign up. Until an administrator approves them, they can use only the public pages
and a page that says their request is waiting. An administrator reviews the queue in the
admin section and approves or declines each person.

**Why this priority**: It replaces today's list of pre-approved addresses, which only the
owner can edit, and every later story needs members and an administrator.

**Independent Test**: Sign up with a new address, confirm that notes are unavailable, approve
the request as an administrator, and confirm that the person can then use the site.

**Acceptance Scenarios**:

1. **Given** a visitor with no account, **When** they sign up, prove control of their address,
   and give their name, **Then** their request appears in the approval queue and they see that
   it is waiting.
2. **Given** an applicant, **When** they try to reach any member or admin feature, directly or
   through the screen, **Then** they are refused and no member data is shown.
3. **Given** a waiting request, **When** an administrator approves it and chooses a role,
   **Then** the person has that role's access without signing up again.
4. **Given** a waiting request, **When** an administrator declines it, **Then** the person is
   told their request was not approved and gets no member access.
5. **Given** someone who is not an administrator or support, **When** they open the admin
   section, **Then** they are refused.
6. **Given** a new environment, **When** the owner follows the documented steps, **Then** a
   chosen account becomes the first administrator.
7. **Given** an account that existed before this feature, **When** it is released, **Then** the
   person keeps their access to their notes without joining the queue.

---

### User Story 2 - Assign roles and control access (Priority: P2)

An administrator finds a member, gives or removes roles, and can suspend or restore them.
What each member sees and can do follows their roles.

**Why this priority**: It is what makes the roles mean something. Approval alone already
delivers value without it.

**Independent Test**: Give a member a role, confirm the screen and the service both change,
remove it, and confirm the access is gone.

**Acceptance Scenarios**:

1. **Given** a member, **When** an administrator changes their roles, **Then** the change
   applies to that person's next action, within one minute, without them signing out.
2. **Given** a member without a role's access, **When** they request that access by any route,
   **Then** the service refuses, whatever the screen shows.
3. **Given** a member with two roles, **When** they use the site, **Then** they have the access
   of both.
4. **Given** the only remaining administrator, **When** anyone tries to remove that role or
   suspend them, **Then** the change is refused.
5. **Given** a suspended member, **When** they take any action, **Then** it is refused, and
   their data is kept.
6. **Given** any approval, decline, role change, or suspension, **When** an administrator
   views that person, **Then** they see who made it and when.

---

### User Story 3 - Place students and teachers in a class and year (Priority: P3)

An administrator places students and teachers by class and year level, so that later features
can show them the right material.

**Why this priority**: No class material exists yet, so this prepares access that later
features use.

**Independent Test**: Place a student, confirm they and an administrator see the placement,
and confirm that a request limited to another class or year is refused.

**Acceptance Scenarios**:

1. **Given** a student or teacher, **When** an administrator sets their class and year,
   **Then** the member and the administrator see it. A student has one placement; a teacher
   can have several.
2. **Given** the member list, **When** an administrator filters by class and year, **Then**
   only matching members are listed.
3. **Given** a student placed in one class and year, **When** they ask for something limited
   to another, **Then** they are refused.
4. **Given** an administrator, **When** they add a new class or year level, **Then** it can be
   chosen for placements without a release.

---

### User Story 4 - Help someone as support (Priority: P4)

A person with the support role can see the site as another role would, or as one particular
member, to work out a problem.

**Why this priority**: It is the most sensitive ability and depends on all the others.

**Independent Test**: As support, view as a role and then as a member, confirm what is shown
matches, confirm the limits below, return, and read the record of it.

**Acceptance Scenarios**:

1. **Given** a support user, **When** they switch to view as a role, **Then** the screen and
   the service allow only what that role allows.
2. **Given** a support user, **When** they start impersonating a member, **Then** every page
   shows clearly who is being impersonated and offers a way to stop.
3. **Given** an impersonation, **When** it has lasted 30 minutes, **Then** it ends by itself.
4. **Given** a support user, **When** they try to impersonate an administrator or another
   support user, **Then** it is refused.
5. **Given** any impersonation, **When** an administrator reviews the records, **Then** they
   see who impersonated whom, and when it started and ended.
6. **Given** an impersonation, **When** the support user tries to change anything as that
   member, by any route, **Then** it is refused.
7. **Given** an impersonation, **When** the support user opens the member's notes, **Then** no
   note text is shown or sent to them.

### Edge Cases

- A sign-up that never proves control of its address does not enter the queue.
- An applicant who signs up again, or signs in while waiting, creates no second request.
- Two administrators act on the same request at once: the first decision stands and the second
  administrator is told what happened.
- A declined person can be approved later by an administrator.
- Open sign-up can be abused with many requests: the queue stays usable page by page, and a
  flood does not give anyone access.
- The sign-up service limits how many verification messages it sends each day; a person who
  gets none can ask again later.
- A role is removed while its page is open: the next action is refused with a clear message.
- A support user cannot give themselves or anyone else a role, approve requests, or change
  account details while impersonating.
- Names that contain markup are shown as plain text.

## Requirements *(mandatory)*

### Functional Requirements

**Sign-up and approval**

- Production keeps sign-up closed to everyone but the owner until a later spec opens it
  ([spec 014](../014-production/spec.md)); "anyone" below is true on dev.
- **FR-001**: Anyone MUST be able to sign up and prove control of their email address. The
  pre-approved address list MUST no longer decide who may sign up.
- **FR-002**: A new account MUST start as waiting, with no member or admin access.
- **FR-003**: An applicant MUST give their name before entering the queue.
- **FR-004**: Administrators MUST be able to see waiting requests, oldest first, with name,
  email address, and date, and approve (choosing a role) or decline each.
- **FR-005**: Waiting and declined people MUST see their status when signed in.
- **FR-006**: Accounts that exist when this is released MUST become approved members with the
  guest role and keep their data.

**Roles and access**

- **FR-007**: The starting roles MUST be guest, student, teacher, administrator, and support.
- **FR-008**: A member MUST have one or more roles, and their access is everything any of them
  allows.
- **FR-009**: Who has which role MUST be stored as data that administrators change in the
  admin section, taking effect without a release.
- **FR-010**: What each role allows MUST change only through a release. The site MUST NOT
  offer creating roles or editing their abilities.
- **FR-011**: The service MUST check access on every protected request. Hiding things on
  screen is not enough.
- **FR-012**: At this release, access MUST be as follows. Later features add to it.

  | Ability | Waiting | Guest | Student | Teacher | Administrator | Support |
  |---------|---------|-------|---------|---------|---------------|---------|
  | Public pages and own status | Yes | Yes | Yes | Yes | Yes | Yes |
  | Own notes | No | Yes | Yes | Yes | Yes | Yes |
  | Class and year placement | No | No | Yes | Yes | All | All, to view |
  | Admin section | No | No | No | No | Yes | View only |
  | Approve people and change roles | No | No | No | No | Yes | No |
  | Impersonate and view as a role | No | No | No | No | No | Yes |

- **FR-013**: Only administrators MUST be able to give or remove the administrator and support
  roles. At least one administrator MUST always remain.
- **FR-014**: Administrators MUST be able to suspend and restore a member.
- **FR-015**: The owner MUST be able to create the first administrator with documented steps.
  No address or name may be stored in the source code repository.

**Admin section**

- **FR-016**: The admin section MUST be at the site's `/admin` address and offer the queue, a
  member list searchable by email address and filterable by role, class, and year, and each
  member's detail.
- **FR-017**: The admin section MUST follow the site's brand style and meet the same
  accessibility and narrow-screen standard as the rest of the site.

**Support**

- **FR-018**: Support MUST be able to view the site as any role and impersonate any member who
  is not an administrator or support user, within the limits in User Story 4. Impersonation
  and viewing as a role MUST be look-only and MUST NOT reveal anyone's note text.
- **FR-019**: Impersonation MUST NOT use or reveal the member's password.

**Classes and years**

- **FR-023**: Administrators MUST be able to maintain the lists of classes and year levels,
  and place a student in one of each and a teacher in one or more.

**Records and wording**

- **FR-020**: Every approval, decline, role or placement change, suspension, and impersonation
  MUST be recorded with who, whom, what, and when. These records MUST NOT be editable in the
  site.
- **FR-021**: Operating logs MUST NOT contain names, email addresses, or note text.
- **FR-022**: Site text that says access needs an approved email address MUST be replaced
  with wording the owner approves.

### Access Patterns

Required by the constitution (IV.1) before any data design.

| ID | Who | Reads or writes what | How often | Filter | Sort order |
|----|-----|----------------------|-----------|--------|------------|
| AP-1 | The service | Reads the caller's status, roles, and placement | Every protected request | The caller | None |
| AP-2 | Applicant | Writes their own request | About 20 a month | The caller | None |
| AP-3 | Administrator | Reads waiting requests | About 100 a month | Status is waiting | Oldest first |
| AP-4 | Administrator | Reads members | About 200 a month | None, or role, or class and year | Name |
| AP-5 | Administrator | Finds one person | About 50 a month | Exact email address | None |
| AP-6 | Administrator | Changes one person's status, roles, or placement | About 50 a month | One person | None |
| AP-7 | Administrator | Reads one person's change records | About 30 a month | One person | Newest first |
| AP-8 | Support | Starts and ends an impersonation, and reads the member's view | About 10 a month | One person | None |
| AP-9 | Administrator | Reads and changes the lists of classes and years | A few times a month | None | Name |

### Key Entities

- **Person**: An account with a name, a verified email address, and a status: waiting,
  approved, declined, or suspended.
- **Role**: A named set of access. A person can hold several.
- **Class**: An intake group, such as "2026-27".
- **Year Level**: A stage of study, such as first or second year.
- **Placement**: A class and year level held by a student (one) or a teacher (one or more).
- **Change Record**: Who did what to whom, and when.
- **Impersonation Session**: A support user acting in a member's view, with a start and an end.

### Out of Scope

- Teacher tools, class material, lessons, and grades
- Email or other notices to applicants and administrators
- Self-service account deletion
- Sign in with Google
- The prod environment

## Cost Impact

Planning targets, **not a checked price estimate**; the plan confirms them (I.1).

**Billable dimensions touched**: requests and their processing time, including an access check
on each protected request; reads, writes, and storage of people and change records; monthly
active users and verification messages, which open sign-up lets strangers add to; operating
logs and alarms.

| Scenario | Target expected cost per month |
|----------|--------------------------------|
| Idle | No new fixed charges; near USD 0 |
| Light load: up to 50 people and the volumes above | Under USD 1 before any credits |

## Success Criteria *(mandatory)*

- **SC-001**: A person can sign up and reach the waiting page in under 3 minutes, not counting
  time waiting for a verification message.
- **SC-002**: An administrator can approve a waiting person in under 1 minute.
- **SC-003**: In tests of every role against every protected ability, 100% of results match
  the access table, including requests made without the screen.
- **SC-004**: A role change or suspension takes effect within 1 minute.
- **SC-005**: 100% of impersonations and access changes appear in the records.
- **SC-006**: Existing members find all their earlier notes after the release.
- **SC-007**: Cost before credits stays at or below USD 1 for the month.

## Assumptions

- The audience is still the dev environment: the owner and testers. Real students' details are
  not entered until a later decision covers privacy and the prod environment.
- Administrators check the queue themselves.
- Guest is a member with the least access. It is different from waiting.
- Support can see the admin section but not change anything in it.
- Teachers have the same abilities as students plus nothing more until teacher tools exist,
  apart from being placed in a class and year.

## Dependencies

- Spec 001's sign-up and sign-in. This feature replaces its approved-address rule (FR-004
  there).
- Spec 003's brand style.
