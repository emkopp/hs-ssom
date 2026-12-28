# Data Model: How Often a Class Meets

Extends [spec 010](../010-teach-and-weeks/data-model.md). Nothing else changes: no new item, key,
index, or migration.

## Outline (`COURSE#<classId>#<yearId>`, `OUTLINE`)

| Field | Rule | When absent (saved before this feature) |
|-------|------|-----------------------------------------|
| `every` (**new**) | `week`, `2-weeks`, or `month` | `week` |

- Read with the outline, and written in the same transaction as the weeks it was used for (AP-5).
- A change without `every` keeps the stored value. Any other value is refused with
  `400 invalid_request`.
- It counts towards the 350 KB limit of the outline, by at most 20 bytes.

## Frequency and dates

| `every` | Date of the n-th new week (n = 0, 1, …) from the first date `d` | Offered first date |
|---------|------------------------------------------------------------------|--------------------|
| `week` | `d` + 7·n days | Last dated week + 7 days |
| `2-weeks` | `d` + 14·n days | Last dated week + 14 days |
| `month` | In the n-th month after `d`'s, the same weekday in the same place (1st to 5th) as `d`; the month's last such weekday where it has no 5th | The same, one month after the last dated week |

Dates are calendar dates, `YYYY-MM-DD`, counted in UTC ([R3](research.md)). The rules live in
`packages/shared`, used by the web app now and by the import of spec 013 later.

## Access patterns

None new. AP-2 (get the outline) returns the field; AP-5 (put the outline) writes it.

## Analytics

No change. The field appears in `other_fields` of the outline's row in `courses-all-items`
([R5](research.md)).
