# Pages and Text: Sign In with Amazon

**The owner approves this wording** (FR-018, FR-022) by reviewing the pull request that
publishes it. Change anything; the pages follow this file. The words about notes are from
[spec 011](../../011-hide-notes/spec.md), approved on 2026-12-20.

## Footer (every page)

The copyright with the school's name, and a link: **Privacy**. The words are in
[spec 022](../../022-header-and-footer/spec.md#wording), which changed this on 2026-12-28.

## Privacy page (`/privacy`, public)

Title and heading: **Privacy**

Three sentences differ between dev and production ([spec 015](../../015-open-sign-up/spec.md#privacy-page-on-production),
approved by the owner on 2026-12-29). They are marked *(dev)* and *(production)*, and each is shown only once the site knows
which it is.

> This website belongs to Holy Spirit Supernatural School of Ministry. *(dev)* It is a trial site
> used by a small group of testers. *(production)* It is for the school's students and staff, and for people who ask to
> join.
>
> ## What we collect
>
> - Your name and email address.
> - If you sign up with a password, the password. It is stored scrambled, and no one at the
>   school can read it.
> - If you choose Continue with Amazon, your name, your email address, and an ID that lets us
>   recognize your Amazon account. We ask Amazon for nothing else, and we never see your
>   Amazon password.
> - If you teach, the course material you add.
> - If you choose to add them, a picture of yourself, links to your pages on Facebook, X, LinkedIn, and Instagram, and whether those links are private. We keep only a small copy of the picture, without hidden details such as where it was taken. *(Spec 023.)*
> - *(dev)* Notes you saved here before 2027, when the site still had notes. We keep them, but the site no
>   longer shows them.
> - What the school records about your account: whether it is approved, your role, your class
>   and year, the classes and semesters you completed, who changed these and when, visits by support staff, and when you
>   connected Amazon. *(Completions added by [spec 023](../../023-account-and-navigation/spec.md#wording).)*
> - Technical records, such as when a request was made and whether it failed. They do not
>   include your name or email address, and are deleted within 30 days. Amazon Web Services also keeps its own record of
>   sign-in requests, with a network address and browser type. We cannot delete that record. If you write to
>   info@hs-ssom.org, your message and email address pass through Mailgun, an outside mail service.
>   *(Added by spec 015.)*
>
> ## What we use it for
>
> To let you sign in, to decide what you may see, to show you your courses and what you completed, to show who you are, and to keep the
> site working. We do not sell it, show advertising, or use it to track you on other websites. *(Spec 023.)*
>
> ## Who can see it
>
> - School administrators and support staff can see your name, email address, and account details. The people who run
>   the site for the school can also reach the stored data and its backups. *(Second sentence added by spec 015.)*
> - School support staff can look at the site as you see it, to help with a problem. Each
>   visit is recorded. They do not see links that are private. *(Last sentence added by spec 023.)*
> - Your picture takes the place of your initials on this site. Today it is shown only to you, school administrators, and support staff. We will change this page before anyone else can see it. *(Spec 023.)*
> - Links to your pages are private until you turn that off. While they are private, this site shows them only to you. If you turn it off, school administrators and support staff can see them too. Nothing is sent to those other sites until someone opens a link. *(Spec 023.)*
> - Other members cannot see your details. *(dev)* No one can see saved notes on the site.
> - The site runs on Amazon Web Services in the United States, which stores the data for us.
> - Some course pages have videos from YouTube. Nothing is sent to YouTube until you press Play.
>   Then YouTube receives your network address and the name of this website, and may store
>   information on your device. YouTube's own privacy policy applies. *(Added by spec 010.)*
> - Some pages link to Bible passages on Bible Gateway or YouVersion, which belong to other companies. Nothing is sent
>   to them until you open a link. Then their site opens in a new tab, receives your network address and the passage you
>   chose, and may store information on your device. Their own privacy policies apply. *(Added by spec 016.)*
> - If you choose which Bible site to use, the choice is kept only on your device, even after you sign out. It is not
>   sent to the school. Clearing this site's data in your browser removes it. *(Added by spec 016.)*
> - When you read a fast track, this site keeps on your device the last chapter you opened, which chapters you marked as
>   read or unmarked, and when. It is kept with your account's ID, not your name, even after you sign out. It is not sent
>   to the school. Someone else who uses the same browser could find it with some technical skill. Clearing this site's
>   data in your browser removes it. *(Added by spec 020.)*
> - If you choose to stay signed in on this device, this site keeps on your device a code that signs you in. It stops
>   working 7 days after you signed in. Until then, anyone who can use that browser or app can use your account.
>   Signing out removes it, and so does clearing this site's data. If you do not, this site removes your sign-in when
>   you close the tab. For up to an hour after you signed in, someone using the same browser may still get in without
>   your password, unless you sign out. *(Last two sentences reworded by spec 015.)* *(Added by [spec 021](../../021-installable-app/spec.md#privacy-page).)*
>
> ## Your choices
>
> You can ask the school to correct or delete your details, also if you were never approved. Write to
> [info@hs-ssom.org](mailto:info@hs-ssom.org). We may first write to the address of your account, to check that the request
> is yours. *(From spec 015.)*
>
> We then delete your account, your picture and links, and what the school recorded about you within 30 days. If you changed something in
> another person's account, their history keeps an ID for yours, without your name or address. Copies that we keep to
> recover from mistakes are gone up to 35 days after that. Course material you added stays with the school, unless you ask
> us to remove it. The site does not record who added it, so tell us which it is. We keep your account, or your request
> to join, until you ask us to delete it, also if it was declined or you never finished signing up.
> *(Added by spec 015.)*
>
> On Your account, you can change or remove your picture and links, and make your links private again, at any time. A
> school administrator can remove your picture, and links that are not private. Copies that we keep to recover from
> mistakes are gone up to 35 days after that. *(Added by spec 023.)*
>
> Last updated: *(the date it is published; spec 023's parts 2 and 3 are 30 December 2026)*

The address is the one that the owner allowed to be public, on the page and in this repository, on 2026-12-29
([spec 015](../../015-open-sign-up/spec.md#open-before-the-opening)). No other address may be added.

## Connect page (at `/account`, for an Amazon sign-in with no account yet)

Heading: **Your account**

| State | Text | Controls |
|-------|------|----------|
| `code` | You signed in with Amazon as {email}. To check that this address is yours, we will email you a code. | **Email me a code** |
| `code`, sent | Enter the 6-digit code we sent to {email}. | Field **Code**, **Confirm**, **Send a new code** |
| `password` | An account for {email} already exists. Sign in with its password once, and Amazon will be connected to it. | **Sign in with password** |
| `taken` | An account for {email} already exists. Sign in the way you did before, or contact the school. | **Sign out** |
| `no-email` | Amazon did not share an email address, so we cannot set up your account. You can sign up with your email address instead. | **Sign out** |

After the password sign-in:

> Connect Amazon to this account? You will then be able to sign in with either.

**Connect Amazon** and **Not now**.

## Messages

| When | Text |
|------|------|
| Wrong or expired code | That code did not work. Check it, or send a new one. |
| Too many tries or messages | Too many tries. Wait a while, then try again. |
| Link token expired | That took too long. Choose Continue with Amazon again. |
| Signed in to a different account | That account uses a different email address, so Amazon was not connected. |
| Linked | Amazon is connected. |
| Any other failure | Something went wrong. Nothing was changed. Try again. |

## Sign-in pages

Cognito's own pages show **Continue with Amazon**; their wording cannot be changed.

## Home page

The sentence about signing up gains: "or choose Continue with Amazon".
