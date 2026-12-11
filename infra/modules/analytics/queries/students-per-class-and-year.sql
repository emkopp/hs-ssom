-- Approved students placed in each class and year, from the latest copy.
--
-- Each row of people_items holds one item as DynamoDB JSON, with every value wrapped in its
-- type: "S" for text, "N" for a number written as text, "L" for a list, "M" for a map.
-- So a person's status is json_extract_scalar(line, '$.Item.status.S').
WITH copy AS (
  SELECT line
  FROM people_items
  WHERE day = (SELECT max(day) FROM people_items)
),
classes AS (
  SELECT
    json_extract_scalar(line, '$.Item.sk.S') AS class_id,
    json_extract_scalar(line, '$.Item.name.S') AS class_name
  FROM copy
  WHERE json_extract_scalar(line, '$.Item.pk.S') = 'LIST#CLASS'
),
years AS (
  SELECT
    json_extract_scalar(line, '$.Item.sk.S') AS year_id,
    json_extract_scalar(line, '$.Item.name.S') AS year_name,
    CAST(json_extract_scalar(line, '$.Item.order.N') AS integer) AS year_order
  FROM copy
  WHERE json_extract_scalar(line, '$.Item.pk.S') = 'LIST#YEAR'
),
students AS (
  SELECT CAST(json_extract(line, '$.Item.placements.L') AS array(json)) AS placements
  FROM copy
  WHERE json_extract_scalar(line, '$.Item.sk.S') = 'PROFILE'
    AND json_extract_scalar(line, '$.Item.status.S') = 'approved'
    AND any_match(
      CAST(json_extract(line, '$.Item.roles.L') AS array(json)),
      role -> json_extract_scalar(role, '$.S') = 'student'
    )
),
placed AS (
  SELECT
    json_extract_scalar(placement, '$.M.classId.S') AS class_id,
    json_extract_scalar(placement, '$.M.yearId.S') AS year_id
  FROM students
  CROSS JOIN UNNEST(students.placements) AS p (placement)
)
SELECT
  coalesce(classes.class_name, placed.class_id) AS class,
  coalesce(years.year_name, placed.year_id) AS year,
  count(*) AS students
FROM placed
LEFT JOIN classes ON classes.class_id = placed.class_id
LEFT JOIN years ON years.year_id = placed.year_id
GROUP BY 1, 2, years.year_order
ORDER BY 1, years.year_order, 2;
