# The first resource of the project (constitution I.4). Every other resource in this folder
# depends on it, so OpenTofu creates it first.
#
# A budget alert only sends email. It does not stop spending.
resource "aws_budgets_budget" "monthly" {
  name         = "${local.project}-monthly"
  budget_type  = "COST"
  limit_amount = "1"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Budgets include credits by default, which would hide real usage (FR-018).
  cost_types {
    include_credit = false
    include_refund = false
  }

  notification {
    notification_type          = "ACTUAL"
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    subscriber_email_addresses = [var.alert_email]
  }

  # Forecasts need some billing history before AWS can produce them.
  notification {
    notification_type          = "FORECASTED"
    comparison_operator        = "GREATER_THAN"
    threshold                  = 100
    threshold_type             = "PERCENTAGE"
    subscriber_email_addresses = [var.alert_email]
  }

  # Teardown keeps the budget (I.5).
  lifecycle {
    prevent_destroy = true
  }
}
