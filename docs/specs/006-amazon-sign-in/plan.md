# Implementation Plan: Sign In with Amazon

**Branch**: `006-amazon-sign-in` | **Date**: 2026-12-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/docs/specs/006-amazon-sign-in/spec.md`

## Summary

Add Login with Amazon to the existing Cognito sign-in pages. Amazon's email address is **not
proven** ([research R1](research.md)), so an Amazon sign-in gets nothing until the person
proves the address: with their password when an account already exists, or with an emailed
code when they are new (owner's choice). Linking uses Cognito's own account linking, so a
person keeps one permanent ID and nothing in the site's data has to move.

No new function, table, alarm, or AWS service. Two pull requests.

## Technical Context

**Language/Version**: TypeScript (strict), Node.js 24, React 19 (unchanged)

**Primary Dependencies**: Hono, Zod 4, TanStack Router and Query. One new:
`@aws-sdk/client-cognito-identity-provider`, pinned (ADR 0009)

**Storage**: the existing DynamoDB people table; Cognito; two Parameter Store entries

**Testing**: Vitest (unit, web, contract, integration with DynamoDB Local), `tofu validate`,
bootstrap tests

**Target Platform**: the existing dev environment, `us-east-2`

**Project Type**: web application (monorepo)

**Performance Goals**: pre sign-up answers within Cognito's 5-second limit; a new person
reaches the waiting page in under 2 minutes (SC-001)

**Constraints**: 2 pull requests; secret never in the repository or logs; public repository

**Scale/Scope**: up to 50 people; about 100 Amazon sign-ins a month

## Constitution Check

| Rule | How it is met | Result |
|------|---------------|--------|
| I.1 cost impact | Section below | Pass |
| II.1, II.5, II.6 | All in OpenTofu; the owner applies bootstrap, approves releases, and enters the secret | Pass |
| III.3, III.5 | Cognito stays. Amazon is a new outside sign-in provider: recorded in ADR 0021, approved by the owner with pull request 1 | Pass |
| IV.1, IV.3, IV.5 | Access patterns in the spec; keys below; no Scan | Pass |
| V.1, V.4 | Confirm routes are repeat-safe; the existing sign-up and account alarms cover the new code | Pass |
| VI.1, VI.2, VI.4, VI.5 | Named actions on dev's pool only; secret in Parameter Store; Zod on every body; every rule checked in the service | Pass |
| VII | Unit, contract, integration, web tests. Amazon itself cannot be automated: the owner's checks in [quickstart.md](quickstart.md) | Pass |
| VIII.6 | The one open decision was asked and answered | Pass |

Checked again after design: unchanged.

## 1. Access patterns

From the spec's table.

| Pattern | Served by |
|---------|-----------|
| AP-1 find the account for an Amazon sign-in | Cognito: the token already carries the account's ID |
| AP-2 find an account at an address | Cognito `ListUsers` by email (password accounts); read of the address reservation (others) |
| AP-3 write a link and its record | Cognito link; transaction on the people table |
| AP-4 create an applicant | Transaction: person, reservation, change record |
| AP-5 read history | The existing query |

## 2. Data model

Two new item kinds in the people table, keyed by hash: an **address reservation** and a
short-lived **link request**. Two new change record actions. One new Cognito attribute,
`custom:provider_email`. No new index. See [data-model.md](data-model.md).

## 3. API contract

Five routes under `/api/me/signin`, and the pre sign-up trigger. See
[contracts/api.md](contracts/api.md). Page wording:
[contracts/pages-and-text.md](contracts/pages-and-text.md).

The service reaches Cognito through one small interface (`apps/api/src/data/accounts.ts`), so
tests use a stand-in. Everything specific to Amazon (provider name, username prefix, button
state) is in one list of providers; adding another means one more entry and its OpenTofu
settings, with no change to linking (FR-016).

## 4. Infra changes

| Where | Change | PR |
|-------|--------|----|
| `infra/bootstrap` | Permissions below | 1 |
| `modules/data` | Two `SecureString` entries, `amazon/client-id` and `amazon/client-secret`, created as `not-set` and write-only, like the test users' | 1 |
| `modules/auth` | `aws_cognito_identity_provider` `LoginWithAmazon`, scope `profile`; mapping `custom:provider_email=email`, `name=name`, username `user_id`; the new pool attribute; app client lists the provider and may write `name` and the attribute; pre sign-up trigger on the existing function | 2 |
| `modules/api` | Five routes and their invoke permissions; `people` gets `USER_POOL_ID`, `CLIENT_ID`; timeout 5 s → 10 s | 2 |

- A precondition stops the release with a clear message while either entry still reads
  `not-set`.
- **Adding a pool attribute must update the pool, not replace it.** Check the pull request
  plan before merging; the existing plan guard refuses a release that replaces the pool.

**Function sizes** (IX.4): `post-confirmation` stays 256 MB, 5 s (Cognito's own limit).
`people` stays 256 MB; 10 s because one link makes several calls to Cognito in a row.

## 5. IAM changes

| Role | Added | Why |
|------|-------|-----|
| `people` function | `cognito-idp:ListUsers`, `AdminGetUser`, `AdminDeleteUser`, `AdminLinkProviderForUser` on this pool; no new table actions | Find, prove, and link accounts |
| `post-confirmation` function | `dynamodb:GetItem` on the people table | Read a reservation |
| Permissions boundary | The four Cognito actions, only on pools tagged dev | Otherwise the function's grant has no effect |
| CI read | `cognito-idp:DescribeIdentityProvider`, `ListIdentityProviders` | Plan |
| CI deploy | `CreateIdentityProvider`, `UpdateIdentityProvider`, `DeleteIdentityProvider`, `AddCustomAttributes` on dev's pool | Apply |
| CI plan roles | May decrypt the two new entries as well (ADR 0021) | Plan reads them |
| CI deny list | `AdminLinkProviderForUser` added | CI never touches accounts |

All bootstrap changes go in pull request 1, so the owner applies bootstrap **once**.

The sign-up, confirm, and resend calls are Cognito's public ones and need no permission.

**Risk to name**: the `people` function can now delete and link accounts. The code deletes
only a profile it has just checked is the caller's own federated one, or the temporary
account it confirmed; tests cover that it deletes nothing else.

## 6. Observability

Failures of the new routes count in the existing account failure metric and alarm; trigger
failures count in the existing post confirmation alarm. New log events name the step and
outcome only (`signin.code_sent`, `signin.proven`, `signin.linked`, `signin.refused`), never
an address, name, ID from Amazon, code, or token. No new alarm: the free ten are in use.

## 7. Cost impact

| Item | Idle | Light load |
|------|------|------------|
| Cognito monthly active users (Amazon sign-ins share the free 10,000) | USD 0 | USD 0 |
| Parameter Store, 2 standard entries | USD 0 | USD 0 |
| Lambda, API Gateway, DynamoDB for about 100 sign-ins | USD 0 | Under USD 0.01 |
| **Added a month** | **USD 0** | **Under USD 0.01** |

Within the spec's target of under USD 1.

## 8. Scaling limits and failure modes

| Limit or failure | What happens |
|------------------|--------------|
| Cognito's built-in sender: about 50 messages a day, shared with sign-up and password reset | The person is told to try later. Enough for this audience |
| Someone with an Amazon account asks for codes to an address that is not theirs | They get nothing without the inbox; Cognito limits resends, the API is throttled, and open password sign-up already allows the same |
| Cognito slow or unavailable | Refused with "Nothing was changed"; email sign-in is unaffected unless Cognito is down |
| Amazon unavailable | Cognito shows the failure; passwords work |
| Link fails after the federated profile is deleted | The next Amazon sign-in recreates it; repeat the step |
| Temporary account cannot be deleted | No record is made; the person is offered the password route |
| Reservation cannot be read at sign-up | Sign-up refused |
| Cold start | The pre sign-up work is one read, well inside 5 s |
| `people` concurrency 10 | Unchanged; far above the load |

## 9. Test strategy

- **Unit**: which state an Amazon sign-in is in; link rules; reading the token's username.
- **Contract**: every route, every refusal in [contracts/api.md](contracts/api.md), against a
  stand-in for Cognito; both triggers; the access matrix gains the new routes.
- **Takeover tests** (SC-004), one for each: link with an unproven address; link token from
  another tab or account; password account with a different address; expired token; a stale
  unfinished sign-up; a password sign-up over a reservation; a second Amazon account on a
  reserved address.
- **Integration**: the transaction that writes person, reservation, and record, and that it
  happens only once.
- **Web**: privacy page signed out; footer link; each connect state.
- **Infra**: `validate`, `tflint`, trivy, bootstrap tests for the new permissions.
- **Owner on dev**: [quickstart.md](quickstart.md).

## 10. Rollback

- **PR 1**: revert. The page and the empty entries go; the permissions do no harm if left.
- **PR 2**: remove `LoginWithAmazon` from the app client's providers: the button disappears at
  once and passwords are unaffected. Linked people use their password. **People who joined
  with Amazon cannot sign in until it returns.** A pool attribute can never be removed, so a
  revert **must keep** the `custom:provider_email` block, or OpenTofu would try to replace
  the pool.

## Delivery: two pull requests

| PR | Contents | Merge marker (VII.6) |
|----|----------|----------------------|
| **1. Privacy page and groundwork** | This spec and plan; `/privacy` and the footer link; the two empty entries; bootstrap permissions; `npm run amazon:addresses` and `amazon:credentials`; `docs/amazon-sign-in.md`; ADR 0021 | `[fast ci]`: small, and the pull request's checks cover it |
| **2. Sign in with Amazon** | Provider and pool changes; trigger; routes; connect page; tests; README; record of pull request 1's checks | None: it changes how people sign in, so the full release runs |

**Between them, the owner**: merges 1, applies bootstrap, approves the release, registers with
Amazon, and stores the ID and secret ([steps](contracts/amazon-setup.md)). Pull request 2 can
be written before that but cannot be released.

**Risk against the limit**: four things can only be seen with real Amazon sign-in
([research](research.md#not-proven-until-the-first-release)). If one fails after pull
request 2, a fix needs a third pull request, and the owner decides then.

## Project Structure

### Documentation (this feature)

```text
docs/specs/006-amazon-sign-in/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/   api.md, pages-and-text.md, amazon-setup.md
└── tasks.md     (/speckit-tasks)
```

### Source Code (repository root)

```text
apps/api/src/
├── data/accounts.ts            new: what the service asks of Cognito
├── data/people.ts              reservation, link request, new records
├── routes/me/                  the five routes
└── triggers/post-confirmation/ also handles pre sign-up
apps/web/src/
├── routes/privacy.tsx          new
├── features/account/           connect page
├── auth/auth.ts                password sign-in for linking
└── ui/page-frame.tsx           footer link
packages/shared/src/            schemas first
infra/                          bootstrap, modules/auth, modules/api, modules/data
scripts/amazon.ts               new, owner only
docs/amazon-sign-in.md, docs/adr/0021-sign-in-with-amazon.md
```

**Structure Decision**: the existing monorepo; no new package or function.

## Complexity Tracking

No violations.
