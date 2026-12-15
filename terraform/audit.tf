# ---------------------------------------------------------------------------------------------------------------------
# Cloud Audit Logs
# ---------------------------------------------------------------------------------------------------------------------
# Admin Activity logs are always on, but Cloud Storage Data Access logs are disabled by
# default, which leaves no record of who wrote an object. The source bucket is the entry
# point of the whole pipeline, so record both reads and writes there.
#
# Volume is negligible at this scale (a handful of receipts per month). Drop the DATA_READ
# block if log ingestion cost ever becomes a concern.
resource "google_project_iam_audit_config" "storage_data_access" {
  project = var.project_id
  service = "storage.googleapis.com"

  audit_log_config {
    log_type = "DATA_READ"
  }

  audit_log_config {
    log_type = "DATA_WRITE"
  }
}
