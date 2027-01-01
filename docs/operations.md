# Operations Guide (owner)

Day-to-day commands for dev. First-time setup is in the [setup guide](setup.md), and
production has [its own guide](production.md). Only the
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

**First remove the `dev` record** at Squarespace ([own domain](#own-domain)), so that
`dev.hs-ssom.org` does not point at a deleted site. Leave the validation record. The command
reminds you before it asks for confirmation.

```powershell
npm run infra:destroy -- dev
```

It shows the plan and waits for you to type `destroy dev`. **All accounts, notes, approved
addresses, and test user entries are lost for good**, and the assigned address changes.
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
aws glue get-databases --region us-east-2 --query 'DatabaseList[].Name'
aws athena list-work-groups --region us-east-2 --query 'WorkGroups[].Name'
```

The last one always lists `primary`, Athena's built-in workgroup, and nothing else.

The first list can show deleted resources for a while.

The certificates for the sites' own names are kept, and live in `us-east-1`. This should list
`dev.hs-ssom.org`, `app.hs-ssom.org` once production's setup has run, and nothing else:

```powershell
aws acm list-certificates --region us-east-1 --query 'CertificateSummaryList[].DomainName'
```

A public lookup should find no `dev` record:

```powershell
Resolve-DnsName -Name dev.hs-ssom.org -Type CNAME -Server 8.8.8.8
```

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

The assigned address, user pool, and user IDs are all new. `https://dev.hs-ssom.org` stays
the site's address, but it does not open until step 2. Do these in order.

1. Open the AWS email and **confirm the alarm subscription**, or no alarm will arrive.
2. [Add the `dev` record](#3-add-the-dev-record) at Squarespace. The rebuild prints what it
   must point at; `dev-status.local.md` lists it as **Domain record target**
   ([status](#current-dev-status)).
3. Look it up publicly until it shows the new target, then open `https://dev.hs-ssom.org`:

   ```powershell
   Resolve-DnsName -Name dev.hs-ssom.org -Type CNAME -Server 8.8.8.8
   ```

   A change can take a while to reach every resolver.

   The rebuild stops once, saying the Amazon ID and secret are not stored. That, and the
   new addresses Amazon needs, are covered in
   [Sign in with Amazon](amazon-sign-in.md#after-a-teardown-and-rebuild).

4. Accounts and records are gone. Sign up again, then make yourself an
   [administrator](#people).
5. [Set up the two test users](setup.md#test-users) again, steps 1–3.
6. **If production exists**, run the production bootstrap
   ([commands](production.md#2-apply-productions-own-setup)). Dev has new IDs, so this renews the
   fence around dev, and then runs part B of the
   [separation check](#separation-check). Do it before the next dev release.
7. Run the end-to-end tests: **Actions → release → Run workflow** on `main`, leaving the box
   unticked, and approve it. Its smoke test fails if step 2 is not done.

The `landing` alarm tests `dev.hs-ssom.org`, so expect its emails until step 3 succeeds. The
alarm should be OK within about 10 minutes after that.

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
| All of production: its site, data, files, history, alarms, and `app` record | Teardown refuses production | About USD 0.65 with nobody using it ([estimate](specs/014-production/plan.md#cost-impact)) |
| Production's setup: boundary, two CI roles, the fences, the certificate for `app.hs-ssom.org` and its validation record | From `infra/bootstrap/prod` | USD 0 |
| Kept bundles and production's state in the state bucket | So a version can be released again | Under USD 0.05 |

Anything else left after teardown is a defect. Production is not an experiment: removing it needs
your written decision (constitution I.5).

## Own domain

Dev's address is `https://dev.hs-ssom.org`
([plan](specs/002-custom-domain/plan.md#rollout)). The address that AWS assigned sends
visitors there, and sign-in works only at `dev.hs-ssom.org`. The domain is registered with
Squarespace and its records stay there: renew the registration there, and check that it
renews automatically, because a lapsed registration takes the address away. You edit the
records by hand. **Add only dev's two records below and production's two**
([validation record](production.md#3-add-the-certificates-validation-record) and
[`app` record](production.md#10-add-the-app-record)). Since
2026-12-27, `hs-ssom.org` and `www` permanently redirect to `https://app.hs-ssom.org`, by
Squarespace's domain forwarding. Leave that, and the text record that says the domain sends no
mail, as they are. Do not switch DNSSEC off or on: until the change has spread,
every name of the domain can stop opening for some visitors. Never copy a record's value or the
assigned address into the repository.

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

In a first setup, opening the name shows an error until the next release attaches it. That
is expected. After a rebuild the name is already attached.

### When the `landing` alarm fires

The page checker loads `https://dev.hs-ssom.org`, and calls the API through it. An email
about `hs-ssom-dev-landing` can therefore mean that:

- the `dev` record is missing or points at an old target (step 3);
- the certificate expired, which happens if the validation record was removed (step 2);
- the site or the API is broken; or
- the page checker stopped running.

To separate the first two from the third, ask the API at the **assigned address** from
`dev-status.local.md`, which is not redirected. `401` means the site behind the name works:

```powershell
curl.exe -s -o NUL -w '%{http_code}' '<assigned address>/api/notes'
```

To check that the alert still reaches you, force the alarm once. It returns to its real
state at its next evaluation:

```powershell
aws cloudwatch set-alarm-state --region us-east-2 --alarm-name hs-ssom-dev-landing `
  --state-value ALARM --state-reason 'Test of the alert email'
```

**Changing the alert email.** A release ends the old subscription with a right that is limited
to dev's alert topic. If AWS refuses that, the release fails at the subscription. End the old
one yourself in the SNS console, start a new release, and confirm the new address from the
email. A teardown is not affected: it uses your own sign-in.

### Going back

`domain_stage` in `infra/envs/dev/main.tf` sets how far the name is used. Change it through
a pull request, and approve the release.

| From | Change to | Result |
|------|-----------|--------|
| `main` | `attached` | The assigned address serves the site and sign-in again; the name also works |
| `attached` | `none` | The name is detached. Afterwards, remove the `dev` record |

The redirect is temporary, so browsers do not keep it. If the name itself is broken, the
release to `attached` still applies, but its smoke test fails on the name and the browser
tests do not run. Check the assigned address yourself.

Keep the certificate and its validation record unless the name is given up for good. Then,
only at `none`, remove the certificate with a [bootstrap change](setup.md#later-bootstrap-changes),
and after that its record.

## If the distribution is gone

The CI roles may read a distribution only by its tags, and a deleted one has none, so every plan
fails after it was deleted by hand ([why](specs/014-production/contracts/release.md#if-the-distribution-is-gone)).
Only you repair it, for dev or production. Set `<env>` to `dev` or `prod`.

1. Check that it is really gone. No entry may have the comment `hs-ssom-<env>`:

   ```powershell
   aws login --profile hs-ssom
   $env:AWS_PROFILE = 'hs-ssom'
   aws cloudfront list-distributions --query 'DistributionList.Items[].Comment'
   ```

2. Remove it from OpenTofu's state. Agents never do this.

   ```powershell
   $env:TF_STATE_BUCKET = Read-Host 'State bucket name'
   tofu -chdir=infra/envs/<env> init -reconfigure -lockfile=readonly "-backend-config=bucket=$env:TF_STATE_BUCKET"
   tofu -chdir=infra/envs/<env> state rm module.web.aws_cloudfront_distribution.web
   Remove-Item Env:TF_STATE_BUCKET, Env:AWS_PROFILE
   ```

3. Start a new release, which makes a new distribution: for dev **Actions → release → Run
   workflow** on `main`; for production [release](production.md#releasing) the live version.
4. Point that environment's record at Squarespace (`dev` or `app`) at the new address, from
   `npm run status -- <env>`.
5. Run the [production bootstrap](production.md#2-apply-productions-own-setup), if production has
   been set up. It renews the fence and runs part B.

## Separation check

It shows that dev and pull requests cannot reach production
([how to run it](production.md#the-separation-check)).

| After | Do |
|-------|----|
| Release 1 and the run that adds the fence around production | Part B (by itself), then part A |
| Release 2 | Part B once more. The Amazon provider must now be "there" |
| An applied change to the rights or the trust of any CI role, in either bootstrap root | Part B, then part A |
| Dev was torn down and rebuilt | `npm run infra:bootstrap -- prod`, which renews the fence around dev and runs part B |
| A production release that made or replaced one of the five things in the fence | The same command. No dev release until part B passes |

Any "ALLOWED" or "unclear" fails the run. Before the `app` record is added, setup stops there.
Later, nobody approves a dev release, and agents push to no pull request except the one with the
fix, until it is applied and both parts pass. Nothing in GitHub enforces this. Production stays
up.

## Recovering production

- **A bad version:** [return to the previous one](production.md#returning-to-the-previous-version).
  Data stays.
- **Lost or wrong data:** [restore](production.md#restoring-data) people, courses, files, and
  pictures to a time in the last 30 days.

## People

These commands are for dev; production's are in [its guide](production.md). On dev anyone can
sign up. A new account can use nothing until an administrator approves it at
`/admin`. Each account has a record with its status and roles, which Cognito creates when
someone verifies their address. With `AWS_PROFILE` set:

```powershell
npm run people -- dev import
npm run people -- dev make-admin <address>
npm run people -- dev show <address>
npm run people -- dev delete <address>
npm run people -- dev without-account
```

- The school's note of the classes and semesters that a person completed is kept with their
  record, in the People table. It is in the daily copies and the backups, is deleted with the
  person, and a restore brings it back only for someone who has a record.
- A person's links to their pages, private or not, are kept in an item of their own in the People
  table. They are in the daily copies and the backups. Their picture is in the bucket of shared
  content, which the daily copies do not hold; production keeps a replaced or removed one for 31
  to 32 days. Both are deleted with the person, and a restore brings them back only for someone
  who has a record. An administrator can remove a picture, or a link that is not private, on the
  person's page.
- `delete` removes everything kept about one person, after you type `delete`
  ([what it removes and what stays](specs/015-open-sign-up/contracts/deleting-a-person.md)). Take
  an administrator or support role away on the site first. The [daily copies](#analytics) still
  hold a deleted person, with name and address, for up to 31 days.
- `without-account` shows each record whose sign-in account is gone, and deletes those that you
  answer `yes` to.
- Each deletion waits 15 seconds after closing the record, so that anything the person was
  saving has finished. It also removes their picture from the bucket of shared content, and
  their profile links, where there are any.
- `import` gives every confirmed account that has no record one, as an approved guest. Run it
  once after the release that adds records. Running it again changes nothing.
- `make-admin` approves the person and adds the administrator role. Use it for the first
  administrator.
- If the `sign-up-record-errors` alarm fires, someone has an account but no record. `import`
  adds it, as an approved guest, so check who it was.
- Open sign-up lets strangers use up Cognito's limit of 50 emails a day, which would delay
  real codes until 09:00 UTC. The codes that check an Amazon address count too.
- Someone who joined with **Continue with Amazon** has no password. A password sign-up with
  their address is refused.
- If someone who used Amazon is told their account already exists, signs in with a password,
  and then reads "Your account is not set up", the temporary account that checked their
  address was not removed. `import` gives it a record, after which they can connect Amazon.
- Your shell history may keep a typed address.

For local development, run `npm run dev`, sign in, then `npm run people -- local make-admin`.
It uses only the local database.

## Lists and classes

Any administrator keeps four lists on **Lists** ([spec 024](specs/024-class-builder/spec.md)):
**programs** (AA, BA, MA; the site used to call these classes), **year levels**, **terms** (Fall
2027), and **groups** (optional; no screen asks for one while there is none). Entries can be added,
renamed, ordered, and retired. A retired one is not offered for a new class, and classes that have it
keep it.

On **Classes** an administrator builds a class from a program, a year level, and a term, with an
optional group, title, description, and notes. Notes are shown only to administrators and the
class's teachers, not to support. **Close** keeps a class readable but not changeable, by its
teachers too; only a closed class with nobody in it can be deleted, with its material.

On a class's page, **Add a teacher** and **Add a student** list the approved people with that role,
and find one by email. **Remove** takes a person out. A person's page has the same under
**Classes**. **Copy people from another class** shows who would be added and who is left out before
anything changes; if it stops part way, press **Add these people** again. A class takes 200 people,
and a person 40 classes. Members find their classes under **Courses**, and teachers theirs under
**Teach**, after the courses of programs and year levels.

- **Once a program has been given a place in the order** (with **Up** or **Down**), a release of the
  version from before spec 024 cannot list programs. Fix forward instead of going back.
- A value that any class has cannot be deleted: "A class uses this."
- The log lines `offering.save` and `entry.delete` carry IDs only, never a title or notes.
- `offering.attach` and `offering.detach` carry the class's ID and the person's account ID, and
  `offering.copy` the two class IDs and how many were added and left out. Never a name or address.

### Deleting a program or year level

A retired program or year level that no class uses can be deleted for good
([spec 013](specs/013-class-cleanup/spec.md)).

- **A delete cannot be undone on the site.** It removes every week, text, syllabus, picture, and
  document of the program at every year level, or of the year level in every program. The site keeps no
  copy. On dev, only the [daily copies](#analytics) still hold the texts, for up to 30 days, and never
  the files. On production you can [restore](production.md#restoring-data) texts and files for 30
  days, which returns **everything** to that time, not one class.
- **People come first.** One with anyone placed in it, of any status, is refused. Take them out on
  their own pages.
- **"The delete is not finished."** The page was closed or something failed. Press **Finish
  deleting**. Until then it is closed to teachers and students. If someone is still placed,
  it is refused, nothing is lost, and the entry can be restored.
- **"The numbers could not be loaded" every time**: check that the bootstrap update with
  `ListCourseFiles` was applied. Without it, nothing can be deleted.
- **Do not delete while a release runs.** For those minutes, a course that a teacher is saving could be
  lost with it.
- **Who deleted what**: the People table keeps a record for each, with the IDs of the administrators
  and the times, and no name. It is in the daily copies too.

## Loading a class

A class can be prepared as files and loaded in one step: `course.md` (settings, syllabus, and weeks),
the PDF and Word files it names, and `videos.json` (YouTube addresses). Keep its folder in
`courses.local/`, which Git ignores: course material must never be in this public repository.

```powershell
npm run course -- check courses.local/<folder>
npm run course -- dev courses.local/<folder>
```

- `check` reads the files, shows the weeks, dates, and items, and sends nothing.
- `dev` needs `AWS_PROFILE`, and only the owner runs it. It asks before it changes anything. It adds
  the class and year if they are missing, then the weeks, texts, documents, and syllabus, and opens
  the weeks marked `open: yes` last, when everything is there.
- **It never deletes or closes anything.** If it fails part of the way, run it again: it goes on from
  there. What is already on the site is kept, even if the files differ.
- `--update` at the end also replaces the words, topics, and dates on the site with those in the files,
  including changes made in Teach. A changed document must first be deleted in Teach.
- Dates follow from `start` and `every`. After changing `start`, use `--update`.

## Course pictures and videos

Pictures in texts and syllabuses are in the private files bucket, beside the documents
([spec 010](specs/010-teach-and-weeks/spec.md)). One that was added but never saved is removed
after a day, and the others go when they are taken out of the text. Videos stay at YouTube: the site
keeps only each one's ID, title, and start time.

- **A video shows "Error 153"**: YouTube was not told which site is asking. Check that the player in
  `apps/web/src/features/courses/video.tsx` still has `referrerPolicy="strict-origin"`.
- **A video says it is unavailable**: its owner removed it or does not let other sites show it. The
  "Watch on YouTube" link may still work.
- **Pictures or players do not appear at all**: check `img-src` and `frame-src` in
  `infra/modules/web/main.tf` against the browser's console.

## Showing notes again

Notes are hidden, not removed ([spec 011](specs/011-hide-notes/spec.md)). Every saved note, and
everything that makes notes work, is still there.

1. In `packages/shared/src/notes-shown.ts`, change `false` to `true`. The links, the notes page, and the
   service all follow this one line.
2. Run `npm run check` and `npm test`. No test needs changing: each covers notes both ways, or follows
   the same line.
3. Open a pull request, merge it with **no marker**, and approve the release. Its last tests then use
   notes on the released site again, which `[fast ci]` would skip.
4. Sign in and open **Notes**. Your earlier notes are there.

To hide them again, change the line back to `false` and release.

Two things do not change by themselves, and are yours to decide: the words on the home and privacy
pages, which describe a site without notes, and where people arrive after signing in, which stays
Courses or the account page (`apps/web/src/routes/arrival.tsx`).

## Analytics

Each day the people and courses data is copied for SQL questions
([spec 009](specs/009-daily-analytics-exports/spec.md), ADR 0023). Notes are not copied. A
copy can be queried from about 10:00 UTC and is kept 30 days. Only the owner queries; CI can
never read the copies.

In the AWS console, open **Athena → Query editor** and choose workgroup `hs-ssom-dev-analytics`
and database `hs_ssom_dev_analytics`. **Saved queries** has six ready-made queries, including
`people-all-items` and `courses-all-items`, which list everything in each copy. Each is also a
view, named with underscores, so other tools can use it like a table:
`SELECT * FROM students_per_class_and_year ORDER BY class`. Each query stops after reading
100 MB, which is far more than all the copies.

A course's sections are what the site calls weeks. `course-contents` says how many are open and which
is this week; `courses-all-items` has each one's topic, date, and whether it is open, and the words of
the syllabus. In copies made before weeks could be opened (spec 010), every section counts as open.

If Athena says a view is stale, its query's columns no longer match the list in
`infra/modules/analytics/views.tf`; update the list.

Each row of `people_items` and `courses_items` is one item as DynamoDB JSON, with every value
wrapped in its type, so fields are read like this:

```sql
SELECT json_extract_scalar(line, '$.Item.name.S') AS name
FROM people_items
WHERE day = (SELECT max(day) FROM people_items)
  AND json_extract_scalar(line, '$.Item.sk.S') = 'PROFILE'
  AND json_extract_scalar(line, '$.Item.status.S') = 'waiting'
```

`SHOW PARTITIONS people_items` lists the days that can be queried. The item kinds are in the
spec's [data model](specs/009-daily-analytics-exports/data-model.md).

### When the `analytics-copy` alarm fires

A day's copy is missing, so that day cannot be queried; the day before still can. Search the
`/aws/lambda/hs-ssom-dev-analytics` log group for `analytics.publish` to see which table and
the export's state. The next day's run is independent. The alarm does not fire if the job stops
running altogether, so if `SHOW PARTITIONS` stops gaining days, check the two
`hs-ssom-dev-analytics-*` schedules.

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
  alerts when actual or forecast cost for the month passes USD 5.

Billing data is delayed by a day or more.

The daily analytics copies add about USD 0.15 a month, most of it their alarm
([estimate](specs/009-daily-analytics-exports/plan.md#7-cost-impact)).

Signing in with Amazon is expected to add nothing: those users share Cognito's free monthly
allowance, and the two stored values are free
([estimate](specs/006-amazon-sign-in/plan.md#7-cost-impact)).
