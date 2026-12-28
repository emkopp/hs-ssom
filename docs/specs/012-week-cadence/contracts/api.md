# Contract: Course API changes

Extends [spec 010's contract](../../010-teach-and-weeks/contracts/api.md). Only the routes below
change. Their schemas are in `packages/shared/src/courses.ts`.

| Route | Change |
|-------|--------|
| `GET /api/courses/{course}` with `teaching=true` | The reply gains `every`: `week`, `2-weeks`, or `month`. A class saved before this feature gives `week` |
| `GET /api/courses/{course}` without `teaching` | Unchanged: no `every` ([R2](../research.md)) |
| `PUT /api/courses/{course}` | The body MAY have `every`. Present, it is saved with the change; left out, the stored value is kept. The reply, a teaching view, has `every` |

Every other field of the body stays required, as in spec 010.

## Refusals

| Code | When |
|------|------|
| `400 invalid_request` | `every` is not one of the three values |

No new code. A refusal names no class, week, or value (spec 010, FR-021).

## Schemas

- `everySchema`: `z.enum(['week', '2-weeks', 'month'])`.
- `storedOutlineSchema`: `every` with the default `week`.
- `saveCourseSchema`: `every` optional.
- `courseSchema`: `every` optional, so that the web app reads a reply from the service before the
  release as `week`.
