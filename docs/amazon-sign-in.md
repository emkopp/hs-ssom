# Sign in with Amazon: your steps (owner)

What only you can do to turn on **Continue with Amazon**
([spec 006](../specs/006-amazon-sign-in/spec.md),
[ADR 0021](adr/0021-sign-in-with-amazon.md)). Do these once, in order, **after the pull
request that adds the privacy page is merged**.

The ID and secret Amazon gives you go only into step 4. Never put them in a file, a message,
an issue, or a pull request.

## 1. Apply the permission changes

Follow [Later bootstrap changes](setup.md#later-bootstrap-changes) from step 3. The plan
changes permission policies only: it adds no resource, and deletes none.

It lets CI manage the sign-in provider and read the two new entries. Do it before opening
another pull request: until then, plans fail on those entries.

## 2. Approve the release

It publishes the privacy page and creates the two entries, empty. Then open
<https://dev.hs-ssom.org/privacy> in a private window and check that it shows.

## 3. Register the site with Amazon

Print the two addresses you will need. They are private to this project.

```powershell
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
npm run amazon:addresses
```

If it cannot read dev, connect OpenTofu to dev's state once, then run it again:

```powershell
$env:TF_STATE_BUCKET = Read-Host 'State bucket name'
tofu -chdir=infra/envs/dev init -backend-config="bucket=$env:TF_STATE_BUCKET"
Remove-Item Env:TF_STATE_BUCKET
```

Then, in Amazon's console:

1. Go to <https://developer.amazon.com/loginwithamazon/console/site/lwa/overview.html> and
   sign in with your Amazon account. Create a developer account if asked.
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
8. Find the profile's **Client ID** and **Client Secret**. The secret is hidden until you ask
   to see it.

Amazon's screens may differ a little from these steps. If one does, say so, and this page is
corrected.

## 4. Store the ID and secret

```powershell
npm run amazon:credentials
Remove-Item Env:AWS_PROFILE
```

It asks for each, shows nothing as you paste, and stores both encrypted in AWS. It ends with
"Stored".

## 5. Say when it is done

The pull request that adds the button can then be released.

## Later

| When | Do |
|------|----|
| You change the secret in Amazon's console | Run step 4 again, then approve a release |
| After a [teardown and rebuild](operations.md) | The sign-in address is new: print it again, replace both addresses at Amazon (step 3), run step 4, then approve a release |
