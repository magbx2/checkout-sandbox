terraform {
  required_version = ">= 1.7.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.60"
    }
  }

  # Remote state is enabled per environment before the first apply, for example:
  # backend "s3" {
  #   bucket = "checkout-sandbox-tfstate"
  #   key    = "checkout/terraform.tfstate"
  #   region = "us-east-1"
  # }
}
