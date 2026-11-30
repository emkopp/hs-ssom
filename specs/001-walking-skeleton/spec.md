# Feature Specification: Walking Skeleton

**Feature Branch**: `001-walking-skeleton`

**Created**: 2026-11-28

**Status**: Draft (clarifications resolved)

**Input**: User description: "Specify the walking skeleton feature. Goal: prove the full path
from a user's browser to the database and back, deployed through CI, with the smallest
possible functionality." The input also gave a user story, scope, exclusions, and success
criteria, all carried into this document.

A walking skeleton is the smallest working version that connects every part of the system and
is delivered the same way real features will be. Its purpose here is to prove that the whole
path works, from the user's browser to stored data and back.

## Clarifications

### Session 2026-11-28

- Q: What does "within the free tier" mean? → A: The owner pays nothing. Account credits may
  cover small charges.
- Q: Who can sign up for the dev environment? → A: Only people using an email address the
  owner has approved. They sign up themselves.
- Q: Is "forgot password" included? → A: Yes. Users reset their own passwords.
- Q: Ready-made sign-in pages, or custom pages so that sign-up never reveals an existing
  account? → A: Ready-made pages. Sign-up may reveal that an address is already registered.
- Q: Where is the source code hosted? → A: A public repository, so that release approval and
  merge blocking are available on a free plan.
- Q: Are partial failure alerts acceptable for password reset and sign-up? → A: Yes, within
  the limits stated in FR-020.

## User Scenarios & Testing *(mandatory)*

"Visitor" means anyone using the site. "Owner" means the person who runs this project.

### User Story 1 - Keep a note across a refresh (Priority: P1)

As a signed-in visitor, I can add short notes to a personal list and see them after
refreshing the page, so I know the whole stack works.

**Why this priority**: This is the point of the feature. It proves a complete round trip from
the browser to stored data and back, for a known user.

**Independent Test**: Create an account, sign in, add a note, refresh the page, and confirm
the note is still listed. Sign in as a second user and confirm the note is not visible.

**Acceptance Scenarios**:

1. **Given** a visitor with an approved email address and no account, **When** they sign up
   with that address and a password and verify the address, **Then** they can sign in.
2. **Given** a signed-in visitor with no notes, **When** they open their list, **Then** they
   see a message that there are no notes yet and a way to add one.
3. **Given** a signed-in visitor, **When** they add a note, **Then** it appears at the top of
   their list.
4. **Given** a signed-in visitor with several notes, **When** they refresh the page, **Then**
   they are still signed in and see the same notes, newest first.
5. **Given** two users who each have notes, **When** either views their list, **Then** they
   see only their own notes.
6. **Given** a signed-in visitor, **When** they sign out, **Then** their notes are no longer
   shown, and viewing notes again requires signing in.
7. **Given** a visitor who is not signed in, **When** they try to reach the notes list
   directly, **Then** they are asked to sign in and no note content is shown.
8. **Given** a visitor whose email address is not approved, **When** they try to sign up,
   **Then** no usable account is created and they are told sign-up could not be completed.
9. **Given** a user who forgot their password, **When** they request a reset, prove control
   of their email address, and choose a new password, **Then** they can sign in with the new
   password but not the old one, and their notes are unchanged.

---

### User Story 2 - Ship a change through a pull request (Priority: P2)

As the owner, I can change the site only by merging a pull request, so that I practice a
repeatable delivery path and know what is running.

**Why this priority**: Delivery through the pipeline is half of what the skeleton must prove,
and every later feature depends on it.

**Independent Test**: Open a pull request with a small visible change. Confirm the checks run
and the live site is unchanged. Merge it, authorize the release, and confirm the change
appears in the dev environment.

**Acceptance Scenarios**:

1. **Given** an open pull request, **When** its checks run, **Then** the owner sees the check
   results and a preview of infrastructure changes, and the live environment is unchanged.
2. **Given** a pull request with a failing check, **When** the owner views it, **Then** it
   cannot be merged.
3. **Given** a passing pull request, **When** it is merged and the owner authorizes the
   release, **Then** the change reaches the dev environment over HTTPS with no manual
   deployment steps.
4. **Given** a change that has not been merged, **When** anyone tries to release it, **Then**
   the release is refused.

---

### User Story 3 - Delete a note (Priority: P3)

As a signed-in visitor, I can delete a note I no longer want.

**Why this priority**: It completes the minimum set of actions on a note, but the full path
is already proven without it.

**Independent Test**: Add two notes, delete one, refresh, and confirm only the other remains.

**Acceptance Scenarios**:

