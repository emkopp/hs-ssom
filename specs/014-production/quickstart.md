# Quickstart: Production

The order in which production is built, set up, and proven. Each step uses only what earlier steps made (FR-029).
The final steps for the owner go into `docs/production.md`, written with pull request 3 from this page.

**Owner** steps change something and are never done by an agent. Record private values only in a `*.local.md` file.

## Before anything

The owner approves the spec, the words in the [sign-up contract](contracts/sign-up.md), and ADRs 0026 to 0029, and
settles the [open decisions](plan.md#decisions-for-the-owner). The open dev checks of spec 013 pass.

## 1. Prove the bare name, before anything is built

Owner, at Squarespace. "Coming Soon" should stay up throughout, because the target is Squarespace's own.

| # | Do | Expect |
|---|----|--------|
| 1 | Write down every present record of the domain in a private file | The way back |
| 2 | Look whether DNSSEC is on. If so, switch it off and wait a day | It can be switched off |
| 3 | Delete the default records of the bare name only. Add an **ALIAS**, name `@`, data `ext-cust.squarespace.com`, with the shortest TTL offered | Squarespace accepts it beside the text record |
| 4 | After the old TTL has passed: `Resolve-DnsName hs-ssom.org -Server 8.8.8.8` | Addresses are returned |
| 5 | The same with `-Type TXT` | `v=spf1 -all` is still there |
| 6 | Open `dev.hs-ssom.org` | Works as before |

**If 3 is refused, or 4 or 5 fails**: put the records back and stop. The owner decides what to do.

## 2. The pull requests and steps

| # | Who | What | Expect |
|---|-----|------|--------|
| 1 | Agent, then owner merges | **PR 1**: dev's rights narrowed, the budget, the place for tested bundles | The preview changes policies, the budget, one bucket rule, and one tag on dev's certificate. Nothing deleted |
| 2 | Owner | Applies the shared bootstrap ([steps](../../docs/setup.md#later-bootstrap-changes)), then approves the full dev release | Dev works with fewer rights |
| 3 | Agent, then owner merges | **PR 2**: closed sign-up, names, Amazon on or off, file history, alarms, `infra/envs/prod`, and its preview | Dev's plan changes function code, one setting, and `config.json`. A pull request shows a plan of production from nothing |
| 4 | Owner | Makes the GitHub environments `prod-plan` and `prod` ([R3](research.md)), reopens each, and checks it | All rules shown as set |
| 5 | Agent, then owner merges | **PR 3**: `infra/bootstrap/prod`, `release-prod.yml`, kept bundles, owner commands, `docs/production.md` | A full dev run, which keeps the first bundle |
| 6 | Owner | `npm run infra:bootstrap -- prod` | It checks step 4, then adds one boundary, two roles with their policies, one certificate, and the fence around dev. Every policy is shown in full; [what to check](contracts/access.md#productions-roles) |
| 7 | Owner | Adds the two validation records at Squarespace within 72 hours, for good | The certificate shows `ISSUED` |
| 8 | Owner | Adds the secrets of the two environments: role, state bucket, alert email | |
| 9 | Owner | Accepts anything that building added to [what cannot be ruled out](contracts/access.md#what-cannot-be-ruled-out). All ten rows are accepted | The date there covers the whole list |
| 10 | Owner | **Release 1** of the version from step 5 | Everything is added. The site answers at its assigned address |
| 11 | Owner | Confirms the alert email from AWS | Subscribed |
| 12 | Owner | `npm run infra:bootstrap -- prod` again | It adds only the fence around production, then runs part B of the separation check, which passes. No dev release between 10 and 12 |
| 13 | Agent and owner | Part A of the separation check ([contract](contracts/access.md#separation-check)): the owner starts `separation-check.yml` and approves its `dev` job; a minion opens the practice pull request, which is then closed | Every attempt is refused in all three jobs. **If not, stop here** |
| 14 | Owner | `people -- prod create-owner`, with the address that the owner's **Amazon** account has. Signs in with the emailed password, then `make-admin` | Signed in as administrator at the assigned address |
| 15 | Owner | Switches the names (below) | `https://hs-ssom.org` shows the site |
| 16 | Owner | `amazon:addresses -- prod`, registers a **new** security profile at Amazon with the privacy page of `hs-ssom.org`, then `amazon:credentials -- prod` | "Stored" |
| 17 | Agent, then owner merges | **PR 4**: `hs-ssom.org` is the main address, Amazon on, `level` 2 | A full dev run |
| 18 | Owner | **Release 2**, then `npm run separation:check` (an agent may run it) | All live checks pass at `https://hs-ssom.org`. Part B passes, with the Amazon provider "there" |
| 19 | Owner | `people -- prod allow-amazon`, Continue with Amazon, connects it with the password | Both ways lead to the same account |

From here on, every change follows the normal way: a pull request, a full dev run, and a production release when the
owner wants one.

### Switching the names (step 15)

At Squarespace: change the data of the ALIAS `@` to the site's assigned address, and replace the `www` record by a
CNAME to the same. Keep the text record, both validation records, and `dev`. The status file shows the address.

- Some visitors see "Coming Soon" until the old TTL has passed, up to 4 hours with Squarespace's default.
- **Way back**: put the old data back from the private file. Nothing else depends on it.

## 3. Proof

On a computer: `npm run check`, `npm test`, `npm run test:integration`, `npm run build`, `npm run test:browser`,
`npm run infra:check`.

On production, by the owner after release 2, unless it says otherwise:

| # | Do | Expect | Covers |
|---|----|--------|--------|
| 1 | Open each form of the address, with and without a path, in a private window, on a phone too | The main address, the right page, no warning | US1.1, US1.2, SC-001 |
| 2 | Open dev, sign in there, and try that account on production | Dev as before. It does not exist on production | US1.3, US3.4 |
| 3 | As a stranger: look for sign-up; use the public sign-up call; choose Continue with a second Amazon account | "Not open yet", refused, refused. No account in Cognito, no name or address in the logs | US1.4, US1.5, SC-011 |
| 4 | Look at AWS's event history for the time of step 3 | No name or address of the second account. **If there is one, stop and tell the agent** | FR-006 |
| 5 | Step 3 again within 15 minutes after `allow-amazon` for the **owner's** address, before using it | Still refused | US7.3 |
| 6 | Start a release of a `[fast ci]` version, of one not on `main`, and of one whose dev run failed | Each is refused with its reason | US2.4, SC-002 |
| 7 | Start a good release and reject it. Compare the status file | Nothing changed | US2.3 |
| 8 | On a branch: a plan that replaces a table, given to the guard with production's rules, by test | Refused | US4.1, SC-005 |
| 9 | `infra:destroy -- prod`, `infra:rebuild -- prod`, `test-users -- prod`, `course` for prod | Each refuses | US4.2, FR-032 |
| 10 | Set off a test alert in dev, then in production | Two emails, one saying "dev", one "prod", within 15 minutes | US6.2, SC-008 |
| 11 | Compare production's status and saved settings before and after a full dev release | No difference | US3.1, SC-003 |

**Restore practice** (US5, SC-006). With practice material that names nobody: note the time; change your own name,
a course text, and a file; delete another file; wait 10 minutes. Then `npm run restore -- prod <time>`. Expect
"Matches the chosen time", and every file opens. Then restore to the time it printed as the way back, and expect
the changed state again. Then `confirm`. Write down how long it took.

The 29-day case (US5.2) is proven by test for the times, and in production by checking 30 days later that a class
deleted in the practice is still in the history. Its check does not hold up closing the spec.

**Previous version practice** (US5.4, SC-007). It needs a version 3, the first small correction after release 2.
Release it, then release version 2 again, then version 3. Expect the same people, courses, and files each time.
Release 1 cannot be put back: it was a step of the setup.

**A test alert** uses `aws cloudwatch set-alarm-state` on the home page alarm. It changes a setting in AWS, so the
owner runs it. The alarm returns to its real state by itself within minutes.

Results, times, and the month's cost from AWS Billing go into `verification.md`.
