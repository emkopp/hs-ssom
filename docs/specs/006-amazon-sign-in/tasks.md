---
description: "Task list for sign in with Amazon"
---

# Tasks: Sign In with Amazon

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/api.md](contracts/api.md),
[contracts/pages-and-text.md](contracts/pages-and-text.md),
[contracts/amazon-setup.md](contracts/amazon-setup.md), [quickstart.md](quickstart.md), and the
[constitution](../../../.specify/memory/constitution.md)

**Grouping**: one block for each pull request, **two in all** (spec "Delivery Constraints").
Run a whole block in one pass: `/speckit-implement T001-T004`, then
`/speckit-implement T007-T012`. Do not stop inside a block.

**Tests**: Required by the constitution (VII). Write them first and see them fail.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Agents may prepare instructions and check
  results with read-only access, but MUST NOT perform them (II.6). Never mark one done without
  the owner's confirmation.
- Agents MUST NOT apply, destroy, change AWS or OpenTofu state, start or approve a release, or
  run `npm run people`, `emails`, `test-users`, `publish-web`, `amazon:credentials`, or an
  `infra:` command that changes anything. Agents commit or push only when the owner asks.
- Agents MUST NOT ask for, read, or print the Amazon client ID or secret.
- A task is done only when tests, lint, and typecheck are clean, `tofu validate` and
  `tofu plan` are clean for infrastructure it touches, and the cost note is current (VII.5). If
  a real plan is not yet possible, leave it unchecked and note "awaiting plan".
- The repository and its logs are public: no names, addresses, account IDs, ARNs, or sign-in
  addresses of the environment in code, tests, documents, or output. Never log an address,
  name, ID from Amazon, code, or token (FR-020, FR-021).
- Page wording comes from `contracts/pages-and-text.md`. Do not change it without asking.
- Nothing is linked and no access is given when anything is unknown or fails (FR-014).
- Pin new libraries to exact versions (ADR 0009).
- **No third pull request.** Pull request 1's results are recorded in `verification.md` inside
  pull request 2; pull request 2's results go in a comment on it.

## Block 1 — PR 1: Privacy page and groundwork (Story 3)

**Done when**: anyone can read the privacy page signed out, the two empty secret entries and the
permissions are ready, and the owner has written setup steps. Nothing about signing in changes.
Merge marker: `[fast ci]`.

- [X] T001 [US3] Tests first: the privacy page signed out and the footer link on a public and a
  signed-in page in `apps/web/tests/privacy.test.tsx`; every new permission of `plan.md` "IAM
  changes", and that CI still cannot touch accounts, in `infra/bootstrap/tests/ci.tftest.hcl`;
  that `amazon:credentials` never prints or writes what was typed in
  `scripts/tests/amazon.test.ts`
- [X] T002 [US3] Build the page: `apps/web/src/routes/privacy.tsx` at `/privacy` in
  `apps/web/src/routes/router.tsx`, and the **Privacy** link in
  `apps/web/src/ui/page-frame.tsx`, with the wording of `contracts/pages-and-text.md`
  "Privacy page"
- [X] T003 Groundwork: the two write-only entries in `infra/modules/data/parameters.tf`; all of
  `plan.md` "IAM changes" for CI and the permissions boundary in `infra/bootstrap/ci.tf`
  (including decrypting exactly the two new entry names); `scripts/amazon.ts` with
  `amazon:addresses` and `amazon:credentials` in `package.json`; the owner's steps from
  `contracts/amazon-setup.md` in `docs/amazon-sign-in.md`, linked from `docs/setup.md`;
  `docs/adr/0021-sign-in-with-amazon.md` (unproven address, how accounts are linked, and who
  can read the secret: research R1 to R7)
- [X] T004 Run all checks and read-only plans for dev and bootstrap; start
  `docs/specs/006-amazon-sign-in/verification.md` with the plan counts and the cost note
- [X] T005 **OWNER** Approve the privacy wording and ADR 0021 by reviewing, then merge; run
  `npm run infra:bootstrap` from an unmodified `main`; approve the release; open `/privacy`
  signed out
- [X] T006 **OWNER** Register the site with Amazon and store the ID and secret
  ([steps 3 and 4](contracts/amazon-setup.md)). Needs T005

