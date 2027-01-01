# Contract: Deleting a Person

For FR-009 to FR-012 and FR-014. Only the owner runs these commands, with `AWS_PROFILE` set, at a keyboard, never in CI.

## Where the Data Is

`<id>` is the account's lasting ID. Items marked "short-lived" also expire by themselves.

| # | Place | What | Found by | Removed |
|---|---|---|---|---|
| 1 | Cognito | A password account: address, name, password, and the attribute with Amazon's address. Finished or not | The address | Yes |
| 2 | Cognito | The connection between that account and Amazon | The account's `identities` | Yes, before the account |
| 3 | Cognito | An Amazon account that is not connected: name and Amazon's address | Its record's ID; or, with no record, Amazon's address | Yes |
| 4 | Table `people` | `PERSON#<id>`: `PROFILE` (name, address, status, roles, class), `LINKS` (profile links), `COMPLETIONS` (the classes and semesters completed; [spec 023](../../023-account-and-navigation/spec.md)), each `CHANGE#...`, and `SESSION` | Index `byEmail`, then the key | Yes |
| 5 | `people` | `ADDRESS#<hash>`: the mark that reserves the address for an Amazon account | The address | Yes, if it names a person being deleted, or an ID with no record |
| 6 | `people` | `PERMIT#<hash>` and `LINK#<hash>` (holds the address and Amazon's ID). Short-lived | The address; index `byEmail` | Yes |
| 7 | `people`, `notes` | `IDEM#...` of this person: hashes only. Short-lived | The person's key | Yes |
| 8 | Table `notes` | Saved notes. Only dev has any | The ID | Yes |
| 9 | Table `approved-emails` | An address from the time before approval (specs 001 to 004). No longer used | The address | Yes |
| 11 | Table `people` | `PERSON#<id>` / `OFFERING#<class>` with `OFFERING#<class>` / `MEMBER#<id>`: the person in a built class ([spec 024](../../024-class-builder/spec.md)) | The person's key | Yes, both together |
| 10 | Bucket of shared content | The person's picture, `people/<one-way code of the ID>` ([ADR 0032](../../../adr/0032-a-bucket-for-shared-content.md)). Production keeps its old version for 31 to 32 days | The ID, whether a record names it or not | Yes, before the record |

**What stays** (FR-012), for the guides:

- Course material. It does not say who wrote it.
- The ID, with no name or address: in other people's history, in a support person's running view, and for a day or so in the
  courses table's `IDEM#...` and upload items.
- Kept history: the tables' backups, and the exports of a restore until `confirm` or for a day. On dev, also the
  [daily copies](../../../operations.md#analytics), for up to 31 days, with name and address.
- Technical records without a name or address, for up to 30 days, and AWS's own record of sign-in requests.
- What the person's own browser keeps, such as reading progress.

## `npm run people -- dev|prod delete <address>`

**Looks first, and changes nothing:**

1. Reads every item of `byEmail` for the address, and the whole list of sign-in accounts.
2. An account belongs to the deletion if one of these is true:
   - it is a password account with this address;
   - its ID is that of a record with this address;
   - it is an Amazon account with this address from Amazon, **and it has no record**.
3. Any other account that shows this address from Amazon belongs to someone else, by its own address or record. It is named
   as "not touched".
4. If a record has the role administrator or support, whatever its status, it stops: "Refused: take the role ... away on the
   site first." The site itself refuses to take away the last administrator, so the last one can never be deleted.
5. If there is nothing, it says so and ends.
6. Shows each account (password, Amazon, both, unfinished), each record (name, status, roles, number of classes, date), and
   the number of history entries and notes. It counts the built classes they are in as their own kind. Then it asks. On production the owner types `prod`; on dev, `delete`.

**Then, in this order:**

| Step | Does | If it stops here |
|---|---|---|
| 1 | Suspends each record and takes its roles, classes, and places in built classes (both sides), in one conditional write that again refuses staff. Then waits 15 seconds, so that anything the person was saving has finished | The person is refused at once. Run again |
| 2 | First deletes what is kept under the ID of an account that no record with this address leads to. Then deletes the Amazon accounts that stand alone, among them one left beside a connected account, and then removes each Amazon connection and deletes the other accounts | Accounts that are left are found again by the address or by the record's ID |
| 3 | Deletes places 5 to 9, then place 10, place 11, and the rest of place 4 apart from the record | The record is still there and leads to the rest |
| 4 | Deletes the record, only if it is still as step 1 left it | Run again |
| 5 | Looks everywhere again, asking for each account by itself. Says what it removed, by kind and number, and "Nothing is left", or what is left, with exit code 1 | |

- "Not found" while deleting counts as done.
- A closed record may still use the box for private links (spec 023), so a press while the command runs can leave a `LINKS`
  item behind. Step 5 finds it. No record or account leads to it any more, so the command names the key, and the owner
  deletes that item in the DynamoDB console.
- Where the environment has no bucket of shared content yet, the command goes on only for someone
  whose record names no picture. Otherwise it stops and changes nothing of theirs.
- A record is deleted only with the ID that was shown. A new account with the same address, made meanwhile, is reported.
- An open page is refused from step 1: the service reads the record at each request. A token that is still valid, for at most
  an hour, reaches nothing and cannot make a record again, because its account is gone.
- Afterwards the address can sign up again, as a new person.

## `npm run people -- dev|prod without-account`

1. Reads the records of all five statuses, and the list of accounts. A record whose ID is not in the list is asked for by
   itself, because the list can be behind.
2. Says "Every record has an account", or shows each one: address, name, status, roles, and since when.
3. On production the owner types `prod` once. Then each record is asked about: only `yes` deletes it. The deletion is the
   order above without step 2, **by ID**: an account, record, or mark of someone else with the same address stays.
4. A record with a staff role is shown and not deleted: "Take the role away on the site first." If it is the only
   administrator, run `make-admin` for a real one before that.
5. At its end it says how many are left. Run again, it finds only those.

## `npm run people -- prod import`

Adds a record with the status `new` and no role for each confirmed password account that has none. The person signs in, gives
their name, and is then in **Approval requests**. Someone who joined with Amazon needs no `import`: they choose Continue with
Amazon again and get a new code.

## `npm run restore -- prod <time>`

A person who gets no record, because there was none then or because the owner did not answer `yes`, keeps
nothing. No history, links, completions, picture, or mark that reserves their address is written back, and what is there now under their ID goes
too ([pictures](../../023-account-and-navigation/contracts/pictures.md#restoring)). At its end it says:

```text
Next: npm run people -- prod without-account, then: npm run people -- prod import
```
