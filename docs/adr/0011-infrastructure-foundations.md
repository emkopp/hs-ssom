# ADR 0011: Infrastructure foundations and CI permission limits

- **Status**: Accepted (confirmed by the owner on 2026-11-29, including the limits below)
- **Date**: 2026-11-29

## Context

Writing the first OpenTofu code required choices that the plan did not cover, and a review
of the CI permissions found gaps in the planned rules.

## Decision

- **CI roles may not switch roles** (`sts:AssumeRole` is denied). Otherwise the deploy
  role could create a dev role that trusts itself, assume it, and read dev table items,
  escaping its own denial.
- **Stored data is denied explicitly** to every CI role, and plan roles are also denied
  `kms:Decrypt`, because reading an encrypted parameter would otherwise reveal its value.
  [ADR 0014](0014-plan-roles-decrypt-test-user-entries.md) later excepted the two
  test-user entries.
- **The permissions boundary covers dev only** (`hs-ssom-dev-boundary`), so a dev role can
  never reach another environment's resources. Prod would need its own.
- **Policies are written as plain data** in `infra/bootstrap/ci.tf` and checked offline by
  `tofu test` with stand-in AWS data.
- **State bucket name** uses a random suffix, not the account ID. Environments receive the
  name at `tofu init`.
- **No paid protections**: no customer-managed keys, access logs, or WAF. Each Trivy
  exception sits beside its resource with the reason. The alarm topic is unencrypted
  because CloudWatch cannot publish to one encrypted with the free AWS-managed key.

## Accepted limits

- The deploy role can change the code of dev functions, so whoever controls a release can
  reach dev data indirectly. The same is true of any deploy pipeline.
- It can create or edit a dev role to trust an outside AWS account. That account would get
  at most what the boundary allows, including dev table items. AWS offers no condition to
  prevent this while still letting the role manage trust.
- Some grants are wider than this project because AWS identifiers are random or the action
  takes no resource: every HTTP API in the Region, any SNS subscription (unsubscribe),
  CloudFront access controls and header policies, log delivery and log resource policies.
- Added after the first release (approved by the owner on 2026-11-29): AWS lists no
  resource for creating a CloudFront distribution or function, so those two grants use
  `"*"`, limited only by the required `project` and `environment=dev` tags. The new
  function's name is no longer restricted at creation. Changing, publishing, tagging, and
  deleting functions stay limited to `hs-ssom-dev-*` names.
- The deploy role trusts any job that names the `dev` GitHub environment. Its approval and
  `main`-only rules in GitHub are the real gate, so they must exist before the role does.
- On 2026-12-22 the owner accepted that production will share this AWS project.
  [ADR 0027](0027-separating-production-from-dev.md) changes the limits above: several are
  narrowed, and a fence around each environment comes with production's setup. The rules are
  now written in `infra/modules/ci-access`.

## Alternatives

A broad AWS managed policy for CI (simpler, but allows far more, including reading data);
leaving role switching unrestricted; one boundary for all environments.
