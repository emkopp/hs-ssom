# Owner Checks

**Closed by the owner on 2026-12-05** ([record](verification.md#close-2026-12-05)). Kept for
running any check again; the site is now at `https://dev.hs-ssom.org`.

One pass through T069, T070, T076, T088, T096, T102, T110, T111, and T115. Only you run
these (constitution II.6). What each check proves: [quickstart.md](quickstart.md).

Write down the result of each step and send it back. Do not put addresses, passwords, or
tokens in your reply.

Use **your own accounts** for these checks, never the two test users: changing a test
user's password breaks the release tests.

## Setup

In PowerShell, from the project folder:

```powershell
aws login --profile hs-ssom
$env:AWS_PROFILE = 'hs-ssom'
$client = tofu -chdir=infra/envs/dev output -raw client_id
npm run status -- dev
```

The site address is in `dev-status.local.md`.

## 1. New visitor and address list (T096, T102, part of T070)

You need two addresses with no account, here called A and B. A "plus" form of your own
address works.

1. `npm run emails -- add dev <A>`
2. Open the site in a private window by its `http://` address. **Expect**: it changes to
   `https://` and the landing page loads without sign-in.
3. Start a timer. Sign up as A, enter the emailed code, and save a note. Stop the timer
   and subtract the wait for the email. **Expect**: under 3 minutes.
4. `npm run emails -- add dev <B>`, then `npm run emails -- remove dev <B>`.
5. In a new private window, try to sign up as B. **Expect**: refused, and no account. Is
   the message acceptable to you (V7)?
6. In **Billing and Cost Management → Budgets → `hs-ssom-monthly`**, confirm: USD 1 a
   month, credits excluded, alerts for actual and forecast cost, and your address.

## 2. Delete in two tabs (T088)

Signed in as A, add a note and use the browser's **Duplicate tab**. Delete the note in one
tab, then in the other. **Expect**: it goes in both, with no confusing error. Cross-user
delete already passes in the release tests.

## 3. Refused sign-up outside the site (T070)

This calls Cognito directly. Use an address of yours that is **not** approved.

```powershell
$address = Read-Host 'Address that is not approved'
$password = Read-Host 'Any new password, 12 or more characters' -MaskInput
aws cognito-idp sign-up --no-sign-request --region us-east-2 --client-id $client `
  --username $address --password $password --user-attributes "Name=email,Value=$address"
Remove-Variable password
```

**Expect**: an error containing `PreSignUp failed`.

## 4. API rules (T070, and the start of T110)

Signed in as A on the notes page, open the browser's developer tools (F12), choose
**Console**, paste all of this, and press Enter. If the browser asks, type `allow pasting`
first. It uses your sign-in without showing it, and deletes the note it makes.

```js
await (async () => {
  const key = Object.keys(sessionStorage).find((name) => name.startsWith('oidc.user:'));
  const user = JSON.parse(sessionStorage.getItem(key));
  const send = async (path, { method = 'GET', token = user.access_token, text, retryKey } = {}) => {
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (retryKey) headers['idempotency-key'] = retryKey;
    if (text !== undefined) headers['content-type'] = 'application/json';
    const body = text === undefined ? undefined : JSON.stringify({ text });
    const response = await fetch(path, { method, headers, body });
    const data = await response.json().catch(() => ({}));
    return { status: response.status, data, ref: response.headers.get('x-correlation-id') };
  };
  const results = [];
  const check = (name, passed, got) => results.push({ check: name, passed, got });
  const notes = '/api/notes';
  const create = (text, retryKey = crypto.randomUUID()) =>
    send(notes, { method: 'POST', text, retryKey });

  const none = await send(notes, { token: null });
  check('no token is refused (401)', none.status === 401, none.status);
  const id = await send(notes, { token: user.id_token });
  check('ID token is refused (401 or 403)', [401, 403].includes(id.status), id.status);
  const spaces = await create('   ');
  check('spaces only: 400', spaces.status === 400, spaces.status);
  const long = await create('x'.repeat(501));
  check('501 characters: 400', long.status === 400, long.status);

  const retryKey = crypto.randomUUID();
  const text = `owner check ${retryKey}`;
  const first = await create(text, retryKey);
  const again = await create(text, retryKey);
  check('same request twice: one note', first.status === 201 && again.status === 201 && first.data.id === again.data.id, `${first.status}, ${again.status}`);
  const changed = await create(`${text} changed`, retryKey);
  check('same key, new text: 409', changed.status === 409, changed.status);
  const listed = (await send(notes)).data.notes.filter((note) => note.text.startsWith(text));
  check('listed once', listed.length === 1, listed.length);
  const gone = await send(`${notes}/${first.data.id}`, { method: 'DELETE' });
  const twice = await send(`${notes}/${first.data.id}`, { method: 'DELETE' });
  check('delete, then delete again: 204', gone.status === 204 && twice.status === 204, `${gone.status}, ${twice.status}`);

  console.table(results);
  console.log('Correlation ID to trace:', long.ref);
})();
```

Note which status the ID token got. The quickstart says 401.

## 5. Pages (T070)

- Signed in, refresh on `/notes`. **Expect**: the page.
- In a private window, open `/notes`. **Expect**: the sign-in page.

## 6. Trace the failed request (T110)

Wait a few minutes, then follow
[Diagnosing a request](../../docs/operations.md#diagnosing-a-request) with the correlation
ID from step 4. **Expect**: the request and its trace are found, and no line shows a
password, token, email address, or note text.

## 7. Password reset (T070)

1. As A, use **Forgot password** on the sign-in page. **Expect**: the old password stops
   working, the new one works, and your notes are unchanged.
2. Open the same page for an address with no account. **Expect**: the screens and messages
   look the same as for A.
3. Compare ten requests for each. This sends A up to ten emails (Cognito's built-in sender
   has a low daily limit), and may block further resets of A for a while.

```powershell
$known = Read-Host 'Address of account A'
$unknown = Read-Host 'Address with no account'
foreach ($i in 1..10) {
  foreach ($case in @(@('known', $known), @('unknown', $unknown))) {
    $reply = aws cognito-idp forgot-password --no-sign-request --region us-east-2 `
      --client-id $client --username $case[1] --output json 2>&1 | Out-String
    $shape = if ($LASTEXITCODE -eq 0) {
      'accepted, code sent by ' + ($reply | ConvertFrom-Json).CodeDeliveryDetails.DeliveryMedium
    } elseif ($reply -match '\((\w+)\)') { $Matches[1] } else { 'other error' }
    '{0,2} {1,-7} {2}' -f $i, $case[0], $shape
  }
}
```

**Expect**: the two columns of results match. If they differ, stop: V12 says to decide
whether to change the requirement or the design.

## 8. Delivery (T076)

1. On a new branch, change one expected value in any test so it fails, then push it and open
   a pull request. **Expect**: `gate` fails and merging is blocked. Close the pull request
   without merging and delete the branch.
2. Before deleting it, try `gh workflow run release.yml --ref <that branch>`.
   **Expect**: the plan and release jobs are skipped, and nothing asks for approval.

The other delivery steps and the fork rule are recorded in
[verification.md](verification.md).

## 9. Alarms (T111)

This sends eight emails. Each alarm returns to OK by itself.

```powershell
$names = (aws cloudwatch describe-alarms --region us-east-2 --alarm-name-prefix hs-ssom-dev- `
  --query 'MetricAlarms[].AlarmName' --output text) -split '\s+'
$names.Count   # expect 8
foreach ($name in $names) {
  aws cloudwatch set-alarm-state --region us-east-2 --alarm-name $name `
    --state-value ALARM --state-reason 'Owner delivery test (SC-010)'
  "forced $name"
  Start-Sleep -Seconds 15
}
```

**Expect**: one email for each name. Note any that does not arrive.

## 10. Release tests (T069)

Nothing to run if you accept the records in
[verification.md](verification.md): the release tests passed with the users you set up,
the page checker reaches the sign-in pages, and the plan roles' limit was simulated. Reply
"T069 confirmed".

## 11. Cost, a day or more later (T115)

In **AWS Settings → Billing** and the Billing console, note: amount paid, cost before
credits, remaining credits, and when the plan expires. **Expect**: USD 0 paid and USD 1 or
less before credits. Send me the amounts paid and before credits. The repository does not
record plan or credit details, so keep those in `aws-account.local.md`.

## Clean up

```powershell
Remove-Item Env:AWS_PROFILE
Remove-Variable client, address, known, unknown -ErrorAction SilentlyContinue
```

Accounts A and any others stay until the next teardown.
