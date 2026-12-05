# Verification Record: Walking Skeleton

Checks, measurements, and owner confirmations. **Never record private values here** (emails,
account IDs, role ARNs, credentials, tokens).

## Final checks (2026-12-04, T112-T114, parts of T069 and T076)

Read-only, apart from the browser tests, which write and remove test notes on dev.

### Full check run (T114)

| Check | Result |
|-------|--------|
| `npm run check` | Passed |
| `npm test` | 716 passed |
| `npm run test:integration` | 40 passed |
| `npm run build`, `npm run infra:check` | Passed |
| `npm run test:e2e` against dev | 2 passed (landing, and the notes journey), after installing Playwright's headless browser on this computer |
| Dev and bootstrap plans, no lock, from this branch's working copy | No changes in either |

After the `no-store` fix, later the same day: `check`, `build`, `infra:check`, 721 tests,
and 40 integration tests passed. The dev plan then showed 1 change, the `notes` function
code, and nothing added or destroyed. The browser tests were not rerun: dev does not have
the fix until the release.

### Security review (T112)

| Area | Result |
|------|--------|
| Function roles | `notes`, `pre-signup`, `probe`, and the scheduler each carry the dev boundary, have no attached managed policy, and are limited to named resources. Only X-Ray uses `"*"` |
| Wildcard comments (VI.1) | Four wildcard actions lacked a comment beside them (two bootstrap grants, two HTTPS-only denials). Comments added |
| Buckets | Web and state: all four public access blocks, not public, plain HTTP denied, encrypted; anonymous reads refused |
| Pages and API | HSTS, `nosniff`, `no-referrer`, `DENY` framing, and a Content Security Policy limited to the site and sign-in. All three note routes need a token with the `openid` scope; throttle 20, burst 40 |
| Sign-in | Code flow only, plus refresh; no client secret; token revocation and hidden user existence on; users can write only `email`, and no scope lets a token change it |
| Functions | No public function URL |
| Dev logs since the rebuild | 406 events, also after the browser tests: no token, `Authorization` value, the word "password", email address, or test note text. Passwords themselves were not read, so not searched for |
| Parameters and state | Two `SecureString` entries; state holds no value and no test address |
| Repository and history (34 commits) | No account ID, state bucket name, subject prefix, personal address in files or messages, key, or token. ARNs in history use a made-up account number. No state, plan, `.tfvars`, or local file is tracked |
| Pull requests and run logs since 2026-12-03 (11 attempts) | No private value |
| GitHub | `main` rules active with no bypass; `dev` needs a reviewer, `main` only, no administrator bypass; read-only default token; approval for all external contributors; no artifacts or caches |
| Dependencies | `npm audit` without development packages: none |

Open findings, except where marked:

1. Secret scanning and push protection are off. Both are free for public repositories.
2. `cross-spawn` 7.0.6, used by `eslint` only, has critical advisories (command injection on
   Windows). A fixed version is available.
3. **Fixed in code on 2026-12-04, not yet released**: API responses set no
   `Cache-Control`. The application now sends `no-store` on every response (tests failed
   first: 32). Gateway refusals do not pass through the application and carry no note data.
4. Six author or committer fields in early commits hold a personal address (already known).
5. GitHub allows any action and does not require pinning; a test requires pinned commits.

### Plan roles and test users (part of T069)

