# Operations Guide (owner)

Day-to-day commands for dev. First-time setup is in the [setup guide](setup.md). Only the
owner runs anything here that changes AWS. Never save account details, addresses, or
passwords in the repository.

## Current dev status

```powershell
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
npm run status -- dev
```

This only reads AWS. It writes `dev-status.local.md` in the project folder, with the
current site address and IDs and the latest release, and updates the settings that
`npm run dev` uses. Git ignores both files. Teardown and rebuild run it when they finish.
Releases run in GitHub, so run it yourself after one.

## Before a teardown or rebuild

Both need a terminal on your computer and these values, which are set for one terminal only:

```powershell
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
$env:TF_STATE_BUCKET = Read-Host 'State bucket name'
$env:TF_VAR_alert_email = Read-Host 'Alert email'
npm ci --ignore-scripts
```

Make sure no release is running, and approve none between a teardown and the rebuild.

## Teardown

```powershell
npm run infra:destroy -- dev
```

It shows the plan and waits for you to type `destroy dev`. **All accounts, notes, approved
addresses, and test user entries are lost for good**, and the site address changes.
Removing the CDN takes several minutes. If it stops partway, run it again.

### Check what is left

Each of these should list nothing for dev:

```powershell
aws resourcegroupstaggingapi get-resources --region us-east-2 --tag-filters Key=project,Values=hs-ssom Key=environment,Values=dev --query 'ResourceTagMappingList[].ResourceARN'
aws logs describe-log-groups --region us-east-2 --query 'logGroups[].logGroupName'
aws logs describe-log-groups --region us-east-1 --query 'logGroups[].logGroupName'
aws iam list-roles --query "Roles[?starts_with(RoleName, 'hs-ssom-dev')].RoleName"
aws cloudfront list-distributions --query 'DistributionList.Items[].Comment'
aws cognito-idp list-user-pools --region us-east-2 --max-results 20 --query 'UserPools[].Name'
```

The first list can show deleted resources for a while.

## Rebuild

From a clean copy of `main`:

```powershell
git switch main
git pull
npm ci --ignore-scripts
npm run infra:rebuild -- dev
```

It refuses uncommitted changes and commits that are not on `origin/main`. It builds, shows
the plan, applies it after you type `rebuild dev`, and publishes the web app. If it stops
partway, run it again and type `finish rebuild` when asked. Any other change to dev goes
through a pull request.

## After a rebuild

The site address, user pool, and user IDs are all new.

1. Open the AWS email and **confirm the alarm subscription**, or no alarm will arrive.
2. Find the new address in `dev-status.local.md` ([status](#current-dev-status)).
3. [Set up the two test users](setup.md#test-users) again, steps 1–3.
4. Add any other [approved addresses](#approved-addresses).
5. Run the end-to-end tests: **Actions → release → Run workflow** on `main`, leaving the box
   unticked, and approve it.

One or two `landing` alarm emails can arrive in the first minutes after a rebuild, while
the page checker starts reporting. The alarm should be OK within about 10 minutes.

When you have finished, clear the values:

```powershell
Remove-Item Env:AWS_PROFILE, Env:TF_STATE_BUCKET, Env:TF_VAR_alert_email
```

## What teardown keeps

These belong to `infra/bootstrap` and have no teardown command.

| Kept | Why | Expected monthly cost |
|------|-----|-----------------------|
| Budget | Cost warnings | USD 0 |
| State bucket, with old versions and saved plans | OpenTofu state; saved plans expire after 7 days | Under USD 0.05 |
| GitHub sign-in provider, CI roles, permissions boundary | So CI works after a rebuild | USD 0 |

Anything else left after teardown is a defect.

## Approved addresses

Only an approved address can create an account. With `AWS_PROFILE` set:

```powershell
npm run emails -- add dev <address>
npm run emails -- remove dev <address>
npm run emails -- list dev
```

Removing an address does not remove or disable an existing account. Your shell history may
keep the typed command.

## Diagnosing a request

1. Take the correlation ID shown in the app, or the `x-correlation-id` response header.
2. In the AWS console, in **us-east-2**, open **CloudWatch → Logs Insights**. Select
   `/aws/apigateway/hs-ssom-dev-api` and `/aws/lambda/hs-ssom-dev-notes`, and run:

   ```text
   fields @timestamp, @log, @message | filter correlationId = "<id>" | sort @timestamp
   ```

3. A request that the gateway refused appears only in the access log.
4. Take `traceId` from the function's line and search for it under **CloudWatch → Traces**.

Logs are kept for 14 days. They must hold no passwords, tokens, or note text; report it as
a defect if one does.

## Cost, credits, and plan expiry

- **AWS Settings → Billing**: remaining credits, when they expire, the account plan, and any
  spend limit. A spend limit pauses the project when it is passed.
- **Billing and Cost Management → Budgets → `hs-ssom-monthly`**: cost before credits. It
  alerts when actual or forecast cost for the month passes USD 1.

Billing data is delayed by a day or more.
