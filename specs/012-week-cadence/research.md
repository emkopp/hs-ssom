# Research: How Often a Class Meets

## R1. Where the frequency is kept

**Decision**: A field `every` on the class's outline item, with the values `week`, `2-weeks`, and
`month`. An outline without it is read as `week`.

**Rationale**: The outline is already read whenever Teach opens a class, and written by the same
change that adds weeks, so remembering costs no extra read or write. The words match the choices
("Every week", "Every 2 weeks", "Every month") and the `every: 2 weeks` line in the course files that
spec 013 will import.

**Alternatives considered**: a separate item per class, which adds a read and a write for one word;
a number of days, which cannot say "every month".

## R2. Pages open across the release

**Decision**: The service returns `every` only to a teaching view (`teaching=true` and the reply to a
change). A change MAY leave `every` out, and then the stored value is kept. The web app sends it only
when adding weeks.

**Rationale**: The web app checks every reply strictly. A page loaded before the release would refuse
a reply with a field it does not know. Leaving the field out of what readers get keeps students' pages
working through the release. Only a Teach page left open over the release can fail, until it is
reloaded, as in spec 010. Because old pages never send `every`, and new pages send it only when adding
weeks, no other change can reset it (FR-007). For the minutes when the new website may run against the
old service, a reply without `every` is read as `week`, and adding weeks is refused and can be tried
again.

**Alternatives considered**: returning it to everyone, which breaks every open course page at the
release; always sending it with each change, which lets a page holding an old value overwrite a newer
one if versions agreed, and which the old service refuses.

## R3. The monthly rule

**Decision**: From the first date, take its weekday and its place in the month: the first to fifth
such weekday, from the day of the month divided by 7, rounded up. Each later month gets the same
place, or the month's last such weekday where it has no fifth. Each date is counted from the first
date. All dates are calendar dates in UTC, as today.

**Rationale**: The owner chose to keep the weekday (2026-12-20). Counting from the first date stops a
fifth Monday from turning into a fourth for good after one short month. UTC calendar dates cannot be
moved by a change of clocks. Worked out on 2026-12-20: from 2026-08-10, the second Monday, the dates
are 08-10, 09-14, 10-12, 11-09, 12-14. From 2026-08-31, a fifth Monday, they are 08-31, 09-28, 10-26,
11-30, 12-28, 2027-01-25.

**Alternatives considered**: the same day of the month, which the owner did not choose; counting
each date from the one before, which drifts.

## R4. The choice on screen

**Decision**: A group of three choices under the heading **How often**, between "How many weeks" and
"Date of the first one (optional)". The offered date follows the choice until the teacher changes the
date.

**Rationale**: All three choices are visible at once, and each is read out with the group's name. Three
short words fit the dialog on a phone.

**Alternatives considered**: a drop-down list, which hides the choices behind one more press.

## R5. Analytics

**Decision**: No change. In the `courses-all-items` view, the new field appears in `other_fields` of
the outline's row.

**Rationale**: Nothing is lost, and no query or view changes, so this feature changes no
infrastructure. A column can be added when someone needs to count classes by frequency.

**Alternatives considered**: a new column in `course-contents`, which changes the analytics module for
a value no one has asked to count.
