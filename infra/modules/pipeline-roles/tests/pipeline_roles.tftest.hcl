# Offline tests of the module's policy documents. The provider is the real one, with fake keys and every account call skipped, so the documents are rendered locally and nothing reaches an account.
#
# A rendered document gives a single action or resource as a string and several as a list, so every Action and Resource is read through flatten([...]).

provider "aws" {
  region                      = "eu-north-1"
  access_key                  = "AKIAFAKEFAKEFAKEFAKE"
  secret_key                  = "fake-secret-key-for-offline-tests-only"
  skip_credentials_validation = true
  skip_requesting_account_id  = true
  skip_metadata_api_check     = true
  skip_region_validation      = true
}

variables {
  name_prefix                 = "openvaa"
  iam_name_prefix             = "openvaa"
  oidc_provider_arn           = "arn:aws:iam::000000000000:oidc-provider/token.actions.githubusercontent.com"
  environment                 = "staging"
  plan_subjects               = ["repo:OpenVAA/voting-advice-application:pull_request"]
  deploy_subjects             = ["repo:OpenVAA/voting-advice-application:environment:staging"]
  state_bucket_arn            = "arn:aws:s3:::openvaa-tfstate-000000000000"
  pipeline_state_key          = "pipeline/staging/aws/terraform.tfstate"
  registry_arn                = "arn:aws:ecr:eu-north-1:000000000000:repository/openvaa-frontend"
  aws_account_id              = "000000000000"
  aws_region                  = "eu-north-1"
  frontend_execution_role_arn = "arn:aws:iam::000000000000:role/openvaa/openvaa-staging-frontend-execution"
  hosted_zone_id              = "Z00000000000000000001"
  domain                      = "staging.openvaa.org"
  github_repository_id        = "546467466"
  github_repository_owner_id  = "115159211"
}

run "alert_policy" {
  command = plan

  assert {
    condition = (
      flatten([for s in jsondecode(aws_iam_policy.deploy_alert.policy).Statement : flatten([s.Action])])
      == ["sns:Publish"]
    )
    error_message = "The alert policy must grant sns:Publish and no other action."
  }

  assert {
    condition = (
      flatten([for s in jsondecode(aws_iam_policy.deploy_alert.policy).Statement : flatten([s.Resource])])
      == ["arn:aws:sns:eu-north-1:000000000000:openvaa-staging-frontend-deployments"]
    )
    error_message = "The alert policy must name the deployment topic and no other resource."
  }

  assert {
    condition     = length(replace(aws_iam_policy.deploy_alert.policy, "/\\s/", "")) <= 6144
    error_message = "The alert policy exceeds 6,144 characters with white space not counted."
  }
}

run "policy_sizes" {
  command = plan

  assert {
    condition = alltrue([
      for p in [
        aws_iam_policy.deploy_network.policy,
        aws_iam_policy.deploy_load_balancing.policy,
        aws_iam_policy.deploy_ecs.policy,
        aws_iam_policy.deploy_pass_role.policy,
        aws_iam_policy.deploy_edge.policy,
        aws_iam_policy.deploy_dns.policy,
        aws_iam_policy.deploy_observability.policy,
        aws_iam_policy.deploy_scaling.policy,
        aws_iam_policy.deploy_alert.policy,
      ] : length(replace(p, "/\\s/", "")) <= 6144
    ])
    error_message = "A deploy policy exceeds 6,144 characters with white space not counted."
  }

  assert {
    condition = alltrue([
      for p in [
        aws_iam_policy.deploy_network,
        aws_iam_policy.deploy_load_balancing,
        aws_iam_policy.deploy_ecs,
        aws_iam_policy.deploy_pass_role,
        aws_iam_policy.deploy_edge,
        aws_iam_policy.deploy_dns,
        aws_iam_policy.deploy_observability,
        aws_iam_policy.deploy_scaling,
        aws_iam_policy.deploy_alert,
      ] : p.path == "/openvaa/" && startswith(p.name, "openvaa-deploy-")
    ])
    error_message = "Every deploy policy must lie under /openvaa/ and be named openvaa-deploy-<concern>."
  }
}

