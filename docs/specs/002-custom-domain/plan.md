# Implementation Plan: Own Domain Name

**Branch**: `002-custom-domain` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/docs/specs/002-custom-domain/spec.md`. Owner direction:
keep the long-lived domain pieces in `infra/bootstrap` and the name records at Squarespace.

## Summary

Serve the dev site at `https://dev.hs-ssom.org`. A certificate in `us-east-1`, defined in
`infra/bootstrap`, is attached to the existing CloudFront distribution. The owner adds two
records at Squarespace. The switch happens in two releases: **attach** the name, then make
it **main**, when sign-in, the page checker, and release tests move to it and the assigned
address redirects. Decisions and sources: [research.md](research.md).

## Technical Context

**Language/Version**: HCL (OpenTofu 1.13.10), TypeScript on Node.js 24, CloudFront
Functions JavaScript 2.0

**Primary Dependencies**: Existing stack; AWS provider 6.73.0. New service: AWS Certificate
Manager (ADR 0017)

**Storage**: N/A (no data change)

**Testing**: Vitest (CloudFront function, scripts, workflows), `tofu test` for bootstrap,
release smoke tests, Playwright

**Target Platform**: AWS `us-east-2`; certificate only in `us-east-1`; DNS at Squarespace

**Project Type**: Web application in the existing monorepo

**Performance Goals**: No change to page or API response times

**Constraints**: No added fixed charge; total at or below USD 1 a month before credits;
owner applies bootstrap and edits DNS; no account values in the repository

**Scale/Scope**: One name, one environment, one certificate

## Constitution Check

*Checked before research and again after design (2026-12-04).*

| Rule | Result |
|------|--------|
| I.1 cost section; I.2, I.3 | Pass. No added charge; nothing from the I.3 list |
| II.1–II.4 | Pass. Certificate and settings in OpenTofu; layout and state unchanged. Squarespace records are outside AWS and documented |
| II.5, II.6 | Pass. Owner applies bootstrap from `main`; dev changes go through CI |
| III.1–III.4 | Pass. Stack unchanged |
| III.5 | Pass. [ADR 0017](../../adr/0017-own-domain-and-certificate.md), accepted by the owner on 2026-12-04 |
| IV | Pass. No data change |
| V.4 | Pass. The `landing` alarm covers the main address |
| VI.1 | Pass. New read actions scoped to certificates; the one `*` is justified inline |
| VI.3 | Pass. HTTPS only; minimum TLS rises to 1.2 |
| VII | Pass. See test strategy |
| VIII.2 | Pass. Each release is deployable and demonstrable |
| VIII.5 | Pass. ADR 0017 |
| IX.4 | Pass. No function memory, timeout, or code layout change |
| IX.6 | Pass. Spec covers dev only |
| IX.7 | Pass. Sections below |

## Project Structure

### Documentation (this feature)

```text
docs/specs/002-custom-domain/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/domain.md
└── tasks.md             # /speckit-tasks
```

### Source Code (files touched)

```text
infra/
├── bootstrap/           # new certificate.tf; ci.tf read actions; tests
├── modules/web/         # main.tf, variables.tf, outputs.tf, path-rewrite.js
├── modules/auth/        # additional sign-in sites
└── envs/dev/            # certificate lookup, domain stage, outputs
scripts/                 # status.ts, destroy.ts, rebuild.ts, tests/
.github/workflows/       # release.yml smoke test
docs/                    # operations.md, setup.md, adr/0017
README.md
```

**Structure Decision**: The existing monorepo. No new package, module, or root. `apps/web`
and `apps/api` need no code change: the web app builds its sign-in addresses from the page's
own origin, and the page checker reads its address from settings.

## Rollout

| # | Change | Who | Done when |
|---|--------|-----|-----------|
| 1 | Pull request: certificate and CI read actions in bootstrap. No dev change, so its release may be skipped | Owner merges | On `main` |
| 2 | Apply bootstrap; add the validation record | Owner | Certificate **Issued** |
| 3 | Add the `dev` record | Owner | Public lookup returns the target |
| 4 | Pull request: stage `attached` | Owner merges and approves | Domain serves the site, including sign-in |
| 5 | Pull request: stage `main` | Owner merges and approves | [Quickstart step 3](quickstart.md) passes |

Change 4 cannot get a clean CI preview until change 2 is done.

## Access patterns

