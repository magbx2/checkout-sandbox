variable "aws_region" {
  description = "AWS region used for every resource."
  type        = string
  default     = "us-east-1"
}

variable "project_name" {
  description = "Prefix applied to created resources."
  type        = string
  default     = "checkout-sandbox"
}

variable "db_username" {
  description = "Master username for the PostgreSQL instance."
  type        = string
  default     = "checkout"
}

variable "db_password" {
  description = "Master password for the PostgreSQL instance."
  type        = string
  sensitive   = true
}

variable "gateway_public_key" {
  description = "Payment gateway sandbox public key."
  type        = string
}

variable "gateway_private_key" {
  description = "Payment gateway sandbox private key."
  type        = string
  sensitive   = true
}

variable "gateway_integrity_secret" {
  description = "Payment gateway integrity secret."
  type        = string
  sensitive   = true
}

variable "gateway_events_secret" {
  description = "Payment gateway webhook events secret."
  type        = string
  sensitive   = true
}
