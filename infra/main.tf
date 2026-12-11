provider "aws" {
  region = var.aws_region
}

locals {
  name = var.project_name
}

data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "default" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }
}

data "aws_caller_identity" "current" {}

resource "aws_ecr_repository" "backend" {
  name                 = "${local.name}-backend"
  image_tag_mutability = "MUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }
}

resource "aws_security_group" "apprunner" {
  name        = "${local.name}-apprunner"
  description = "App Runner outbound access to PostgreSQL"
  vpc_id      = data.aws_vpc.default.id

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "database" {
  name        = "${local.name}-database"
  description = "PostgreSQL access from App Runner"
  vpc_id      = data.aws_vpc.default.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.apprunner.id]
  }
}

resource "aws_db_subnet_group" "database" {
  name       = "${local.name}-database"
  subnet_ids = data.aws_subnets.default.ids
}

resource "aws_db_instance" "database" {
  identifier             = "${local.name}-postgres"
  engine                 = "postgres"
  engine_version         = "16"
  instance_class         = "db.t4g.micro"
  allocated_storage      = 20
  storage_type           = "gp2"
  db_name                = "checkout"
  username               = var.db_username
  password               = var.db_password
  db_subnet_group_name   = aws_db_subnet_group.database.name
  vpc_security_group_ids = [aws_security_group.database.id]
  publicly_accessible    = false
  skip_final_snapshot    = true
  backup_retention_period = 1
}

resource "aws_apprunner_vpc_connector" "backend" {
  vpc_connector_name = "${local.name}-connector"
  subnets            = slice(data.aws_subnets.default.ids, 0, 2)
  security_groups    = [aws_security_group.apprunner.id]
}

resource "aws_iam_role" "apprunner_ecr" {
  name = "${local.name}-apprunner-ecr"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "build.apprunner.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_role_policy_attachment" "apprunner_ecr" {
  role       = aws_iam_role.apprunner_ecr.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSAppRunnerServicePolicyForECRAccess"
}

resource "aws_apprunner_service" "backend" {
  service_name = "${local.name}-backend"

  source_configuration {
    authentication_configuration {
      access_role_arn = aws_iam_role.apprunner_ecr.arn
    }

    image_repository {
      image_identifier      = "${aws_ecr_repository.backend.repository_url}:latest"
      image_configuration {
        port = "3000"
        runtime_environment_variables = {
          FRONTEND_ORIGIN        = "https://${aws_cloudfront_distribution.frontend.domain_name}"
          PAYMENT_GATEWAY_DRIVER = "http"
          GATEWAY_BASE_URL       = "https://sandbox.payments.example/v1"
          GATEWAY_PUBLIC_KEY     = var.gateway_public_key
        }
        runtime_environment_secrets = {
          DATABASE_URL             = aws_ssm_parameter.database_url.arn
          GATEWAY_PRIVATE_KEY      = aws_ssm_parameter.gateway_private_key.arn
          GATEWAY_INTEGRITY_SECRET = aws_ssm_parameter.gateway_integrity_secret.arn
          GATEWAY_EVENTS_SECRET    = aws_ssm_parameter.gateway_events_secret.arn
        }
      }
      image_repository_type = "ECR"
    }

    auto_deployments_enabled = true
  }

  instance_configuration {
    cpu    = "0.25 vCPU"
    memory = "0.5 GB"
  }

  network_configuration {
    egress_configuration {
      egress_type       = "VPC"
      vpc_connector_arn = aws_apprunner_vpc_connector.backend.arn
    }
  }

  health_check_configuration {
    protocol = "HTTP"
    path     = "/api/v1/health"
  }

  depends_on = [
    aws_iam_role_policy_attachment.apprunner_ecr,
    aws_ssm_parameter.database_url,
    aws_ssm_parameter.gateway_private_key,
    aws_ssm_parameter.gateway_integrity_secret,
    aws_ssm_parameter.gateway_events_secret,
  ]
}

resource "aws_ssm_parameter" "database_url" {
  name  = "/${local.name}/DATABASE_URL"
  type  = "SecureString"
  value = "postgres://${var.db_username}:${var.db_password}@${aws_db_instance.database.address}:5432/checkout"
}

resource "aws_ssm_parameter" "gateway_public_key" {
  name  = "/${local.name}/GATEWAY_PUBLIC_KEY"
  type  = "String"
  value = var.gateway_public_key
}

resource "aws_ssm_parameter" "gateway_private_key" {
  name  = "/${local.name}/GATEWAY_PRIVATE_KEY"
  type  = "SecureString"
  value = var.gateway_private_key
}

resource "aws_ssm_parameter" "gateway_integrity_secret" {
  name  = "/${local.name}/GATEWAY_INTEGRITY_SECRET"
  type  = "SecureString"
  value = var.gateway_integrity_secret
}

resource "aws_ssm_parameter" "gateway_events_secret" {
  name  = "/${local.name}/GATEWAY_EVENTS_SECRET"
  type  = "SecureString"
  value = var.gateway_events_secret
}
