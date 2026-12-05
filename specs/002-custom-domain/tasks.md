---
description: "Task list for the own domain name"
---

# Tasks: Own Domain Name

**Input**: Design documents in `specs/002-custom-domain/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/domain.md](contracts/domain.md),
[quickstart.md](quickstart.md), [ADR 0017](../../docs/adr/0017-own-domain-and-certificate.md),
and the [constitution](../../.specify/memory/constitution.md)

**Tests**: Required by the constitution (VII). Write each test first and see it fail.

## Rules for whoever runs these tasks

- **OWNER** marks tasks only the owner performs. Agents may prepare instructions and check
  results with read-only access, but MUST NOT perform them (II.6). Never mark one done
  without the owner's confirmation. Stop and ask when a task is blocked by one.
- Agents MUST NOT apply, destroy, change AWS or OpenTofu state, edit records at Squarespace,
  or start or approve a release. Agents commit or push only when the owner asks.
- A task is done only when its tests, lint, and typecheck are clean, `tofu validate` and
  `tofu plan` are clean for infrastructure it touches, and the cost note is current
  (VII.5). If a real plan is not yet possible, finish the work, leave the box unchecked, and
  note "awaiting plan" in `verification.md`.
- A test task stays unchecked until the matching code makes it pass.
- This is a public repository. Never write emails, account IDs, ARNs, the assigned address,
  certificate validation values, credentials, state, or plan files into it.
- Record checks and owner confirmations in `specs/002-custom-domain/verification.md`. U1–U6
  are the [unproven items](plan.md#unproven-items). If a check fails, follow its fallback;
  ask before changing the design (VIII.6).
- Run `npm test` from PowerShell. Explain non-obvious conventions briefly (VIII.7).

## Format: `- [ ] ID [P?] [Story?] Description with file path`

**[P]** means it can run alongside neighboring [P] tasks.

## Releases

| Pull request | Tasks | Release |
|--------------|-------|---------|
| A: certificate | T001–T008 | No dev change; may be skipped |
| B: attach the name | T012–T019 | Owner approves |
| C: make it main | T023–T028 | Owner approves |
| D: upkeep and docs | T031–T034, T039, T040 | Owner approves |

---

## Phase 1: Setup

- [X] T001 Create `specs/002-custom-domain/verification.md` with sections for U1–U6, SC-001–SC-006, owner confirmations, and cost checks

---

## Phase 2: Foundational (certificate)

**Purpose**: An issued certificate that survives teardown. Blocks every story. Dev does not
change.

- [X] T002 [P] Add tests to `infra/bootstrap/tests/ci.tftest.hcl`: the certificate is in `us-east-1`, for `dev.hs-ssom.org`, with DNS validation (data-model.md `Certificate`); the three CI roles allow the ACM actions in the "IAM changes" table of `plan.md`, with its resource scopes, and no other `acm:` action; policy size limits still pass
- [X] T003 Create `infra/bootstrap/certificate.tf`: `aws_acm_certificate.dev` with `region = "us-east-1"` (DNS validation, `create_before_destroy`, depends on the budget, no validation-waiting resource), and an output `dev_certificate_validation` with the record name, type, and value
- [X] T004 Add the ACM read statements to `infra/bootstrap/ci.tf`, with an inline reason for the `*` on the list call (VI.1); if a policy exceeds 6,144 characters, put them in their own policy
- [X] T005 [P] Add tests to `scripts/tests/bootstrap.test.ts` for a `replace-certificate` mode: same safeguards as `update`, plans with `-replace=aws_acm_certificate.dev`, refuses to delete protected resources, and needs the typed confirmation
- [X] T006 Implement the `replace-certificate` mode in `scripts/bootstrap.ts`, for a request that timed out before validation (R2 in `research.md`)
- [X] T007 Add an "Own domain" section to `docs/operations.md` (setup, and a pointer from `docs/setup.md`): rollout steps 1–3 of `plan.md`, the two Squarespace CNAME records of data-model.md `Records at Squarespace`, the 72-hour limit, `replace-certificate`, public lookups that confirm each record, leaving the apex, `www`, and TXT records alone (FR-013), and adding the certificate and validation record to "What teardown keeps"
- [X] T008 Run `npm run check`, `npm test`, and `npm run infra:check`; make a read-only bootstrap plan and confirm it only adds the certificate and changes CI policies; record results in `specs/002-custom-domain/verification.md`
- [X] T009 OWNER Merge pull request A (add `[skip ci]` to the merge message to skip the release)
- [X] T010 OWNER From `main`, run `npm run infra:bootstrap -- update`, then add the validation record at Squarespace within 72 hours
- [X] T011 Confirm with a public DNS lookup and a read of ACM in `us-east-1` that the record resolves and the certificate is Issued; record U1 and U4 in `specs/002-custom-domain/verification.md`, without values

**Checkpoint**: certificate Issued.

---

## Phase 3: User Story 1 - Use the site at its own name (P1) 🎯 MVP

**Goal**: Stage `attached` (data-model.md `Domain stage`): the full journey works at
`https://dev.hs-ssom.org`, and the assigned address still works.

