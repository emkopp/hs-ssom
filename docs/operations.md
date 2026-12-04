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
| Certificate for `dev.hs-ssom.org`, in `us-east-1` ([own domain](#own-domain)) | So a rebuild need not request it again | USD 0 |
| Its validation record, at Squarespace | The certificate renews only while it exists | No AWS charge |

Anything else left after teardown is a defect.

## Own domain

Dev's address is `https://dev.hs-ssom.org`
([plan](../specs/002-custom-domain/plan.md#rollout)). The address that AWS assigned sends
visitors there, and sign-in works only at `dev.hs-ssom.org`. This is set by
`domain_stage` in `infra/envs/dev/main.tf`; changing it back to `attached`, through a pull
request, makes both addresses work again. The domain's records stay at Squarespace, and
you edit them by hand. **Add only the two records below.** Leave the
records for `hs-ssom.org` and `www`, and the text record that says the domain sends no
mail, as they are. Never copy a record's value or the assigned address into the
repository.

| Record | Type | Points at | Keep it |
|--------|------|-----------|---------|
| Validation record | CNAME | The value that bootstrap prints | **For good.** The certificate renews only while it exists |
| `dev` | CNAME | The site's assigned address, without `https://` | Until a teardown |

### 1. Request the certificate

Follow [Later bootstrap changes](setup.md#later-bootstrap-changes). **Expect** the plan to
add one certificate and change only CI policies. Then show what to add:

```powershell
tofu -chdir=infra/bootstrap output dev_certificate_validation
```

### 2. Add the validation record (within 72 hours)

In Squarespace, open the domain's **DNS** settings and add a custom record with type
**CNAME**. As the host, enter the printed name **without** the `.hs-ssom.org.` ending; as
the data, enter the printed value. Then check both:

```powershell
Resolve-DnsName -Name '<printed name>' -Type CNAME -Server 8.8.8.8
aws acm list-certificates --region us-east-1 `
  --query "CertificateSummaryList[?DomainName=='dev.hs-ssom.org'].Status"
```

The first should show the printed value. If it shows nothing after an hour, check the host
field: a repeated `hs-ssom.org.hs-ssom.org` ending is the usual mistake. The second shows
`ISSUED`, usually soon after the record appears.

If 72 hours passed without that, the request timed out. Request it again, with the same
terminal values as a bootstrap update, then use the newly printed record:

```powershell
npm run infra:bootstrap -- replace-certificate
```

### 3. Add the `dev` record

Add a **CNAME** with host `dev`, pointing at the host part of the **assigned address** in
`dev-status.local.md` ([status](#current-dev-status)). Check it:

```powershell
Resolve-DnsName -Name dev.hs-ssom.org -Type CNAME -Server 8.8.8.8
```

Until the next release attaches the name, opening it shows an error. That is expected.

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
