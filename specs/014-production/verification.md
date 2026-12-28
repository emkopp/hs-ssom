# Verification: Production

## Pull request 1, dev narrowed, 2026-12-22 (T006 to T013)

`npm run check`, `npm test`, and `npm run infra:check` were run again after the changes from review, with the results
below. Those changes touched tests and documents only, so the two plans were not repeated.

| Check | Result |
|-------|--------|
| Move of the rules into `infra/modules/ci-access` (T006) | Dev's policy texts, trust documents, boundary, and attachments, rendered before and after with stand-in values, are byte-identical. Plan of `infra/bootstrap` after the move: 38 resources, no change |
| `npm run check` (format, lint, types) | Pass, exit 0 |
| `npm test` | 3,355 tests in 82 files pass, exit 0 |
| `npm run build` | Pass |
| `npm run infra:check` | All infrastructure checks pass, exit 0. `tofu test` of `infra/bootstrap`: 35 runs pass. The deprecation warnings of `infra/envs` were not looked at |
| Read-only plan of `infra/bootstrap` | 0 to add, 8 to change, 0 to destroy or replace: 5 policies, the budget, the state bucket's lifecycle rules, and the tags of dev's certificate |
| Read-only plan of dev | No changes |
| Policy sizes | Largest `ci-dev-read`, 5,774 of 6,144 characters (was 5,191). No split needed. The deploy role has 6 policies of at most 10 |
| Tags that the new conditions need | Dev's user pool, distribution, edge function, and alert topic have `project` and `environment = dev`. Dev's certificate has `project` only; the change to `infra/bootstrap` adds the other |
| AWS's policy simulator on the new texts (stand-in account) | 221 questions about what each narrowed right allows of dev's and refuses of production's. 219 as intended. The other 2 are below |
| Allowed resources in the module (after review) | In both environments no allowed resource matches a thing of the other, and the actions allowed on `*` equal a written list. On a scratch copy, both runs failed with the alarm pattern widened, with the schedule pattern widened, and with one action added on `*` |
| Cost | USD 0 added. Nothing is stored under `builds/` until pull request 3. The budget changes from USD 1 to USD 5, as plan.md says |
| Private values in changed files | None found |

**Open: `sns:Unsubscribe`.** AWS's authorization reference says that the action is limited by topic, and the rule
is written so. AWS's policy simulator instead treats it as taking no resource: it refuses it under that rule, on
the topic and on a subscription of it. If the service does the same, dev's release can no longer end a
subscription, which it would do only when a release replaces or removes the alert subscription, for example after
a change of the alert address. The access contract allows for that ("the right is removed"). A normal release does
not call it, so a release will not show which is true.

AWS's sources disagree. The [SNS guide](https://docs.aws.amazon.com/sns/latest/dg/sns-using-identity-based-policies.html)
says that IAM does not restrict this action at all, because it needs no authentication; then the release can
still end a subscription, and the limit to dev's topic has no effect. No real refusal has been seen. The statement
stays as it is.

**Not checked.** The narrowed rights with the real roles: only the preview of a pull request and a full release
after the owner has applied `infra/bootstrap` show that (T015). Whether reading a certificate limited by tag
works, as research R15 lists. The simulator can differ from the live service, and was not given the permissions
boundary or the project's service control policies.