**Independent Test**: [quickstart.md](quickstart.md) step 2.

- [X] T012 [P] [US1] Create `scripts/tests/domain.test.ts`, reading the OpenTofu files: dev's `domain_stage` is one of data-model.md `Domain stage`; the web module's HSTS has `include_subdomains = false` (FR-008); the certificate lookup is skipped at `none`
- [X] T013 [P] [US1] Add tests to `scripts/tests/workflows.test.ts` (the release smoke test checks that `domain_url`, when not empty, serves the app over HTTPS and redirects HTTP) and to `scripts/tests/status.test.ts` (shows the main address, assigned address, and record target from `contracts/domain.md`)
- [X] T014 [US1] In `infra/modules/web/main.tf`, `variables.tf`, and `outputs.tf`: add inputs `domain` and `domain_is_main` and a precondition per `contracts/domain.md`; the alternate domain name with SNI and `TLSv1.2_2021`; HSTS without subdomains; outputs `site_url` (by stage), `assigned_url`, `domain_url`, `domain_target`; update the Trivy comment about the default certificate
- [X] T015 [P] [US1] In `infra/modules/auth/main.tf` and `variables.tf`, add `additional_sites` (HTTPS origins, empty by default) whose callback and sign-out addresses are registered beside those of `site_url`
- [X] T016 [US1] In `infra/envs/dev/main.tf` and `outputs.tf`: locals for the domain name and `domain_stage = "attached"`; look up the Issued certificate (`region = "us-east-1"`) only when the stage is not `none`; wire the web inputs; pass the domain to auth `additional_sites` only at `attached` (`contracts/domain.md` "Sign-in settings"); add the new outputs
- [X] T017 [US1] Add the `domain_url` checks to the smoke test in `.github/workflows/release.yml`, with the same retries as the existing checks
- [X] T018 [US1] Show the new outputs in `scripts/status.ts`
- [X] T019 [US1] Run `npm run check`, `npm test`, `npm run infra:check`, and a read-only dev plan: only in-place updates to the distribution, response headers policy, and user pool client; nothing replaced. Record in `specs/002-custom-domain/verification.md`
- [X] T020 OWNER Add the `dev` CNAME record at Squarespace, pointing at the current assigned name; the agent confirms it with a public lookup
- [X] T021 OWNER Merge pull request B and approve the release
- [X] T022 OWNER Run quickstart step 2, including sign-in, an earlier note, add, refresh, delete, and sign-out at the domain, and a phone check (SC-001, FR-006); record U2 and U3 in `specs/002-custom-domain/verification.md`

**Checkpoint**: the domain is usable. This is the MVP.

---

## Phase 4: User Story 2 - Every way of reaching it arrives in the same place (P2)

**Goal**: Stage `main`: one address; the assigned address redirects; sign-in, the page
checker, and release tests use the domain.

**Independent Test**: [quickstart.md](quickstart.md) step 3.

