# ADR 0031: Keeping a sign-in on a device for up to 7 days

- **Status**: Accepted (approved by the owner on 2026-12-28 for dev, and on 2026-12-29 for production). It amends
  [ADR 0004](0004-browser-tokens-and-approved-emails.md), whose rule that closing the tab clears the tokens now holds only
  for a sign-in that is not kept. It is built after the owner's tries of part 1 on real phones. **Changed on 2026-12-28,
  on the owner's instruction, after they saw it on dev**: "set it up as B. i dont like it at the top level i will take
  the extra hop on the periodic sign-in operations." B was "a small screen right after signing in". So the person
  chooses after signing in, not before. Decisions 4 and 6 changed, and a few words of 7. What is kept, for how long, and
  how it ends did not. **Changed on 2026-12-29**, with the owner's approval, for
  [spec 015](../specs/015-open-sign-up/spec.md): on production, administrators and support staff are not offered to stay
  signed in
- **Date**: 2026-12-28
- **Detail**: [spec 021](../specs/021-installable-app/spec.md), Stories 3 and 4

## Context

An app on the home screen would ask for a sign-in at almost every opening, because the tokens are in `sessionStorage`, which
ends with the tab. The owner agreed that a person may choose "Keep me signed in on this device": never chosen
beforehand, for 7 days from signing in, for every role on dev. Without that choice, everything must stay as it is.

What a sign-in consists of today:

| Token | Works for | Use |
|---|---|---|
| Access and ID token | 60 minutes | Calling the API; the person's ID and email address |
| Refresh token | 7 days from signing in | Getting new ones from Cognito. Cognito does not replace it when it is used |

Script injected into a page can already copy the refresh token from an open tab and use it elsewhere for the rest of the 7
days. The security policy allows scripts only from the site itself, which is the main protection.

## Decision

### What is kept, and where

1. **One `localStorage` entry, holding only the refresh token**: `hs-ssom.kept-sign-in` = `{"v":1,"refreshToken":"…"}`. No
   access or ID token, name, email address, account ID, or date. The site cannot read anything about the person from it.
2. **Each tab keeps its own tokens in `sessionStorage`, as today**, with a mark if its sign-in is kept. A marked tab belongs
   to the entry as long as both hold the same refresh token.
3. An entry that cannot be read, or has another `v`, is removed and counts as none. If the browser keeps nothing, the
   sign-in is ordinary, and the box on Your account shows empty.

### The choice

4. **After a finished sign-in, a page of the site asks.** Yes does what ticking on Your account does (5); any other way
   off the page leaves an ordinary sign-in. The choice does not travel through Cognito's or Amazon's pages, and until
   Yes there is no entry. **One exception**: signing in again to connect Amazon is not asked about. The tab's present
   choice then travels in the record that the sign-in library already keeps in the tab for each attempt, beside the
   one-time secret. It is not sent to anyone, belongs to that attempt only, and is gone after it.
5. **On Your account**, ticking writes this tab's refresh token to the entry, so the first end date stays. Clearing removes
   the entry and the mark. That tab goes on as an ordinary one, and the others end.
6. **Every finished sign-in first ends what the browser kept**: the entry is removed and its token revoked, whatever the
   person answers afterward. The new sign-in is ordinary until Yes. Only the one that connects Amazon is kept at once,
   if the tab's sign-in was.

### Opening, renewing, and ending

7. **A new tab or an opened app** with an entry asks Cognito for tokens before it shows who is signed in. There are three
   answers, and the present yes or no becomes these three for a kept sign-in:

   | Cognito | Then |
   |---|---|
   | Gives tokens | Signed in |
   | Refuses the token (`invalid_grant`) | It has ended. The entry is removed. Home looks as for a visitor; an inner page says the sign-in has expired |
   | Cannot be reached, is busy, or fails | The entry stays. The page says it could not be loaded, and offers another try and signing in again |

