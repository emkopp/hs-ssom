---
name: merge-and-release
description: Merge a pull request that passed its checks and release it to dev, then tell the owner about any work left for their own computer. For the senior-engineer agent only. Never for production.
argument-hint: "Pull request number"
user-invocable: true
disable-model-invocation: false
---

Merge pull request `$ARGUMENTS` and take its release to dev as far as the rules allow
(constitution II.6 and VII.7). If you are not the `senior-engineer`, stop and hand this over.

The commands use the owner's GitHub sign-in, so GitHub will not stop you from going too far.
These rules have to.

## Never

- Approve, start, or re-run a production release, or anything that waits for an environment
  other than `dev`.
- Tick **Allow deleting or replacing the user pool or a table**, or start a run with
  `allow_data_replacement`. Only the owner may lose data (ADR 0016).
- Run `infra:bootstrap`, `infra:destroy`, `infra:rebuild`, or `tofu apply`, or change GitHub
  settings, secrets, or DNS.
- Use `--admin`, or go around a failed or missing check.

## 1. Is it ready?

```sh
gh pr view <n> --json state,isDraft,isCrossRepository,baseRefName,headRefOid,mergeStateStatus,title,body,files
gh pr checks <n>
```

Go on only if all of these are true. Otherwise do not merge: say what is missing.

- It is open, not a draft, into `main`, from this repository, with `mergeStateStatus` `CLEAN`.
- `gate` passed on the present head commit.
- If it is high-risk (constitution VII.8; the file list and the description show it), you reviewed
  it once and the problems you found are fixed. Commits after the review need another look only if
  they add a new high-risk change. Any other pull request needs no review.
- Nothing in it still waits for the owner: a constitution amendment, a new or changed ADR, a
  cost, or page wording that they have not approved.
- It does not change the agents' own powers: `.claude/`, `CLAUDE.md`, or the constitution. The
  owner merges those.

## 2. What must the owner do on their own computer?

Read the description and the file list before merging, because this decides how far you may release.
Open the diff only of files that point to such work. Look for: `infra/bootstrap` or a module that it uses, such as `infra/modules/ci-access`; a new
secret or GitHub setting; a DNS record; stored values such as the Amazon credentials; owner
commands such as `npm run people`; and steps that the description or the task list names.

For each, note whether it comes **before** the release is approved or after it.

## 3. Merge

Take the marker from the description (VII.6): `[skip ci]`, `[fast ci]`, or none. If it is not
clear, or does not fit the change, use none. The marker goes in the title only.

```sh
gh pr merge <n> --squash --match-head-commit <commit that gate passed on> \
  --subject "<title> (#<n>)<space and marker, if any>" --body "<short summary>"
```

- `--match-head-commit` refuses the merge if anything was pushed since you looked.
- Write the body yourself. A skip marker anywhere in the message would stop the release, so the
  body must not contain one.

With `[skip ci]` there is no release: go to step 6.

## 4. Stop here if the owner goes first

If step 2 found work that comes before the release, do **not** approve it. Tell the owner now,
using step 6. When they say it is done, the waiting run holds a plan made too early: cancel it,
wait until it has ended, then re-run **all** jobs. Never re-run only the failed ones, which
would reuse the old plan.

```sh
gh run cancel <run>
gh run rerun <run>
```

## 5. Approve the release to dev

Find the run of the merge commit, and wait until it asks for approval:

```sh
gh run list --workflow release.yml --commit <merge commit> --json databaseId,status,attempt
gh run view <run> --json status,conclusion,jobs
```

The **Plan dev** step shows only a summary, because the log is public. If it lists anything
other than `last_modified` and `source_code_hash` on functions, read the full saved plan before
you approve, as `docs/setup.md` "Reading a release's saved plan" shows. Quote no value from it,
and delete the folder afterwards. If you cannot read it, leave the release waiting and tell the
owner. Approve only if every change in it follows from this pull
request, and nothing is destroyed or replaced that the description did not name. If not, leave
it waiting and tell the owner.

Then look at what is waiting. There must be exactly one environment, and its name must be `dev`:

```sh
gh api repos/{owner}/{repo}/actions/runs/<run>/pending_deployments --jq '.[].environment | {id, name}'
gh api -X POST repos/{owner}/{repo}/actions/runs/<run>/pending_deployments \
  -F "environment_ids[]=<id of dev>" -f state=approved \
  -f comment="Approved by the senior-engineer agent for #<n>"
```

Follow the run to its end, and read the result of each step: apply, publish, smoke test, and
end-to-end tests.

If a step fails, read the log and report it. You may re-run all jobs **once**, and only for a
clearly temporary cause, such as a network timeout. Do not merge a fix or a revert without its
own review. Approve no other release until dev works again.

## 6. Report

Start with one of these: **Released to dev**, **Merged, nothing to release**, **Merged, waiting
for you**, **Release failed**, or **Not merged**. Then give:

- the pull request, the commit on `main`, the marker used, and the run;
- the plan's counts, and the result of each release step;
- **what the owner must do**: every step in order, with the exact command, where to run it, what
  to expect, and which step the release waits for. Write "Nothing" if there is nothing;
- what this release did not prove.

The logs and the repository are public. Keep account IDs, bucket names, addresses, and email
addresses out of the report, comments, and commit messages.