1. **Given** a signed-in visitor with notes, **When** they delete one, **Then** it leaves the
   list and stays gone after a refresh.
2. **Given** a signed-in visitor, **When** they try to delete another user's note by any
   means, **Then** nothing is deleted and nothing about that note is revealed.
3. **Given** a note already deleted in another tab, **When** the visitor deletes it again,
   **Then** the list shows it as gone without a confusing error.

---

### User Story 4 - See what the site is before signing in (Priority: P4)

As a visitor, I can open a public landing page that explains the site and leads me to sign up
or sign in.

**Why this priority**: It is a small public entry point. The notes round trip does not depend
on its content.

**Independent Test**: Open the site address in a private browser window and confirm the page
loads without signing in and offers sign-up and sign-in.

**Acceptance Scenarios**:

1. **Given** a visitor who is not signed in, **When** they open the site address, **Then**
   the landing page loads over HTTPS without asking them to sign in.
2. **Given** the landing page, **When** the visitor chooses to sign up or sign in, **Then**
   they reach that step.

---

### User Story 5 - Rebuild the environment and watch its cost (Priority: P5)

As the owner, I can destroy the dev environment and recreate it from documented commands, and
I am warned about unexpected cost.

**Why this priority**: It proves the environment is disposable and affordable. It is verified
after the environment exists, but the budget alert itself must be set up before any other
resource.

**Independent Test**: Follow only the written instructions to destroy the dev environment,
recreate it, and repeat User Story 1. Confirm the budget alert is configured and addressed to
the owner.

**Acceptance Scenarios**:

1. **Given** a running dev environment, **When** the owner follows the documented teardown,
   **Then** one command removes the environment, the budget and infrastructure state
   storage remain, and the documentation lists everything kept and its expected cost.
2. **Given** a removed environment, **When** the owner follows the documented rebuild,
   **Then** User Story 1 passes without any resource being created by hand in the console.
3. **Given** a new setup with nothing created yet, **When** the owner follows the
   instructions, **Then** the budget alert exists before any other resource.
4. **Given** the configured budget, **When** a cost threshold is reached or forecast to be
   reached, **Then** the owner is notified.
5. **Given** an address that is not approved, **When** the owner approves it using the
   documented steps, **Then** that person can sign up without a new release. Once an unused
   address is removed, it can no longer be used to sign up.
6. **Given** a failed request, **When** the owner follows the documented diagnosis steps,
   **Then** they can trace that request through the service's records, which contain no
   passwords, sign-in tokens, or note text.

### Edge Cases

- A note that is empty or only spaces is rejected with a clear message.
- A note longer than 500 characters is rejected with a clear message, and the typed text is
  kept so it can be shortened.
- Text that looks like markup or script is shown as plain text and never runs.
- Emoji and non-Latin characters are saved and shown unchanged.
- A double click or an automatic retry while adding a note creates only one note.
- If saving or deleting fails, including when offline, the visitor is told, the list does not
  claim success, and unsaved text is kept.
- If the list cannot be loaded, the visitor sees an error with a way to retry, not an empty
  list.
- If a session expires, the next action asks the visitor to sign in again.
- Signing in with wrong details shows a message that does not reveal whether the account
  exists.
- Signing up with an already registered email is refused. The sign-up message may reveal
  that the account exists. The owner accepted this to use ready-made sign-in pages.
- A password reset request shows the same response whether or not an account exists.
- An expired, used, or wrong verification or reset code is rejected, and the user can request
  a new one.
- Approved email addresses are matched without regard to letter case or surrounding spaces.
- The first request after a long idle period may be slower but still succeeds.
- Notes added in quick succession keep a stable newest-first order.
- A visitor who opens a page address directly or refreshes on it sees that page, subject to
  sign-in rules.

## Requirements *(mandatory)*

### Functional Requirements

**Access and accounts**

- **FR-001**: The site MUST provide a landing page that is viewable without signing in.
- **FR-002**: Visitors MUST be able to sign up, sign in, and sign out using an email address
  and password. Either a hosted sign-in page or one built into the site is acceptable.
- **FR-003**: The site MUST verify that a new user controls their email address before they
  can use notes.
- **FR-004**: An account MUST be creatable only with an email address the owner has
  approved. The service MUST enforce this even if the page is bypassed. The owner MUST be
  able to add and remove approved addresses using documented steps. Approved addresses MUST
  NOT be stored in the source code repository.
- **FR-005**: Users MUST be able to reset a forgotten password themselves after proving
  control of their email address.
- **FR-006**: A signed-in visitor MUST stay signed in after refreshing the page, until they
  sign out or the session expires.

