# Production's own setup (docs/specs/014-production, research R2), which the owner applies
# locally (constitution II.5). It is a root of its own so that its state, at
# "bootstrap-prod/terraform.tfstate", is one that pull requests and every CI role cannot
# read (FR-014). The shared root, one folder up, keeps the budget, the state bucket,
# GitHub's identity provider, and dev's setup.
#
# No backend is declared here. The bootstrap script adds an S3 backend in a Git-ignored
# override file.

terraform {
  required_version = ">= 1.12.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.73.0"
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
