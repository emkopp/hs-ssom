-- How long each decided person waited between joining the approval queue and the first
-- decision, newest decision first, from the latest copy.
--
-- "queuedAt" is on the person's PROFILE item. Each decision is a change record, an item
-- whose sort key starts with CHANGE#, with action "approve" or "decline" and time "at".
-- Values are wrapped in their DynamoDB type: ".S" for text.
WITH copy AS (
  SELECT line
  FROM people_items
  WHERE day = (SELECT max(day) FROM people_items)
),
queued AS (
  SELECT
    json_extract_scalar(line, '$.Item.pk.S') AS pk,
    from_iso8601_timestamp(json_extract_scalar(line, '$.Item.queuedAt.S')) AS queued_at
  FROM copy
  WHERE json_extract_scalar(line, '$.Item.sk.S') = 'PROFILE'
    AND json_extract_scalar(line, '$.Item.queuedAt.S') IS NOT NULL
),
decisions AS (
  SELECT
    json_extract_scalar(line, '$.Item.pk.S') AS pk,
    json_extract_scalar(line, '$.Item.action.S') AS decision,
    from_iso8601_timestamp(json_extract_scalar(line, '$.Item.at.S')) AS decided_at
  FROM copy
  WHERE starts_with(json_extract_scalar(line, '$.Item.sk.S'), 'CHANGE#')
    AND json_extract_scalar(line, '$.Item.action.S') IN ('approve', 'decline')
),
first_decisions AS (
  SELECT pk, min_by(decision, decided_at) AS decision, min(decided_at) AS decided_at
  FROM decisions
  GROUP BY pk
)
SELECT
  substr(queued.pk, length('PERSON#') + 1) AS person_id,
  first_decisions.decision,
  queued.queued_at,
  first_decisions.decided_at,
  round(CAST(date_diff('second', queued.queued_at, first_decisions.decided_at) AS double) / 3600, 1)
    AS wait_hours
FROM queued
JOIN first_decisions ON first_decisions.pk = queued.pk
ORDER BY first_decisions.decided_at DESC;
