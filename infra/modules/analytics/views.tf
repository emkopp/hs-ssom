# Athena views: each ready-made query as a view, so other tools can read it by name, for
# example SELECT * FROM students_per_class_and_year. A view is built from the same file as
# its saved query, without the closing semicolon. Views are computed when queried, from the
# latest copy; any ORDER BY inside a view is not kept, so sort when you select from it.
#
# CI cannot run Athena queries, so the views are not created with CREATE VIEW. They are
# written to the Glue Data Catalog in the form Athena itself stores: a "virtual view" whose
# text holds the SQL and the column types, encoded as Athena expects.
#
# Athena refuses a view ("is stale") whose columns differ from what its SQL returns. So when
# a query's columns change, change them here too, in order. Types are Athena's (Trino's).

locals {
  timestamp_utc = "timestamp(3) with time zone"

  # Each view's columns, in the order its query returns them.
  view_columns = {
    students-per-class-and-year = [
      ["class", "varchar"],
      ["year", "varchar"],
      ["students", "bigint"],
    ]
    approval-waits = [
      ["person_id", "varchar"],
      ["decision", "varchar"],
      ["queued_at", local.timestamp_utc],
      ["decided_at", local.timestamp_utc],
      ["wait_hours", "double"],
    ]
    recent-changes = [
      ["person_id", "varchar"],
      ["actor_id", "varchar"],
      ["action", "varchar"],
      ["changed_at", local.timestamp_utc],
      ["before", "varchar"],
      ["after", "varchar"],
    ]
    course-contents = [
      ["class", "varchar"],
      ["year", "varchar"],
      ["sections", "bigint"],
      ["open_sections", "bigint"],
      ["this_week", "varchar"],
      ["syllabus_open", "boolean"],
      ["texts", "bigint"],
      ["documents", "bigint"],
    ]
    people-all-items = [
      ["copy_day", "varchar"],
      ["kind", "varchar"],
      ["person_id", "varchar"],
      ["name", "varchar"],
      ["email", "varchar"],
      ["status", "varchar"],
      ["roles", "varchar"],
      ["placements", "varchar"],
      ["created_at", local.timestamp_utc],
      ["queued_at", local.timestamp_utc],
      ["in_approval_queue", "boolean"],
      ["version", "integer"],
      ["sort_name", "varchar"],
      ["changed_at", local.timestamp_utc],
      ["actor_id", "varchar"],
      ["action", "varchar"],
      ["before_status", "varchar"],
      ["after_status", "varchar"],
      ["before_roles", "varchar"],
      ["after_roles", "varchar"],
      ["before_placements", "varchar"],
      ["after_placements", "varchar"],
      ["list_id", "varchar"],
      ["retired", "boolean"],
      ["year_order", "integer"],
      ["session_target_person_id", "varchar"],
      ["session_target_role", "varchar"],
      ["session_started_at", local.timestamp_utc],
      ["administrator_total", "integer"],
      ["provider_user_id", "varchar"],
      ["provider_username", "varchar"],
      ["link_used_by", "varchar"],
      ["request_key", "varchar"],
      ["request_fingerprint", "varchar"],
      ["expires_at", local.timestamp_utc],
      ["other_fields", "varchar"],
      ["pk", "varchar"],
      ["sk", "varchar"],
    ]
    courses-all-items = [
      ["copy_day", "varchar"],
      ["kind", "varchar"],
      ["class", "varchar"],
      ["year", "varchar"],
      ["section_no", "bigint"],
      ["section_title", "varchar"],
      ["section_topic", "varchar"],
      ["section_date", "varchar"],
      ["section_open", "boolean"],
      ["item_no", "bigint"],
      ["item_kind", "varchar"],
      ["item_title", "varchar"],
      ["file_type", "varchar"],
      ["file_size_kb", "double"],
      ["text", "varchar"],
      ["text_version", "integer"],
      ["outline_version", "integer"],
      ["class_id", "varchar"],
      ["year_id", "varchar"],
      ["section_id", "varchar"],
      ["item_id", "varchar"],
      ["upload_id", "varchar"],
      ["uploader_id", "varchar"],
      ["request_actor_id", "varchar"],
      ["request_key", "varchar"],
      ["request_fingerprint", "varchar"],
      ["expires_at", local.timestamp_utc],
      ["other_fields", "varchar"],
      ["pk", "varchar"],
      ["sk", "varchar"],
    ]
  }

  # The catalog also lists each column in Hive's names for the same types.
  hive_types = {
    "varchar"             = "string"
    "integer"             = "int"
    "bigint"              = "bigint"
    "double"              = "double"
    "boolean"             = "boolean"
    (local.timestamp_utc) = "timestamp"
  }
}

resource "aws_glue_catalog_table" "view" {
  for_each = local.view_columns

  name          = replace(each.key, "-", "_")
  database_name = aws_glue_catalog_database.this.name
  description   = "View of the saved query ${each.key}, from the latest copy."
  table_type    = "VIRTUAL_VIEW"

  parameters = {
    presto_view = "true"
    comment     = "Presto View"
  }

  view_original_text = "/* Presto View: ${base64encode(jsonencode({
    originalSql = trimsuffix(trimspace(file("${path.module}/queries/${each.key}.sql")), ";")
    catalog     = "awsdatacatalog"
    schema      = aws_glue_catalog_database.this.name
    columns     = [for column in each.value : { name = column[0], type = column[1] }]
  }))} */"
  view_expanded_text = "/* Presto View */"

  storage_descriptor {
    dynamic "columns" {
      for_each = each.value
      content {
        name = columns.value[0]
        type = local.hive_types[columns.value[1]]
      }
    }
  }
}
