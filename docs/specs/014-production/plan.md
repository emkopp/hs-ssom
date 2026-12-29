# Implementation Plan: Production

**Branch**: `014-production` | **Date**: 2026-12-22 | **Spec**: [spec.md](spec.md)

**Status**: Approved by the owner on 2026-12-22, with all ten [decisions below](#decisions-for-the-owner) answered as
recommended, and the two rows added later to decision 10's list accepted. Later that day the owner changed the address
to `app.hs-ssom.org` ([R1](research.md)). Building waits for nothing at Squarespace. The tasks are in [tasks.md](tasks.md).

## Summary

Production is a second copy of the site in the same AWS project, from the same modules. It gets its own CI roles,
state, certificate, and a release workflow that only the owner can start, for a version whose full dev run is on
record, using the very bundle dev tested. Dev's roles are fenced off from it. Course files get 31 days of history,
and an owner command returns people, courses, and files to a chosen time. Sign-up is refused by the service and
explained on the pages. Four pull requests, and two production releases with owner steps between them.
Its address is `https://app.hs-ssom.org`, set up the way dev's name was.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict), Node.js 24, React 19, Vite 8; OpenTofu 1.13.10, AWS provider 6.73.0

**Primary Dependencies**: none added, and no new AWS service (III.5)

**Storage**: the present tables and buckets, once more for production; versions on its files bucket; one private
recovery bucket; new names in the state bucket

**Testing**: Vitest (unit, contract, web), DynamoDB Local (integration), `tofu test`, Playwright (local browser
tests and, on dev only, the tests after a release); a separation check with the real roles

**Target Platform**: AWS, `us-east-2`, with the certificate in `us-east-1`; GitHub Actions; the owner's Windows
computer for commands

**Project Type**: web app and API in the existing monorepo

**Performance Goals**: a test alert within 15 minutes (SC-008). A release and a restore have no goal; their times
are recorded

**Constraints**: USD 5 a month for both environments; history gone after 35 days; nothing private in the public
repository or its logs; Constitution 2.2.0

**Scale/Scope**: one user until spec 015, then hundreds of people; up to 1 GB of files

## Constitution Check

| Rule | Result |
|------|--------|
| I Cost | Pass: about USD 0.80 idle, 1.10 at light load, checked prices below. The budget changes to USD 5. I.5: pass, because amendment 1 (version 2.2.0) says that `prod` is not an experiment (decision 3) |
| II Infrastructure | Pass: all in OpenTofu, own state, applied by CI from `main`. The owner applies `infra/bootstrap/prod` locally, which II.5 allows. II.5's plan on each pull request: pass on the reading in [R5](research.md), which the owner confirmed (decision 4). A restore changes data only and is no "apply" ([R12](research.md), decision 5) |
| III Fixed stack | Pass: no new service or framework. Four ADRs record the decisions |
| IV DynamoDB | Pass: patterns listed; no new table or index; no `Scan`, also not in the restore |
| V Resilience | Pass: a permit is used in one conditional write; restore and `create-owner` can be repeated; limits below; each flow offered has an alarm |
| VI Security | Pass: own roles and boundary; secrets in Parameter Store; private buckets; every `*` has its reason beside it |
| VII Quality | Pass: tests first, below. Production has no signed-in tests by the spec's decision (FR-026) |
| VIII Workflow | Pass: each pull request can be released to dev and shown. The owner approved the words and the ADRs |
| IX Constraints | Pass: same modules, separate state and resources; schemas in `packages/shared`; all ten sections are below |

Re-checked after design, and after the owner's answers on 2026-12-22: nothing is open.

## Design

Reasons are in [research.md](research.md), stored items in [data-model.md](data-model.md), interfaces in
[release](contracts/release.md), [access](contracts/access.md), [sign-up](contracts/sign-up.md), and
[commands](contracts/commands.md). The order of building and setup is in [quickstart.md](quickstart.md).

| Finding | Answer |
|---------|--------|
| Bootstrap covers dev only | A second root with its own state, using a shared module for the rules ([R2](research.md)) |
| Dev's release can change other APIs and CloudFront settings | Tag limits and a fence by ID. What is left is listed for the owner ([R4](research.md), [access](contracts/access.md#what-cannot-be-ruled-out)) |
| The GitHub environment must come before the role | Owner step 4, before the workflow is merged, and checked by the script ([R3](research.md)) |
| `infra/envs/prod` has no name | `app.hs-ssom.org`, with dev's setting and stages, `attached` and then `main` ([R1](research.md), [R9](research.md)) |
| Amazon's entries are needed before they exist | Amazon off in release 1, on in release 2 ([R9](research.md)) |
| Files have no versions | 31 days of versions, on production only. Spec 013's words stay ([R12](research.md), [R13](research.md)) |
| Workflow and scripts handle only dev | A second workflow, and `prod` in the commands that need it ([R7](research.md), [commands](contracts/commands.md)) |
| A plan on every pull request | A plan from an empty state on pull requests. The real one is in the release ([R5](research.md)) |
| All free alarms are used | Five alarms on six metrics, USD 0.60 ([R14](research.md)) |

**Changes by area**

- **Shared** (`packages/shared/src/config.ts`): the required field `signUp`.
- **API** (`apps/api/src/triggers/post-confirmation/handler.ts`, `data/people.ts`): closed mode and permits.
- **Web** (`routes/home.tsx`, `routes/auth-callback.tsx`, `features/account/connect.tsx`): the closed words.
- **Scripts**: `owner.ts` gets one place that reads the environment and asks for its name; `restore.ts`,
  `release-proof.ts`, `release-plan.ts`, `live-check.ts` (the live site's checks, taken from the released version, R7),
  and `separation-check.ts` are new; `plan-guard.ts` gets production's
  rules; `publish-web.ts`, `status.ts`, `people.ts`, `amazon.ts`, `bootstrap.ts`, and `infra-check.ts` accept `prod`.
- **Workflows**: `release-prod.yml` and `separation-check.yml` (new); `release.yml` keeps the tested bundle;
  `pr.yml` previews production from nothing.
- **Documents**: `docs/production.md` (new, the owner's steps), `docs/operations.md` (domain, recovery, delete),
  `docs/setup.md`, the architecture page, `README.md`, and one sentence each in specs 004, 006, and 013 that points here.

## Access patterns

None new on the site. Two for the permit and three for the restore, which the site does not offer: AP-1 to AP-5 in
[data-model.md](data-model.md#access-patterns).

## Data model (keys, GSIs)

Production has dev's tables and indexes. One new short-lived item, the permit. No new index and no migration
([data-model.md](data-model.md)).

## API contract

No route is added or changed. `config.json` gets `signUp`, and Cognito's function gets a closed mode
([contracts/sign-up.md](contracts/sign-up.md)).

## Infra changes (OpenTofu modules touched)

| Module or root | Change |
|----------------|--------|
| `infra/modules/ci-access` (new) | The policy documents of `infra/bootstrap/ci.tf`, for a given environment. No resources |
| `infra/bootstrap` | Uses that module, with dev's narrowed rights. Dev's certificate gets the tag `environment = dev`. Budget USD 5. Rules for `builds/tested/` in the state bucket. **The owner applies it** |
| `infra/bootstrap/prod` (new) | Production's boundary, two roles, certificate for `app.hs-ssom.org`, and the two fences. **The owner applies it** |
| `infra/modules/web` | None. It already serves one name of the site's own, as dev uses it |
| `infra/modules/auth` | `sign_up` (default `open`) and `amazon` (default on). No change to the user pool's attributes, which would replace the pool |
| `infra/modules/data` | File history in days, the backup window, and test-user entries, each with dev's present state as the default; the recovery bucket, only when history is on |
| `infra/modules/monitoring` | Notes alarms and the sign-up alarm can be left out |
| `infra/envs/prod` | Its name with dev's stages, closed sign-up, 31 days of history, `preview_only`, the outputs dev has. No analytics |
| `infra/envs/dev` | One new output, `sign_up`. Nothing else |

No function's memory or timeout changes. They stay as earlier plans set them, and production uses the same values.

Expected plans: **dev** updates functions' code and one function's settings, and destroys nothing. **Production's
first** adds everything. A resource that gets a count in a module keeps its data, because OpenTofu moves the
single one to the first place by itself; the dev plan must show no replacement.

## IAM changes

Roles, rights, narrowing, and what stays possible: [contracts/access.md](contracts/access.md). In short:

- Two new roles, each trusting one GitHub environment by its exact name.
- Dev's three roles lose rights and gain one: writing new bundles under `builds/tested/`.
- Pull requests may read dev's CI roles and policies by exact name only, so not the fence.
- Certificate reads are limited by tag in both environments, so the owner sees every policy's text before applying.
- The [separation check](contracts/access.md#separation-check) needs no new right, role, or stored ID.
- `post-confirmation` keeps `GetItem` and `PutItem` on the people table. The permit needs no more. No other function
  changes.
- The owner's commands use the owner's own sign-in.

## Observability

- **Alarms** in production: `api-5xx`, `landing`, `auth-pages`, `sign-in-failures`, and `people-failures`. Each flow
  that production offers has one (V.4). Names start with `hs-ssom-prod-`, so the email's subject names it.
- **Page checker**: every 5 minutes, at the main address, as on dev.
- **Logs**: 14 days, with correlation IDs, as on dev. A refused sign-up is one line without details of the person.
- **Tracing** is on (V.3).
- **Releases**: each run's summary has the version and the result of each step.

## Cost impact

Prices are from AWS's public price list for `us-east-2`, published between 2026-12-10 and 2026-12-17 (Cognito:
2026-11-19), and the free amounts from AWS's pricing pages, both read on 2026-12-22. They are before credits and tax.
The estimate was **not** compared with a bill.

| What | Price | Idle, both environments | Light load |
|------|-------|------|------|
| Alarms: dev 11 metrics, production 6, 10 free | USD 0.10 a metric | 0.70 | 0.70 |
| Own metrics: 5 always reported, 10 free | USD 0.30 each after that | 0 | 0 |
| API requests: about 17,000 a month from the page checkers, then 50,000 by people | USD 1.00 a million | 0.02 | 0.07 |
| DynamoDB requests | USD 0.125 a million read units, 0.625 a million write units | under 0.01 | 0.06 |
| Continuous backup, under 0.05 GB | USD 0.20 a GB | 0.01 | 0.01 |
| Files: idle none; light load 1 GB, 1 GB of old versions, and 1 GB on dev | USD 0.023 a GB | 0 | 0.07 |
| Kept bundles: under 1 GB in the first year, if 30 full dev runs a month | USD 0.023 a GB | 0.02 | 0.02 |
| S3 requests: publishing, state, saved plans | USD 0.005 a thousand writes | 0.05 | 0.10 |
| Exports: dev's daily ones, one restore | USD 0.10 a GB | under 0.01 | 0.02 |
| Lambda, CloudFront, Cognito, logs, traces, timer, email | Inside the monthly free amounts: 1 million requests and 400,000 GB-seconds; 1 TB and 10 million requests; 10,000 users; 5 GB; 100,000 traces; 14 million; 1,000 | 0 | 0 |
| Certificate, Parameter Store standard entries, budget | No charge | 0 | 0 |
| **Total** | | **about 0.80** | **about 1.10** |

Both are under the ceiling of USD 5. Production alone adds about USD 0.65 idle. If every failure metric
also reported in one month, one metric would pass the free 10 and add USD 0.30. A GB of files more costs USD 0.023, and as much again
while its deleted copies are kept. Sources: [price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/index.json),
[CloudWatch](https://aws.amazon.com/cloudwatch/pricing/), [CloudFront](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/),
[S3](https://aws.amazon.com/s3/pricing/), [ACM](https://aws.amazon.com/certificate-manager/pricing/),
[Parameter Store](https://aws.amazon.com/systems-manager/pricing/).

The name `app.hs-ssom.org` adds nothing: its certificate and its place on the distribution have no charge. The domain's
yearly fee at Squarespace is outside AWS and does not change. The alert only sends an email.

## Scaling limits and failure modes

| Limit or failure | What happens |
|------------------|--------------|
| The `app` record is missing or points at an old address | The site does not open at its name, and after release 2 the `landing` alarm fires. The owner corrects the record. Up to 4 hours for some visitors, Squarespace's present time for keeping a record |
| DNSSEC is switched off or on at Squarespace | Every name of the domain, dev included, can stop opening until the change has spread. The guide says to leave it |
| The validation record is removed | The certificate stops renewing. The guide says to keep it for good |
| Lambda functions at once | Each has a reserved share, 47 for each environment, 94 of the project's 400. Beyond a share, requests are refused and can be tried again |
| DynamoDB slows requests down (throttling) | The AWS library tries again; if that fails, the request fails and counts for the alarm |
| Cold start | Under a second more, as on dev. The closed check adds one small write |
| 50 emails a day for both environments | Dev's tests can use them up. A production password reset then waits a day. On the FR-015 list |
| Many strangers try Amazon | Each is refused by one short function run. More than half of at least 5 sign-ins failing can set off `sign-in-failures`, a false alarm that is worth a look |
| The function before sign-up fails or is slow | Cognito refuses the new account. Existing people are not affected |
| GitHub's API gives no answer | The release is refused. Nothing changed |
| Production changed after the plan | The saved plan is refused as stale. A new release is needed |
| A release stops halfway | The summary says where. Release again, or put back the previous version. No step deletes data |
| A bundle was kept but the version never released | After 180 days it is gone. A newer version must be released |
| A restore stops halfway | Run it again with the same time. The way back stays valid |
| A save during a restore | Items changed since the restore's own export are reported and not overwritten. Nobody should use the site meanwhile, and nothing stops them ([spec 015](../015-open-sign-up/spec.md) builds no way to close it) |
| A restore to more than 30 days ago | Refused |
| Dev is torn down and rebuilt | Production is not touched. The fence around dev needs a bootstrap run for the new IDs, which also checks it |
| A production release replaces its API or a CloudFront policy | The fence names the old one. The owner runs the production bootstrap before the next dev release |
| The distribution is deleted or replaced | Production's guard refuses it in a release. After a deletion by hand, plans fail until the owner's [repair](contracts/release.md#if-the-distribution-is-gone) |
| Dev's release took a name that production needs | Production's release stops. The owner deletes the stray one and releases again (row 12 of the [FR-015 list](contracts/access.md#what-cannot-be-ruled-out)) |
| The separation check finds something allowed or unclear | Setup stops before the `app` record is added. Later, no dev release until it is fixed. Production stays up |

## Test strategy

Tests come first (VII).

- **Unit**: the guard with production's rules, each protection switched off, and `preview_only`; the proof with
  GitHub's answers for a full, fast, failed, partly repeated, missing, and unreadable run; the rule that
  `release-prod.yml` has no other trigger and no override; the public summary, which must not contain an ID, address,
  bucket name, or account number placed in a sample plan; each command's refusal and the typed name; the restore's
  comparison: added, changed, removed, short-lived items, gained access, a second run, times of 0 to 31 days;
  choosing the right version of a file, including delete marks.
- **Contract**: the function before sign-up, open and closed, for each kind of event: no permit, valid, used,
  expired, a failing table; nothing about the person in a log or error. `config.json` with and without `signUp`.
- **Integration** (DynamoDB Local): two uses of one permit at the same moment, of which one wins; a restore into
  tables with changes on both sides, stopped after each step and finished.
- **Web**: each row of the [sign-up contract](contracts/sign-up.md#the-pages), open and closed; focus and what is
  read out.
- **Local browser test**: the closed home page and the return from Amazon, narrow screen and accessibility check.
- **Infrastructure** (`tofu test`, offline): `ci-access` for both environments: exact trust, no production name in
  dev's rights and the reverse, the narrowed rights, the denials; modules with the settings on and off; a plan of
  dev that is unchanged where it should be.
- **After release**: on dev, as today. On production, only the checks without signing in
  ([release contract](contracts/release.md#checks-of-the-live-site)), the
  [separation check](contracts/access.md#separation-check) in its two parts, and the [proof steps](quickstart.md#3-proof).

## Rollback

| What | How |
|------|-----|
| A bad version | Release the previous one ([R8](research.md)). Data stays |
| The name | Before release 2: delete the `app` record. After it: release the stage `attached` first ([steps](quickstart.md#adding-the-app-record-step-15)) |
| Narrowed dev rights | Revert, and the owner applies the shared bootstrap again |
| Closed sign-up or file history | Revert by pull request. Old versions then still expire. Switching versions off on production is refused by the guard, so it needs a decision and a change of the guard first |
| All of production | Not by command. It needs the owner's written decision and its own pull request that lifts the protections. Until then it costs about USD 0.65 a month |

Before release 1 nothing exists but roles, a boundary, and a certificate, which cost nothing and can stay.

## Delivery

Four pull requests, and a small fifth for the practice, in the order and with the owner steps of [quickstart.md](quickstart.md#2-the-pull-requests-and-steps):

| PR | Content | Marker | Why |
|----|---------|--------|-----|
| This one | Spec, plan, ADRs | `[skip ci]` | Documents only |
| 1 | Dev narrowed, budget, room for bundles | none | Rights are proven only by a full release |
| 2 | Closed sign-up, history, alarms, `infra/envs/prod` | none | Changes modules and sign-in on dev |
| 3 | Production's bootstrap, workflow, commands, guide, and a second log word for a failed permit check | none | Its full dev run keeps the first bundle |
| 4 | Main address, Amazon on | none | Production accepts only a full run |
| 5 | The first small correction and the records so far: version 3 for the [previous version practice](quickstart.md#3-proof) | none | The same |

## Decisions for the owner

The owner answered on 2026-12-22, "i approve the architects proposals", which settles all ten as recommended.
Decision 8 is for release 1 only. The approval covers no apply, release, GitHub setting, DNS change, or merge.

The address was changed after these answers. It changes none of them. Decision 8 gave the switch of the old names as its
reason. The reason is now that the `app` record needs an address that only release 1 makes. What was accepted is the same.

| # | Decision | Recommendation | Needed before | Answer, 2026-12-22 |
|---|----------|----------------|---------------|--------------------|
| 1 | Approve the text of the spec, and ADRs [0026](../../adr/0026-production-release.md), [0027](../../adr/0027-separating-production-from-dev.md), [0028](../../adr/0028-recovery-by-export-and-file-versions.md), and [0029](../../adr/0029-closed-sign-up.md) | Approve | PR 1 | Approved |
| 2 | Approve the [words for closed sign-up](contracts/sign-up.md#the-pages) (FR-034) | Approve, or change them | PR 2 | Approved as written |
| 3 | **Amendment 1** (`prod` is not an experiment, I.5). No design can meet both I.5, if it covers production, and FR-017 | Approve it. It writes down what you already decided | PR 2, which first describes a production that cannot be torn down | Amendment approved |
| 4 | **Amendment 2** (pull request plans, II.5). Is a plan from an empty state the plan that II.5 asks for? | Confirm the reading of [R5](research.md). Then the amendment is not needed. If not, it is | PR 2 | Reading confirmed. Amendment 2 is not needed |
| 5 | **Amendment 3** (recovery). The design changes no AWS resource outside a release | Not needed. Confirm that a restore of data by your own command is no "apply" | PR 3 | Confirmed: no "apply". Amendment 3 is not needed |
| 6 | `restore` can remove data that came after the chosen time, while FR-018 has every other command that could delete data refuse production | Accept it as the one exception: it asks first, and the replaced state is kept | PR 3 | Accepted |
| 7 | FR-020 keeps the replaced state "until the owner confirms", FR-023 at most 35 days | Read them together as: 30 days to confirm | PR 3 | Accepted |
| 8 | Release 1 is checked at the assigned address, because the name leads there only after it works (FR-004, FR-025) | Accept for release 1 only | Release 1 | Accepted, for release 1 only |
| 9 | A `[fast ci]` version can get its full dev run only while it is the newest on `main` (US2.4) | Accept. Later versions can be released instead | PR 3 | Accepted |
| 10 | [What cannot be ruled out](contracts/access.md#what-cannot-be-ruled-out) between dev and production (FR-015) | Accept, after reading it | Release 1 | Accepted, with rows 9 and 10, which were added later |

## Project Structure

```text
docs/specs/014-production/                 spec, plan, research, data-model, quickstart, contracts/, checklists/
docs/adr/                             0026 to 0029 (approved 2026-12-22)
docs/                                 production.md (new), operations.md, setup.md, architecture/
packages/shared/src/config.ts
apps/api/src/                         triggers/post-confirmation/, data/people.ts
apps/web/src/                         routes/home.tsx, routes/auth-callback.tsx, features/account/connect.tsx
infra/bootstrap/                      ci.tf, budget.tf, state.tf, prod/ (new)
infra/modules/                        ci-access/ (new), auth/, data/, monitoring/
infra/envs/                           prod/, dev/
scripts/                              restore, release-proof, release-plan, live-check, separation-check (new), and those above
.github/workflows/                    release-prod.yml, separation-check.yml (new), release.yml, pr.yml
```

## Complexity Tracking

| More than the minimum | Why | Simpler way, and why not |
|-----------------------|-----|--------------------------|
| A second bootstrap root | FR-014: pull requests read the first one's state | One root: breaks FR-014 |
| Two GitHub environments | The plan comes before the approval, and must not be open to dev's jobs | One: the owner would approve before seeing anything |
| A restore command of our own | AWS restores only into new tables | By hand: dozens of steps, and it breaks II.1 |
| A permit for the owner's Amazon account | Sign-up must stay closed during the step (US7.3) | Opening it for a while: breaks FR-006 |
