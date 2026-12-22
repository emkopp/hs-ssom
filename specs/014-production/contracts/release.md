# Contract: Production Release

Workflow `.github/workflows/release-prod.yml`. It replaces nothing: `release.yml` still releases dev, and gets one
new step ([below](#what-devs-release-adds)).

## Start

By hand only (`workflow_dispatch`), from `main`, with one input:

| Input | Rule |
|-------|------|
| `version` | A full commit ID (40 characters). No short IDs, names, or "latest" |

There is **no** input that relaxes a rule. No other trigger is allowed in the file: a unit test reads it and fails
if it finds `push`, `schedule`, `workflow_run`, `workflow_call`, or an override.

Runs share one concurrency group with `queue: max` and never cancel each other, so they run one after another.

## Jobs

| Job | Environment | Does |
|-----|-------------|------|
| `check` | none, no AWS | Refuses unless every rule below holds |
| `plan` | `prod-plan` | Fetches the bundle, plans, guards, saves the plan, writes the summary |
| `release` | `prod`, waits for the owner | Applies the saved plan, publishes, checks the live site, records the result |

### `check`: when a version is refused

| Rule | Message |
|------|---------|
| The run was started, and re-started, by the repository's owner on `main` | Only the owner can release production, from main |
| `version` is a commit of `main` | That version is not on main |
| A `release.yml` run for that commit, on `main`, has the checks job and the step "End-to-end tests" with the result **success**, in the same attempt | That version has no full dev run. A fast release does not count |
| Or: production has already run that version (checked in `plan`, where the bucket can be read) | as above |
| GitHub's answer is missing or unclear | The dev run could not be checked, so the release stops |

### `plan`

1. Check out `version` in one folder and the newest `main` in another.
2. Fetch `builds/prod/<version>.tar.gz`, or else the tested bundle that `check` named. Compare its checksum.
3. Refuse if `version`'s compatibility number is lower than the live one: "This version cannot run any more: ..."
4. `tofu plan` for `infra/envs/prod` of `version`, with the bundle's files, against production's state. Its output
   goes to a private file, not to the log.
5. The guard of `main` reads the plan. It refuses:
   - deleting, replacing, or forgetting the user pool, a table, or the files bucket;
   - switching off deletion protection, continuous backup, or file versions, or shortening their time;
   - a plan made with `preview_only`.
6. Save the plan, a readable copy of it, and the bundle at `plans/prod/<run>-<attempt>/`, which expires after 7 days.
7. Write the public summary: the version, the version now live, and one line for each change with **resource
   address and action only**. It ends with the command that shows the full plan.

### `release`

1. After the owner's approval: fetch, compare the checksum given by `plan`, and apply **that** plan. If production
   changed after it was made, OpenTofu refuses it: "Production changed. Start a new release."
2. Publish the web files with the script of `version`.
3. Check the live site ([below](#checks-of-the-live-site)).
4. Keep the bundle at `builds/prod/<version>.tar.gz` if it is not there, and write `builds/prod/live.json`.
5. Always: a summary of which steps were done.

If a step fails, the run is red and nothing is undone by itself. The owner starts the release again or puts back the
previous version. Both are ordinary releases.

## Checks of the live site

Without signing in, with retries for up to about 5 minutes:

| Check | Expect |
|-------|--------|
| `https://hs-ssom.org/` | The home page |
| `http://hs-ssom.org/privacy` and `http://www.hs-ssom.org/privacy` | End at `https://hs-ssom.org/privacy` |
| `https://www.hs-ssom.org/privacy?check=1` | Ends at `https://hs-ssom.org/privacy?check=1` |
| The assigned address, `/privacy?check=1` | The same. The address is not printed |
| `https://hs-ssom.org/api/me` without a token | 401 |
| `https://hs-ssom.org/config.json` | Valid, with `signUp` equal to `closed` |
| The public sign-up call of Cognito, with a made-up name at `.invalid` | Refused |

In the first release, before the names are switched, the same checks run at the assigned address and the ones about
names are listed as "not yet". A test makes sure that this can happen only while the setup stage is `attached`.

## What dev's release adds

After "End-to-end tests" succeed, one step keeps the tested bundle:
`builds/tested/<commit>/<run>-<attempt>.tar.gz`, with `dist/lambda`, `apps/web/dist`, and its checksum, and without
the plan. It is written only if the name is free (S3's `If-None-Match`). It never runs in a fast release.

## What may be printed

The account number, assigned addresses, bucket names, sign-in address, IDs, and emails are never printed (FR-033).
Values that a step must use are masked in the log first. Applying prints addresses and actions only; its full
output is saved beside the plan. On an error, the log gives the resource's address and the error's type, and the
command that shows the rest.
