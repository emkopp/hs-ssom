# Contract: A Person's Picture

How [ADR 0032](../../../adr/0032-a-bucket-for-shared-content.md) is built. How it looks and the words are in the
[contract for the screens](screens.md).

## What Is Kept

| Where | What |
|---|---|
| Bucket `<prefix>-shared-...`, object `people/<code>` | The JPEG, as `image/jpeg`. `<code>` is the SHA-256 of the person's ID, in hex. No name, ID, or other metadata |
| Table `people`, item `PROFILE`, new optional attribute `picture` | The time it was saved. Absent when there is none |

The ID is random and long, so the code cannot be turned back or guessed. No new item or index. AP-2 and AP-4 read only the
record, as today. A list of people, such as a class later, has `picture` from the index that it already reads.

## The Bucket

In `infra/modules/data`, in the project's own Region: no public access, `BucketOwnerEnforced`, AES256, HTTPS only, as `files`.

| | Dev | Production |
|---|---|---|
| Versions | Off | On |
| Rule for `people/` | None | Old versions expire after 31 days, then the delete marker |
| `force_destroy` | Yes | No |

- The history period and `force_destroy` are the settings of the files bucket.
- No CORS rules: an `<img>` needs none, and the browser sends nothing to the bucket.
- `img-src` in `infra/modules/web` gains the bucket's address. `connect-src` does not.

New in each environment: the bucket with its settings and policy, and the routes below. No new function, table, or alarm.

## Rights

| Who | New rights | On |
|---|---|---|
| Function `people` | `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` | `people/*` in the bucket |
| Function `admin` | `s3:GetObject`, `s3:DeleteObject` | The same |
| **Ceiling of all functions** (boundary) | `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` | `<prefix>-shared-*/*` |
| **Release and plan roles** | Read and manage the bucket's settings, as for `files` | `<prefix>-shared-*` |
| **The same roles, denied** | Read, write, or delete any object | `<prefix>-shared-*/*` |

A signed link can do only what the function that signed it can. No function may list the bucket.

The last three are in `infra/modules/ci-access`, for **both** environments, so the owner applies them. Tried in a copy: every
policy stays under AWS's 6,144 characters; the largest is 5,810. In this order:

