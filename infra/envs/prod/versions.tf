terraform {
  required_version = ">= 1.12.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.73.0"
    }
    # Makes the unique part of the sign-in address.
    random = {
      source  = "hashicorp/random"
      version = "3.9.1"
    }
  }

  # Remote state for this environment only (II.3). "use_lockfile" makes S3 itself hold the
  # lock, so two runs cannot write state at once. The bucket name is not in the
  # repository: pass it with  tofu init -backend-config="bucket=<state bucket>"
  backend "s3" {
    key          = "envs/prod/terraform.tfstate"
    region       = "us-east-2"
    encrypt      = true
    use_lockfile = true
  }
}

# Credentials come from the environment (AWS_PROFILE locally, OIDC in CI).
provider "aws" {
  region = "us-east-2"

  default_tags {
    tags = {
      project     = "hs-ssom"
      environment = "prod"
      managed_by  = "opentofu"
    }
  }
}
