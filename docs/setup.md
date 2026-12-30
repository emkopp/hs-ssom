# Setup Guide (owner)

How to set up GitHub and AWS for the first time, and how to change the basic AWS setup
later. Only the owner runs these steps. Commands are for PowerShell, from the project
folder.

**Public repository:** code, pull requests, and workflow logs are visible to anyone. Never
put an email address, account ID, role identifier, or bucket name in a file, commit
message, or pull request.

## Before you start

- Node.js 24, OpenTofu 1.13.10, Git, the AWS CLI, and the GitHub CLI
  (`winget install GitHub.cli`)
- Your `hs-ssom` AWS sign-in, which already passed the OpenTofu test (T024)
- Your work committed. Run `npm ci`, `npm run build`, `npm run check`, `npm test`, and
  `npm run infra:check`; all must pass. The build comes first: the infrastructure tests use
  the function bundles that it makes.

## First-time setup order

Do the steps in this order. **Step 1 must come before step 3.** The AWS deploy role
trusts any GitHub job that names the `dev` environment, so the environment's protections
are what stop an unapproved release.

### 1. Protect the GitHub `dev` environment

In the repository, open **Settings → Environments → New environment** and name it `dev`.

| Setting | Value |
|---------|-------|
| **Required reviewers** | On, with yourself |
| Preventing self-review | **Off**, or you cannot approve your own releases (GitHub's docs describe the option but do not give its exact label) |
| **Allow administrators to bypass configured protection rules** | **Off.** GitHub turns this on by default, which would let the approval be skipped |
| **Deployment branches and tags** | **Selected branches and tags**, with one branch rule: `main` |

Save, then reopen the page and check all four.

### 2. Limit what workflows can do

Under **Settings → Actions → General** (labels may differ slightly):

- **Workflow permissions:** read repository contents only. Do not let workflows create or
  approve pull requests.
- **Fork pull request workflows:** require approval for **all external contributors**.
- If you see **Send write tokens to workflows from pull requests**, leave it off.

### 3. Create the basic AWS setup

First read how GitHub identifies this repository's jobs. Do not guess it:

```powershell
gh auth login
gh api "repos/{owner}/{repo}/actions/oidc/customization/sub"
```

`gh` fills in `{owner}` and `{repo}` itself. Copy the value of `sub_claim_prefix`; it
starts with `repo:`. **Stop and ask for help** if it is missing, or if `use_default` is
`false` (the subject format has been customized).

Then run, replacing the placeholder:

```powershell
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
$env:TF_VAR_alert_email = Read-Host 'Alert email'
$env:TF_VAR_github_subject_prefix = '<sub_claim_prefix>'
npm run infra:bootstrap -- first-time
```

The script asks you to confirm step 1, shows a plan, and applies only that plan after you
type `apply`.

**Read the plan before typing `apply`.** Expect only new resources: one budget, one state
bucket and its settings, one GitHub identity (OIDC) provider, a permissions boundary,
three `hs-ssom-ci-*` roles, and their policies and attachments. Nothing is changed or
destroyed.

| If | Do |
|----|----|
| It fails part way | **Keep** the `terraform.tfstate*` files in `infra/bootstrap`. They record what was created. Fix the cause and run the same command again |
| AWS refuses an action or resource | Stop. This is check V1: the AWS project's own rules may block it |
| It says the OIDC provider already exists | Stop and ask for help. Do not delete it |
| Moving the state fails | Keep the local state files and ask for help before rerunning |

When it finishes:

1. Run `tofu -chdir=infra/bootstrap state list`. The budget must be listed.
2. In the AWS Billing console (view only), check the budget: USD 5 a month, credits
   excluded, alerts for actual and forecast cost, sent to your address.
3. Save the state bucket name somewhere private, such as `aws-account.local.md`.
4. Delete the leftover `terraform.tfstate*` files in `infra/bootstrap`. They contain
   private values.

The budget is created before everything else because every other resource depends on it.

### 4. Add GitHub secrets

Show the three role identifiers (in your terminal only):

```powershell
tofu -chdir=infra/bootstrap output -json ci_role_arns
```

Under **Settings → Secrets and variables → Actions**, add these **repository secrets**:

| Secret | Value |
|--------|-------|
| `AWS_ROLE_PR_PLAN` | The `ci-pr-plan` role identifier |
| `AWS_ROLE_MAIN_PLAN` | The `ci-main-plan` role identifier |
| `AWS_ROLE_PR_PLAN_ID` | The `ci-pr-plan` role's unique ID, set as shown below |
| `AWS_ROLE_MAIN_PLAN_ID` | The `ci-main-plan` role's unique ID, set as shown below |
| `TF_STATE_BUCKET` | The state bucket name |
| `ALERT_EMAIL` | Your alert email |
| `OIDC_SUBJECT_PREFIX` | The same `sub_claim_prefix` value as in step 3 |

Under **Settings → Environments → dev → Environment secrets**, add:

| Secret | Value |
|--------|-------|
| `AWS_ROLE_DEPLOY` | The `ci-deploy` role identifier |
| `AWS_ROLE_DEPLOY_ID` | The `ci-deploy` role's unique ID, set as shown below |

The deploy role goes **only** in the environment, so only an approved job can read it.

**The unique IDs.** Each role also has a unique ID, which starts with `AROA`. The sign-in step
of a workflow prints it, and GitHub masks it only if the job uses a secret that holds exactly
that text. This keeps identifiers out of the public log. These commands read each ID from AWS
and pass it straight to GitHub. They show no ID:

```powershell
aws login --profile hs-ssom
gh secret set AWS_ROLE_PR_PLAN_ID --body (aws iam get-role --role-name hs-ssom-ci-pr-plan --query Role.RoleId --output text --profile hs-ssom)
gh secret set AWS_ROLE_MAIN_PLAN_ID --body (aws iam get-role --role-name hs-ssom-ci-main-plan --query Role.RoleId --output text --profile hs-ssom)
gh secret set AWS_ROLE_DEPLOY_ID --env dev --body (aws iam get-role --role-name hs-ssom-ci-deploy --query Role.RoleId --output text --profile hs-ssom)
```

- `gh` confirms each secret by name. If it says `flag needs an argument: --body`, AWS gave no
  ID and nothing was set: read the error above it.
- Use `--body` as written, not a pipe. PowerShell adds a line break to piped text, and
  `--body` passes only the ID.
- A workflow stops before it signs in if the secret is missing or does not look like a unique
  ID, so an ARN pasted by mistake is caught. **It cannot notice a wrong ID of the right form**,
  such as another role's, before the sign-in prints the line. Keep each role name with its
  secret.
- A role that is ever made anew has a new ID. Set its secret again before any workflow runs.

Then clear the values from your terminal:

```powershell
Remove-Item Env:TF_VAR_alert_email, Env:TF_VAR_github_subject_prefix, Env:AWS_PROFILE
```

### 5. Open the first pull request

```powershell
git push -u origin 001-walking-skeleton
gh pr create --base main --head 001-walking-skeleton
```

`gh` asks for a title and description. The workflows run: the shared checks, a preview of
`dev` (and of `infra/bootstrap`, because this pull request adds it), and `gate`.

- If the AWS sign-in step fails, compare the subject prefix with step 3. Correcting a
  trust rule is a bootstrap change; ask for help first.
- Read the preview. It should only add resources. Record what you saw for checks V3 and
  V1.

### 6. Protect `main`

Do this after the first pull request has run, so GitHub offers the `gate` check, and
**before merging**. Under **Settings → Branches**, add a rule for `main`:

- Require a pull request before merging. Set required approvals to **0**: you cannot
  approve your own pull request.
- Require status checks to pass, and select **`gate`**.
- Do not allow bypassing these settings.

### 7. Merge and release

1. Merge when `gate` passes. The `release` workflow runs checks, makes a plan, and then
   **waits for approval**. The `senior-engineer` agent may merge and approve too (constitution
   II.6, VII.8). These steps are for doing it yourself.
2. Open the run and read the **Plan dev** step. It is only a summary. If it lists anything
   besides changes to `last_modified` and `source_code_hash`, read the full saved plan first
   ([Logs are public](#logs-are-public)). Then approve the `dev` deployment.
3. The release applies that exact plan, publishes the site, and tests it over HTTPS and
   HTTP. The first one can take several minutes while CloudFront is created.
4. **Open the confirmation email from AWS and confirm the subscription**, or alarm email
   will never arrive.

The placeholder page says sign-in is not available. That is expected until User Story 1.

User Story 1 adds one more step: [set up the two test users](#test-users).

### Expected failed runs

- A release run started by a push to `main` **before steps 3 and 4 are complete** fails,
  because AWS is not set up. **Approve nothing** until setup is complete.
- The first release that includes the end-to-end tests (added in User Story 1) fails them
  until the [test users](#test-users) exist.

## Releases that replace data

A release stops at **Protect the user pool and tables** if its plan would delete or replace
the user pool, a table, the bucket of course documents, or the bucket of shared content with
people's pictures. Approve nothing; read the plan first. If losing the data is not intended, fix the
change in a new pull request.

If it is intended, open **Actions → release → Run workflow**, choose `main`, tick **Allow
deleting or replacing the user pool or a table**, run it, and approve it. All accounts,
notes, people records, courses, or documents in the replaced resource are lost, so set up the
[test users](#test-users) again if needed. The tick counts only for you and only on the
first attempt; to try again, start a new run
([ADR 0016](adr/0016-owner-override-for-releases-that-lose-data.md)).

## Fast releases

To get a change to dev sooner, put `[fast ci]` in the title when you squash and merge. The
release then skips the checks, which the pull request already ran, and the browser tests. It
saves about 2½ minutes. Which marker a change gets is decided by
[constitution VII.6 and VII.7](../.specify/memory/constitution.md); the pull request description
says which one it proposes. The plan, your approval, the guard on the user pool and tables, the
apply, and the smoke test still run. Only the title counts.

Nothing then checks that sign-in still works. To run everything, use **Actions →
release → Run workflow** on `main`, and approve it. `[skip ci]` is different: it releases
nothing.

## Logs are public

Do not tick **Enable debug logging** when re-running a workflow. Debug logs print more than
normal ones, including commit author details.

The workflows run OpenTofu only through `scripts/tofu-log.ts`, which keeps values out of the
log:

- A **plan** shows each resource's address and action, the names of the attributes that change,
  what forces a replacement, the output names, and the counts.
- An **apply** shows each address and action, and the counts.
- A **failure** shows the resource, the file and line, and the AWS error code. The rest of the
  message is withheld.

### Reading a release's saved plan

The summary leaves out every value. To see what you are about to approve, read the plan that
the run saved. A new plan made on your computer is not necessarily the same one. It is kept
for 7 days under the run's number (the last part of the run's address) and attempt number
(1, unless the run was re-run). Start on an up-to-date `main`:

```powershell
git switch main
git pull
aws login --profile hs-ssom
npm run dev:shell
```

In the shell that opens:

```powershell
tofu -chdir=infra/envs/dev init -lockfile=readonly "-backend-config=bucket=$env:TF_STATE_BUCKET"
$folder = Join-Path $env:TEMP 'hs-release'
New-Item -ItemType Directory -Force $folder | Out-Null
$key = 'plans/dev/<run number>-<attempt>/release.tar.gz'
aws s3 cp "s3://$env:TF_STATE_BUCKET/$key" "$folder\release.tar.gz"
tar -xzf "$folder\release.tar.gz" -C $folder infra/envs/dev/release.tfplan
tofu -chdir=infra/envs/dev show "$folder\infra\envs\dev\release.tfplan"
Remove-Item -Recurse -Force $folder
exit
```

The saved plan holds private values: keep it out of the repository and remove it, as above.

### Seeing a whole error message, or a pull request's plan

Run `tofu plan` for the same commit on your computer. For dev:

```powershell
aws login --profile hs-ssom
npm run dev:shell
npm run build
tofu -chdir=infra/envs/dev init -lockfile=readonly "-backend-config=bucket=$env:TF_STATE_BUCKET"
tofu -chdir=infra/envs/dev plan
exit
```

For bootstrap, [Later bootstrap changes](#later-bootstrap-changes) shows the whole plan.

Production has its own bootstrap, secrets, and releases: see the [production guide](production.md).

## Test users

After each release, a real browser signs in to dev as two test users. Set them up after the
first release that includes sign-in. That release is expected to fail at **End-to-end
tests**, after the site itself is released.

You need two email addresses that you can read. Give each user a password of at least 12
characters that you use **nowhere else**: code on a pull request from this repository can
read it ([ADR 0014](adr/0014-plan-roles-decrypt-test-user-entries.md)). Do not use your
own account.

1. For each user, open the site, choose **Sign up**, and enter the code sent by email. Give
   a name when asked. Sign out before the second one.
2. Sign in as yourself, an [administrator](operations.md#people), open `/admin`, and approve
   both as **Guest**. They may later be made students, but never administrators or support:
   the tests expect the admin API to refuse them.
3. Store their sign-in details in Parameter Store:

```powershell
$env:AWS_PROFILE = 'hs-ssom'
npm run test-users -- dev
Remove-Item Env:AWS_PROFILE
```

   It asks for the two addresses the first time and remembers them in
   `test-users.local.json`, which Git ignores. It asks for the passwords every time,
   without showing them; press Enter at the second one to reuse the first. Use the passwords
   the users signed up with.

4. In GitHub, open the failed `release` run, choose **Re-run all jobs**, and approve it.
   Do not use "Re-run failed jobs": it would try to apply a saved plan a second time, which
   fails.

To run the same tests from your computer:

```powershell
npx playwright install --only-shell chromium
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
$env:E2E_BASE_URL = '<site address>'
npm run test:e2e
Remove-Item Env:AWS_PROFILE, Env:E2E_BASE_URL
```

The tests record no traces, videos, or screenshots. Do not turn them on: they would hold
passwords and sign-in tokens. While notes are hidden the tests save nothing; once they are
shown, a run that passes removes the notes it added.

For teardown, rebuild, people, and finding a request, see the
[operations guide](operations.md).

## Sign in with Amazon

To turn on **Continue with Amazon**, follow [its own steps](amazon-sign-in.md): they register
the site with Amazon and store the secret Amazon gives.

## Later bootstrap changes

Use this for any change to `infra/bootstrap`, such as a missing CI permission.

1. Open a pull request. CI checks and previews `infra/bootstrap` without applying it.
2. Read the preview, then merge. **If a release needs the new permission, finish these
   steps before merging the change that needs it.**
3. On your computer:

```powershell
git switch main
git pull
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
$env:TF_VAR_alert_email = Read-Host 'Alert email'
$env:TF_VAR_github_subject_prefix = '<sub_claim_prefix>'
$env:TF_STATE_BUCKET = Read-Host 'State bucket name'
npm run infra:bootstrap -- update
```

4. Read the plan, then type `apply`. Stop if it changes anything you did not expect.
5. Clear the variables:

```powershell
Remove-Item Env:TF_VAR_alert_email, Env:TF_VAR_github_subject_prefix, Env:TF_STATE_BUCKET, Env:AWS_PROFILE
```

6. If the change altered what a CI role may do, or whom it trusts, run part B and then part A of
   the [separation check](production.md#the-separation-check), once production has been set up. A
   change to `infra/modules/ci-access` affects production's roles too: also run
   [`npm run infra:bootstrap -- prod`](production.md#2-apply-productions-own-setup), and do both
   parts after the last of the two applies.
7. If the change made one of the three CI roles anew (the plan replaced it, or destroyed and
   created it), set its [unique ID secret](#4-add-github-secrets) again before any workflow
   runs.

The certificate for the site's own name is also made this way; its records at the domain
company are in the [operations guide](operations.md#own-domain).

The script refuses to run if there are uncommitted or untracked changes, the commit is not
on `origin/main`, Git-ignored OpenTofu files are present in `infra/bootstrap` or
`infra/modules/ci-access`, the state
does not hold this project's budget, or the plan would delete or replace the budget or the
state storage. It asks again before applying a commit older than the latest `main`.

## Pull requests from other people

Fork pull requests get the checks but no AWS preview, and `gate` fails by design. A fork
can change the workflow files, so **never treat a passing check on a fork as proof**, and
read its changes, including `.github/`, before approving its workflows to run. To accept
such a change, review it and bring it into a branch in this repository.
