# Implementation Plan: Open Sign-up on Production

**Branch**: `015-open-sign-up` | **Date**: 2026-12-29 | **Spec**: [spec.md](spec.md) | **Tasks**: [tasks.md](tasks.md)

**Contracts**: [deleting a person](contracts/deleting-a-person.md) | [text for the decision
records](contracts/decision-records.md)

## Summary

Everything but the opening is built first, in two pull requests, and goes to dev and then to production with sign-up
**still closed**. The opening is one word in `infra/envs/prod/main.tf`, in a pull request and a release of its own.

The site itself changes little: words on two pages, and staff are not offered to stay signed in on production. The rest is
in the owner's commands: delete a person, find records whose account is gone, and a safer restore.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), React 19, Node 24, OpenTofu | **Dependencies**: existing only

**Storage**: the present tables. No new table, index, or attribute | **Testing**: Vitest, DynamoDB Local, `tofu test`,
Playwright without AWS; Playwright on dev in a full release

**Scale**: hundreds of people. The owner's commands read the whole list of sign-in accounts, 60 at a time

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: about USD 0.10 a month more. See [Cost impact](#cost-impact) |
| II Infrastructure | Pass: no new resource type. Only the owner runs the commands and releases production (II.6) |
| III, IV | Pass: no new service, table, or index. No command scans a table |
| V, VI | Pass: no handler or permission changes. The new alarm covers sign-up on production (V.4) |
| VII | Pass: pull requests 1, 2, and 4 are **high-risk** (VII.8), with one review each |
| VIII.5 | Pass: three decision records change. [Their text](contracts/decision-records.md) waits for the owner |
| IX.6 | Pass: the spec includes production. Both environments use the same modules |

**The architect is not needed.** There is no new service, resource type, or element. Re-checked after design: same result.

## Decisions

| # | Decision | Why, and what was not chosen |
|---|----------|------------------------------|
| D1 | `config.json` gets a required field, `environment`: `dev` or `prod`. `publish-web.ts` writes it from its own argument | One tested bundle runs in both, so the page must learn this at run time. The file already does that for sign-up. The argument needs no new OpenTofu output, so the plan stays "No changes". Not chosen: reading the address bar, or a flag for each difference |
| D2 | `isStaff(roles)` in `packages/shared/src/access.ts`: administrator or support, whatever other roles there are | The pages and the deletion command need the same rule |
| D3 | On production, staff are led past the question after signing in, and Your account has no "Staying signed in". One hook, used where an account is read (`signed-in.tsx` and `public-header.tsx`), calls `auth.setKept(false)` when staff have a kept sign-in | Story 3 says "next open the site", which may be the home page. This tab stays signed in until it closes. **A support view counts as staff**: the account then shows the viewed person's roles, and only support staff can have a view |
| D4 | The privacy page shows its three differing sentences only once `environment` is known, and waits for nothing | Before that, or if the settings cannot load, it says nothing untrue in either place |
| D5 | The live check reads the setting from OpenTofu's `sign_up` output. `closed`: as today. `open`: `config.json` must say open, and a sign-up **with a 9-letter password** must be refused with `InvalidPasswordException` | The rule is 12 characters, so such a request can never make an account or send an email. Tried on dev on 2026-12-29: 400, `InvalidPasswordException`. A pool still closed answers `NotAuthorizedException`, which fails the check. Not chosen: a real sign-up that is then deleted (forbidden by FR-005), or trusting `config.json` alone |
| D6 | The sign-up alarm follows the setting: `sign_up_alarm = local.sign_up == "open"` | Nobody can open sign-up and forget the alarm, or close it and get an email for each refused stranger. While closed, the plan shows no change |
| D7 | On production, `people import` adds records as `new`, without a role. Today they are `waiting` | The site asks for a name, and puts a person in the queue, only when they are `new`. A `waiting` record without a name is in no list, so FR-006 cannot hold today |
| D8 | Deletion is a command in `scripts/people.ts`. What it deletes from the tables is in a new `apps/api/src/data/person-delete.ts`, which no function imports | The site gains no power to delete people. The tables' key names stay in `data/` |
| D9 | A person's access is closed first, their sign-in second, and their record goes **last** | They are refused from the first step. Whatever step it stops at, the record is still found by the address, so running it again finishes. Details in [the contract](contracts/deleting-a-person.md) |
| D10 | An address that Amazon gave is not proof. An account belongs to the deletion only if its own address or its record has the address, or if it is an Amazon account without any record | Someone else's account may be connected to an Amazon account that now shows this address. It is named as left, and never deleted |
| D11 | An Amazon connection is removed with `AdminDisableProviderForUser` before the account is deleted | AWS documents that this [removes the link, and that the next Amazon sign-in makes a new account](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_AdminDisableProviderForUser.html). It does not document what deleting a connected account alone does to the link |
| D12 | After a restore, a separate command, `without-account`, compares each record with the list of sign-in accounts | It needs no list of deleted people, so nothing personal is kept anywhere. Two deletions with the same address stay apart, because it goes by account ID. Not chosen: having `restore` leave them out by itself, because FR-014 wants the owner to see them |
| D13 | `restore` writes back nothing about a person who gets no record | Today, a "no" at its question leaves out the record, but brings back the person's history and the mark that reserves their address. No list would show them, and the person could not sign up again |
| D14 | Closing: while the opening is the last release, return to the previous version. Later, change the one word back in a pull request | The spec's FR-003. The version before has the alarm off and expects "closed" |

## 1. Access Patterns

The site's own do not change.

| # | Who | Operation | How often | Filter, order | Served by |
|---|-----|-----------|-----------|---------------|-----------|
| AP-1 | Owner | Find and delete everything about one person | A few times a year | One address, then that person's IDs. No order | Index `byEmail`, then the person's own keys; Cognito's list of accounts |
| AP-2 | Owner | List records whose sign-in account is gone | After a restore | Each of the 5 statuses in turn. No order | Index `byStatus`; Cognito's list of accounts |

Cognito [cannot search the attribute](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_ListUsers.html)
that holds Amazon's address, so both read the whole list and compare on the owner's computer. The list can be some moments
behind, so each account is also asked for by itself before anything is decided.

## 2. Data Model (Keys, GSIs)

No new item, key, or index. [Where a person's data is](contracts/deleting-a-person.md#where-the-data-is) lists every place.
One new value: a record that `import` adds on production has the status `new`.

`allByEmail` in `people.ts` must keep only items with the sort key `PROFILE`. The short-lived item of someone who is
connecting Amazon also has an `email`, so it is in the index `byEmail` too, and is taken for a person today. This can make
the search under **People**, `make-admin`, and `show` fail for that address until the item is gone.

## 3. API Contract

No route changes. `runtimeConfigSchema` gets `environment` (D1).

| Command | Change |
|---|---|
| `npm run people -- dev\|prod delete <address>` | New |
| `npm run people -- dev\|prod without-account` | New |
| `npm run people -- prod import` | `new` instead of `waiting` (D7). Dev: unchanged |
| `npm run restore -- prod <time>` | D13. At its end it names `without-account` and `import` as the next steps |

## 4. Infra Changes (OpenTofu Modules Touched)

Only `infra/envs/prod`: D6 with the second pull request (no change in the plan), and `sign_up = "open"` with the opening.
Expected plan of the opening, for production: the user pool changed in place (`allow_admin_create_user_only`), the function's
`SIGN_UP` changed, one alarm added, the output changed. **Nothing replaced or destroyed.** Dev: "No changes".

## 5. IAM Changes

None. The commands use the owner's own sign-in, as `people` and `restore` do. No function or CI role gets a right.

## 6. Observability

- Production gets the alarm `hs-ssom-prod-sign-up-record-errors`. Its email names production.
- **It also fires without a fault**: when someone whose address signs in with Amazon tries to sign up with a password, the
  refusal counts as an error of that function, as on dev. The guide says how to tell: the log has `person.record_failed` for
  a fault, and `signin.refused` for this.
- Someone who joins with Amazon is recorded by the service, so a failure there sets off `hs-ssom-prod-people-failures`.
- Nothing tells the owner that the day's emails are used up (spec, "What Limits Strangers").
- The commands print names and addresses in the owner's terminal only. They write no file and no log.

## 7. Cost Impact

| | Added per month |
|---|---|
| Idle | USD 0.10: [one alarm metric](https://aws.amazon.com/cloudwatch/pricing/). The 10 free ones are used by dev |
| Light load (50 people) | The same, and under USD 0.01 for requests. Sign-in is free up to 10,000 active people, and the built-in emails cost nothing |

Billable dimensions: one alarm metric, DynamoDB reads and writes, Lambda requests. Together with today's estimate, both
environments stay under USD 5.

## 8. Scaling Limits and Failure Modes

| What | Handling |
|---|---|
| [50 emails a day](https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html) for the whole AWS project, not adjustable | Accepted by the owner. The home page and the guide say to try the next day |
| Cognito: 30 list requests a second, shared | A command sends one at a time. 1,000 accounts are 17 requests |
| A deletion stops halfway | D9. Run it again |
| The person signs up again during the deletion | They get a new account and ID. The last look reports it as left, and deletes nothing |
| An administrator changes the person during the deletion | The record's last delete needs it to be as the command left it. It stops and says to run it again |
| A page open since before the release | It has read its settings already. For the seconds between the two uploads, a new visit can get old pages with new settings, and says that sign-in is not available. Loading again cures it. Spec 014's field did the same |
| `npm run dev` with an old `config.json` | Says the file is not valid. `npm run status -- dev` writes it again |
| Closing while people sign up | Someone with a code may still finish, as the spec says |
| Lambda concurrency, throttling, cold starts | Unchanged. The function at sign-up has 5 seconds, set by Cognito |

## 9. Test Strategy

| What | Where |
|---|---|
| Each place of a person's data, stopping after each step, two people with one address, staff refused | `apps/api/tests/integration/person-delete.test.ts`, on DynamoDB Local |
| The four kinds of account, and an account that must not be touched (D10) | `scripts/tests/person-accounts.test.ts`, with a stand-in for Cognito |
| Nothing without the typed word; refused in CI, without a terminal, and for staff; what it says is left | `scripts/tests/people.test.ts` |
| D13, and that a restore still matches the chosen time | `scripts/tests/restore.test.ts`, `apps/api/tests/integration/restore.test.ts` |
| Five roles, in both environments, on the question and on Your account; a support view; a kept sign-in of someone who became staff, opened at the home page and at an inner page | `apps/web/tests/kept-sign-in.test.tsx`, `account.test.tsx`; one browser test in `tests/browser/kept-sign-in.spec.ts` |
| Each word on both privacy pages, and while the settings load or fail | `apps/web/tests/privacy.test.tsx` |
| The live check for both settings; with `open`, no request that could make an account | `scripts/tests/live-check.test.ts` |
| Setting, alarm, and pages agree | `infra/envs/prod/tests/prod.tftest.hcl` |

**Only real AWS can show**: deleting each kind of account, above all one connected to Amazon (the owner's try on dev), the
restore on production, and that Cognito's refusal in D5 is the same there.

**Present tests that change**: production's import (`waiting` becomes `new`), the privacy page's words, and with the opening
the two `prod.tftest.hcl` runs that expect closed and five alarms. No check is removed.

## 10. Rollback

| After | Way back |
|---|---|
| Pull request 1 | Revert it. Deleted people do not come back |
| Pull request 2 | Revert it, or on production return to the previous version. An earlier version writes its own `config.json` |
| **The opening** | On production, [return to the previous version](../../production.md#returning-to-the-previous-version). Sign-up closes, the alarm goes, and that version's live check expects "closed". Everyone with a record keeps it. The compatibility `level` stays 2, so this is allowed |

The closed check of the version before sends a real sign-up with a made-up address at `.invalid`, as it does today. If
Cognito were still open at that moment, it would leave one unconfirmed account and the check would fail. Applying the setting
comes minutes before the check, so this is not expected.

## Delivery

| # | Pull request | High-risk | Marker | Released |
|---|---|---|---|---|
| 1 | Delete a person, and restores with real people | **Yes**: deletes stored data, scripts that change AWS | `[fast ci]`: almost all of it runs on the owner's computer, and its tests run in the checks | Dev |
| 2 | Production's pages, the staff rule, and the live check | **Yes**: sign-in, a script of the release, a changed check | None: sign-in needs the end-to-end tests | Dev in full |
| 3 | The contact on the privacy page. **Only if it is not known when 2 is ready** | No | None: production takes only a version with a full dev run | Dev in full |
| | *Production, still closed: the owner* | | | |
| 4 | **The opening** | **Yes**: `infra/` | None | Dev in full |
| | *Production, open: the owner* | | | |
| 5 | The records | No | `[skip ci]` | Nothing |

So there are 5 pull requests and 3 full dev runs, or 4 and 2 if the contact comes in time. "Last updated" on the privacy page
is part of a tested bundle, so it is set to the day that the owner plans for the production release, and is right only if
they release on that day.
