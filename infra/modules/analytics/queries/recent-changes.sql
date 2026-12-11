-- Changes made to people in the last 30 days, newest first, from the latest copy.
--
-- Each change is an item whose sort key starts with CHANGE#. "actor" is who made it,
-- "action" what kind it was, and "before" and "after" the person's status, roles, and
-- placements, still in DynamoDB JSON (".S" for text, ".L" for a list, ".M" for a map).
WITH copy AS (
  SELECT line
  FROM people_items
  WHERE day = (SELECT max(day) FROM people_items)
),
changes AS (
  SELECT
    substr(json_extract_scalar(line, '$.Item.pk.S'), length('PERSON#') + 1) AS person_id,
    json_extract_scalar(line, '$.Item.actor.S') AS actor_id,
    json_extract_scalar(line, '$.Item.action.S') AS action,
    from_iso8601_timestamp(json_extract_scalar(line, '$.Item.at.S')) AS changed_at,
    json_format(json_extract(line, '$.Item.before.M')) AS before,
    json_format(json_extract(line, '$.Item.after.M')) AS after
  FROM copy
  WHERE starts_with(json_extract_scalar(line, '$.Item.sk.S'), 'CHANGE#')
)
SELECT person_id, actor_id, action, changed_at, before, after
FROM changes
WHERE changed_at >= current_timestamp - INTERVAL '30' DAY
ORDER BY changed_at DESC;
