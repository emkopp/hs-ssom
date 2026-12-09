# Verification: Sign In with Amazon

## Pull request 1: privacy page and groundwork (2026-12-09)

Built on this computer:

| Check | Result |
|-------|--------|
| `npm run check` | Passed |
| `npm test` | 1,991 tests passed |
| `npm run test:integration` | 121 tests passed. A first run, made while the local database was still starting, failed to set up one file |
| `npm run build` | Passed |
| `npm run infra:check`, including bootstrap tests | Passed; no security findings |
| Read-only plan, dev | 2 to add (the two Parameter Store entries), 0 to change, 0 to destroy |
| Read-only plan, bootstrap | 0 to add, 5 to change, 0 to destroy: the permissions boundary and four CI policies |

The owner changed two sentences of the privacy wording: technical records are deleted
"within 30 days" (traces are kept longer than logs), and support staff are named with
administrators as able to see a person's details.

**Cost note**: two standard Parameter Store entries, no charge. The plan's estimate stands
(under USD 0.01 a month for the whole feature).
