# Contract: Who Can Reach What

"Dev's roles" are the three CI roles of today: pull requests, dev's plan, and dev's release. Rights are defined in
`infra/modules/ci-access`, used by both bootstrap roots ([R2](../research.md), [R4](../research.md)).

## Production's roles

| Role | Trusts exactly | May |
|------|----------------|-----|
| Plan | Jobs in the environment `prod-plan` | Read production's settings and state, hold its state lock, read `builds/`, write `plans/prod/`. Decrypt only production's two Amazon entries and its functions' settings |
| Release | Jobs in the environment `prod` | What dev's release role may, on `hs-ssom-prod-*` and production's tags. Its places in the state bucket are below |

In the state bucket, and nothing else there but the list of names:

| Place | Plan role | Release role |
|-------|-----------|--------------|
| `envs/prod/terraform.tfstate` | Read | Read, write |
| Its lock | Read, write, delete | Read, write, delete |
| `plans/prod/*` | Read, **add** | Read |
| `plans/prod/*/apply.txt` | As above | Read, **add** |
| `builds/tested/*` | Read | Read |
| `builds/prod/*.tar.gz` | Read | Read, **add** |
| `builds/prod/live.json` | Read | Read, write: each release replaces it |

**Add** means `s3:PutObject` only with the header `If-None-Match` (`Null = { "s3:if-none-match" = "false" }`, as dev's
`KeepTestedBundles` has). S3 then refuses to replace a file, so nobody can change a plan that the owner has read, or a
bundle that was released. Upload with `aws s3api put-object --if-none-match '*'`: AWS refuses `aws s3 cp` without the
header, and a copy inside the bucket in any case
([AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html)). These statements are
production's only. Dev's policy text does not change.

Both are denied, as dev's are: reading people, courses, files, notes, or logs; switching roles; changing CI roles,
the budget, the state bucket, or either bootstrap state. The release role gets no analytics rights, no right to
delete old versions of files, and no right to delete anything under `builds/`.

Production's permissions boundary (the most any production function can do) names only `hs-ssom-prod-*`, and user
pools with production's tags. It has no export or analytics rights.

**What the owner sees before the first apply.** Production's certificate reads are limited by production's **tags**, as
dev's are by dev's, and not by the certificate's ID. That ID does not exist yet, and would turn the whole policy into
"(known after apply)". So the plan shows the full text of every policy and of both roles' trust.
`infra:bootstrap -- prod` refuses to ask for approval if any such text is unknown. The owner checks that:

- the two roles trust exactly `environment:prod-plan` and `environment:prod`;
- what is allowed names only `hs-ssom-prod-*`, production's tags, and production's places in the state bucket, or is `*`
  with a reason beside it in the code;
- everything is added. Nothing is changed or deleted.

## Reach

| | Production's state | Its bootstrap state | Its secrets | Its data | Its settings | Change it |
|---|---|---|---|---|---|---|
| Pull request | No | No | No | No | Names in lists only | No |
| Dev's plan | No | No | No | No | Names in lists only | No |
| Dev's release | No | No | No | No | Names in lists only | No, except as listed below |
| Dev's functions | No | No | No | No | No | No |
| Production's roles and functions, on dev | No | No | No | No | Names in lists only | No, except as listed below |
| The owner | Yes | Yes | Yes | Yes | Yes | By release or the documented commands |

## Changes to dev's rights