run "ecr_describe_images" {
  command = plan

  assert {
    condition = contains(
      flatten([for s in jsondecode(aws_iam_policy.ecr_push.policy).Statement : flatten([s.Action])]),
      "ecr:DescribeImages",
    )
    error_message = "The image push policy must allow ecr:DescribeImages, which the build step uses to find an existing tag."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.ecr_push.policy).Statement :
      flatten([s.Resource]) == ["arn:aws:ecr:eu-north-1:000000000000:repository/openvaa-frontend"]
      if contains(flatten([s.Action]), "ecr:DescribeImages")
    ])
    error_message = "ecr:DescribeImages must be scoped to the one image repository."
  }
}

run "iam_actions_are_pass_role_only" {
  command = plan

  assert {
    condition = toset([
      for a in flatten([
        for p in [
          aws_iam_policy.deploy_network.policy,
          aws_iam_policy.deploy_load_balancing.policy,
          aws_iam_policy.deploy_ecs.policy,
          aws_iam_policy.deploy_pass_role.policy,
          aws_iam_policy.deploy_edge.policy,
          aws_iam_policy.deploy_dns.policy,
          aws_iam_policy.deploy_observability.policy,
          aws_iam_policy.deploy_scaling.policy,
          aws_iam_policy.deploy_alert.policy,
        ] : [for s in jsondecode(p).Statement : flatten([s.Action])]
      ]) : a if startswith(a, "iam:")
    ]) == toset(["iam:PassRole"])
    error_message = "iam:PassRole must be the only IAM action of the deploy policies."
  }
}

run "pass_role_scope" {
  command = plan

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_pass_role.policy).Statement :
      flatten([s.Resource]) == ["arn:aws:iam::000000000000:role/openvaa/openvaa-staging-frontend-execution"]
      && flatten([s.Condition.StringEquals["iam:PassedToService"]]) == ["ecs-tasks.amazonaws.com"]
      && keys(s.Condition) == ["StringEquals"]
      && flatten([s.Action]) == ["iam:PassRole"]
    ])
    error_message = "iam:PassRole must name the frontend execution role only, and only for ECS tasks."
  }
}

run "pass_role_scope_with_a_task_role" {
  command = plan

  variables {
    frontend_task_role_arn = "arn:aws:iam::000000000000:role/openvaa/openvaa-staging-frontend-task"
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_pass_role.policy).Statement :
      toset(flatten([s.Resource])) == toset([
        "arn:aws:iam::000000000000:role/openvaa/openvaa-staging-frontend-execution",
        "arn:aws:iam::000000000000:role/openvaa/openvaa-staging-frontend-task",
      ])
      && flatten([s.Condition.StringEquals["iam:PassedToService"]]) == ["ecs-tasks.amazonaws.com"]
      && flatten([s.Action]) == ["iam:PassRole"]
    ])
    error_message = "With a task role, iam:PassRole must name the execution role and the task role only, and only for ECS tasks."
  }
}

run "no_hardening_by_default" {
  command = plan

  assert {
    condition     = length(aws_iam_policy.deploy_hardening) == 0 && length(aws_iam_role_policy_attachment.deploy_hardening) == 0
    error_message = "Without hardening the deploy role must get no hardening policy."
  }
}

run "hardening_scope" {
  command = plan

  variables {
    hardening = true
  }

  assert {
    condition     = aws_iam_policy.deploy_hardening[0].name == "openvaa-deploy-hardening" && length(replace(aws_iam_policy.deploy_hardening[0].policy, "/\\s/", "")) <= 6144
    error_message = "The hardening policy must be named openvaa-deploy-hardening and stay under 6,144 characters."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_hardening[0].policy).Statement :
      contains(["ReadFlowLogsAndDeliveries", "FlowLogDelivery"], s.Sid)
      if flatten([s.Resource]) == ["*"]
    ])
    error_message = "Only the two statements whose calls name no resource may reach every resource."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_hardening[0].policy).Statement :
      alltrue([for a in flatten([s.Action]) : !startswith(a, "iam:") && !startswith(a, "s3:") && !contains(["logs:GetLogEvents", "logs:FilterLogEvents", "logs:StartQuery"], a)])
    ])
    error_message = "The hardening policy may grant no IAM or S3 action and no read of log events."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_hardening[0].policy).Statement :
      alltrue([for r in flatten([s.Resource]) : strcontains(r, "/openvaa-staging-relay/") || strcontains(r, "/managedruleset/")])
      if s.Sid == "WebAcl"
    ])
    error_message = "The web ACL statement must name the frontend's own web ACL and the managed rule sets only."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_hardening[0].policy).Statement :
      try(s.Condition.StringEquals["aws:ResourceTag/Environment"], null) == "staging"
      if contains(["CreateFlowLogOnTaggedVpc", "ChangeTaggedFlowLog"], s.Sid)
    ])
    error_message = "A flow log may be created on, and changed for, this deployment's tagged resources only."
  }
}