- IAM policy simulator, both plan roles, `kms:Decrypt`: the two dev test-user entries are
  not denied (AWS's own key then allows them); another dev entry, a prod test-user entry,
  and a request naming no parameter are explicitly denied. CI previews and release plans
  have run with the entries present.
- The page checker on the rebuilt dev: `auth-pages` 142 runs with no failure; all 8 alarms
  OK at about 20:36 UTC.

### Delivery (part of T076)

- All 12 release runs were from `main`, and each commit belongs to a merged pull request
  (#1-#4, #7-#13); 11 started by a merge and 1 by hand.
- Fork rule, by review. GitHub's documentation says a fork's pull request gets no secrets
  and has write permissions lowered to read
  ([events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request),
  [permissions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions)).
  It does not name `id-token` in that rule, nor say which copy of a workflow file runs. In
  this repository: the preview is skipped for forks and `gate` then fails; the role
  identifiers are secrets; and every external contributor's run needs the owner's approval.
- **Remaining risk**: a fork could edit a workflow, so read workflow changes before
  approving a fork's run. Not tested with a real fork.

## Constitution 2.0.0 and removed requirements (2026-12-04)

The owner approved removing V.6 ("Critical flows MUST be load-tested with k6 before the
feature is done") because load testing is not needed: version 1.4.0 to 2.0.0, a major
change since a rule was removed. Removed with it: tasks T107 to T109, success criterion
SC-004, check V10, the load and cold start checks, and the `test:load` command.

## Task notes

Tasks that are finished but cannot be marked done yet ("awaiting plan", "awaiting
implementation", or another stated reason).

| Task | Status | What remains |
|------|--------|--------------|

## First teardown and rebuild of dev (2026-12-04, T103-T105)

Times are UTC, from the state bucket. The owner ran both commands.

| Step | Result |
|------|--------|
| Teardown | Planned 18:54:52, applying 18:55:14, state empty 18:58:42. The owner's own start time was not recorded |
| Read-only inventory afterwards, about 19:04 (T104) | Passed: nothing of dev left in us-east-2, and no log group or alarm in us-east-1; no CloudFront distribution, function, access control, or custom header policy |
| Kept, as documented | Budget, state bucket with bootstrap state and saved plans, GitHub sign-in provider, 3 CI roles, their policies, the permissions boundary |
| Rebuild | Planned 19:09:54, applying 19:10:09, applied 19:13:29; the web app was then published |
| Read-only checks after the rebuild, about 19:27 | Home page 200, HTTP 301, API without a token 401, new settings file, all 8 alarms OK, alarm subscription confirmed |

- The tag search still listed the old user pool for a while; asking for the pool directly
  answered that it does not exist.

After the rebuild (T105). The owner reported that the rebuild and tests worked.

| Time | What the records show |
|------|-----------------------|
| 19:31 to 19:34 | Three accounts signed up and confirmed; each then listed notes |
| 19:55:18 | Both test user entries stored with `npm run test-users` |
| 19:57:48 | A release started by hand passed, including both browser journeys: notes persisted across a refresh and a new sign-in, stayed private, and were deleted |

- **SC-007**: counted from the teardown plan at 18:54:52, the release tests passed after
  about 63 minutes. That includes the inventory and writing the `test-users` command
  during the run, which was not yet merged.
- The owner reports that a phone call of about 30 minutes fell inside that time and that
  the run was not pushed for speed. Without the call it is about 33 minutes. On
  2026-12-04 the owner accepted SC-007 as passed.
- No note was saved by hand between the rebuild and the release tests, so persistence
  rests on the browser journeys, and SC-001 was not timed.
- The alarm subscription was confirmed. The `landing` alarm fired twice in the first 7
  minutes (19:13:54 and 19:16:54) and cleared by 19:20:54. Every checker result seen in
  that time passed, so this was missing data while the checker started.

## Teardown and rebuild commands (2026-12-04, T097-T101)

| Check | Result |
|-------|--------|
| Command tests before the code | 83 of 84 failed, as expected |
| The same tests against the first code | Caught a fault: resources in the module named `data` were not counted. Fixed, with a test for lookups |
| `npm run check`, `npm test` | Passed; 680 tests |
| `npm run test:integration`, `npm run build`, `npm run infra:check` | Passed |
| Read-only destroy plan of dev, saved nowhere | 55 to destroy, 0 to add or change. Deletion protection is off and the web bucket empties itself |
| Dev inventory, us-east-2 | Tagged resources and four declared log groups; no other log group. No log group in us-east-1 |

- No change to `infra/` was needed for T100.
- **Not proven**: neither command has been run. Only the owner may run them (T103, T105),
  so the 60-minute target (SC-007) is unmeasured.
- The tag inventory cannot be read in us-east-1 (an AWS organization rule refuses it). The
  operations guide lists CloudFront and IAM by their own commands.

## Landing page released (2026-12-04, T094)

The release of pull request #11 added the `landing` alarm and changed 3 functions, with
nothing destroyed. Its data guard, smoke test, and both browser journeys passed on dev,
including the landing journey.

As expected for missing data, the `landing` alarm went to ALARM 2 minutes after it was
created, before the checker had reported, and returned to OK 9 minutes later. Both checks
then passed on each run seen.

## Landing page (2026-12-04, T089-T094)

| Check | Result |
|-------|--------|
| Landing page and probe tests before the code | 24 of 26 failed, as expected |
| `npm run check`, `npm test` | Passed; 595 tests |
| `npm run test:integration`, `npm run build`, `npm run infra:check` | Passed |
| Dev sign-up page opened directly with the app's settings, nothing typed or sent | Loaded at `/signup` with email and password fields |
| Both browser journeys in headless Edge against a fake site | Passed with both sign-in page shapes. The landing journey failed when the fake had no sign-up page. No credentials in the output |
| Read-only dev plan | 1 to add (`landing` alarm), 1 to change (`probe` code and its `SITE_URL` setting), 0 to destroy. The data guard passed it |
| Alarms and metrics in that plan | 8 alarms using 10 alarm metrics, reading 6 custom metric series |

- "Sign up" opens the sign-up page directly. AWS documents that it takes the same settings
  as the sign-in address.
- **Not proven until release**: a real sign-up that starts there and returns signed in
  (T096), the `landing` check and alarm, and the landing journey on dev (T094).
- The `landing` alarm counts missing data as failure, so it can send one email just
  after it is first created.

## Delete released (2026-12-04, T086)

The release of pull request #10 applied 3 additions and 3 changes with nothing destroyed.
Its data guard, smoke test, and end-to-end tests passed, including the extended journey
with deletion on dev. Delete in two tabs and SC-003 remain for the owner (T088).

## Delete a note (2026-12-03, T078-T087)

| Check | Result |
|-------|--------|
| Delete tests before the code (API contract, metric, web, storage) | Failed, as expected: 24 of 26 in the first run, and the storage tests in the integration run |
| `npm run check`, `npm test` | Passed; 569 tests |
| `npm run test:integration` | Passed; 40 tests |
| `npm run build`, `npm run infra:check` | Passed |
| Read-only dev plan | 3 to add (delete route, its invoke permission, `note-delete-failures` alarm), 1 to change (`notes` function code), 0 to destroy. The data guard passed it |
| The extended journey in headless Edge against a fake site | Passed with both sign-in page shapes. Failed when the fake let one user delete the other's note, and when it showed it. No credentials in the output |

- A second invoke permission lets the API call `notes` for `/api/notes/*`.
- **Not proven until release**: delete on AWS, the new alarm, and the extended journey on
  dev (T086, T088).

## Read-only checks on dev (2026-12-03, T071, T077, parts of T069)

| Check | Result |
|-------|--------|
| Dev state searched for test-user values, without printing any | Both entries hold only the placeholder in state |
| Alarms | Six exist, using 8 alarm metrics; all OK |
| Log groups | Four in us-east-2, 14-day retention, under 50 KB in total; none in us-east-1 |
| Requests, 2026-12-01 to 2026-12-03 | API 28 (4xx 5, 5xx 0); `notes` 23 calls, no errors; `pre-signup` 5 calls, 2 errors, matching 2 refusals; `probe` 327 runs, no errors |
| State bucket, including saved plans and old versions | Under 5 MB |
| Budget | Credits excluded; month-to-date spend well under USD 0.01. Billing data is delayed |

## Release guard (2026-12-03, T072-T074)

| Check | Result |
|-------|--------|
| Guard tests before the code | 25 of 29 failed. The other 4 expect a failure, which a missing file also gives |
| Release workflow tests before the change | 7 failed, as expected |
| After | All pass |
| The guard against the JSON of a real OpenTofu 1.13.10 plan (a throwaway local configuration, no AWS) | Read it and passed it |

- **Not proven until used**: the guard step in GitHub, a start by hand, the owner-only
  condition, the stale-plan message, and the summary. No real plan has tried to replace the
  user pool or a table.
- The override is described in ADR 0016 (accepted by the owner on 2026-12-04).
- **Later on 2026-12-03**: in the release of pull request #9, the guard step, the
  end-to-end tests, and the summary step passed. The override, the owner-only condition,
  and the stale-plan message are still unused.

## Delivery and public repository audit (2026-12-03, T075)

Read-only: the workflow files, GitHub settings through its API, all 24 run attempts' logs,
and the repository with its history.

| Item | Finding |
|------|---------|
| `pr.yml`, `checks.yml`, `release.yml` against "Delivery pipeline" | Match, with the data guard added by T074. Load tests do not exist yet |
| Rule set on `main` | **Found disabled.** Its rules (pull request, `gate`, no deletion or force push, no bypass) are right but not enforced. The owner set it to Active again; confirmed through the API on 2026-12-03 |
| `dev` environment | One required reviewer, administrator bypass off, `main` only, self-review prevention off: as documented |
| Actions settings | Read-only default token, workflows cannot approve pull requests, approval for all external contributors. All actions are allowed and pinning is not required by settings; a test requires pinned commits |
| Forks and `pull_request_target` | Fork pull requests get no AWS job; `pull_request_target` is not used |
| Artifacts and caches | None stored |
| Secret scanning and push protection | Off. Both are available to public repositories; turning them on is recommended |
| Logs: account ID, state bucket name, role ARNs, subject prefix identifiers, tokens, access key IDs | None found. Every masking command shown in debug logs had its value hidden |
| Logs: resource names | The site address and user pool ID appear. Accepted: names in plan output are assumed public |
| Logs: personal values | A personal value from early commit metadata is printed by one debug log. Reported to the owner |
| Repository files and history | No account ID, role ARN, state bucket name, state, plan, or `.tfvars` file. Only example addresses in file contents. Local settings and private notes are ignored |

- Debug logging was on for 7 attempts. The setup guide now says to leave it off.
- The search covers known values and common shapes. It cannot show that the test users'
  passwords never appeared, since they were not read.

## First User Story 1 release (2026-12-02, T067)

| Check | Result |
|-------|--------|
| First release (pull request #7) | Failed part way through the apply: the deploy role lacked `apigateway:TagResource` for the API stage |
| Preview of the fix (pull request #8) | Failed: the plan role lacked `cognito-idp:ListUserPoolClients`, needed once the user pool existed. The role could change only after the fix was on `main`, and the owner merged the pull request manually |
| Bootstrap permission change | Applied by the owner |
| Release of pull request #8, attempt 6 | Passed: apply, web publish, smoke test, and end-to-end tests |
| The end-to-end journey on deployed dev, with Cognito's real sign-in pages | Passed (1 test). This completes T067 |
| That attempt's public log, with debug logging on, searched for the account ID, state bucket name, role ARNs, tokens, access key IDs, and personal email addresses | None found |

- This shows that the deploy role can read the two test-user entries, and that sign-in works
  with the browser test on a GitHub runner. It does not show that the probe reaches the
  sign-in pages (V5), or anything else listed for T069 and T070.

## End-to-end tests (T067, T068, 2026-12-01)

| Check | Result |
|-------|--------|
| ADR 0015 | Accepted by the owner |
| New setup and release tests before the code | 26 failed, as expected. One more, which forbids recording options in the release steps, passed before there was a test step. All 27 pass now |
| `npm run check` and `npm test` | Passed; 513 tests. The 35 DynamoDB Local tests were not rerun: no code they cover changed |
| The unchanged journey in headless Edge, against a fake site, fake sign-in pages, and a fake Parameter Store on one computer, with made-up users | Passed with a sign-in page asking for both fields together, and with one asking for the address first |
| The same, with one user's notes shown to the other | Failed at "the second user does not see the first note" |
| The same, with a wrong password, and with a password field that cannot be typed in | Failed with a message that did not hold the password |
| The same, with an entry still holding the placeholder | Stopped before opening a browser, naming the setup guide |
| Test addresses and passwords in the output of those runs | None outside the commands that tell GitHub to hide them. No failure files were kept |
| Release role permission (code review) | `ci-deploy` may already read the entries, and the decryption denial applies only to the plan roles. No bootstrap change |
| `playwright install --dry-run --only-shell chromium` | Downloads the headless browser build |

- **Not proven until release**: that the journey works on Cognito's real pages. AWS does not
  document their fields. The tests expect a field named `username`, a password field, and
  submission with the Enter key (`tests/e2e/sign-in.ts`). AWS also states that it does not
  support automated access to these pages. If T069 shows the tests cannot sign in reliably,
  ask before changing how they work.
- Also not proven: reading the entries with the deploy role, GitHub hiding the values, and
  the Linux browser on GitHub's runner.
- To rerun the tests after creating the users, use "Re-run all jobs" (T069). Rerunning only
  the failed job would apply the saved plan again, which fails.
- The test users' sign-in details are stored as JSON with `email` and `password`
  (docs/setup.md "Test users").
- `@aws-sdk/client-ssm` is added for development only, at the other AWS packages' version.
- `npm audit` reports a critical advisory for `cross-spawn` 7.0.6, which `eslint` already
  used before this change. It is used only in development; the audit without development
  packages found nothing. Not changed here.

## User Story 1 shared rules and tests (T044–T049, 2026-11-30)

| Check | Result |
|-------|--------|
| Text rule tests before the schemas | All 50 tests in the file failed. After T044, the 41 rule tests passed; the 9 cursor tests still failed |
| `npm run check` and `npm run build` | Passed |
| All four test groups, including DynamoDB Local | 241 passed, 108 failed |
| Why they fail | All 108 report a missing module that a later task creates; no other cause, and no test file failed to load |

- **The failing tests have not run against any implementation**, so some may need
  correcting when the code is written. A correction must not weaken the rule being tested.
- **Interfaces the tests fix**: the app and storage in `apps/api/tests/support/notes-app.ts`
  (T051, T053); the cursor module (T053); `createNotesStore` (T051);
  `createPreSignUpHandler` (T057); and `NotesPage` with its sign-in interface in
  `apps/web/tests/notes.test.tsx` (T060, T061).
- `npm test` and `npm run test:integration` fail until those tasks are done, so a pull
  request from this branch cannot pass `gate` before then.
- Decisions made while writing the tests:
  [ADR 0013](../../docs/adr/0013-notes-rules-from-tests.md) (accepted by the owner).
- AWS guidance came from the installed `aws-auth` skill. The AWS documentation tools were
  unavailable.

## Sign-in, API, and monitoring infrastructure (T062–T066, T050, 2026-11-30)

| Check | Result |
|-------|--------|
| ADR 0014 permission change live (read-only) | Pull request #4 merged; the `ci-no-decrypt` policy has the two-entry exception |
| Probe tests (T064) before the code | All 19 failed; all pass now |
| New smoke test checks before the code | All 9 failed; all pass now |
| All four test groups, `npm run check`, `npm run build` | 521 passed (486 without DynamoDB Local, 35 with it); checks and build passed. All three bundles are built |
| `npm run infra:check` | Passed. Trivy exceptions added only for log groups without a customer-managed key (monthly charge) |
| Read-only dev plan, no lock, with the owner's sign-in | **39 to add, 2 to change** (distribution and security headers), 0 to destroy or replace. Not applied; the saved plan was deleted |
| Secret values in that plan (first part of V8) | Both test-user entries had no value, including the write-only one. The placeholder appears only in the copy of the source code |
| Roles in that plan | All four have the dev permissions boundary |
| New smoke test lines, run in bash against a fake site | Passed for a healthy site; failed for an API answering 403 and for a bad `config.json` |
| Account Lambda concurrency (read-only) | 400, so reserving 20 for `notes` fits |

- The plan does not show the finished policy texts, because they name resources that do
  not exist yet. They were reviewed in the code.
- **Not proven until release** (a plan cannot show these): that the CI roles may create
  these resources, especially the Cognito actions limited by tag; that AWS accepts the
  `sign-in-failures` and `sign-up-errors` calculations; that Cognito publishes
  `SignInSuccesses` for managed login (V6); that managed login works with refresh as the
  only API flow (ADR 0015); and that the alarms fire.
- **Risk for V5**: AWS states that it does not support automated access to the managed
  login pages. The probe requests the sign-in and forgot-password pages and fails on any
  status but 200 or on Cognito's error page. Whether those pages show a broken setup this
  way is unknown. If V5 fails, follow its fallback and ask first.
- A stopped probe is silent until the `landing` alarm exists (User Story 4).
- `sign-up-errors` compares two metrics in 5-minute periods. A refusal recorded just
  across a period boundary could raise a false alarm.
- AWS facts came from public developer guide pages (Lambda triggers: 5 seconds, may be
  retried; Cognito and HTTP API metrics; app client flows; alarm billing), and compute
  guidance from the installed `aws-serverless` skill. The AWS documentation tools were
  unavailable.

## Web sign-in and notes page (T060–T061, 2026-11-30)

| Check | Result |
|-------|--------|
| Web sign-in and notes tests before the code, including 4 added first | All 45 failed |
| All four test groups after | 493 passed, none failed (458 without DynamoDB Local, 35 with it). This also completes T049 and T058 |
| `npm run check` and `npm run build` | Passed. The web script is about 149 KB compressed |
| Production build in headless Edge, with the CloudFront Content Security Policy and every request faked | Sign-in, adding a note with a line break, emoji and markup, reload, two refreshes, and sign-out worked. No policy violations; the only console errors were the two faked 401 answers. Nothing was left in `localStorage`, or in `sessionStorage` after sign-out |

- Tests added beyond T049 and T058: a refresh that returns no new refresh token (AWS
  documents that one is sent only with rotation), one callback handled twice, sign-out
  during a refresh, notes leaving the screen at sign-out, React strict mode, and no
  repeated refresh under the app's own query retry settings.
- **Not proven**: real Cognito and CloudFront. The Edge check used a stand-in for
  Cognito. At T070, check sign-in, refresh, and sign-out, and that revoking works from the
  browser: AWS documents cross-origin calls for the token address but says nothing about
  the revoke address, and does not list the `token_type_hint` field the library sends. If
  revoking failed, the app would still sign out here, but a copied refresh token would
  keep working until it expired.
- A refused or interrupted save is sent again, with the same key, when the user presses
  **Add**. The page does not retry by itself.
- **Known limit**: when sign-in expires during a save, the typed text stays on screen, but
  **Sign in again** leaves the page, which loses it. The contract does not require keeping
  it across sign-in.
- The Cognito endpoint behavior came from the AWS developer guide pages for the token,
  revoke, and logout endpoints. The AWS documentation tools were unavailable.
- The home page now links to `/notes`. The landing page (User Story 4) replaces it.

## Approved emails and sign-up check (T056–T059, 2026-11-30)

| Check | Result |
|-------|--------|
| Approved-email tests (T056) before the code | All 16 failed on the missing module |
| Email command and web sign-in tests (T058) before the code | 45 of 46 command tests and 17 of 19 web tests failed. The 3 others describe behavior that already held |
| Web sign-in tests against a throwaway implementation, in a copy of the web app | 19 of 19 passed, so T060 has a target that can be met. The copy was deleted |
| All four test groups after | 447 passed, 41 failed: 17 need T060 and 24 need T061. No other cause |
| `npm run check` and `npm run build` | Passed. `pre-signup.zip` is now built (about 163 KB) |
| Built sign-up bundle run like Lambda, against DynamoDB Local | A listed address in other letter case was allowed; after removal it was refused and counted. No address in the log lines |
| `npm run emails -- list dev` without a terminal | Refused before opening any table |
| AWS SDK with the `aws login` profile (read-only `DescribeTable`) | Sign-in and Region worked; the table does not exist yet |

- **Not run**: `npm run emails` against AWS. It is the owner's command, and the table does
  not exist yet.
- **Not proven**: the pre sign-up function with real Cognito, including how its refusal
  message looks (V7). The function has not run on Lambda; T062 must set
  `APPROVED_EMAILS_TABLE_NAME` and `ENVIRONMENT`.
- The email command also requires `AWS_PROFILE`, so it never uses a default AWS sign-in by
  accident.
- `@aws-sdk/lib-dynamodb`, already used by the API, is now also listed at the root for the
  command. No new package was installed.

## Sign-in checks, notes API, and local server (T052–T055, 2026-11-30)

| Check | Result |
|-------|--------|
| Sign-in tests (T052) before the code | All 44 failed on missing modules |
| Local server safety tests before the server | All 14 failed |
| All four test groups after | 369 passed, 38 failed: 14 need T057 and 24 need T061. No other cause |
| T045 and T046 tests, written earlier | Passed unchanged on the first run |
| `npm run check` and `npm run build` | Passed. `notes.zip` is now built (about 269 KB) and holds no local-only code |
| Built bundle run like Lambda, against DynamoDB Local with made-up credentials | No claims: 401 even with an identity header. With claims: created a note (201) and listed it (200) |
| `npm run dev` | The API listened only on `127.0.0.1`; the web app loaded; `/api/notes` returned 401 directly and through the Vite proxy; stopping the processes freed both ports. Stopping with Ctrl+C was **not tested** |

- **Not proven**: that API Gateway sends claims in the shape the tests use, and sign-in with
  a real Cognito token. The dev user pool does not exist yet. The Lambda entry has not run
  on Lambda; T063 must set `NOTES_TABLE_NAME` and `ENVIRONMENT`.
- **Local sign-in settings**: `AUTH_ISSUER` and `AUTH_CLIENT_ID` environment variables.
  Without them the local server refuses every request. The signing keys are fetched on
  each local request.
- **New package**: `@hono/aws-lambda` 1.0.2, published 2026-11-22 from the Hono repository,
  with no dependencies or install scripts. It meets ADR 0009's 7-day rule. `npm` added only
  this package and reported no known vulnerabilities.
- The Vite proxy now targets `127.0.0.1`, where the API listens.

## Tables and note storage (T050 part, T051, 2026-11-30)

| Check | Result |
|-------|--------|
| DynamoDB Local tests (T047) | 19 of 19 passed on the first run, and in 10 repeat runs |
| `npm run check`, `npm run build`, `npm run infra:check` | Passed |
| Other tests | 241 passed, 89 failed, all on modules that later tasks create |
| `modules/data` | No root uses it yet, so `infra:check` does not validate it. A one-off copy passed `tofu validate` and 2 offline `tofu test` runs (keys, TTL attribute, billing mode, no GSI, deletion protection on unless turned off). **Never planned against AWS** |
| Trivy exceptions | With them removed, the module raised only AWS-0024 (point-in-time recovery) and AWS-0025 (customer-managed key), twice each |

- Not covered by tests: the "transaction already in progress" answer, and a clash of two
  new note IDs. DynamoDB Local does not reproduce permissions or throttling.
- AWS guidance came from the installed `aws-database` skill. The AWS documentation tools
  were unavailable.

### V8: encrypted test-user entries (predicted to fail; not observed in AWS)

- OpenTofu can create the entry without keeping its value in state, using the write-only
  `value_wo` argument.
- But the pinned AWS provider 6.73.0 reads every parameter **with decryption**, including
  write-only ones
  ([`resourceParameterRead`](https://github.com/hashicorp/terraform-provider-aws/blob/v6.73.0/internal/service/ssm/parameter.go)).
- AWS states that decrypting a `SecureString` needs `kms:Decrypt`
  ([docs](https://docs.aws.amazon.com/systems-manager/latest/userguide/secure-string-parameter-kms-encryption.html)).
  Both CI plan roles are explicitly denied it.
- So once the entries exist, every pull request preview and release plan is expected to
  fail. The first plan, before they exist, would not show this.
- research.md says: create test credentials another way and raise it. Raised, and **the
  owner chose to let the plan roles decrypt only the two test-user entries**
  ([ADR 0014](../../docs/adr/0014-plan-roles-decrypt-test-user-entries.md)).

| Check of that choice (2026-11-30) | Result |
|-------|--------|
| New bootstrap test | Failed before the change; 11 of 11 infrastructure tests passed after |
| IAM policy simulator, with made-up account numbers | With a stand-in Allow, the new Deny let the two test-user entries through and refused another dev entry, a prod test-user entry, and a request naming no parameter |
| Read-only bootstrap plan, no lock | 0 to add, 1 to change (`ci-no-decrypt`), 0 to destroy. **Not applied** |
| One-off copy of `modules/data` | `validate` and 3 offline tests passed, including both entry names, `SecureString`, and the write-only value |

- The simulator does not show how KMS treats the real request, or that the `aws/ssm` key
  allows it without an IAM Allow. Only a plan made after the entries exist can show that.

## Foundation code checks (T013–T021, 2026-11-28, Node 24.22.3)

| Check | Result |
|-------|--------|
| Tests written first | Logger, app base, and web tests failed on the missing module before the code was written |
| `npm run check` | Format, lint, and typecheck passed |
| `npm test` | 69 passed, 19 failed (only the two T018 groups for later tasks) |
| `npm run build` | Passed; all three Lambda functions skipped because they do not exist yet |
| Zip format | A zip from `createZip` opened with PowerShell `Expand-Archive` and Python `zipfile` (permissions `0644`) |
| Real dependencies | A temporary bundle with the app base and AWS SDK loaded in Node and answered a Lambda-shaped request with 401 and the gateway request ID. Not run on Lambda |
| Dev server | Served the pages and source modules. `/api` returned 502 with no local API. Not viewed in a real browser |

## Notes for later tasks

- **Web settings (decided by the owner, 2026-11-28)**: releases publish `config.json` only
  once the sign-in outputs exist, and the smoke check for it starts in T066. The schema
  stays as it was. T034, T036, T066, the web contract, the plan, ADR 0010, and the T018
  publishing tests were updated.
- The owner chose to keep the in-repo logger instead of a logging library.
- T056, T063, and T065: keep Lambda's text log format, or the metric lines may not be read.
- T054 (done): Hono marks `hono/aws-lambda` as deprecated, so `@hono/aws-lambda` 1.0.2 was
  added (see "Sign-in checks, notes API, and local server").
- T027: check whether Zod tries dynamic code evaluation, which a strict Content Security
  Policy would block and report. If so, configure it not to.
- `apps/api/src/lib/index.ts`, the Setup placeholder, was removed.
- T033: `infra/bootstrap` declares no backend. After the first apply, the script must add
  an S3 backend in a Git-ignored `*_override.tf` file (key `bootstrap/terraform.tfstate`,
  `use_lockfile`), then migrate. It must also pass `TF_VAR_alert_email` and
  `TF_VAR_github_subject_prefix` without writing them to tracked files.
- T076: verify with a test, or further documentation, that a fork pull request cannot get
  an OIDC token (see "Scripts and pipeline").
- T062: adding a random domain suffix adds the `random` provider to the environments, so
  their lock files must be updated.
- T030 and V3 ordering: the trust rules are applied at T040, but real token subjects are
  first observed at T042. Make the subject prefix an input to `infra/bootstrap`, and have
  the owner read `sub_claim_prefix` for the repository before T040 instead of guessing it.
  Check the full pull request and environment subjects at T042; a correction is a bootstrap
  change.
- T035: do not rely on GitHub to withhold tokens from fork pull requests. Skip the AWS
  steps for forks in the workflow, and confirm the behavior from documentation then.

## First release and CI permission fix (2026-11-29, V1)

- Pull request #1's checks and previews passed on the second run, after the secrets were
  added. Searches of that preview log, the release plan log, and the release apply log
  found no account ID, alert email, or state bucket name. The pull request was merged
  while `main` was unprotected.
- **The first release failed.** 9 of 12 `dev` resources were created and are recorded in
  state. The CloudFront function, distribution, and web bucket policy were not. AWS denied
  `cloudfront:TagResource` on the function, which the provider needs to apply tags.
- **Audit**: every Allow in the live CI policies and boundary was compared with AWS's
  [service authorization reference](https://servicereference.us-east-1.amazonaws.com/v1/service-list.json)
  (256 action grants). Faults: `cloudfront:CreateFunction` and
  `cloudfront:CreateDistribution` take no resource but were limited to one (the second
  would likely have failed next), and two schedule tag grants apply only to schedule
  groups. Two flags on the boundary's log rule were false positives of the audit script,
  confirmed with the IAM policy simulator.
- **Fix**: the create actions use `"*"` with required dev tags; function tagging is allowed
  on `hs-ssom-dev-*`; the schedule tag grants are removed. Two new tests failed before the
  fix. A read-only bootstrap plan showed 0 to add, 3 to change, 0 to destroy.
- The simulator allowed the new rules with dev tags and refused prod tags and another
  function's name. **It does not prove that CloudFront supplies those tags to the check**,
  and neither the audit nor the tests can find a permission that is missing altogether.
  Only a release can.
- The audit was a one-off script, not part of `npm run infra:check`. User Story 1 adds
  more resource types, so expect to repeat it.

## First deployment checks (T025–T030, T043, 2026-11-30)

The agent used read-only commands. Plans ran without a state lock.

- **Bootstrap change**: pull request #2 previewed 0 to add, 3 to change, 0 to destroy for
  `infra/bootstrap` and 3 to add for `dev`. It was merged on 2026-11-30 (UTC). The first
  release run for it was cancelled during checks. The permission policies were then
  confirmed updated in AWS, and the rerun, approved by the owner, added 3 resources with 0
  changes and 0 destroyed. So CloudFront accepted the tag-conditioned create grants.

| Plan | Result |
|------|--------|
| `infra/bootstrap` | No changes |
| `dev`, from an exact copy of the committed files (LF line endings) | No changes |
| `dev`, from the Windows working copy, before the fix below | 1 change to the CloudFront function. **Line endings only**: the deployed code equals the local file with LF endings, and the Windows checkout had CRLF |
| `dev`, from the Windows working copy, after the fix | No changes |
| `prod` | Succeeded: 12 to add. **Never applied** |

- **Line endings, fixed**: `.gitattributes` now checks out `infra/` with LF endings on
  every computer, so a Windows plan or rebuild uses the same bytes as CI. A new test failed
  before the fix and passes after it (193 of 193 tests passed). An existing checkout picks
  up the rule only when its `infra/` files are checked out again.
- `npm run infra:check` runs the format, validate, bootstrap test, tflint, and Trivy
  checks. The "Cost impact" section of the plan still covers these resources.
- **T030**: the roles exist and match the code. Whether they hold every permission later
  stories need is **not proven**; only their releases can show it.
- **T043, passed**: the home page and a deep link returned 200 over HTTPS; HTTP returned
  301 to HTTPS. The home page had HSTS, `nosniff`, `Referrer-Policy: no-referrer`, and a
  Content Security Policy limited to the site itself with `frame-ancestors 'none'`. The
  Cognito addresses are not in it yet. The web bucket has all four public access blocks, its
  policy status is not public, and an anonymous direct read of the home page returned 403.
  The bucket holds the home page and one script, and no `config.json`, as expected before
  sign-in exists. The deep link was checked on 2026-11-29 (US time) after the release.
- **Alarm email**: AWS reports 1 confirmed and 0 pending subscriptions.
- **Budget**: USD 1 monthly, credits and refunds excluded, with actual and forecast alerts
  at 100 percent. The bootstrap code makes every other resource depend on it. The owner
  confirmed the creation order and the recipient (below).
- **Leftover local state files**: deleted. The ignored backend override remains.
- **Release log**: the successful rerun had debug logging on. A search found no account ID
  or state bucket identifier. The only matches for the owner's address pattern were commit
  author lines, which repeat what is already in public commit history. New commits from the
  owner's computer are now set to use a GitHub no-reply address.

### GitHub settings (read through the API)

| Setting | Result |
|---------|--------|
| Repository visibility | Public |
| `dev` environment | `main` only, one required reviewer, self-review allowed, administrator bypass off |
| Release approval | Both release runs that reached `dev` show the owner's approval |
| Secrets | Five repository secrets and one `dev` environment secret, with the expected names. Values cannot be read |
| Workflows | Read-only by default; cannot approve pull requests; all external contributors need approval |
| Branch protection | **Active** (checked after the owner enabled it): a rule set for `main` requires a pull request (0 approvals) and `gate`, blocks deletion and force pushes, and has no bypass. It was disabled at the earlier checks that day |
| Secret scanning and push protection | Disabled (not required by the plan) |

- **V3**: the trust rules match exact subjects, and AWS sign-in succeeded for a pull request
  job, a `main` job, and a `dev` environment job. The subject strings themselves were not
  read from a token.

### Owner confirmations (2026-11-30)

- **T039**: the owner created the public repository and pushed the first commit.
- **T040**: the owner protected the `dev` environment before the first-time AWS setup; the
  setup created the budget first; AWS allowed all the setup resources; and the budget alert
  recipient is correct.
- **T042**: the owner opened and merged the pull requests, approved the release, and
  confirmed the alert email. The `dev` preview on pull request #3 then showed no changes.
  The token subjects (V3) are shown by the successful sign-ins described above.
- **T041**: the owner first reported enabling the `main` rule set while the API still showed
  it disabled. The owner then reported making it active, and the API confirmed that its
  rules apply to `main`. The `dev` environment protections, which the owner confirmed were
  set before the first-time setup (T040), and the secrets match the settings table above.

## Scripts and pipeline (T033–T037, 2026-11-29)

| Check | Result |
|-------|--------|
| Windows final run | `npm run check`, 192 of 192 tests, `npm run infra:check`, and `npm run build` passed. `npm test` has no expected failures left, so T018 is done |
| Linux (`node:24.22.3-bookworm-slim` container, copy of the project) | `npm ci`, `npm run check`, 192 of 192 tests, and `npm run build` passed |
| Bootstrap script | 48 tests with stand-in commands. Six weakened versions of the script (CI allowed, ignored-file check, merged-commit check, protected deletes, apply confirmation, plan file removal) were each caught. Run without a terminal, it refused. **Never run against AWS** |
| Publishing | Tests use a stand-in for the AWS CLI. **Never run against AWS** |
| Workflows | 26 rule tests pass, and `actionlint` 1.7.12 reported nothing. **Never run on GitHub** |
| Workflow tests can fail | **Not verified.** A step that temporarily weakened the real workflow files, to see whether the tests notice, was blocked by the permission system and not retried |
| `DynamoDB Local`, tofu, tflint, and Trivy steps in CI | Not run on a GitHub runner |

- **Fork pull requests** (T035): GitHub's docs state that secrets are not passed to
  workflows from forks, and that write permissions become read-only for fork pull requests
  unless a "send write tokens" setting is on
  ([events](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows),
  [workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)).
  The pages read **do not name `id-token`** in that rule, and do not say which copy of a
  workflow file a fork pull request runs. The workflow skips AWS steps for forks and the
  role identifiers are secrets, but a changed workflow could remove the condition. So the
  protection against forks rests on GitHub withholding the token. **Not verified; T076
  must check it.** The `ci-pr-plan` trust subject cannot tell forks apart.
- **Environment defaults**: GitHub lets administrators bypass environment protections by
  default. The setup guide turns this off. The pages read do not say what happens when a
  workflow names a missing environment, so the guide creates it first.
- Action commits were checked to contain an `action.yml` with the inputs used. Their code
  was not reviewed. The Trivy checksum comes from the release's own checksum file.

## Infrastructure code checks (T025–T032, 2026-11-29)

| Check | Result |
|-------|--------|
| `npm run infra:check` | Passed: format, `init -backend=false` with read-only lock files, validate (bootstrap, dev, prod), bootstrap tests, tflint, Trivy |
| Bootstrap `tofu test` | 9 of 9 passed. Every run uses `command = plan` with stand-in providers, so nothing contacts AWS |
| Tests can fail | Six deliberately weakened versions were each caught: wildcard trust match, a write action for the pull request role, role creation without the boundary, table item read for a plan role, a service-wide wildcard, and removal of the role-switch denial |
| Policy sizes (limit 6,144) | Largest is `ci-dev-read`, 4,202, measured with stand-in names |
| Trivy | With all exceptions removed, 8 findings. Each of the 8 remaining exceptions is needed: removing any one fails the scan. Unneeded exceptions were deleted |
| tflint | Caught a planted unused variable |
| Content Security Policy | The built web bundle ran in a simulated browser (jsdom) with code creation blocked: 0 attempts. With the setting removed: 1. **Not checked in a real browser with the real header** |

- **Found in review and fixed**: CI could have created a dev role trusting a CI role and
  assumed it, escaping the stored-data denial. All CI roles are now denied `sts:AssumeRole`.
- **Found and fixed**: tasks created the CI roles (T040) before the GitHub `dev` environment
  was protected (T041). T040 now requires the protection first, as the operations contract
  already did.
- **Unproven until real runs (V1)**: whether AWS supports the tag conditions used for
  CloudFront and Cognito, whether the listed actions are complete, and whether the AWS
  project's own policies allow them. Expect permission corrections, which are bootstrap
  changes.
- **Residual limits**: see [ADR 0011](../../docs/adr/0011-infrastructure-foundations.md).
- IAM guidance came from the installed `aws-iam` skill. The AWS documentation tools were
  unavailable.

## OpenTofu and `aws login` (T022, V2 documentation step, 2026-11-29)

| Part | Finding | Basis |
|------|---------|-------|
| S3 state backend | Supported from OpenTofu 1.12; installed 1.13.10 | **Stated** in the [S3 backend docs](https://opentofu.org/docs/language/settings/backends/s3/) and the [1.12 changelog](https://github.com/opentofu/opentofu/blob/v1.12/CHANGELOG.md) |
| AWS provider 6.73.0 | Expected to work | **Inferred.** Its [`go.mod`](https://github.com/hashicorp/terraform-provider-aws/blob/v6.73.0/go.mod) uses AWS SDK for Go `config` 1.33.10, and the SDK changelog added login credentials to the default chain in `config` 1.32.0. The provider docs read do not mention it, and a search of its release notes found no mention |

- The backend docs require no credential settings in the backend configuration and no other
  credentials in the environment. On this machine, no `AWS_*` environment variable was set
  and there was no shared credentials file. The `hs-ssom` profile has `login_session` and
  `region` settings.
- Select the profile with `AWS_PROFILE`, not in the configuration, so CI can use its own
  role credentials.
- AWS docs: the CLI refreshes credentials for up to 12 hours or the role's session limit;
  then run `aws login` again
  ([sign-in docs](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html)).
- **Fallback if the provider fails**: the same AWS page describes a second profile whose
  `credential_process` runs `aws configure export-credentials --profile <name> --format process`.
  It still uses temporary credentials, with no access keys (III.4).
- The AWS documentation tools required by `CLAUDE.md` were unavailable, so official web
  pages were used.
- The test configuration for T024 passed `tofu init` and `tofu validate` when prepared.
- **T024, 2026-11-29**: the owner confirmed that the test passed with the `aws login`
  sign-in, using AWS provider 6.73.0. The fallback was not needed. The output was not
  reviewed or recorded here.
- The S3 backend cannot be tested until the state bucket exists (T040).

## GitHub token subjects (T023, V3 documentation step, 2026-11-29)

From GitHub's [OIDC reference](https://docs.github.com/en/actions/reference/security/oidc).
"Subject" (`sub`) is the part of a job's identity token that says where the job runs.

| Job | Default subject, previous format |
|-----|----------------------------------|
| Pull request, no environment | `repo:OWNER/REPO:pull_request` |
| Branch, no environment, not a pull request event | `repo:OWNER/REPO:ref:refs/heads/BRANCH` |
| References an environment | `repo:OWNER/REPO:environment:NAME` |

- Repositories created after 2026-07-15 use an **immutable** default with ID numbers:
  `repo:OWNER@OWNER-ID/REPO@REPO-ID:ref:refs/heads/BRANCH`. Older ones keep the previous
  format unless they opt in, are renamed, or are transferred.
- The page shows the immutable form only for a branch. `…:pull_request` and
  `…:environment:NAME` after the same `repo:` prefix are **an inference**.
- `GET /repos/{owner}/{repo}/actions/oidc/customization/sub` returns
  `use_immutable_subject` and `sub_claim_prefix`
  ([REST docs](https://docs.github.com/en/rest/actions/oidc)). The pages read do not name an
  endpoint for the ID numbers.
- For AWS, GitHub's guide uses audience `sts.amazonaws.com` with the official action and
  conditions on `aud` and `sub`
  ([guide](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws)).
  Its example uses a wildcard; the plan requires exact subjects.
- The pages read do **not** state whether fork pull requests can get a token.
- Whether this project's repository uses the immutable format has **not** been checked.

## Installed tools (T003)

The owner confirmed T003 complete on 2026-11-28. Versions checked that day:

| Tool | Version |
|------|---------|
| Node.js | 24.22.3 (npm 11.19.1) |
| OpenTofu | 1.13.10 |
| tflint | 0.66.0 |
| Trivy | 0.76.2 (download signature or checksum not verified in this record) |
| k6 | 2.4.0 |
| Docker | Engine 29.9.3 (Linux), Compose v5.7.1 |

## Local database check (T012, 2026-11-28)

| Check | Result |
|-------|--------|
| `docker compose ps` | `dynamodb` running the pinned `3.3.2` image, published on `127.0.0.1:8000` only |
| `node scripts/local-tables.ts` | Reported both tables ready and exited 0, including on a repeat run |
| `hs-ssom-local-notes` | Active; keys `userId` (partition) and `sk` (sort); no GSI |
| `hs-ssom-local-approved-emails` | Active; key `email` (partition); no GSI |
| Plain HTTP request | HTTP 400 `MissingAuthenticationToken`, expected for an unsigned request |
| `npm run check` and `npm test` | Passed; 12 of 12 tests |

Not covered: integration tests (none exist yet).

## Initial setup checks (2026-11-28, Node 24.22.3, npm 11.19.1)

| Check | Result |
|-------|--------|
| `npm install --before=2026-11-22` | 239 packages added, 0 known vulnerabilities reported; lockfile entries resolve to `registry.npmjs.org` |
| `npm run check` | Format, lint, and typecheck passed |
| `npm test` | 12 of 12 passed (`scripts/tests/local-tables.test.ts`, which failed before the code existed) |
| `npm run test:integration` | Exit 0 with **no tests yet** |
| Web build | Passed |
| Tool coverage | Temporary tests were found in all four test groups; planted type errors in four projects and planted lint and format errors were caught; temporary files removed |
| Ignore rules | Sample state, variable, env, build, and local settings paths are ignored; both lock files are not |
| `scripts/local-tables.ts` | Refused an AWS endpoint |
| Dev server and `/api` proxy | Not run; no local API exists yet |

Notes:

- Node 24.22.3 was installed automatically by the machine's Node version manager when it
  read `.nvmrc`. The default outside the project remained 22.23.3.
- npm reports that the `esbuild` install script is not approved. It was left unapproved;
  `esbuild --version` works.
- The test scripts use `--passWithNoTests` while test groups are empty. Remove it once every
  group has tests, so a broken file pattern cannot pass silently.
- Scripts such as `npm run build` and `npm run infra:check` point to files that later tasks
  create, so they fail until then.

## Repository setup (T039)

Completed; see "Owner confirmations". Earlier state:

- 2026-11-29: the owner reported making the GitHub repository public. The visibility was not
  checked independently.
- On that date only `main`, at the first commit (README only), was on GitHub. The project
  code on `001-walking-skeleton` had not been pushed.
- No workflow files existed yet, so no CI ran. Branch protection and release approval are
  set up in T041.

## Open items

- A custom domain on CloudFront would need a certificate in us-east-1. `CLAUDE.md` does not
  list certificates among its us-east-1 exceptions. This does not affect the walking
  skeleton, which has no custom domain.

## Pre-commit review (T038, 2026-11-28)

Searched the files to be committed (the generated lockfile's matches excluded) for email
addresses, 12-digit account IDs, AWS ARNs, access key, token, and private key shapes,
assigned secrets, local user paths, the owner's name, and live AWS or sign-in addresses.
The only match was a made-up address in a test. This pattern search does not prove that no
private value exists. State and plan files: none among the files to be committed.

At the owner's request, the AWS account's plan type, credit balance, expiry date, and
concurrency quota are not recorded in this repository. The owner keeps them in a local
file that Git ignores.

The temporary Sync Impact Report comment was removed from the constitution.

## Tool and package versions (V11)

Looked up on 2026-11-28 from the npm registry, GitHub releases, nodejs.org, Docker Hub, and
the OpenTofu registry. Rules ([ADR 0009](../../docs/adr/0009-version-pinning.md)):

- **Developer tools**: the newest stable release, with no minimum age.
- **npm packages, providers, images, and GitHub Actions**: the newest stable release at
  least 7 days old, so published on or before 2026-11-21.

### Tools to install (T003)

| Tool | Version | Notes |
|------|---------|-------|
| Node.js | 24.22.3 (security release, 2026-11-10) | Same major version as Lambda `nodejs24.x` |
| OpenTofu | 1.13.10 (2026-11-23) | Its release notes list a security fix for a server crash (`GO-2026-6859`) |
| tflint | 0.66.0 (2026-11-08) | |
| Trivy | 0.76.2 (2026-11-05) | Read the warning below first |
| k6 | 2.4.0 (2026-11-12) | |
| Container runtime | Latest stable Docker-compatible runtime | Needed for DynamoDB Local |

**Re-evaluated 2026-11-28** after removing the waiting period for tools: each version above
other than the runtime was the latest stable release found (for Node.js, the latest in major
version 24). The GitHub security advisory lists for OpenTofu, tflint, Trivy, and k6 showed
no 2026 advisory whose affected range includes the version listed. This check did not cover
vulnerabilities in the libraries inside those tools, or Node.js advisories.

**Trivy warning**: advisory `GHSA-69fq-xp46-6x23` reports a supply-chain compromise in
March 2026. It lists the 0.69.4 program, `trivy-action` before 0.35.0, and `setup-trivy`
before 0.2.6 as affected (it also describes compromised 0.69.5 and 0.69.6 container
images). 0.76.2 is not listed. Verify the download's signature or checksum from the
official release. In CI, prefer running a verified, exact Trivy binary over using
`trivy-action`.

### Container image

| Image | Tag and digest |
|-------|----------------|
| `amazon/dynamodb-local` | `3.3.2@sha256:6ada631ec7aa5fc83446855eb17233e3dad184fec47477e8140c6c569cfe0c86` |

### OpenTofu providers

All three were listed as available in the OpenTofu registry.

| Provider | Version |
|----------|---------|
| `hashicorp/aws` | 6.73.0 |
| `hashicorp/random` | 3.9.1 |
| `hashicorp/archive` | 2.8.1 |

### GitHub Actions (pin to the commit)

| Action | Version | Commit |
|--------|---------|--------|
| `actions/checkout` | v7.0.1 | `3d3c42e5aac5ba805825da76410c181273ba90b1` |
| `actions/setup-node` | v7.1.0 | `949feb2413d6458794dcd2491c4babbbce0c15c1` |
| `actions/upload-artifact` | v7.0.2 | `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| `aws-actions/configure-aws-credentials` | v6.3.0 | `e1253824e5c10ff9df46874f81ed3ec929e19cfd` |
| `opentofu/setup-opentofu` | v2.0.2 | `a1320f892987e89d278cc92dc5adc984fb93aca4` |
| `terraform-linters/setup-tflint` | v6.3.2 | `6ffdbaa3be476b3431f7275c26966ef32ff60337` |
| `grafana/setup-k6-action` | v1.3.0 | `c47136d33d365efbeb9ae7266908b5dcf98cdece` |

These commit IDs come from each repository's release tag. Their contents have not been
reviewed.

### npm packages

Exact versions are in the `package.json` files, and the full dependency tree is in
`package-lock.json`. TypeScript is held at 6.0.3, not 7.x, because `typescript-eslint`
8.73.0 supports only versions below 6.1.

## Close (2026-12-05)

The owner closed the remaining owner tasks (T069, T070, T076, T088, T096, T102, T110, T111,
T115), stating that each had been done in full or in part and that a full reconciliation was
not needed. Which parts were done was not recorded. A task marked done here is therefore not
evidence that a check passed: only results recorded elsewhere in this file are.

## Implementation checks (V1–V12)

Descriptions and fallbacks are in [research.md](research.md#to-verify-during-implementation).

| # | Check | Result | Date |
|---|-------|--------|------|
| V1 | AWS project policies allow the budget, OIDC provider, and CI roles | **Passed**: all exist and the bootstrap plan shows no changes | 2026-11-30 |
| V2 | OpenTofu works with `aws login` credentials | **Passed**: AWS provider (owner-confirmed, T024) and S3 state backend (plans read the stored state) | 2026-11-30 |
| V3 | GitHub token subject formats | **Passed**: all three kinds of job signed in under exact trust rules | 2026-11-30 |
| V4 | Branch protection and environment rules work | **Passed**: releases waited for the owner's approval; the `main` rules are in effect. A direct push, force push, or deletion of `main` was not attempted | 2026-11-30 |
| V5 | Probe can reach the sign-in pages | **Passed**: 315 probe runs in 26 hours reported no failure; alarm `auth-pages` OK | 2026-12-03 |
| V6 | Cognito metrics appear for managed login | **Passed**: `SignInSuccesses` appears with the user pool and app client dimensions that the alarm uses | 2026-12-03 |
| V7 | Sign-up refusal message is acceptable | Not verified. Closed by the owner without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |
| V8 | Secret values stay out of state; plan roles decrypt only the two test-user entries (ADR 0014) | **Passed**: no value in state; CI plans run with the entries present; a policy simulation of both plan roles denies every other decryption ([record](#final-checks-2026-12-04-t112-t114-parts-of-t069-and-t076)) | 2026-12-04 |
| V9 | Prices in us-east-2 | **Checked**: the estimate holds ([figures](#cost-checks)) | 2026-12-04 |
| V10 | Whether 128 MB meets the speed targets | Removed by the owner with load testing. 128 MB was not tried | 2026-12-04 |
| V11 | Current versions looked up and pinned | Looked up (above). npm packages pinned; provider and CI pins come with those files | 2026-11-28 |
| V12 | Password reset looks the same for known and unknown addresses | Not verified. Closed by the owner without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |

## Success criteria

| ID | Result | Date |
|----|--------|------|
| SC-001 | Closed by the owner without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |
| SC-002 | Closed by the owner without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |
| SC-003 | Closed by the owner without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |
| SC-004 | Removed by the owner. Never measured | 2026-12-04 |
| SC-005 | Closed by the owner without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |
| SC-006 | Releases traced to merged pull requests ([record](#final-checks-2026-12-04-t112-t114-parts-of-t069-and-t076)). Owner checks (T076) closed without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |
| SC-007 | **Passed, accepted by the owner**: about 63 minutes elapsed from teardown to the release tests that showed notes persisting again, including a phone call of about 30 minutes; about 33 without it. Rebuilt in 19, test users signed up by 39 (T105) | 2026-12-04 |
| SC-008 | Closed by the owner without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |
| SC-009 | **Passed**: other resources depend on the budget (code), thresholds checked, and the owner confirmed the creation order and recipient | 2026-11-30 |
| SC-010 | Closed by the owner without a recorded result ([close](#close-2026-12-05)) | 2026-12-05 |

## Memory and timeout measurements

Read from dev's function logs on 2026-12-04, all since that day's rebuild. A small sample,
with no load and no 128 MB trial.

| Function (memory) | Runs | Median | Slowest | Cold starts | Slowest with a cold start | Peak memory |
|-------------------|------|--------|---------|-------------|---------------------------|-------------|
| `notes` (256 MB) | 29 | 36 ms | 1,307 ms | 3 | 1,685 ms | 118 MB |
| `pre-signup` (256 MB) | 3 | 65 ms | 405 ms | 1 | 595 ms | 92 MB |
| `probe` (128 MB) | 15 | 922 ms | 3,708 ms | 3 | 3,814 ms | 114 MB |

## Alarm tests

Only the `landing` alarm was forced and recorded
([spec 002](../002-custom-domain/verification.md#alert-test-2026-12-05-t036-read-only)). No
record exists for the other seven.

## Cost checks

### Prices (V9, T106, 2026-12-04)

From AWS's public price list files for us-east-2, published 2026-11-19 to 2026-11-29
(CloudFront 2026-10-19), and these pricing pages read the same day:
[Budgets](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/),
[CloudFront](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/),
[API Gateway](https://aws.amazon.com/api-gateway/pricing/),
[Parameter Store](https://aws.amazon.com/systems-manager/pricing/), and
[Cognito](https://aws.amazon.com/cognito/pricing/).

- The unit prices and allowances are in the plan's "Cost impact" table. The totals did not
  change: under USD 0.10 idle and under USD 0.20 at light load, before credits.
- Kept by teardown: the budget is free without actions, IAM roles and policies and the
  GitHub sign-in provider have no charge, and the state bucket costs well under USD 0.05.
- **Not settled**: whether the free HTTP API calls apply to credit-based plans (the estimate
  assumes they do not), and whether Cognito's built-in email is billed (the Cognito page
  says SES pricing applies; at USD 0.10 per 1,000 it would be under USD 0.01).
- A price list is not a bill. SC-008 (T115) checks what was actually charged.
