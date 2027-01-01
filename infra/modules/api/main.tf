# The API: an API Gateway "HTTP API" in front of one Lambda function for each area.
# CloudFront serves it at /api/* on the web app's own address, so the browser needs no CORS.
#
# The gateway checks each token's signature, expiry, issuer, app client, and scope before
# the function runs. A request that fails is refused and never reaches the code.

module "notes" {
  source = "../function"

  name        = "${var.name_prefix}-notes"
  zip_path    = var.notes_zip_path
  memory_size = 256
  timeout     = 5
  # A cap on cost and load. It also keeps this much of the account's limit for notes.
  reserved_concurrency = 20

  environment = {
    NOTES_TABLE_NAME  = var.notes_table_name
    PEOPLE_TABLE_NAME = var.people_table_name
    ENVIRONMENT       = var.environment
  }
  # A transaction write is allowed by PutItem. DeleteItem is for deleting a note.
  statements = [{
    Sid      = "OwnNotesTable"
    Effect   = "Allow"
    Action   = ["dynamodb:Query", "dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:DeleteItem"]
    Resource = var.notes_table_arn
    }, {
    # To check that the caller may keep notes.
    Sid      = "CallersRecord"
    Effect   = "Allow"
    Action   = ["dynamodb:GetItem"]
    Resource = var.people_table_arn
  }]
  permissions_boundary_arn = var.permissions_boundary_arn
}

# The caller's own account, including signing in with Amazon.
module "people" {
  source = "../function"

  name        = "${var.name_prefix}-people"
  zip_path    = var.people_zip_path
  memory_size = 256
  # Connecting an account makes several calls to Cognito in a row.
  timeout              = 10
  reserved_concurrency = 10

  environment = {
    PEOPLE_TABLE_NAME  = var.people_table_name
    USER_POOL_ID       = var.user_pool_id
    CLIENT_ID          = var.client_id
    SHARED_BUCKET_NAME = var.shared_bucket_name
    ENVIRONMENT        = var.environment
  }
  statements = [{
    Sid      = "OwnRecord"
    Effect   = "Allow"
    Action   = ["dynamodb:GetItem", "dynamodb:PutItem"]
    Resource = var.people_table_arn
    }, {
    # To find an account at an address, and to connect an Amazon sign-in to it. Deleting is
    # for the temporary account that proves an address, and the Amazon profile that
    # connecting replaces. The sign-up calls it also makes need no permission.
    Sid    = "SignInAccounts"
    Effect = "Allow"
    Action = [
      "cognito-idp:ListUsers",
      "cognito-idp:AdminGetUser",
      "cognito-idp:AdminDeleteUser",
      "cognito-idp:AdminLinkProviderForUser",
    ]
    Resource = var.user_pool_arn
    }, {
    # The caller's own picture: saving, showing by a signed link, and removing. No listing.
    Sid      = "PeoplePictures"
    Effect   = "Allow"
    Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    Resource = "${var.shared_bucket_arn}/people/*"
  }]
  permissions_boundary_arn = var.permissions_boundary_arn
}

# The admin section: the approval queue, decisions, members, classes, and years, and the
# starting and ending of support sessions.
module "admin" {
  source = "../function"

  name                 = "${var.name_prefix}-admin"
  zip_path             = var.admin_zip_path
  memory_size          = 256
  timeout              = 5
  reserved_concurrency = 5

  environment = {
    PEOPLE_TABLE_NAME  = var.people_table_name
    SHARED_BUCKET_NAME = var.shared_bucket_name
    ENVIRONMENT        = var.environment
  }
  # The indexes are named separately from their table. DeleteItem is for ending a session.
  statements = [{
    Sid      = "PeopleRecords"
    Effect   = "Allow"
    Action   = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:DeleteItem"]
    Resource = var.people_table_arn
    }, {
    Sid      = "PeopleIndexes"
    Effect   = "Allow"
    Action   = ["dynamodb:Query"]
    Resource = "${var.people_table_arn}/index/*"
    }, {
    # To show a person's picture, by a signed link, and to remove it. Never to set one.
    Sid      = "PeoplePictures"
    Effect   = "Allow"
    Action   = ["s3:GetObject", "s3:DeleteObject"]
    Resource = "${var.shared_bucket_arn}/people/*"
  }]
  permissions_boundary_arn = var.permissions_boundary_arn
}

