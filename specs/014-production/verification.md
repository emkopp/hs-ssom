# Verification: Production

## Pull request 1, dev narrowed, 2026-12-22 (T006 to T013)

`npm run check`, `npm test`, and `npm run infra:check` were run again after the changes from review, with the results
below. Those changes touched tests and documents only, so the two plans were not repeated.

| Check | Result |
|-------|--------|
| Move of the rules into `infra/modules/ci-access` (T006) | Dev's policy texts, trust documents, boundary, and attachments, rendered before and after with stand-in values, are byte-identical. Plan of `infra/bootstrap` after the move: 38 resources, no change |
| `npm run check` (format, lint, types) | Pass, exit 0 |
| `npm test` | 3,355 tests in 82 files pass, exit 0 |
| `npm run build` | Pass |
| `npm run infra:check` | All infrastructure checks pass, exit 0. `tofu test` of `infra/bootstrap`: 35 runs pass. The deprecation warnings of `infra/envs` were not looked at |
| Read-only plan of `infra/bootstrap` | 0 to add, 8 to change, 0 to destroy or replace: 5 policies, the budget, the state bucket's lifecycle rules, and the tags of dev's certificate |
| Read-only plan of dev | No changes |
| Policy sizes | Largest `ci-dev-read`, 5,774 of 6,144 characters (was 5,191). No split needed. The deploy role has 6 policies of at most 10 |
| Tags that the new conditions need | Dev's user pool, distribution, edge function, and alert topic have `project` and `environment = dev`. Dev's certificate has `project` only; the change to `infra/bootstrap` adds the other |
| AWS's policy simulator on the new texts (stand-in account) | 221 questions about what each narrowed right allows of dev's and refuses of production's. 219 as intended. The other 2 are below |
| Allowed resources in the module (after review) | In both environments no allowed resource matches a thing of the other, and the actions allowed on `*` equal a written list. On a scratch copy, both runs failed with the alarm pattern widened, with the schedule pattern widened, and with one action added on `*` |
| Cost | USD 0 added. Nothing is stored under `builds/` until pull request 3. The budget changes from USD 1 to USD 5, as plan.md says |
| Private values in changed files | None found |

**Open: `sns:Unsubscribe`.** AWS's authorization reference says that the action is limited by topic, and the rule
is written so. AWS's policy simulator instead treats it as taking no resource: it refuses it under that rule, on
the topic and on a subscription of it. If the service does the same, dev's release can no longer end a
subscription, which it would do only when a release replaces or removes the alert subscription, for example after
a change of the alert address. The access contract allows for that ("the right is removed"). A normal release does
not call it, so a release will not show which is true.

AWS's sources disagree. The [SNS guide](https://docs.aws.amazon.com/sns/latest/dg/sns-using-identity-based-policies.html)
says that IAM does not restrict this action at all, because it needs no authentication; then the release can
still end a subscription, and the limit to dev's topic has no effect. No real refusal has been seen. The statement
stays as it is.

**Not checked.** The narrowed rights with the real roles: only the preview of a pull request and a full release
after the owner has applied `infra/bootstrap` show that (T015). Whether reading a certificate limited by tag
works, as research R15 lists. The simulator can differ from the live service, and was not given the permissions
boundary or the project's service control policies.
