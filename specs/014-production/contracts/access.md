# Contract: Who Can Reach What

"Dev's roles" are the three CI roles of today: pull requests, dev's plan, and dev's release. Rights are defined in
`infra/modules/ci-access`, used by both bootstrap roots ([R2](../research.md), [R4](../research.md)).

## Production's roles

| Role | Trusts exactly | May |
|------|----------------|-----|
| Plan | Jobs in the environment `prod-plan` | Read production's settings and state, hold its state lock, read `builds/`, write `plans/prod/`. Decrypt only production's two Amazon entries and its functions' settings |
| Release | Jobs in the environment `prod` | What dev's release role may, on `hs-ssom-prod-*` and production's tags. Write production's state and `builds/prod/`, read `builds/tested/` |

Both are denied, as dev's are: reading people, courses, files, notes, or logs; switching roles; changing CI roles,
the budget, the state bucket, or either bootstrap state. The release role gets no analytics rights, no right to
delete old versions of files, and no right to delete anything under `builds/`.

Production's permissions boundary (the most any production function can do) names only `hs-ssom-prod-*`, and user
pools with production's tags. It has no export or analytics rights.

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
| Read any distribution | Only with dev's tags, where AWS supports it |
| End any alert subscription | Only of dev's topics. If AWS refuses that in practice, the right is removed, and a dev teardown leaves the subscription to the owner |
| Read and change every HTTP API in the Region | The same, **minus** production's API and its tags (fence) |
| Change any CloudFront access control or header policy | The same, minus production's (fence) |
| Anything on production's user pool or distribution | Denied by the fence as well |
| New | Dev's release may write `builds/tested/`, never replace or delete there |

The fence is a policy made by production's bootstrap and attached to dev's three roles. It holds IDs, so it exists
only after the first production release. A second one, on production's roles, protects dev from the start. After a
dev teardown and rebuild, dev has new IDs and the owner runs the production bootstrap again.

## What cannot be ruled out

**The owner must accept this list before the first production release (FR-015).** Accepted on: 2026-12-22. If
building adds to the list, the owner must accept the addition too.

| # | What remains | Why | What limits it |
|---|--------------|-----|----------------|
| 1 | Until the fence is added, dev's release could change production's new API and CloudFront policies | Their IDs do not exist before the first release | Minutes to hours, no real data, names not switched, no dev release in that time |
| 2 | Dev's release can create further CloudFront access controls and header policies, and log deliveries, and can change log deliveries and log access rules in the whole project | AWS lets none of these be limited to a resource | Only code on `main`, after the owner's approval of a dev release |
| 3 | List calls show that production's resources exist: names, and in some lists settings | AWS gives list calls no narrower form | No stored data or secret is in them. Checked in the separation check |
| 4 | Whoever controls dev's pipeline makes the bundle that production later runs | Production runs what dev tested (FR-009) | Bundles cannot be replaced, the checksum is compared, and the code is on `main` |
| 5 | A spend limit, or a stop of the project, affects both | One AWS project | The alert at USD 5. The owner decides whether to set a spend limit |
| 6 | Cognito sends at most **50 emails a day** for both together. Dev tests could use them up, and the owner could then not reset a production password that day | A fixed limit of AWS's built-in sender | Production has one user. Spec 015 plans another sender |
| 7 | Requests per second at Cognito, API Gateway, and DynamoDB, and the number of Lambda functions running at once, are shared | Limits are per AWS project | Each function has a reserved share: 47 for each environment, together 94 of 400 |
| 8 | Both environments' state is in one bucket. Dev's roles can list the names in it | The bucket is shared bootstrap (IX.6) | Reading and writing is limited by name |

## Separation check

`scripts/separation-check.ts` tries each "No" in the tables, with the real role, and passes only if AWS says
"denied". It runs in a job started by hand: as dev's release and dev's plan from `main`, and as a pull request
from a practice pull request that is then closed. Every attempt to change is chosen so that it would do nothing if it
were wrongly allowed, for example a change with an outdated version mark. It prints the attempt's name and
"refused" or "ALLOWED", and no ID.
