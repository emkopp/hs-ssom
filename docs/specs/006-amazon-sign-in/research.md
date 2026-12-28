# Research: Sign In with Amazon

Read on 2026-12-09. "Cognito" is the AWS service that already handles sign-in here. A
"federated" user is one Cognito creates for someone who signed in at another provider.

## R1. Can Amazon's email address be trusted as proven? No.

**Decision**: Treat it as unproven. Nothing is linked or queued on the strength of it.

**Evidence**:

- Amazon's [customer profile page](https://developer.amazon.com/docs/login-with-amazon/customer-profile.html)
  says only that the email "is the email address that they have registered with Amazon". No
  page read says it is verified, and the profile has no "verified" field.
- Amazon's [account integration guide](https://developer.amazon.com/docs/login-with-amazon/integrate-with-account-system-websites.html)
  says that when an account with that address exists, to "prompt the user for their local
  password to link the two accounts".
- AWS's [Cognito guide for Login with Amazon](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-social-idp-lwa.html)
  says there is no `email_verified` value to map, and such users arrive unverified.
- AWS warns that the linking operation must be used only
  ["with external IdPs and linked attributes that you trust"](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_AdminLinkProviderForUser.html).

**Alternative rejected**: linking automatically by address. Anyone able to make an Amazon
account showing someone else's address could take over their account.

## R2. Proof for an existing password account: their password

**Decision**: The person signs in with their password in the same browser tab, then confirms.
Only then is Amazon linked. "Forgot password" on the same page covers a forgotten one.

**How**: While signed in through Amazon, the site asks the service for a one-time **link
token** (valid 10 minutes), keeps it in the tab, and sends the person to sign in with
`prompt=login` and `identity_provider=COGNITO`, which
[force a fresh password sign-in](https://docs.aws.amazon.com/cognito/latest/developerguide/authorization-endpoint.html).
The new sign-in sends the token back. The service then has proof of both.

**Alternatives rejected**: linking inside Cognito's pre sign-up trigger (it cannot ask for a
password); remembering a pending link on the server by address (a stranger could plant one and
wait for the owner to sign in); sending both tokens to the API (needs a new library to check
the second one).

## R3. Proof for a new person: an emailed code (owner's choice, 2026-12-09)

**Decision**: Use Cognito's own sign-up message. The service starts a temporary password
sign-up for the address with a random password that is never stored or shown, the person
types the emailed code, and the service confirms it and **at once deletes** that temporary
account. The Amazon account is the person's only account.

**Why**: It reuses the sender the site already has. No new service, no new cost.

**Details**:

- The confirmation passes a marker (`ClientMetadata`) so that the post confirmation trigger
  writes no record for the temporary account.
- If someone had already started a sign-up with that address and never finished, the code is
  sent again and the same confirm-and-delete follows, so their password never works (FR-012).
- If the deletion fails, no record is created. The address then has a confirmed password
  account, so the person is offered R2, with "Forgot password".

**Alternatives rejected**: Amazon SES (a new managed service, and needs approval to mail
strangers); letting the new access token change account details so Cognito can verify the
address (undoes ADR 0015); no proof, with a warning to the administrator (owner declined).

## R4. How accounts are linked

**Decision**: Delete the federated profile Cognito made at first arrival, then call
`AdminLinkProviderForUser` to attach the Amazon identity to the password account. AWS
requires the deletion for an identity that has
[already signed in](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-identity-federation-consolidate-users.html).
Later Amazon sign-ins arrive as the password account, with the same permanent ID, so notes,
roles, and history need no moving.

The Amazon ID is read from the profile's `identities` value, not from its username, which
Cognito lower-cases.

If linking fails after the deletion, nothing is lost: the next Amazon sign-in makes the
profile again and the person repeats the step.

## R5. Amazon's address must not overwrite the account's address

**Decision**: Map Amazon's `email` to a new pool attribute, `custom:provider_email`, and its
`name` to `name`. Never map to `email`.

**Why**: Cognito [rewrites mapped attributes at every sign-in](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-specifying-attribute-mapping.html),
also on a linked password account. Mapping to `email` would let a change at Amazon change the
address the person signs in with. Another provider can use the same attribute later.

**To confirm at the first release**: Cognito creates the federated user without a standard
`email`. The pool does not mark `email` required, and no page read says otherwise.

## R6. One address, one account

- **Password sign-up after joining with Amazon** (FR-008): when a new person is recorded, the
  service also writes a **reservation** for their address in the same all-or-nothing write.
  The pre sign-up trigger refuses a password sign-up for a reserved address. "Forgot
  password" does nothing, because there is no password account.
- **Two arrivals at once**: the reservation can be written only once.
- **A second Amazon account with a reserved address**: refused, with advice to sign in as
  before or ask an administrator.
- The temporary sign-up of R3 happens before any reservation exists, so it is allowed.

## R7. The client secret

**Decision**: The owner stores the Amazon client ID and secret in two Parameter Store entries
that OpenTofu creates empty, as it does for the test users. OpenTofu reads them to set up the
provider.

**What this means**: the secret is also held in OpenTofu's state (private, encrypted bucket),
and Cognito itself returns it to whoever may read the provider's settings. So the CI plan
roles, which must decrypt these two entries, can read it, and so can code in a pull request
from a branch of this repository. Forks get no AWS access. This extends the exception in
ADR 0014 and is recorded in ADR 0021. It is never in the repository or a log: OpenTofu treats
the value as sensitive and hides it in plan output.

**Alternative rejected**: creating the provider by hand in the console (breaks II.1); a GitHub
secret (VI.2 requires Parameter Store or Secrets Manager).

## R8. Cost

[Cognito pricing](https://aws.amazon.com/cognito/pricing/): users who sign in directly or
through a social provider share one free allowance of 10,000 monthly active users on the
Essentials plan; Login with Amazon is a social provider. Standard Parameter Store entries are
free. No new alarm, function, or table.

## R9. Amazon's side

From [Register for Login with Amazon](https://developer.amazon.com/docs/login-with-amazon/register-web.html):
a "security profile" needs a name, a description, and a privacy notice URL (required); a logo
is optional; the website needs an allowed return URL, here the sign-in address followed by
`/oauth2/idpresponse`. No page read mentions a review before people can sign in. The pages do
not say where the console shows the client ID and secret; the owner confirms that while
following the steps.

## Not proven until the first release

These need real Amazon credentials, so no test before the release can show them:

1. The federated user is created without a standard `email` (R5).
2. The button appears on the managed sign-in and sign-up pages.
3. Linking, then signing in with Amazon, reaches the password account (R4).
4. OpenTofu shows no repeated change to the provider's settings on a second plan.