1. A pull request with those rules, their tests, and the new bucket in `scripts/separation-check.ts`. Merge it.
2. The owner: [later bootstrap changes](../../../setup.md#later-bootstrap-changes), with `update` and then `prod`, then part B
   and part A of the [separation check](../../../production.md#the-separation-check).
3. Only then merge the pull request that adds the bucket. Without step 2, the release to dev fails.

## The Routes

| Route | Function | Who | Answer |
|---|---|---|---|
| `GET /api/me` (as today) | people | As today. In a support view it is about the person viewed | Gains `picture`: `{"url": "..."}`, left out when there is none ([D3](../plan-parts-2-and-3.md#decisions)) |
| `PUT /api/me/picture` | people | Approved, and not in a support view | The same `picture` |
| `DELETE /api/me/picture` | people | Anyone with a record, whatever its status, and not in a support view | 204, also when there was none |
| `GET /api/admin/people/{userId}` (as today) | admin | `admin.view` | Gains `picture` |
| `DELETE /api/admin/people/{userId}/picture` | admin | `admin.change` | 204, and an entry in the person's history |

- `PUT` sends `{"jpeg": "<base64>"}` and an idempotency key. Its largest body is 56 KB, a limit of its own.
- Refused: more than 40 KB (40,960 bytes), a side over 256 pixels, not square, or anything that `storedPictureSize` refuses.
  That function takes its limits as input, so that course pictures keep theirs.
- Someone who is new, waiting, declined, or suspended is refused before the body is used.
- Links: made as `pictureLink` does, for 300 seconds, with `private, max-age=3600`. Signing calls nothing, so a list can hold
  one for each person.
- No log line holds a link, a code, or any part of a picture.

## The Order of Writing

**Saving**

1. Answer at once if the idempotency key is already done. Read the record: it must be approved.
2. Check the bytes, then write the object.
3. Write the record in one transaction, as `setName` does: `picture`, `version` one higher, unchanged since it was read, and
   the remembered request.
4. If the record changed meanwhile, read it again. Still approved: repeat step 3, at most 3 times. Otherwise, or if there is no
   record, delete the object and refuse.
5. If step 3 fails for good, delete the object if the record names no picture, and answer with an error.

So a failure leaves at most this person's own newer picture in place of the older one. Trying again puts it right.

**Removing**: delete the object, always, also when the record names none. Then take `picture` off the record. An
administrator's removal writes the `CHANGE#` item in the same transaction, with a new action. If it stops between the two,
the initials show, and trying again finishes it.

## In the Browser

- The copy is made as in `redraw.ts`, cut to a square, at most 256 pixels, and with lower quality until it is under 40 KB.
- The preview before saving is a `<canvas>`, because the policy blocks `blob:` and `data:`. A saved picture is an `<img>`.
- The initials show until the picture has loaded, and when it fails. On the first failure the page asks for the account once
  more, because a link that is over five minutes old no longer works.
- Links are kept in memory only, with the account, so signing out and starting or ending a support view clear them.

## Deleting a Person

Place 4 of [the deletion contract](../../015-open-sign-up/contracts/deleting-a-person.md) stays as it is, and a new place is
added: the object `people/<code>`.

- `look` counts it as `pictures`, by asking for the object and not by reading the record. So one without a record is found.
- `erase` deletes it for every ID, before the record. This also covers `without-account`.
- The command waits 15 seconds between closing the record and erasing. A save that began before the closing is then over,
  because the function stops after 10 seconds.
- The old version on production expires by the rule. The owner's command does not delete versions, as with course files.

## Restoring

The bucket joins the restore, with the same functions as `files/`, for the prefix `people/`, and is counted as `pictures`.

A picture is given back only if **both** are true at the chosen time: the person gets a record that names a picture, and the
object existed. Otherwise:

| Case | The restore |
|---|---|
| No record, or a record without `picture` | Removes the object if there is one now, and brings none back |
| A record with `picture`, but no object at that time | Writes the record without `picture` |

- This is worked out again after the owner's answers, because a "no" can leave someone without a record.
- Someone who gets less access back still gets the picture of that time.
- The code of an ID always leads to the same person, so a picture cannot come back for someone else.
- Order as today: objects first, then records, then removals. The comparison at the end includes the bucket.
- The guide says that a picture removed since the chosen time may return.

## Adding Other Shared Content Later

A new folder, with its own rights for its own function and its own rule for old versions. The bucket, the ceiling, and the
release role stay as they are. The rules for who may see it, deletion, and restore are decided with that feature.

## Cost

AWS's [public prices](https://aws.amazon.com/s3/pricing/) for the project's Region, 2026-12-30: USD 0.023 for each GB a month,
0.005 for 1,000 writes, 0.0004 for 1,000 reads. The first 100 GB sent out each month are free for the whole project.

| A month, 50 people | Amount | USD |
|---|---|---|
| Own picture, 10 loads a day each | 15,000 reads | 0.006 |
| Later, a class of 20 faces opened 500 times | 10,000 reads | 0.004 |
| Saving, 100 times, and storage with old versions | Under 0.01 GB | 0.001 |
| Sent to browsers | At most 1 GB | 0 |

About USD 0.01 for each environment with this use. Beyond the free 100 GB, sending costs about USD 0.09 for each GB (AWS's
example for another Region; not checked for ours).

## Tests

- Each kind of person against each route, also in a support view, and that nobody else's answer holds a link.
- Files with a place, a camera, bytes after the end, a wrong shape, and one byte too many: all refused, and nothing stored.
- Failures after each step of saving and removing, and a record that is closed between them.
- Deletion: a picture with a record, and one without. The last look finds nothing.
- Restore: added, replaced, and removed since; no record; a record without its picture; an owner's "no".
- `tofu test`: the bucket is private, encrypted, and HTTPS only, has the right rule and `force_destroy` in each environment,
  and the course function has no right on it.
- In the browser, under the site's real security rules: shown, failed, an old link, and a second person after the first.
