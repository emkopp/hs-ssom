# ADR 0024: CI plan roles may read dev functions' environment variables

- **Status**: Accepted (the owner chose this option on 2026-12-10)
- **Date**: 2026-12-10

## Context

Lambda encrypts each function's environment variables with KMS and decrypts them as the
caller, with the function's ARN as encryption context (`aws:lambda:FunctionArn`). The CI plan
roles are denied all decryption except four Parameter Store entries
([ADR 0014](0014-plan-roles-decrypt-test-user-entries.md)), so when they read a function,
Lambda returns it without its variables. CloudTrail shows one denied decryption per function
in each plan.

So every plan saw every function's variables as missing, and every release rewrote them,
even with no code change. Each plan also printed the variables in full, in public Actions
logs: table ARNs with the account ID, bucket names with their random part, and the user pool
and app client IDs.

## Decision

- The decryption denial also excepts decryption whose context names a dev function
  (`arn:aws:lambda:<Region>:<account>:function:hs-ssom-dev-*`). As with ADR 0014, the roles
  are given no KMS Allow: the AWS-managed `aws/lambda` key already allows decryption through
  Lambda.
- The function module marks environment variables as sensitive, so plans show
  `(sensitive value)` in place of them, including when they really change.

## Accepted risk

Code in a pull request from this repository runs with the pull request plan role, so it could
read dev functions' variables and print them. They hold names and IDs, never secrets (VI.2).
Fork pull requests get no AWS access.

## Consequences

- A plan shows a function change only when its code or settings really change.
- A real change to a variable shows in the plan without its value; check it in the code.
- Release logs from before this change still contain the values. The owner may delete those
  runs.

## Alternatives

Hiding the values only (each release would still rewrite every function); leaving it as it
was; ignoring changes to variables in OpenTofu (would hide real changes).
