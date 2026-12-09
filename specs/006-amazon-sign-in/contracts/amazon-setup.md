# Owner Setup: Sign In with Amazon

What the owner does by hand (FR-019). Pull request 1 publishes these steps as
`docs/amazon-sign-in.md` and adds the two `npm` commands.

Do them **after pull request 1 is merged**, in this order.

## 1. Apply the permission changes (owner's machine)

From an unmodified commit on `main`, as in
[Later bootstrap changes](../../../docs/setup.md#later-bootstrap-changes):

```
npm run infra:bootstrap -- update
```

It lets CI manage the sign-in provider and read the two new secret entries. Do this before
opening any other pull request: until then, plans fail on the new entries.

## 2. Approve the release

It publishes the privacy page and creates the two empty entries. Open
`https://dev.hs-ssom.org/privacy` and check that it shows while signed out.

## 3. Register the site with Amazon

```
npm run amazon:addresses
```

prints the two addresses to enter below. They are private: do not paste them anywhere public.

1. Go to <https://developer.amazon.com/loginwithamazon/console/site/lwa/overview.html> and
   sign in with your Amazon account (create a developer account if asked).
2. Choose **Create a New Security Profile**.
3. Enter:
   - **Security Profile Name**: `HS-SSOM`
   - **Security Profile Description**: `Sign in to the school website`
   - **Consent Privacy Notice URL**: `https://dev.hs-ssom.org/privacy`
   - **Consent Logo Image**: optional
4. Save.
5. On the new profile, open **Web Settings** and choose **Edit**.
6. Enter:
   - **Allowed Origins**: the first address printed
   - **Allowed Return URLs**: the second address printed (it ends `/oauth2/idpresponse`)
7. Save.
8. Find the profile's **Client ID** and **Client Secret** (the secret is hidden until you ask
   to see it).

If a screen differs from these steps, say so, and the document is corrected in pull request 2.

## 4. Store the ID and secret

```
npm run amazon:credentials
```

It asks for each, does not show the secret as you type, and stores both encrypted in AWS.
It prints nothing but "Stored". Do not put them in a file, a message, or a pull request.

## 5. Say when it is done

Pull request 2 can then be released.

## Changing the secret later

Create a new secret in Amazon's console, run `npm run amazon:credentials`, and approve a
release.
