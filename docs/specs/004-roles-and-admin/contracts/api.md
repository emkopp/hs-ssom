# Contract: API

All routes need a valid access token, take and return JSON, and are checked against shared
Zod schemas. Errors keep the existing body; new codes are `forbidden`, `not_found`, and
`conflict`, plus
`last_administrator` (`409`: the change would leave no administrator). Changes need an `Idempotency-Key` header, as adding a note does.

## Own account (`people` function)

| Route | Does |
|-------|------|
| `GET /api/me` | Name, status, roles, abilities, placements, and any impersonation |
| `PUT /api/me/name` | `{name}`. Moves `new` to `waiting` |

## Admin (`admin` function)

| Route | Ability | Does |
|-------|---------|------|
| `GET /api/admin/queue?cursor=` | `admin.view` | Waiting people, oldest first |
| `GET /api/admin/people?status=&role=&classId=&yearId=&cursor=` | `admin.view` | Members by name (`status` defaults to `approved`) |
| `GET /api/admin/people?email=` | `admin.view` | Exact address |
| `GET /api/admin/people/{userId}` | `admin.view` | One person with change records |
| `POST /api/admin/people/{userId}/decision` | `admin.change` | `{version, decision: approve or decline, role}` |
| `PUT /api/admin/people/{userId}/roles` | `admin.change` | `{version, roles}` |
| `PUT /api/admin/people/{userId}/status` | `admin.change` | `{version, status: approved or suspended}` |
| `PUT /api/admin/people/{userId}/placements` | `admin.change` | `{version, placements}` |
| `GET /api/admin/classes`, `GET /api/admin/years` | `admin.view` | Lists |
| `PUT /api/admin/classes/{id}`, `PUT /api/admin/years/{id}` | `admin.change` | Add, rename, or retire |

## Support (`admin` function)

| Route | Does |
|-------|------|
| `PUT /api/support/session` | `{userId}` or `{role}`. Starts, for 30 minutes |
| `DELETE /api/support/session` | Ends. Allowed during a session |

## Notes (changed)

The three routes also need `notes.own`: `403 forbidden` for anyone without it and during any
session.
