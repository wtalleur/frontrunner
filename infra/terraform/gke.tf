# GKE Autopilot: Google runs the nodes; we pay per pod. Staging and production share the
# cluster in separate namespaces until traffic justifies a second cluster.
resource "google_container_cluster" "main" {
  name     = "frontrunner"
  location = var.region

  enable_autopilot = true
  network          = google_compute_network.main.id
  subnetwork       = google_compute_subnetwork.gke.id

  ip_allocation_policy {
    cluster_secondary_range_name  = "pods"
    services_secondary_range_name = "services"
  }

  private_cluster_config {
    enable_private_nodes    = true
    enable_private_endpoint = false
  }

  release_channel {
    channel = "REGULAR"
  }

  deletion_protection = true

  depends_on = [google_project_service.enabled]
}
