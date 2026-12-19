variable "project_id" {
  description = "Google Cloud project that hosts Frontrunner."
  type        = string
}

variable "region" {
  description = "Primary region for the cluster, database and registry."
  type        = string
  default     = "us-central1"
}

variable "github_repository" {
  description = "owner/name of the GitHub repository allowed to deploy through Workload Identity Federation."
  type        = string
  default     = "wtalleur/frontrunner"
}

variable "environments" {
  description = "Kubernetes namespaces that run the app. Each gets a static IP for its ingress."
  type        = list(string)
  default     = ["staging", "production"]
}

variable "db_tier" {
  description = "Cloud SQL machine tier."
  type        = string
  default     = "db-custom-2-7680"
}

variable "redis_memory_gb" {
  description = "Memorystore for Redis capacity."
  type        = number
  default     = 1
}