None new ([spec](spec.md#access-patterns)).

## Data model (keys, GSIs)

None: no table or key changes. Configuration states: [data-model.md](data-model.md).

## API contract

None changed. Address and configuration behavior: [contracts/domain.md](contracts/domain.md).

## Infra changes (OpenTofu modules touched)

- **`infra/bootstrap`**: an ACM certificate with DNS validation, placed in `us-east-1` by
  the resource's own `region` setting (AWS provider 6 and later, so no second provider),
  created after the budget and replaced create-before-destroy; an output with the
  validation record. The bootstrap script gains a `replace-certificate` mode.
- **`infra/modules/web`**: optional alternate domain name and certificate (SNI,
  `TLSv1.2_2021`); redirect to the main address in the CloudFront function, with the address
  inserted ahead of the file so the file stays plain, testable script; HSTS without
  `includeSubDomains`; new inputs and outputs.
- **`infra/envs/dev`**: look up the issued certificate by name; the domain name and stage;
  outputs from the [contract](contracts/domain.md#opentofu-interface).
- **`infra/modules/auth`**: a new input for additional sign-in sites, used at stage
  `attached` so that sign-in works at both addresses.
- **`monitoring`**: no code change. It follows `site_url`, as do the other sign-in
  addresses, so at stage `main` they update in place. No user pool or table is replaced.

## IAM changes

| Role | Added | Scope |
|------|-------|-------|
| The three CI roles | `acm:ListCertificates` | `*`: a list call; names only |
| The three CI roles | `acm:DescribeCertificate`, `acm:GetCertificate`, `acm:ListTagsForCertificate` | Certificates in `us-east-1`; public data |

CI gets no action that requests, changes, or deletes a certificate. The permissions boundary
and function roles do not change. The exact set is unproven (U2); if more is needed, add the
named action through a bootstrap change, never a wildcard action. If the policy exceeds
AWS's size limit, these go in their own policy.

## Observability

- The page checker and the `landing` alarm test the main address; the sign-in check uses the
  new callback address. No new alarm (R9).
- The release smoke test also checks: at `attached`, the domain serves the page; at `main`,
  the assigned address answers 302 to the same path and query on the domain.
- Gap: nothing warns before a certificate expires.

## Cost impact

| Item | Idle | Light load |
|------|------|-----------|
| Certificate (ACM) | USD 0 | USD 0 |
| Custom name with SNI on CloudFront | USD 0 | USD 0 |
| Redirect requests and function runs on the assigned address | USD 0 | Within the first feature's CloudFront estimate |
| Records at Squarespace | No AWS charge | No AWS charge |
| **Added** | **USD 0** | **About USD 0** |

The project total stays at the first feature's estimate, within USD 1 before credits. ACM
states no additional charge for certificates it manages; its pricing page was not read, so
the bill confirms it (U6). The yearly domain registration is outside AWS.

Early reading on 2026-12-05: the budget showed USD 0.002 of cost before credits for
December to date, last updated before the domain became the main address
([record](verification.md#cost-checks)).

## Scaling limits and failure modes

Lambda concurrency, DynamoDB throttling, and cold starts are unchanged: this feature adds no
request path to them.

| Failure | Effect | Handling |
|---------|--------|----------|
| `dev` record missing or wrong | Domain unreachable; at `main`, the assigned address redirects to it | `landing` alarm; fix the record, or go back to `attached` |
| Validation record removed | Renewal fails later; expiry breaks HTTPS | Documented as permanent; `landing` alarm at expiry |
| Validation not done in 72 hours | Certificate times out | The owner requests it again with a documented bootstrap step |
| Certificate missing or not issued | Dev plan fails before approval | Finish rollout step 2 |
| Record left after teardown | Name points at nothing | Remove it first. Attaching the name elsewhere needs a certificate for it, which needs control of the domain's DNS |
| DNS changes spreading | Some visitors see the old answer for a while | Wait; documented |
| Visitors signed in at the assigned address | Must sign in again | Expected (spec edge case) |

## Test strategy

- **Unit (Vitest)**, written first: the CloudFront function (no redirect when unset or on the
  main host; redirect keeps path and query; `/api` untouched); status, destroy, and rebuild
  messages; workflow checks for the new smoke steps.
- **`tofu test`** (bootstrap): certificate Region, name, and validation method; CI roles get
  only the read actions; policy size limits.
- **Checks**: `npm run infra:check`; a read-only dev plan showing only intended changes.
- **After release**: smoke tests, the existing Playwright tests against `site_url`, and the
  [quickstart](quickstart.md).
- Integration and contract tests are unchanged: no data access or API schema changes.

## Rollback

| From | Way back | Effect |
|------|----------|--------|
| `main` | Pull request setting `attached`; approve the release | Assigned address serves the site and sign-in again |
| `attached` | Pull request setting `none`; then remove the `dev` record | As today |
| Certificate | Remove with a bootstrap change, only at `none` | Validation record can then be removed |

The redirect is temporary (302), so browsers do not keep it. If the domain is broken at
`main`, the way back still applies, but the release's smoke test at `attached` also checks
the domain, so the release is marked failed and the browser tests do not run.

## Unproven items

| ID | Item | Check | Fallback |
|----|------|-------|----------|
| U1 | The account accepts the certificate in `us-east-1` | Rollout step 2 | Stop and ask the owner |
| U2 | CI read actions are enough | CI preview and release of change 4 | Add the named action |
| U3 | CloudFront accepts the name while the record already points at it, and after a rebuild | Release of change 4; the rebuild part stays unproven until a rebuild happens | Remove the record, release, add it again |
| U4 | Squarespace host field format | Public lookup after adding | Correct the record |
| U5 | Query strings survive the redirect | Unit test and quickstart step 3 | Redirect the path only, and say so |
| U6 | No charge appears | Billing check | Tell the owner |

If a check fails and its fallback would change the design, ask first (VIII.6).

## Complexity Tracking

No violations.
