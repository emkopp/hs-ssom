# Implementation Plan: Profile and Completions, Parts 2 and 3

**Branch**: `023-profile-and-completions` | **Date**: 2026-12-30 | **Spec**: [spec.md](spec.md) |
**Tasks**: [tasks-parts-2-and-3.md](tasks-parts-2-and-3.md) | **Part 1**: [plan.md](plan.md)

**Contracts**: [the screens](contracts/screens.md) | [pictures](contracts/pictures.md) |
[ADR 0032](../../adr/0032-a-bucket-for-shared-content.md)

## Summary

Four pull requests, in this order. Each is fit for production by itself, because sign-up is open there.

| | Pull request | Holds | Waits for |
|---|---|---|---|
| **A** | Rights for the shared place | What the release roles and functions may do at most. Nothing uses it yet | Part 1 merged |
| **B** | Part 3, completions | The whole part, and the account's two pages with their bar | Part 1 merged |
| **C** | The shared place | The bucket in each environment, and deletion and restore that know it. Nobody can put anything in it yet | A, and **the owner's steps** |
| **D** | Part 2, picture and links | The whole part, with its words on the privacy page | B and C |

**Part 3 comes first.** It needs nothing from ADR 0032, so it uses the time in which A and the owner's steps are done. It
cannot be built fully beside part 2: they share the files [listed below](#what-the-parts-share).

The owner approved ADR 0032 and the words of the privacy page on 2026-12-30. Production gets parts 1 to 3 in one release,
which only the owner starts.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19, Node 24, OpenTofu | **Dependencies**: existing only

**Storage**: table `people` (two new items, one new attribute), and one new private bucket in each environment

**Testing**: Vitest, DynamoDB Local, `tofu test`, Playwright without AWS; Playwright on dev in a full release

**Constraints**: the words of the privacy page and of the screens are fixed; no private link leaves a trace for staff

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: about USD 0.01 a month for each environment. See [Cost impact](#7-cost-impact) |
| II Infrastructure | Pass: OpenTofu only. Bootstrap is applied by the owner (II.5, II.6) |
| III | Pass: no new service. The bucket is ADR 0032, approved |
| IV.1 | Pass: AP-2 to AP-7 are listed first. No new table or index, and no scan |
| V.1 | Pass: every write has an idempotency key or a condition that makes repeating it harmless |
| VI | Pass: rights name one folder of one bucket. Each route checks the caller itself |
| VII.8 | Pass: **all four are high-risk**, with one review each |
| VIII.5 | Pass: ADR 0032 is approved. No other decision record is needed |
| IX.6 | Pass: both environments use the same modules |

**The architect is not needed again**, apart from one word in a contract ([D3](#decisions)). Re-checked after design: same
result.

## Decisions

| # | Decision | Why, and what was not chosen |
|---|----------|------------------------------|
| D1 | **Links are an item of their own**, `PERSON#<id>` / `LINKS`, with `links`, `private`, and their own `version` | Staff receive the `version` of the record. If links were on the record, a higher number would tell staff that something private had changed, and would refuse an administrator's change for no reason they could see. So links **never touch the record**, its `version`, or the history. Only an administrator's removal writes history |
| D2 | No item means: no links, and private. Once made, the item stays, also when empty, until the person is deleted | The choice must survive removing the last link, and "private" is where everyone begins (FR-029) |
| D3 | New fields in answers that exist today (`picture` in `GET /api/me`; `picture`, `links`, and `completions` for one person in Admin) are **left out when there is nothing** | A page that was open before the release refuses an answer with a field it does not know. With the contract's `null`, every open page and installed app would say "Your account could not be loaded". `deleting` in `packages/shared/src/people.ts` follows the same rule. The architect corrects "or `null`" in the contract. In the app, missing means none |
| D4 | **Staff get one answer for no links and for private ones**: the field is missing. Removing a link that is not there, and one that is private, both give the same 409 | FR-029, also for who asks the service directly. The 409 leads to the words that the contract has for a link made private meanwhile |
| D5 | In a support view, `GET /api/me/links` gives `{"links": {...}}` with only links that are not private, and neither `private` nor `version`. Every change is refused before the item is read | Otherwise a field, a number, or a different refusal would tell the choice |
| D6 | `version` of the links goes up **only when links change**, not with the box. Saving sends the `version` **and** the `private` that the page showed, and both must still be so, in the same write | The box always works, so it must not give a page a fresh number for links that it never saw. That would let it write over another window's links. And nobody saves a link as "Only you" that staff would see |
| D7 | The box has a route of its own. It repeats by itself, at most 3 times, when links are saved at the same moment | "Turning private on always works" |
| D8 | **Completions are one item**, `PERSON#<id>` / `COMPLETIONS`, with a list of at most 100. It is written in one transaction with the record (`version` one higher), the history, and the remembered request | The same completion twice is then refused by one condition, and two administrators cannot mix. The person's function reads it with the right it has, `GetItem`. Not chosen: an item for each, which needs a new right to query and a second item to keep each one single |
| D9 | A completion keeps both IDs, both names, the date, the semester, who recorded it, and when. "The same" means the same class, year level, and semester, without regard to capitals and spaces | FR-019. The IDs are only for that comparison: names are never looked up again |
| D10 | The page refuses a date after today by its own calendar. The service refuses one that is after today everywhere on earth (UTC+14) | The service does not know the administrator's calendar, and must not refuse a right date |
| D11 | The picture raises the `version` of the record, as the contract has it | Staff see the picture anyway, so the number tells them nothing new. An administrator who had the page open reads "changed by someone else", which is true |
| D12 | **A role view shows no picture, links, or completions.** The code asks for `session.role` first | In a role view the service uses the support person's **own** record with another role. Without this rule their own data would be shown as the role's |
| D13 | Restore treats everything under `PERSON#<id>` alike: without a record, none of it comes back, and what is there goes | Today only history is named. With a general rule no later kind can be forgotten (FR-023) |
| D14 | Restore writes the links of the chosen time, but `private` stays on if it is on now **or there is no item now**. It says how many it kept private | No item means private (D2). Without the line, "Matches the chosen time" would not be true |
| D15 | Until production has the bucket, `restore` and `people delete` go on without it, **only if no record names a picture, then or now**. Otherwise they stop | The owner's commands run from `main`, and production gets the bucket later. A missing bucket must never look like "no pictures" |
| D16 | The same for the separation check: a bucket that is not there is asked about under a made-up name with the right beginning, and shown as "not there yet". It is neither a failure nor silent | The owner runs both parts **before** the bucket exists. Today a missing bucket is asked about as "absent", which proves nothing, and fails the check |
| D17 | C raises `level` in `infra/envs/prod/compatibility.json` to 3, and the plan guard protects the new bucket, its versions, and its rule, as it does for `files` | After the release, an older version would plan to delete the bucket. The level gives a clear refusal, and the guard is the lock |
| D18 | Links and picture stay in one pull request, though links do not need the bucket | The approved sentences speak of both together and may not be reworded, and the page must be true after each release (FR-024, SC-012) |

## What the Parts Share

| Files | B (part 3) | C | D (part 2) |
|---|---|---|---|
| `packages/shared/src/people.ts`, `apps/api/src/data/people.ts`, `apps/api/src/routes/me/app.ts`, `routes/admin/app.ts` | Yes | | Yes |
| `apps/api/src/data/person-delete.ts`, `scripts/people.ts`, `scripts/restore.ts` | Yes | Yes | |
| `infra/modules/api/main.tf` | Routes | Rights | Routes |
| The account page, one person's page in Admin, `privacy.tsx` | Yes | | Yes |

So B, C, and D are built one after the other. **A shares no code file with B or with part 1**, and can be built beside them. The
service half of B (T111 to T115) shares no file with part 1 either, and can start at once.

## 1. Access Patterns

| # | How |
|---|---|
| AP-2 picture | In `GET /api/me`: the record, as today. The link is signed without a call |
| AP-2 links | `GetItem` `LINKS`, on Your account only |
| AP-3 | Picture: object, then the record in a transaction. Links: `PutItem` of `LINKS` with its condition |
| AP-4 | One person in Admin: as today, and `GetItem` of `LINKS` and `COMPLETIONS` |
| AP-5 | `GetItem` `COMPLETIONS`, on Your account only. Newest first is sorted in the code |
| AP-6 | A transaction: record, `COMPLETIONS`, history, remembered request |
| AP-7 | The query of `PERSON#<id>` that deletion makes today finds both items. The object is asked for by its name |

All reads are strongly consistent. No list by picture, link, or completion is needed.

## 2. Data Model

Table `people`, partition `PERSON#<id>`:

| Sort key | Attributes | Part |
|---|---|---|
| `PROFILE` | New, optional: `picture`, the time it was saved | 2 |
| `LINKS` | `links`: a map of `facebook`, `x`, `linkedin`, `instagram`, each optional; `private`: true or false; `version`: from 0, which is an item that the privacy box made before any link was saved (D6) | 2 |
| `COMPLETIONS` | `completions`: a list of `id`, `classId`, `className`, `yearId`, `yearName`, `date` (`YYYY-MM-DD`), `semester` (optional, 1 to 40 characters), `recordedBy`, `recordedAt` | 3 |

History gets four new actions: `completion-add`, `completion-remove`, `picture-remove`, `link-remove`. None says what was
added or removed. Their `before` and `after` are the standing, as for other actions.

**What a link may be** (FR-014), in one function in `packages/shared`, used by the page and the service. After adding
"https://" to an address with no scheme: `https:` only; no user, password, or port; at most 200 characters; and one of these
sites, or a listed subdomain. Only the path that names the page is kept, on the site's main address. Everything after `?` or
`#` goes, except Facebook's numeric `id`.

| | Sites | Path |
|---|---|---|
| Facebook | `facebook.com`, `www.`, `m.`, `web.`; `fb.com` | A name; `profile.php?id=<digits>`; `share/<code>`, which its phone app gives |
| X | `x.com`, `twitter.com`, `www.`, `mobile.` | A name of 1 to 15 letters, digits, or `_` |
| LinkedIn | `linkedin.com`, `www.`, `m.`, a country's two letters | `in/<name>`, `company/<name>`, `school/<name>` |
| Instagram | `instagram.com`, `www.` | A name of letters, digits, `.`, or `_` |

Names that are pages of the site itself, such as `home`, `login`, `explore`, or `settings`, are refused.

## 3. API Contract

The picture's three routes are in [its contract](contracts/pictures.md#the-routes), with D3. The others:

| Route | Function | Who | Request and answer |
|---|---|---|---|
| `GET /api/me/completions` | people | Anyone with a sign-in; in a view, the person viewed | `{"completions": [{id, className, yearName, date, semester?}]}`, newest first |
| `POST /api/admin/people/{userId}/completions` | admin | `admin.change`; the person must be approved | `{version, classId, yearId, date, semester?}`. 200 as other changes. The same one again: 409 `already_recorded` |
| `DELETE /api/admin/people/{userId}/completions/{completionId}` | admin | `admin.change`, whatever the person's status | `{version}`. 200 as other changes |
| `GET /api/me/links` | people | As completions | Own: `{links, private, version}`. In a view: `{links}` only (D5) |
| `PUT /api/me/links` | people | Approved, not in a view | `{links, private, version}`; `private` is what the page showed, not a wish. The same shape back. 409 when either differs |
| `PUT /api/me/links/private` | people | Anyone with a record, not in a view | `{private}`. The same shape back |
| `DELETE /api/me/links/{service}` | people | Anyone with a record, not in a view | 204, also when there was none |
| `DELETE /api/admin/people/{userId}/links/{service}` | admin | `admin.change` | 204 and history. No such link, or private: the same 409 (D4) |

- `GET /api/admin/people/{userId}` gains `completions`, `links`, and `picture`, each only when there is something (D3).
- Every change carries an idempotency key, and a repeated one gives the first answer. Bodies are at most 4 KB, apart from the
  picture's.
- A refused address gives the names of the services, never the address. No log line holds an address, a completion, or a
  signed link.

## 4. Infra Changes

| | Change | The plan on dev shows |
|---|---|---|
| A | `infra/modules/ci-access` | **No changes**: a release does not apply bootstrap |
| B | Three routes, and the permission for the one of `people` | 4 to add, and changed code of functions |
| C | The bucket with its settings and policy; `img-src`; rights and the bucket's name for `people` and `admin` | The bucket and its settings to add; the two functions' rights and settings, and the header policy, to change. **Nothing destroyed** |
| D | Eight routes | 8 to add, and changed code of functions |

The header policy changes in place. If a plan replaces it, stop: it is one of the five things in the fence.

## 5. IAM Changes

As in the [contract](contracts/pictures.md#rights). B and D change no right: `GetItem` and `PutItem` on the table are there.

- **The ceiling allows no `ConditionCheckItem`.** A transaction that only has to check the record must write it again under a
  condition, as `unchanged` does. Do not use `ConditionCheck`.
- The functions' own rights are for `people/*`, narrower than the ceiling. `courses` and `class-delete` get none.

### The Owner's Steps, between A and C

Prepared here, **run by the owner only**, on their computer, after A is merged. **From step 2 until step 5 has passed, nobody
approves a release to dev.**

**1. Get the merged version.**

```powershell
cd <your main checkout of the repository>
git switch main
git pull
git status --short
```

The last command must print nothing. The script refuses a folder with untracked files. The worktrees under `.claude/` are such
files today, and A adds them to `.gitignore`.

**2. Apply dev's rights.** The prefix must begin with `repo:`, so the line after it must say `True`.

```powershell
gh auth status
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
$env:TF_VAR_github_subject_prefix = gh api "repos/{owner}/{repo}/actions/oidc/customization/sub" --jq .sub_claim_prefix
$env:TF_VAR_github_subject_prefix.StartsWith('repo:')
$env:TF_VAR_alert_email = Read-Host 'Alert email'
$env:TF_STATE_BUCKET = Read-Host 'State bucket name'
npm run infra:bootstrap -- update
```

Read the plan. Expect **0 to add, 4 to change, 0 to destroy**: the boundary and `ci-no-user-data` each gain one statement,
and `ci-dev-read` and `ci-deploy-edge` one resource, all with the new bucket's name pattern. Type `apply`. If anything else
changes, type nothing and stop.

**3. Apply production's rights**, in the same window. It ends with **part B** of the separation check.

```powershell
npm run infra:bootstrap -- prod
```

It asks for `bypass is off`: look at GitHub first, as it says. Expect the same 4 changes with production's names:
`hs-ssom-prod-boundary`, `ci-prod-read`, `ci-prod-no-user-data`, `ci-prod-deploy-edge`. Type `prod`. At the end it must say
"Separation check, part B: passed", with the shared bucket "not there yet" for dev and production.

If part B failed only because AWS was slow, run it again by itself: `npm run separation:check`.

**4. Clear the window.**

```powershell
Remove-Item Env:TF_VAR_alert_email, Env:TF_VAR_github_subject_prefix, Env:TF_STATE_BUCKET, Env:AWS_PROFILE
```

**5. Part A**, real attempts with dev's roles. Approve the `dev` job when it waits: it is this check, not a release.

```powershell
gh workflow run separation-check.yml --ref main
git fetch origin main
git switch -c separation-check origin/main
git commit --allow-empty -m "Separation check, part A"
git push -u origin separation-check
gh pr create --base main --head separation-check --title "Separation check, part A" --body "Not to be merged."
```

When both runs of `separation check` have finished, every attempt in all three jobs must say "refused", and the shared bucket
"not there yet". Then:

```powershell
gh pr close separation-check --delete-branch
git switch main
```

**6. Say that both parts passed.** Only then is C merged. If anything says "ALLOWED" or "unclear", stop and say so.

**After the later production release**: `npm run separation:check` once more, with `AWS_PROFILE` set. The shared bucket must
then be "there" for both. Part A is not needed again, because no role changes.

## 6. Observability

- The present alarms on failed requests and on errors of `people` and `admin` cover the new routes. No new alarm or metric.
- One new error line, `picture.cleanup_failed`, without an ID, when an object could not be deleted after a failed save. The
  next save, removal, or deletion of the person puts it right.
- Each release's smoke test and live check stay as they are.

## 7. Cost Impact

For each environment, with 50 people: about USD 0.01 a month for pictures ([checked on 2026-12-30](contracts/pictures.md#cost)),
and under USD 0.01 for the table: 10,000 more reads and 1,000 writes at USD 0.125 and 0.625 a million units
([spec 014's plan](../014-production/plan.md)). The rights, the separation check, and idle use cost nothing.

## 8. Scaling Limits and Failure Modes

- An item may hold 400 KB. 100 completions are about 40 KB, and four links under 1 KB.
- `admin` and `people` serve 5 and 10 requests at once. Saving a picture takes one of them for well under a second.

| What fails | Then |
|---|---|
| The table, while a picture is saved | As the [contract](contracts/pictures.md#the-order-of-writing). At worst this person's newer picture is in place of the older one |
| Links or completions cannot be read | Their part says so, with **Retry**. The rest of Your account works |
| A person is deleted while they save | The command waits 15 seconds between closing the record and erasing. `people` stops after 10 |
| Dev is rebuilt | Pictures on dev are gone, as course files are |

Risks:

1. **A private link leaks to staff**, by an answer, a number, a refusal, or history. D1, D4, and D5, and a test that compares
   whole answers byte for byte: no item, an empty item, and private links.
2. **A restore shows something it must not.** D13 to D15, each with a test, also after an owner's "no".
3. **Open pages break during a release.** D3, with a test that today's strict shape accepts the new answer of someone who has
   nothing new.
4. **C is merged before the owner's steps.** Its release to dev then fails at applying. T201 checks for their word first.
5. **The page's address of the picture changes with each answer**, so a picture would flicker. The present one stays until the
   new one has loaded.

## 9. Test Strategy

| Level | What it proves |
|---|---|
| Unit | The rules for links, with a list of wrong and look-alike addresses (SC-007); dates; the square copy's limits; restore, deletion, separation check, and plan guard against made-up AWS answers |
| Contract | Every kind of person against every route, also in both kinds of view (SC-008); the same answer for none and private; old shapes still accepted |
| Integration, DynamoDB Local | Two saves at once; the box against a save; the same completion twice; deletion and restore with every new kind (SC-010, SC-011) |
| `tofu test` | The rights and the ceiling; the bucket's settings in both environments; no right for `courses` |
| Browser, no AWS | Each state in the contract's tables, focus and status words, 320 px, 200% text, the accessibility check, pictures under the site's real security rules, and a second person after the first |
| On dev | The present tests. The owner's checks 3 to 6 |

## 10. Rollback

- **A**: revert, and the owner applies again. Until then the extra rights reach nothing.
- **B and D**: revert and release. What was saved stays in the table, unseen, and deletion still removes it. The words on the
  privacy page go back with the revert, so data that is still kept has to be named or deleted: decide that before reverting.
- **C**: revert only while the bucket is empty. On production it is never deleted by a release.
- **After the production release there is no way back to a version from before C** (D17). A fault is repaired with a newer
  version.

## Delivery

| | High-risk (VII.8) | Marker | Why this marker |
|---|---|---|---|
| A | Yes: `infra/`, and a check of AWS | `[fast ci]` | The release applies none of it. Its proof is `tofu test`, the preview, and the owner's two checks |
| B | Yes: routes under `infra/`, permission checks, deletion, and restore | None | Large, and the account pages that dev's tests use change |
| C | Yes: `infra/`, deletion, and restore | None | A new resource and a changed security policy, which only a release to dev proves |
| D | Yes: routes, permission checks | None | Large. It is also the version that production takes, which needs a full run on dev |

- The privacy page changes in B and in D, each with its own approved words, and its date becomes the day of that merge.
- Each pull request has its own branch. The first of A and B to be merged brings the approval and these documents with it.
- Production: one release by the owner, of the commit of D or a later one.
