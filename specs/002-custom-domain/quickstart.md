# Quickstart: Proving the Domain Works

Owner steps and checks, in order. Only the owner changes AWS or Squarespace
(constitution II.6). Stages: [data-model.md](data-model.md#domain-stage-dev-setting).
Expected answers: [contracts/domain.md](contracts/domain.md). Full commands belong in
`docs/operations.md`.

## Prerequisites

- [ADR 0017](../../docs/adr/0017-own-domain-and-certificate.md) accepted.
- Access to the domain's DNS settings at Squarespace.
- A signed-in AWS profile, as in the [operations guide](../../docs/operations.md).

## Step 1: Certificate (after the first change is on `main`)

1. `npm run infra:bootstrap -- update`. **Expect**: a certificate and CI read permissions
   are added; nothing is deleted.
2. Within 72 hours, add the validation record it prints at Squarespace.
3. **Expect**: a public lookup of the record returns the value, and the certificate in
   `us-east-1` shows **Issued**.

## Step 2: Attach the name

1. Add the `dev` CNAME record at Squarespace, pointing at the distribution's assigned name.
2. Merge the `attached` change and approve the release.
3. **Expect**: `https://dev.hs-ssom.org` shows the landing page with a valid certificate;
   sign-in works at the domain and at the assigned address; a note saved before the change is
   there; add, refresh, delete, and sign out work at the domain; a phone shows no warning;
   `hs-ssom.org` and `www` are unchanged.

## Step 3: Make it main

1. Merge the `main` change and approve the release.
2. **Expect** the release's smoke and end-to-end tests to pass against the domain.
3. In a private window, check each row of the
   [address table](contracts/domain.md#address-behavior-at-stage-main), once with a page
   path and a query (SC-002).
4. Sign up or sign in at the domain, add and delete a note, sign out (SC-003). Notes saved
   before the change are still there (FR-006).
5. Open the domain on a phone (SC-001).
6. Use **Forgot password** and confirm you return to the domain (FR-005).

## Step 4: Alert and way back

1. Confirm the page checker targets the domain and the `landing` alarm is OK.
2. Force the `landing` alarm once. **Expect**: an email (SC-005).
3. Read through the way back in the operations guide. Running it is optional.

## Step 5: Rebuild (at the next planned teardown)

1. Remove the `dev` record, then tear down. **Expect**: the certificate and validation
   record remain.
2. Start a timer, rebuild, add the `dev` record with the new target.
3. **Expect**: the domain serves the site within 60 minutes, apart from DNS publishing time
   (SC-004).

## Later

- A day or more after step 3, check cost before credits (SC-006).
- Renewal is automatic. Once a year, confirm the certificate is not close to expiry.
