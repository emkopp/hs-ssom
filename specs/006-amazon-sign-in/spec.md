# Feature Specification: Sign In with Amazon

**Feature Branch**: `006-amazon-sign-in`

**Created**: 2026-12-09

**Status**: Closed by the owner on 2026-12-20

**Input**: User description: "Spec 006: sign in with Amazon (Login with Amazon) as an extra way
to sign up and sign in, kept simple." It asks for a "Continue with Amazon" choice beside email
and password, one account per person whichever way they come in, no way to take over another
account, a public privacy page with wording the owner approves, instructions for the owner's
steps in Amazon's developer console, and no more than 2 pull requests.

## Clarifications

### Session 2026-12-09

- Q: Can someone who first joined with Amazon later get a password for the site? → A: No.
  They sign in only with Amazon.

## User Scenarios & Testing *(mandatory)*

As in spec 004: "Applicant" means someone whose account no one has approved yet, "Member" means
someone whose account is approved, and "Owner" means the person who runs this project.

### User Story 1 - Join with Amazon (Priority: P1)

On production, Amazon sign-in is registered separately, with its own secret, and nobody but the owner can join
while sign-up is closed ([spec 014](../014-production/spec.md)).

A new person chooses "Continue with Amazon", signs in at Amazon, and arrives at the site as an
applicant, waiting for approval like anyone else.

**Why this priority**: It is the feature: a way to join without making up another password.

**Independent Test**: With an Amazon account whose address the site has never seen, choose
"Continue with Amazon", confirm the request appears in the queue and that nothing else is
available, then approve it and confirm access.

**Acceptance Scenarios**:

1. **Given** a person new to the site, **When** they continue with Amazon and agree to share
   their address and name, **Then** their request is in the approval queue as waiting, and they
   see that it is waiting.
2. **Given** Amazon supplies no usable name, **When** they arrive, **Then** the site asks for
   their name before their request enters the queue.
3. **Given** an applicant who came from Amazon, **When** they try to reach any member or admin
   feature, **Then** they are refused.
4. **Given** someone who joined with Amazon, **When** they continue with Amazon again, **Then**
   they reach the same account and no second request is made.
5. **Given** a person signed in through Amazon, **When** they sign out of the site, **Then**
   they are signed out of the site and remain signed in at Amazon.
6. **Given** someone who joined with Amazon, **When** anyone tries to sign up or reset a
   password with their address, **Then** no second account is made and theirs is not opened.

---

### User Story 2 - Use Amazon with an account that already exists (Priority: P2)

Someone who already signs in with email and password chooses "Continue with Amazon" using the
same address, and arrives in the account they already have.

**Why this priority**: Without it, existing people would get a second, empty account, or
someone could reach an account that is not theirs.

**Independent Test**: Give a password account a role, a placement, and a note. Continue with
Amazon at the same address, and confirm all three are there and that the people list shows one
person. Then sign in with the password and confirm it is the same account.

**Acceptance Scenarios**:

1. **Given** an approved member, **When** they continue with Amazon with the same address,
   **Then** they have the same status, roles, placement, notes, and history, and there is still
   one of them.
2. **Given** the site cannot treat Amazon's address as proven, **When** someone continues with
   Amazon at an existing account's address, **Then** nothing is linked and nothing in that
   account is shown until they have proved they own it.
3. **Given** a waiting, declined, or suspended person, **When** they sign in either way,
   **Then** they see that same status, gain no access, and make no new request.
4. **Given** a linked person, **When** they sign in with their password, **Then** it works as
   it did before.

---

### User Story 3 - Read how the site uses personal details (Priority: P3)

Anyone can read a privacy page that says what the site collects and why.

**Why this priority**: It is small, but Amazon will not allow its sign-in without a privacy
notice link, so it must be published first.

**Independent Test**: While signed out, follow the privacy link from the site and read the
page.

**Acceptance Scenarios**:

1. **Given** a visitor who is not signed in, **When** they follow the privacy link on any page,
   **Then** they see the privacy page.
