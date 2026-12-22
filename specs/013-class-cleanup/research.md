# Research: Class Cleanup

## R1. Which part of the service deletes

**Decision**: A new function, `class-delete`, with its own role. It answers four routes under
`/api/admin/` ([contracts/api.md](contracts/api.md)). The admin and courses functions get no new right.

**Rationale**: FR-012 gives the right to delete a class's material only to the part that does it. The admin
function cannot reach courses or files today, and the courses function cannot list files or change classes.
Giving either of them the missing half would let one mistake reach everything. A function costs nothing
while it is not used.

**Alternatives considered**: adding the rights to the admin function; letting the page call the courses
service once for each course, which leaves the order and the checks to the browser.

## R2. Finding every file

**Decision**: List the files bucket under `files/<classId>/`, or `files/<classId>/<yearId>/` in every class
for a year level. The new role may list only names that begin with `files/`. This needs one addition to the
cap on what functions may do (the "permissions boundary"), which **the owner applies with a bootstrap
update**.

**Rationale**: FR-006 includes files that no outline mentions. They exist when an earlier clean-up failed,
and only a list finds them. Entry IDs are checked to be IDs before they are used in a prefix, so an empty
one can never select more than one class.

**Alternatives considered**: deleting only the files that outlines and texts mention, which needs no new
right but leaves lost files for ever, against FR-006 and SC-002; an expiry rule on the bucket, which cannot
be set for one class.

## R3. The time limit

**Decision**: One request does as much as it can and says whether it is done. The function may run 29
seconds. It starts no new work after 22 and then answers "not finished yet". The page repeats the same
request until it is done.

**Rationale**: The gateway gives up after 30 seconds, and AWS does not raise that. An ordinary class, with
up to a few hundred items and files deleted 25 at a time, takes a few seconds after the wait of R4.
Repeating covers any size, with no background job to watch.

**Alternatives considered**: a background job or queue, which is a new part to run and watch for something
done a few times a year.

## R4. Nothing slips in while deleting

**Decision**: The entry gets a mark, `deleting`, and the delete goes in this order:

1. Refuse if the entry is active, has people, or no longer matches what was shown.
2. Set the mark, only if the entry is still retired and unchanged. From then on the courses service treats
   the class as not there, and the entry cannot be renamed or restored.
3. Wait until 10 seconds after the mark was set.
4. Count people again, with a strongly consistent read of each person, and compare the material again. If
   anyone is placed or anything changed, take the mark off and refuse. Nothing is lost.
5. Note in the mark that the check passed. Delete files, then unfinished uploads, then items.
6. Look again. When nothing is left, delete the entry and write the record, in one step.

**Rationale**: The service checks that a class is open and then saves, in two steps. A placement or a save
that passed its check just before step 2 can still arrive after it. The admin and courses functions stop
after at most 5 seconds, so after 10 none is left (FR-007). The mark also shows a stopped delete on the
page, and lets the next request go on without comparing with a state that no longer exists (FR-010, SC-005).

Two administrators can delete the same entry at once: deleting an item twice does no harm, taking the mark
off is refused once the check has passed, and only one of them removes the entry.

**Alternatives considered**: checking the class inside every placement and every course save, which needs a
further right for each function and changes every save; counting people once, which can miss a placement
made at that moment.

## R5. Refusing what has changed

**Decision**: The confirmation loads the numbers together with a `state`: a hash of the entry's name, the
versions of its outlines, syllabuses, and texts, and the names and sizes of its files. The delete sends it
back, and the service compares (FR-005). People are not in it, because anyone placed is a refusal by itself.

**Rationale**: Every saved change raises a version, so nothing added after the page showed the numbers is
deleted unseen. Unfinished uploads are left out, because they expire by themselves.

**Alternatives considered**: comparing the numbers only, which misses a text that was rewritten.

## R6. Trying again

**Decision**: The delete carries a request key, as every write does (V.1). The mark and the final record
keep it. The same key after the end answers "done"; another key answers that the entry is not there.

**Rationale**: If the answer is lost on the way, the page can ask again and learn that it worked, while a
second administrator is told that it was already deleted (FR-009).

**Accepted**: renaming or restoring from another administrator's page that was loaded before the delete
creates the entry again, with that name and no material. It can be deleted again.

**Alternatives considered**: a check against the record in every save of a class, which needs a further right.

## R7. Where the page shows it

**Decision**: A dialog on the **Classes and year levels** page, with the browser's own dialog element, as in
Add weeks. **Delete** appears beside **Restore** on a retired entry.

**Rationale**: The same pattern gives Escape, focus, and screen reader behavior without a library.

**Alternatives considered**: a page of its own, which SC-001 rules out.

## R8. Facts confirmed in the AWS documentation on 2026-12-21

| Fact | Page |
|------|------|
| The gateway waits at most 30 seconds, and this cannot be raised | API Gateway, HTTP API quotas |
| CloudFront waits 30 seconds for the service unless set otherwise. This site does not set it | CloudFront, origin settings |
| A file list returns at most 1,000 names at a time, and needs the right `s3:ListBucket` | S3, ListObjectsV2 |
| `s3:prefix` limits a list to names with that beginning | S3, policy condition keys |
| Without versioning, a deleted file is gone for good | S3, deleting objects |
