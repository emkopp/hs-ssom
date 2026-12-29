# Contract: Owner Commands

Run by the owner on their own computer, signed in to AWS. Agents run none that changes anything (II.6).
An agent may run `separation:check`, which only reads.

**Changes production** means: the command says what it will do, then does nothing until the owner has typed `prod`.
It refuses to run without a keyboard, so a script cannot answer.

| Command | Changes production | Does |
|---------|--------------------|------|
| `npm run status -- prod` | No | Writes `prod-status.local.md`, which Git ignores. It does **not** touch the local web app's settings, as `status -- dev` does |
| `npm run people -- prod show <address>` | No | As on dev, and whether a permit is valid |
| `npm run people -- prod create-owner <address>` | Yes | Makes a confirmed-address account in Cognito, which emails a temporary password, and a record with the status **waiting**. Run again, it does only what is missing. If an older record has the address but its account is gone, that record is suspended and loses its roles, so the new one is found |
| `npm run people -- prod make-admin <address>` | Yes | As on dev |
| `npm run people -- prod allow-amazon <address>` | Yes | One new Amazon account with that address may be made in the next 15 minutes. Refused unless the address belongs to a person with a record and a password that works, because connecting needs both to match |
| `npm run people -- prod import` | Yes | Adds a record for accounts that have none, as **new**, with no role ([spec 015](../../015-open-sign-up/contracts/deleting-a-person.md)). On dev it still adds approved guests |
| `npm run amazon:addresses -- prod` | No | Prints the two addresses to register at Amazon |
| `npm run amazon:credentials -- prod` | Yes | Stores the Amazon ID and secret |
| `npm run release:plan -- prod <run>` | No | Shows the full saved plan (`plan.txt`) and, once there is one, the full output of applying it (`apply.txt`), each from the run's newest attempt that has it |
| `npm run restore -- prod <time>` | Yes | [R12](../research.md). `<time>` is `2027-01-15T18:30Z`, in UTC. It also prints the time in the computer's own zone. A person who gets no record gets nothing back, and it ends by naming `people without-account` and `people import` ([spec 015](../../015-open-sign-up/contracts/deleting-a-person.md)) |
| `npm run restore -- prod confirm` | Yes | Ends a restore: deletes its exports. The history expires by itself |
| `npm run infra:bootstrap -- prod` | Yes | Applies `infra/bootstrap/prod` with the same refusals as the shared one, and checks the GitHub environments first ([R3](../research.md)). Refuses a plan in which a policy's text is not known yet. Ends with `separation:check`, also when nothing changed. Before release 1 that says "production does not exist yet", which is not a pass but no failure either |
| `npm run separation:check` | No | Part B of the [separation check](access.md#part-b-awss-own-policy-simulator-for-what-the-roles-cannot-find-and-the-other-direction): asks AWS's policy simulator whether dev and production can reach each other. Prints names of attempts and "refused", "ALLOWED", or "unclear", never an ID. Fails unless every answer is "refused" and everything it must check exists. It also says whether production's Amazon provider is "there" or "not there yet", which is no failure. It covers both environments, so it takes no name |

## Refuse production

`infra:destroy`, `infra:rebuild`, `test-users`, and `course`. They end with "This command never runs on prod" and
have no option to continue. Production's two test-user entries are not created. The first two refuse before they
read any state.

## `restore`

| Step | Shows |
|------|-------|
| Refuses | A time in the future, more than 30 days ago, or before production's first release |
| Before asking | The time in both zones; how many people, courses, texts, and files would be added, changed, and removed; each person who would **gain** access: name, status and roles now and then |
| For each of those people | "Give this back? (yes/no)". The default is no: they get the lesser of the two states |
| Then | The owner types `prod` |
| At the end | "Matches the chosen time", or each kind of difference with its count; the time it took; the time to use as the way back, and the last day it works |

"Gains access" means: approved then and not now, a role then that is missing now, or placed in a class then and not
now. "Lesser" means the present status, only the roles held at both times, and the present placement.

If it stops halfway, running it again with the same time finishes it: each step first looks at what is already
right. The time for the way back is kept from the first run, in the recovery bucket, under `records/`. Exports go under
`exports/` ([names](../data-model.md#kept-history)).