2. **Given** the privacy page's wording, **When** it is published, **Then** it is the wording
   the owner approved.

### Edge Cases

- The person cancels at Amazon, or refuses to share their details: they return to the site
  signed out, no account is made, and email and password still work.
- Amazon supplies no email address: no account is made and the person is told why.
- Amazon is unavailable: the person sees a clear message, and email and password still work.
- Someone started a password sign-up with an address but never proved it, and the real owner of
  the address then continues with Amazon: whoever started the sign-up gains nothing, and the
  password they chose does not open the account.
- Someone's address at Amazon matches another person's account only because the Amazon address
  was never proven: nothing is linked.
- A linked person later changes the address on their Amazon account: they still reach the same
  site account, and their address on the site does not change.
- The addresses differ only in letter case: they are the same address.
- Someone who joined with Amazon loses access to their Amazon account: they cannot sign in
  until they have it back. The site offers no other way in.
- The same person's Amazon address differs from their site address: the site cannot know they
  are the same person, so this is a new applicant, and an administrator decides.
- Someone signs out of the site and chooses "Continue with Amazon" again while still signed in
  at Amazon: Amazon may let them straight back in. On a shared computer they must also sign out
  at Amazon.
- Two first arrivals for the same person happen at once: there is still only one account and
  one request.

## Requirements *(mandatory)*

### Functional Requirements

**Signing in**

- **FR-001**: The sign-up and sign-in page MUST offer "Continue with Amazon" beside email and
  password.
- **FR-002**: Signing up, signing in, and resetting a password with email MUST keep working as
  they do now.
- **FR-003**: The site MUST ask Amazon only for the person's email address and name. Besides
  these it MUST keep only what it needs to recognize the same Amazon account again.
- **FR-004**: A new person from Amazon MUST start as waiting, with no member or admin access.
  Their request MUST enter the approval queue once the site has their name and their address is
  proven.
- **FR-005**: Roles, placement, and access MUST come only from this site. Nothing Amazon sends
  may grant or change them.
- **FR-006**: A suspended or declined person MUST stay suspended or declined, whichever way
  they sign in.
- **FR-007**: Signing out of the site MUST end the site's sign-in and MUST NOT sign the person
  out of Amazon.
- **FR-008**: A person who first joined with Amazon signs in only with Amazon; the site gives
  them no password. An attempt to sign up or reset a password with their address MUST NOT make
  a second account or open theirs.

**One person, one account**

- **FR-009**: A person who uses Amazon with the same email address as their account MUST remain
  one person, keeping status, roles, placement, notes, and history, with no second account or
  queue entry. This MUST hold for administrators and support users too.
- **FR-010**: The site MUST NOT link an Amazon sign-in to an existing account unless it knows
  the person owns that account's address. The plan MUST establish from Amazon's own
  documentation whether the address Amazon supplies is proven. If it cannot establish that, the
  person MUST prove they own the existing account before it is linked.
- **FR-011**: A new person whose Amazon address cannot be treated as proven MUST prove it
  before their request enters the queue, as with any sign-up.
- **FR-012**: A password chosen in a sign-up that never proved its address MUST NOT open an
  account that the address's owner later uses.
- **FR-013**: Once linked, the site MUST recognize the person by their Amazon account, not by
  the address Amazon currently shows. One Amazon account MUST reach only one site account.
- **FR-014**: When anything about a link is unknown or fails, the site MUST refuse it and
  change nothing.
- **FR-015**: Linking MUST be recorded in the person's history, with what was linked and when.
- **FR-016**: The way accounts are linked MUST allow another sign-in provider to be added later
  without redoing it or relinking anyone. Only Amazon is built now.

**Privacy page**

- **FR-017**: The site MUST have a privacy page that anyone can read without signing in, at an
  address that does not change, linked from every page of the site.
- **FR-018**: The page's wording MUST be approved by the owner before it is published. It MUST
  say what the site collects, including from Amazon, and what it is used for.

**Setup and safety**

