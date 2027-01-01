# Production Guide (owner)

How to set production up, release it, and look after it
([spec 014](specs/014-production/spec.md)). Production is the second copy of the site, at
`https://app.hs-ssom.org`. Only the owner runs these steps. Commands are for PowerShell, from
the project folder.

**Public repository:** never put an email address, account ID, role identifier, bucket name,
assigned address, or record value in a file, commit message, or pull request. Write private
values only in a `*.local.md` file, which Git ignores.

## Before you start

- What [the setup guide](setup.md#before-you-start) lists, and dev set up and working.
- Production's pull requests up to the one that adds this guide merged, and its full dev release
  approved and green. In that run, "Release status" shows the tested bundle as kept. **Note
  that commit's full ID**: it is the version for the first release.
- The shared bootstrap applied ([later bootstrap changes](setup.md#later-bootstrap-changes)).
- Clean, current `main`:

```powershell
git switch main
git pull
npm ci --ignore-scripts
```

## Set up, in this order

Each step uses only what earlier ones made.

### 1. Make the two GitHub environments

**Settings → Environments → New environment**, twice. They must exist, with their rules, before
step 2: each AWS role trusts any job that names its environment.

| Setting | `prod-plan` | `prod` |
|---------|-------------|--------|
| Deployment branches and tags: **Selected branches and tags**, one branch rule, `main` | Yes | Yes |
| **Required reviewers** | Off | On, with **only you** |
| Preventing self-review | - | **Off**, or you cannot approve your own releases |
| **Allow administrators to bypass configured protection rules** | Off | **Off** |

Save, then reopen each and check it.

### 2. Apply production's own setup

It needs the state bucket name and the `sub_claim_prefix` from
[setup step 3](setup.md#3-create-the-basic-aws-setup), and the GitHub command signed in.

```powershell
gh auth login
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
$env:TF_STATE_BUCKET = Read-Host 'State bucket name'
$env:TF_VAR_github_subject_prefix = '<sub_claim_prefix>'
npm run infra:bootstrap -- prod
```

It reads both GitHub environments and stops unless their rules are there. It asks you to type
`bypass is off`, shows a plan, and applies only that plan after you type `prod`.

**Read the plan**, every policy and both roles' trust, against
[what you see before the first apply](specs/014-production/contracts/access.md#productions-roles).
Expect only new resources: one permissions boundary, the roles `hs-ssom-ci-prod-plan` and
`hs-ssom-ci-prod-deploy` with their policies, one certificate, and the fence around dev. It ends
with part B of the separation check, which says "production does not exist yet". That is
expected, and is not a pass.

### 3. Add the certificate's validation record

```powershell
tofu -chdir=infra/bootstrap/prod output prod_certificate_validation
```

At Squarespace, add a **CNAME** with the printed name, **without** the `.hs-ssom.org.` ending, as
the host, and the printed value as the data. Do it **within 72 hours**, and keep the record for
good: the certificate renews only while it exists. Change no other record
([own domain](operations.md#own-domain)). Then check:

```powershell
aws acm list-certificates --region us-east-1 `
  --query "CertificateSummaryList[?DomainName=='app.hs-ssom.org'].Status"
```

Wait for `ISSUED`. No release can plan before that. If the request timed out after 72 hours,
stop and ask for help: no command here requests production's certificate again
(`replace-certificate` is for dev's).

### 4. Add the secrets of the two environments

These commands read each value from AWS and pass it to GitHub. They show no identifier. The last
three ask you to paste a value, and hide it.

```powershell
gh secret set AWS_ROLE_PROD_PLAN --env prod-plan --body (aws iam get-role --role-name hs-ssom-ci-prod-plan --query Role.Arn --output text --profile hs-ssom)
gh secret set AWS_ROLE_PROD_PLAN_ID --env prod-plan --body (aws iam get-role --role-name hs-ssom-ci-prod-plan --query Role.RoleId --output text --profile hs-ssom)
gh secret set AWS_ROLE_PROD_DEPLOY --env prod --body (aws iam get-role --role-name hs-ssom-ci-prod-deploy --query Role.Arn --output text --profile hs-ssom)
gh secret set AWS_ROLE_PROD_DEPLOY_ID --env prod --body (aws iam get-role --role-name hs-ssom-ci-prod-deploy --query Role.RoleId --output text --profile hs-ssom)
gh secret set TF_STATE_BUCKET --env prod-plan
gh secret set ALERT_EMAIL --env prod-plan
gh secret set TF_STATE_BUCKET --env prod
```

| Environment | Secrets |
|-------------|---------|
| `prod-plan` | `AWS_ROLE_PROD_PLAN`, `AWS_ROLE_PROD_PLAN_ID`, `TF_STATE_BUCKET`, `ALERT_EMAIL` |
| `prod` | `AWS_ROLE_PROD_DEPLOY`, `AWS_ROLE_PROD_DEPLOY_ID`, `TF_STATE_BUCKET` |

- Each role goes **only** in its environment.
- If `gh` says `flag needs an argument: --body`, AWS gave no value and nothing was set: read the
  error above it.
- A role that is ever made anew has a new identifier and unique ID. Set both secrets again.

Then clear the terminal's values:

```powershell
Remove-Item Env:TF_STATE_BUCKET, Env:TF_VAR_github_subject_prefix, Env:AWS_PROFILE
```

Before the first release, also accept anything added to
[what cannot be ruled out](specs/014-production/contracts/access.md#what-cannot-be-ruled-out)
since you accepted it. The date there must cover every row.

### 5. Release 1

[Release](#releasing) the commit you noted under [Before you start](#before-you-start). **Approve
no dev release from the start of this step until step 6 is done.**

Expect the plan to add everything and change nothing else. The live checks run at the assigned
address, and those about `app.hs-ssom.org` are listed as "not yet". Then **confirm the alarm
email** from AWS, or no alarm will arrive.

### 6. Add the fence around production

Run [step 2's commands](#2-apply-productions-own-setup) again, then:

```powershell
Remove-Item Env:TF_STATE_BUCKET, Env:TF_VAR_github_subject_prefix, Env:AWS_PROFILE
```

Expect the plan to add only the fence around
production. It then runs part B of the separation check, which **must pass**, with production's
Amazon provider "not there yet".

### 7. Run part A of the separation check

It makes real attempts on production with dev's three roles
([how](specs/014-production/contracts/access.md#part-a-real-attempts-with-devs-real-roles)).

1. Start the two jobs that run on `main`, and approve the `dev` job when it waits:

   ```powershell
   gh workflow run separation-check.yml --ref main
   ```

2. Run the pull request job. The branch name must be exactly `separation-check`:

   ```powershell
   git fetch origin main
   git switch -c separation-check origin/main
   git commit --allow-empty -m "Separation check, part A"
   git push -u origin separation-check
   gh pr create --base main --head separation-check --title "Separation check, part A" --body "Not to be merged."
   ```

3. When its `separation check` run has finished, close it without merging:

   ```powershell
   gh pr close separation-check --delete-branch
   git switch main
   ```

Every attempt in all three jobs must say "refused" (until production has a shared bucket, one line
says that it is "not there yet" instead of its attempts). **If not, stop here**
([what a failure stops](#the-separation-check)).

### 8. Read production's addresses

`status` and `amazon:addresses` read production's OpenTofu outputs, so connect this computer to
production's state once:

```powershell
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
$env:TF_STATE_BUCKET = Read-Host 'State bucket name'
tofu -chdir=infra/envs/prod init -reconfigure -lockfile=readonly "-backend-config=bucket=$env:TF_STATE_BUCKET"
Remove-Item Env:TF_STATE_BUCKET
npm run status -- prod
```

This writes `prod-status.local.md`, which Git ignores. It only reads AWS. Run the `init` again if
`status` can no longer read production, for example after `npm run infra:check`.

### 9. Make your account

With `AWS_PROFILE` still set, use the address that your **Amazon** account has:

```powershell
npm run people -- prod create-owner <address>
```

It asks you to type `prod`. It makes the account, to which Cognito emails a temporary password,
and a record that waits for approval. Open the **assigned address** from `prod-status.local.md`,
sign in with that password, and choose your own. Then:

```powershell
npm run people -- prod make-admin <address>
```

Check that `/admin` opens.

- **Sign in within 7 days.** After that the temporary password stops working, and no command
  here sends another: running `create-owner` again only says that the account is there. If that
  happens, stop and ask for help.
- A run of `create-owner` that stopped is finished by running it again.

### 10. Add the `app` record

At Squarespace, add a **CNAME** with host `app`, pointing at the **Domain record target** in
`prod-status.local.md`. Change no other record. Then check it, without copying the answer
anywhere public:

```powershell
Resolve-DnsName -Name app.hs-ssom.org -Type CNAME -Server 8.8.8.8
```

Then open <https://app.hs-ssom.org>. Sign-in works at both addresses until release 2. Anyone who
tried the name too early may have to wait some minutes.

**Way back:** delete the `app` record. The site stays at its assigned address until release 2.
After release 2 the assigned address leads to `app.hs-ssom.org`, so first release the stage
`attached`: set the default of `domain_stage` in `infra/envs/prod/variables.tf` through a pull
request, [release](#releasing) that version, and only then delete the record.

### 11. Set up Sign in with Amazon

Production has its **own** security profile and secret, not dev's.

```powershell
npm run amazon:addresses -- prod
```

At Amazon, make a **new** security profile as in
[dev's steps](amazon-sign-in.md#3-register-the-site-with-amazon), with
`https://app.hs-ssom.org/privacy` as the Consent Privacy Notice URL and the two printed
addresses. Then store its Client ID and Client Secret. It asks you to type `prod`, shows nothing
as you paste, and ends with "Stored":

```powershell
npm run amazon:credentials -- prod
Remove-Item Env:AWS_PROFILE
```

Storing them does not turn Amazon on. A pull request does, in step 12.

### 12. Turn Amazon on and make the name the main address

A pull request changes two defaults in `infra/envs/prod/variables.tf`, `amazon` to `true` and
`domain_stage` to `main`, and raises `level` in `infra/envs/prod/compatibility.json` to 2. Merge
it with **no marker**, and approve its full dev release. Then:

1. [Release](#releasing) that version (release 2). All live checks must pass at
   `https://app.hs-ssom.org`, with none "not yet".
2. Run part B of the separation check:

   ```powershell
   aws login --profile hs-ssom
   $env:AWS_PROFILE = 'hs-ssom'
   npm run separation:check
   ```

   It must pass, with the Amazon provider "there". If it does not, do not go on.

### 13. Connect your Amazon account

```powershell
npm run people -- prod allow-amazon <address>
```

This lets one new Amazon account with your address be made in the next 15 minutes. It needs your
record and a password that works (step 9). Choose **Continue with Amazon** on the site, then
connect it with your password. If the time runs out, run the command again. Both ways then lead
to the same account.

```powershell
Remove-Item Env:AWS_PROFILE
```

From here on, every change takes the normal way: a pull request, a full dev run, and a
production release when you want one.

## Releasing

A release takes a version that dev has tested in full. A `[fast ci]` release does not count.

1. In GitHub, open **Actions → release-prod → Run workflow**, choose `main`, and give the full
   commit ID (40 characters) of the version. Only you can start it.
2. It checks the version, then plans. Read the run's summary: the version, the version now live,
   and one line for each change.
3. Read the full plan before approving. The number is the last part of the run's address:

   ```powershell
   aws login --profile hs-ssom
   $env:AWS_PROFILE = 'hs-ssom'
   $env:TF_STATE_BUCKET = Read-Host 'State bucket name'
   npm run release:plan -- prod <run>
   Remove-Item Env:AWS_PROFILE, Env:TF_STATE_BUCKET
   ```

   The plan holds private values: copy none of it anywhere public. Saved plans last 7 days.
4. Approve the `prod` deployment. Rejecting it changes nothing.
5. It applies that exact plan, publishes the site, checks it, and keeps the bundle. The summary,
   "Release status", says how far it got.

| If | Do |
|----|----|
| "That version has no full dev run" | Choose a version whose dev release ran in full. If it is `main`'s newest commit, **Actions → release → Run workflow** on `main` runs one |
| "Production changed" | Start a new release |
| A step after the apply failed | Release the same version again, or [return to the previous one](#returning-to-the-previous-version). Nothing is undone by itself |
| "A secret is missing" | Add it ([step 4](#4-add-the-secrets-of-the-two-environments)) |
| It failed while applying | Read the output with `npm run release:plan -- prod <run>` |

## Returning to the previous version

It is an ordinary release of an older version, with the same approval. It changes no data.

1. Find the version that was live before: the summary of the last release names it as the version
   then live, and each earlier release's summary names its own.
2. [Release](#releasing) that commit. Production keeps what it has run for good, so it needs no
   dev run again.

A version whose `level` is lower than the live one is refused: "This version cannot run any
more". So release 1 cannot be put back after release 2.

## Restoring data

`restore` returns people, courses, course files, and people's pictures, together, to how they
were at a time in the last 30 days, and not before release 1. It does not restore sign-in accounts. It changes
production's data with your own sign-in.

**Nobody should use the site while it runs**, and nothing stops them. A save made meanwhile is not
overwritten, and is reported. A restore also brings back people whom you deleted, so it has steps
before and after. Do them in this order:

1. Choose a quiet hour, and tell the administrators and teachers.
2. [Restore](#run-the-restore).
3. [Delete the records that have no account](#after-a-restore).
4. Bring back those who joined since the chosen time, in the same place.
5. Tell people that the site can be used again.

### Run the restore

```powershell
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
npm run restore -- prod 2027-01-15T18:30Z
```

Give the time **in UTC**, in that form. It then:

1. Waits until the backup covers the present, about 5 minutes, and exports both tables. This
   takes minutes.
2. Shows how many people, class memberships, courses, texts, completions, links, other records,
   files, and pictures it would add, change, and remove. A person's completions, links, and picture come back
   with their record, and never for someone who has no record. **A picture or a link that the
   person removed since the chosen time may return.**
   - A picture comes back only if the record that is written names one and the picture was there
     at that time. Every other picture is removed. A record whose picture was not there is written
     without it, and the end says how many.
   - Links come back as they were, but stay "Only you" for anyone who has them so now, or who has
     no links item now. The end says how many stayed so.
   - Until a release has made the bucket of shared content, it runs without it, and stops if a
     record names a picture.
   - A person in a built class is written on both sides, under the person and under the class, or
     on neither. Classes, terms, groups, and the move's switch come back as other records, and a
     built class's course and files with the others.
3. **Asks about each person who would gain access**: someone approved then and not now, or with a
   role, a class, or a place in a built class then that is missing now. It shows both states. Only
   `yes` gives it back; anything else gives the lesser of the two: the present status and class,
   only the roles held at both times, and the built classes they are in now that those roles
   allow. Check each one: you may have removed that access on purpose. Someone who
   has no record now, and gets no `yes`, gets nothing back.
4. Asks you to type `prod`, writes, and compares the result.
5. Ends with "Matches the chosen time", or each difference with its count, and the time to use as
   the way back.

If it stops part way, run it again with the same time. To undo a restore, run it with the way
back time that it printed. When you are content, delete its exports:

```powershell
npm run restore -- prod confirm
Remove-Item Env:AWS_PROFILE
```

A class that was deleted can be brought back this way while the history lasts, but it returns
**everything** to that time, not one class.

### After a restore

With `AWS_PROFILE` still set, or set again:

```powershell
npm run people -- prod without-account
npm run people -- prod import
```

- `without-account` shows each record whose sign-in account is gone: people whom you deleted, or
  whose account is gone for another reason. No list of deleted people is kept, so check each one.
  It asks you to type `prod`, then about each record. Only `yes` deletes it. It deletes by the
  account's ID, so someone who signed up again with the same address is not touched. Run again,
  it finds what is left. It waits 15 seconds for each person that it deletes.
- A record with the role administrator or support is shown and not deleted. Take the role away on
  the site first. If it is the only administrator, run `make-admin` for a real one before that.
- `import` gives a record to each person who joined since the chosen time and has a password:
  new, with no role. They sign in, give their name, and are then in **Approval requests**. Someone
  who joined with Amazon needs no `import`: they choose **Continue with Amazon** again and get a
  new code.

## Deleting a person

For someone who asks to be deleted. **Answer within 30 days.** No name or address of theirs goes
into this repository: not in a file, an issue, a pull request, or a commit message. Your shell
history may keep the address that you type.

1. **Check that the request is their own.** Write to the address of the account, and go on only
   when they confirm from it. A request from another address proves nothing.
2. If they are an administrator or support, take the role away on the site first. The only
   administrator cannot be deleted.
3. Run it:

   ```powershell
   aws login --profile hs-ssom
   $env:AWS_PROFILE = 'hs-ssom'
   npm run people -- prod delete <address>
   Remove-Item Env:AWS_PROFILE
   ```

   It first shows the sign-in accounts, the record, and how much history there is, and changes
   nothing until you type `prod`. It removes the accounts with their Amazon connection, the
   record, the person's picture, profile links, completions, and own history, the reserved
   address, and saved notes. It waits 15 seconds after closing the record. An
   account of someone else that shows this address from Amazon is named and not touched.
4. It ends with "Nothing is left". If it names what is left, or stopped part way, run it again.
5. Answer the person. Ask whether there is course material of theirs to delete too: a teacher or
   administrator does that on the site.

**What stays:**

- Course material. It does not say who wrote it.
- The account's ID, with no name or address: in other people's history, in a support person's
  running view, and for a day or so in records of courses being saved.
- Kept history: the tables' backups for up to 31 days, the old version of their picture for 31
  to 32 days, and the exports of a restore until `confirm`, or for a day.
- Technical records without a name or address, for up to 30 days, and AWS's own record of
  sign-in requests.
- What their own browser keeps, such as reading progress.

Afterwards the address can sign up again, as a new person.

## Test alerts

This changes an alarm's state, so only you run it. Each alarm returns to its real state by itself
within minutes. Expect one email each, with the environment in its subject:

```powershell
aws login --profile hs-ssom
aws cloudwatch set-alarm-state --region us-east-2 --alarm-name hs-ssom-dev-landing `
  --state-value ALARM --state-reason 'Test of the alert email' --profile hs-ssom
aws cloudwatch set-alarm-state --region us-east-2 --alarm-name hs-ssom-prod-landing `
  --state-value ALARM --state-reason 'Test of the alert email' --profile hs-ssom
```

## Refused sign-ups

While sign-up is closed, a refused account logs one line, `signup.refused`, in the log group
`/aws/lambda/hs-ssom-prod-post-confirmation`, with a reason and nothing about the person
([contract](specs/014-production/contracts/sign-up.md#the-service)).

| Reason | Level | Means | Do |
|--------|-------|-------|----|
| `closed` | `info` | An ordinary refusal: no permit, used, expired, no address from Amazon, or a password sign-up | Nothing. If it was you, run `allow-amazon` again |
| `check_failed` | `error` | The permit could not be read or used, because the table gave an error | Look for a fault: the function's traces and the people table. Then run `allow-amazon` again. If it repeats, ask for help |

## Closing sign-up

Sign-up is one setting, `sign_up` in `infra/envs/prod/main.tf`. It is `closed` until
[spec 015](specs/015-open-sign-up/spec.md) opens it. To close it after that:

| When | How |
|------|-----|
| The release that opened sign-up is the last one | [Return to the previous version](#returning-to-the-previous-version). Sign-up closes, the sign-up alarm goes, and that version's checks expect `closed` |
| There have been later releases | Set `sign_up` back to `closed` in a pull request, with the test in `infra/envs/prod/tests` that expects it. Then a full dev run, and [release](#releasing) that version |

Closing stops new accounts, and no more. It does **not**:

- remove, suspend, or sign out anyone who has a record;
- decline anyone who is waiting: they stay, and can be approved;
- stop someone who already has their code from finishing;
- give back the day's emails. Cognito sends at most 50 a day, for dev and production together, and a stranger can use them
  up, which also stops password resets until the next day.

## The sign-up alarm

`hs-ssom-prod-sign-up-record-errors` exists only while sign-up is open. Its email names production. Read the log group
`/aws/lambda/hs-ssom-prod-post-confirmation` at the time of the alarm:

| The log has | Means | Do |
|-------------|-------|----|
| `person.record_failed` | A fault: someone has an account but no record, so they can use nothing | With `AWS_PROFILE` set, run `npm run people -- prod import`. The person signs in, gives their name, and is then in **Approval requests** |
| `signin.refused` | **No fault**: someone whose address signs in with Amazon tried to sign up with a password, and the refusal counts as an error of the function | Nothing |
| `signup.check_failed` | A fault: the people table could not be read, so the sign-up was refused and no account was made | Look at the function's traces and the table. If it repeats, ask for help |

Someone who joins with **Continue with Amazon** is recorded by the service instead, so a failure there sets off
`hs-ssom-prod-people-failures`.

## People who wait

A new person can use nothing until an administrator approves them. **The site tells nobody that someone is waiting.**
An administrator looks each school day: open **Admin**, then **Approval requests**. The oldest is first.

Someone who proved their address but gave no name is not in that list. Find them under **People**, status New.

## A second administrator

Production needs at least two administrators who are different people
([spec 015](specs/015-open-sign-up/spec.md), FR-017; put off until after the beta, by the owner on 2026-12-29). This works while sign-up is closed. Their name and address never go
into this repository.

```powershell
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
npm run people -- prod create-owner <address>
```

It asks you to type `prod`, and Cognito emails them a temporary password. They sign in at <https://app.hs-ssom.org> with it
**within 7 days**, and choose their own. Then:

```powershell
npm run people -- prod make-admin <address>
Remove-Item Env:AWS_PROFILE
```

Check with them that `/admin` opens. On production, staff are not asked about staying signed in.

## When things go wrong

### A release stops because a CloudFront name is taken

A name of an edge function, access control, or response headers policy is unique in the project,
and dev's release could have taken one that production needs
([row 12](specs/014-production/contracts/access.md#what-cannot-be-ruled-out)). The release
fails when it creates that thing. Production's names are `hs-ssom-prod-path-rewrite`,
`hs-ssom-prod-web`, and `hs-ssom-prod-security-headers`.

1. Sign in and list the three:

   ```powershell
   aws login --profile hs-ssom
   aws cloudfront list-functions --query "FunctionList.Items[?Name=='hs-ssom-prod-path-rewrite'].FunctionMetadata.FunctionARN" --profile hs-ssom
   aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='hs-ssom-prod-web'].Id" --profile hs-ssom
   aws cloudfront list-response-headers-policies --type custom --query "ResponseHeadersPolicyList.Items[?ResponseHeadersPolicy.ResponseHeadersPolicyConfig.Name=='hs-ssom-prod-security-headers'].ResponseHeadersPolicy.Id" --profile hs-ssom
   ```

2. **Tell the stray one.** It is the one that the failed release tried to create: production's
   state does not hold it (the plan showed it as new). A stray function also carries dev's tags:

   ```powershell
   aws cloudfront list-tags-for-resource --resource <function ARN> --profile hs-ssom
   ```

   **Never delete one that the plan did not show as new**: production is using it.
3. Delete only the stray one, with the version mark that the `get` or `describe` command prints:

   ```powershell
   aws cloudfront describe-function --name hs-ssom-prod-path-rewrite --query ETag --output text --profile hs-ssom
   aws cloudfront delete-function --name hs-ssom-prod-path-rewrite --if-match <mark> --profile hs-ssom

   aws cloudfront get-origin-access-control --id <id> --query ETag --output text --profile hs-ssom
   aws cloudfront delete-origin-access-control --id <id> --if-match <mark> --profile hs-ssom

   aws cloudfront get-response-headers-policy --id <id> --query ETag --output text --profile hs-ssom
   aws cloudfront delete-response-headers-policy --id <id> --if-match <mark> --profile hs-ssom
   ```

4. Release again. Then find out how dev's release came to make it.

### The distribution is gone

Plans then fail. Follow [the repair](operations.md#if-the-distribution-is-gone).

### `prod-plan` or `prod` was changed

Their rules are the gate on production. Put them back as in [step 1](#1-make-the-two-github-environments),
then run [step 2's commands](#2-apply-productions-own-setup) again: it reads both environments and
stops unless the branch and reviewer rules are right, and asks about the bypass, which you check
yourself. Expect "No changes". If an environment was deleted, its secrets went with it
([step 4](#4-add-the-secrets-of-the-two-environments)). If it may have been open while changed,
look at the runs of that time before the next release.

## The separation check

It shows that dev and pull requests cannot reach production
([contract](specs/014-production/contracts/access.md#separation-check)). Part A is
[step 7](#7-run-part-a-of-the-separation-check); part B is `npm run separation:check`, with
`AWS_PROFILE` set.

| After | Do |
|-------|----|
| Release 1 and the run that adds the fence around production | Part B (by itself), then part A |
| Release 2 | Part B once more. The Amazon provider must now be "there". Part A is not needed: no role changed |
| An applied change to the rights or the trust of any CI role, in either bootstrap root | Part B, then part A |
| The first production release that makes the shared bucket (spec 023) | Part B once more. The shared bucket must now be "there" for both. Part A is not needed: no role changed |
| Dev was torn down and rebuilt | `npm run infra:bootstrap -- prod`, which renews the fence around dev and runs part B. Part A is not needed |
| A production release that made or replaced one of the five things in the fence (API, user pool, distribution, access control, response headers policy) | The same command. No dev release until part B passes |

Until a release has made an environment's shared bucket, part B asks about it under a made-up name,
and both parts say that it is "not there yet". That is not a failure.

Any "ALLOWED" or "unclear" makes the run fail. Before the `app` record is added, setup stops
there: no owner account, no `app` record, no Amazon. Later, nobody approves a dev release, and
agents push to no pull request except the one with the fix, until it is applied and both parts
pass. This is a rule for people: nothing in GitHub enforces it. Production stays up.
