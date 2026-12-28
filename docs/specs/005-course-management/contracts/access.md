# Contract: Course Access

One rule, `courseAccess(person, classId, yearId)` in `packages/shared`, giving `edit`, `read`,
or nothing. `person` is who the answer is about: during a support view, what is viewed.

| Person (approved) | Placed there | Not placed there |
|-------------------|--------------|------------------|
| Administrator | edit | edit |
| Teacher | edit | nothing |
| Student | read | nothing |
| Support | read | read |
| Guest | nothing | nothing |
| Any status but approved | nothing | nothing |

With several roles, the most allowed wins. A new ability, `courses.view`, belongs to student,
teacher, administrator, and support, and decides whether Courses is offered.

During a support view every change is refused, whatever the viewed person may do (spec 004).
A student or teacher role view has no placement, so no course.

A refused course answers `403`. A course whose class or year does not exist answers `404`.
