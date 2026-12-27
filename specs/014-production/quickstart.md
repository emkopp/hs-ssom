# Quickstart: Production

The order in which production is built, set up, and proven. Each step uses only what earlier steps made (FR-029).
The final steps for the owner go into `docs/production.md`, written with pull request 3 from this page.

**Owner** steps change something and are never done by an agent. Record private values only in a `*.local.md` file.

## Before anything

The owner approves the spec, the words in the [sign-up contract](contracts/sign-up.md), and ADRs 0026 to 0029, and
settles the [open decisions](plan.md#decisions-for-the-owner). The open dev checks of spec 013 pass.

## 1. What changes at Squarespace

Nothing before building starts. The owner adds two records during setup, as for dev
([operations guide](../../docs/operations.md#own-domain)):

| Record | Type | Points at | Added in | Keep it |
|--------|------|-----------|----------|---------|
| Validation record of the certificate | CNAME | The value that the production bootstrap prints | Step 7 | For good. The certificate renews only while it exists |
| `app` | CNAME | The host part of the site's assigned address | Step 15 | As long as production exists |

Since 2026-12-27, `hs-ssom.org` and `www` permanently redirect to `https://app.hs-ssom.org`, by Squarespace's domain
forwarding.

**Leave everything else as it is**: that forwarding, the text record that says the domain sends no mail, and dev's two
records. Do not switch DNSSEC off or on: until the change has spread, every
name of the domain, dev included, can stop opening for some visitors.

## 2. The pull requests and steps

| # | Who | What | Expect |
|---|-----|------|--------|
| 1 | Agent, then owner merges | **PR 1**: dev's rights narrowed, the budget, the place for tested bundles | The preview changes policies, the budget, one bucket rule, and one tag on dev's certificate. Nothing deleted |
| 2 | Owner | Applies the shared bootstrap ([steps](../../docs/setup.md#later-bootstrap-changes)), then approves the full dev release | Dev works with fewer rights |
| 3 | Agent, then owner merges | **PR 2**: closed sign-up, Amazon on or off, file history, alarms, `infra/envs/prod`, and its preview | Dev's plan changes function code, one setting, and `config.json`. A pull request shows a plan of production from nothing |
| 4 | Owner | Makes the GitHub environments `prod-plan` and `prod` ([R3](research.md)), reopens each, and checks it | All rules shown as set |
| 5 | Agent, then owner merges | **PR 3**: `infra/bootstrap/prod`, `release-prod.yml`, kept bundles, owner commands, `docs/production.md` | A full dev run, which keeps the first bundle |
| 6 | Owner | `npm run infra:bootstrap -- prod` | It checks step 4, then adds one boundary, two roles with their policies, one certificate, and the fence around dev. Every policy is shown in full; [what to check](contracts/access.md#productions-roles) |
| 7 | Owner | Adds the validation record at Squarespace within 72 hours, for good | The certificate shows `ISSUED` |
| 8 | Owner | Adds the secrets of the two environments: role, the role's unique ID, state bucket, alert email | |
| 9 | Owner | Accepts anything that building added to [what cannot be ruled out](contracts/access.md#what-cannot-be-ruled-out). Rows 1 to 12 are accepted | The dates there cover the whole list |
| 10 | Owner | **Release 1** of the version from step 5 | Everything is added. The site answers at its assigned address |
| 11 | Owner | Confirms the alert email from AWS | Subscribed |
| 12 | Owner | `npm run infra:bootstrap -- prod` again | It adds only the fence around production, then runs part B of the separation check, which passes. No dev release between 10 and 12 |
| 13 | Agent and owner | Part A of the separation check ([contract](contracts/access.md#separation-check)): the owner starts `separation-check.yml` and approves its `dev` job; a minion opens the practice pull request, which is then closed | Every attempt is refused in all three jobs. **If not, stop here** |
| 14 | Owner | `people -- prod create-owner`, with the address that the owner's **Amazon** account has. Signs in with the emailed password, then `make-admin` | Signed in as administrator at the assigned address |
| 15 | Owner | Adds the `app` record at Squarespace (below) | `https://app.hs-ssom.org` shows the site |
| 16 | Owner | `amazon:addresses -- prod`, registers a **new** security profile at Amazon with `https://app.hs-ssom.org/privacy` as its privacy page, then `amazon:credentials -- prod` | "Stored" |
| 17 | Agent, then owner merges | **PR 4**: `app.hs-ssom.org` is the main address, Amazon on, `level` 2 | A full dev run |
| 18 | Owner | **Release 2**, then `npm run separation:check` (an agent may run it) | All live checks pass at `https://app.hs-ssom.org`. Part B passes, with the Amazon provider "there" |
| 19 | Owner | `people -- prod allow-amazon`, Continue with Amazon, connects it with the password | Both ways lead to the same account |

From here on, every change follows the normal way: a pull request, a full dev run, and a production release when the
owner wants one.

### Adding the `app` record (step 15)

At Squarespace: add a **CNAME** with host `app`, pointing at the **Domain record target** in `prod-status.local.md`. Change
no other record. Then check it, without copying the answer anywhere public:

```powershell
Resolve-DnsName -Name app.hs-ssom.org -Type CNAME -Server 8.8.8.8
```

- The name is new, so no one has an old page. Anyone who tried it too early may have to wait some minutes.
- The site already answers to the name, because release 1 attached it. Sign-in works at both addresses until release 2.
- **Way back**: delete the `app` record. The site stays at its assigned address until release 2. After it, the assigned
  address leads to `app.hs-ssom.org`, so [the previous stage](../002-custom-domain/data-model.md#domain-stage-dev-setting)
  must be released first.

## 3. Proof

On a computer: `npm run check`, `npm test`, `npm run test:integration`, `npm run build`, `npm run test:browser`,
`npm run infra:check`.

On production, by the owner after release 2, unless it says otherwise:

| # | Do | Expect | Covers |
|---|----|--------|--------|
| 1 | Open each form of the address, with and without a path, in a private window, on a phone too | The main address, the right page, no warning | US1.1, US1.2, SC-001 |
| 2 | Open dev, sign in there, and try that account on production. Open `hs-ssom.org` and `www.hs-ssom.org` | Dev as before. The account does not exist on production. Both names lead to `https://app.hs-ssom.org` | US1.3, US1.6, US3.4 |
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