run "dns_scope" {
  command = plan

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_dns.policy).Statement :
      flatten([s.Resource]) == ["arn:aws:route53:::hostedzone/Z00000000000000000001"]
      && toset(flatten([s.Condition["ForAllValues:StringEquals"]["route53:ChangeResourceRecordSetsRecordTypes"]])) == toset(["A", "AAAA", "CNAME"])
      && toset(flatten([s.Condition["ForAllValues:StringLike"]["route53:ChangeResourceRecordSetsNormalizedRecordNames"]])) == toset(["staging.openvaa.org", "origin.staging.openvaa.org", "_*.staging.openvaa.org"])
      if contains(flatten([s.Action]), "route53:ChangeResourceRecordSets")
    ])
    error_message = "Record changes must be limited to the one zone, the types A, AAAA and CNAME, and the frontend's names."
  }

  assert {
    condition = length([
      for s in jsondecode(aws_iam_policy.deploy_dns.policy).Statement : s
      if contains(flatten([s.Action]), "route53:ChangeResourceRecordSets")
    ]) == 1
    error_message = "Exactly one statement may allow route53:ChangeResourceRecordSets."
  }

  assert {
    condition = !contains(flatten([
      for p in [
        aws_iam_policy.deploy_network.policy,
        aws_iam_policy.deploy_load_balancing.policy,
        aws_iam_policy.deploy_ecs.policy,
        aws_iam_policy.deploy_pass_role.policy,
        aws_iam_policy.deploy_edge.policy,
        aws_iam_policy.deploy_observability.policy,
        aws_iam_policy.deploy_scaling.policy,
        aws_iam_policy.deploy_alert.policy,
      ] : [for s in jsondecode(p).Statement : flatten([s.Action])]
    ]), "route53:ChangeResourceRecordSets")
    error_message = "No deploy policy but the DNS one may allow route53:ChangeResourceRecordSets."
  }
}

run "no_state_or_secret_reads" {
  command = plan

  assert {
    condition = length([
      for a in flatten([
        for p in [
          aws_iam_policy.deploy_network.policy,
          aws_iam_policy.deploy_load_balancing.policy,
          aws_iam_policy.deploy_ecs.policy,
          aws_iam_policy.deploy_pass_role.policy,
          aws_iam_policy.deploy_edge.policy,
          aws_iam_policy.deploy_dns.policy,
          aws_iam_policy.deploy_observability.policy,
          aws_iam_policy.deploy_scaling.policy,
          aws_iam_policy.deploy_alert.policy,
        ] : [for s in jsondecode(p).Statement : flatten([s.Action])]
      ]) : a
      if startswith(a, "s3:") || startswith(a, "ssm:") || startswith(a, "secretsmanager:") || startswith(a, "kms:")
      || contains(["logs:GetLogEvents", "logs:FilterLogEvents", "logs:StartQuery"], a)
      || a == "*" || startswith(a, "logs:Get") || startswith(a, "logs:*")
    ]) == 0
    error_message = "No deploy policy may grant an S3, SSM, Secrets Manager or KMS action, or a read of log events."
  }
}

