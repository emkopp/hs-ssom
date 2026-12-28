# Contract: Addresses, Configuration, and Outputs

Stages are defined in [data-model.md](../data-model.md#domain-stage-dev-setting). The API
contract of the first feature is unchanged.

## Address behavior at stage `main`

| Request | Answer |
|---------|--------|
| `https://dev.hs-ssom.org/<path>` | The site |
| `http://dev.hs-ssom.org/<path>` | 301 to the same path over HTTPS |
| `https://<assigned>/<path>?<query>` (not `/api/*`) | 302 to the same path and query on `https://dev.hs-ssom.org` |
| `http://<assigned>/<path>` | 301 to HTTPS, then as above |
| `/api/*` on either address | As today |
| `hs-ssom.org`, `www.hs-ssom.org` | Unchanged; not served by this project |

At stages `none` and `attached`, no address redirects to another.

## Sign-in settings

| Setting | `none` | `attached` | `main` |
|---------|--------|------------|--------|
| Callback addresses (`/auth/callback`) | Assigned | Assigned and domain | Domain |
| Sign-out addresses (`/`) | Assigned | Assigned and domain | Domain |
| `http://localhost:5173` entries | Kept | Kept | Kept |

## OpenTofu interface

Web module inputs:

| Input | Meaning |
|-------|---------|
| `domain` | `null`, or the name and the certificate to attach |
| `domain_is_main` | Make the domain the main address; refused when `domain` is `null` |

Auth module input:

| Input | Meaning |
|-------|---------|
| `additional_sites` | More HTTPS origins whose callback and sign-out addresses are registered |

Dev outputs:

| Output | Value | Used by |
|--------|-------|---------|
| `site_url` | The **main** address for the stage | Smoke test, release tests, status, publishing |
| `assigned_url` | The assigned address | Redirect smoke test, status |
| `domain_url` | `https://dev.hs-ssom.org`, or empty at `none` | Smoke test |
| `domain_target` | The name the `dev` record must point at | Status, rebuild and setup steps |

Bootstrap output: the validation record's name and value. Neither the assigned name nor the
validation values are written into the repository (FR-014).

## Owner commands

One new bootstrap mode, `npm run infra:bootstrap -- replace-certificate` (owner): as
`update`, and requests the certificate again; refused once it is issued.
`npm run status -- dev` also shows the stage's main address, the assigned
address, and the record target. `infra:destroy` reminds the owner to remove the `dev`
record first; `infra:rebuild` prints the new target when it finishes.
