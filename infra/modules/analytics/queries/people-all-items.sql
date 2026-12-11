-- Every item in the people table, one row each, with its fields in their own columns, from
-- the latest copy. For another day's copy, change the max(day) line to day = 'YYYY-MM-DD'.
--
-- A column is blank where it does not apply to the row's kind. Roles and placements are
-- written out as text, with class and year names in place of their IDs. Times are in UTC.
-- "other_fields" holds any field this query does not know yet, as DynamoDB JSON, so nothing
-- in the copy is hidden. Values in the copy are wrapped in their type: ".S" text, ".N" number,
-- ".L" list, ".M" map, ".BOOL" true or false.
WITH copy AS (
  SELECT
    day,
    json_extract(line, '$.Item') AS item,
    json_extract_scalar(line, '$.Item.pk.S') AS pk,
    json_extract_scalar(line, '$.Item.sk.S') AS sk
  FROM people_items
  WHERE day = (SELECT max(day) FROM people_items)
),
names AS (
  SELECT
    map_agg(sk, json_extract_scalar(item, '$.name.S')) FILTER (WHERE pk = 'LIST#CLASS')
      AS class_names,
    map_agg(sk, json_extract_scalar(item, '$.name.S')) FILTER (WHERE pk = 'LIST#YEAR')
      AS year_names
  FROM copy
),
fields AS (
  SELECT
    copy.*,
    names.*,
    CASE
      WHEN sk = 'PROFILE' THEN 'person'
      WHEN starts_with(sk, 'CHANGE#') THEN 'change'
      WHEN sk = 'SESSION' THEN 'support session'
      WHEN pk = 'LIST#CLASS' THEN 'class'
      WHEN pk = 'LIST#YEAR' THEN 'year level'
      WHEN pk = 'COUNT#ADMIN' THEN 'administrator count'
      WHEN starts_with(pk, 'ADDRESS#') THEN 'address reservation'
      WHEN starts_with(pk, 'LINK#') THEN 'link request'
      WHEN starts_with(pk, 'IDEM#') THEN 'request key'
      ELSE 'other'
    END AS kind,
    CAST(json_extract(item, '$.roles.L') AS array(json)) AS roles,
    CAST(json_extract(item, '$.before.M.roles.L') AS array(json)) AS before_roles,
    CAST(json_extract(item, '$.after.M.roles.L') AS array(json)) AS after_roles,
    CAST(json_extract(item, '$.placements.L') AS array(json)) AS placements,
    CAST(json_extract(item, '$.before.M.placements.L') AS array(json)) AS before_placements,
    CAST(json_extract(item, '$.after.M.placements.L') AS array(json)) AS after_placements
  FROM copy
  CROSS JOIN names
)
SELECT
  day AS copy_day,
  kind,
  CASE
    WHEN starts_with(pk, 'PERSON#') THEN substr(pk, length('PERSON#') + 1)
    ELSE json_extract_scalar(item, '$.userId.S')
  END AS person_id,

  -- Person (and the name of a class or year level)
  json_extract_scalar(item, '$.name.S') AS name,
  json_extract_scalar(item, '$.email.S') AS email,
  json_extract_scalar(item, '$.status.S') AS status,
  array_join(transform(roles, r -> json_extract_scalar(r, '$.S')), ', ') AS roles,
  array_join(transform(placements, p ->
    coalesce(element_at(class_names, json_extract_scalar(p, '$.M.classId.S')),
             json_extract_scalar(p, '$.M.classId.S'))
    || ' / ' ||
    coalesce(element_at(year_names, json_extract_scalar(p, '$.M.yearId.S')),
             json_extract_scalar(p, '$.M.yearId.S'))
  ), '; ') AS placements,
  from_iso8601_timestamp(json_extract_scalar(item, '$.createdAt.S')) AS created_at,
  from_iso8601_timestamp(json_extract_scalar(item, '$.queuedAt.S')) AS queued_at,
  json_extract_scalar(item, '$.queue.S') = 'waiting' AS in_approval_queue,
  CAST(json_extract_scalar(item, '$.version.N') AS integer) AS version,
  json_extract_scalar(item, '$.nameKey.S') AS sort_name,

  -- Change record: who did what, and the person's standing before and after
  from_iso8601_timestamp(json_extract_scalar(item, '$.at.S')) AS changed_at,
  coalesce(json_extract_scalar(item, '$.actor.S'),
           CASE WHEN starts_with(pk, 'IDEM#') THEN substr(pk, length('IDEM#') + 1) END)
    AS actor_id,
  json_extract_scalar(item, '$.action.S') AS action,
  json_extract_scalar(item, '$.before.M.status.S') AS before_status,
  json_extract_scalar(item, '$.after.M.status.S') AS after_status,
  array_join(transform(before_roles, r -> json_extract_scalar(r, '$.S')), ', ') AS before_roles,
  array_join(transform(after_roles, r -> json_extract_scalar(r, '$.S')), ', ') AS after_roles,
  array_join(transform(before_placements, p ->
    coalesce(element_at(class_names, json_extract_scalar(p, '$.M.classId.S')),
             json_extract_scalar(p, '$.M.classId.S'))
    || ' / ' ||
    coalesce(element_at(year_names, json_extract_scalar(p, '$.M.yearId.S')),
             json_extract_scalar(p, '$.M.yearId.S'))
  ), '; ') AS before_placements,
  array_join(transform(after_placements, p ->
    coalesce(element_at(class_names, json_extract_scalar(p, '$.M.classId.S')),
             json_extract_scalar(p, '$.M.classId.S'))
    || ' / ' ||
    coalesce(element_at(year_names, json_extract_scalar(p, '$.M.yearId.S')),
             json_extract_scalar(p, '$.M.yearId.S'))
  ), '; ') AS after_placements,

  -- Class or year level
  CASE WHEN pk IN ('LIST#CLASS', 'LIST#YEAR') THEN sk END AS list_id,
  CAST(json_extract_scalar(item, '$.retired.BOOL') AS boolean) AS retired,
  CAST(json_extract_scalar(item, '$.order.N') AS integer) AS year_order,

  -- Support session: whom or which role a support person is viewing as
  json_extract_scalar(item, '$.targetId.S') AS session_target_person_id,
  json_extract_scalar(item, '$.targetRole.S') AS session_target_role,
  from_iso8601_timestamp(json_extract_scalar(item, '$.startedAt.S')) AS session_started_at,

  -- Administrator count
  CAST(json_extract_scalar(item, '$.total.N') AS integer) AS administrator_total,

  -- Amazon sign-in link request (the address reservation's person is in person_id)
  json_extract_scalar(item, '$.providerUserId.S') AS provider_user_id,
  json_extract_scalar(item, '$.providerUsername.S') AS provider_username,
  json_extract_scalar(item, '$.usedBy.S') AS link_used_by,

  -- Request key (actor_id is who sent the request)
  CASE WHEN starts_with(pk, 'IDEM#') THEN sk END AS request_key,
  json_extract_scalar(item, '$.fingerprint.S') AS request_fingerprint,

  -- Session, link request, and request key items are removed by DynamoDB after this time
  from_unixtime(CAST(json_extract_scalar(item, '$.expiresAt.N') AS double)) AS expires_at,

  NULLIF(json_format(CAST(map_filter(
    CAST(item AS map(varchar, json)),
    (k, v) -> NOT contains(ARRAY[
      'pk', 'sk', 'userId', 'name', 'email', 'status', 'roles', 'placements', 'createdAt',
      'queuedAt', 'queue', 'version', 'nameKey', 'at', 'actor', 'action', 'before', 'after',
      'retired', 'order', 'targetId', 'targetRole', 'startedAt', 'total', 'providerUserId',
      'providerUsername', 'usedBy', 'fingerprint', 'expiresAt'
    ], k)
  ) AS json)), '{}') AS other_fields,
  pk,
  sk
FROM fields
ORDER BY kind, person_id, changed_at, year_order, name;