run "creates_carry_request_tags" {
  command = plan

  # The calls that create a resource the root tags. A statement holding any of them must require the root's Project, Root and Environment tags on the request, except the one that grants them on the parent VPC or security group, which network_parent_scope checks.
  variables {
    tagged_creates = [
      "ec2:CreateVpc",
      "ec2:CreateInternetGateway",
      "ec2:CreateSubnet",
      "ec2:CreateRouteTable",
      "ec2:CreateSecurityGroup",
      "ec2:AuthorizeSecurityGroupIngress",
      "ec2:AuthorizeSecurityGroupEgress",
      "elasticloadbalancing:CreateLoadBalancer",
      "elasticloadbalancing:CreateTargetGroup",
      "cloudfront:CreateDistribution",
      "cloudfront:CreateDistributionWithTags",
      "acm:RequestCertificate",
    ]
  }

  assert {
    condition = alltrue([
      for s in flatten([
        for p in [
          aws_iam_policy.deploy_network.policy,
          aws_iam_policy.deploy_load_balancing.policy,
          aws_iam_policy.deploy_edge.policy,
        ] : jsondecode(p).Statement
      ]) :
      contains(flatten([for op, kv in s.Condition : try(flatten([kv["aws:RequestTag/Project"]]), [])]), "openvaa")
      && contains(flatten([for op, kv in s.Condition : try(flatten([kv["aws:RequestTag/Root"]]), [])]), "aws")
      && contains(flatten([for op, kv in s.Condition : try(flatten([kv["aws:RequestTag/Environment"]]), [])]), "staging")
      if length(setintersection(toset(flatten([s.Action])), toset(var.tagged_creates))) > 0 && s.Sid != "CreateInTaggedParent"
    ])
    error_message = "Every statement that creates a tagged network, load-balancing, edge or certificate resource must require the request tags Project=openvaa, Root=aws and Environment=staging."
  }

  assert {
    condition = length(setsubtract(toset(var.tagged_creates), toset(flatten([
      for p in [
        aws_iam_policy.deploy_network.policy,
        aws_iam_policy.deploy_load_balancing.policy,
        aws_iam_policy.deploy_edge.policy,
      ] : [for s in jsondecode(p).Statement : flatten([s.Action])]
    ])))) == 0
    error_message = "Every tagged create the root makes must be granted, or the check above examines nothing."
  }
}

run "changes_carry_resource_environment" {
  command = plan

  # A second deployment in the account carries the same Project and Root tags, so every statement scoped by the root's resource tags must also require the deployment's own Environment tag.
  assert {
    condition = alltrue([
      for s in flatten([
        for p in [
          aws_iam_policy.deploy_network.policy,
          aws_iam_policy.deploy_load_balancing.policy,
          aws_iam_policy.deploy_ecs.policy,
          aws_iam_policy.deploy_pass_role.policy,
          aws_iam_policy.deploy_edge.policy,
          aws_iam_policy.deploy_dns.policy,
          aws_iam_policy.deploy_observability.policy,
          aws_iam_policy.deploy_scaling.policy,
          aws_iam_policy.deploy_alert.policy,
        ] : jsondecode(p).Statement
      ]) :
      flatten([for op, kv in s.Condition : try(flatten([kv["aws:ResourceTag/Environment"]]), [])]) == ["staging"]
      if length(flatten([for op, kv in try(s.Condition, {}) : try(flatten([kv["aws:ResourceTag/Project"]]), [])])) > 0
    ])
    error_message = "Every deploy statement scoped by the resource tag Project must also require the resource tag Environment=staging."
  }

  assert {
    condition = length([
      for s in flatten([
        for p in [
          aws_iam_policy.deploy_network.policy,
          aws_iam_policy.deploy_edge.policy,
        ] : jsondecode(p).Statement
      ]) : s
      if length(flatten([for op, kv in try(s.Condition, {}) : try(flatten([kv["aws:ResourceTag/Project"]]), [])])) > 0
    ]) == 5
    error_message = "The network and edge policies must hold five statements scoped by resource tags, or the check above examines nothing."
  }
}

run "network_parent_scope" {
  command = plan

  # EC2 evaluates the parent of a create, the VPC of a subnet, route table or security group and the security group of a rule, with the parent's own tags as aws:ResourceTag and no aws:RequestTag, so the statement that grants a create on the parent tests resource tags alone.
  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_network.policy).Statement :
      contains(flatten([for op, kv in s.Condition : try(flatten([kv["aws:ResourceTag/Project"]]), [])]), "openvaa")
      && contains(flatten([for op, kv in s.Condition : try(flatten([kv["aws:ResourceTag/Root"]]), [])]), "aws")
      && length(flatten([for op, kv in s.Condition : [for k in keys(kv) : k if startswith(k, "aws:RequestTag/")]])) == 0
      && toset(flatten([s.Resource])) == toset([
        "arn:aws:ec2:eu-north-1:000000000000:vpc/*",
        "arn:aws:ec2:eu-north-1:000000000000:security-group/*",
      ])
      if s.Sid == "CreateInTaggedParent"
    ])
    error_message = "The create on a parent VPC or security group must require the parent's Project and Root tags and test no request tag."
  }

  assert {
    condition = length([
      for s in jsondecode(aws_iam_policy.deploy_network.policy).Statement : s if s.Sid == "CreateInTaggedParent"
    ]) == 1
    error_message = "The network policy must hold one CreateInTaggedParent statement, or the check above examines nothing."
  }
}

