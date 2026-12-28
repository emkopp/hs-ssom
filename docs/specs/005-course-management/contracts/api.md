# Contract: Course API (`courses` function)

All need a valid access token and `courses.view`, take and return JSON, and use shared Zod
schemas. Changes need `Idempotency-Key`. `{course}` is `{classId}/{yearId}`. Errors are the
existing ones.

| Route | Access | Does | PR |
|-------|--------|------|----|
| `GET /api/courses` | `courses.view` | The caller's courses: IDs, class and year names, whether they may edit | 1 |
| `GET /api/courses/{course}` | read | `{className, yearName, version, mayEdit, sections}` | 1 |
| `PUT /api/courses/{course}` | edit | `{version, sections}`: add, rename, reorder, delete sections; retitle, reorder, delete items. It cannot create items or change what they are | 1 |
| `POST /api/courses/{course}/sections/{sectionId}/texts` | edit | `{title, body}` adds a text to the end of the section and returns `201 {id, version}`; the same request key returns the same text | 2 |
| `GET /api/courses/{course}/texts/{itemId}` | read | `{title, body, version, mayEdit}`; `404` unless the item is a text listed in the course | 2 |
| `PUT /api/courses/{course}/texts/{itemId}` | edit | `{version, body}` returns `{version}`; `409 conflict` if the text changed meanwhile. The title is changed with the outline | 2 |
| `POST /api/courses/{course}/sections/{sectionId}/uploads` | edit | `{fileName, size}` returns `201 {uploadId, url, fields}`, valid 5 minutes. Only the file's kind is taken from the name; it is not kept | 3 |
| `POST /api/courses/{course}/sections/{sectionId}/documents` | edit | `{uploadId, title}`: checks the file and adds it | 3 |
| `GET /api/courses/{course}/documents/{itemId}/link?as=view or download` | read | `{url}`, valid 5 minutes | 3 |

A new error code, `not_accepted` (`400`), says a file is not a PDF or Word document or is too
large. A text request may be up to 128 KB.
