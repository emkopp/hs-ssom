# Contract: Closed Sign-up

One setting for each environment, `sign_up`: `open` on dev and, since [spec 015](../../015-open-sign-up/spec.md), on
production. `closed` is the way back.

## The service

| Attempt while closed | Who refuses | Result |
|----------------------|-------------|--------|
| Password, on AWS's sign-in pages | Cognito | There is no sign-up link. Opening the sign-up address directly gives AWS's own error page |
| Password, straight to Cognito's public service | Cognito | Refused before any function runs |
| Amazon, a person without an account | The function before sign-up | Refused. No account is made |
| Amazon, with the owner's valid permit | The function | Let through once, and the permit is marked as used |
| Made by the owner's command | Allowed | |
| The API, by someone without a token | API Gateway | 401, as today |

The function, `post-confirmation`, gets `SIGN_UP` as a setting. In closed mode:

- `PreSignUp_ExternalProvider`: look up the permit by the hash of the address. Use it in one conditional write: it
  must exist, be unused, and not be expired. Anything else, an error included, is a refusal.
- `PreSignUp_SignUp`: refuse. Cognito should already have done so.
- `PreSignUp_AdminCreateUser`: let through.
- A refusal throws the fixed text `Sign-up is not open yet.` and logs one line, `signup.refused`, with a reason and no
  address, name, ID, or hash. The event is never logged. There are two reasons, both fixed words:

  | Reason | Level | When |
  |--------|-------|------|
  | `closed` | `info` | Every normal refusal: no permit, used, expired, no address from Amazon, or a password sign-up |
  | `check_failed` | `error` | The permit could not be read or used, because the table gave an error. The error itself is not logged, not even its name |

  Both refuse with the same text, so a visitor cannot tell them apart. The second tells the owner that a refused permit is
  a fault to look into, and not one that ran out.

If the setting is missing or unknown, the function acts as closed. In open mode nothing changes from today, and no
permit is read.

## The pages

`config.json` gets a required field, `signUp`: `open` or `closed`. It changes only what is shown. (Spec 015 added
`environment`: `dev` or `prod`, [D1](../../015-open-sign-up/plan.md#decisions).)

**The owner must approve these words before they are built (FR-034).** Approved on: 2026-12-22.

| Where | Open (today, unchanged) | Closed |
|-------|-------------------------|-------------------|
| Header of the home page, and since [spec 022](../../022-header-and-footer/spec.md) of Privacy and Page not found | **Sign up** button | No button |
| Home, top | **Sign up** button, then "The school reviews each new account before it can be used." | No button. "Sign-up is not open yet. If you already have an account, you can sign in." |
| Home, card "Getting access" | "Anyone can choose Sign up ..." With [spec 015](../../015-open-sign-up/spec.md#home-page), after "...or choose Continue with Amazon.": "If no code comes, look in your spam folder, or try again the next day." | "Sign-up is not open yet. This page will tell you how to join when it opens." |
| Home, band "Ready to start?" | **Sign up** button | The band is not shown |
| Return from Amazon, refused | "Sign-in did not finish." and **Try again** | "Sign-in did not finish. Sign-up is not open yet, so only people who already have an account can sign in. This site did not keep your name or email address." and **Go to the home page** |
| Account page, Amazon shared no address | "... You can sign up with your email address instead." | "... " without that sentence |

The last-but-one text shows for **any** failed sign-in while closed, because what AWS sends back is not documented.
It is true in each case. The page never shows text that came in the address.

The privacy page stays as it is, as the spec decided. [Spec 015](../../015-open-sign-up/spec.md#privacy-page-on-production)
later changed it.

## Never kept

For a refused person, no name or email address is in: Cognito's accounts, the people table, the logs of any
function, or the site's addresses. The network address and browser type stay in AWS's own activity record, as for
any visitor's request to Cognito.
