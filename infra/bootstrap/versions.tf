# Account-level setup that the owner applies locally (constitution II.5).
#
# No backend is declared here. The first apply uses local state, because the budget must
# exist before the state bucket (I.4). The bootstrap script then adds an S3 backend in a
# Git-ignored override file and moves the state into the new bucket.

terraform {
  required_version = ">= 1.12.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.73.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "3.9.1"
    }
  }
}

# Credentials come from the environment (AWS_PROFILE locally), never from this file.
provider "aws" {
  region = local.region

  default_tags {
    tags = {
      project    = local.project
      managed_by = "opentofu"
      scope      = "bootstrap"
    }
  }
}

data "aws_caller_identity" "current" {}

locals {
  project    = "hs-ssom"
  region     = "us-east-2"
  account_id = data.aws_caller_identity.current.account_id
}
