# Contract: Course API (`courses` function)

Extends [spec 005's contract](../../005-course-management/contracts/api.md). All routes need a valid
access token and `courses.view`, and use shared Zod schemas. Changes need `Idempotency-Key`.
`{course}` is `{classId}/{yearId}`.

## Reading: what `teaching` does

Every `GET` takes `teaching=true`, or leaves it out.

| | Left out | `teaching=true` |
|---|---|---|
| Who | Anyone who may read the course | Only those who may edit it, or support viewing as one of them; others get `403 forbidden` |
| Unopened week | Name, topic, date; `items` is empty | Everything |
| Content of an unopened week or syllabus | `404 not_found` | Served |

`mayEdit` is `true` only with `teaching=true` and outside a support view.

## Routes

| Route | Access | Does | Change | PR |
|-------|--------|------|--------|----|
| `GET /api/courses` | `courses.view` | The caller's courses. With `teaching=true`, only those they may edit, each with `summary` `{sections, open, thisWeek, next}` if there are 20 or fewer | Extended | 1 |
| `GET /api/courses/{course}` | read | `{className, yearName, version, mayEdit, thisWeek, syllabusOpen, sections}`. `thisWeek` is already worked out, or `null` | Extended | 1 |
| `PUT /api/courses/{course}` | edit | `{version, thisWeek, syllabusOpen, sections: [{id, title, topic, date, open, items}]}`. All fields are required, so a page loaded before the release cannot open or close weeks by leaving them out. Returns the new outline | Extended | 1 |
| `GET /api/courses/{course}/sections/{sectionId}` | read | `{section, texts: {itemId: {version, body}}, pictures: {pictureId: url}}` | **New** | 1 (`pictures` in 3) |
| `GET /api/courses/{course}/syllabus` | read | `{version, body, pictures}`; version 0 and an empty body until written | **New** | 2 |
| `PUT /api/courses/{course}/syllabus` | edit | `{version, body}` returns `{version}` | **New** | 2 |
| `POST /api/courses/{course}/pictures` | edit | `{size}` returns `201 {id, url, fields, viewUrl}`: a form to send one JPEG of up to 2 MB, and a link to show it while writing. Both are valid 5 minutes | **New** | 3 |
| Text, document, and upload routes of spec 005 | As before | As before, with `teaching` on the `GET`s | Extended | 1 |

Saving a text or syllabus that mentions a new picture checks it and moves it into place. Reading one
text by itself also returns `pictures`, as a week does.

## Refusals

| Code | When |
|------|------|
| `409 conflict` | The outline, text, or syllabus changed meanwhile |
| `400 invalid_request` | Not a valid request, including a `thisWeek` that is not open, and a body with anything not allowed |
| `400 too_large` (**new**) | The course's list would pass 350 KB |
| `400 not_accepted` | A new picture is not a JPEG as described, or is too large |
| `400 picture_missing` (**new**) | A newly mentioned picture is gone or was not uploaded by the caller for this course |

Refusals name no title, text, or file (FR-021).

## Abilities

`courses.teach` is added for the teacher and administrator roles. It only decides whether Teach is
offered. Each request is still decided by the person's access to that course.

## Security headers (PR 3)

| Directive | Now | Becomes |
|-----------|-----|---------|
| `img-src` | `'self'` | `'self'` and the files bucket's own address |
| `frame-src` | Not set, so nothing | `https://www.youtube-nocookie.com` |
| Everything else, including `Referrer-Policy: no-referrer` | | Unchanged |