run "edge_tag_scope" {
  command = plan

  # CloudFront and ACM have no key that limits a tag call to a create, so a tag call that tested the request's tags alone would let the role put the root's tags on any distribution or certificate and then change or delete it. Every tag call of the edge is allowed only on a resource that already carries the root's tags, or is created with them, which aws:ResourceTag covers.
  variables {
    edge_tag_calls = ["cloudfront:TagResource", "acm:AddTagsToCertificate"]
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement :
      contains(flatten([for op, kv in s.Condition : try(flatten([kv["aws:ResourceTag/Project"]]), [])]), "openvaa")
      && contains(flatten([for op, kv in s.Condition : try(flatten([kv["aws:ResourceTag/Root"]]), [])]), "aws")
      if length(setintersection(toset(flatten([s.Action])), toset(var.edge_tag_calls))) > 0
    ])
    error_message = "Every edge statement that allows cloudfront:TagResource or acm:AddTagsToCertificate must require the resource tags Project=openvaa and Root=aws."
  }

  assert {
    condition = length(setsubtract(toset(var.edge_tag_calls), toset(flatten([
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement : flatten([s.Action])
    ])))) == 0
    error_message = "Both edge tag calls must be granted, or the check above examines nothing."
  }

  # CloudFront's developer guide gives CreateDistribution the resource "*", since a distribution's ARN does not exist before it is created.
  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement :
      flatten([s.Resource]) == ["*"]
      if contains(flatten([s.Action]), "cloudfront:CreateDistribution")
    ])
    error_message = "cloudfront:CreateDistribution must be granted on the resource \"*\"."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement :
      toset(flatten([s.Condition["ForAllValues:StringEquals"]["acm:DomainNames"]])) == toset(["staging.openvaa.org", "origin.staging.openvaa.org"])
      && toset(flatten([s.Condition["StringEquals"]["aws:RequestedRegion"]])) == toset(["eu-north-1", "us-east-1"])
      if contains(flatten([s.Action]), "acm:RequestCertificate")
    ])
    error_message = "acm:RequestCertificate must be limited to the frontend's two names and to the root's region and us-east-1."
  }

  assert {
    condition = length(flatten([
      for p in [
        aws_iam_policy.deploy_network.policy,
        aws_iam_policy.deploy_load_balancing.policy,
        aws_iam_policy.deploy_ecs.policy,
        aws_iam_policy.deploy_pass_role.policy,
        aws_iam_policy.deploy_edge.policy,
        aws_iam_policy.deploy_dns.policy,
        aws_iam_policy.deploy_observability.policy,
        aws_iam_policy.deploy_scaling.policy,
        aws_iam_policy.deploy_alert.policy,
        ] : [
        for s in jsondecode(p).Statement : s
        if length([for a in flatten([s.Action]) : a if can(regex("^cloudfront:.*Function", a))]) > 0
        || length([for r in flatten([s.Resource]) : r if strcontains(r, ":function/")]) > 0
      ]
    ])) == 0
    error_message = "With tenant_zone unset no deploy policy may name a CloudFront Function action or a function resource."
  }

  assert {
    condition     = output.tenant_zone == null
    error_message = "With tenant_zone unset the tenant_zone output must be null."
  }
}

