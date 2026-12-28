# Contract: API

All need `admin.change`, which only approved administrators have. `{list}` is `classes` or `years`. Any other
caller gets `403 forbidden`. As everywhere, a support person who views the role administrator may look
(`GET`) but change nothing. No reply or log holds a course's text or a file name (FR-013).

## `GET /api/admin/{list}/{id}/material`

What a delete would lose. It changes nothing.

```json
{ "people": 0, "weeks": 2, "texts": 1, "files": 3, "state": "3f9a1c07be4255d08b7e6a1c92f04d3e", "deleting": false }
```

`404 not_found` when there is no such entry. `409 not_retired` when it is active.

## `DELETE /api/admin/{list}/{id}?state={state}`

Headers: `idempotency-key`, as for other changes.

| Reply | When | What changed |
|-------|------|--------------|
| `200 {"done": true}` | The entry and all its material are gone, or this same request already did it | Deleted |
| `200 {"done": false}` | It is going well but needs another request, with the same key | Partly deleted |
| `400 invalid_request` | An ID, key, or `state` that is missing or not valid | Nothing |
| `404 not_found` | There is no such entry | Nothing |
| `409 not_retired` | The entry is active | Nothing |
| `409 people_placed`, with the number in its message | Someone is placed | Nothing |
| `409 conflict` | It changed since `state` was given | Nothing |
| `500`, `503` | Something failed | Perhaps partly deleted. The list shows `deleting` |

Error replies have the same body as everywhere else, so after a `409` the page loads the numbers again.

On an entry that is already marked, `state` is not compared: this finishes a stopped delete.

## Changed replies

- `GET /api/admin/classes` and `/years`: an entry may have `"deleting": true`. It is left out otherwise, so
  pages loaded before the release keep working unless a delete is under way.
- `PUT /api/admin/{list}/{id}`: `409 conflict` while the entry is being deleted.
- `/api/courses` and everything under it: a class or year level being deleted is treated as not there.

## Schemas (`packages/shared/src/people.ts`)

`materialSchema`, `deleteEntryQuerySchema`, `deleteResultSchema`, and `deleting` as an optional `true` in
`classSchema` and `yearSchema`. The request to save an entry does not accept `deleting`.