8. **Cognito alone enforces the 7 days**. The refresh token's life is fixed when the person signs in, and using it does not
   extend it. The date on Your account is worked out from the sign-in time in the ID token, and decides nothing.
9. **Tabs renew separately, with no lock.** The refresh token does not change, so renewing at the same moment is harmless.
10. **Refresh token rotation stays off** ([below](#refresh-token-rotation)).
11. **A marked tab compares itself with the entry** when the browser reports a change, when the tab is shown again, before
    each request, and after each renewal. If they differ, it drops its tokens and everything it has read, and says "You are
    signed out". The browser's report alone is not enough:
    [a page in the background may miss it](https://html.spec.whatwg.org/multipage/webstorage.html).
12. **Signing out**, in any tab, removes the entry first, then revokes the token, then goes to Cognito's sign-out page. It
    also removes and revokes an entry that the tab does not belong to, so that nobody is signed in on the next page.

### What does not change

13. Status, roles, and support views are read from the database at each request ([ADR 0019](0019-roles-approval-and-support-sessions.md)).
    A suspension or a new role holds from the next request, and a support view ends 30 minutes after it began.
14. No Cognito setting, infrastructure, IAM right, security policy, or library changes.
15. On production, the pages do not offer administrators and support staff to keep their sign-in, and stop keeping one when
    its owner has become staff and opens the site. This is a rule of the pages. Cognito's 7 days are one setting for
    everyone, so it protects against a lost phone, not against a staff member who wants to get around it. Dev is unchanged.

## Consequences

**What gets riskier.** Someone who can unlock the device can use the account for up to 7 days, an administrator's too.
Injected script gains no new power, but more chances: the token is there at each visit in the 7 days, not only in a tab where
the person signed in. The access rules at each request limit what it can do, not who it claims to be.

**What revoking does not do.** API Gateway checks a token's signature and time, not whether it was revoked
([AWS](https://docs.aws.amazon.com/cognito/latest/developerguide/token-revocation.html)). A copied access token works for up
to an hour after signing out or after the 7 days, as today. Signing out without a connection cannot revoke: this device
forgets the sign-in, but a copy made earlier would work until its 7 days end.

**A password reset must be assumed not to end a kept sign-in.** AWS documents that
[global sign-out](https://docs.aws.amazon.com/cognito/latest/developerguide/token-revocation.html) and disabling an account
end them, and says nothing about a reset. The same holds for today's sign-ins. A try on dev will show it.

**A lost phone.** Suspending works at the next request, but also shuts the person out on their other devices until the
kept sign-in has ended.

**Leaving out administrators later** could only be done by the page, after it learns the role. Cognito's 7 days are one
setting for everyone who signs in through this site.

**Cost**: USD 0. A renewal has no charge of its own. It makes someone an active user of that month, of whom
[10,000 are free](https://aws.amazon.com/cognito/pricing/). Each opening waits for one more request to Cognito.

**Failures**: a renewal goes from the browser to Cognito, so no alarm of ours sees one fail, as today. AWS
documents the refusal in the table for a revoked token, not for an expired one, so the try after 8 days has to show it.
**Rollback**: an
earlier version ignores the entry, which then stays in the browser, useless after the 7 days.

**Local development**: every project served at `localhost:5173` shares one storage. Do not keep a sign-in there.

### Refresh token rotation

With rotation, each renewal gives a new refresh token and ends the old one.
[AWS](https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-the-refresh-token.html) and the
[OAuth security standard, RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.14) recommend it for sites like this
one; the standard says "MUST", unless tokens are bound to the device, which we found no Cognito support for. **The site does
not follow this today, and with this record goes on not following it.** Reasons:

- It is set for the whole site, so ordinary sign-ins would change too.
- It cannot be combined with the only sign-in flow that [ADR 0015](0015-sign-in-only-through-managed-login.md) allows. With none
  listed, [Cognito allows others](https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_CreateUserPoolClient.html),
  which ADR 0015 shuts out so that nobody can change their email address.
- A phone may stop the app between Cognito's answer and saving it. After at most 60 seconds the old token is dead, and the
  person is signed out. Tabs would also have to take turns.
- Its main benefit is that a stolen token used twice ends the whole sign-in. AWS does not say that Cognito does this. Without
  rotation, signing out ends every copy, because there is only one token.

## Installed on a Phone

**Installing needs no service worker.** [WebKit](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/) says iPhones never
needed one. [Chrome](https://developer.chrome.com/blog/update-install-criteria) dropped it for installing from its menu in
version 108; Chrome's own offer to install may still want one, and spec 021 does not use that.

**Storage.** An iPhone's installed app has [storage separate from Safari's](https://developer.apple.com/videos/play/wwdc2023/10120/).
Installing [copies cookies, and nothing else](https://webkit.org/blog/14787/webkit-features-in-safari-17-2/), so a kept sign-in
does not come along. Safari may delete what a site keeps after
[7 days of use without a visit to it](https://webkit.org/tracking-prevention/); installed apps are exempt.

**Does signing in return to the app?** Cognito's and Amazon's pages are outside the app's own address.

| | |
|---|---|
| Documented | Such pages open [over the app, and close when the address is the app's again](https://web.dev/learn/pwa/windows). [Apple](https://developer.apple.com/videos/play/wwdc2023/10120/) says that signing in at another site stays in the web app, but "through heuristics", and in a talk mainly about the Mac |
| Only a phone can show | That it holds for Cognito, for Cognito and then Amazon, with Amazon's app installed, and for signing **out**, which also visits Cognito |
| If it fails | The page that Cognito returns to lacks the one-time secret, so it says "Sign-in did not finish". Nobody is signed in in the wrong place |

**Fallback**, for a phone where it fails: use the site in its browser, where a kept sign-in works the same. On an iPhone that is
an icon added with "Open as Web App" off. Amazon failing alone also needs this, because someone who joined with Amazon has no
password. Another way of signing in inside the app would need its own record. The try on real phones comes before this part is
built.

## Before Production

The owner approved production on 2026-12-29, while sign-up is closed there and only they have an account.
[Spec 015](../specs/015-open-sign-up/spec.md#staying-signed-in-for-staff) decided about administrators and support staff:
not on production. A stronger way needs its own spec and record, which also decides on:

- a server-held sign-in (the cookie below), which is the stronger choice if staff may keep theirs;
- an owner command that ends all of one person's sign-ins, for a lost phone, without suspending them;
- ending all sign-ins at a password reset, if the try shows that Cognito does not.

## Alternatives

- **A cookie that scripts cannot read (`HttpOnly`), set by our API.** The only choice that stops injected script from copying
  the refresh token, and what the [standard for browser apps](https://www.rfc-editor.org/rfc/rfc10017.html) prefers. The script
  could still act as the person while the page is open, and get access tokens. It needs new API routes that finish, renew, and
  end sign-ins, protection against requests from other sites, and an alarm, and it makes our API part of every renewal. About
  USD 0 a month, but the largest change to sign-in so far. Not worth it for a trial on dev.
- **IndexedDB.** Injected script reads it just as well, and it answers late. No gain over `localStorage`.
- **Keeping the library's whole record in `localStorage`.** Less code, and often one request fewer at an opening, but it leaves the
  email address, the account's ID, and a working access token on the device.
- **A cookie set by the page's own code.** Scripts can read it, and it would be sent with every request for no use.
- **A longer sign-in at Cognito's pages**, with its newer
  [session tracking](https://docs.aws.amazon.com/cognito/latest/developerguide/managing-user-sessions.html). It could last 7 days
  with nothing kept by the site, but it is one setting for everyone, so a person who does not choose it would no longer
  have today's behavior. The same feature can list a person's devices, and may help with the lost phone later.