run "scaling_scope" {
  command = plan

  # Application Auto Scaling scopes its scalable-target ARNs by an id, not by the service, so the writes that support them are held to ECS services' desired count by the two condition keys. Tagging supports neither key and stays on the ARN pattern alone.
  variables {
    scaling_writes = [
      "application-autoscaling:RegisterScalableTarget",
      "application-autoscaling:DeregisterScalableTarget",
      "application-autoscaling:PutScalingPolicy",
      "application-autoscaling:DeleteScalingPolicy",
      "application-autoscaling:PutScheduledAction",
      "application-autoscaling:DeleteScheduledAction",
    ]
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_scaling.policy).Statement :
      flatten([s.Condition["StringEquals"]["application-autoscaling:service-namespace"]]) == ["ecs"]
      && flatten([s.Condition["StringEquals"]["application-autoscaling:scalable-dimension"]]) == ["ecs:service:DesiredCount"]
      if length(setintersection(toset(flatten([s.Action])), toset(var.scaling_writes))) > 0
    ])
    error_message = "Every scaling write must be held to the ecs namespace and the ecs:service:DesiredCount dimension."
  }

  assert {
    condition = length(setsubtract(toset(var.scaling_writes), toset(flatten([
      for s in jsondecode(aws_iam_policy.deploy_scaling.policy).Statement : flatten([s.Action])
    ])))) == 0
    error_message = "Every scaling write must be granted, or the check above examines nothing."
  }
}

run "plan_deny_object_reads" {
  command = plan

  assert {
    condition = length([
      for s in jsondecode(aws_iam_policy.plan_deny.policy).Statement : s
      if s.Effect == "Deny"
      && toset(flatten([s.Action])) == toset(["s3:GetObject", "s3:GetObjectVersion"])
      && flatten([try(s.NotResource, [])]) == ["arn:aws:s3:::openvaa-tfstate-000000000000/pipeline/staging/aws/terraform.tfstate"]
      && try(s.Resource, null) == null
    ]) == 1
    error_message = "The plan deny must refuse s3:GetObject and s3:GetObjectVersion on every object but the deployment's own pipeline state."
  }

  assert {
    condition = alltrue([
      for a in ["dynamodb:GetItem", "logs:GetLogEvents", "logs:FilterLogEvents", "logs:StartQuery", "logs:GetQueryResults", "kinesis:GetRecords", "sqs:ReceiveMessage"] :
      contains(flatten([
        for s in jsondecode(aws_iam_policy.plan_deny.policy).Statement : flatten([s.Action])
        if s.Effect == "Deny" && flatten([try(s.Resource, [])]) == ["*"]
      ]), a)
    ])
    error_message = "The plan deny must still refuse the table, log, stream and queue data reads on every resource."
  }

  assert {
    condition = length([
      for s in jsondecode(aws_iam_policy.plan_deny.policy).Statement : s
      if s.Effect == "Deny" && contains(flatten([s.Action]), "s3:GetObject")
      && flatten([try(s.Resource, [])]) == [
        "arn:aws:s3:::openvaa-tfstate-000000000000/hand/*",
        "arn:aws:s3:::openvaa-tfstate-000000000000/env:/*",
      ]
    ]) == 1
    error_message = "The plan deny must still refuse the hand-applied and workspace state keys by name."
  }
}

