# Contract: Owner Commands and Delivery

These are the interfaces the implementation must provide. Agents must not run anything
marked "Owner only" (II.6). How to use them: [operations guide](../../../docs/operations.md).

## Commands

| Command | Who | Does |
|---------|-----|------|
| `npm ci` | Anyone | Install pinned packages |
| `npm run dev` | Anyone | Vite, local API, DynamoDB Local |
| `npm run check` | Anyone | Format check, lint, typecheck |
| `npm test` | Anyone | Unit and contract tests |
| `npm run test:integration` | Anyone | Tests against DynamoDB Local |
| `npm run test:e2e` | Anyone with dev test access | Playwright against deployed dev |
| `npm run build` | Anyone | Web build and Lambda bundles |
| `npm run infra:check` | Anyone | `fmt` check, `validate`, tflint, Trivy |
| `npm run infra:bootstrap -- first-time|update|replace-certificate` | **Owner only** | First-time setup (budget first, then the rest) or later bootstrap changes. `replace-certificate` requests the domain certificate again ([feature 002](../../002-custom-domain/contracts/domain.md)). Both later modes need `TF_STATE_BUCKET`. [Setup guide](../../../docs/setup.md) |
| `npm run infra:destroy -- dev` | **Owner only** | Single-command teardown with a typed confirmation |
| `npm run infra:rebuild -- dev` | **Owner only** | Refuses unless the tree is clean and the commit is on `origin/main`; applies, then publishes the web app |
| `npm run test-users -- dev` | **Owner only** | Asks for the test users' passwords without showing them, and stores them in Parameter Store |
| `npm run status -- dev` | Anyone with dev read access | Writes dev's current addresses and IDs to a Git-ignored file. Only reads AWS |
| `npm run emails -- add\|remove\|list dev [address]` | **Owner only** | Manage approved addresses |

`npm run emails` needs `AWS_PROFILE`. It refuses to run in CI or without an interactive
terminal, so redirecting its output to a file also fails.

The alert email is passed at run time (`TF_VAR_alert_email` locally, a masked CI value in
GitHub). It is never written to a file in the repository.

## Delivery pipeline

| Trigger | Jobs | AWS role |
|---------|------|----------|
| Pull request from this repository | Check, unit, contract, integration, build, `fmt`, `validate` (dev, prod, bootstrap), tflint, Trivy, `plan` for dev, and for `infra/bootstrap` when it changes | `ci-pr-plan`, read-only, no state lock |
| Pull request from a fork | Checks without AWS. The required gate **fails** | None |
| Merge to `main` | Same checks, then build and a dev plan saved with the bundles to the private state bucket | `ci-main-plan` |
| Release (after approval in the `dev` GitHub environment) | Apply that saved plan, upload web files, invalidate cache, smoke test | `ci-deploy` |

- One preview job always runs. It plans dev, and also `infra/bootstrap` when that folder
  changes; otherwise it reports "unchanged". It is never a separate skipped job. Previews use
  read-only access and no state lock.
- There is no bootstrap preview before first-time setup. `prod` is only validated, since
  this feature does not deploy it.
- Pull requests and releases run the same checks, from `.github/workflows/checks.yml`.
- A single `gate` job is the required status check. It fails if any needed job failed **or was
  skipped**, because GitHub treats a skipped required check as passing.
- `main` requires a pull request and the gate, with no administrator bypass.
- The `dev` environment accepts only `main` and requires the owner's approval. Self-review
  prevention stays off, since the owner is the only reviewer.
- Releases run one at a time. A stale saved plan fails and needs a new run.
- CI fails if a plan would delete or replace the user pool or a table, unless the owner
  starts the release with an explicit override: a start by hand on `main` with
  `allow_data_replacement` ticked
  ([ADR 0016](../../../docs/adr/0016-owner-override-for-releases-that-lose-data.md)).
- Each release ends with a summary of its commit and the result of each step.
- End-to-end tests run after release, using test users the owner created. They need
  `E2E_BASE_URL`, and record no traces, videos, screenshots, or reports.

## First-time setup order (owner)

1. Create the public repository; set branch protection and the `dev` environment.
2. Run `npm run infra:bootstrap -- first-time`. The budget is created first, with local
   state. State then moves to the new bucket.
3. Confirm the budget's limit and recipient.
4. Add the masked alert email and role identifiers to GitHub settings.
5. Merge a pull request and approve the release. This creates dev through CI.
6. Confirm the SNS email subscription, or alarms will not arrive.
7. Add approved addresses, sign up two test users, and store their credentials in the
   Parameter Store entries OpenTofu created, as JSON with `email` and `password`
   ([steps](../../../docs/setup.md#test-users)).

Two failed runs are expected:

- The first push in step 1 may start a release run, which fails because AWS setup does not
  exist yet. Approve no release before step 4 is complete.
- The first release that includes the end-to-end tests fails those tests until the test
  users from step 7 exist. Rerun the tests after creating them, with "Re-run all jobs": a
  saved plan cannot be applied twice.

## Later bootstrap changes (owner)

1. Open a pull request. CI validates, scans, and previews `infra/bootstrap` without
   applying it. Review that preview, then merge.
2. On an unmodified commit that is on `origin/main`, run
   `npm run infra:bootstrap -- update`. It refuses any other state, uses the remote
   bootstrap state, shows the plan, and applies that plan only after a typed confirmation.
3. Review the plan before confirming. Stop if it would delete or replace the budget or the
   state bucket.

If a release needs a new permission, merge and apply the bootstrap change **before** the
change that needs it. A release approved too early fails and needs a new run.

## After a rebuild (owner)

Repeat steps 6 and 7. The site address, user pool IDs, and user IDs will change. If
`main`'s release settings refer to old values, they are read from OpenTofu outputs, not
copied by hand.

## Kept by teardown

| Kept | Why | Expected monthly cost |
|------|-----|-----------------------|
| Budget | Cost warnings (I.5) | USD 0: a budget without actions is free (checked 2026-12-04) |
| State bucket, including old versions and saved plans | State (I.5); saved plans expire after 7 days | Under USD 0.05 (USD 0.023 per GB-month; under 5 MB on 2026-12-03) |
| GitHub OIDC provider, CI roles, permissions boundary | So CI works after a rebuild | USD 0 |

Anything else left after teardown is a defect.

## Diagnosing a request

Take the correlation ID shown in the app or the `x-correlation-id` response header. Search
the API access log and the function log for it, then open the trace ID found in the function
log. Gateway rejections appear only in the access log.
