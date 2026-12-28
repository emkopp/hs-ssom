# Research: Hide Notes

## R1. Where notes are hidden

**Decision**: One constant in the shared rules. While it is `false`, `abilitiesOf` leaves `notes.own` out
for every role.

**Rationale**: The menu, the home page's links, the account page, the notes page, and the notes service all
decide by that one ability already. Screen and service therefore change together, as FR-008 asks, and the
notes code is not touched.

**Alternatives considered**:

- *Delete the links and the page only*: the service would still accept notes that no one can see.
- *Remove `notes.own` from the table of roles*: the same effect, but showing notes again would mean
  remembering which roles had it.
- *A setting read while running*: could be changed without a release, but it adds a setting, a permission,
  and a read on every request for something that changes rarely. Every other rule about who may do what
  also changes only through a release (spec 004, FR-010).
- *Remove the routes from the gateway*: needs an infrastructure change to undo, and the `landing` check and
  the smoke test both use `/api/notes`.

## R2. Keeping the notes tests running

**Decision**: The constant has a small file of its own, and tests that need notes replace that file.

**Rationale**: The notes tests must go on proving that notes would work (FR-009), which needs them shown.
Tried on 2026-12-20 with a throwaway test in each of the service's and the website's tests: replacing one
file of the shared package is seen through the package's normal name in both.

**Alternatives considered**: passing the switch as an argument through every check of access. It would
change many signatures in working code for the tests' sake only.

## R3. Where people arrive

**Decision**: `/courses` for anyone with `courses.view`, and `/account` for everyone else, also when the
account cannot be read.

**Rationale**: Both pages exist and handle every case, and the account page already has words for each
status and a Retry. Deciding by the ability, not by the role, keeps the rule right if roles change.

**Alternatives considered**: opening a student's only class straight away. It would save the one press
left, but a person with several classes would arrive somewhere else, and it was not asked for.

## R4. The test after each release

**Decision**: A new journey signs in and checks what a member can reach. The notes journey is kept and
skipped while notes are hidden.

**Rationale**: The two test users are guests, so they arrive at their account page. The released service
refuses notes, so the notes journey cannot pass there. This is the one exception to FR-009, and the spec
says so. Reading the same constant makes it run again by itself when notes are shown.

**Alternatives considered**: giving the test users a class. That would need the owner to change stored
people, and the local browser tests already cover courses.

## Not proven until it happens

The notes journey against a released site, after notes are shown again. It passed on every release up to
pull request 66. Its only change is that it opens the notes page itself after signing in.
