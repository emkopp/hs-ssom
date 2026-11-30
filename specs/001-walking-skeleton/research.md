# Research: Walking Skeleton

**Date**: 2026-11-28. **Spec**: [spec.md](spec.md)

Each entry gives the decision, why, and what else was considered. "Checked" means confirmed
against current documentation or a read-only AWS call during planning. Anything else is
listed under "To verify" and must not be treated as fact.

## Findings about the project (checked)

| Item | Result |
|------|--------|
| AWS account status | Checked. Details are not recorded in this repository |
| Lambda concurrency in us-east-2 | Quota checked; it allows the planned reservation of 20 for `notes` |
| Node.js Lambda runtimes | `nodejs24.x` supported, deprecation forecast April 2028 |
| Local tools | Node 22, npm 10, Git present. OpenTofu, tflint, Trivy, k6, Docker, Java, GitHub CLI not found |
| Git | No commits and no remote |

## R1. Repository and release control

- **Decision**: public GitHub repository on the Free plan (owner's choice, 2026-11-28).
- **Rationale**: GitHub's docs say required reviewers on Free, Pro, and Team plans work only
  for public repositories (checked). FR-015, FR-016, II.5, and II.6 need a human release
  step and blocking checks.
- **Alternatives**: private repository on a paid plan; private and free with weaker rules.
- **Consequences**: code, specs, and CI logs are public. See plan, "Public repository
  safeguards". Record: [ADR 0002](../../docs/adr/0002-public-repo-and-managed-login.md).

## R2. Sign-up and sign-in pages

- **Decision**: Cognito managed login (the current ready-made pages) on the Essentials plan,
  with email as the username (owner's choice).
- **Rationale**: it covers sign-up, email verification, sign-in, and password reset with
  little code, and passwords never reach our code. Managed login requires Essentials or
  Plus (checked). AWS lists 10,000 monthly active users as always free for Cognito.
- **Alternatives**: custom React pages with a hidden random username and email alias, which
  would avoid revealing existing accounts at sign-up; the older classic hosted UI.
- **Consequence**: AWS documents that `SignUp` always reports a taken username (checked). The
  spec was changed to accept this. Sign-in and reset use "prevent user existence errors".

## R3. Browser sign-in library and tokens

- **Decision**: OAuth authorization code flow with PKCE (a one-time secret that stops a
  stolen code being reused) through `oidc-client-ts`. No client secret. Tokens in
  `sessionStorage`. Access token 60 minutes, refresh token 7 days. Scopes `openid email`.
- **Rationale**: a small, focused library is safer than hand-written protocol code.
  `sessionStorage` survives a refresh (FR-006) and is cleared when the tab closes.
- **Alternatives**: AWS Amplify client libraries (larger); `localStorage` (longer exposure);
  a server-side session with cookies (more backend than a skeleton needs).
- **Risk**: script injected into the page could read tokens. Mitigations: React text
  rendering, a strict Content Security Policy, and no third-party scripts.
- **Limit**: sign-out revokes the refresh token, but an access token already copied stays
  valid until it expires, because the API checks tokens without calling Cognito.

## R4. API front door and web origin

- **Decision**: API Gateway HTTP API with a JWT authorizer (the gateway checks the signed
  sign-in token), reached through CloudFront at `/api/*` on the same address as the site.
- **Rationale**: one HTTPS origin means no cross-origin (CORS) setup. The gateway rejects
  unauthenticated calls before Lambda runs, and offers throttling.
- **Alternatives**: Lambda Function URL (token checks and throttling would be our code);
  REST API (costs more, features not needed).
- **Detail**: require the `openid` scope on routes so ID tokens are refused, and check
  `token_use = access` again in the API. The gateway's own address stays reachable but needs
  the same token.
- **SPA paths**: a CloudFront Function on the web behavior rewrites page paths to
  `index.html`. CloudFront custom error pages are not used because they would also rewrite
  API errors. Lambda@Edge is not allowed in this AWS project.

## R5. Note storage and ordering

- **Decision**: a `notes` table keyed by user and a time-ordered note ID (UUIDv7), with no
  GSI. A second `approved-emails` table.
- **Rationale**: every note access is within one user, newest first, which the table key
  answers directly. Two small tables are easier to read and let each function get access to
  only its own table, so IV.2's single-table preference is not followed here.
- **Alternatives**: single table; GSI on creation time (not needed); approved list in
  Parameter Store (a whole-list value is awkward to edit and check).
- **Reads**: strongly consistent, so a refresh right after a save shows the note (SC-002).

## R6. Safe retries

- **Decision**: the browser sends an `Idempotency-Key` (a UUID per submission). The API
  writes the note and a key record in one transaction. Key records expire after about 24
  hours. For delete, the note ID is the idempotency key and delete always succeeds.
- **Rationale**: meets V.1 and FR-012 without another service.
- **Alternatives**: a library such as AWS Lambda Powertools; client-chosen note IDs (would
  let the client control ordering).
- **Cost**: transactional writes use twice the write units. Negligible at this volume.

## R7. Enforcing the approved list

- **Decision**: a pre sign-up Lambda trigger (a function Cognito calls before creating a
  user) looks up the normalized email and refuses if it is absent.
- **Rationale**: it runs on the server for managed login and direct API calls (checked: it
  runs on self-service sign-up and on admin-created users).
- **Also**: the app client gets no scope that allows changing the email afterward.

## R8. Observability

- **Decision**: structured JSON logs from a small in-repo logger; API Gateway request ID as
  the correlation ID; Lambda active tracing (X-Ray) with no tracing SDK; 14-day log
  retention; alarms to one SNS email topic.
- **Rationale**: meets V.2 and V.3. HTTP APIs do not support gateway X-Ray tracing
  (checked), so tracing starts at Lambda. Database call timing is logged.
- **Alternatives**: OpenTelemetry or Powertools (more dependencies than needed now).
- **Gap**: traces will not show database calls as separate segments.

## R9. Alarms for flows Cognito runs

- **Findings (checked)**: Cognito publishes sign-up and sign-in success and attempt metrics.
  The table read during planning shows no password reset success metric.
- **Decision**: a small scheduled function checks the public pages every 5 minutes (run by
  EventBridge Scheduler, AWS's managed timer). Sign-in also gets a failure-ratio alarm.
  Sign-up gets an alarm on unexpected pre sign-up errors.
- **Limit**: the reset alarm shows that the reset page is unavailable. **It does not detect
  failed email delivery or a broken code step.** Those are tested by hand.
- **Alternatives**: CloudWatch Synthetics (billed per run beyond a small allowance);
  Route 53 health checks and CloudFront metric alarms (would need us-east-1 resources,
  which the AWS project rules do not allow for this purpose).

## R10. Budget

- **Decision**: a monthly USD 1 cost budget, credits and refunds excluded, with email alerts
  for actual and forecast cost over 100%.
- **Rationale**: AWS budgets include credits by default (checked), which would hide usage.
- **Note**: forecast alerts need some billing history, so only actual-cost alerts should be
  relied on at first.

## R11. State, bootstrap, and CI

- **Decision**: one `infra/bootstrap` root. Every other bootstrap resource `depends_on` the
  budget. First apply uses local state, then state moves into the new bucket. S3 native
  locking (`use_lockfile = true`), no lock table (checked: supported and preferred).
- **OpenTofu version**: 1.12 or later. The backend docs mention `aws login` credentials in
  connection with 1.12 (checked); confirm this before first setup.
- **GitHub identity**: repositories created after 2026-07-15 use token subjects that include
  owner and repository ID numbers (checked). Trust rules must match the real format.
- **Saved plans**: stored in the private state bucket, not as public CI artifacts, so the
  approved plan is the one applied.

## R12. Build and local development

- **Decision**: npm workspaces; Node 24 locally and on Lambda; esbuild bundles; Vite proxies
  `/api` to Hono on Node; DynamoDB Local in a container; local sign-in uses the dev Cognito
  pool, and the local server verifies tokens with Hono's built-in JWKS middleware.
  Automated tests use a throwaway test key pair instead of Cognito.
- **Rationale**: npm is already installed (VIII.4). No sign-in bypass exists in code that
  ships to Lambda.
- **Alternatives**: pnpm (not installed).

## To verify during implementation

| # | Check | When | If it fails |
|---|-------|------|-------------|
| V1 | The AWS project's managed policies allow creating the budget, an OIDC provider, and CI roles | First-time setup | Stop and raise it |
| V2 | OpenTofu works with `aws login` credentials | Before first setup | Find another short-lived credential method; no access keys |
| V3 | Exact GitHub token subject for pull request, main, and environment jobs | Before writing trust rules | Use the observed format |
| V4 | Branch protection and environment rules behave as expected on the public repository | CI setup | Stop and raise it |
| V5 | Managed login page addresses return success to an unattended check | After the first User Story 1 release | Check another reliable address and document the reduced coverage |
| V6 | Cognito metrics appear for managed login activity | After first deploy | Redesign the sign-in and sign-up alarms |
| V7 | The pre sign-up refusal message shown to users is acceptable | Auth module | Adjust the message |
| V8 | A write-only Parameter Store value stays out of state, and plan roles need to decrypt only the two test-user entries (changed by [ADR 0014](../../docs/adr/0014-plan-roles-decrypt-test-user-entries.md)) | Plan check when wired; state and role check after release | Create test credentials another way and raise it |
| V9 | Current prices in us-east-2 for the Cost impact table | Cost-check task | Update the estimate |
| V10 | Whether 128 MB meets the speed targets | Load test | Keep the lowest size that passes |
| V11 | Exact current versions of OpenTofu, the AWS provider, and packages; pin them | First task | None |
| V12 | Password reset looks the same for known and unknown addresses. AWS's general guidance and its `ForgotPassword` details appear to differ | After the first User Story 1 release | Stop and ask the owner to change the requirement or the design |
