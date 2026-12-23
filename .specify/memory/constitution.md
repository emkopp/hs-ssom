# HS-SSOM Cloud Practice Constitution

## Project Context

This is a hands-on cloud-practice project: a dynamic website deployed to AWS using
free-tier and always-free services, built to practice running a scalable service in
the cloud. The owner is an experienced React/Node.js developer returning after about
five years away from modern cloud tooling.

MUST, MUST NOT, and SHOULD are requirement levels. MUST and MUST NOT are mandatory.
A departure from a SHOULD is allowed only if the plan states the reason. "Owner" means
the person who runs this project.

## Core Principles

### I. Cost Is a Feature (Free-Tier First)

- **I.1** Every spec and plan MUST include a "Cost impact" section stating which
  billable dimensions it touches and the expected monthly cost at idle and at light
  load.
- **I.2** Designs SHOULD prefer always-free and pay-per-request services: Lambda, API
  Gateway, DynamoDB (on-demand), S3, CloudFront, Cognito, SSM Parameter Store, and
  CloudWatch basics. Being listed here does not mean a service is free; I.1 states the
  actual expected cost.
- **I.3** The following MUST NOT be introduced without the owner's explicit written
  approval recorded in the plan: NAT Gateways, Application or Network Load Balancers,
  RDS or provisioned Aurora, Fargate/ECS/EKS, EC2, ElastiCache, OpenSearch,
  provisioned DynamoDB capacity, or any always-on billable resource.
