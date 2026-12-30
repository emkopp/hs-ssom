# Feature Specification: Open Sign-up on Production

**Feature Branch**: `015-open-sign-up`

**Created**: 2026-12-29

**Status**: **Approved for planning and building** by the owner on 2026-12-29 ([Clarifications](#clarifications)). The
items under [Open before the opening](#open-before-the-opening) were settled by the owner the same day. The second
administrator is put off until after the beta. The owner starts and approves each production release.

**Input**: The owner, 2026-12-29: "i want to fully enable prod. i was going to wait until i get some of the notification and
admin backend done but i dont want to wait anymore." So the polish of the administration pages and notifications are no
longer a condition.

## In Short

Today only the owner can have an account at `app.hs-ssom.org` ([spec 014](../014-production/spec.md)). With this spec,
anyone can ask for one. **Opening gives nobody access by itself**: the school still approves each person.

| Today | With this spec |
|---|---|
| Sign-up is closed | It is open, by password and by Amazon, by the one setting that spec 014 made. How to close it again is written down |
| The privacy page speaks of testers and a trial site | It is true for real students |
| The page promises deletion on request, and nothing can do it | The owner deletes a person with one command |
| Administrators and support staff could stay signed in for 7 days on their phones | Not on production |
| One administrator | At least two, put off until after the beta (FR-017) |

## Clarifications

### Session 2026-12-29

The owner was shown the recommendations below, and the words for the privacy page and the home page. They answered: "yes,
approve all the recommendations and the wording".

- Q: How is a person deleted? → A: By the owner, with a command, within 30 days of a request. Self-service comes later
- Q: May administrators and support staff stay signed in on production? → A: They are not offered it, until [a stronger
  way](#staying-signed-in-for-staff) has its own spec and decision record. On dev they still are
- Q: Is AWS's built-in email sender enough, with 50 emails a day for dev and production together? → A: Yes, at first, with
  about 20 people invited a day. They were told that a stranger can use up the emails, which stops new sign-ups and password
  resets until the next day but gives no access. This accepts row 6 of [what cannot be ruled
  out](../014-production/contracts/access.md#what-cannot-be-ruled-out) again, now with real people
- Q: What about restoring data, which was never practised on production? → A: The owner practises one restore and one test
  alert before the opening ([014](../014-production/tasks.md), T070 and T069). Written steps take the place of a way to close
  the site during a restore (FR-015). They were told that this changes
  [ADR 0028](../../adr/0028-recovery-by-export-and-file-versions.md)
- Q: Nobody is told when someone is waiting. Who looks? → A: Both administrators, each school day
- Q: What do students find on the first day? → A: The fast tracks. People are approved as guests at first. A class can be
  typed in on **Teach** later, because the command that loads one refuses production
- Q: Which open items of the fast tracks come first? → A: [The four below](#fast-track-items-to-settle-first). This approves
  the list. The reviews themselves are still to be done
- Q: Are the words approved? → A: Yes, for the [privacy page on production](#privacy-page-on-production) and the [home
  page](#home-page). The [message to students](#message-to-students) and the [note for the
  administrators](#note-for-the-administrators) were not shown, and are not approved

Earlier the same day they approved specs 021 and 022 for production
([record](../021-installable-app/spec.md#before-production)), which every later release carries.

### Open before the Opening

None of these holds up the plan or the build. **Sign-up on production stays closed until all are settled.**

Asked whether the second administrator is set up, whether to upgrade the AWS plan or open on the present one, whether they
accept that a spend limit or a pause of the AWS project stops both sites, and whether a test email has reached
info@hs-ssom.org, the owner answered on 2026-12-29: "I am going into a beta release to prod so i dont need any of these actions. the email works, that is confirmed."

- [x] **Are all students adults?** Yes. The owner, 2026-12-29: "yes, all of the students are adults". (The privacy words
  were not written for children.)
- [x] **Which contact goes on the privacy page?** `info@hs-ssom.org`, given by the owner. Asked "Is it OK for
  info@hs-ssom.org to be public both on the privacy page and in the public code repository?", they answered on 2026-12-29:
  "yes, it can be public in both places". This one address is the owner's exception to spec 014 (FR-033), which keeps
  production's addresses out of the repository. No other address may be added. The mailbox works: confirmed by the owner on
  2026-12-29, in the answer above.
- [x] **Who is the second administrator?** Settled, not done: **there is no second administrator yet**. The owner,
  2026-12-29: "I am going into a beta release to prod so i dont need any of these actions. the email works, that is confirmed." It is put off until after the beta, and no
  longer holds up the opening. The name and address never go into this repository.
- [x] **Does the AWS plan suit production?** The owner opens on the present plan. They were told that a spend limit or a
  stop of the AWS project affects both sites ([row 5](../014-production/contracts/access.md#what-cannot-be-ruled-out)),
  and chose to open with it. The same answer, 2026-12-29.
- [x] One restore and one test alert practised on production. Both on 2026-12-29 ([verification.md](verification.md)).
- [x] The four fast track items reviewed. The owner, 2026-12-29: "yes, accept all the recommendations and release to dev"
  ([Accepted before the opening](#accepted-before-the-opening)). The comparisons with the printed volumes, a recent
  scholarly source, and the note on the *Demonstration* stay open in specs 016 and 017.

**Open, and holding up nothing until it is sent**: the message to students and the note for the administrators.

## User Scenarios & Testing *(mandatory)*

**Staff** here means administrators and support staff. **Kept history** is what a restore can bring back. It is gone at most
35 days after a change (spec 014, FR-023).

### User Story 1 - Ask to join (Priority: P1)

A student opens the site, signs up, gives their name, and waits. An administrator approves them, and they are in.

**Why this priority**: It is what the owner asked for.

**Independent Test**: On production, sign up with a new address by password and another by Amazon. Approve one and decline
the other.

**Acceptance Scenarios**:

1. **Given** a visitor, **When** they open the home page, **Then** it offers **Sign up**, as dev does.
2. **Given** a visitor who signs up by password or Amazon, **When** they prove their address with the emailed code and
   give their name, **Then** they read that they are waiting, and an administrator finds them in **Approval requests**.
3. **Given** a person who is waiting, **When** they try any page or service for members, **Then** they are refused.
4. **Given** sign-up that has to stop, **When** the owner follows the written steps, **Then** strangers are refused as
   before this spec, and everyone who has a record keeps it.

### User Story 2 - Know what the school keeps, and have it deleted (Priority: P1)

A person reads the privacy page and asks the school to delete them. The owner does it, and nothing about them is left on
the site.

**Why this priority**: Real people's details come with the opening, and the page already promises this.

**Independent Test**: Delete a test person made for this: one with a password, one with Amazon, one with both, and one who
never finished. Look for them everywhere, and sign in as them.

**Acceptance Scenarios**:

1. **Given** a person's address, **When** the owner runs the command and confirms, **Then** the person's sign-in account,
   Amazon connection, record, roles, class, and history are gone, and the command says what it removed.
2. **Given** a person who was deleted, **When** they use a page that was still open, **Then** they are refused. **When**
   they sign up again, **Then** they are a new person who waits for approval.
3. **Given** an administrator or support person, **When** the owner tries to delete them, **Then** the command refuses
   until that role has been taken away on the site.
4. **Given** a restore to a time before a deletion, **When** it has finished, **Then** the owner is shown the deleted
   person's record and removes it again.

### User Story 3 - Keep the staff's accounts safe (Priority: P2)

An administrator loses their phone. Nobody can go on using their account from it for a week, and another administrator can
suspend them.

**Why this priority**: A staff account reaches everyone's details.

**Independent Test**: On the local test site with production's setting, sign in as each role.

**Acceptance Scenarios**:

1. **Given** staff on production, **When** they have signed in, **Then** they are not asked about staying signed in, and
   Your account does not offer it. A guest, student, or teacher is asked, as on dev.
2. **Given** someone with a kept sign-in who has become staff, **When** they next open the site, **Then** the sign-in is no
   longer kept on that device.

### Edge Cases

- **No code arrives**, because the day's emails are used up: the person tries again the next day. Those who have an account
  can sign in, but cannot reset a password that day.
- **Someone signs up with another person's address**: that person gets a code they did not ask for. No request reaches the
  school without the code.
- **Someone proved their address but gave no name**: they are not in **Approval requests**. An administrator finds them
  under **People**, status New.
- **The person's record could not be written**: the alarm emails the owner, who runs the written step (FR-006).
- **Sign-up is closed while someone is waiting**: they stay, and can be approved. Someone who had started may still finish.
- **A person asks for deletion from another address**: the owner first writes to the address of the account.
- **Deletion stops halfway**: running it again does the rest.
- **People joined after the time that a restore goes back to**: their record is gone, and the written step brings them back
  to the queue.

## Requirements *(mandatory)*

### Functional Requirements

**Opening and closing**

- **FR-001**: Sign-up on production MUST be open by password and by Amazon, as on dev. A new account MUST have no access
  until an administrator approves the person.
- **FR-002**: The opening MUST be a production release of its own, after everything else in this spec is live and checked
  there. It changes only the setting, the alarm, and their tests.
- **FR-003**: The production guide MUST say how to close sign-up: at first by [returning to the previous
  version](../../production.md#returning-to-the-previous-version), which has it closed; after later releases, by setting it
  back through the normal way. It MUST say what closing does not do.
- **FR-004**: The owner MUST get an email that names production when a new person's record could not be written, and the
  guide MUST say what to do.
- **FR-005**: The checks after each release MUST expect what the setting says. While sign-up is open they MUST NOT make an
  account or send an email.
- **FR-006**: On production, the command that adds missing records MUST let each of those people give their name and reach
  the queue. It MUST approve nobody.

**The privacy page**

- **FR-007**: On production the page MUST have the words that the owner approves, and say nothing that is untrue there. Dev
  MUST go on saying that it is a trial site, and what became of notes. Nothing else may differ between the two.
- **FR-008**: It MUST give a way to reach the school that also works for someone who was never approved: `info@hs-ssom.org`,
  in the first paragraph of "Your choices", on dev and production. It is the owner's one exception to spec 014 FR-033 ([Open
  before the opening](#open-before-the-opening)). No released page may show a placeholder.

**Deleting a person**

- **FR-009**: The owner MUST be able to delete one person by email address, on dev and production, with a command that shows
  whom it found and what it will remove, and does nothing until they confirm. On production they type its name.
- **FR-010**: It MUST remove the sign-in accounts with that address, finished or not, with the Amazon connection; the
  record with name, address, roles, and class; the person's own history; the mark that reserves their address; and saved
  notes, which only dev has. It MUST say if something is left, and running it again MUST finish.
- **FR-011**: It MUST refuse staff until the role is taken away on the site.
- **FR-012**: What stays MUST be written down: course material, which does not say who wrote it and which a teacher or
  administrator deletes on request; in other people's history, an ID with no name or address; and kept history.
- **FR-013**: The guide MUST say how to check that a request is the person's own, and MUST keep names and addresses out of
  this repository.

**Restoring with real people**

- **FR-014**: After a restore, the owner MUST be shown every record whose sign-in account no longer exists, and MUST be
  able to delete each, so that a restore brings no deleted person back.
- **FR-015**: The restore steps MUST say: choose a quiet hour, tell the administrators and teachers, restore, delete what
  FR-014 shows, bring back those who joined since (FR-006), and tell people that the site can be used again.

**Staff**

- **FR-016**: On production, staff MUST NOT be offered to stay signed in, on the page after signing in or on Your account.
  If someone with a kept sign-in becomes staff, it MUST stop being kept at the next opening. Dev MUST NOT change.
- **FR-017**: Before the opening, production MUST have at least two administrators who are different people. **Put off
  until after the beta**, by the owner's decision of 2026-12-29 ([Open before the opening](#open-before-the-opening)).

**Running it**

- **FR-018**: The guide MUST tell the administrators where to look for people who wait, how often, and that nobody is told.
- **FR-019**: The home page MUST say what to do if no code arrives.
- **FR-020**: Who may see and do what MUST NOT change.

### Staying Signed In for Staff

[ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md#before-production) left this for now. The rule is one of the
pages, not of the sign-in service, whose 7 days are one setting for everyone. It protects against a lost phone, not against
a staff member who wants to get around it.

**A stronger way** needs its own spec and decision record. ADR 0031 names the pieces: a sign-in held by the service, which
code in the page cannot copy; a command that ends all of one person's sign-ins; and ending them at a password reset. It is
the largest change to sign-in so far, so it does not belong in this spec.

### What Limits Strangers

| Limit today | Effect |
|---|---|
| Each request needs a code from an email, by password and by Amazon alike | No made-up address gets into the queue |
| 50 emails a day, dev and production together | **At most 50 new requests a day** |
| Approval | No access, whatever the number |
| The sign-in service's own limits on requests | Slows programs down. Not measured |

There is no puzzle to solve and no paid firewall. **This is enough at first.** The queue shows the oldest first, page by
page, and each is declined with one press. If it becomes a nuisance, close sign-up.

**What a stranger can do is use up the 50 emails**, in minutes, by signing up with any addresses. Until the next day nobody
new can join, and nobody can reset a password, the owner included. People who get such a code are bothered. The stranger
gains no access and sees no one's details. Nothing tells the owner: they hear it from someone who got no code. The answer is
to close sign-up, and a real sender later.

### Fast Track Items to Settle First

From the open lists of [016](../016-fast-tracks/spec.md#open-items-before-students-use-it) and
[017](../017-irenaeus/spec.md#open-items-before-students-use-it). The owner approved this order. Each review is still theirs to do.

- **First**, because students read these words as the school's:
  1. 016: review the topic answers and the "Read with care" wording.
  2. 017: review "Start here", the topic answers, the bold phrases, and the "Read with care" wording, with the date of
     Jesus' death.
  3. 017: review what Books III and IV say about Jews and heretics. The item itself says before guests read them.
  4. 017: review what is marked "proposed", and [what looks wrong](../017-irenaeus/spec.md#what-looks-wrong).
- **Can follow**: the comparisons with the printed volumes of 1886 and 1885, a recent scholarly source for each, and the
  note about the *Demonstration*.

### Access Patterns

The site's own patterns do not change (specs 001, 004, and 006). New ones, all by the owner's commands:

| # | Who | Operation | How often | Filter, order |
|---|-----|-----------|-----------|---------------|
| AP-1 | Owner | Reads and deletes everything about one person | A few times a year | One email address, then that person. No order |
| AP-2 | Owner | Lists the records whose sign-in account is gone | After a restore | Each status in turn. No order |

### What This Changes in Earlier Documents

With the work, as the plan orders it. The owner has approved what the three decision records need.

| Where | Change |
|---|---|
| [ADR 0028](../../adr/0028-recovery-by-export-and-file-versions.md), Consequences | "Nobody may use the site during a restore. Spec 015 must add a way to close it." becomes: no way to close it is built; the owner follows the written steps of FR-015. The same in 014's [plan](../014-production/plan.md) and [research](../014-production/research.md) (R12) |
| [ADR 0029](../../adr/0029-closed-sign-up.md) and [014's sign-up contract](../014-production/contracts/sign-up.md) | Production is open. "Closed" stays as the way back |
| [ADR 0031](../../adr/0031-keeping-a-sign-in-on-a-device.md) and spec 021, FR-028 | On production, staff are not offered to stay signed in |
| [What cannot be ruled out](../014-production/contracts/access.md#what-cannot-be-ruled-out), row 6 | "Production has one user. Spec 015 plans another sender" is no longer true |
| [Privacy text](../006-amazon-sign-in/contracts/pages-and-text.md) | The words below |
| [Production](../../production.md) and [operations](../../operations.md) guides | Closing, deleting, restoring, the queue, and the alarm |

### Honest Limits

- **Closing takes a release**, which the owner approves. After later releases it also takes a full run on dev first.
- **A deleted person is in kept history** for up to 35 days, readable by the owner only.
- **Amazon Web Services keeps its own record** of sign-in requests, with a network address and browser type. We cannot
  delete it.
- **Staff sign in with a password or Amazon only.** There is no second step. A long password that is used nowhere else is
  the protection until then.
- **If the owner alone is locked out**, they still have the owner's commands. The second administrator is for a lost phone
  when the owner is away.

### Out of Scope

- Polish of the administration pages, a real email sender, and self-service deletion: [future
  ideas](../../future-ideas.md).
- Notifications of any kind, to applicants or administrators.
- A way to close the whole site during a restore, a firewall, and a puzzle at sign-up.
- Copying anything from dev, loading prepared classes into production, notes, and the daily analytics copies.
- The bare name `hs-ssom.org` as the main address.

## Order of Work

| # | Who | What |
|---|---|---|
| 1 | Owner | Approved this spec for planning and building on 2026-12-29 |
| 2 | Agents | Plan and build all but the opening: privacy page, deletion, the staff rule, the checks after a release, missing records, the guides. Release to dev in full |
| 3 | Owner | Tries deletion on dev. Settles what is [open before the opening](#open-before-the-opening), the contact first |
| 4 | Owner | Releases that version to production, **still closed** |
| 5 | Owner | On production: gets the test alert, practises the restore. The AWS plan is settled, and the second administrator is put off until after the beta |
| 6 | Agents | The opening: the setting and the alarm, in a pull request of its own. Release to dev in full |
| 7 | Owner | Releases it to production, and does the check below. **Sign-up is now open** |
| 8 | Owner | Sends the first group the [message](#message-to-students) |

The second administrator can be set up while sign-up is closed: `create-owner` and `make-admin` in the [production
guide](../../production.md#9-make-your-account) work for any address, though they were written for the owner's.

### The Owner's Check after Opening

With an address of your own that has no account there. Delete it at the end.

| # | Try | Expected |
|---|---|---|
| 1 | Open the home page signed out, and read Privacy | **Sign up** is there. The page has the new words and the right contact |
| 2 | Sign up with a password | The code arrives. After your name: "Your request is waiting for the school to review it." |
| 3 | As that person, open `/fast-tracks` | Refused |
| 4 | As administrator, open **Admin**, then **Approval requests**, and approve them as guest | Fast Tracks opens for them |
| 5 | Sign in as administrator, then as the guest | Only the guest is asked "Keep me signed in on this device?" |
| 6 | Choose **Continue with Amazon** with an Amazon account that is new to the site | A code, then waiting. Decline it |
| 7 | Set off the sign-up alarm as in [the guide](../../production.md#test-alerts) | An email that says "prod" |
| 8 | Delete both people with the command | They are not under **People**, and cannot sign in |

## Wording

**The owner approved the words for the privacy page and the home page on 2026-12-29.** The message to students and the note
for the administrators are proposed only. None of it is legal advice, and no lawyer has read it. Everything not listed stays
as it is.

### Privacy Page, on Production

| Where | Today | **Approved** |
|---|---|---|
| First paragraph, second sentence | It is a trial site used by a small group of testers. | It is for the school's students and staff, and for people who ask to join. |
| What we collect | Notes you saved here before 2027, when the site still had notes. We keep them, but the site no longer shows them. | *(removed)* |
| What we collect, end of "Technical records" | *(nothing)* | Amazon Web Services also keeps its own record of sign-in requests, with a network address and browser type. |
| Who can see it | Other members cannot see your details. No one can see saved notes on the site. | Other members cannot see your details. |
| Your choices | You can ask the school to correct or delete your details. Contact the school the way you normally do. | *(the text below)* |

> You can ask the school to correct or delete your details, also if you were never approved. Write to
> info@hs-ssom.org. We may first write to the address of your account, to check that the request is yours.
>
> We then delete your account and what the school recorded about you within 30 days. If you changed something in
> another person's account, their history keeps an ID for yours, without your name or address. Copies that we keep to
> recover from mistakes are gone up to 35 days after that. Course material you added stays with the school, unless you ask
> us to remove it. The site does not record who added it, so tell us which it is. We keep your account, or your request
> to join, until you ask us to delete it, also if it was declined or you never finished signing up.

"Last updated" becomes the date of the production release. On dev, the first paragraph and the two sentences about notes stay.

### Accepted before the Opening

The owner, 2026-12-29, of the reviews before the opening: "yes, accept all the recommendations and release to dev". Every
text below is theirs letter for letter. "Last updated" is the day of the pull request, 29 December 2026.

**Privacy page, on dev and on production** (the whole page:
[006's contract](../006-amazon-sign-in/contracts/pages-and-text.md#privacy-page-privacy-public)):

| Where | Change | Text |
|---|---|---|
| Your choices, after "...within 30 days." | Added | If you changed something in another person's account, their history keeps an ID for yours, without your name or address. |
| What we collect, staying signed in | Replaces "If you do not, your sign-in is removed when you close the tab." | If you do not, this site removes your sign-in when you close the tab. For up to an hour after you signed in, someone using the same browser may still get in without your password, unless you sign out. |
| What we collect, end of "Technical records" | Added | We cannot delete that record. If you write to info@hs-ssom.org, your message and email address pass through Mailgun, an outside mail service. |
| Your choices | Replaces "If your request to join is declined, we keep it until you ask us to delete it." | We keep your account, or your request to join, until you ask us to delete it, also if it was declined or you never finished signing up. |
| Your choices, after "...unless you ask us to remove it." | Added | The site does not record who added it, so tell us which it is. |
| Who can see it, after "...and account details." | Added | The people who run the site for the school can also reach the stored data and its backups. |
| What we collect, account history | The sentence ends | ...who changed these and when, visits by support staff, and when you connected Amazon. |

The Amazon Web Services sentence about sign-in requests stands on dev's page and on production's, so what follows it does
too.

**Didache**, chapter 16, "The Lord's coming": "He finds “opening” the easiest." becomes "He finds no objection to
“opening”."

**Irenaeus** (no word of Irenaeus changes):

- III.22: the bold phrase is "the knot of Eve’s disobedience was loosed by the obedience of Mary" (the words from "knot").
- V.36: the bold phrase is "the creation shall be free from the bondage of corruption".
- III.24: the "From class study" item "Irenaeus is the clearest second-century witness" is removed.
- V.2: "Our bodies, fed by the bread and cup, will be raised." becomes "Irenaeus says that our bodies, fed by the bread and
  cup, will be raised."
- III.21, IV.4, IV.18, IV.28, and IV.36 each get this "Read with care" box, alone beside the chapter: "Irenaeus speaks here
  of “the Jews” as one guilty people whom God has rejected. Words like these were later used to excuse cruelty to Jewish
  people. Set them beside Romans 11, where Paul says that God has not cast away his people, and warns Gentile believers not
  to boast." These passages were found by searching, not by reading Books III and IV whole.
- The two faults of [spec 017](../017-irenaeus/spec.md#what-looks-wrong) are corrected.

**Accepted with no change**: the neutral wording on prophecy; "about AD 30–33" (not checked against a scholarly work); no
new box for what the books say about heretics; the title, description, and messages marked "proposed". A recent scholarly
source is still wanted, and is accepted as open for the opening.

### Home Page

One sentence in the card "Getting access", while sign-up is open, after "...or choose Continue with Amazon.":

> If no code comes, look in your spam folder, or try again the next day.

The other words for open sign-up are the ones that dev shows today.

### Message to Students

Not approved yet.

> **Proposed**: The school's site is open: app.hs-ssom.org. Choose Sign up, and enter the code that is emailed to you, or
> choose Continue with Amazon. Then give your name. The school looks at each request before you can use the site, which can
> take a day or two. If no code comes, look in your spam folder, or try again the next day.

### Note for the Administrators

Not approved yet.

> **Proposed**: The site does not tell you when someone is waiting. Each school day, open Admin, then Approval requests.
> Approve only people you know or expect, and choose Guest if you are not sure. If someone says that no code came, the site
> may have sent all its emails for the day. If several say so, tell the owner.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: On production, 2 of 2 ways to sign up lead to **Approval requests**, and 0 of the new people can use anything
  for members before approval.
- **SC-002**: A person signs up and reads that they are waiting in under 3 minutes, not counting the wait for the email.
- **SC-003**: After a deletion, 0 items with the person's name, address, or sign-in are left outside kept history, for 4 of
  4 kinds of person in story 2.
- **SC-004**: After a restore to before a deletion, 0 deleted people are left on the site once the steps are done.
- **SC-005**: On production's setting, 0 of 2 staff roles and 3 of 3 other roles are offered to stay signed in. On dev, 5
  of 5.
- **SC-006**: 0 sentences on production's privacy page are untrue of production, checked one by one before the opening.
- **SC-007**: A release while sign-up is open makes 0 accounts and sends 0 emails.
- **SC-008**: Dev and production together stay at or below USD 5 a month before credits.

## Cost Impact

A planning target; the plan checks it.

| Scenario | Added per month |
|---|---|
| Idle | About USD 0.10, for the sign-up alarm |
| Light load: up to 50 people | About the same. Accounts and the built-in emails are free at this size |

No new service. Billable dimensions touched: one alarm, and more requests, reads, and writes. The sign-in service is free up
to 10,000 active people a month, so only a flood of strangers could cost money there. The alert at USD 5 stays.

## Assumptions

- The home page, sign-up pages, and queue are on production already, and work there as on dev, once opened.
- The school approves people whom it knows. The site has no other proof of who someone is.
- Production's previous version, which the first way back needs, is the one of step 4.

## Dependencies

- **[Spec 014](../014-production/spec.md)**: the setting, the release, and the restore, with its open practice.
- **Specs [021](../021-installable-app/spec.md#before-production) and [022](../022-header-and-footer/spec.md)**, approved for
  production on 2026-12-29.
- **[ADR 0021](../../adr/0021-sign-in-with-amazon.md) and [ADR 0029](../../adr/0029-closed-sign-up.md)**: signing in with
  Amazon, and the closed setting.
- **The architect is not needed**: there is no new service or element, and the design follows accepted records. A
  real email sender or a stronger sign-in for staff would need one.

## Done When

A person who is not the owner has signed up on production and been approved, the owner's check above is recorded, and one
deletion has been done there.
