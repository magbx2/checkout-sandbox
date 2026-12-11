output "backend_ecr_repository_url" {
  description = "ECR repository used by the backend deployment pipeline."
  value       = aws_ecr_repository.backend.repository_url
}

output "backend_service_url" {
  description = "Public HTTPS URL of the App Runner backend service."
  value       = aws_apprunner_service.backend.service_url
}

output "frontend_bucket" {
  description = "Private S3 bucket that stores the built SPA."
  value       = aws_s3_bucket.frontend.bucket
}

output "frontend_url" {
  description = "Public CloudFront URL of the SPA."
  value       = "https://${aws_cloudfront_distribution.frontend.domain_name}"
}

output "database_address" {
  description = "Private PostgreSQL endpoint."
  value       = aws_db_instance.database.address
  sensitive   = true
}
