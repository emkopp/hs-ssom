# Contract: Pages, Links, and Abilities

The approved words are in [spec.md](../spec.md#wording) and are not repeated here.

## Abilities

Added to the [table of roles and abilities](../../004-roles-and-admin/contracts/access.md):

| Ability | guest | student | teacher | administrator | support |
|---------|-------|---------|---------|---------------|---------|
| `fasttracks.view` | Yes | Yes | Yes | Yes | Yes |
| `architecture.view` | No | No | No | Yes | Yes |

As with every ability, only an approved person has it, and a support view uses those of the person or role viewed.
`support.impersonate` does not change. The service checks neither new ability, because no route needs one.

## Addresses

| Address | Needs | Tab title |
|---------|-------|-----------|
| `/fast-tracks` | `fasttracks.view` | Fast Tracks · HS-SSOM |
| `/fast-tracks/{id}` | `fasttracks.view` | The fast track's title, such as The Didache · HS-SSOM |
| `/support` | `support.impersonate` or `architecture.view` | As today |
| `/support/architecture` | `architecture.view` | Architecture · HS-SSOM |

All are member pages: signing in comes first. Without the ability: the heading and "You do not have access to this
page." An `{id}` that is not in the list: the "not found" page.

## Links

Order of the member links: **Fast Tracks**, Notes (hidden today), Courses, Teach, Account, Admin, Support. Support is
shown for either of its two abilities. The banner stands between the headline panel and the quick links, and only for
`fasttracks.view`. While the account is being read, or cannot be, there is none.

`/support` shows the two view tools only for `support.impersonate`, and below them the Architecture link only for
`architecture.view`.

## The Didache page

In order: heading and first line, the road, the part buttons, search with **Read it all**, results, the chapter with its
topic notes beside it (below it on a narrow screen), then "About this text", "About the links", and the choice of Bible
site, labelled "Open Bible links in".

| Part | Behavior |
|------|----------|
| Stop on the road | A button named "Chapter 5: The way of death". Enter and Space work. The present one is marked for screen readers too |
| Part button | Opens the part's first chapter. Pressed while the present chapter is in that part |
| Back, On | Named with where they lead. None before 1 or after 16 |
| After any move | The chapter is scrolled into view, and focus goes to its heading |
| Read it all | All chapters, without topic notes. No stop or part is marked. Choosing one returns to the stop by stop view |
| Search | Every word must be in the verse, from the start of a word. "Quoted words" must match exactly. At least 2 letters. The count is announced. Matches are marked in the results and the text |
| A result | Opens its chapter and moves to the verse, which is lit up briefly, or outlined where motion is reduced |
| Note number | In the text, and beside "Riddle's title" for the 14 chapter notes. Opens the box and moves focus to its heading. Close or Escape returns focus |
| Bible link | New tab. Its name says that it opens a Bible site. Tobit and Sirach always open at Bible Gateway |

The stop, the search, and the view are not kept in the address.

## The Architecture page

In order: heading, the approved text with the date, the switch, the diagram, the design patterns panel, then the text:
**Steps** for the whole site, or the model's description for ETL and analytics.

| Part | Behavior |
|------|----------|
| Diagram | Scrolls inside its own box on a narrow screen. Each part is a button whose name also says what it connects to |
| Choosing a part | Traces its connections, dims the rest, and lists only its patterns. Choosing it again, or Escape, clears it. Pointing at it or moving focus to it traces for that moment |
| Design patterns panel | A button opens and closes it. Patterns are grouped by status, with a switch between AWS and Azure lists. Choosing one shows its places in the diagram, numbered as in the panel |
| Switch | Changes the diagram, the patterns, and the text, and clears any choice |

## The failure message

Approved by the owner on 2026-12-27. It is not among the words in the spec.

If the code of a page cannot be fetched: "The page could not be loaded. Load it again." It follows the form of the
site's other messages.