**Notes**

- **FR-007**: Signed-in visitors MUST be able to create a plain-text note of 1 to 500
  characters. Leading and trailing spaces are removed before the length is checked.
- **FR-008**: Signed-in visitors MUST be able to view all of their own notes, newest first by
  creation time, each with its text and when it was created.
- **FR-009**: Signed-in visitors MUST be able to delete any one of their own notes.
- **FR-010**: Saved notes MUST persist across page refreshes, sign-outs, later visits, and
  releases of new versions.
- **FR-011**: A note MUST be readable and deletable only by the user who created it. The
  service MUST enforce this for every request, not only by hiding things on screen.
- **FR-012**: Repeating the same create or delete request MUST NOT create duplicates or
  change the result.
- **FR-013**: The service MUST validate all submitted data and reject anything invalid,
  even if the page was bypassed.

**Delivery and operation**

- **FR-014**: A dev environment MUST be reachable over HTTPS only, at an address provided by
  the hosting platform.
- **FR-015**: Changes to the dev environment MUST go live only after a pull request is merged
  and the owner authorizes the release. The only exceptions, which MUST be documented and
  which only the owner may run locally, are first-time setup needed before the pipeline can
  work, later changes to the one-time account-level setup, teardown, and rebuild after a
  teardown. Later setup changes and rebuilds MUST use an unmodified, already merged version
  from the main branch.
- **FR-016**: Every pull request MUST run automated quality and security checks and show a
  preview of infrastructure changes. Failing checks MUST block merging.
- **FR-017**: The owner MUST be able to destroy the dev environment with a single command and
  recreate it from scratch using documented commands. Test accounts and notes in it are
  disposable. Teardown MUST keep the budget and infrastructure state storage, and the
  documentation MUST list everything kept and its expected cost. "From scratch" means from
  this retained setup.
- **FR-018**: A budget with alerts to the owner MUST be configured before any other resource.
  It MUST measure cost before credits are applied, so that credits cannot hide spending. It
  MUST alert when actual or forecast cost for the month exceeds USD 1. The documentation
  MUST also tell the owner how to check remaining credits and when the credits and account
  plan expire.
- **FR-019**: The owner MUST be able to follow a single request through the service's records
  to diagnose it. Those records MUST NOT contain passwords, sign-in tokens, or note text.
- **FR-020**: The owner MUST be alerted when any of these user flows is failing: opening the
  landing page, signing up or in, resetting a password, adding a note, listing notes, and
  deleting a note. Two flows have accepted limits. For password reset, the alert need only
  detect that the reset page is unavailable, not failed email delivery or a broken code
  step. For sign-up, it need only detect unexpected failures of the approved-email check,
  not problems before or after that check. The untested-by-alert steps are checked by hand.

### Access Patterns

Required by the constitution (IV.1) before any data design. Frequencies are the assumed
monthly light load defined under Assumptions.

| ID | Who | Reads or writes what | How often | Filter | Sort order |
|----|-----|----------------------|-----------|--------|------------|
| AP-1 | Signed-in user | Writes one new note of their own | About 100 a month | None | None |
| AP-2 | Signed-in user | Reads all of their own notes | About 1,000 a month, on each list view | Owner is the current user | Creation time, newest first |
| AP-3 | Signed-in user | Deletes one of their own notes | About 30 a month | One specific note owned by the current user | None |
| AP-4 | Sign-up process | Checks whether one email address is approved | Each sign-up attempt; about 10 successful a month, plus rejected attempts | Exact email address | None |
| AP-5 | Owner | Adds, removes, or reviews approved email addresses | A few times a month, and after a rebuild | One address, or the whole short list | None required |

- No access pattern reads notes across users, searches note text, or reports on notes.
- The public landing page reads no stored user data.
- Detecting a repeated request (FR-012) is part of AP-1 and AP-3.
- Account records are managed by the sign-in service and are not application access patterns.

### Key Entities

- **User**: A person with an account, identified by a verified email address. Owns zero or
  more notes.
- **Note**: A short piece of plain text with a creation time. Belongs to exactly one user.
  It can be created and deleted but not edited.
- **Approved Email Address**: An address the owner allows to create an account.

### Out of Scope

- Sharing notes
- Search
- Attachments
- Notifications to site users. Verification and password reset messages, and cost and health
  alerts to the owner, are still required.
- A custom domain
- Multi-region operation
- Editing notes
- Deploying environments other than dev. The constitution also defines a prod environment
  (IX.6), which this feature does not deploy.
- Social or third-party sign-in, multi-factor sign-in, and self-service account deletion