# Courses. It reads people to check access and to name classes and years. Documents never
# pass through it: it only makes the signed links that the browser uses, and checks and moves
# files inside the bucket.
module "courses" {
  source = "../function"

  name                 = "${var.name_prefix}-courses"
  zip_path             = var.courses_zip_path
  memory_size          = 256
  timeout              = 5
  reserved_concurrency = 10

  environment = {
    COURSES_TABLE_NAME = var.courses_table_name
    PEOPLE_TABLE_NAME  = var.people_table_name
    FILES_BUCKET_NAME  = var.files_bucket_name
    ENVIRONMENT        = var.environment
  }
  statements = [{
    Sid      = "CourseRecords"
    Effect   = "Allow"
    Action   = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:DeleteItem"]
    Resource = var.courses_table_arn
    }, {
    Sid      = "CallersRecordAndLists"
    Effect   = "Allow"
    Action   = ["dynamodb:GetItem", "dynamodb:Query"]
    Resource = var.people_table_arn
    }, {
    # Signing a link uses the function's own permission to read or write that file, so these
    # also limit what any link can do. No listing: a missing file reads as "forbidden".
    Sid      = "CourseFiles"
    Effect   = "Allow"
    Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    Resource = "${var.files_bucket_arn}/*"
  }]
  permissions_boundary_arn = var.permissions_boundary_arn
}

# Deletes a retired class or year level with all its courses (docs/specs/013-class-cleanup), and a
# built class with its material (docs/specs/024-class-builder). It is
# the only function that may list files, so no other can find or remove a whole class.
module "class_delete" {
  source = "../function"

  name        = "${var.name_prefix}-class-delete"
  zip_path    = var.class_delete_zip_path
  memory_size = 256
  # It waits 10 seconds before it deletes, and answers before the gateway gives up at 30.
  timeout              = 29
  reserved_concurrency = 2

  environment = {
    PEOPLE_TABLE_NAME  = var.people_table_name
    COURSES_TABLE_NAME = var.courses_table_name
    FILES_BUCKET_NAME  = var.files_bucket_name
    ENVIRONMENT        = var.environment
  }
  # DeleteItem on people is for the class or year level itself.
  statements = [{
    Sid      = "CallerPeopleAndLists"
    Effect   = "Allow"
    Action   = ["dynamodb:GetItem", "dynamodb:Query", "dynamodb:PutItem", "dynamodb:DeleteItem"]
    Resource = var.people_table_arn
    }, {
    # To count the people who are placed in it.
    Sid      = "PeopleByStatus"
    Effect   = "Allow"
    Action   = ["dynamodb:Query"]
    Resource = "${var.people_table_arn}/index/byStatus"
    }, {
    Sid      = "CourseRecords"
    Effect   = "Allow"
    Action   = ["dynamodb:Query", "dynamodb:DeleteItem"]
    Resource = var.courses_table_arn
    }, {
    # Some files are named by no course, after an earlier clean-up failed. Only a list finds them.
    Sid       = "ListCourseFiles"
    Effect    = "Allow"
    Action    = ["s3:ListBucket"]
    Resource  = var.files_bucket_arn
    Condition = { StringLike = { "s3:prefix" = "files/*" } }
    }, {
    # It can delete files, but not read or write one. "*" stands for the IDs in their names.
    Sid      = "DeleteCourseFiles"
    Effect   = "Allow"
    Action   = ["s3:DeleteObject"]
    Resource = "${var.files_bucket_arn}/files/*"
    }, {
    Sid      = "DeleteUnfinishedUploads"
    Effect   = "Allow"
    Action   = ["s3:DeleteObject"]
    Resource = "${var.files_bucket_arn}/pending/*"
  }]
  permissions_boundary_arn = var.permissions_boundary_arn
}

resource "aws_apigatewayv2_api" "this" {
  name          = "${var.name_prefix}-api"
  protocol_type = "HTTP"
}

resource "aws_apigatewayv2_authorizer" "jwt" {
  api_id           = aws_apigatewayv2_api.this.id
  name             = "cognito"
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]

  jwt_configuration {
    issuer = var.token_issuer
    # For Cognito access tokens, API Gateway compares this with "client_id".
    audience = [var.client_id]
  }
}