- [X] T023 [P] [US2] Add tests to `scripts/tests/delivery.test.ts` for `infra/modules/web/path-rewrite.js` with and without a `MAIN_HOST` line ahead of it: every redirect and non-redirect row of the address table in `contracts/domain.md`, including a page path, repeated and valueless query parameters (U5), and unchanged `/api/*`; keep the line-ending test
- [X] T024 [P] [US2] Add tests to `scripts/tests/workflows.test.ts`: when `site_url` differs from `assigned_url`, the smoke test requires a 302 from the assigned address to the same path and query on `site_url`
- [X] T025 [US2] Add the redirect to `infra/modules/web/path-rewrite.js`, and in `infra/modules/web/main.tf` put the `MAIN_HOST` line ahead of the file (empty unless `domain_is_main`)
- [X] T026 [US2] Set `domain_stage = "main"` in `infra/envs/dev/main.tf`
- [X] T027 [US2] Add the redirect check to the smoke test in `.github/workflows/release.yml`
- [X] T028 [US2] Run `npm run check`, `npm test`, `npm run infra:check`, and a read-only dev plan: in-place updates to the edge function, user pool client, and page checker settings; nothing replaced (FR-009). Record in `specs/002-custom-domain/verification.md`
- [ ] T029 OWNER Merge pull request C and approve the release; its smoke and end-to-end tests run against the domain
- [ ] T030 OWNER Run quickstart step 3, including each address form and password reset (SC-002, SC-003, FR-005); record U5

**Checkpoint**: one main address.

---

## Phase 5: User Story 3 - The name keeps working (P3)

**Goal**: Releases, teardown, and rebuild keep or restore the domain by documented steps,
and the owner is told when it fails.

**Independent Test**: [quickstart.md](quickstart.md) steps 4 and 5.

- [ ] T031 [P] [US3] Add tests to `scripts/tests/destroy-rebuild.test.ts`: when `domain_url` is not empty, teardown says to remove the `dev` record first, before its confirmation, and rebuild prints `domain_target` when it finishes; neither says anything at stage `none`
- [ ] T032 [US3] Add those messages in `scripts/destroy.ts` and `scripts/rebuild.ts`, with any shared output reading in `scripts/owner.ts`
- [ ] T033 [US3] Extend `docs/operations.md`: removing the record before teardown, adding it after rebuild (before the release tests), the way back from `main` and `attached` (`plan.md` "Rollback"), what the `landing` alarm means for the domain, looking for certificates in `us-east-1` in inventories, and where the domain registration is renewed
- [ ] T034 [US3] Reorder "After a rebuild" in `docs/operations.md`: alarm subscription, `dev` record, public lookup, test users, approved addresses, release tests
- [ ] T035 OWNER Merge pull request D and approve the release; confirm the domain served the new version with no manual step (FR-011)
- [ ] T036 OWNER Run quickstart step 4: confirm the page checker targets the domain, force the `landing` alarm, and confirm the email (SC-005, FR-010)
- [ ] T037 OWNER At the next planned teardown, run quickstart step 5 and time it (SC-004, FR-015, U3)

---

## Phase 6: Polish

- [ ] T038 OWNER A day or more after pull request C, check cost before credits and amount paid (SC-006, U6)
- [ ] T039 [P] Update `README.md` (status, address, link to the operations section, concise per VIII.8) and the cost note in `specs/002-custom-domain/plan.md`
- [ ] T040 Confirm by public lookup that the apex, `www`, and TXT records are as in the spec's "Starting Point" (FR-001, FR-013), and that no private value is in tracked files or pull requests (FR-014); record in `specs/002-custom-domain/verification.md`

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → US1 → US2. US2 depends on US1: it redirects to the attached name.
- US3 code (T031–T034) can be written any time after Phase 2; its checks need US2.
- Owner gates: T010 before B can preview cleanly; T020 before T021; T022 before pull
  request C is merged.
- T038 can happen any time after T029.

## Parallel Opportunities

- Phase 2: T002 with T005.
- US1: T012, T013, and T015.
- US2: T023 with T024.
- US3: T031 while T033 is written.

Example, US2: write both test files (T023, T024), see them fail, then T025–T027.

## Implementation Strategy

1. **MVP**: Phases 1–3. The site works at its own name, and nothing old stops working.
2. Add US2 for a single address.
3. Add US3 for upkeep. Do it before any teardown.

Stop at each checkpoint and check before going on.