## Block 2 — PR 2: Sign in with Amazon (Stories 1 and 2)

**Done when**: a new person joins with Amazon and waits for approval, an existing person connects
Amazon and finds everything as it was, and every takeover attempt is refused. Needs T005; its
plan and release also need T006. No merge marker: the full release runs.

- [X] T007 [US1] [US2] Record pull request 1 in `verification.md`. Tests first: the sign-in
  states of `data-model.md` "States of an Amazon sign-in with no person record" in
  `apps/api/tests/unit/signin.test.ts`; the five routes and both triggers with every refusal in
  `contracts/api.md`, and each takeover attempt of `plan.md` "Test strategy", including that
  nothing but the intended profile is ever deleted, in
  `apps/api/tests/contract/signin.test.ts`; the new routes in
  `apps/api/tests/contract/access-matrix.test.ts`; the once-only writes in
  `apps/api/tests/integration/people.test.ts`; each connect state in
  `apps/web/tests/connect.test.tsx`
- [X] T008 [US1] Join with Amazon, in the service: schemas in `packages/shared/` first; the one
  list of providers and the interface to Cognito in `apps/api/src/data/accounts.ts`, with the
  pinned `@aws-sdk/client-cognito-identity-provider`; the token's username in
  `apps/api/src/lib/identity.ts` and `apps/api/src/local/auth.ts`; the address reservation and
  the join record in `apps/api/src/data/people.ts` (`data-model.md` `Address reservation.pk`,
  `Address reservation.userId`, `Change record.action`); `GET /api/me/signin` and the two code
  routes in `apps/api/src/routes/me/`; pre sign-up and the two new skips in
  `apps/api/src/triggers/post-confirmation/handler.ts`; the log events of `plan.md`
  "Observability"
- [X] T009 [US2] Connect an existing account, in the service: link requests and the link record
  in `apps/api/src/data/people.ts` (`data-model.md` `Link request.providerUserId`,
  `Link request.email`, `Link request.expiresAt`, `Link request.usedBy`,
  `Change record.action`); the two link routes in `apps/api/src/routes/me/`; the new actions'
  wording in `apps/web/src/features/admin/names.ts`
- [X] T010 [US1] [US2] The pages: the connect page and its messages in
  `apps/web/src/features/account/`; going to `/account` after an Amazon sign-in that has no
  account in `apps/web/src/routes/auth-callback.tsx`; the fresh password sign-in and the link
  token kept in the tab in `apps/web/src/auth/auth.ts`; the home page sentence in
  `apps/web/src/routes/home.tsx`
- [X] T011 [US1] [US2] Infrastructure per `plan.md` "Infra changes": the provider, the pool
  attribute (`data-model.md` "In Cognito"), the app client, the pre sign-up trigger, the
  `not-set` precondition, and the function's read permission in `infra/modules/auth/`; the five
  routes, permissions, settings, and timeout in `infra/modules/api/`; wiring in
  `infra/envs/dev/` and `infra/envs/prod/`
- [X] T012 Run all checks and a read-only dev plan, and **confirm the user pool is changed, not
  replaced**; check no secret shows in the plan output; update `README.md`,
  `docs/amazon-sign-in.md` (anything the owner found different), the cost note, and
  `verification.md`
- [X] T013 **OWNER** Merge, approve, and do the checks in
  [quickstart](quickstart.md#after-pull-request-2-owner-on-dev); post the results as a comment
  on the pull request

## Dependencies

```text
T001 → T002, T003 → T004 → T005 (owner) → T006 (owner)
                              │               │
                              └→ T007 → T008 → T009 → T010 → T011 → T012 → T013 (owner)
                                              (T012's plan needs T006)
```

- Story 3 (privacy page) is built first although it is P3: Amazon will not register the site
  without it.
- Story 2 builds on Story 1: both share the sign-in states and the interface to Cognito.
- T007 to T011 can be written before T006. T012 cannot finish, and T013 cannot start, until
  the owner has done it.

## Parallel opportunities

Few, on purpose: each block is one pass. Within T001, the three test files are independent.
T002 and T003 touch different files.

## Cost

No task adds a charge: see `plan.md` "Cost impact" (under USD 0.01 a month). T004 and T012
update the note.
