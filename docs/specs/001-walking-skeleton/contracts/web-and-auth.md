# Contract: Web Pages and Sign-in

## Pages

| Path | Sign-in | Purpose |
|------|---------|---------|
| `/` | No | Landing page with "Sign in" and "Sign up". Calls no API |
| `/auth/callback` | No | Finishes sign-in, then goes to `/notes` |
| `/notes` | Yes | List, add, and delete notes; sign out |
| Anything else | No | "Not found" page with a link home |

Opening `/notes` signed out starts sign-in and shows no note content.

## Notes page behavior

| State | Shows |
|-------|-------|
| Loading | A loading message |
| Empty | "No notes yet" and the add form |
| List failed | An error with "Retry", never the empty message |
| Save or delete failed | An error with the correlation ID if present; typed text is kept |
| Too long or empty | A message; typed text is kept |
| More than 100 notes | "Load more" |
| API returns 401 | Try one token refresh, then ask the user to sign in again |

Note text is rendered as text only, never as HTML. A submission keeps one idempotency key
until it succeeds or the text changes. The add button is disabled while saving.

## Sign-in (OAuth authorization code with PKCE)

| Setting | Value |
|---------|-------|
| Client | Public (no secret) |
| Scopes | `openid email` |
| Callback | `https://<site>/auth/callback`; dev pool also `http://localhost:5173/auth/callback` |
| Sign-out return | `https://<site>/`; dev pool also `http://localhost:5173/` |
| Sign-up | Managed login sign-up page, opened at `/signup` with the sign-in settings; requires an approved email |
| Forgot password | Managed login "Forgot password" link |
| Token storage | `sessionStorage`. For someone who chose to stay signed in on the device, after signing in or on Your account, the refresh token also in `localStorage` *(changed by spec 021, [ADR 0031](../../../adr/0031-keeping-a-sign-in-on-a-device.md))* |
| Lifetimes | Access and ID 60 minutes; refresh 7 days |

Sign-out removes a kept sign-in, revokes the refresh token and the kept one if it is another,
clears local sign-in data and cached notes, then calls Cognito's `/logout`. *(Changed by spec
021.)*

## Runtime configuration

The build is the same for every environment. At release, `/config.json` is written from
OpenTofu outputs and served without caching. It holds only public values:

```json
{ "region": "…", "userPoolId": "…", "clientId": "…", "authDomain": "https://…", "signUp": "open", "environment": "dev" }
```

All six values are required in the file. `environment`, `dev` or `prod`, comes from the publishing command's argument,
not from OpenTofu, and was added by [spec 015](../../015-open-sign-up/plan.md#decisions) (D1). `signUp`, `open` or `closed`, was added by
[spec 014](../../014-production/contracts/sign-up.md#the-pages). Releases before the sign-in service exists handle
it by what OpenTofu outputs:

| Sign-in outputs (user pool ID, client ID, sign-in address) | Release |
|---|---|
| None | Does not publish `config.json`. The site loads and says sign-in is not available |
| Only some | Fails |
| All, with the Region | Publishes the file. A missing or invalid value fails |

From the User Story 1 release on, the release smoke test requires a valid `config.json`.

## Security headers (set by CloudFront)

HSTS; a Content Security Policy allowing scripts, styles, and images only from the site, and
connections only to the site and the Cognito addresses; `frame-ancestors 'none'`;
`X-Content-Type-Options: nosniff`; `Referrer-Policy: no-referrer`. HTTP requests are
redirected to HTTPS.