- **I.4** An AWS Budget with alerts MUST exist before any other resource is created.
  It MUST be created first, from `infra/bootstrap` using local state (a state file on
  the owner's machine). Remote state storage MUST be created only after the budget
  exists.
- **I.5** Every experiment MUST be destroyable with a single command. The budget and
  the state storage are not part of an experiment: teardown MUST keep them. The
  documentation MUST list everything teardown keeps and its expected cost. `prod` is not
  an experiment. Teardown and rebuild MUST refuse it. Removing it needs the owner's
  written decision.

Note: a budget alert only notifies; it does not by itself stop spending. DynamoDB's
always-free throughput allowance applies to provisioned capacity, so on-demand reads
and writes are billed per request. Some free allowances are time-limited, so I.1
estimates need current pricing for the account's plan.

*Rationale: cost is a design constraint, and surprises are cheapest to catch in a plan.*

### II. Infrastructure Is Code (OpenTofu Only)

- **II.1** All AWS resources MUST be defined in OpenTofu (HCL). Resources MUST NOT be
  created in the console. The console MUST be treated as read-only, except for the
  one-time account setup.
- **II.2** The layout MUST be `infra/bootstrap`, `infra/modules/<name>`, and
  `infra/envs/<env>`.
- **II.3** Each environment MUST have its own remote state in S3 that is encrypted,
  versioned, and locked.
- **II.4** Provider and module versions MUST be pinned, and `.terraform.lock.hcl` MUST
  be committed.
- **II.5** On every pull request, CI MUST run a format check, `validate`, `tflint`, a
  security scan (checkov or trivy), and `plan`. Apply MUST happen only from `main`,
  through CI, except for these documented operations, which only the owner may run
  locally:
  - first-time setup needed before the CI pipeline can work;
  - later changes to `infra/bootstrap`, from an unmodified commit on `main`;
  - teardown;
  - rebuild after a teardown, from an unmodified commit on `main`.
- **II.6** Agents MUST NOT run `tofu apply` or `tofu destroy`, directly or through a
  script or other wrapper. Agents MUST NOT create, change, or delete AWS resources,
  settings, permissions, or stored data by any other route, including the AWS CLI,
  SDKs, AWS MCP tools, or the console, and MUST NOT start or approve a release. The one
  exception is `dev`: the `senior-engineer` agent MAY start, re-run, and approve a release
  of `main` to `dev`. It MUST read the plan first, MUST NOT use the override that allows
  losing data, and MUST NOT release while a step that the owner has to do first is open.
  Only the owner releases `prod`. Agents MUST NOT change OpenTofu state. Agents MAY run
  `fmt`, `validate`, and `plan`, plus the `init` these require without migrating state,
  and MAY read from AWS. The temporary state lock taken by `plan` is allowed. Agents MAY
  also run automated and load tests that write test data to a dev environment, only
  through its application interfaces or through test code limited to test data. Except in
  a release to `dev`, a human applies.

Note: OpenTofu is the open-source fork of Terraform; its command is `tofu`. "State" is
its record of what it manages and can contain sensitive values. Locking stops two runs
from writing state at once. For II.5 and II.6 together, applying means authorizing the CI
apply from `main` with a GitHub Actions environment approval. Agents use the owner's GitHub
sign-in, so GitHub cannot tell the two apart: these limits rest on the agents' instructions.

*Rationale: reviewed code makes environments repeatable and removable.*

### III. Fixed Stack

The stack is fixed unless this constitution is amended.

- **III.1** The frontend MUST be React with strict TypeScript, Vite, TanStack Router,
  and TanStack Query, built as a static single-page app (SPA) and hosted on S3 behind
  CloudFront using Origin Access Control (OAC).
- **III.2** The backend MUST be Node.js with strict TypeScript and Hono, deployed to
  AWS Lambda behind an API Gateway HTTP API or a Lambda Function URL. Handlers MUST be
  stateless.
- **III.3** The primary datastore MUST be DynamoDB (on-demand), and authentication
  MUST use Cognito.
- **III.4** CI/CD MUST use GitHub Actions with OIDC federation to AWS. Long-lived
  access keys MUST NOT be used anywhere.
- **III.5** A new framework, database, or managed service MUST NOT be added without a
  constitution amendment or an Architecture Decision Record (ADR) approved by the
  owner.

Note: OAC lets CloudFront sign its requests so the S3 bucket can stay private. With
OIDC federation, each CI job exchanges a GitHub-issued identity token for short-lived
AWS credentials, so no AWS key is stored in GitHub.

*Rationale: a fixed stack keeps practice focused on operating the service.*

### IV. DynamoDB: Access Patterns First

- **IV.1** Every feature spec MUST list its access patterns (who reads or writes what,
  how often, and with what filters and sort order) BEFORE any table or index design.
  Patterns MUST be written in user and data terms, per VIII.1.
- **IV.2** A single-table design SHOULD be preferred only when it stays
  understandable; otherwise a small number of tables SHOULD be used.
- **IV.3** The plan MUST document the key schema and every global secondary index
  (GSI).
- **IV.4** GSIs SHOULD use multi-attribute keys where they remove synthetic key
  concatenation.
- **IV.5** Request paths MUST NOT use `Scan`, including a PartiQL statement that
  results in a table or index scan.
- **IV.6** PartiQL MUST be limited to admin and debug tooling. It has no joins or
  aggregates.
- **IV.7** A need for joins, ad-hoc reporting, or relational integrity MUST stop the
  design and be raised with the owner. The recorded escape hatch is Aurora DSQL or
  Postgres, adopted only through an ADR approved under III.5. I.3 also applies.

Note: DynamoDB tables are designed around known queries. A GSI is an alternate key for
querying the same data. A multi-attribute GSI key can use up to four attributes for the
partition key and four for the sort key, replacing joined strings such as
`TENANT#42#2026`. This applies to GSIs, not to a table's primary key. PartiQL is a
SQL-like query syntax.

*Rationale: keys are hard to change later, so known queries must drive the design.*

### V. Practiced Scalability and Resilience

- **V.1** Handlers MUST be stateless, and writes MUST be idempotent, using
  idempotency keys.
- **V.2** Logs MUST be structured JSON with correlation IDs.
- **V.3** The API MUST have X-Ray or equivalent tracing enabled.
- **V.4** Each user-facing flow MUST have at least one alarm.
- **V.5** Each feature plan MUST state its expected scaling limits and failure modes
  (including Lambda concurrency, DynamoDB throttling, and cold starts) and how each is
  handled.

Note: an idempotent write has the same effect when retried; the client sends a key that
the server records to detect repeats. A correlation ID links the log lines for one
request. A cold start is the extra delay while Lambda prepares a new execution
environment. API Gateway HTTP APIs do not support API Gateway's X-Ray tracing, so with
an HTTP API, V.3 needs Lambda tracing or an equivalent.

*Rationale: scaling and recovery are skills this project exists to practice.*

### VI. Security by Default

- **VI.1** Each function MUST have its own least-privilege IAM permissions. Wildcard
  actions or resources MUST NOT be used without an inline justification.
- **VI.2** Secrets MUST be stored in SSM Parameter Store or Secrets Manager. They MUST
  NOT appear in the repository, env files, or logs.
- **VI.3** All S3 buckets MUST be private, with public access only through CloudFront.
  All traffic MUST use HTTPS only.
- **VI.4** All input MUST be validated at the API boundary with a schema (for example,
  Zod).
- **VI.5** Authorization MUST be checked server-side on every protected route.

Note: Secrets Manager charges for each stored secret and for API calls; Parameter Store
standard parameters have no storage charge. Include the choice in I.1.

*Rationale: security is far cheaper to build in than to retrofit.*

### VII. Testing and Quality Gates

- **VII.1** Logic MUST have unit tests (Vitest).
- **VII.2** Data access MUST have integration tests against DynamoDB Local or a dev
  stack.
- **VII.3** The API schema MUST have contract tests.
- **VII.4** At least the critical user journey MUST have a Playwright test.
- **VII.5** A task MUST NOT be marked done until the tests for what it changed pass and the
  cost note is updated. The full set (all tests, lint, typecheck, `tofu validate`, and
  `tofu plan`) is proven by the pull request's required check, which MUST pass before the
  merge. A check that it runs SHOULD NOT be repeated by hand.
- **VII.6** Every pull request MUST be given a merge marker, or none, with a reason,
  by the author. A change that cannot alter what runs on dev or what the tests prove
  (specs, records, documentation, issue text) SHOULD get `[skip ci]`, which releases
  nothing. Any other change SHOULD get `[fast ci]`, which skips the repeat of the checks
  and the browser tests on `main`, because the pull request already ran them; the plan,
  the approval, the apply, and the smoke test still happen. A change that is
  large, or whose risk the pull request's checks do not cover, SHOULD get neither, so that
  the full release runs. The reason is stated in the pull request description.
- **VII.7** The marker MUST be in the title of the squash commit that reaches `main`
  (the pull request title, or the edit of it when merging), because the release
  reads only that title for `[fast ci]`. `[skip ci]` MUST NOT be put in any commit
  message on the branch: it would skip the pull request's own checks, and the required
  check would never report, so the pull request could not be merged. The author
  states the chosen marker in the pull request description, for whoever merges to apply.
- **VII.8** Only the owner and the `senior-engineer` agent merge. The agent MUST merge only
  at a commit on which the required check passed. A high-risk pull request MUST also have one
  review by that agent first; any other needs no review. High-risk means that it changes:
  - `infra/` or `.github/workflows/`;
  - sign-in, roles, or permission checks;
  - code that deletes, restores, or migrates stored data, or a table's keys;
  - a script that changes AWS;
  - an existing test or check, by removing or loosening it.

  Fixes that the review asked for need no second review, unless they add a new high-risk
  change. The agent MUST NOT merge one that waits for the owner's approval of
  anything, or that changes this constitution or the agents' instructions. When a merge
  leaves work that only the owner can do, the agent MUST tell them each step.

Note: a contract test checks that requests and responses match the agreed API schema.
DynamoDB Local runs on your machine but does not reproduce all AWS behavior, including
IAM permissions and throttling. A "clean" plan completes without errors and shows only
intended changes.

*Rationale: "done" must be something that can be checked.*

### VIII. Spec-Driven Workflow

- **VIII.1** Specs MUST describe WHAT and WHY in user terms. Technology choices MUST
  be in plans. The cost, access-pattern, and quality rules above still apply.
- **VIII.2** Work MUST be delivered in thin vertical slices. Each spec MUST deliver
  something deployable and demonstrable end to end (frontend, API, data,
  infrastructure, and CI), starting with a walking skeleton.
- **VIII.3** Every task list MUST include infrastructure, test, observability, and
  cost-check tasks for the slice, not only application code.
- **VIII.4** Choices SHOULD be boring and well documented.
- **VIII.5** Non-obvious decisions MUST be recorded as ADRs in `docs/adr/`.
- **VIII.6** When requirements are ambiguous, agents MUST ask the owner (the clarify
  step) and MUST NOT guess.
- **VIII.7** Agents MUST briefly explain each non-obvious modern convention when they
  introduce it.
- **VIII.8** `README.md` documents SHOULD be concise: they give readers what they need
  to get oriented and link to detailed documents instead of repeating them.

Note: a walking skeleton is the smallest working version that connects every layer and
deploys through the real pipeline. An ADR is a short record of a decision, its context,
and its consequences.

*Rationale: small complete slices expose integration and deployment problems early.*

### IX. Technical Constraints and Plan Contents

These apply to all plans in this repository.

- **IX.1** The repository MUST be a monorepo using npm or pnpm workspaces, with
  `apps/web` (React and Vite), `apps/api` (Hono on Lambda), `packages/shared` (Zod
  schemas and shared types), and `infra/` (OpenTofu, laid out per II.2).
- **IX.2** The API MUST use JSON over HTTPS and be schema-first: its Zod schemas MUST
  be defined in `packages/shared` before the code that implements them.
- **IX.3** The API and web app MUST use the schemas and types from `packages/shared`
  for API data and MUST NOT redefine them.
- **IX.4** Lambda code MUST be built with esbuild, with one function per route group,
  on ARM64 (Graviton), with minimal memory and short timeouts. Each plan MUST state
  each function's memory and timeout and why those values are the lowest that suit its
  performance targets.
- **IX.5** Local development MUST use the Vite dev server, Hono running on Node, and
  DynamoDB Local.
- **IX.6** The project's environments are `dev` and `prod`. They MUST have separate
  state and separate AWS resources and MUST use the same modules. A feature deploys to
  `prod` only if its spec includes `prod`. Account-level bootstrap resources, such as
  the budget (I.4), may be shared.
- **IX.7** Every plan MUST contain these sections:
  1. Access patterns
  2. Data model (keys, GSIs)
  3. API contract
  4. Infra changes (OpenTofu modules touched)
  5. IAM changes
  6. Observability
  7. Cost impact
  8. Scaling limits and failure modes
  9. Test strategy
  10. Rollback

  A section that does not apply MUST remain, say "None", and give the reason.

Note: a monorepo keeps several packages in one repository, and workspaces let them
depend on each other locally. Schema-first means the data shapes are agreed before the
code; Zod checks them while the program runs and derives the TypeScript types. esbuild
is a fast tool that bundles code for deployment. A route group is a set of related API
routes. ARM64 (Graviton) is the AWS-designed processor option for Lambda; any native
dependency must support it.

*Rationale: shared conventions keep plans comparable and the web and API in step.*

## Governance

- **Precedence**: this constitution outranks other project documents.
- **Amendments**: each amendment MUST be deliberate and MUST state the change, the
  reason, and the version bump. It takes effect only with the owner's approval.
- **Versioning**: versions follow MAJOR.MINOR.PATCH. MAJOR removes or redefines a
  principle or governance rule incompatibly. MINOR adds a principle or section or
  materially expands guidance. PATCH clarifies wording without changing meaning.
- **Compliance review**: every plan MUST be checked against this constitution once, by its
  author. For a pull request, the required check and any review under VII.8 are enough. A
  known conflict MUST be resolved, by changing the work or amending this
  document, before merge. An ADR alone does not waive a rule unless that rule
  provides for it.

**Version**: 4.0.0 | **Ratified**: 2026-11-28 | **Last Amended**: 2026-12-23
