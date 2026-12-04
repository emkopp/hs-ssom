# Data Model: Own Domain Name

No stored application data changes: no table, key, or index is added or altered
([spec](spec.md#access-patterns)). The items below are configuration with a lifecycle.

## Certificate

| Field | Value or rule |
|-------|---------------|
| Name covered | `dev.hs-ssom.org` only |
| Defined in | `infra/bootstrap`, Region `us-east-1` |
| Survives dev teardown | Yes (FR-015) |

States: **requested** → (validation record published) → **issued** → renewed automatically.
A request not validated within 72 hours **times out** and must be requested again. Dev can
attach only an issued certificate.

## Records at Squarespace (owner)

| Record | Type | Points at | Lifetime |
|--------|------|-----------|----------|
| Validation record | CNAME | Value given by the certificate | Permanent; renewal depends on it |
| `dev` | CNAME | The distribution's assigned name | Remove before a teardown; add after a rebuild |

The apex, `www`, and TXT records are not touched.

## Domain stage (dev setting)

| Stage | Distribution | Sign-in, checker, tests | Assigned address |
|-------|--------------|-------------------------|------------------|
| `none` (today) | Assigned name only | Assigned address | Serves the site |
| `attached` | Also answers to `dev.hs-ssom.org` | Sign-in at both; checker and tests at the assigned address | Serves the site |
| `main` | Same as `attached` | `https://dev.hs-ssom.org` | Redirects to the domain |

Allowed moves: `none` → `attached` → `main`, and back one step at a time. The setting is
public and committed; changing it is a normal release. A rebuild builds whatever stage
`main` holds.
