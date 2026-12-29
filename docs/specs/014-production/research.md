# Research: Production

Each decision names the requirement or the finding it answers. AWS and other outside facts are listed with
their source, and with what is **not verified**, at [the end](#facts-confirmed-on-2026-12-22).

## R1. Production's address

**Decision**: `app.hs-ssom.org`, as the owner decided on 2026-12-22. It works as dev's name does (spec 002): one
certificate from `us-east-1` for this one name, a validation record and a CNAME that the owner adds at Squarespace, and
the web module's present `domain` and `domain_is_main`. No module needs a change for it.

**Rationale**: A CNAME for a name under the domain is already proven there by dev. It touches none of the present
records, so building waits for nothing at Squarespace. The site's sign-in address, content security policy, alarms, and
Amazon's two addresses do not contain the site's name. What does: the sign-in return addresses, the file bucket's allowed
origins, the page checker, the live checks, and the privacy page at Amazon. All but the last come from one setting in
`infra/envs/prod`.

**Alternatives considered**: the bare name `hs-ssom.org` with `www`, which was this plan's first design. The owner put
it off.

**Changed on 2026-12-27**: by the owner's decision, `hs-ssom.org` and `www` permanently redirect to
`https://app.hs-ssom.org`, by Squarespace's domain forwarding. Nothing changes in the code or in AWS. The notes below are
about serving the site at the bare name itself, and were written while it still showed "Coming Soon".

**For the later change to the bare name** (out of scope here): Squarespace's article "DNS records for web hosting" gives
a record of type ALIAS at `@` for it. It also says that DNSSEC (signed name records) must be switched off first, and
that a CNAME cannot be used at `@`. The article does not say:

- whether Squarespace's own default records must be deleted first (deleting them disconnects "Coming Soon");
- whether the ALIAS can stand beside the text record that says the domain sends no mail;
- that CloudFront was tried as a target.

It was not tried on this domain. That change needs its own spec, a certificate and a web module for more than one name,
and `app.hs-ssom.org` leading to the new address.

## R2. Where production's setup lives

**Decision**: A second bootstrap root, `infra/bootstrap/prod/`, with its own state at
`bootstrap-prod/terraform.tfstate`. It holds production's permissions boundary, its two CI roles, its
certificate, and the fence of R4. The shared root keeps the budget, the state bucket, GitHub's identity
provider, and dev's setup. The rules that both roots write come from one new module, `infra/modules/ci-access`,
which makes policy documents and no resources, so dev's existing resources keep their addresses.

**Rationale**: Pull requests read all of `bootstrap/*` today, because their plan of the shared root needs it.
FR-014 forbids that for anything of production's. A different key keeps it out of reach without taking anything
from pull requests. The folder is inside `infra/bootstrap`, so II.2 holds, and II.5 already lets the owner apply
it from an unmodified commit on `main`.

**Alternatives considered**: production's roles in the shared root (pull requests would read them, FR-014); a
second state bucket (another thing to protect, for no gain: access is already limited by name); a second AWS
project (the owner decided on one).

## R3. The GitHub environments

**Decision**: Two, both made by the owner **before** the roles and before the workflow that names them is merged:

| Environment | Rules | Used by |
|-------------|-------|---------|
| `prod-plan` | `main` only. No reviewer | The job that plans production and saves the plan |
| `prod` | `main` only, the owner as reviewer, no bypass for administrators, self-review allowed | The job that applies |

Production's plan role trusts only the `prod-plan` environment and its release role only `prod`. Their
identifiers are secrets of those environments. `npm run infra:bootstrap -- prod` reads both environments from
GitHub and stops unless the reviewer and branch rules are there. It asks the owner to confirm the bypass setting
by eye, because GitHub's API page does not document a field for it.

**Rationale**: GitHub makes an environment without any rules when a workflow names one that does not exist, so
"later" is not safe (FR-011). Without `prod-plan`, production's plan role would have to trust every job on
`main`, dev's release included, which breaks FR-013. Self-review must be allowed because there is one owner.

**Alternatives considered**: one environment (the plan would need approval before there is anything to read); a
wait timer (delays, but does not ask).

## R4. Keeping dev's roles away from production

**Decision**: Three layers.

1. **By name**: most rights already name `hs-ssom-dev-*` and stay as they are.
2. **By tag**, where AWS documents it: reading user pools and distributions gets the condition that the
   resource carries dev's tags. Today a pull request's role could read *any* user pool's Amazon secret.
3. **A fence, by ID**: a policy that **denies** dev's three CI roles everything on production's API, user pool,
   distribution, CloudFront access control, and header policy. Production's own root makes it and attaches it to
   dev's roles, so production's IDs are only in production's state. Production's roles get the same fence
   around dev. The bootstrap script finds the IDs by name and passes them in; they are never in the repository.

Also narrowed: `sns:Unsubscribe`, which AWS now lists as limited by topic; reading CloudFront functions, by name;
reading certificates, by tag; and the pull request role's right to read CI roles and policies, which today
matches `hs-ssom-ci-*` and would show the fence's contents, to dev's exact names. The preview of the shared root does
not need to read the fence ([contract](contracts/access.md#what-pull-requests-can-see-of-the-fence)). What cannot be
narrowed is in
[contracts/access.md](contracts/access.md#what-cannot-be-ruled-out), for the owner to accept (FR-015).

**Rationale**: API IDs are random, and dev's role may also *tag*, so a rule "only APIs tagged dev" could be
defeated by relabelling production's API. AWS documents that routes and stages inherit an API's tags only for
the older kind of API, not for ours. A denial by ID depends on neither, and a denial always wins. Its limit is
the time between the first production release, which makes the IDs, and the bootstrap update that adds the
fence. Nothing real is in production then, and it is on the owner's list.

Certificates are limited by tag and not by ID in both environments: an ID that does not exist yet makes the whole
policy "(known after apply)", in production's first bootstrap and in every `replace-certificate`, and the owner would
approve text they cannot see. No CI role may change a certificate's tags.

**Alternatives considered**: tag conditions only (above); certificate reads in a policy of their own, limited by ID
(that one text would still be unseen); a separate AWS project (decided against); dev's API ID
as an allow-list (a dev rebuild makes a new ID, and dev's release would then fail until a bootstrap update).

## R5. A plan on every pull request, without production's state (II.5 and FR-014)

**Decision**: Every pull request runs a real `tofu plan` of `infra/envs/prod` and of `infra/bootstrap/prod`
against an **empty state**, with pull requests' present role. A setting, `preview_only`, uses stand-ins for the
certificate and for the Amazon entries. The plan against production's real state is made in the production
release and shown to the owner before approval. The release's guard refuses a plan made with `preview_only`.

**Rationale**: II.5 requires `plan` on every pull request. It does not say that the plan must read the present
state. A plan from nothing proves that the whole configuration resolves, that every precondition holds, and
that AWS lookups work, and it reads nothing of production's. What it **cannot** show is the difference from what
runs now, or a replacement. Those are seen only in the release, where the guard and the owner stop them.

This is a reading of the rule. The owner confirmed it on 2026-12-22, so amendment 2 of the spec is not needed.

**Alternatives considered**: leaving out the plan (needs amendment 2); a cleaned copy of production's state
for pull requests (still stored settings of production, FR-014).

## R6. What "the same build that dev tested" means

**Decision**: After the browser tests pass, dev's release keeps the bundle it tested, without the plan, at
`builds/tested/<commit>/<run>-<attempt>.tar.gz`, written once and never overwritten, for 180 days. Production
releases only such a bundle. After a successful production release it is copied to `builds/prod/<commit>.tar.gz`,
which only production's roles can use and which does not expire.

The proof comes from GitHub, not from the bucket: the production workflow asks GitHub's API for a run of the
dev release for that commit, on `main`, in which the checks job **and** the step "End-to-end tests" concluded
"success". A `[fast ci]` run skips both, so it is refused. A missing or unclear answer is a refusal. The run and
attempt give the exact name of the bundle.

**Rationale**: A build made again later would be similar, not the same (FR-009). Today's bundles expire after 7
days and hold dev's plan, whose values are private. For a version production has already run, its presence under
`builds/prod/` is the proof, so putting it back does not depend on how long GitHub keeps its records (FR-022).

**Limit**: a full dev run can be started only for the newest commit of `main`. A `[fast ci]` version that is no
longer the newest cannot get one. The owner then releases a newer version.

**Alternatives considered**: building again at release; GitHub's own artifact storage (public, and it expires).

## R7. The production release

**Decision**: A new workflow, `release-prod.yml`, started only by hand by the owner with a full commit ID
([contracts/release.md](contracts/release.md)). Its infrastructure code, publishing script, and page checks come
from the **chosen version**. The proof, the guard, and what may be printed come from the newest `main`. Public
logs show resource addresses and actions only. The full plan is saved privately, and the owner reads it with a
command before approving. One release runs at a time and others wait in order.

The guard has no override. It also refuses switching off deletion protection, continuous backup, or file
versions, because each would undo FR-016 or FR-019 without deleting anything.

**Rationale**: Dev's workflow starts on every merge, has an override, and prints its plan. Production needs none
of the three (FR-007, FR-016, FR-033). Using the guard from `main` means an old version cannot bring back an old,
weaker guard.

**Alternatives considered**: one workflow for both (every line would need "if dev", and a mistake reaches
production); a tag or release in GitHub as the trigger (starts by itself, FR-007).

## R8. Putting back a previous version

**Decision**: The same workflow with an older commit. A small number in `infra/envs/prod/compatibility.json`
goes up when a change means that older versions must not run any more, for example because they cannot read new
data. A version with a lower number than the live one is refused, with the reason, before approval.

**Rationale**: It is a release, so it has the same approval, guard, and checks, and II.5 holds as it stands. The
first setup release gets number 1 and the second number 2, because going back to the first would remove the
Amazon provider that the owner's account is connected to.

**Alternatives considered**: reverting on `main` (a new version that needs a full dev run while the site is
broken); comparing dates (says nothing about data).

## R9. The first release, and the Amazon entries

**Decision**: The auth module gets a setting for Amazon, on or off. With it off, it makes no provider and reads
no entry. Production is set up in two releases:

| Release | Name | Amazon | Makes possible |
|---------|-------|--------|----------------|
| 1 | `app.hs-ssom.org` and its certificate attached. The assigned address is the main one | Off | The site can be tried. The two Amazon entries and the sign-in address exist |
| 2 | `app.hs-ssom.org` is the main address | On | The finished site |

Between them the owner adds the `app` record, registers the site with Amazon, and stores the ID and secret. These are
dev's stages `attached` and `main`. In the second, the assigned address redirects.

**Rationale**: The module refuses to plan until the entries are filled, and the same configuration creates them.
Dev solved this by hand. A setting solves it in the open. The `app` record needs
two stages as well: what it points at is not known until release 1 has made it, and it is added only when the site works
(FR-004). So two releases are the fewest, and they give the second release that "Done When" asks for.

**Alternatives considered**: making the entries in bootstrap (production's secrets then depend on two roots);
dropping the refusal (a release could then set up Amazon with the text "not-set").

## R10. Closed sign-up

**Decision**: Three places, so that no single one matters ([contracts/sign-up.md](contracts/sign-up.md)):

1. **Cognito** creates accounts only for administrators. This refuses password sign-up on its pages and through
   its public service, before any function runs.
2. **The function before sign-up** refuses every new account that comes from Amazon, and every password sign-up.
   It throws one fixed text and logs nothing about the person.
3. **The pages** show no way to sign up and say that it is not open yet.

**Rationale**: The first alone is not enough: AWS documents it for self-registration, and does not say that it
stops new accounts from a provider. AWS does document that the function runs before a provider's new account is
created, at their first sign-in, and that it can deny it. Refused there, no account is made, so no name or
address is stored. AWS's own activity record (CloudTrail) hides names and addresses for these requests. It keeps
the network address, which FR-006 does not name. A trial with a second Amazon account settles what the documents
leave open.

**Alternatives considered**: removing Amazon from production (the owner uses it, FR-030); letting the account
be made and deleting it at once (the details would be kept for a moment, and Cognito's own one-day backup would
hold them).

## R11. How the owner gets in

**Decision**: Two owner commands ([contracts/commands.md](contracts/commands.md)).

- `people -- prod create-owner`: makes the account as an administrator would in Cognito, which emails a temporary
  password, and writes the person's record. `make-admin` then makes them administrator.
- `people -- prod allow-amazon`: writes a **permit** for one Amazon address, kept only as a hash, valid for 15
  minutes and for one new account. The function of R10 lets exactly that one through. The owner then connects it
  to their account with the present page, which asks for their password. That page connects only accounts with the **same
  address**, so the owner's account must be made with the address their Amazon account has.

**Rationale**: The present way to connect Amazon needs Amazon's account to exist for a moment first, so something
must let it in. Sign-up stays closed to everyone else throughout (US7.3). Someone else whose Amazon account shows
the owner's address could use the permit in those minutes. They would have an account with no record and no
rights, and connecting it needs the owner's password. The owner would see their own attempt refused, and repeats
the command.

**Alternatives considered**: opening sign-up for a few minutes (open to everyone in that time); connecting the
account directly by command (needs Amazon's ID for the owner, which is known only after a sign-in).

## R12. Going back in time

**Decision**: An owner command, `npm run restore -- prod <time>`, writes the chosen state **into the existing
tables and bucket**. It creates no resource:

1. Note the present time as the way back, and wait until the continuous backup covers it (about 5 minutes).
2. Have DynamoDB **export** people and courses, as they were at the chosen time, into a private recovery bucket
   that is defined in OpenTofu.
3. Show what would change: counts, and **every person who would gain access**. Ask for production's name.
4. Bring back files (copying the old version on top), then write and delete table items that differ, then mark as
   deleted the files that did not exist then.
5. Compare the result with the chosen state, check that every file a course names is there, and print the result.

Short-lived items (support sessions, connection tokens, permits, upload and request records) are neither
restored nor counted. All of them carry `expiresAt`. A person whose access would grow is written with the lesser
of the two states unless the owner approves that person by name (FR-021).

Backups cover 31 days. Old versions of files stay 31 days, and unfinished uploads 1 day. Exports expire after 1
day. The state before the restore is itself in that history, so a second restore, to the time noted in step 1, is
the way back (FR-020). The owner has 30 days to notice, because FR-023 does not allow keeping it longer.

**Rationale**: DynamoDB can restore a backup only into a **new** table. That table would be made outside
OpenTofu (II.1), and either the site or the code would have to be pointed at it, which is what amendment 3 would
allow. An export makes files, not a table, needs the same backup, and is already used for spec 009. The command
changes data only, as `people` does today, so no amendment is needed.

**Limits**: an export is not exact to the second (AWS: up to a minute), and a save that was being made at that
moment can be half in it. The owner picks a quiet moment, and step 5 finds a mismatch. Nobody may use the site
meanwhile, and nothing stops them: [spec 015](../015-open-sign-up/spec.md) builds no way to close the site. Sign-in
accounts are not restored, as the spec says.

**Alternatives considered**: restore to a new table and import it into OpenTofu (needs amendment 3, and briefly
two sets of real data); AWS Backup (a new service, III.5, and also restores to new tables); daily copies (not
"any time", FR-019); Cognito's own new one-day recovery (outside the spec's scope).

## R13. "This cannot be undone"

**Decision**: The words from spec 013 stay on the site. The operations guide says what the owner can do, for how
long, and that it returns everything to that time, not one class.

**Rationale**: The spec decided this. It is true for the person pressing the button. The delete function gets no
right to remove old versions of files, so on production its deletes leave them for 31 days. On dev, where
versions stay off, nothing changes. Spec 013's own promise, "nothing is left", is true in production only after
the history expires; its spec gets a sentence that says so.

## R14. Alarms

**Decision**: Production has five alarms on six metrics: service errors, the home page, the sign-in pages, failed
sign-ins (two metrics), and failures of people and courses. Not in production: the three for notes, which are
hidden, and the one for sign-up records, because a refused stranger counts as an error of that function.

**Rationale**: Dev uses the 10 free alarm metrics and one more, so each of production's costs USD 0.10 a month.
FR-027 needs the site, sign-in, and the service. Alarm names already start with `hs-ssom-prod-`, and AWS puts the
alarm's name in the subject, so the email says "prod". Spec 015 adds the sign-up alarm back.

**Alternatives considered**: one combined alarm (USD 0.50, more than the five); all of dev's (USD 1.00).

## R15. Proving the separation

**Decision**: Two parts ([contract](contracts/access.md#separation-check)). In GitHub, dev's three real roles try to
reach production, using only what they can find themselves. On the owner's computer, AWS's policy simulator answers
for the things they cannot find (the distribution and its access control), for production's roles, and for the
functions. Production's IDs never go to GitHub.

**Rationale**: Each role trusts one exact subject, so each needs its own kind of job: a pull request without an
environment, a job on `main` without one, and a job in `dev`, with the owner's approval. A job that names an
environment gets another subject, so the first two can use repository secrets only, and any code in a pull request can
read those. Giving it the IDs would open nothing by itself, because the fence holds without secrecy. But it would
give pull requests a stored setting of production (FR-014) and change ADR 0027, which keeps the IDs in production's
bootstrap state. It is not needed: a list call already shows the API, and header policies hold the sign-in name.
AWS says that simulator results can differ from the live service. That is why the real attempts stay for everything
the roles can find, the Amazon secret included.

What must exist is what AWS checks a right against. The Amazon provider is made in release 2, but its right is checked
against the user pool, so nothing is lost by testing it after release 1. Every "Allow" is tied to a kind of thing or
to a reason, because a list kept by hand had already missed logs, alarms, and schedules.

**Alternatives considered**: the IDs as repository secrets, for the time of the check (above); as inputs of a run
(GitHub does not promise to keep those private); the simulator alone (smallest, but SC-004 asks for attempts, and it
cannot test who may sign in as a role); real attempts by production's roles (another job that may use the role
that changes production); the attempts on every pull request (a failure at AWS would block all work).

## R16. Six points from the reviews of PR 1 and PR 2 (T078)

| # | Decision | Why | Not chosen |
|---|----------|-----|------------|
| 1 | Production's roles may only **add** files under `plans/prod/` and `builds/prod/`, by S3's `If-None-Match`. The release role may add only `apply.txt` beside a plan. `live.json` alone may be replaced ([contract](contracts/access.md#productions-roles)) | The rule dev's bundles have already. The checksum protects the plan that is applied, but not the readable copy that the owner reads | `PutObject` without the condition; a second place for the output |
| 2 | Keep the statement for `sns:Unsubscribe`, count it as no protection, and take it out of part B. Test instead that dev's roles cannot list production's subscriptions. The owner accepted row 11 on 2026-12-22 | AWS's pages disagree. The simulator cannot settle it: it also refuses `GetSubscriptionAttributes` under the same rule, which dev's real plan role is allowed in every release | Removing the right: if AWS does check it, a release that changes the alert address would fail. A denial in the fence: without effect if the guide is right |
| 3 | No new right. Production's guard also refuses to delete or replace the distribution, and the owner has a written repair ([contract](contracts/release.md#if-the-distribution-is-gone)) | Nothing planned deletes it, and a new one would break the `app` record. Dev's policy text stays | Allowing `GetDistribution` when the `environment` tag is absent: opens nothing of production's, but changes dev's text for a case that may never come, and could not be tested before it |
| 4 | Accept it. The owner accepted row 12 on 2026-12-22, for all three CloudFront things whose names dev's release can take | `CreateFunction` takes no resource, and its only conditions are tags, which the rule requires already. Production's release stops, and nothing of production's is changed | A name rule: AWS has none. Making the function in bootstrap: a second place for one file |
| 5 | Exact name, exactly one match, the right tags, and for the two things without tags, that the distribution uses them ([contract](contracts/access.md#how-the-ids-are-found)) | AWS does not promise unique names for APIs, user pools, or a distribution's comment, and dev's release may rename and relabel its own | Reading the IDs from both states: dev's release can write dev's, and the state holds secrets |
| 6 | A second fixed word, `check_failed`, for a failed permit check ([contract](contracts/sign-up.md#the-service)) | Production has no alarm for this function (R14). Without the word, a broken table looks like a permit that ran out, and the owner would only repeat the command | Logging the error, as the open mode does: one fixed word is enough to know where to look |

## Facts confirmed on 2026-12-22

The AWS MCP tools could not be loaded. These come from AWS's public documentation, its service authorization
reference, and its public price list.

| Fact | Source |
|------|--------|
| For the later change only: a bare name can use an ALIAS at `@`; DNSSEC must be off; no CNAME at `@` | [Squarespace: DNS records for web hosting](https://support.squarespace.com/hc/en-us/articles/31119879125645-DNS-records-for-web-hosting) |
| `app.hs-ssom.org` has no record today, and the domain has no record (CAA) that limits who may issue certificates | Public lookup |
| One validation CNAME for each name of a certificate, kept for renewal; the request times out after 72 hours | [ACM DNS validation](https://docs.aws.amazon.com/acm/latest/userguide/dns-validation.html) |
| With self-registration off, the public sign-up call is refused and the pages show no sign-up link | [Cognito sign-up policy](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-settings-admin-create-user-policy.html) |
| The pre sign-up function runs before a local **or federated** user is created, and can deny it | [Pre sign-up trigger](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-lambda-pre-sign-up.html) |
| CloudTrail hides user names and addresses in Cognito events, and keeps the network address | [Cognito and CloudTrail](https://docs.aws.amazon.com/cognito/latest/developerguide/logging-using-cloudtrail.html) |
| Cognito's built-in sender: 50 emails a day **for the whole AWS project** | [Cognito quotas](https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html) |
| Cognito keeps 1 day of its own recovery history on the Essentials plan, switched on by AWS | [User pool recovery](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-point-in-time-recovery.html) |
| A table backup restores only to a new table | [DynamoDB recovery](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/PointInTimeRecovery_Howitworks.html) |
| An export takes any time inside the backup window; it is not transactionally consistent and may vary by a minute | [Requesting an export](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/S3DataExport_Requesting.html) |
| The backup window can be set in days (`recovery_period_in_days`) in the pinned provider | [AWS provider 6.73.0, `aws_dynamodb_table`](https://github.com/hashicorp/terraform-provider-aws/blob/v6.73.0/website/docs/r/dynamodb_table.html.markdown) |
| Old file versions expire a set number of days after they were replaced, rounded up to midnight UTC; copying is the safe way to restore one | [S3 lifecycle rules](https://docs.aws.amazon.com/AmazonS3/latest/userguide/intro-lifecycle-rules.html) |
| HTTP APIs, user pools, and distributions can be limited by tag; CloudFront access controls and header policies only by ID, and creating them not at all; log delivery and log resource policies take no resource; Unsubscribe lists the topic | [Service authorization reference](https://docs.aws.amazon.com/service-authorization/latest/reference/reference_policies_actions-resources-contextkeys.html) |
| A job's subject is `environment:NAME` if it names one, else `pull_request` for that event, else the branch | [GitHub: OpenID Connect reference](https://docs.github.com/en/actions/reference/security/oidc) |
| The simulator carries nothing out, covers a role's policies and the project's service control policies, and can differ from the live service. Its summary shows the strictest result of all resources, so each resource's own result must be read | [SimulatePrincipalPolicy](https://docs.aws.amazon.com/IAM/latest/APIReference/API_SimulatePrincipalPolicy.html), [EvaluationResult](https://docs.aws.amazon.com/IAM/latest/APIReference/API_EvaluationResult.html) |
| Policies, policy versions, certificates, and CloudFront functions can be limited by exact resource. `DescribeUserPoolDomain`, `GetLogDelivery`, and list calls take none | [Service authorization data](https://servicereference.us-east-1.amazonaws.com/) (`iam`, `acm`, `cloudfront`, `cognito-idp`, `logs`) |
| Listing a role's policies returns names and ARNs, not contents | [ListAttachedRolePolicies](https://docs.aws.amazon.com/IAM/latest/APIReference/API_ListAttachedRolePolicies.html) |
| Reading or changing a sign-in provider is checked against the user pool. Reading log entries, alarms, schedules, and subscriptions can be limited by resource | [Service authorization data](https://servicereference.us-east-1.amazonaws.com/) (`cognito-idp`, `logs`, `cloudwatch`, `scheduler`, `sns`) |
| Certificates can be limited by tag | [ACM and IAM](https://docs.aws.amazon.com/acm/latest/userguide/security_iam_service-with-iam.html) |
| A plan's JSON marks each value that is not known yet (`after_unknown`) | [OpenTofu: JSON output](https://opentofu.org/docs/internals/json-format/) |
| A certificate's details name what uses it | [CertificateDetail](https://docs.aws.amazon.com/acm/latest/APIReference/API_CertificateDetail.html) |
| The provider ignores attachments that it does not manage, unless `managed_policy_arns` is set. Its certificate lookup opens only certificates for the asked name | [AWS provider 6.73.0, `aws_iam_role`](https://github.com/hashicorp/terraform-provider-aws/blob/v6.73.0/website/docs/r/iam_role.html.markdown) and its source for `aws_acm_certificate` |
| S3 answers 412 to a write with `If-None-Match` when the file exists | [Conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html) |
| Without the right to list, S3 answers 403 for a missing file even if reading is allowed. So stored files are checked with the simulator | [GetObject](https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html) |
| S3 can require `If-None-Match` for every upload by a condition. Then a copy inside the bucket is refused in any case. In a bucket with versions, the name counts as free after a delete mark, and no CI role may delete these files | [Enforcing conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html), [Conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html) |
| `Unsubscribe`: the SNS guide says that IAM does not restrict it, because it needs no authentication. The API page says that a subscription can be set to need it. The authorization reference lists the topic as its resource. **They disagree** | [SNS guide](https://docs.aws.amazon.com/sns/latest/dg/sns-using-identity-based-policies.html), [Unsubscribe](https://docs.aws.amazon.com/sns/latest/api/API_Unsubscribe.html), [authorization reference](https://docs.aws.amazon.com/service-authorization/latest/reference/list_sns.html) |
| `CreateFunction`: no resource, only tag conditions. A function's name and a header policy's name must be unique in the project | [Authorization reference](https://docs.aws.amazon.com/service-authorization/latest/reference/list_amazoncloudfront.html), [CreateFunction](https://docs.aws.amazon.com/cloudfront/latest/APIReference/API_CreateFunction.html), [CreateResponseHeadersPolicy](https://docs.aws.amazon.com/cloudfront/latest/APIReference/API_CreateResponseHeadersPolicy.html) |
| A tag condition sees a tag only when the resource has it. `GetDistribution` can answer both "access denied" and "not found" | [IAM condition keys](https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_condition-keys.html), [GetDistribution](https://docs.aws.amazon.com/cloudfront/latest/APIReference/API_GetDistribution.html) |
| When it deletes a distribution, the provider asks for it until the answer is "not found". Any other error stops it | [AWS provider 6.73.0, `distribution.go`](https://github.com/hashicorp/terraform-provider-aws/blob/v6.73.0/internal/service/cloudfront/distribution.go) |
| Required reviewers work for public repositories | [GitHub: deployments and environments](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments) |
| A workflow that names an environment that does not exist creates it, without rules | [GitHub: managing environments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments) |
| A waiting run is replaced by the next one, unless the group uses `queue: max` | [GitHub: concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) |

Prices are in [the plan](plan.md#cost-impact), with their sources.

### Not verified

| What | How it is settled |
|------|-------------------|
| What the browser receives when the function refuses an Amazon sign-in. Other projects report a return to the site with the function's text in it; AWS's page does not describe it | The trial in quickstart. The page does not depend on the text ([sign-up contract](contracts/sign-up.md)) |
| That no name or address of a refused person is in CloudTrail's entry for the return from Amazon. AWS gives no example of that entry | The owner looks at the event history after the trial |
| Whether IAM limits `sns:Unsubscribe` at all, and whether it works when limited to a topic | Only a release that replaces an alert subscription. Nothing relies on it (row 11) |
| The exact form of an API's tag address in the fence | The separation check |
| What AWS answers a role limited by tag about a deleted distribution. The policy simulator, asked without tags, says "denied" | Only a deletion. Nothing planned makes one (R16) |
| That the names of CloudFront access controls are unique. AWS says only that one "with the specified parameters already exists" | Not needed: the distribution must use the one that is found (R16) |
| That a certificate's details name a CloudFront distribution (the page says "AWS resources"). The right is narrowed either way | Not needed |
| That reading a certificate works when limited by tag, as AWS documents | The first dev release after the change |
| That Cognito refuses for a missing right before it looks whether the provider exists. If not, the answer is "not found", which fails | The first run of part A |
| That each service accepts "remove a tag that is not there" without an error. Nothing can change either way | Only if an attempt is wrongly allowed |
| That the preview of `infra/bootstrap` prints no note about the fence's attachment. It could show the fence's name only | The first pull request that changes `infra/bootstrap` after the fence |
| That the simulator applies a function role's boundary by itself. If not, it can only report too much as allowed | The first run of part B |
| That file versions are removed on the day they expire. AWS does it in the background and promises no time | 31 days leaves about 3 days inside FR-023 |
| This month's real bill for dev | The owner compares it with the estimate in AWS Billing |
