# ADR 0014: CI plan roles may decrypt the two test-user entries

- **Status**: Accepted (the owner chose this option on 2026-11-30)
- **Date**: 2026-11-30

## Context

The test users' sign-in details are `SecureString` parameters created by OpenTofu (VI.2),
and the CI plan roles were denied all decryption. The write-only argument keeps the values
out of state, but AWS provider 6.73.0 still reads every parameter with decryption. Once the
entries existed, every pull request preview and release plan was therefore expected to
fail. This comes from the provider's code and AWS's documentation; it has not been
observed in AWS.

## Decision

Keep Parameter Store. The decryption denial now excepts exactly two parameters,
`/hs-ssom/dev/test-users/1` and `/2`, matched by the encryption context that Parameter
Store gives KMS. The roles are given no KMS Allow: the AWS-managed `aws/ssm` key already
allows decryption through Parameter Store. This replaces "plan roles are denied
`kms:Decrypt`" in [ADR 0011](0011-infrastructure-foundations.md). [ADR 0024](0024-plan-roles-read-function-variables.md)
later also excepted dev functions' environment variables.

## Accepted risk

Code in a pull request from this repository runs with the pull request plan role, so it
could read both test passwords and print them in public logs. Fork pull requests get no
AWS access. The `main` plan role has the same access. Therefore:

- The accounts are only for tests, in `dev`, and hold only disposable data.
- Their passwords are unique and used nowhere else.
- If a password may have been exposed, the owner changes it and updates the entry.

## Still to prove

That plans succeed once the entries exist, that state holds no value, and that the plan
roles cannot decrypt any other parameter (V8).

## Alternatives

Secrets Manager (a monthly charge per secret, a new service, and its own checks); removing
the denial altogether; creating the entries outside OpenTofu (not allowed by II.1).
