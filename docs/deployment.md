# Deployment

Nothing in this repository creates cloud resources or changes DNS on its own. These are the
steps to stand up Google Cloud when you are ready.

## 1. Google Cloud foundation (Terraform)

```bash
cd infra/terraform
cp terraform.tfvars.example terraform.tfvars   # set project_id
terraform init
terraform plan
terraform apply
```

This creates a VPC with Cloud NAT, a GKE Autopilot cluster, Cloud SQL for PostgreSQL 17 (private
IP, PostGIS available as an extension), Memorystore for Redis, an Artifact Registry repository, a
global static IP per environment, Secret Manager secrets, and Workload Identity for both the pods
and GitHub Actions. Move state to a GCS bucket (see `versions.tf`) before a second person applies.

Then add the secrets Terraform does not know:

```bash
for s in temporal-address temporal-api-key anthropic-api-key google-maps-api-key admin-token; do
  read -rsp "frontrunner-$s: " v; echo
  printf %s "$v" | gcloud secrets versions add "frontrunner-$s" --data-file=-
done
```

The admin token must be at least 32 characters (`openssl rand -base64 32`); the API refuses to
start with a shorter one.

## 2. Cluster add-ons

Install the [External Secrets Operator](https://external-secrets.io) once per cluster; the
manifests use it to sync Secret Manager into each namespace.

## 3. Temporal

Use [Temporal Cloud](https://temporal.io/cloud) in production: create a namespace, an API key, and
put the endpoint (`<namespace>.<account>.tmprl.cloud:7233`) and key in the secrets above. Set
`TEMPORAL_NAMESPACE` in `infra/k8s/base/configmap.yaml`. Self-hosting on GKE is possible later.

## 4. GitHub Actions

Set these repository variables (Settings, Secrets and variables, Actions, Variables), using the
Terraform outputs:

| Variable                         | Value                                      |
| -------------------------------- | ------------------------------------------ |
| `GCP_PROJECT_ID`                 | your project id                            |
| `GCP_REGION`                     | `us-central1`                              |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | output `github_workload_identity_provider` |
| `GCP_DEPLOYER_SERVICE_ACCOUNT`   | output `github_deployer_service_account`   |
| `VITE_GOOGLE_MAPS_API_KEY`       | a browser key restricted to your domains   |
| `VITE_GOOGLE_MAPS_MAP_ID`        | a Map ID from Google Cloud console         |

Create `staging` and `production` environments in GitHub, and add required reviewers to
`production`. Pushes to `main` deploy to staging; production is a manual run of the Deploy
workflow.

## 5. DNS at Porkbun (getfrontrunner.ai)

After `terraform apply`, read the IPs with `terraform output ingress_ips` and create:

| Type | Host                       | Answer        |
| ---- | -------------------------- | ------------- |
| A    | (root) `getfrontrunner.ai` | production IP |
| A    | `www`                      | production IP |
| A    | `staging`                  | staging IP    |

Remove Porkbun's default parking records for the same hosts first. Google-managed certificates
provision automatically once the records resolve, usually within an hour.

## Google Maps Platform keys

Use two keys. The **server key** (`GOOGLE_MAPS_API_KEY`) is restricted to the Geocoding API (and
Solar API later) and lives in Secret Manager. The **browser key** (`VITE_GOOGLE_MAPS_API_KEY`) is
restricted to the Maps JavaScript API and to the `getfrontrunner.ai` referrers, since anyone can
read it from the page.
