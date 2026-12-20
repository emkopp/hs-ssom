# Contract: Pages and Access

## Access

| | Not signed in | Not yet approved, declined, or paused | Any approved role |
|---|---|---|---|
| `GET /api/notes` | 401 | 403 | 403, was 200 |
| `POST /api/notes` | 401 | 403 | 403, was 201 |
| `DELETE /api/notes/{noteId}` | 401 | 403 | 403, was 204 |
| `abilities` in `GET /api/me` | 401 | Empty, as now | As now, without `notes.own` |

A refusal is the present `forbidden` answer. It comes before any note is read or written. Support views are
refused as they are today.

## Arriving

| Who | After signing in | Opening `/notes` |
|-----|------------------|------------------|
| May see courses (student, teacher, administrator, support) | `/courses` | `/courses` |
| Approved guest | `/account` | `/account` |
| New, waiting, declined, or paused | `/account` | `/account` |
| Amazon sign-in with no account yet, or a connection in progress | `/account`, as now | `/account` |
| The account cannot be read | `/account`, which says so and offers Retry | The page says so and offers Retry |
| Not signed in | | Asked to sign in first, then as above |

The browser's Back button does not return to `/notes` or to the sign-in step.

While it waits, the old address shows the words the sign-in step uses: "Signing in" as its heading, and the
present messages under it.

## Words

Approved by the owner on 2026-12-20. They are in the "Wording" table of [spec.md](../spec.md), and replace
the matching lines of [spec 003's home page](../../003-site-branding/contracts/home-page.md) and
[spec 006's privacy page](../../006-amazon-sign-in/contracts/pages-and-text.md). The privacy page's date
becomes the date of the pull request.

No other words change. The notes pages keep theirs for when they are shown.