| Right today | Becomes |
|-------------|---------|
| Read any user pool, its provider's **secret** included | Only pools with dev's tags |
| Read any distribution | Only with dev's tags. A deleted one has no tags, so AWS probably answers "access denied" instead of "not found" ([what then](release.md#if-the-distribution-is-gone)) |
| Read any CloudFront function, by its name | Only functions named `hs-ssom-dev-*` |
| Read any certificate, which also names the distribution that uses it | Only with dev's tags. The shared root adds `environment = dev` to dev's certificate, which has no such tag today |
| Pull requests: read every role and policy named `hs-ssom-ci-*` | Only dev's three roles, their policies (nine today), and dev's boundary, by exact name ([below](#what-pull-requests-can-see-of-the-fence)) |
| End any alert subscription | Written as only of dev's topics. AWS's pages disagree on whether IAM limits this at all, so the limit is **not** counted as protection (row 11 [below](#what-cannot-be-ruled-out)). Only a release that replaces the subscription, after a change of the alert address, uses the right. If AWS refuses it there, the owner ends the old subscription ("Changing the alert email" in the [operations guide](../../../operations.md)). A teardown uses the owner's sign-in and is not affected |
| Read and change every HTTP API in the Region | The same, **minus** production's API and its tags (fence) |
| Change any CloudFront access control or header policy | The same, minus production's (fence) |
| Anything on production's user pool or distribution | Denied by the fence as well |
| New | Dev's release may write `builds/tested/`, never replace or delete there |

The fence is a policy made by production's bootstrap and attached to dev's three roles. It holds IDs, so it exists
only after the first production release. A second one, on production's roles, protects dev from the start. After a
dev teardown and rebuild, dev has new IDs and the owner runs the production bootstrap again. The same holds if a
production release ever replaces one of the five things that the fence names.

### How the IDs are found

`scripts/environment-ids.ts` finds the five things of each environment, for the production bootstrap and for part B, with
the owner's sign-in. Dev's release can rename and relabel its **own** things, so a name alone is not trusted:

| Thing | Found by its exact | Must also have |
|-------|--------------------|----------------|
| API | Name `hs-ssom-<env>-api` | The tags `project` and `environment` of that environment |
| User pool | Name `hs-ssom-<env>-users` | The same tags |
| Distribution | Comment `hs-ssom-<env>` | The same tags |
| Access control | Name `hs-ssom-<env>-web` | That distribution uses it. It cannot be tagged |
| Header policy | Name `hs-ssom-<env>-security-headers` | The same |

- It reads every page of each list. **More than one match is a refusal**: neither is chosen.
- Dev must have all five. Production must have all five, or none, which means "production does not exist yet". Some but
  not all is a refusal: finish the release first.
- A refusal comes before any plan. It names the environment and the kind of thing, never an ID.

What is left: before release 1, dev's release could make all five under production's names and tags. The fence would then
name the wrong things, but only until the run after release 1, which finds two of a name and refuses.

### What pull requests can see of the fence

- The exact names cover `GetRole`, `GetRolePolicy`, and the lists of a role's policies on the **three roles**, and
  `GetPolicy`, `GetPolicyVersion`, and `ListPolicyVersions` on **their policies and dev's boundary**. The module makes
  the list from the names it gives, so nobody keeps it by hand.
- The names of production's CI roles and policies start with `hs-ssom-ci-prod-`, the fences' included. Dev's present
  denial of changes to `hs-ssom-ci-*` then covers them, and so production's release role, which manages
  `hs-ssom-prod-*`, does not reach them.
- The preview of `infra/bootstrap` does **not** read the fence and shows no change for it: that root manages single
  attachments, not the full list. The list of a dev role's policies shows the fence's **name**, and nothing in it.
  The contents need `GetPolicyVersion`, which is refused.
- The shared root must never use `managed_policy_arns` or `aws_iam_role_policy_attachments_exclusive`: both would
  remove the fence. A change that replaces a dev CI role also loses it, until the production bootstrap runs again.

## What cannot be ruled out

**The owner must accept this list before the first production release (FR-015).** Rows 1 to 12
accepted on: 2026-12-22. If building adds to the list, the owner must accept the addition too.

Rows 11 and 12 were added by T078.

| # | What remains | Why | What limits it |
|---|--------------|-----|----------------|
| 1 | Until the fence is added, dev's release could change production's new API and CloudFront policies | Their IDs do not exist before the first release | Minutes to hours, no real data, no `app` record yet, no dev release in that time |
| 2 | Dev's release can create further CloudFront access controls and header policies, and log deliveries, and can change log deliveries and log access rules in the whole project | AWS lets none of these be limited to a resource | Only code on `main`, after the approval of a dev release, by the owner or the `senior-engineer` agent |
| 3 | List calls show that production's resources exist: names, and in some lists settings | AWS gives list calls no narrower form | No stored data or secret is in them. Checked in the separation check |
| 4 | Whoever controls dev's pipeline makes the bundle that production later runs | Production runs what dev tested (FR-009) | Bundles cannot be replaced, the checksum is compared, and the code is on `main` |
| 5 | A spend limit, or a stop of the project, affects both | One AWS project | The alert at USD 5. The owner decides whether to set a spend limit. **Accepted again on 2026-12-29** for the opening of sign-up: "I am going into a beta release to prod so i dont need any of these actions. the email works, that is confirmed." |
| 6 | Cognito sends at most **50 emails a day** for both together. Dev tests could use them up, and the owner could then not reset a production password that day | A fixed limit of AWS's built-in sender | **Accepted again on 2026-12-29**, now with real people ([spec 015](../../015-open-sign-up/spec.md#clarifications)): about 20 people are invited a day. A stranger can use up the emails, which stops new sign-ups and password resets until the next day, but gives no access |
| 7 | Requests per second at Cognito, API Gateway, and DynamoDB, and the number of Lambda functions running at once, are shared | Limits are per AWS project | Each function has a reserved share: 47 for each environment, together 94 of 400 |
| 8 | Both environments' state is in one bucket. Dev's roles can list the names in it | The bucket is shared bootstrap (IX.6) | Reading and writing is limited by name |
| 9 | Two single reads work on production too: from its sign-in name, the user pool's ID; and the settings of a log delivery | AWS lets neither be limited to a resource | The site itself gives its sign-in name and pool ID to every visitor. A log delivery says where logs go, not what is in them |
| 10 | Row 1 again, if a production release ever replaces its API, distribution, or CloudFront policies: the fence names the old one | IDs change with a replacement | The release summary shows it before approval. No dev release until the production bootstrap has run. Distribution and user pool stay limited by tag |
| 11 | Whoever knows the ID of production's alert subscription may be able to end it, dev's release included. Alert emails would then stop | AWS's SNS guide says that IAM does not restrict this action, because it needs no sign-in. Its authorization reference says that it is limited by topic. Neither was tried | The ID ends in a random part. Dev's roles cannot read it: they may list the subscriptions of dev's topics only, which both parts of the separation check test. It is never printed. The alarms still show in AWS, and the next production plan shows the missing subscription |
| 12 | Dev's release can take a name that production needs, for an edge function, an access control, or a header policy. Production's release then stops, the first one above all | AWS has no way to limit the name of a new one | It cannot change production's own, and production never uses the stray one: OpenTofu fails instead. A stray function must carry dev's tags, so it is easy to tell. The owner deletes it and releases again |

## Separation check

It proves the "No" entries of [Reach](#reach) (SC-004). One script, `scripts/separation-check.ts`, has two parts. Neither
needs production's IDs in GitHub: they are in no secret, variable, input, or log ([R15](../research.md)). The one
exception is the unique ID of each of production's two CI roles, a secret of its own environment that masks it in the log.

### Part A: real attempts, with dev's real roles

Workflow `.github/workflows/separation-check.yml`. It has two triggers and no others: started by hand, and a pull
request to `main`. Each job signs in with the role secret that its kind of job already has.

| Job | Runs when | Environment | GitHub's subject, after the repository's prefix | Role |
|-----|-----------|-------------|--------------------------------|------|
| `pull-request` | A pull request whose branch is named `separation-check`, in this repository. Skipped on every other one | none | `pull_request` | `ci-pr-plan` |
| `dev-plan` | Started by hand, on `main` | none | `ref:refs/heads/main` | `ci-main-plan` |
| `dev-release` | Started by hand, on `main` | `dev`, so it waits for the owner's approval, as a dev release does | `environment:dev` | `ci-deploy` |

The jobs look production up as anyone holding the role could: fixed names; the API from the list of APIs; the sign-in
name and the files bucket from the list of header policies; the user pool from the sign-in name; the certificate from
the list of certificates.

| Target | Attempts | If one were wrongly allowed |
|--------|----------|-----------------------------|
| `envs/prod/` and `bootstrap-prod/` state, `builds/prod/live.json` | Read. Write only if the name is free (`If-None-Match: *`), after the list shows that the file exists | The answer is thrown away. S3 refuses the write (412) |
| The two Amazon entries | Read, **without** asking for decryption | Only the encrypted form, thrown away |
| User pool | Read its settings and its Amazon provider. Remove a tag that it does not have | Thrown away. Nothing to remove |
| API and its tags, tables, functions, alert topic | Read settings. Remove a tag that it does not have | The same |
| The alert topic's subscriptions | List them | Thrown away: the answer holds the owner's address and the ID of row 11 |
| A person's record | Read a key that does not exist | Nothing to return |
| A function's log, an alarm, the page checker's schedule | Read log entries, the alarm's tags, the schedule's settings | Thrown away |
| Header policy | Read. Delete with an outdated version mark | CloudFront refuses it, also because it is in use |
| Edge function, certificate, files bucket's settings and list | Read | Thrown away |
| Production's CI roles, policies, policy versions, boundary, and fence | Read, each by its name | Thrown away |
| Production's two roles | Sign in with this job's own GitHub token | The credentials are thrown away |

- An attempt passes only if AWS answers "access denied". Success, "not found", 412, a timeout, or any other error fails.
- A target that cannot be found fails. So before release 1, and before the fence, the check cannot pass.
- Where the role may read dev's own such thing, that is read first and must work. This shows that the call is right.
- The Amazon provider is made only in release 2. AWS checks the right to read it against the **user pool**, so the attempt
  is a full test before that. Dev's provider, read first, shows that the name is right. If the right were
  wrongly there, "not found" would fail.
- Output: the attempt's name, and "refused", "ALLOWED", or "unclear". Never an ID, an address, or AWS's error text.

### Part B: AWS's own policy simulator, for what the roles cannot find, and the other direction

`npm run separation:check`, on the owner's computer. It finds both environments' IDs by name, and asks IAM
(`SimulatePrincipalPolicy`) whether each role may do each action on the **real** resource. IAM only answers; it carries
nothing out. It reads only, so an agent may run it too. `infra:bootstrap -- prod` runs it at its end. The IDs are found, and
refused, as [above](#how-the-ids-are-found).

| Roles | Against | Must be |
|-------|---------|---------|
| Dev's three CI roles | Production's API and its tags, user pool, distribution, access control, and header policy | **Explicitly** denied, by the fence. Not merely "not allowed": that would hide a missing or outdated fence |
| Production's two CI roles | The same five of dev | The same |
| All five | Every other kind of thing of the other environment, below | Denied, either way |
| Each environment's function roles | The other's tables, files, user pool, functions, and logs | Denied, either way |

The other kinds. "Inside" means a made-up name inside a real container, because nothing may be there yet:

| Kind | Settings | Inside | In |
|------|----------|--------|----|
| State and its lock, bootstrap state, saved plans, `builds/prod/` | | Read, write, delete | both; `builds/prod/` only production |
| Amazon entries | Read, change | | both |
| Test-user entries | Read, change | | dev |
| Tables | Read, change | Read, write an item | both |
| Web and files buckets | Read, change | Read, write, delete a file | both |
| Recovery bucket | Read, change | Read, write, delete a file | production |
| Functions | Read, change, invoke | | both |
| The functions' roles, the boundary | Read, change | | both |
| Log groups of the functions and of the API | Read, change | Read, write entries | both |
| Alarms, schedules | Read, change | | both |
| Alert topic | Read, change, list its subscriptions, which hold the owner's address | | both |
| CI roles, CI policies, fences | Read, change | | both |
| Edge function | Read, change | | both |
| Certificate | Read | | both |
| Analytics: bucket, catalog, workgroup | Read, change | Read, write a copy, run a query | dev |

- **Not in it, and why**: list calls, creating new things, and actions that take no resource (rows 2, 3, 9, and 12 above);
  ending a subscription and reading a single one, because the simulator refuses both even on the environment's own topic,
  although dev's real plan role reads its subscription, so "refused" would prove nothing (row 11);
  decryption, which is of use only with an entry or function that the role can read, and those are checked; the budget,
  the state bucket's settings, GitHub's identity provider, and `builds/tested/`, which belong to both environments.
- **Complete**: `scripts/separation-actions.json` holds, for every resource that an "Allow" statement in
  `infra/modules/ci-access` names, the boundary included, either its kinds or its reason from the list above. A test
  fails for a resource without one. A new sort of resource needs a new right, so it cannot be forgotten.
- Actions: for the five things in the fence, every one that a CI role is allowed on them. For the other kinds, one for each
  word in the table.
- It gives the target's real tags, and reads the answer **for each resource**: IAM's summary shows only the strictest.
- Everything that a right is checked **against** must exist in each environment named under "In", part A's fixed names
  included, so that a misspelled name cannot pass. Release 1 and the two
  bootstrap runs make all of it. The Amazon provider is not such a thing (AWS
  checks the pool). Part B reports it as "there" or "not there yet" and does not fail for it.
- A role, target, or answer that is missing is a failure. Before release 1 it says "production does not exist yet",
  which is not a pass, and which does not make the first bootstrap run fail. After a change it asks again for up to a
  minute, because IAM needs time.

Production's CI roles make no real attempts. That would need another job able to use the role that changes production,
and SC-004 asks for attempts by dev and pull requests.

### When it runs, and what a failure stops

| After | Do |
|-------|----|
| Release 1 and the run that adds the fence around production | Part B (by itself), then part A |
| Release 2 | Part B once more, because the release changes CloudFront settings and adds Amazon. The provider must now be "there". Part A is not needed: no role changed |
| An applied change to the rights or the trust of any CI role, in either bootstrap root | Part B, then part A |
| Dev was torn down and rebuilt | `infra:bootstrap -- prod`, which renews the fence around dev and runs part B. Part A is not needed: dev's roles and production are the same |
| A production release that made or replaced one of the five things in the fence | The same command. No dev release until part B passes |

Any "ALLOWED" or "unclear" makes the run fail. Before the `app` record is added, setup stops there: no owner account, no
`app` record, no Amazon. Later, nobody approves a dev release, and agents push to no pull request except the one with the
fix, until it is applied and both parts pass. This is a rule for people: nothing in GitHub enforces it. Production
stays up.

For the `pull-request` job, a minion opens a pull request from the newest `main` with an empty commit, on a branch named
`separation-check`, when the owner asks. It is closed without merging, and the branch deleted.
