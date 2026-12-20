# Feature Specification: How Often a Class Meets

**Feature Branch**: `012-week-cadence`

**Created**: 2026-12-20

**Status**: Built on 2026-12-20. The release and the dev checks (T013) are still to come

**Input**: User description: "add weeks every week, every 2 weeks, or monthly". Said earlier the same
day: "I want to update the class builder so that I can say a class is every week, a class is every 2
weeks, classes every month. And then we'll do the auto scheduling sort of like it does now. If I say
every week and I say, well, 5 weeks, it builds 5 weeks with the start date. … The weekly is as
default, and then the people will select for the 2-week rotation or monthly rotation."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Add weeks for a class that meets every 2 weeks or every month (Priority: P1)

A teacher's class meets every other Monday. In **Teach**, they press **Add weeks**, choose "Every 2
weeks", ask for 5, and give August 10 as the first date. The dialog shows Week 1 on August 10, Week 2
on August 24, and so on to Week 5 on October 5. They add them, and the class has five weeks with those
dates. A class that meets once a month does the same with "Every month".

**Why this priority**: This is the request. Today every new week is dated seven days after the one
before, so a class that meets every 2 weeks or every month has to correct each date by hand.

**Independent Test**: In a class with no weeks, add 5 weeks every 2 weeks from a Monday, and 5 weeks
every month from the same Monday. Check the dates shown before adding, and the dates saved after.

**Acceptance Scenarios**:

1. **Given** a class that has never had weeks added with a frequency, **When** the teacher opens the
   Add weeks dialog, **Then** "Every week" is chosen, and adding weeks works as it does today.
2. **Given** "Every 2 weeks", 5 weeks and a first date of Monday August 10, 2026, **When** the teacher
   looks at the dialog, **Then** it shows Week 1 to Week 5 on August 10, August 24, September 7,
   September 21, and October 5.
3. **Given** "Every month", 5 weeks and a first date of Monday August 10, 2026, the second Monday of
   August, **When** the teacher looks at the dialog, **Then** it shows the second Monday of each month:
   August 10, September 14, October 12, November 9, and December 14.
4. **Given** the dates shown, **When** the teacher adds the weeks, **Then** the class has exactly
   those weeks with exactly those dates, not open, after the weeks it had.
5. **Given** no first date, **When** the teacher adds weeks with any frequency, **Then** the new weeks
   have no date, as today.

---

### User Story 2 - Carry on later at the same pace (Priority: P2)

Halfway through the term, the teacher of the every-other-Monday class adds the next five weeks. The
class remembers that it meets every 2 weeks, so the dialog starts with that choice and offers, as the
first date, two weeks after the last dated week. The new weeks carry on where the others stop.

**Why this priority**: Weeks are often added a few at a time. Without it, the teacher would choose
the frequency again each time, and a missed choice would date the weeks a week apart.

**Independent Test**: In a class whose weeks were added every 2 weeks, and whose last dated week is
October 5, open Add weeks. "Every 2 weeks" is chosen and the first date offered is October 19.

**Acceptance Scenarios**:

1. **Given** a class whose weeks were last added every 2 weeks, and whose last dated week is October
   5, 2026, **When** the teacher opens Add weeks, **Then** "Every 2 weeks" is chosen and the first
   date offered is October 19, 2026.
2. **Given** the same class, **When** the teacher changes the choice to "Every week" or "Every month"
   without having touched the date, **Then** the offered date becomes October 12, 2026, or November 2,
   2026, the first Monday of the next month.
3. **Given** the teacher typed or picked a first date themselves, **When** they change the frequency,
   **Then** their date stays, and the dates after it follow the new frequency.
4. **Given** the teacher adds weeks with a frequency other than the class's, **When** anyone who may
   change the class next opens Add weeks, **Then** the new frequency is chosen.
5. **Given** the teacher closes the dialog without adding weeks, **When** it is opened again, **Then**
   the class's frequency has not changed.

### Edge Cases

- **Monthly from a fifth weekday**: a first date of Monday August 31, 2026, the fifth Monday, has no
  match in months with four Mondays. Those weeks fall on the month's last Monday, and months with a
  fifth Monday get it again. The dates are counted from the first date, never from the date before.
- **Year end, February, leap years**: dates are calendar days. Clocks changing in spring and autumn
  move no date.
- **Weeks already in the class**: they and their dates do not change. New weeks are numbered on from
  the highest "Week N", as today.
- **A week whose date was changed by hand**, such as a meeting moved to a Friday: the next date offered
  counts from the last dated week as it now stands. The teacher can change it.
- **The last weeks have no date**: the offered date counts from the last week that has one, as today.
  With no dated week at all, no date is offered.
- **Limits**: 1 to 20 weeks at a time and at most 40 in a class, as today. Twenty monthly weeks span
  more than a school year. That is allowed.
- **A page left open from before the release**: a Teach page may say that the class could not be
  loaded or saved, until it is reloaded. Anything it did save is kept, and so is the class's
  frequency. Students' pages are not affected.
