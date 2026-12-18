terraform {
  required_version = ">= 1.9"

  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 8.12"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.7"
    }
  }

  # Create the bucket once by hand, then uncomment:
  # backend "gcs" {
  #   bucket = "frontrunner-terraform-state"
  #   prefix = "core"
  # }
}

provider "google" {
  project = var.project_id
  region  = var.region
}
