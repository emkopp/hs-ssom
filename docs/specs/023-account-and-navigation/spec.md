# Feature Specification: Account and Navigation

**Feature Branch**: `023-account-and-navigation`

**Created**: 2026-12-30

**Status**: **Building is approved** by the owner's words of 2026-12-30: "once this is specified start building". The
navigation needs no review: "I will trust on the option chosen so no review is needed." So part 1 has nothing open.
**All three parts are approved for production, in one release**: "I will roll all of these changes into one big
production release." The owner approved ADR 0032 and the words of the privacy page on 2026-12-30, so [nothing is open any
more](#approved-by-the-owner). Part 2 still waits for [the owner's steps](#dependencies) before it is merged.

**Input**: The owner, 2026-12-30: "i want to create a spec for making the navigation more clean. First i want to move
account under a popup like on google. See image. This would also include a more robust account and personalization
process. Like uploading a picture that we turn into a thumbnail. Until a picture is provided we can just use the first
letters of first and last name. Create optional collection points like facebook, twitter, linkedin, x and such for their
profile. When they complete a class or semester we can track their completion here also as a completion (not the source
of truth). We will store other completion actions like fast tracks and other objectives in the future (not now, put some
of this as future ideas). When going into the admin section and sections with multiple options with menu i want to
emulate the menuing for fast tracks. Image 2 is what it is and Image 3 is more how i want the options to be presented.
Have the UX expert come up with an industry standard classic navigation paradigm and put it in. I will trust on the
option chosen so no review is needed. once this is specified start building."

The images show Google's account popup, today's plain links in Admin, and the bar of books in the Irenaeus fast track.

## In Short

| Part | What people get | New data | Held up by |
|---|---|---|---|
| **1. Navigation** | A round button with their initials opens their account. Admin's pages stand in a bar like the one in the fast tracks | None | Nothing |
| **2. Profile** | An optional picture in place of the initials, and optional links to their pages elsewhere | Picture, links | The owner's steps for the place where pictures are kept ([Dependencies](#dependencies)) |
| **3. Completions** | The classes and semesters they completed, on their account | Completions | Nothing |

Each part is released to dev by itself. Parts 2 and 3 need part 1 but not each other, so either may come first.
Production gets all three together.

How it looks, where each thing stands, and the words on the screens are in the [contract for the
screens](contracts/screens.md). This spec says what has to be true.

## Clarifications

### Session 2026-12-30

Settled by the owner's request, or read from the site as it is:

- Q: Twitter and X? → A: One service. The site calls it X and accepts the old addresses too
- Q: "First letters of first and last name", but the site keeps one name, not two? → A: The first letter of the first
  word and of the last word. People are not asked for their name again
- Q: What does the site record today about classes and semesters? → A: Only where a person is **now**: a class and a
  year level, at most one for a student and up to 20 for a teacher. A class or year level can be retired, which only
  means that it is no longer offered. **Nothing says that a person finished anything, and the site has no semesters.**
  The history of a person shows moves between classes, which are not completions. So a completion is something new, and
  someone has to record it
- Q: What is the source of truth? → A: Not this site: the owner said "not the source of truth". That it is the school's
  own records, kept elsewhere, is an assumption, because nothing on the site holds them
- Q: Which sections get the bar? → A: Those with several pages of their own. Today that is Admin: Approval requests,
  People, and Classes. The contract for the screens names any other

### The Owner's Answers of 2026-12-30

To five recommendations, word for word:

> 1 yes. 2. the person can opt into private for all the links. The picture will be used for a thumbnail if they select
> it or the default. 3. yes 4. I will roll all of these changes into one big production release. 5. pictures may need to
> be kept in an S3 dedicated to shared content. Since in the future other people may be able to see comments from other
> students (not designed yet) but the teachers and admins may need to see their class particfipants.

Then, about private links, they were shown "If it's on, only that person sees them. If it's off, anyone allowed to see
their account can." They answered: "yes, start the private links on by default".

| # | About | What this spec takes from it |
|---|---|---|
| 1 | The services | Facebook, X, LinkedIn, and Instagram, all optional |
| 2 | The links | One choice, **private**, covers all of a person's links. **It is on until the person turns it off.** On: only that person sees them. Off: so do those who may see the account, today administrators and support staff |
| 2 | The picture | **A reading, not their words.** It has no such choice. It is the person's thumbnail wherever the site shows them, or their initials if they chose none. So more people will see it as pages are added |
| 3 | Who records a completion | Administrators only, on the person's page, one person at a time |
| 4 | Production | All three parts, in one release |
| 5 | Where pictures are kept | A place meant for what people share, apart from course files: [ADR 0032](../../adr/0032-a-bucket-for-shared-content.md), approved |

Teachers and administrators seeing the people in a class, and comments between students, are what the owner says "may"
come. They are not designed and are in the [future ideas](../../future-ideas.md).

## Approved by the Owner

On 2026-12-30, word for word: "yes, approve ADR 0032 and the privacy wording". They had been shown the answer of the ADR,
with its cost and their steps, and every sentence below that was proposed for the privacy page.

| # | Question | Answer |
|---|---|---|
| Q1 | Are the [new words of the privacy page](#wording) right? | Yes. **They are fixed: nobody rewords them** without asking the owner again |
| Q2 | Is [ADR 0032](../../adr/0032-a-bucket-for-shared-content.md) right: a private place of its own for shared content, with people's pictures first? | Yes. [The owner's steps](#dependencies) on their computer come before part 2 is merged |

## User Scenarios & Testing *(mandatory)*

**The account button** is the round button in the header, with initials or a picture. **The account panel** is what it
opens. **Staff** means administrators and support staff. **Member** means anyone signed in, whatever their status. A
**completion** is a note that a person completed a class or one semester of it.

### User Story 1 - Find my account in one place (Priority: P1, part 1)

A student presses the round button with their initials. A panel shows who is signed in, with the ways to their account
and out of it.

**Why this priority**: The owner's first request. It takes "Account" out of the row of pages, and parts 2 and 3 build on
it.

**Independent Test**: As each role, as someone waiting, and in a support view, on a phone and a computer, open the
panel, close it in each way, go to Your account, and sign out.

**Acceptance Scenarios**:

1. **Given** a member named with two or more words, on any page, **When** they look at the header, **Then** a round
   button shows the first letter of the first word and of the last word, and "Account" is no longer among the page
   links.
2. **Given** that button, **When** they press it, **Then** a panel opens that shows whose account it is and has the ways
   to **Your account** and **Sign out**, and the page behind it does not move.
3. **Given** the open panel, **When** they press the button again, press outside it, press Escape, choose a link, use
   Back or Forward, or move past its ends by keyboard, **Then** it closes.
4. **Given** a visitor, **When** they look at the header, **Then** there is no account button, and **Sign in** and
   **Sign up** are as today.
5. **Given** a support person viewing the site as someone else, **When** they open the panel, **Then** nothing in it
   mixes the two people, and it is clear whom **Sign out** signs out.

---

### User Story 2 - Move between the pages of Admin (Priority: P1, part 1)

An administrator goes from approval requests to people to classes with a bar like the one in the fast tracks, and always
sees which one they are on.

**Why this priority**: The owner's second request, for the people who use Admin most.

**Independent Test**: As an administrator and as support, on a phone and a computer, go through all of Admin's pages by
touch and by keyboard, and open one person.

**Acceptance Scenarios**:

1. **Given** any page of Admin, **When** it opens, **Then** the bar shows all of the section's pages and marks the
   present one.
2. **Given** the page of one person, **When** they look at the bar, **Then** **People** is marked, and leads back to the
   list.
3. **Given** a window 320 pixels wide, **When** they use the bar, **Then** every page can be reached and nothing is cut
   off.
4. **Given** a person who may not see Admin, **When** they open one of its pages, **Then** they are refused and see no
   bar, as today.

---

### User Story 3 - Add my picture (Priority: P2, part 2)

A student chooses a photo from their phone, sees how it will look, and saves it. It takes the place of the initials.

**Why this priority**: It makes the account theirs, but nobody is blocked without it.

**Independent Test**: On a phone and a computer, add, replace, and remove a picture. Look at what is kept for hidden
details. Look for it as staff, as a teacher, and as another student.

**Acceptance Scenarios**:

1. **Given** an approved person without a picture, **When** they choose a photo, **Then** they see it as it will look,
   and nothing is kept until they save it.
2. **Given** a saved picture, **When** they open any page, on any device, **Then** the account button and panel show it.
3. **Given** a photo that holds the place where it was taken, **When** it is saved, **Then** what is kept holds no
   place, camera, date, or other hidden detail.
4. **Given** a file that is not a picture, is of a kind not accepted, or is too large, **When** they choose it, **Then**
   they are told why, and what they had stays.
5. **Given** a saved picture, **When** they remove it, **Then** the initials are back everywhere.
6. **Given** a teacher or another student, **When** they try to get the picture, also by asking the service directly,
   **Then** they are refused.

---

### User Story 4 - Add links to my pages elsewhere (Priority: P3, part 2)

A student adds the address of their Facebook or LinkedIn page, or none at all.

**Why this priority**: Optional, and of use to others only when they are shared.

**Independent Test**: For each service, save a right address, one without "https://", one of another site, and one that
only looks right. Remove one. Look as staff and in a support view, with private on and off.

**Acceptance Scenarios**:

1. **Given** Your account, **When** an approved person looks at their profile, **Then** there is one place for each of
   the four services, and it is clear that each is optional, that private is on, and who sees the links if it is off.
2. **Given** the address of a page on the right service, **When** they save it, **Then** it is shown to them as a link
   that opens in a new tab.
3. **Given** an old twitter.com address, **When** they save it, **Then** it is kept as X.
4. **Given** an address of any other site, **When** they save it, **Then** it is refused, with what is expected, and
   nothing is lost of what they typed.
5. **Given** links with private on, **When** staff look at the person's page, or at the site as that person, also by
   asking the service directly, **Then** they get none of them, and nothing says that there are any.
6. **Given** the same links, **When** the person turns private off, **Then** staff see all of them. **When** the person
   turns it on again, **Then** staff see none, from the next time they load the page.

---

### User Story 5 - See what I completed (Priority: P2, part 3)

An administrator records on a student's page that they completed a class. The student sees it on their account.

**Why this priority**: It is of lasting value to students, but the school's own records already hold it.

**Independent Test**: As an administrator, record a completion with a semester and one without, and remove one. Look as
the student, as support, as a teacher, and as another student. Then retire and delete the class, and look again.

**Acceptance Scenarios**:

1. **Given** an approved person's page in Admin, **When** an administrator records a completion with a class, a year
   level, a date, and, if they like, the name of a semester, **Then** it is on that page and on the person's account.
2. **Given** a person with completions, **When** they open Your account, **Then** they see each one, newest first, and
   words that say that the school's own records are the official ones.
3. **Given** a completion made by mistake, **When** an administrator removes it, **Then** it is gone from both pages,
   and the person's history shows who recorded and who removed it, and when.
4. **Given** a class that was renamed or deleted since, **When** the person looks, **Then** the completion still has the
   names it was recorded with.
5. **Given** a support person or a teacher, **When** they try to record or remove one, also by asking the service
   directly, **Then** they are refused.

### Edge Cases

- **The name is one word**: one letter. **There is no name yet, or the account is loading or cannot be read**: a plain
  sign for a person, and the panel still has **Your account** and **Sign out**.
- **The name starts with an accent, a letter of another alphabet, or a sign**: the first whole character, as people see
  it.
- **Someone who is new, waiting, declined, or suspended**: has the button and panel. They cannot add a picture or links,
  so a stranger who signs up cannot store pictures here. What they had from before they can still remove, and make
  private.
- **The picture cannot be loaded**: the initials, with no broken picture.
- **Two people use the same browser, one after the other**: the second never sees the first one's initials or picture.
- **A picture that is not fit**: an administrator can remove it, or a link that they can see. The person can add
  another. Nobody else sees a private link, so there is nothing to remove it for.
- **The connection fails while saving**: the old picture or links stay, and trying again saves once.
- **Two windows change the profile at once**: the later one is told, or its change holds as a whole. The two are never
  mixed.
- **A person is moved to another class**: their completions stay.
- **The same class, year level, and semester is recorded twice**: refused, with the one that is there.
- **A restore**: see [FR-023](#functional-requirements).

## Requirements *(mandatory)*

### Functional Requirements

**Part 1: the account button and panel**

- **FR-001**: The header of every page MUST have the account button for a member and MUST NOT for a visitor. It takes
  the place of the **Account** link among the pages.
- **FR-002**: The button MUST show the first character of the first word and of the last word of the name, in capitals,
  or one for a name of one word, or a plain sign when there is no name.
- **FR-003**: The panel MUST show whose account it is, and lead to **Your account** and **Sign out**. It MUST open and
  close as in [story 1](#user-story-1---find-my-account-in-one-place-priority-p1-part-1).
- **FR-004**: In a support view, the button and panel MUST NOT show a detail of one person as another's, and **Sign
  out** MUST do what it does today.
- **FR-005**: Every way that [spec 022](../022-header-and-footer/spec.md) promises MUST stay: from every page to Home,
  to Privacy, to each page of the member, to Your account, and to **Sign out**, in at most 2 presses.
- **FR-006**: Part 1 MUST NOT collect, keep, or send anything new.

**Part 1: the bar of a section**

- **FR-007**: Admin, and each section that the [contract](contracts/screens.md) names, MUST show its pages in one bar of
  the same kind as the fast tracks', with the present page marked, and not by color alone. A page inside another, such
  as one person, MUST mark the page it belongs to.
- **FR-008**: The bar MUST show only what the person may see. What each may see and do does not change.

**Part 2: the picture**

- **FR-009**: An approved person MUST be able to add, replace, and remove one picture of their own, and MUST see how it
  will look before it is kept. Nobody can add one for someone else.
- **FR-010**: JPEG, PNG, and WebP files of up to 10 MB MUST be accepted, the same as for pictures in courses. A photo
  taken or chosen on a phone MUST work. Any other file MUST be refused with the reason.
- **FR-011**: Only one small square copy MUST be kept, at most 256 pixels a side and 40 KB. The original MUST NOT be
  kept. The copy MUST hold no hidden details, and the service MUST refuse one that does, or that is larger, whatever
  sent it.
- **FR-012**: The picture MUST stand wherever the site shows that person's initials, and the initials MUST stand there
  when there is no picture. It MUST NOT be reachable without signing in, except by a link that works for a few minutes,
  as for course files.

**Part 2: the links**

- **FR-013**: An approved person MUST be able to save, change, and remove one address for each of Facebook, X, LinkedIn,
  and Instagram. All are optional, and nothing on the site may depend on them.
- **FR-014**: The service MUST accept only a secure address of a page on that service's own site, and MUST keep only the
  part that names the page. The site cannot check that the page is the person's own, and MUST NOT say so.
- **FR-015**: Nothing MUST be sent to these services, and nothing of theirs shown, until someone opens a link. It opens
  in a new tab, and the other site is not told which page it was opened from.

- **FR-029**: One choice, **private**, MUST cover all of a person's links. It MUST be on until the person turns it off,
  and they MUST be able to turn it on again at any time, whatever their status. While it is on, the service MUST give
  the links to nobody but the person: not to staff, and not in a support view. Staff MUST NOT be told that there are
  private links. Your account MUST say who sees the links in each state.

**Part 2: who sees what**

- **FR-016**: With these parts, only the person, administrators, and support staff MUST be able to see a picture, and
  links that are not private. Your account MUST say so where they are added. A later spec that shows either to more
  people MUST change the privacy page with it, and MUST decide what becomes of links shared before then.
- **FR-017**: An administrator MUST be able to remove a person's picture, or a link that is not private. The person's
  history then says who did it and when, but not what was removed.

**Part 3: completions**

- **FR-018**: An administrator, and nobody else, MUST be able to record a completion for an approved person: the class,
  the year level, the date, and optionally the name of a semester, such as "Fall 2026". They MUST be able to remove one.
  Both go into the person's history. A retired class or year level can be chosen, and is marked as retired, because
  people completed them too. A date after today, by the administrator's calendar, MUST be refused.
- **FR-019**: A completion MUST keep the names it was recorded with, whatever becomes of the class or year level.
- **FR-020**: The person MUST see their completions on Your account, with words that say that the school's own records
  are the official ones. Administrators and support staff MUST see them on the person's page. Nobody else may.
- **FR-021**: Nothing on the site may depend on a completion: no right, class, or approval. The site MUST NOT record one
  by itself.

**All new data**

- **FR-022**: Deleting a person, and deleting a record that has no account ([spec
  015](../015-open-sign-up/contracts/deleting-a-person.md)), MUST remove their picture, links and the choice about them,
  and completions, count them before asking, and look for them again at the end. Kept copies MUST be gone at most 35
  days later.
- **FR-023**: After a [restore](../../production.md#restoring-data), links, the choice about them, and completions MUST
  be as at the chosen time. But links that are private now MUST stay private. A picture MUST be the one of that time, or
  missing, with the initials in its place, and never someone else's. Whoever gets no record back MUST get none of these
  back. The guide MUST say that a picture or link removed since may return.
- **FR-024**: The [privacy page](#wording) MUST change in the same release that starts to collect something, and not
  before.
- **FR-025**: In a support view, support staff see these as the person does, except links that are private, and MUST NOT
  be able to change any. No technical record may hold a picture, an address from a link, or a completion.
- **FR-026**: The guides that list what is kept about a person and what deletion removes MUST change with parts 2 and 3.

**Quality**

- **FR-027**: All of it MUST meet WCAG 2.2 level AA and work by touch, keyboard, and screen reader, from 320 pixels wide
  and with text at 200%. A screen reader MUST be told what the account button is, whether the panel is open, and which
  page of a section is the present one. The picture needs no description, because the name stands with it.
- **FR-028**: The [brand style](../../design/README.md) MUST describe the account button, the panel, and the bar.

### What This Changes in Earlier Specs

| Where | What changes |
|---|---|
| [022](../022-header-and-footer/spec.md) | FR-003, FR-011, FR-012, FR-014, and FR-015: **Account** and **Sign out** move from the row and menu to the panel, as the contract for the screens says. The rest holds |
| [004](../004-roles-and-admin/spec.md) | The links between Admin's pages become the bar. A person's page gains the picture, links, and completions. In part 1, the Support page's heading "Support" ([its text](../004-roles-and-admin/contracts/pages-and-text.md)) becomes "View as someone". The link in the header stays "Support" |
| [016](../016-fast-tracks/spec.md) | In part 1: Architecture is a page in the bar of Support, not a link on its page. For administrators, who have only Architecture there, **Support** leads straight to it. Who may see what does not change |
| [021](../021-installable-app/spec.md) | FR-010 to FR-013, FR-015, and FR-022, with part 2 or 3, whichever is first: the box to stay signed in and the note about the phone move from Your account to **Sign-in and devices**, a page beside it. Their words and what they do stay |
| [006](../006-amazon-sign-in/contracts/pages-and-text.md) | The privacy page's words, in parts 2 and 3 |
| [015](../015-open-sign-up/contracts/deleting-a-person.md) | More places that deletion looks in, in parts 2 and 3. FR-016 of [its spec](../015-open-sign-up/spec.md), about staff on production, holds for **Sign-in and devices** too |

### Key Entities

- **Picture**: one small square copy for each person. Belongs to the person.
- **Profile link**: a service and the address of a page there, at most one for each service. Belongs to the person.
- **Private**: one choice for each person, about all their links. On until they turn it off.
- **Completion**: a person, the names of a class and a year level, a date, perhaps a semester, who recorded it, and
  when. Recorded by the school.

### Access Patterns

| # | Part | Who | Operation | How often | Size |
|---|---|-----|-----------|-----------|------|
| AP-1 | 1 | Member | Reads their own account, by their ID | With each page, as today | As today |
| AP-2 | 2 | Member | Gets their own picture and links, by their ID | With each page (picture), on Your account (links) | At most 40 KB, and 4 addresses |
| AP-3 | 2 | Approved person | Saves or removes their picture, or their links and whether they are private | A few times a year | The same |
| AP-4 | 2, 3 | Staff | Get one person's picture, links that are not private, and completions, by the person's ID | On opening a person's page | The same, and AP-5 |
| AP-5 | 3 | Member | Reads all their own completions, by their ID, newest first | On opening Your account | A few |
| AP-6 | 3 | Administrator | Adds or removes one completion of a person | Mostly at the end of a semester, up to 100 in a day | One |
| AP-7 | 2, 3 | Owner | Finds and deletes everything of one person, by their ID | A few times a year | All of the above |

No list of people by completion, picture, or link is needed.

### Out of Scope

- Completions of fast tracks and of other objectives, which are in the [future ideas](../../future-ideas.md), and
  certificates.
- Recording a whole class at once. Recommended only if one at a time proves too slow.
- Semesters as something that the site knows, moving people to the next year, or any link from a completion to a right.
- Pictures or links shown to teachers or other members, the people in a class, comments, a list of members, or pages
  about people. The people in a class, and comments, are in the [future ideas](../../future-ideas.md).
- A private choice for each link by itself, or for the picture. Who wants no picture shown adds none, or removes it.
- Changing one's own name or email address, other services than the four, and pictures taken from Amazon or from those
  services.
- New pages in Admin, and new names for the present ones.

## Wording

**The privacy page. Approved by the owner on 2026-12-30** (Q1). New words are in **bold**. The date at the page's end becomes the day
of the release. The other words on the screens are in the [contract](contracts/screens.md).

### With Part 2

| Where | Text |
|---|---|
| What we collect, a new point after "If you teach, the course material you add." | **If you choose to add them, a picture of yourself, links to your pages on Facebook, X, LinkedIn, and Instagram, and whether those links are private. We keep only a small copy of the picture, without hidden details such as where it was taken.** |
| What we use it for | To let you sign in, to decide what you may see, to show you your courses, **to show who you are,** and to keep the site working. |
| Who can see it, second point | School support staff can look at the site as you see it, to help with a problem. Each visit is recorded. **They do not see links that are private.** |
| Who can see it, a new point after the second | **Your picture takes the place of your initials on this site. Today it is shown only to you, school administrators, and support staff. We will change this page before anyone else can see it.** |
| Who can see it, another new point | **Links to your pages are private until you turn that off. While they are private, this site shows them only to you. If you turn it off, school administrators and support staff can see them too. Nothing is sent to those other sites until someone opens a link.** |
| Your choices, a new last paragraph (moved there from after the first; the owner, 2026-12-30: "yes, move the paragraph and release it to dev") | **On Your account, you can change or remove your picture and links, and make your links private again, at any time. A school administrator can remove your picture, and links that are not private. Copies that we keep to recover from mistakes are gone up to 35 days after that.** |
| Your choices, deletion | We then delete your account, **your picture and links,** and what the school recorded about you within 30 days. |

"The people who run the site for the school can also reach the stored data and its backups" stays, and holds for private
links too. So the page says to whom the site **shows** them.

### With Part 3

| Where | Text |
|---|---|
| What we collect, what the school records | What the school records about your account: whether it is approved, your role, your class and year, **the classes and semesters you completed,** who changed these and when, visits by support staff, and when you connected Amazon. |
| What we use it for | ... to show you your courses **and what you completed,** ... |

"Other members cannot see your details" stays, and is true of all three parts. An administrator's ID stays in a
completion that they recorded, which the page already says of changes to another person's account.

## Success Criteria *(mandatory)*

### Measurable Outcomes

**Part 1**

- **SC-001**: On 100% of pages, for each of the 5 roles, a person who is not approved, and a support view, the header
  has the right links, the account button, and the right initials. For a visitor it has no account button.
- **SC-002**: From any place on any page, a member reaches Your account, **Sign out**, and each of their pages in at
  most 2 presses.
- **SC-003**: In Admin, each of the 3 pages is 1 press from every other, at 320, 390, and 1280 pixels wide.
- **SC-004**: Part 1 sends the service 0 new kinds of request and keeps 0 new things.

**Part 2**

- **SC-005**: A person adds a picture from their phone in under 1 minute, with no help.
- **SC-006**: Of test photos that hold a place, camera, or date, 0 kept copies hold any, and 100% of files that still do
  are refused when sent straight to the service.
- **SC-007**: Of a list of wrong addresses, among them other sites, look-alikes, and addresses that would run something,
  0 are kept.
- **SC-008**: For every kind of person against every action on pictures, links, and completions, 100% of results match
  FR-009, FR-013, FR-016 to FR-018, FR-020, FR-025, and FR-029, also without the screen. Of private links, anyone but
  the person gets 0.

**Part 3**

- **SC-009**: An administrator records a completion in under 30 seconds from the person's page.
- **SC-010**: After the class of a completion is deleted, 100% of its words are still on the person's account.

**Parts 2 and 3**

- **SC-011**: After a person is deleted, the last look finds 0 pictures, links, and completions of theirs. In a tested
  restore, 0 people without a record get any back.
- **SC-012**: 0 sentences on the privacy page are untrue after each release.

**All**

- **SC-013**: The automatic accessibility check finds 0 serious problems, with the panel open and closed, and 0 pages
  scroll sideways at 320 pixels.

### The Owner's Check on Dev

| # | Part | Try | Expected |
|---|---|---|---|
| 1 | 1 | On a phone and a computer, press the round button, then press beside it | Your initials. The panel opens and closes |
| 2 | 1 | Open Admin, go to People, and open a person | The bar stays, with People marked |
| 3 | 2 | On an iPhone, add a photo from the camera or library | It is shown in place of the initials, the right way up |
| 4 | 2 | Paste your Facebook address, then the address of another site as LinkedIn | The first is kept, the second refused |
| 5 | 2 | Look at your own page in Admin. Then turn private off for your links, and look again | No link, then the one you added |
| 6 | 3 | Record a completion for a test student, and look as them | It is on their account, with the words about the official records |

## Cost Impact

Planning targets, **not checked prices** except where it says so; the plan confirms them. There is no new service.

| Part | Billable dimensions | Idle | Light load, up to 50 people |
|---|---|---|---|
| 1 | None | USD 0 | USD 0 |
| 2 | Storage and requests for small pictures, and small reads and writes | USD 0 | Under USD 0.05 a month |
| 3 | Small reads and writes | USD 0 | Under USD 0.01 a month |

Part 2 is checked in the [contract for pictures](contracts/pictures.md#cost): about USD 0.01 a month for each environment.
The total for dev and production stays within the USD 5 a month of spec 015.

## Assumptions

- More services can be added later, each with new words on the privacy page.
- A completion is of a class with its year level, because that is how the site places people. The semester is only a
  name that the administrator types.
- All members are adults (the owner, 2026-12-29, [spec 015](../015-open-sign-up/spec.md)).
- An iPhone turns its photos into JPEG when a page asks for one. Check 3 of the owner proves it.

## Dependencies

- **[The contract for the screens](contracts/screens.md)**, by the user-experience-expert: looks, layout, and words for
  all three parts. The owner has said that the navigation in it needs no review.
- **[ADR 0032](../../adr/0032-a-bucket-for-shared-content.md), for part 2 only**, by the architect, and its
  [contract](contracts/pictures.md): where pictures are kept and how they reach the page, so that deletion and restores
  cover them (FR-012, FR-022, FR-023) and later pages can show them to more people. **Approved** by the owner on
  2026-12-30. Making the small copy follows [ADR 0025](../../adr/0025-pictures-and-youtube-in-course-text.md), decision
  3.
- **The owner's steps on their computer, for part 2**, because the release may not yet set up this place. In this order:
  1. The owner approves ADR 0032. Done on 2026-12-30.
  2. The change to the release rights is merged, as a pull request of its own.
  3. The owner applies it, for dev and then for production ([later bootstrap
     changes](../../setup.md#later-bootstrap-changes)), and runs both parts of the [separation
     check](../../production.md#the-separation-check): B, then A.
  4. Only then is part 2 merged. Without step 3, its release to dev fails.
- **[Spec 015](../015-open-sign-up/spec.md)**: deletion, restores, and the privacy page. Its steps today do not know the
  new data. In particular, a restore leaves out only the history of a person without a record, so parts 2 and 3 have to
  add theirs.

## Before Production

- The owner releases all three parts together. If production needs something else before that, a release takes a whole
  version of the site, with whatever is merged by then: the owner decides.
- With sign-up open there, the data of parts 2 and 3 is real from the first day. FR-022 to FR-024 hold in the release
  that brings it.

## Done When

For each part: it is released to dev, its success criteria have a test or a recorded result, and the owner has been
given its checks. The spec is done when all three are.
