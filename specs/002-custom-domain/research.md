# Research: Own Domain Name

Documentation read on 2026-12-04. Items marked **Unproven** are checked during the work; see
[plan.md](plan.md#unproven-items).

## R1. Where the certificate lives

- **Decision**: One public certificate for `dev.hs-ssom.org` from AWS Certificate Manager
  (ACM), in `us-east-1`, defined in `infra/bootstrap`.
- **Rationale**: CloudFront requires an ACM certificate to be in `us-east-1`
  ([requirements](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html)).
  `infra/bootstrap` survives teardown (FR-015), and the owner already applies it from `main`
  (constitution II.5). The owner chose this place on 2026-12-04. The AWS project's published
  rules permit certificate actions in `us-east-1`
  ([rules](https://docs.aws.amazon.com/accounts/latest/reference/scps-and-rcps-for-projects.html)).
- **Alternatives**: In `infra/envs/dev`: a rebuild would request it again. A new long-lived
  root: needs changes to II.2 and II.5. A bought or imported certificate: cost, and no
  automatic renewal.
- **Needs approval**: a new service (III.5) in a Region that the project guidance names only
  for firewall and log resources. [ADR 0017](../../docs/adr/0017-own-domain-and-certificate.md).
- **Unproven** (U1): that this account accepts the request.

## R2. Proving ownership and renewing

- **Decision**: DNS validation. The owner adds one CNAME record at Squarespace and leaves it
  there for good.
- **Rationale**: ACM renews the certificate automatically while it is in use and the record
  stays ([validation](https://docs.aws.amazon.com/acm/latest/userguide/dns-validation.html)).
  A request that is not validated within 72 hours times out.
- **Consequence**: OpenTofu does not wait for validation, so applying bootstrap never hangs.
  Public DNS shows no CAA records for the domain (looked up 2026-12-04), so nothing there
  blocks Amazon from issuing.
- **Alternatives**: Email validation: renewal needs a person, and the domain has no mail.

## R3. Name records

- **Decision**: Records stay at Squarespace (owner's choice). Two CNAME records: the
  validation record, and `dev` pointing at the distribution's assigned name.
- **Rationale**: No cost, and the apex, `www`, and the no-mail declaration are untouched.
- **Consequence**: The `dev` record changes after every rebuild, by hand.
- **Alternatives**: Delegating `dev` to Route 53 (monthly zone charge, automatic updates).
- **Unproven** (U4): what to type in Squarespace's host field. Its help pages did not say
  whether the domain suffix is added automatically; a public lookup confirms each record.

## R4. How dev finds the certificate

- **Decision**: `infra/envs/dev` looks up the issued certificate by domain name.
- **Rationale**: Its identifier contains the account ID, which stays out of the repository.
  The lookup also fails the plan clearly if the certificate is missing or not yet issued.
- **Alternatives**: A variable or CI secret: one more thing to set after each change.
  Reading bootstrap state: dev roles must not read it.
- **Unproven** (U2): the exact read actions the lookup and the distribution update need.
  CloudFront's documentation requires permission to use the certificate but lists no
  actions.

## R5. Attaching the name to CloudFront

- **Decision**: Add the alternate domain name and certificate, with SNI and minimum TLS
  policy `TLSv1.2_2021`.
- **Rationale**: SNI has no extra charge in the documentation; dedicated IP addresses do
  ([SNI](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-https-dedicated-ip-or-sni.html)).
  A custom certificate also allows a minimum TLS version, which the default one does not.
- **Unproven** (U3): CloudFront refuses a name that another distribution already has. The
  documentation read does not say what happens when the DNS record already points at this
  distribution, or still points at a deleted one. The teardown steps remove the record first.

## R6. Sending the old address to the main one

- **Decision**: Extend the existing CloudFront Function on the web files: a request whose
  `Host` is not the main address gets a **302** to the same path and query on the main
  address. `/api/*` is not redirected.
- **Rationale**: No new resource. A temporary redirect is not cached for good by browsers,
  so the way back works. API calls come from pages, which are already redirected.
- **Alternatives**: A permanent (301) redirect: hard to undo. A second distribution: more to
  run. A redirect in the web app: loads a second copy of the site first (FR-003).
- **Unproven** (U5): rebuilding the query string exactly. Sign-in does not depend on it,
  because the callback will only be registered on the main address.

## R7. Order of the switch

- **Decision**: Two releases. First the domain is **attached** (both addresses work); then it
  is made **main** (sign-in, page checker, release tests, redirect).
- **Rationale**: Each step is checked before the next depends on it, and undoing the second
  keeps the first.
- **Alternatives**: One release: if the record or certificate is wrong, sign-in and the
  redirect break together.

## R8. Secure-connection rules and other names

- **Decision**: Stop sending `includeSubDomains` in the HSTS header (the browser rule that
  says "use only HTTPS").
- **Rationale**: Sent by `dev.hs-ssom.org`, it would not affect `hs-ssom.org` or sibling
  names ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Strict-Transport-Security)),
  but it would cover every name below `dev.hs-ssom.org`. Nothing there needs it (FR-008).

## R9. Knowing when it breaks

- **Decision**: The existing page checker and `landing` alarm test the main address.
- **Rationale**: A wrong or missing record, or an expired certificate, fails the check
  (FR-010) with no new resource.
- **Gap**: No warning before expiry. Renewal is automatic while the validation record
  stays.

## R10. Cost

ACM's documentation states: "You are not subject to an additional charge for SSL/TLS
certificates that you manage with AWS Certificate Manager"
([overview](https://docs.aws.amazon.com/acm/latest/userguide/acm-overview.html)). The
certificate pricing page itself was not read. Records at Squarespace add no AWS charge.