run "trust_requires_ids" {
  command = plan

  assert {
    condition = alltrue([
      for doc in [aws_iam_role.plan.assume_role_policy, aws_iam_role.deploy.assume_role_policy] :
      flatten([jsondecode(doc).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:repository_id"]]) == ["546467466"]
      && flatten([jsondecode(doc).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:repository_owner_id"]]) == ["115159211"]
      && length(jsondecode(doc).Statement) == 1
    ])
    error_message = "Both trusts must require the repository's and the owner's numeric ids."
  }
}

run "trust_refuses_null_repository_id" {
  command = plan

  variables {
    github_repository_id = null
  }

  expect_failures = [var.github_repository_id]
}

run "trust_refuses_null_owner_id" {
  command = plan

  variables {
    github_repository_owner_id = null
  }

  expect_failures = [var.github_repository_owner_id]
}

run "staging_names_unchanged" {
  command = plan

  assert {
    condition     = aws_iam_role.plan.name == "openvaa-plan" && aws_iam_role.deploy.name == "openvaa-staging-deploy"
    error_message = "The roles must be named openvaa-plan and openvaa-staging-deploy for staging."
  }

  assert {
    condition = output.policy_names == {
      tfstate_pipeline      = "openvaa-tfstate-staging-aws"
      ecr_push              = "openvaa-ecr-push"
      plan_deny             = "openvaa-plan-deny"
      deploy_alert          = "openvaa-deploy-alert"
      deploy_network        = "openvaa-deploy-network"
      deploy_load_balancing = "openvaa-deploy-load-balancing"
      deploy_ecs            = "openvaa-deploy-ecs"
      deploy_pass_role      = "openvaa-deploy-pass-role"
      deploy_edge           = "openvaa-deploy-edge"
      deploy_dns            = "openvaa-deploy-dns"
      deploy_observability  = "openvaa-deploy-observability"
      deploy_scaling        = "openvaa-deploy-scaling"
    }
    error_message = "Every policy must keep staging's name."
  }

  assert {
    condition     = aws_iam_policy.deploy_dns.description == "Change the frontend's A, AAAA and CNAME records in the staging zone, and no other record."
    error_message = "The DNS policy must keep staging's description."
  }
}

run "second_prefix_names" {
  command = plan

  variables {
    environment                 = "nuorten-2027"
    iam_name_prefix             = "openvaa-nuorten-2027"
    pipeline_state_key          = "pipeline/nuorten-2027/aws/terraform.tfstate"
    frontend_execution_role_arn = "arn:aws:iam::000000000000:role/openvaa/openvaa-nuorten-2027-frontend-execution"
  }

  assert {
    condition     = aws_iam_role.plan.name == "openvaa-nuorten-2027-plan"
    error_message = "The plan role must take the deployment's IAM prefix."
  }

  assert {
    condition = alltrue([
      for k, n in output.policy_names : startswith(n, "openvaa-nuorten-2027-deploy-") if startswith(k, "deploy_")
    ])
    error_message = "Every deploy policy must take the deployment's IAM prefix."
  }

  assert {
    condition     = strcontains(aws_iam_policy.deploy_dns.description, "in the nuorten-2027 zone")
    error_message = "The DNS policy's description must name the deployment's zone."
  }
}

run "tenant_zone" {
  command = plan

  variables {
    tenant_zone = "vaa.staging.openvaa.org"
    viewer_host_function_calls = [
      "cloudfront:CreateFunction",
      "cloudfront:UpdateFunction",
      "cloudfront:PublishFunction",
      "cloudfront:DescribeFunction",
      "cloudfront:GetFunction",
      "cloudfront:DeleteFunction",
    ]
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement :
      toset(flatten([s.Condition["ForAllValues:StringEquals"]["acm:DomainNames"]])) == toset(["staging.openvaa.org", "origin.staging.openvaa.org", "*.vaa.staging.openvaa.org"])
      if contains(flatten([s.Action]), "acm:RequestCertificate")
    ])
    error_message = "With a tenant zone acm:RequestCertificate must be limited to the frontend's two names and *.<tenant_zone>."
  }

  # Route 53 gives the condition key a record name with its asterisk written as the octal escape \052.
  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_dns.policy).Statement :
      flatten([s.Resource]) == ["arn:aws:route53:::hostedzone/Z00000000000000000001"]
      && toset(flatten([s.Condition["ForAllValues:StringEquals"]["route53:ChangeResourceRecordSetsRecordTypes"]])) == toset(["A", "AAAA", "CNAME"])
      && toset(flatten([s.Condition["ForAllValues:StringLike"]["route53:ChangeResourceRecordSetsNormalizedRecordNames"]])) == toset(["staging.openvaa.org", "origin.staging.openvaa.org", "_*.staging.openvaa.org", "\\052.vaa.staging.openvaa.org"])
      if contains(flatten([s.Action]), "route53:ChangeResourceRecordSets")
    ])
    error_message = "With a tenant zone record changes must be limited to the one zone, the three record types, the frontend's names and the wildcard name of the tenant zone."
  }

  assert {
    condition = [
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement :
      { resources = flatten([s.Resource]), actions = toset(flatten([s.Action])), conditions = try(s.Condition, null) }
      if length([for a in flatten([s.Action]) : a if can(regex("^cloudfront:.*Function", a))]) > 0
      || length([for r in flatten([s.Resource]) : r if strcontains(r, ":function/")]) > 0
      ] == [{
        resources  = ["arn:aws:cloudfront::000000000000:function/openvaa-staging-viewer-host"]
        actions    = toset(var.viewer_host_function_calls)
        conditions = null
    }]
    error_message = "Exactly one statement of the edge policy may reach a CloudFront Function: the six function calls on <name_prefix>-<environment>-viewer-host, and nothing wider."
  }

  assert {
    condition = one([
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement : s.Sid
      if contains(flatten([s.Action]), "cloudfront:CreateFunction")
    ]) == "ManageViewerHostFunction"
    error_message = "The function statement must be ManageViewerHostFunction."
  }

  assert {
    condition = length(flatten([
      for p in [
        aws_iam_policy.deploy_network.policy,
        aws_iam_policy.deploy_load_balancing.policy,
        aws_iam_policy.deploy_ecs.policy,
        aws_iam_policy.deploy_pass_role.policy,
        aws_iam_policy.deploy_dns.policy,
        aws_iam_policy.deploy_observability.policy,
        aws_iam_policy.deploy_scaling.policy,
        aws_iam_policy.deploy_alert.policy,
        ] : [
        for s in jsondecode(p).Statement : s
        if length([for a in flatten([s.Action]) : a if can(regex("^cloudfront:", a))]) > 0
      ]
    ])) == 0
    error_message = "No policy but the edge policy may name a CloudFront action."
  }

  assert {
    condition = alltrue([
      for p in [
        aws_iam_policy.deploy_network.policy,
        aws_iam_policy.deploy_load_balancing.policy,
        aws_iam_policy.deploy_ecs.policy,
        aws_iam_policy.deploy_pass_role.policy,
        aws_iam_policy.deploy_edge.policy,
        aws_iam_policy.deploy_dns.policy,
        aws_iam_policy.deploy_observability.policy,
        aws_iam_policy.deploy_scaling.policy,
        aws_iam_policy.deploy_alert.policy,
      ] : length(replace(p, "/\\s/", "")) <= 6144
    ])
    error_message = "A deploy policy exceeds 6,144 characters with a tenant zone set, white space not counted."
  }

  assert {
    condition     = output.tenant_zone == "vaa.staging.openvaa.org"
    error_message = "The tenant_zone output must be the zone the deploy role is granted."
  }
}

