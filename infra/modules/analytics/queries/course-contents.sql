-- Sections (weeks), texts, and documents in each course, how many weeks are open, and which
-- one is this week, from the latest copies.
--
-- A course's OUTLINE item has "sections", a list of maps, each with "items", a list of
-- maps whose "kind" is "text" or "document". Class and year names come from people_items.
-- Values are wrapped in their DynamoDB type: ".S" for text, ".BOOL" for true or false, ".L" for
-- a list, ".M" for a map. A section without "open" was saved before weeks could be opened, and
-- counts as open, as on the site.
WITH people AS (
  SELECT line
  FROM people_items
  WHERE day = (SELECT max(day) FROM people_items)
),
courses AS (
  SELECT line
  FROM courses_items
  WHERE day = (SELECT max(day) FROM courses_items)
),
classes AS (
  SELECT
    json_extract_scalar(line, '$.Item.sk.S') AS class_id,
    json_extract_scalar(line, '$.Item.name.S') AS class_name
  FROM people
  WHERE json_extract_scalar(line, '$.Item.pk.S') = 'LIST#CLASS'
),
years AS (
  SELECT
    json_extract_scalar(line, '$.Item.sk.S') AS year_id,
    json_extract_scalar(line, '$.Item.name.S') AS year_name,
    CAST(json_extract_scalar(line, '$.Item.order.N') AS integer) AS year_order
  FROM people
  WHERE json_extract_scalar(line, '$.Item.pk.S') = 'LIST#YEAR'
),
-- The course's key is COURSE#<class ID>#<year ID>.
outlines AS (
  SELECT
    split_part(json_extract_scalar(line, '$.Item.pk.S'), '#', 2) AS class_id,
    split_part(json_extract_scalar(line, '$.Item.pk.S'), '#', 3) AS year_id,
    CAST(coalesce(json_extract(line, '$.Item.sections.L'), JSON '[]') AS array(json))
      AS sections,
    json_extract_scalar(line, '$.Item.thisWeek.S') AS chosen_week,
    coalesce(json_extract_scalar(line, '$.Item.syllabusOpen.BOOL'), 'false') = 'true'
      AS syllabus_open
  FROM courses
  WHERE json_extract_scalar(line, '$.Item.sk.S') = 'OUTLINE'
),
open_weeks AS (
  SELECT
    class_id,
    year_id,
    chosen_week,
    filter(
      sections,
      s -> coalesce(json_extract_scalar(s, '$.M.open.BOOL'), 'true') = 'true'
    ) AS weeks
  FROM outlines
),
item_counts AS (
  SELECT
    outlines.class_id,
    outlines.year_id,
    count_if(json_extract_scalar(item, '$.M.kind.S') = 'text') AS texts,
    count_if(json_extract_scalar(item, '$.M.kind.S') = 'document') AS documents
  FROM outlines
  CROSS JOIN UNNEST(outlines.sections) AS s (section)
  CROSS JOIN UNNEST(CAST(json_extract(section, '$.M.items.L') AS array(json))) AS i (item)
  GROUP BY outlines.class_id, outlines.year_id
)
SELECT
  coalesce(classes.class_name, outlines.class_id) AS class,
  coalesce(years.year_name, outlines.year_id) AS year,
  cardinality(outlines.sections) AS sections,
  cardinality(open_weeks.weeks) AS open_sections,
  -- The chosen week if it is open, or else the last open one.
  json_extract_scalar(coalesce(
    element_at(filter(
      open_weeks.weeks,
      w -> json_extract_scalar(w, '$.M.id.S') = open_weeks.chosen_week
    ), 1),
    element_at(open_weeks.weeks, -1)
  ), '$.M.title.S') AS this_week,
  outlines.syllabus_open,
  coalesce(item_counts.texts, 0) AS texts,
  coalesce(item_counts.documents, 0) AS documents
FROM outlines
JOIN open_weeks
  ON open_weeks.class_id = outlines.class_id AND open_weeks.year_id = outlines.year_id
LEFT JOIN item_counts
  ON item_counts.class_id = outlines.class_id AND item_counts.year_id = outlines.year_id
LEFT JOIN classes ON classes.class_id = outlines.class_id
LEFT JOIN years ON years.year_id = outlines.year_id
ORDER BY 1, years.year_order, 2;
