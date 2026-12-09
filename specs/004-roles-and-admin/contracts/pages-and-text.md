# Contract: Pages and Text

**Status: the text changes below were approved by the owner on 2026-12-08** (FR-022). A change
to them needs the owner's approval again.

## Pages

| Address | Who | Shows |
|---------|-----|-------|
| `/account` | Anyone signed in | Status; name form while `new`; placement when approved |
| `/notes` | `notes.own` | As now; others are sent to `/account` |
| `/admin` | `admin.view` | Queue |
| `/admin/people`, `/admin/people/{id}` | `admin.view` | Search and filters; one person |
| `/admin/classes` | `admin.view` | Classes and year levels |
| `/support` | `support.impersonate` | Start a role view or impersonation |

While a session runs, every page has a banner naming the person or role, with a **Stop**
button.

## Home page text

Replaces the matching parts of
[spec 003's approved text](../../003-site-branding/contracts/home-page.md).

| Part | New text |
|------|----------|
| Note under the actions | The school reviews each new account before it can be used. |
| "Getting access" | Anyone can choose Sign up and enter the code that is sent to them. Then give your name, and the school will review your request. Until it is approved you can see only the public pages. |

## Account page text

| Status | Text |
|--------|------|
| `new` | Tell us your name to send your request to the school. |
| `waiting` | Your request is waiting for the school to review it. |
| `declined` | Your request was not approved. |
| `suspended` | Your access is paused. Contact the school. |
| `approved` | Your account is approved. |
| No record | Your account is not set up. Contact the school. |

The owner approved the last two on 2026-12-08, with these labels: "Your account", "Your
name", "Send request", "Go to your notes", "Approval requests", "No one is waiting.", "Role",
"Approve", "Decline", and "You do not have access to this page."

The owner also approved these on 2026-12-08, for the people pages:

- Admin links and list: "Approval requests", "People", "Email address", "Find", "Status",
  "Role", "All roles", "No one matches.", "Loading people…", "The list could not be loaded."
- Statuses: "New", "Waiting", "Approved", "Declined", "Suspended"
- Person page: "Roles", "Save roles", "Suspend", "Restore access", "Status:", "Roles:",
  "History", "Nothing has been changed."
- History: "Approved", "Declined", "Roles changed", "Suspended", "Restored", "Made
  administrator", each followed by "by" and a name, or "the owner"
- Messages: "Choose at least one role.", "The last administrator cannot be removed or
  suspended.", "This person was changed by someone else. The page has been refreshed.", "The
  change was not saved. Try again.", "This person could not be loaded."

The owner also approved these on 2026-12-08, for classes and placements:

- Classes page: "Classes" (admin link), "Classes and year levels", "Year levels", "New
  class", "New year level", "Class name", "Year level name", "Add", "Rename", "Retire",
  "Restore", "Retired", "None yet.", "The lists could not be loaded."
- People filters: "Class", "Year level", "All classes", "All year levels"
- Person page: "Class and year", "Choose…", "Add a placement", "Remove", "Save placement",
  "Choose a class and a year level.", "Each placement can be given once.", "Placement
  changed", "none"
- Account page: "Class and year"

The owner also approved these on 2026-12-08, for support:

- Header and page: "Support", "View as a role", "Role", "View as this role", "View as a
  person", "Email address", "Find", "View as this person"
- Messages: "Administrators and support cannot be viewed.", "Only approved or suspended
  people can be viewed.", "The view was not started. Try again.", "No one matches.", "The
  list could not be loaded."
- Banner: "Viewing as {name}. You can look, but not change anything." and "Viewing as the
  {role} role. You can look, but not change anything.", "Stop", "The view was not stopped.
  Try again."
- Notes page during a view: "Notes are hidden during a support view."
- History: "Support view started", "Support view stopped", "Role view started", "Role view
  stopped"
