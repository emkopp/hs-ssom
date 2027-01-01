# ADR 0033: Classes as items, memberships in both directions, and the move from courses

- **Status**: Accepted (approved by the owner on 2027-01-01)
- **Date**: 2027-01-01
- **Detail**: [spec 024](../specs/024-class-builder/spec.md), [research](../specs/024-class-builder/research.md)

## Context

Today a course exists for every pair of class and year level (`COURSE#<classId>#<yearId>`), and who may open it comes from
a `placements` list on the person's record. The owner wants classes that an administrator builds from lists (program, year
level, term, optional group), with teachers and students attached to each. Existing material and access must survive, on
dev and on production, which has run since 2026-12-27.

## Decision

1. **Names.** What the site calls a class today is a *program* on screen. Its stored key (`LIST#CLASS`) and the field
   `classId` do not change, so completions are untouched. In code, keys, and the API a built class is an **offering**, so the
   two can never be confused. Screens call it a class.
2. **An offering is one item** in the people table, beside the lists: `LIST#OFFERING` / `<offeringId>`.
3. **An attachment is two items**, `PERSON#<userId>` / `OFFERING#<offeringId>` and `OFFERING#<offeringId>` /
   `MEMBER#<userId>`, each saying `teacher` or `student`. One transaction writes or deletes both, together with the
   person's record (its version goes up) and a history entry. No new table or index.
4. **These items replace `placements`.** Nothing is copied onto the record, and no list of people onto the offering.
5. **Guards are conditional writes, not `ConditionCheck`.** A transaction that relies on an offering or a list entry puts
   it back unchanged, on the condition that it is as it was read and not being deleted. Functions have no
   `dynamodb:ConditionCheckItem` right, and this way none is needed: no IAM or bootstrap change.
6. **Limits**: 40 classes for each person and 200 people in a class. So every change to one person (roles, retiring) is one
   transaction, under DynamoDB's limit of 100 items.
7. **Copying people** writes 20 people in each transaction. Each person is attached completely or not at all. Running it
   again adds nobody twice.
8. **Course material moves to `COURSE#<offeringId>`** in the courses table and `files/<offeringId>/<itemId>` in the files
   bucket. Item IDs stay. New routes are under `/api/classes`, in the courses function.
9. **The move is an owner command**, run once for each environment, with one switch item that is `moving` and then
   `moved`. While `moving`, old courses can be read but not changed. At `moved`, the new classes replace them in one write.
   The old items and files are deleted only later, by a second command.
10. **The production level rises to 4** with the part that reads the switch, so that no older version can be put back and
    show old material after a move.

## Consequences

- "My classes", "may this person open this class?", and "who is in this class?" are each one strongly consistent read or
  query. The People page and class deletion no longer search the whole `byStatus` index.
- The two items must be written only through the one store that keeps the pair. The person-deletion, restore, and move
  commands are part of that rule. A restore treats attachments as access, and asks before giving any back (ADR 0028).
- A student may now be in several classes. A person who teaches in one class and studies in another gets what each
  attachment says, which narrows spec 005 FR-012.
- The owner has steps for each environment: run the move, check it, and later delete the old data.
- Going back after the move is possible until the old data is deleted, but changes made in the new classes since the move
  are not carried back.
- Addresses of old courses stop working and lead to the list of classes.
- **Cost**: no new resource. Well under USD 0.01 a month more at light load.

## Alternatives

- **One attachment item with an index for the other direction.** Less code, but the index lags, so a person just removed
  could still be listed, and it needs a table change.
- **A list of people on the offering, or of offerings on the person.** Limited by item size, and edits collide. A list on
  the person as well as the items would be a second truth.
- **Keeping the old course keys and pointing each offering at a pair.** No material to move, but new terms would still
  need new keys, leaving two kinds of course for good.
- **Moving by itself, during a release or on first read.** Adds rights to a function or to CI for a single use, and
  nobody sees the result before it takes effect.
