# Feature Specification: Own Domain Name

**Feature Branch**: `002-custom-domain`

**Created**: 2026-12-04

**Status**: Draft

**Input**: User description: "i want to link a domain name to this website i own hs-ssom.org
and would like to get that setup for this project."

## Starting Point

Looked up publicly on 2026-12-04:

- `hs-ssom.org` and `www.hs-ssom.org` show a "Coming Soon" page.
- The domain's name records are managed by Squarespace.
- No email is set up for the domain: it has no mail records, and it declares that it sends
  no mail.
- The application is reached today only at an address the hosting provider assigned, which
  changes whenever the environment is rebuilt.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Use the site at its own name (Priority: P1)

A visitor types `dev.hs-ssom.org` and gets the notes application. They can sign up, sign in,
keep notes, and sign out, and the browser shows the owner's domain on the application's
pages.

**Why this priority**: This is the whole request: the site is reachable at a name people can
remember and trust.

**Independent Test**: From a browser that has never visited the site, open the domain and
complete sign-up, add a note, sign out, and sign in again.

**Acceptance Scenarios**:

1. **Given** a visitor with no account, **When** they open the domain, **Then** the landing
   page loads over a secure connection with no browser warning.
2. **Given** an approved visitor, **When** they sign up or sign in starting at the domain,
   **Then** they return to the same domain, signed in.
3. **Given** a signed-in user, **When** they add, list, and delete notes, or sign out,
   **Then** everything works as it does today and the address stays on the domain.
4. **Given** a user with notes saved before the change, **When** they sign in at the domain,
   **Then** they see the same notes.

---

### User Story 2 - Every way of reaching it arrives in the same place (Priority: P2)

Visitors who use an insecure `http://` address, follow a link to a particular page, or use
the old assigned address all end up on the same secure address.

**Why this priority**: One address avoids broken sign-ins, duplicate sites, and confusion,
but the site is already useful once the main name works.

**Independent Test**: Open each form of the address, with and without a page path, and
check where the browser ends up.

**Acceptance Scenarios**:

1. **Given** any visitor, **When** they open the `http://` form, **Then** they arrive at the
   secure main address, on the page they asked for.
2. **Given** a bookmark to the old assigned address, **When** it is opened, **Then** the
   visitor arrives at the matching page on the domain.

---

### User Story 3 - The name keeps working (Priority: P3)

The owner can release changes, and tear down and rebuild the environment, and the domain
works again by following documented steps. If the domain stops serving the site, the owner
is told.

**Why this priority**: A name that silently breaks, or that needs undocumented repair after
a rebuild, undoes the first two stories.

**Independent Test**: Release a change, then run the documented teardown and rebuild, and
check the domain after each.

**Acceptance Scenarios**:

1. **Given** a working domain, **When** a release is approved, **Then** the domain serves
   the new version with no manual step.
2. **Given** a torn-down environment, **When** the owner rebuilds and follows the documented
   steps, **Then** the domain serves the site again.
3. **Given** the domain no longer serves the site, **When** the next checks run, **Then**
   the owner receives an alert.
4. **Given** the change goes wrong, **When** the owner follows the documented way back,
   **Then** visitors can use the site at its assigned address again.

### Edge Cases

- Name changes take time to spread, so some visitors see the old page for a while.
- Visitors signed in at the old address have to sign in again at the new one.
- The proof that the connection is secure expires and must renew without the owner acting.
- The domain registration itself lapses: outside this feature's control, but the owner needs
  to know where it is renewed.
- Other names under the domain may be used later, for example for school material. This
  feature must not impose rules on them.
- `hs-ssom.org` and `www.hs-ssom.org` keep showing what they show today.
- Mail: the domain sends none today, and the change must not make it look as if it does.
- During or after a teardown, the domain must not point at something another party could
  claim.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The dev environment MUST be reachable at `dev.hs-ssom.org`, its main address.
  `hs-ssom.org` and `www.hs-ssom.org` MUST be left unchanged.
- **FR-002**: Every page and request at the domain MUST use a secure connection, and
  insecure requests MUST be redirected to the secure address.