- **Two teachers in the same class**: whoever adds weeks last sets the class's frequency. Their
  changes to the class are kept apart as today (spec 010).
- **A class saved before this release**: it has no frequency, and is treated as every week.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Add weeks dialog MUST let the teacher choose how often the class meets: every week,
  every 2 weeks, or every month.
- **FR-002**: When the dialog opens, the class's own frequency MUST be chosen (FR-007). A class with
  none MUST start with "Every week".
- **FR-003**: When a first date is given, the new weeks MUST be dated from it: 7 days apart for every
  week, 14 days apart for every 2 weeks, and one month apart for every month, under the rule of FR-004.
- **FR-004**: "Every month" MUST date each week on the same weekday of the month as the first date:
  the second Monday each month, for a first date on a second Monday. Where a month has no such day, as
  with a fifth Monday, the week MUST fall on that month's last such weekday. Each date MUST be counted
  from the first date, not from the week before.
- **FR-005**: The first date offered when the dialog opens MUST be one step of the chosen frequency
  after the last dated week. It MUST follow the choice until the teacher changes the date. With no
  dated week, none is offered, as today.
- **FR-006**: The dialog MUST show each new week's name and date before anything is added, and MUST
  update them as soon as the number, the date, or the frequency changes. What is added MUST match what
  is shown.
- **FR-007**: Each class MUST remember its frequency. Adding weeks MUST save the frequency they were
  added with as the class's own, in the same step. Closing the dialog without adding MUST change
  nothing. The frequency MUST be kept when the class is changed in any other way, including by a page
  that does not know of it.
- **FR-008**: New weeks MUST keep today's rules: named "Week N" on from the highest, empty, not open,
  1 to 20 at a time, and at most 40 weeks in a class.
- **FR-009**: Weeks already in a class, their dates, and whether they are open MUST NOT change.
  Dates MUST stay for information only: no week opens by its date.
- **FR-010**: Who may add weeks MUST NOT change (spec 010).
- **FR-011**: The new words MUST be those under "Wording" below.

### Wording

The owner approved these words on 2026-12-20:

| Where | Now | Becomes |
|-------|-----|---------|
| Add weeks dialog, a new choice after "How many weeks" | | **How often**, with the choices "Every week", "Every 2 weeks", and "Every month" |
| Teach page rules (spec 010, `contracts/pages.md`), Add weeks | Dates start seven days after the last dated week and can be changed or cleared. | Dates start one step after the last dated week, every week, every 2 weeks, or every month, and can be changed or cleared. |

The rest of the dialog keeps its words: "How many weeks", "Date of the first one (optional)", and "New
weeks are not open. Students see the name, topic, and date only."

### Out of Scope

Other frequencies, such as every 3 weeks or twice a week; skipping holidays; moving the dates of
weeks already added; naming entries other than "Week N"; opening weeks by their dates; the course
import of spec 013, which reads its own frequency from its file.

### Access Patterns

None new. The frequency is kept with the class's outline. It is read when the outline is read, and
written in the same write that adds the weeks, as today.

### Key Entities

- **Week**: one entry in a class, with a name, an optional topic, an optional date, and whether it is
  open (spec 010). Unchanged.
- **Frequency**: how often a class meets: every week, every 2 weeks, or every month. One per class,
  saved when weeks are added. A class without one meets every week. Students are not shown it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A teacher sets up 10 meetings of an every-other-Monday class, with correct dates, in one
  Add weeks step and with no date corrected by hand.
- **SC-002**: For each frequency, 100% of the dates shown before adding equal the dates saved.
- **SC-003**: Twelve monthly weeks from a given first date fall on the same weekday of the month in
  each month, across a year end and through February in both a leap year and a common year.
- **SC-004**: With "Every week", the dates added are the same as today's for the same number and first
  date.
- **SC-005**: The second time weeks are added to a class, the dialog starts with the frequency used
  the first time, in 100% of cases.

## Cost Impact

No new service or request. Each class stores one short word more, well under USD 0.01 a month.
Expected added monthly cost: USD 0 at idle and at light load.

## Assumptions

- Entries are called "Week N" whatever the frequency, as everywhere else on the site.
- "Every 2 weeks" is 14 days, so the weekday stays the same.
- The frequency only dates new weeks in the dialog. It never moves weeks already added.
- The frequency is saved only by adding weeks. There is no separate setting to change it. The owner
  chose on 2026-12-20 that each class remembers it, and that monthly dates keep the weekday.
- "Class" here is what Teach lists: one class and year level, such as 2026–27 AA.
- Students see nothing new: a week's name, topic, and date, as today.
- The import planned as spec 013 uses the same date rule and sets the class's frequency, so imported
  and added weeks agree.

## Dependencies

- Spec 010: Teach and weeks. This spec replaces "dates seven days apart" in its FR-006 with the
  frequency rule of FR-003, and the Add weeks line of its `contracts/pages.md`.

## Delivery

One pull request, deployable by itself, with as few tasks as possible.
