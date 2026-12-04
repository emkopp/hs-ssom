# ADR 0017: Own domain, with a certificate from ACM in us-east-1

- **Status**: Accepted (approved by the owner on 2026-12-04, as constitution III.5 requires)
- **Date**: 2026-12-04

## Context

Dev is to be reached at `dev.hs-ssom.org`
([spec](../../specs/002-custom-domain/spec.md)). That needs a certificate, which proves the
site's identity for HTTPS. CloudFront accepts an AWS Certificate Manager (ACM) certificate
only from `us-east-1`. The project's AWS guidance places Regional resources in `us-east-2`
and names only firewall and log resources as `us-east-1` exceptions. ACM is also new to the
stack.

## Decision

- Add ACM, for one public certificate for `dev.hs-ssom.org`, in `us-east-1`. Nothing else is
  created in that Region by this decision.
- Define it in `infra/bootstrap`, so it survives teardown. The owner applies it.
- Keep the domain's name records at Squarespace; the owner edits them by hand.

## Consequences

- No added AWS charge: ACM's documentation states none for certificates it manages.
- Renewal is automatic while the validation record stays at Squarespace.
- After every rebuild the owner updates the `dev` record, and removes it before a teardown.
- Inventories of the project must also look for certificates in `us-east-1`.
- CI roles gain read access to certificates there.

## Alternatives

- Delegating `dev` to Route 53: rebuilds would update records themselves, for a monthly zone
  charge and one more service.
- A certificate defined with dev: requested again at every rebuild.
- Another certificate provider: manual or scripted renewal.
