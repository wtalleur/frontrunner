output "ingress_ips" {
  description = "Create these DNS records at Porkbun: A getfrontrunner.ai and www -> production; A staging -> staging."
  value       = { for env, addr in google_compute_global_address.ingress : env => addr.address }
}

output "artifact_registry" {
  value = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.images.repository_id}"
}

output "gke_cluster" {
  value = google_container_cluster.main.name
}

output "github_workload_identity_provider" {
  description = "Set as the GCP_WORKLOAD_IDENTITY_PROVIDER repository variable."
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "github_deployer_service_account" {
  description = "Set as the GCP_DEPLOYER_SERVICE_ACCOUNT repository variable."
  value       = google_service_account.deployer.email
}
