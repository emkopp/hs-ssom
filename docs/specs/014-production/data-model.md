# Data Model: Production

Production has the same tables, keys, and indexes as dev. No table or index is new, and no data moves.

## Access patterns

The site has none new, as the spec says. The patterns of specs 001, 004 to 006, 010, and 013 apply unchanged.

| # | Who, what, how often | How |
|---|----------------------|-----|
| AP-1 | Before a new Amazon account is made while sign-up is closed: is there a valid permit for this address? A few times a month, or as often as strangers try | One conditional write by exact key in the people table |
| AP-2 | The owner writes or replaces a permit. A few times ever | `PutItem` by exact key |
| AP-3 | Restore: read **all** people and courses at a past time, and all as they are now. A few times a year | Both states from exports, not from the tables. No `Scan` |
| AP-4 | Restore: write and delete the items that differ | By exact key, only if the item is still as the export of the present showed it |
| AP-5 | Restore: all versions of all course files | List of versions under `files/` |

## New item in the people table: permit

| Field | Value |
|-------|-------|
| `pk` | `PERMIT#<hash of the address>`, the same hash as for reserved addresses |
| `sk` | `PERMIT` |
| `expiresAt` | 15 minutes after it was written, in seconds. DynamoDB removes the item later by itself, so the function always compares the time |
| `usedAt` | Set by the function when it lets the account through. A used permit is not valid |

States: written → used, or written → expired. Writing it again starts over. It holds no address and no name. Dev
never has one.

## Settings

| Setting | Where | Values |
|---------|-------|--------|
| `signUp` | `config.json`, schema in `packages/shared/src/config.ts` | `open`, `closed`. Required |
| `SIGN_UP` | Settings of the function `post-confirmation` | The same |
| `level` | `infra/envs/prod/compatibility.json` | A whole number that only goes up |

`level` goes up in the same pull request as a change after which older versions must not run: data they cannot read,
or a setup they would undo. 1 is the first setup release, 2 the first finished one.

## Files in the state bucket

| Name | Written by | Kept |
|------|------------|------|
| `envs/prod/terraform.tfstate` | Production's release | For good |
| `bootstrap-prod/terraform.tfstate` | The owner | For good |
| `plans/prod/<run>-<attempt>/` | Production's plan (`release.tar.gz`, `plan.txt`) and release (`apply.txt`). Never replaced | 7 days (present rule) |
| `builds/tested/<commit>/<run>-<attempt>.tar.gz` | Dev's release, after its browser tests | 180 days |
| `builds/prod/<commit>.tar.gz` | Production's release, after it succeeded. Never replaced | For good |
| `builds/prod/live.json` | The same | Replaced by each release |

`live.json` holds the live commit, its `level`, the run, and the time. Bundles hold only what is public anyway: the
site's files and the functions' code.

## Kept history

| What | Setting in production | Dev | Gone at the latest |
|------|-----------------------|-----|--------------------|
| People and courses | Continuous backup, 31 days | Unchanged (35 days, AWS's default) | 31 days after a change |
| Files under `files/` | Versions on; old ones expire after 31 days | No versions | About 32 days, and AWS promises no exact time |
| Files under `pending/` | Expire after 1 day, old versions after 1 more | 1 day | About 3 days |
| Exports in the recovery bucket, under `exports/` | Expire after 1 day | No such bucket | 30 + about 2 days |
| Restore records in the recovery bucket, under `records/` | Times and counts, no details of people. Expire after 35 days | - | 35 days |
| Sign-in accounts | Cognito's own history of 1 day | The same | 1 day |

The rules in `infra/modules/data/recovery.tf` match exactly `exports/` and `records/`: a file under any other name would never
expire. No object name in this bucket holds a person's name, address, or ID, or a hash of one, only times and AWS's own
export IDs.

All are inside the 35 days of FR-023. All are private to the owner: no function or CI role can read them. Approved
emails and notes are left over from earlier specs, are not used, and are not restored.

## What a restore writes

| Items | Rule |
|-------|------|
| Any item with `expiresAt` | Left as it is. These are sessions, connection tokens, permits, uploads, and request records, which must not come back to life |
| People (`PERSON#`, `PROFILE`) | As at the chosen time, unless that would give access (the [restore contract](contracts/commands.md#restore)) |
| History of changes (`CHANGE#`), number of administrators, reserved addresses, class and year lists, records of deleted classes | As at the chosen time. The number of administrators is counted again if anyone was withheld |
| Courses, texts, syllabuses | As at the chosen time |
| Files | The version that was current then becomes current again, as a copy. Files that came later get a delete mark and stay in the history |
