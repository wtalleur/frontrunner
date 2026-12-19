resource "google_sql_database_instance" "main" {
  name             = "frontrunner"
  region           = var.region
  database_version = "POSTGRES_17"

  settings {
    tier              = var.db_tier
    edition           = "ENTERPRISE"
    availability_type = "REGIONAL"
    disk_autoresize   = true

    ip_configuration {
      ipv4_enabled    = false
      private_network = google_compute_network.main.id
      ssl_mode        = "ENCRYPTED_ONLY"
    }

    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
    }

    insights_config {
      query_insights_enabled = true
    }
  }

  deletion_protection = true

  depends_on = [google_service_networking_connection.private_services]
}

resource "google_sql_database" "app" {
  for_each = toset(var.environments)
  name     = "frontrunner_${each.value}"
  instance = google_sql_database_instance.main.name
}

resource "random_password" "db" {
  for_each = toset(var.environments)
  length   = 32
  special  = false
}

resource "google_sql_user" "app" {
  for_each = toset(var.environments)
  name     = "frontrunner_${each.value}"
  instance = google_sql_database_instance.main.name
  password = random_password.db[each.value].result
}

resource "google_redis_instance" "cache" {
  name               = "frontrunner"
  region             = var.region
  tier               = "STANDARD_HA"
  memory_size_gb     = var.redis_memory_gb
  redis_version      = "REDIS_7_2"
  authorized_network = google_compute_network.main.id
  connect_mode       = "PRIVATE_SERVICE_ACCESS"

  depends_on = [google_service_networking_connection.private_services]
}
