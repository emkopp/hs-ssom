# Data Model: Approval Queue, Roles, and Admin Section

One new on-demand table, `hs-ssom-<env>-people`, with keys `pk` and `sk`. The notes table is
unchanged.

## Items

| Item | pk | sk | Holds |
|------|----|----|-------|
| Person | `PERSON#<userId>` | `PROFILE` | See below |
| Change record | `PERSON#<userId>` | `CHANGE#<time>#<id>` | actor ID, action, before, after, time |
| Class | `LIST#CLASS` | `<classId>` | name, retired, `deleting` while it is being deleted |
| Year level | `LIST#YEAR` | `<yearId>` | name, order, retired, `deleting` while it is being deleted |
| Delete record | `DELETED#CLASS` or `DELETED#YEAR` | the entry's ID | who started and finished it, and when |
| Administrator count | `COUNT#ADMIN` | `COUNT` | number of approved administrators |
| Impersonation | `PERSON#<supportId>` | `SESSION` | target ID or role, started, `expiresAt` |
| Idempotency | `IDEM#<actorId>` | `<key>` | request fingerprint, `expiresAt` (24 hours) |

A retired class or year level with no people can be deleted for good. `deleting` and the delete record are
described in [spec 013](../013-class-cleanup/data-model.md).

`expiresAt` is the table's time-to-live attribute. Removal can lag, so the service also
compares the time itself.

## Person

| Field | Rule |
|-------|------|
| `userId` | Cognito `sub` |
| `email` | Lowercase, trimmed |
| `name` | 1 to 100 characters after trimming; absent until given |
| `status` | `new`, `waiting`, `approved`, `declined`, `suspended` |
| `roles` | Subset of `guest`, `student`, `teacher`, `administrator`, `support`; at least one when approved |
| `placements` | List of `{classId, yearId}`: at most one for a student who is not a teacher; up to 20 for a teacher; none otherwise |
| `createdAt`, `queuedAt` | Time |
| `version` | Number, raised by each change |
| `nameKey` | Lowercase name, or the address while there is no name; used for sorting |

## Indexes

| Index | Partition key | Sort key | Serves |
|-------|---------------|----------|--------|
| `byQueue` | `queue` (`waiting`, present only while waiting) | `queuedAt` | AP-3, oldest first |
| `byStatus` | `status` | `nameKey` | AP-4 |
| `byEmail` | `email` | none | AP-5 |

Only person items have these attributes, so only they appear in the indexes. Filtering by
role, class, or year is a filter on the `byStatus` query: fine for hundreds of people, and
to be revisited before thousands. No request uses `Scan`.

## Access patterns

| Spec | Operation |
|------|-----------|
| AP-1 | Get person, strongly consistent; for support also get `SESSION` |
| AP-2 | Create on confirmation (only if absent); set name |
| AP-3 | Query `byQueue` |
| AP-4 | Query `byStatus`, paged, with filters |
| AP-5 | Query `byEmail` |
| AP-6 | Transaction ([research R6](research.md#r6-safe-changes)) |
| AP-7 | Query the person's `CHANGE#` items, newest first |
| AP-8 | Put, get, delete `SESSION`; write a change record at start and end |
| AP-9 | Query `LIST#CLASS` or `LIST#YEAR`; put one item |

An impersonation that times out writes no end record; the start record holds its end time.

## States

```text
(confirmed) -> new -> waiting -> approved <-> suspended
                          \----> declined -> approved
```

Imported accounts start as `approved` guests.