The answer to this point is row 11 of the [access contract](contracts/access.md#what-cannot-be-ruled-out), which the
owner accepted on 2026-12-22, and research R16.

## Pull request 1 released to dev, 2026-12-22 (T014, T015)

Pull request #78 was opened with no marker and passed `gate`. The owner merged it and applied the shared bootstrap.
The `senior-engineer` agent approved the dev release, as constitution 3.0.0 allows.

| Check | Result |
|-------|--------|
| Read-only plan of `infra/bootstrap` before the release | No changes |
| Start of the release | #78 was merged with the skip marker, so the release was started by hand on `ee8bcd4`: [run](https://github.com/emkopp/hs-ssom/actions/runs/51175061051). The plan job started after the bootstrap apply |
| Dev's plan and apply | Plan: no changes. Apply: 0 added, 0 changed, 0 destroyed |
| Smoke test | Pass |
| End-to-end tests | 9 passed, 1 skipped on purpose (notes, spec 011) |
| Dev's plan role reads the certificate by tag | Proven by this run |

**Still unproven**: the rows that T015 in [tasks.md](tasks.md) already lists.

## Pull request 2 built, 2026-12-22 (T016 to T029)

Checked on the owner's computer before the pull request was opened. Nothing was applied, released, or changed in AWS.

| Check | Result |
|-------|--------|
| `npm run check` | Pass |
| `npm test` | 3,454 of 3,454 in 83 files. A clean copy counts one fewer, 3,453: the Git-ignored `infra/bootstrap/backend_override.tf` is present on this computer |
| `npm run test:integration` (own DynamoDB Local) | 204 of 204 in 14 files |
| `npm run build`, then `npm run test:browser` | Pass; 30 of 30 |
| `npm run infra:check` | Pass: `tofu test` 37 bootstrap, 3 dev, 9 production; tflint and Trivy clean |
| Read-only plan of dev | 0 to add, 8 to change, 0 to destroy. All 8 are function code (`source_code_hash`); the post-confirmation function also gets `SIGN_UP`. Two addresses move to `[0]` with no change: the Amazon provider and the sign-up alarm. New output `sign_up`. No replacement. The user pool does not change |
| Read-only plan of `infra/bootstrap` | No changes |
| Plan of production from an empty state, `preview_only` | 137 to add, 0 to change, 0 to destroy. The alert address is not in its text |
| Dev's CI policies, trust, and boundary | Same text before and after (compared by checksum) |
| Private values in changed files | None found |

**Alarms per environment** (observability):

| Environment | Alarms | Metrics |
|-------------|--------|---------|
| Dev | `api-5xx`, `landing`, `auth-pages`, `sign-in-failures`, `people-failures`, `sign-up-record-errors`, `note-add-failures`, `note-list-failures`, `note-delete-failures`, and analytics' own | 11, as before |
| Production | `api-5xx`, `landing`, `auth-pages`, `sign-in-failures`, `people-failures` | 6 |

**Cost** (VIII.3): dev adds nothing billable. Production's resources do not exist yet, so nothing is added until
release 1. The figures in [plan.md](plan.md#cost-impact) still hold; they were not compared with a bill.

**Not checked.** The "Preview production" step in GitHub, with the pull request role (T028 stays open until the pull
request shows it; the local plan used the owner's sign-in). Production's rights to the recovery bucket with real roles.
Anything on dev after the release (T031).

## Pull request 2 opened and released to dev, 2026-12-22 (T028, T030, T031)

Pull request #80 was opened with no marker. The `senior-engineer` agent merged it as `5516a62` and approved the dev
release, as constitution 3.0.0 allows.

| Check | Result |
|-------|--------|
| `gate` on the pull request (T030) | Pass: [run](https://github.com/emkopp/hs-ssom/actions/runs/51192540511) |
| "Preview production" in the same run (T028) | 137 to add, 0 to change, 0 to destroy, made with the pull request role, from an empty local state. The step names no state |
| Dev's release | Full release, green: [run](https://github.com/emkopp/hs-ssom/actions/runs/51193449236) |
| Dev's plan and apply | Both 0 added, 8 changed, 0 destroyed |
| Smoke test | Pass |
| End-to-end tests | 9 passed, 1 skipped |
| Sign-up on dev after the release (US1.3) | Works with a password and with Amazon, as the owner reported on 2026-12-22 |
| `npm run status -- dev` | Run by the owner on 2026-12-22. The local web app's `config.json` now has `signUp` set to `open` |

## Checks for the architect's points, 2026-12-22 (T078)

Read only. The simulator was given policy text with a made-up account and bucket, not a real role.

| Asked | Answer |
|-------|--------|
| AWS's policy check (`validate-policy`) on the release role's new statements for `plans/prod/` and `builds/prod/` | No findings |
| Simulator: may the release role write `apply.txt` and a released bundle? | Only with `If-None-Match` |
| The same for the saved plan, `release.tar.gz` | Never |
| The same for `live.json` | With and without |
| Simulator: read a distribution under the tag limit | Allowed with the tags, refused without any, as after a deletion |
| Simulator: `sns:Unsubscribe` and `sns:GetSubscriptionAttributes`, limited to dev's topic, on that topic and on a subscription of it | Both refused. But dev's real plan role, under the same rule, reads the alert subscription in every release. So the simulator's answer for these two proves nothing |
| Simulator: `sns:ListSubscriptionsByTopic` under the same rule | Allowed on dev's topic, refused on production's |
| Length of production's policies today | Release data 2,694 and plan 497 of 6,144 characters, so the new statements fit |

**Not checked**: the plan role's changed statement, which has the same condition; and any of this with a real role, which
production does not have yet.

## Pull request 3 built, 2026-12-26 (T034 to T050)

Checked on the owner's computer before the pull request is opened. Nothing was applied, released, or changed in AWS or
GitHub by these two tasks.

| Check | Result |
|-------|--------|
| `npm run check` | Pass |
| [Production guide](../../docs/production.md) read against [quickstart 2](quickstart.md#2-the-pull-requests-and-steps), steps 4 and 6 to 19, and its commands against the scripts and workflows | Each step is there. No command in it was run |
| Relative links and anchors in the changed documents | 132, none broken |
| Architecture page | Rebuilt from its model file. `system-design.svg` has no model and was not changed |
| Private values: the whole difference from `origin/main`, and the new guide | None found. Account numbers, ARNs, bucket and pool IDs, and addresses in tests are made up |

**Cost** (VIII.3): merging adds nothing billable but dev's kept bundles in the state bucket, under USD 0.02 a month.
The owner's production setup (roles, boundary, certificate) has no charge. Release 1 then adds about USD 0.65 a month
idle, most of it five alarms. The figures in [plan.md](plan.md#cost-impact) still hold; they were not compared with a
bill.

**Not checked here.** The full test suites, browser tests, and the previews of both production roots are left to the
pull request's `gate` (T051). No step of the production guide has been tried: the first real runs are T053 to T063.

**Gaps found while writing the guide**, with no command for them: a temporary password from `create-owner` that
expired after 7 days is not sent again; a certificate request for `app.hs-ssom.org` that timed out is not made again
(`replace-certificate` is dev's only).

## Dev before production, 2026-12-27 (T005)

| Check | Result |
|-------|--------|
| Spec 013's open dev checks (its T025 and T026) | Done, recorded in [its verification](../013-class-cleanup/verification.md) |
| Dev's cost, 1 to 27 December, before credits | About USD 0.05, from Cost Explorer (read only). S3 about 0.03, the Cost Explorer lookups 0.02, all else under 0.01 |
| Against [plan.md](plan.md#cost-impact) | Lower than the plan's idle figure for dev (about USD 0.15), and far under the ceiling of USD 5 |

The month was not over, billing data can lag by a day, and tax is not included.

## Setting up, release 1, and the separation check, 2026-12-27 (T053 to T058)

| Task | Result |
|------|--------|
| T053 | The owner ran the production bootstrap. The certificate is `ISSUED`, and both environments hold their secrets (names checked, values not readable) |
| T054 | Nothing was added to "What cannot be ruled out" after rows 1 to 12, accepted on 2026-12-22 |
| T055 | Release 1 of `72ef162` ([run](https://github.com/emkopp/hs-ssom/actions/runs/52142205349)): 137 added, 0 changed, 0 destroyed. Live checks passed at the assigned address, those about the name "not yet". The owner added the fence and confirmed the alert email |
| Part B | First run failed: AWS refused a request that mixed API Gateway's tag actions with its others. Fixed in #92, then passed (267 questions) |
| T056 | Part A: `dev-plan`, `dev-release` ([run](https://github.com/emkopp/hs-ssom/actions/runs/52156942403)) and `pull-request` ([run](https://github.com/emkopp/hs-ssom/actions/runs/52157708173)) each made 73 attempts, all refused |
| T057 | The owner reports an owner account made and made administrator |
| T058 | The owner added the `app` record, and `https://app.hs-ssom.org` answers 200. After that, `hs-ssom.org` had no address record and `www` failed to connect, so neither showed "Coming Soon". The owner then decided that both redirect to `https://app.hs-ssom.org` instead ([spec](spec.md#session-2026-12-27)), and set up Squarespace's forwarding. Both names, over `http` and `https`, now answer 301 and end there |
| T058, other records | `https://dev.hs-ssom.org` answers 200. The validation records of both certificates match what AWS expects. The text records still say that the domain sends no mail. DNSSEC is on; its setting before the change was not recorded, so "unchanged" is not verified |
| T058, limits of the forwarding | Paths are not kept: `/privacy` on either name leads to the home page. The first redirect goes to `http://app.hs-ssom.org`, which then redirects to `https` |

## Pull request 4 built, 2026-12-27 (T059, T060)

| Task | Result |
|------|--------|
| T059 | The owner reports production's Amazon entries stored. No agent read them; release 2's plan is their first use |
| T060 | `amazon` is `true`, `domain_stage` is `main`, and `compatibility.json` is at level 2. The changed tests failed against the old settings first. `npm run infra:check`, `npm run check`, and the script tests passed |

| T061 | Pull request #96, opened with no marker. `gate` passed ([run](https://github.com/emkopp/hs-ssom/actions/runs/52179855422)) |
| "Preview production" in the same run | 138 to add, 0 to change, 0 to destroy, from an empty local state: one more than pull request 2's 137, the Amazon provider |
| Dev | No file of dev's root or of a shared module changed. No plan of dev was run |

What T053 to T058 showed is in the section above.

**Cost** (VIII.3): no new billable resource. The provider is a setting of the user pool, and the name is already on the
distribution. The figures in [plan.md](plan.md#cost-impact) still hold.

**Not checked until release 2** (T062): that the plan and release roles can read the Amazon entries and make the
provider, sign-in at `https://app.hs-ssom.org`, and the assigned address leading there. The pull request's preview uses
stand-ins for Amazon's entries.

## Release 2 and Sign in with Amazon, 2026-12-27 (T059 to T063)

| Task | Result |
|------|--------|
| T059 | The owner made production's own security profile and stored its ID and secret. A first try had stored nothing: release 2's first plan stopped at "not stored yet", with nothing changed |
| T060, T061 | #96, merged with no marker; its full dev release passed |
| T062 | Release 2 of `c24317c` ([run](https://github.com/emkopp/hs-ssom/actions/runs/52193122397)): 1 added, 3 changed, 0 destroyed. All live checks passed at `app.hs-ssom.org`, none "not yet". Part B passed (267 questions), with the Amazon provider "there" |
| T063 | The owner reports their Amazon account connected, Amazon sign-in working, and the task done. Amazon first refused a return address that the profile did not list; the owner then had sign-in working |

T066 (a second Amazon account during the permit) is not recorded, and stays open.

## Proof 1 and 2, 2026-12-27 (T064)

The owner reports that every step passed, the address forms on a computer and on a phone.

| Check | Result |
|-------|--------|
| `app.hs-ssom.org`, its `http://` form, and the assigned address, with a path | The main address, the page asked for, no warning |
| `hs-ssom.org` and `www` | Lead to the home page of the main address. The path is not kept, as the spec allows |
| Dev, and a dev account tried on production | Dev works as before. The account is refused on production |