run "tenant_zone_at_the_domain_itself" {
  command = plan

  variables {
    tenant_zone = "staging.openvaa.org"
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement :
      toset(flatten([s.Condition["ForAllValues:StringEquals"]["acm:DomainNames"]])) == toset(["staging.openvaa.org", "origin.staging.openvaa.org", "*.staging.openvaa.org"])
      if contains(flatten([s.Action]), "acm:RequestCertificate")
    ])
    error_message = "With the zone at the domain itself acm:RequestCertificate must be limited to the frontend's two names and *.<domain>."
  }

  assert {
    condition = alltrue([
      for s in jsondecode(aws_iam_policy.deploy_dns.policy).Statement :
      toset(flatten([s.Condition["ForAllValues:StringLike"]["route53:ChangeResourceRecordSetsNormalizedRecordNames"]])) == toset(["staging.openvaa.org", "origin.staging.openvaa.org", "_*.staging.openvaa.org", "\\052.staging.openvaa.org"])
      if contains(flatten([s.Action]), "route53:ChangeResourceRecordSets")
    ])
    error_message = "With the zone at the domain itself record changes must be limited to the frontend's names and the wildcard name of the domain."
  }
}

run "tenant_zone_refuses_a_name_outside_the_domain" {
  command = plan

  variables {
    tenant_zone = "vaa.other.example"
  }

  expect_failures = [var.tenant_zone]
}

run "tenant_zone_refuses_a_wildcard" {
  command = plan

  variables {
    tenant_zone = "*.vaa.staging.openvaa.org"
  }

  expect_failures = [var.tenant_zone]
}

run "tenant_zone_refuses_a_scheme" {
  command = plan

  variables {
    tenant_zone = "https://vaa.staging.openvaa.org"
  }

  expect_failures = [var.tenant_zone]
}

run "edge_headers_policy" {
  command = plan

  assert {
    condition = [
      for s in jsondecode(aws_iam_policy.deploy_edge.policy).Statement : { actions = toset(flatten([s.Action])), resources = flatten([s.Resource]) }
      if length([for a in flatten([s.Action]) : a if strcontains(a, "ResponseHeadersPolicy")]) > 0
      ] == [{
        actions   = toset(["cloudfront:CreateResponseHeadersPolicy", "cloudfront:UpdateResponseHeadersPolicy", "cloudfront:DeleteResponseHeadersPolicy"])
        resources = ["arn:aws:cloudfront::000000000000:response-headers-policy/*"]
    }]
    error_message = "The deploy role must be able to create, change and delete the edge's response headers policy, and nothing wider by that statement."
  }
}