- **FR-003**: There MUST be one main address for dev, with no second copy of the site
  elsewhere.
- **FR-004**: The old assigned address MUST lead visitors to the main address, keeping the
  requested page.
- **FR-005**: Sign-up, sign-in, password reset, and sign-out MUST start from and return to
  the main address. The sign-in pages themselves stay at the provider's address.
- **FR-006**: Existing accounts and notes MUST be unaffected.
- **FR-007**: The secure-connection proof for the domain MUST renew automatically.
- **FR-008**: Secure-connection rules set by this site MUST NOT be applied to other names
  under the domain without the owner's decision.
- **FR-009**: The post-release checks and the page checker MUST test the main address.
- **FR-010**: The owner MUST receive an alert when the main address stops serving the site.
- **FR-011**: Releases MUST keep the domain working with no manual step.
- **FR-012**: The documentation MUST give the owner the steps to set up the domain, to
  restore it after a rebuild, to return to the assigned address, and to leave the domain
  safe after a teardown.
- **FR-013**: Setting up MUST say which steps the owner performs at the company that manages
  the domain, and MUST preserve the domain's no-mail declaration.
- **FR-014**: Account and private values from the domain company or the hosting provider
  MUST NOT appear in the repository.
- **FR-015**: Parts of the domain setup that are meant to be long-lived, including the
  secure-connection proof, MUST survive a teardown of dev, so that a rebuild does not repeat
  their setup. They MUST be defined in code like the rest of the project.

### Key Entities

None. This feature stores no new user data.

## Access Patterns

None new. The existing reads and writes of notes and approved addresses are unchanged; only
the address visitors use changes.

## Cost impact

Required by the constitution (I.1). These are planning targets, **not a checked price
estimate**.

**Billable dimensions that may be touched**: managing the domain's name records, if that
moves to the hosting provider; looking up the name; the secure-connection proof; extra
checks of the new address; and redirected requests.

| Scenario | Target expected cost per month |
|----------|--------------------------------|
| Idle: deployed with no visitors | No fixed charge added; near USD 0 |
| Light load: as in the first feature | Near USD 0 added |

If planning finds that the name records must move to the hosting provider, up to USD 0.60 a
month would be added, and the owner decides first.

The total for the project stays at or below USD 1 a month before credits. The yearly domain
registration is already paid by the owner, outside the hosting account, and is not counted.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A first-time visitor reaches the landing page at the domain over a secure
  connection, with no warning, in current desktop and mobile browsers.
- **SC-002**: 100% of the tested address forms (main, `http://`, old assigned, each with a
  page path) end on the secure main address and the requested page.
- **SC-003**: The existing journey of sign in, add, refresh, delete, and sign out passes at
  the main address after a release.
- **SC-004**: After a teardown and rebuild, the domain serves the site again within 60
  minutes of the rebuild starting, apart from time the domain company takes to publish a
  change.
- **SC-005**: A test failure of the main address reaches the owner as an alert.
- **SC-006**: The project's cost before credits stays at or below USD 1 for the month.

## Assumptions

- The owner controls `hs-ssom.org` and can change its name records.
- The domain stays registered with its current company. This feature does not transfer it.
- Only dev is covered. Putting a production site at `hs-ssom.org` is a later feature.
- The domain's name records stay with Squarespace; the owner adds the records for dev there.
- The owner expects the certificates and related resources to be created in AWS.
- There is no email at the domain, and adding email is out of scope. Approval, verification,
  and alert messages keep coming from their current senders.
- Showing the sign-in pages under the owner's domain is out of scope (owner's choice,
  2026-12-04).
- Applying the draft brand style is a separate feature.
- Agents prepare changes and instructions; the owner makes changes at the domain company and
  approves releases (constitution II.6).

## Dependencies

- The owner can add records for names under the domain at Squarespace.
- The AWS project's published rules permit certificate actions in `us-east-1`, where
  certificates for the content network are expected to be needed (read 2026-12-04,
  [rules](https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html)).
  This is not yet proven in the account. The project guidance names only two other uses of
  that Region, and the certificate service is new to the stack, so planning records the
  owner's approval in a decision record (III.5).