resource "aws_apigatewayv2_integration" "notes" {
  api_id                 = aws_apigatewayv2_api.this.id
  integration_type       = "AWS_PROXY"
  integration_uri        = module.notes.invoke_arn
  payload_format_version = "2.0"
}

# Every route needs a token. Other paths and methods do not exist.
resource "aws_apigatewayv2_route" "notes" {
  for_each = toset(["GET /api/notes", "POST /api/notes", "DELETE /api/notes/{noteId}"])

  api_id    = aws_apigatewayv2_api.this.id
  route_key = each.value
  target    = "integrations/${aws_apigatewayv2_integration.notes.id}"

  authorization_type = "JWT"
  authorizer_id      = aws_apigatewayv2_authorizer.jwt.id
  # An ID token has no scopes, so this accepts access tokens only.
  authorization_scopes = ["openid"]
}

resource "aws_apigatewayv2_integration" "people" {
  api_id                 = aws_apigatewayv2_api.this.id
  integration_type       = "AWS_PROXY"
  integration_uri        = module.people.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "me" {
  for_each = toset([
    "GET /api/me",
    "PUT /api/me/name",
    "GET /api/me/completions",
    "GET /api/me/links",
    "PUT /api/me/links",
    "PUT /api/me/links/private",
    "DELETE /api/me/links/{service}",
    "PUT /api/me/picture",
    "DELETE /api/me/picture",
    "GET /api/me/signin",
    "POST /api/me/signin/code",
    "POST /api/me/signin/code/confirm",
    "POST /api/me/signin/link",
    "POST /api/me/signin/link/confirm",
  ])

  api_id    = aws_apigatewayv2_api.this.id
  route_key = each.value
  target    = "integrations/${aws_apigatewayv2_integration.people.id}"

  authorization_type   = "JWT"
  authorizer_id        = aws_apigatewayv2_authorizer.jwt.id
  authorization_scopes = ["openid"]
}

resource "aws_apigatewayv2_integration" "admin" {
  api_id                 = aws_apigatewayv2_api.this.id
  integration_type       = "AWS_PROXY"
  integration_uri        = module.admin.invoke_arn
  payload_format_version = "2.0"
}

# The gateway checks the token; the function checks the caller's ability.
resource "aws_apigatewayv2_route" "admin" {
  for_each = toset([
    "GET /api/admin/queue",
    "GET /api/admin/people",
    "GET /api/admin/people/{userId}",
    "POST /api/admin/people/{userId}/decision",
    "PUT /api/admin/people/{userId}/roles",
    "PUT /api/admin/people/{userId}/status",
    "PUT /api/admin/people/{userId}/placements",
    "POST /api/admin/people/{userId}/completions",
    "DELETE /api/admin/people/{userId}/completions/{completionId}",
    "DELETE /api/admin/people/{userId}/picture",
    "DELETE /api/admin/people/{userId}/links/{service}",
    "GET /api/admin/classes",
    "GET /api/admin/years",
    "PUT /api/admin/classes/{id}",
    "PUT /api/admin/years/{id}",
    "GET /api/admin/terms",
    "GET /api/admin/groups",
    "PUT /api/admin/terms/{id}",
    "PUT /api/admin/groups/{id}",
    "DELETE /api/admin/terms/{id}",
    "DELETE /api/admin/groups/{id}",
    "GET /api/admin/offerings",
    "PUT /api/admin/offerings/{id}",
    "GET /api/admin/offerings/{id}/people",
    "PUT /api/admin/offerings/{id}/people/{userId}",
    "DELETE /api/admin/offerings/{id}/people/{userId}",
    "GET /api/admin/offerings/{id}/copy",
    "POST /api/admin/offerings/{id}/copy",
    "GET /api/admin/people/{userId}/classes",
    "PUT /api/support/session",
    "DELETE /api/support/session",
  ])

  api_id    = aws_apigatewayv2_api.this.id
  route_key = each.value
  target    = "integrations/${aws_apigatewayv2_integration.admin.id}"

  authorization_type   = "JWT"
  authorizer_id        = aws_apigatewayv2_authorizer.jwt.id
  authorization_scopes = ["openid"]
}

resource "aws_apigatewayv2_integration" "class_delete" {
  api_id                 = aws_apigatewayv2_api.this.id
  integration_type       = "AWS_PROXY"
  integration_uri        = module.class_delete.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "class_delete" {
  for_each = toset([
    "GET /api/admin/classes/{id}/material",
    "GET /api/admin/years/{id}/material",
    "DELETE /api/admin/classes/{id}",
    "DELETE /api/admin/years/{id}",
    "GET /api/admin/offerings/{id}/material",
    "DELETE /api/admin/offerings/{id}",
  ])

  api_id    = aws_apigatewayv2_api.this.id
  route_key = each.value
  target    = "integrations/${aws_apigatewayv2_integration.class_delete.id}"

  authorization_type   = "JWT"
  authorizer_id        = aws_apigatewayv2_authorizer.jwt.id
  authorization_scopes = ["openid"]
}

resource "aws_apigatewayv2_integration" "courses" {
  api_id                 = aws_apigatewayv2_api.this.id
  integration_type       = "AWS_PROXY"
  integration_uri        = module.courses.invoke_arn
  payload_format_version = "2.0"
}

resource "aws_apigatewayv2_route" "courses" {
  for_each = toset([
    "GET /api/courses",
    "GET /api/courses/{classId}/{yearId}",
    "PUT /api/courses/{classId}/{yearId}",
    "GET /api/courses/{classId}/{yearId}/syllabus",
    "PUT /api/courses/{classId}/{yearId}/syllabus",
    "POST /api/courses/{classId}/{yearId}/pictures",
    "GET /api/courses/{classId}/{yearId}/sections/{sectionId}",
    "POST /api/courses/{classId}/{yearId}/sections/{sectionId}/texts",
    "GET /api/courses/{classId}/{yearId}/texts/{itemId}",
    "PUT /api/courses/{classId}/{yearId}/texts/{itemId}",
    "POST /api/courses/{classId}/{yearId}/sections/{sectionId}/uploads",
    "POST /api/courses/{classId}/{yearId}/sections/{sectionId}/documents",
    "GET /api/courses/{classId}/{yearId}/documents/{itemId}/link",
    "GET /api/classes",
    "GET /api/classes/{offeringId}",
    "PUT /api/classes/{offeringId}",
    "GET /api/classes/{offeringId}/syllabus",
    "PUT /api/classes/{offeringId}/syllabus",
    "POST /api/classes/{offeringId}/pictures",
    "GET /api/classes/{offeringId}/sections/{sectionId}",
    "POST /api/classes/{offeringId}/sections/{sectionId}/texts",
    "GET /api/classes/{offeringId}/texts/{itemId}",
    "PUT /api/classes/{offeringId}/texts/{itemId}",
    "POST /api/classes/{offeringId}/sections/{sectionId}/uploads",
    "POST /api/classes/{offeringId}/sections/{sectionId}/documents",
    "GET /api/classes/{offeringId}/documents/{itemId}/link",
  ])

  api_id    = aws_apigatewayv2_api.this.id
  route_key = each.value
  target    = "integrations/${aws_apigatewayv2_integration.courses.id}"

  authorization_type   = "JWT"
  authorizer_id        = aws_apigatewayv2_authorizer.jwt.id
  authorization_scopes = ["openid"]
}

# The default encryption: a customer-managed key has a monthly charge.
#trivy:ignore:AVD-AWS-0017
resource "aws_cloudwatch_log_group" "access" {
  name              = "/aws/apigateway/${var.name_prefix}-api"
  retention_in_days = 14
}

resource "aws_apigatewayv2_stage" "default" {
  api_id      = aws_apigatewayv2_api.this.id
  name        = "$default"
  auto_deploy = true

  # Requests beyond these get 429. This slows hostile traffic; it does not cap cost.
  default_route_settings {
    throttling_rate_limit  = 20
    throttling_burst_limit = 40
  }

  # One line per request, including those the gateway refuses. No token, email address,
  # path, or sender's network address is written. "correlationId" is the one that the app
  # shows and the function logs.
  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.access.arn
    format = jsonencode({
      time             = "$context.requestTimeEpoch"
      correlationId    = "$context.requestId"
      route            = "$context.routeKey"
      status           = "$context.status"
      durationMs       = "$context.responseLatency"
      integration      = "$context.integration.status"
      authorizerError  = "$context.authorizer.error"
      integrationError = "$context.integrationErrorMessage"
    })
  }

  depends_on = [
    aws_apigatewayv2_route.notes,
    aws_apigatewayv2_route.me,
    aws_apigatewayv2_route.admin,
    aws_apigatewayv2_route.class_delete,
    aws_apigatewayv2_route.courses,
  ]
}

# Only this API may call the function, and only for the notes paths.
resource "aws_lambda_permission" "api" {
  statement_id  = "AllowThisApi"
  action        = "lambda:InvokeFunction"
  function_name = module.notes.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/notes"
}

resource "aws_lambda_permission" "api_note" {
  statement_id  = "AllowThisApiOneNote"
  action        = "lambda:InvokeFunction"
  function_name = module.notes.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/notes/*"
}

resource "aws_lambda_permission" "me" {
  statement_id  = "AllowThisApi"
  action        = "lambda:InvokeFunction"
  function_name = module.people.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/me"
}

resource "aws_lambda_permission" "me_name" {
  statement_id  = "AllowThisApiName"
  action        = "lambda:InvokeFunction"
  function_name = module.people.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/me/name"
}

resource "aws_lambda_permission" "me_completions" {
  statement_id  = "AllowThisApiCompletions"
  action        = "lambda:InvokeFunction"
  function_name = module.people.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/me/completions"
}

resource "aws_lambda_permission" "me_links" {
  statement_id  = "AllowThisApiLinks"
  action        = "lambda:InvokeFunction"
  function_name = module.people.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/me/links"
}

resource "aws_lambda_permission" "me_links_one" {
  statement_id  = "AllowThisApiOneLink"
  action        = "lambda:InvokeFunction"
  function_name = module.people.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/me/links/*"
}

resource "aws_lambda_permission" "me_picture" {
  statement_id  = "AllowThisApiPicture"
  action        = "lambda:InvokeFunction"
  function_name = module.people.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/me/picture"
}

resource "aws_lambda_permission" "me_signin" {
  statement_id  = "AllowThisApiSignIn"
  action        = "lambda:InvokeFunction"
  function_name = module.people.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/me/signin"
}

resource "aws_lambda_permission" "me_signin_step" {
  statement_id  = "AllowThisApiSignInSteps"
  action        = "lambda:InvokeFunction"
  function_name = module.people.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/me/signin/*"
}

resource "aws_lambda_permission" "admin" {
  statement_id  = "AllowThisApi"
  action        = "lambda:InvokeFunction"
  function_name = module.admin.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/admin/*"
}

# Only this function's own routes. "*" stands for the stage and the entry's ID.
resource "aws_lambda_permission" "class_delete" {
  for_each = {
    LookAtClass = "GET/api/admin/classes/*/material"
    LookAtYear  = "GET/api/admin/years/*/material"
    DeleteClass = "DELETE/api/admin/classes/*"
    DeleteYear  = "DELETE/api/admin/years/*"
    LookAtOffer = "GET/api/admin/offerings/*/material"
    DeleteOffer = "DELETE/api/admin/offerings/*"
  }

  statement_id  = "AllowThisApi${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = module.class_delete.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/${each.value}"
}

resource "aws_lambda_permission" "support" {
  statement_id  = "AllowThisApiSupport"
  action        = "lambda:InvokeFunction"
  function_name = module.admin.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/support/session"
}

resource "aws_lambda_permission" "courses" {
  statement_id  = "AllowThisApi"
  action        = "lambda:InvokeFunction"
  function_name = module.courses.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/courses"
}

resource "aws_lambda_permission" "course" {
  statement_id  = "AllowThisApiOneCourse"
  action        = "lambda:InvokeFunction"
  function_name = module.courses.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/courses/*"
}

resource "aws_lambda_permission" "classes" {
  statement_id  = "AllowThisApiClasses"
  action        = "lambda:InvokeFunction"
  function_name = module.courses.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/classes"
}

resource "aws_lambda_permission" "one_class" {
  statement_id  = "AllowThisApiOneClass"
  action        = "lambda:InvokeFunction"
  function_name = module.courses.name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.this.execution_arn}/*/*/api/classes/*"
}

moved {
  from = aws_apigatewayv2_route.me
  to   = aws_apigatewayv2_route.me["GET /api/me"]
}
