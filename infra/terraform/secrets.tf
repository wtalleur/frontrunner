# Secret Manager holds every runtime secret; the External Secrets Operator syncs them into
# each namespace (infra/k8s/base/external-secret.yaml). Terraform writes the values it
# owns (database and Redis URLs). Add the rest by hand:
#   echo -n "$VALUE" | gcloud secrets versions add frontrunner-anthropic-api-key --data-file=-
#
# Staging and production read the same secret names today. Split them per environment
# (frontrunner-<env>-database-url) before production holds real customer data.

locals {
  managed_secrets = {
    "frontrunner-database-url" = "postgres://${google_sql_user.app["production"].name}:${random_password.db["production"].result}@${google_sql_database_instance.main.private_ip_address}:5432/${google_sql_database.app["production"].name}?sslmode=require"
    "frontrunner-redis-url"    = "redis://${google_redis_instance.cache.host}:${google_redis_instance.cache.port}"
  }
  manual_secrets = [
    "frontrunner-temporal-address",
    "frontrunner-temporal-api-key",
    "frontrunner-anthropic-api-key",
    "frontrunner-google-maps-api-key",
    "frontrunner-admin-token",
    "frontrunner-workos-api-key",
    "frontrunner-workos-client-id",
    "frontrunner-workos-cookie-password",
    "frontrunner-stripe-secret-key",
    "frontrunner-stripe-webhook-secret",
  ]
}

resource "google_secret_manager_secret" "managed" {
  for_each  = local.managed_secrets
  secret_id = each.key
  replication {
    auto {}
  }
  depends_on = [google_project_service.enabled]
}

resource "google_secret_manager_secret_version" "managed" {
  for_each    = local.managed_secrets
  secret      = google_secret_manager_secret.managed[each.key].id
  secret_data = each.value
}

resource "google_secret_manager_secret" "manual" {
  for_each  = toset(local.manual_secrets)
  secret_id = each.value
  replication {
    auto {}
  }
  depends_on = [google_project_service.enabled]
}
