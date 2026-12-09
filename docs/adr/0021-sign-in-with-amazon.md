# ADR 0021: Sign in with Amazon

- **Status**: Proposed. The owner approves it by merging the pull request that adds it.
- **Date**: 2026-12-09
- **Detail**: [spec 006 research](../../specs/006-amazon-sign-in/research.md), R1 to R7

## Context

People should be able to sign in with their Amazon account, without anyone being able to
take over another person's account. Amazon's documentation does not say that the email
address it supplies has been verified, it sends no "verified" value, and Amazon advises
asking for the existing password before linking accounts.

Setting up the provider needs a client secret, which must not be in the repository or logs.

## Decision

- **Login with Amazon is an extra sign-in provider in the existing Cognito user pool.** No
  new AWS service.
- **Amazon's address is treated as unproven.** An Amazon sign-in gets no access until the
  person proves the address: with their password when an account already has it, or with an
  emailed code when they are new.
- **Accounts are linked with Cognito's own linking**, so a person keeps one permanent ID and
  no stored data moves. Amazon's address is kept apart from the address people sign in with,
  so a change at Amazon changes nothing here.
- **Someone who joined with Amazon has no password.** Their address is reserved, so a
  password sign-up cannot take it.
- **The owner stores the client ID and secret in Parameter Store**, in two entries that
  OpenTofu creates empty. OpenTofu reads them to set up the provider.

## Consequences

- The secret is also held in OpenTofu's state, in the private, encrypted bucket, and Cognito
  returns it to anyone allowed to read the provider's settings.
- CI's plan roles may decrypt these two entries, as well as the test users'
  ([ADR 0014](0014-plan-roles-decrypt-test-user-entries.md)). **Code in a pull request from a
  branch of this repository can therefore read the secret.** Pull requests from forks get no
  AWS access. With the secret, someone could imitate this site to Amazon; they could not sign
  in as anyone here. It can be replaced in Amazon's console.
- The account function may find, delete, and link accounts in dev's user pool, and in no
  other.
- Proving a new address uses Cognito's built-in email sender, which has a low daily limit.
- Another provider can be added later without changing how accounts are linked.

## Alternatives

Linking automatically by email address (allows account takeover); making the provider by
hand in the console (breaks constitution II.1); keeping the secret as a GitHub secret
(constitution VI.2 requires Parameter Store or Secrets Manager); Amazon SES for the code (a
new managed service).
