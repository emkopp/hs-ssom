# API Contract: Sign In with Amazon

Five new routes in the existing `people` function, under `/api/me/signin`. All need a valid
access token, like every `/api/me` route. Schemas go in `packages/shared` first (IX.2).
Errors use the existing shape. No response or log contains a token, code, or secret.

The caller's account, and whether the sign-in came from a provider, are taken only from the
verified token (`sub`, and `username` beginning `loginwithamazon_`, in any letter case).

## GET /api/me/signin

For a provider sign-in that has no person record.

**200**: `{ "provider": "amazon", "next": "password" | "code" | "taken" | "no-email", "email": string | null }`

**404**: the caller signed in with a password, or already has a record.

## POST /api/me/signin/code

Sends a code to the provider's address. Allowed only when `next` is `code`.

**204**. **409** otherwise. **429** when Cognito's sending limits are reached.

## POST /api/me/signin/code/confirm

`{ "code": string }` (6 digits)

Confirms the code, deletes the temporary account, then writes the person, the address
reservation, and the change record together.

**200**: the same body as `GET /api/me`. Repeating it after success returns the same.
**400**: wrong or expired code. **409**: `next` is no longer `code`. **429**: too many tries.

## POST /api/me/signin/link

Starts a link. Allowed only when `next` is `password`.

**200**: `{ "linkToken": string }`, valid 10 minutes. **409** otherwise.

## POST /api/me/signin/link/confirm

`{ "linkToken": string }`

Called after the person signs in with their password. All must hold, or nothing changes:

1. The caller signed in with a password and has a person record.
2. The token exists, is not expired, and is not used by another account.
3. The link request's address equals the caller's address on record.

Then: delete the federated profile, link the Amazon identity to the caller's account, mark
the token used, and write the change record.

**200**: the same body as `GET /api/me`. **403**: rule 1 or 3 fails. **410**: rule 2 fails.

Status, roles, and placements are never changed, so a suspended or declined person stays so.
Both POST link routes and both code routes are refused during a support session.

## Cognito triggers

The existing post confirmation function also handles pre sign-up.

| Event | Does |
|-------|------|
| `PreSignUp_SignUp` | Refuses when the address is reserved, with: "This address signs in with Amazon. Choose Continue with Amazon." |
| `PreSignUp_ExternalProvider`, `PreSignUp_AdminCreateUser` | Nothing |
| `PostConfirmation_ConfirmSignUp` | As now, except it writes nothing when `clientMetadata.purpose` is `prove-address` or the user is federated |

If the reservation cannot be read, the sign-up is refused.
