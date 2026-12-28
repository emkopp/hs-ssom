# Contract: Roles and Abilities

Defined once in `packages/shared`. A person's abilities are the union of their roles'
abilities, and only while `status` is `approved`.

| Ability | guest | student | teacher | administrator | support |
|---------|-------|---------|---------|---------------|---------|
| `notes.own` (*) | Yes | Yes | Yes | Yes | Yes |
| `fasttracks.view` (**) | Yes | Yes | Yes | Yes | Yes |
| `placement.own` | No | Yes | Yes | Yes | Yes |
| `courses.view` | No | Yes | Yes | Yes | Yes |
| `courses.teach` | No | No | Yes | Yes | No |
| `admin.view` | No | No | No | Yes | Yes |
| `admin.change` | No | No | No | Yes | No |
| `support.impersonate` | No | No | No | No | Yes |
| `architecture.view` (**) | No | No | No | Yes | Yes |

(*) No one has it while notes are hidden ([spec 011](../../011-hide-notes/spec.md)).

(**) The web app alone uses it, to choose what to show: no route needs it
([spec 016](../../016-fast-tracks/spec.md)).

Everyone signed in, whatever their status, may read their own status and set their name.

## Rules the service applies

1. Look up the caller's record on every protected request. No record means no ability.
2. During an impersonation or role view, abilities are the target's, every change is refused
   except ending the session, and note text is never returned.
3. Impersonation targets: approved or suspended people who are not administrators or
   support.
4. Only `admin.change` may give or remove any role. The last administrator cannot be removed
   or suspended.
5. Something limited to a class or year is allowed only if the caller has that placement, or
   has `admin.view`.
