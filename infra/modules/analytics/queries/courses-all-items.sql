-- Everything in the courses table, from the latest copy, in reading order: each course's
-- syllabus, then one row for each item in its outline, with the words in the same row. Then one
-- row each for anything else in the table: texts no outline lists, uploads not yet added,
-- request keys.
-- For another day's copy, change both max(day) lines to day = 'YYYY-MM-DD'.
--
-- A column is blank where it does not apply to the row's kind. Class and year names come from
-- the people copy of the same day; a row shows the ID when there is no name. Times are in UTC.
-- "text" is the words of a text or syllabus with its formatting left out. "other_fields" holds
-- any field this query does not know yet, as DynamoDB JSON, so nothing in the copy is hidden.
-- Values in the copy are wrapped in their type: ".S" text, ".N" number, ".BOOL" true or false, ".L" list,
-- ".M" map. Which week is this week, and whether the syllabus is open, are in course-contents.
WITH copy AS (
  SELECT
    day,
    json_extract(line, '$.Item') AS item,
    json_extract_scalar(line, '$.Item.pk.S') AS pk,
    json_extract_scalar(line, '$.Item.sk.S') AS sk
  FROM courses_items
  WHERE day = (SELECT max(day) FROM courses_items)
),
lists AS (
  SELECT
    json_extract_scalar(line, '$.Item.pk.S') AS pk,
    json_extract_scalar(line, '$.Item.sk.S') AS sk,
    json_extract_scalar(line, '$.Item.name.S') AS name,
    CAST(json_extract_scalar(line, '$.Item.order.N') AS integer) AS year_order
  FROM people_items
  WHERE day = (SELECT max(day) FROM courses_items)
    AND json_extract_scalar(line, '$.Item.pk.S') IN ('LIST#CLASS', 'LIST#YEAR')
),
names AS (
  SELECT
    map_agg(sk, name) FILTER (WHERE pk = 'LIST#CLASS') AS class_names,
    map_agg(sk, name) FILTER (WHERE pk = 'LIST#YEAR') AS year_names,
    map_agg(sk, year_order) FILTER (WHERE pk = 'LIST#YEAR') AS year_orders
  FROM lists
),
-- A text's body is the editor's document stored as JSON text. Its words are the "text"
-- values, in order. Each block (paragraph, heading, list item, table cell) and line break
-- is first turned into a space, so that words from different blocks do not run together.
fields AS (
  SELECT
    copy.*,
    CASE WHEN starts_with(pk, 'COURSE#') THEN split_part(pk, '#', 2) END AS class_id,
    CASE WHEN starts_with(pk, 'COURSE#') THEN split_part(pk, '#', 3) END AS year_id,
    CAST(json_extract_scalar(item, '$.version.N') AS integer) AS version,
    trim(regexp_replace(replace(replace(array_join(regexp_extract_all(
      regexp_replace(
        json_extract_scalar(item, '$.body.S'),
        '"type":"(paragraph|heading|listItem|tableCell|tableHeader|hardBreak)"',
        '"text":" "'
      ),
      '"text":"((?:[^"\\]|\\.)*)"', 1
    ), ''), '\"', '"'), '\\', '\'), '\s+', ' ')) AS words
  FROM copy
),
texts AS (
  SELECT pk, substr(sk, length('TEXT#') + 1) AS item_id, version, words
  FROM fields
  WHERE starts_with(sk, 'TEXT#')
),
-- Every item of every outline, to tell which texts an outline lists.
listed AS (
  SELECT DISTINCT fields.pk, json_extract_scalar(entry, '$.M.id.S') AS item_id
  FROM fields
  CROSS JOIN UNNEST(CAST(json_extract(item, '$.sections.L') AS array(json))) AS s (section)
  CROSS JOIN UNNEST(CAST(json_extract(section, '$.M.items.L') AS array(json))) AS e (entry)
  WHERE fields.sk = 'OUTLINE'
)
SELECT
  f.day AS copy_day,
  CASE
    WHEN f.sk = 'OUTLINE' AND s.section IS NULL THEN 'course with no sections'
    WHEN f.sk = 'OUTLINE' AND e.entry IS NULL THEN 'empty section'
    WHEN f.sk = 'OUTLINE' THEN 'course item'
    WHEN f.sk = 'SYLLABUS' THEN 'syllabus'
    WHEN starts_with(f.sk, 'TEXT#') THEN 'text not in outline'
    WHEN starts_with(f.sk, 'UPLOAD#') THEN 'upload not yet added'
    WHEN starts_with(f.pk, 'IDEM#') THEN 'request key'
    ELSE 'other'
  END AS kind,
  coalesce(element_at(n.class_names, f.class_id), f.class_id) AS class,
  coalesce(element_at(n.year_names, f.year_id), f.year_id) AS year,

  -- Where the item sits in the outline
  s.section_no,
  json_extract_scalar(s.section, '$.M.title.S') AS section_title,
  NULLIF(json_extract_scalar(s.section, '$.M.topic.S'), '') AS section_topic,
  json_extract_scalar(s.section, '$.M.date.S') AS section_date,
  -- One saved before weeks could be opened has no "open", and counts as open.
  CASE WHEN s.section IS NOT NULL
    THEN coalesce(json_extract_scalar(s.section, '$.M.open.BOOL'), 'true') = 'true' END
    AS section_open,
  e.item_no,
  json_extract_scalar(e.entry, '$.M.kind.S') AS item_kind,
  json_extract_scalar(e.entry, '$.M.title.S') AS item_title,

  -- A document's file, or the file an upload is for
  coalesce(json_extract_scalar(e.entry, '$.M.fileType.S'),
           json_extract_scalar(f.item, '$.fileType.S')) AS file_type,
  round(CAST(json_extract_scalar(e.entry, '$.M.size.N') AS double) / 1024, 1) AS file_size_kb,

  -- The words and version of a text or syllabus
  CASE WHEN f.sk = 'OUTLINE' THEN t.words ELSE f.words END AS text,
  CASE WHEN f.sk = 'OUTLINE' THEN t.version
       WHEN f.sk = 'SYLLABUS' OR starts_with(f.sk, 'TEXT#') THEN f.version END
    AS text_version,
  CASE WHEN f.sk = 'OUTLINE' THEN f.version END AS outline_version,

  -- IDs
  f.class_id,
  f.year_id,
  coalesce(json_extract_scalar(s.section, '$.M.id.S'),
           json_extract_scalar(f.item, '$.sectionId.S')) AS section_id,
  coalesce(json_extract_scalar(e.entry, '$.M.id.S'),
           CASE WHEN starts_with(f.sk, 'TEXT#') THEN substr(f.sk, length('TEXT#') + 1) END)
    AS item_id,

  -- Upload not yet added: who started it, for which section (section_id) and file type
  CASE WHEN starts_with(f.sk, 'UPLOAD#') THEN substr(f.sk, length('UPLOAD#') + 1) END
    AS upload_id,
  json_extract_scalar(f.item, '$.uploaderId.S') AS uploader_id,

  -- Request key
  CASE WHEN starts_with(f.pk, 'IDEM#') THEN substr(f.pk, length('IDEM#') + 1) END
    AS request_actor_id,
  CASE WHEN starts_with(f.pk, 'IDEM#') THEN f.sk END AS request_key,
  json_extract_scalar(f.item, '$.fingerprint.S') AS request_fingerprint,

  -- Uploads and request keys are removed by DynamoDB after this time
  from_unixtime(CAST(json_extract_scalar(f.item, '$.expiresAt.N') AS double)) AS expires_at,

  NULLIF(json_format(CAST(map_filter(
    CAST(f.item AS map(varchar, json)),
    (k, v) -> NOT contains(ARRAY[
      'pk', 'sk', 'version', 'sections', 'body', 'uploaderId', 'sectionId', 'fileType',
      'expiresAt', 'fingerprint', 'thisWeek', 'syllabusOpen'
    ], k)
  ) AS json)), '{}') AS other_fields,
  f.pk,
  f.sk
FROM fields f
CROSS JOIN names n
LEFT JOIN UNNEST(CAST(json_extract(f.item, '$.sections.L') AS array(json)))
  WITH ORDINALITY AS s (section, section_no) ON true
LEFT JOIN UNNEST(CAST(json_extract(s.section, '$.M.items.L') AS array(json)))
  WITH ORDINALITY AS e (entry, item_no) ON true
LEFT JOIN texts t
  ON t.pk = f.pk AND t.item_id = json_extract_scalar(e.entry, '$.M.id.S')
LEFT JOIN listed l
  ON starts_with(f.sk, 'TEXT#') AND l.pk = f.pk AND l.item_id = substr(f.sk, length('TEXT#') + 1)
WHERE l.item_id IS NULL
ORDER BY
  f.sk NOT IN ('OUTLINE', 'SYLLABUS'),
  class,
  element_at(n.year_orders, f.year_id),
  year,
  f.sk <> 'SYLLABUS',
  s.section_no,
  e.item_no,
  kind,
  f.sk;