## Cost Impact

Required by the constitution (I.1). These are planning targets, **not a checked price
estimate**. The plan MUST confirm them against current pricing and the account's plan type.

**Billable dimensions touched**:

- Visits to the site, including files served and data transferred
- Requests handled by the service, and the time spent handling them
- Note reads, writes, and stored data
- Monthly active users, and account verification or recovery messages
- Operational records, request tracing, and alarms, including how long records are kept
- Storage the delivery pipeline and infrastructure tooling need, including infrastructure
  state storage, which remains after the environment is destroyed
- Extra requests, reads, and writes from load tests and automated tests

| Scenario | Target expected cost per month |
|----------|--------------------------------|
| Idle: deployed with no visitors | No fixed charges; near USD 0 |
| Light load: up to 10 users with the volumes in Access Patterns | Under USD 1 before any credits |

The goal is USD 0 paid by the owner. Charges covered by credits are acceptable. Free
allowances differ by service: some do not expire, some are time-limited, and some usage is
billed from the first request, so it relies on credits. The USD 0 goal therefore holds for
such usage only while valid credits remain. The USD 1 light-load target and alert level are
measured before credits. Load and automated tests count toward them.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new visitor can go from the landing page to a saved first note in under 3
  minutes, not counting time waiting for a verification message.
- **SC-002**: In acceptance testing, 100% of successfully saved notes are still shown after a
  refresh and after signing out and in again.
- **SC-003**: In tests with two users, neither can see or delete the other's notes by any
  route, with zero exceptions.
- **SC-004**: With 10 simultaneous test users using the notes list for 5 minutes, at least
  95% of add, list, and delete actions finish within 2 seconds, and fewer than 1% fail. The
  first action after a long idle period finishes within 5 seconds.
- **SC-005**: The dev environment is reachable over HTTPS, and no part of it serves content
  over an unsecured connection.
- **SC-006**: 100% of releases to the dev environment trace to a merged pull request, apart
  from the documented exceptions in FR-015.
- **SC-007**: The owner can destroy and recreate the environment in under 60 minutes using
  only the documented commands and one-time account setup, after which SC-002 passes again.
- **SC-008**: The owner pays USD 0 for the month. Credits may cover charges, and cost before
  credits stays at or below USD 1.
- **SC-009**: The budget alert is configured before any other resource, and the owner can
  confirm its thresholds and recipient.
- **SC-010**: For each user flow in FR-020, a failure alert exists and has been shown to
  reach the owner at least once, using a safe test.

## Assumptions

- The only audience for this dev environment is the owner and a few testers. It holds no
  sensitive or important data.
- Light load means up to 10 monthly users, about 100 notes added, 1,000 list views, and 30
  deletions a month, with up to about 100 notes per user.
- The site is used in current versions of major desktop and mobile browsers, in English.
- Availability is best-effort. There is no uptime target, backup, or recovery requirement for
  dev data.
- "Changes go live only through a merged PR" covers application and infrastructure changes,
  not the notes that users create.
- Merging does not remove the human release step: the constitution (II.5, II.6) has a person
  authorize each release.
- The 10 simultaneous users in SC-004 may share two test accounts. This does not test 10
  separate sign-ins, or notes spread across 10 users.
- Delete takes effect immediately, with no undo.
- The approved list controls account creation only. Removing an address does not remove or
  disable an account that already exists.
- After a rebuild, the owner re-enters approved addresses using the documented steps.

## Dependencies

- An AWS project with permission to create a budget and the dev environment.
- Valid account credits for any usage not covered by a no-cost allowance. The account's
  plan type, credits, and expiry dates were checked on 2026-11-28 and are not recorded in
  this repository. They change over time, so check them again later.
- A source code host that supports pull requests, automated checks, merge protection, and
  release authorization.
- An email address where the owner receives budget and failure alerts. It is not recorded in
  this document.
- A way for sign-up verification and password reset messages to reach users, within that
  service's sending limits.

## Constitution Rules Affecting Delivery

Constitution versions 1.1.0 and 1.4.0 settled the delivery questions that affect FR-015,
FR-017, and FR-018:

- II.5: only the owner may run the documented local exceptions, which are first-time setup,
  later changes to the one-time account-level setup, teardown, and rebuild after a teardown.
- I.4: the budget is created first, before storage for infrastructure state.
- I.5: teardown keeps the budget and infrastructure state storage.
- II.6: agents cannot change AWS or release the site. They may run tests that write test
  data to the dev environment, within the limits in that rule.

Planning also follows the technical constraints added in version 1.2.0 (IX), including the
sections every plan must contain.