- **FR-019**: The owner MUST have step-by-step instructions for everything they do by hand in
  Amazon's developer console and anywhere else.
- **FR-020**: The secret Amazon issues for the site MUST NOT appear in the repository or in any
  log.
- **FR-021**: Operating logs MUST NOT contain names or email addresses, from Amazon or
  otherwise.
- **FR-022**: New site text MUST meet the same brand, accessibility, and narrow-screen
  standard as the rest of the site, and its wording MUST be approved by the owner.

### Access Patterns

Required by the constitution (IV.1) before any data design.

| ID | Who | Reads or writes what | How often | Filter | Sort order |
|----|-----|----------------------|-----------|--------|------------|
| AP-1 | The service | Finds the account an Amazon sign-in belongs to | Every Amazon sign-in, about 100 a month | The Amazon account | None |
| AP-2 | The service | Finds an existing account at the address Amazon supplied | First Amazon sign-in of a person, about 20 a month | Exact email address | None |
| AP-3 | The service | Writes a new link, and the record of it | About 20 a month | One person | None |
| AP-4 | The service | Creates an applicant's record | About 20 a month, shared with email sign-ups | One person | None |
| AP-5 | Administrator | Reads a person's history, now including linking | About 30 a month | One person | Newest first |

### Key Entities

- **Person**: As in spec 004: one account with a name, a proven email address, and a status. It
  now has one or more ways to sign in.
- **Sign-in Method**: A way into one person's account: their password, or their Amazon account.
  Another provider would be another method.
- **Change Record**: As in spec 004, now also recording that a sign-in method was linked.

### Out of Scope

- Google, Apple, Facebook, and other providers
- Removing email and password sign-in
- A screen for members to link or unlink accounts
- Any other Amazon profile data
- The prod environment

## Delivery Constraints

The plan and the task list MUST follow these.

- The whole feature ships in **no more than 2 pull requests in total**. The count includes
  verification records and follow-ups.
- Tasks are grouped coarsely, **one block per pull request**, so that each can be implemented
  in a single pass.
- Work stops only at a pull request boundary, or when a decision is truly the owner's or the
  constitution requires a human.

## Cost Impact

Planning targets, **not a checked price estimate**; the plan confirms them (I.1).

**Billable dimensions touched**: monthly active users, including those who sign in through
another provider; requests and processing time for the extra step at sign-in; reads and writes
of people and change records; storage of one secret; operating logs and alarms.

| Scenario | Target expected cost per month |
|----------|--------------------------------|
| Idle | No new fixed charges; near USD 0 |
| Light load: up to 50 people and the volumes above | Under USD 1 before any credits |

## Success Criteria *(mandatory)*

- **SC-001**: A new person can get from "Continue with Amazon" to the waiting page in under 2
  minutes.
- **SC-002**: An existing person who continues with Amazon finds 100% of their roles,
  placement, and notes, and the people list holds one entry for them.
- **SC-003**: In tests of every status and role, what a person can do is the same whichever way
  they signed in.
- **SC-004**: In tests of each takeover attempt listed under Edge Cases, none reaches an
  account the person does not own.
- **SC-005**: The owner can set up Amazon sign-in from the written instructions alone, and the
  secret appears nowhere in the repository or logs.
- **SC-006**: Cost before credits stays at or below USD 1 for the month.

## Assumptions

- The audience is still the dev environment: the owner and testers.
- "The same email address" ignores letter case and nothing else.
- The name Amazon supplies is used for a new person. It never replaces the name of someone who
  already has one.
- Linking happens by itself when the rules above allow it; there is nothing for the person to
  manage, and no way to unlink in the site.
- The "Continue with Amazon" button appears on the sign-in pages the site already uses, whose
  own wording and layout can be changed only in limited ways.
- Administrators do not need to see which way a person signs in, beyond the history entry.

## Dependencies

- Spec 004's sign-up, approval queue, statuses, and change records.
- The owner registering the site with Amazon, which needs the privacy page to be public first.
