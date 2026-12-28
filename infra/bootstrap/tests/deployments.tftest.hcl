# Plans the bootstrap root offline against a mock AWS provider, to hold each deployment's names apart from every other's and staging's names unchanged. No backend is read. Mocks never report a replacement, so the proof that a change replaces nothing is check-bootstrap-plan.sh --pure-move on the live plan, not this file.

# A run that sets deployments replaces the whole map that deployments.auto.tfvars.json loads, so every such run writes staging's entry verbatim beside the stand-in. The stand-in names no GitHub Environment, so its deploy role trusts its deploy branch by ref subject.

# The mocks' generated values are random strings. The provider checks some of the arguments that receive them, so the policy documents, the SSM key alias and the resources whose ARNs feed such an argument get values of the right form.
mock_provider "aws" {
  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
    }
  }

  mock_data "aws_kms_alias" {
    defaults = {
      target_key_arn = "arn:aws:kms:eu-north-1:471112560111:key/00000000-0000-0000-0000-000000000000"
    }
  }

  mock_resource "aws_iam_policy" {
    defaults = {
      arn = "arn:aws:iam::471112560111:policy/openvaa/mock"
    }
  }

  mock_resource "aws_iam_role" {
    defaults = {
      arn = "arn:aws:iam::471112560111:role/openvaa/mock"
    }
  }

  mock_resource "aws_iam_openid_connect_provider" {
    defaults = {
      arn = "arn:aws:iam::471112560111:oidc-provider/token.actions.githubusercontent.com"
    }
  }

  mock_resource "aws_s3_bucket" {
    defaults = {
      arn = "arn:aws:s3:::openvaa-tfstate-471112560111"
    }
  }

  mock_resource "aws_ecr_repository" {
    defaults = {
      arn = "arn:aws:ecr:eu-north-1:471112560111:repository/openvaa-frontend"
    }
  }
}

variables {
  alert_email = "alerts@example.org"
}

run "staging_names" {
  command = plan

  assert {
    condition     = module.pipeline_roles["staging"].plan_role_name == "openvaa-plan"
    error_message = "Staging's plan role must be named openvaa-plan."
  }

  assert {
    condition     = module.pipeline_roles["staging"].deploy_role_name == "openvaa-staging-deploy"
    error_message = "Staging's deploy role must be named openvaa-staging-deploy."
  }

  assert {
    condition = module.pipeline_roles["staging"].policy_names == {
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
      deploy_hardening      = "openvaa-deploy-hardening"
    }
    error_message = "Every policy of staging must keep its name."
  }

  assert {
    condition     = module.frontend_task_role["staging"].execution_role_name == "openvaa-staging-frontend-execution"
    error_message = "Staging's execution role must be named openvaa-staging-frontend-execution."
  }

  assert {
    condition     = module.registry["staging"].repository_name == "openvaa-frontend"
    error_message = "Staging's image repository must be named openvaa-frontend."
  }

  assert {
    condition     = module.budget.budget_name == "openvaa-monthly"
    error_message = "The account's budget must be named openvaa-monthly."
  }

  assert {
    condition     = tolist(local.plan_subjects["staging"]) == tolist(["repo:OpenVAA/voting-advice-application:pull_request"])
    error_message = "Staging's plan role must trust its pull requests and nothing else."
  }

  assert {
    condition = tolist(local.deploy_subjects["staging"]) == tolist([
      "repo:OpenVAA/voting-advice-application:environment:staging",
      "repo:OpenVAA/voting-advice-application:environment:staging-destroy",
    ])
    error_message = "Staging's deploy role must trust the staging and staging-destroy environments and nothing else."
  }

  assert {
    condition     = tolist(local.plan_subjects["nuorten-2027"]) == tolist(["repo:OpenVAA@115159211/deploy-nuortenvaalikone@1468971368:pull_request"])
    error_message = "nuorten-2027's plan role must trust its repository's pull requests and nothing else."
  }

  assert {
    condition = tolist(local.deploy_subjects["nuorten-2027"]) == tolist([
      "repo:OpenVAA@115159211/deploy-nuortenvaalikone@1468971368:ref:refs/heads/deploy/nuorten-2027",
      "repo:OpenVAA@115159211/deploy-nuortenvaalikone@1468971368:ref:refs/heads/deploy-evidence/destroy-nuorten-2027",
    ])
    error_message = "nuorten-2027 names no GitHub Environment, so its deploy role must trust its deploy branch and its destroy branch by ref and nothing else."
  }

  assert {
    condition     = tolist(local.plan_subjects["saas"]) == tolist(["repo:OpenVAA@115159211/vaa-saas@1494952626:pull_request"])
    error_message = "saas's plan role must trust its repository's pull requests and nothing else."
  }

  assert {
    condition = tolist(local.deploy_subjects["saas"]) == tolist([
      "repo:OpenVAA@115159211/vaa-saas@1494952626:ref:refs/heads/deploy/saas",
      "repo:OpenVAA@115159211/vaa-saas@1494952626:ref:refs/heads/deploy-evidence/destroy-saas",
    ])
    error_message = "saas names no GitHub Environment, so its deploy role must trust its deploy branch and its destroy branch by ref and nothing else."
  }

  assert {
    condition     = keys(output.deployments) == ["nuorten-2027", "saas", "staging"]
    error_message = "The committed map must hold nuorten-2027, saas and staging."
  }
}

run "second_entry_is_apart" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
      }
    }
  }

  assert {
    condition     = module.pipeline_roles["staging"].plan_role_name == "openvaa-plan"
    error_message = "Staging's plan role must be named openvaa-plan."
  }

  assert {
    condition     = module.pipeline_roles["staging"].deploy_role_name == "openvaa-staging-deploy"
    error_message = "Staging's deploy role must be named openvaa-staging-deploy."
  }

  assert {
    condition = module.pipeline_roles["staging"].policy_names == {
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
    error_message = "Every policy of staging must keep its name."
  }

  assert {
    condition     = module.frontend_task_role["staging"].execution_role_name == "openvaa-staging-frontend-execution"
    error_message = "Staging's execution role must be named openvaa-staging-frontend-execution."
  }

  assert {
    condition     = module.registry["staging"].repository_name == "openvaa-frontend"
    error_message = "Staging's image repository must be named openvaa-frontend."
  }

  assert {
    condition     = module.budget.budget_name == "openvaa-monthly"
    error_message = "The account's budget must be named openvaa-monthly."
  }

  assert {
    condition     = module.pipeline_roles["nuorten-2027"].plan_role_name == "openvaa-nuorten-2027-plan"
    error_message = "The second deployment's plan role must be named openvaa-nuorten-2027-plan."
  }

  assert {
    condition     = module.pipeline_roles["nuorten-2027"].deploy_role_name == "openvaa-nuorten-2027-deploy"
    error_message = "The second deployment's deploy role must be named openvaa-nuorten-2027-deploy."
  }

  assert {
    condition = alltrue([
      for k, n in module.pipeline_roles["nuorten-2027"].policy_names : startswith(n, "openvaa-nuorten-2027-") if k != "tfstate_pipeline"
    ])
    error_message = "Every policy of the second deployment but its state policy must take the prefix openvaa-nuorten-2027-."
  }

  assert {
    condition     = module.pipeline_roles["nuorten-2027"].policy_names.tfstate_pipeline == "openvaa-tfstate-nuorten-2027-aws"
    error_message = "The second deployment's state policy must be named openvaa-tfstate-nuorten-2027-aws."
  }

  assert {
    condition     = module.frontend_task_role["nuorten-2027"].execution_role_name == "openvaa-nuorten-2027-frontend-execution"
    error_message = "The second deployment's execution role must be named openvaa-nuorten-2027-frontend-execution."
  }

  assert {
    condition     = module.registry["nuorten-2027"].repository_name == "openvaa-nuorten-2027-frontend"
    error_message = "The second deployment's image repository must be named openvaa-nuorten-2027-frontend."
  }

  assert {
    condition = length(distinct(flatten([
      for k in ["staging", "nuorten-2027"] : concat(
        [module.pipeline_roles[k].plan_role_name, module.pipeline_roles[k].deploy_role_name, module.frontend_task_role[k].execution_role_name],
        values(module.pipeline_roles[k].policy_names),
      )
    ]))) == 2 * (3 + 12)
    error_message = "No role or policy name may belong to both deployments."
  }

  assert {
    condition     = module.registry["staging"].repository_name != module.registry["nuorten-2027"].repository_name
    error_message = "The two deployments must have image repositories of their own."
  }

  assert {
    condition     = tolist(local.deploy_subjects["nuorten-2027"]) == tolist(["repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321:ref:refs/heads/deploy/nuorten-2027"])
    error_message = "A deployment without a GitHub Environment must trust each of its deploy branches by ref subject."
  }

  assert {
    condition     = toset(keys(output.deployments)) == toset(["staging", "nuorten-2027"])
    error_message = "The deployments output must hold both entries."
  }
}

run "a_tenant_zone_reaches_its_own_entry_only" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        tenant_zone                = "tenants.vaa.example.org"
      }
    }
  }

  assert {
    condition     = module.pipeline_roles["nuorten-2027"].tenant_zone == "tenants.vaa.example.org"
    error_message = "The deploy role of an entry that names a tenant zone must be granted that zone."
  }

  assert {
    condition     = module.pipeline_roles["staging"].tenant_zone == null
    error_message = "The deploy role of an entry that names no tenant zone must be granted none."
  }
}

run "an_llm_model_makes_a_task_role_for_its_own_entry_only" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        llm_model                  = "eu.anthropic.claude-haiku-5-5"
      }
    }
  }

  assert {
    condition     = module.frontend_task_role["nuorten-2027"].task_role_name == "openvaa-nuorten-2027-frontend-task"
    error_message = "An entry that names an llm_model must get a task role named <prefix>-<key>-frontend-task."
  }

  assert {
    condition     = module.frontend_task_role["staging"].task_role_name == null
    error_message = "An entry that names no llm_model must get no task role."
  }
}

run "no_audit_logging_without_the_input" {
  command = plan

  variables {
    audit_logging = null
  }

  assert {
    condition     = length(module.audit_logging) == 0 && output.audit_logging == null
    error_message = "Without audit_logging the root must make no log bucket and no trail."
  }
}

run "audit_logging_makes_the_bucket_and_the_trail" {
  command = plan

  variables {
    audit_logging = {
      bucket_name       = "openvaa-audit-logs-471112560111"
      log_copy_subjects = ["repo:OpenVAA/voting-advice-application:ref:refs/heads/main"]
    }
  }

  assert {
    condition     = output.audit_logging.bucket_name == "openvaa-audit-logs-471112560111"
    error_message = "The log bucket must take the name audit_logging gives."
  }
}

run "refuses_a_tenant_zone_outside_its_domain" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        tenant_zone                = "tenants.staging.openvaa.org"
      }
    }
  }

  expect_failures = [var.deployments]
}

run "refuses_a_key_over_fifteen_characters" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-20270000" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
      }
    }
  }

  expect_failures = [var.deployments]
}

# Under a short name_prefix the 32-character name limit admits a 16-character key, so only the 15-character key limit, the one the pipeline's scripts share, refuses it.
run "refuses_a_sixteen_character_key_under_a_short_prefix" {
  command = plan

  variables {
    name_prefix = "ov"
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-20270000" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
      }
    }
  }

  expect_failures = [var.deployments]
}

run "refuses_a_malformed_key" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "Nuorten_2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
      }
    }
  }

  expect_failures = [var.deployments]
}

run "refuses_a_shared_domain" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "staging.openvaa.org"
      }
    }
  }

  expect_failures = [var.deployments]
}

run "refuses_a_shared_subject" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
      }
    }
  }

  expect_failures = [output.deployments]
}

run "refuses_a_wildcard_branch_without_environment" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/*"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
      }
    }
  }

  expect_failures = [var.deployments]
}

run "refuses_a_destroy_environment_without_environment" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        github_destroy_environment = "nuorten-2027-destroy"
      }
    }
  }

  expect_failures = [var.deployments]
}

run "refuses_an_environment_without_destroy_environment" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        github_environment         = "nuorten-2027"
      }
    }
  }

  expect_failures = [var.deployments]
}

run "a_smoke_host_list_is_admitted" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        tenant_zone                = "t.vaa.example.org"
        smoke_hosts                = ["t1.t.vaa.example.org"]
      }
    }
  }

  assert {
    condition     = var.deployments["nuorten-2027"].smoke_hosts == tolist(["t1.t.vaa.example.org"])
    error_message = "An entry's smoke_hosts must reach the root as listed."
  }

  assert {
    condition     = length(var.deployments["staging"].smoke_hosts) == 0
    error_message = "An entry without smoke_hosts must list no host."
  }
}

run "refuses_a_smoke_host_with_a_scheme" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        tenant_zone                = "t.vaa.example.org"
        smoke_hosts                = ["https://t1.t.vaa.example.org"]
      }
    }
  }

  expect_failures = [var.deployments]
}

run "refuses_an_upper_case_smoke_host" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        tenant_zone                = "t.vaa.example.org"
        smoke_hosts                = ["T1.t.vaa.example.org"]
      }
    }
  }

  expect_failures = [var.deployments]
}

run "refuses_a_smoke_host_with_an_empty_label" {
  command = plan

  variables {
    deployments = {
      staging = {
        github_repository_id       = "546467466"
        github_repository_owner_id = "115159211"
        subject_prefix             = "repo:OpenVAA/voting-advice-application"
        deploy_branches            = ["deploy/staging", "deploy-evidence/*"]
        hosted_zone_id             = "Z02494181MAM7OCUAIPKC"
        domain                     = "staging.openvaa.org"
        github_environment         = "staging"
        github_destroy_environment = "staging-destroy"
        registry_name              = "openvaa-frontend"
        iam_name_prefix            = "openvaa"
      }
      "nuorten-2027" = {
        github_repository_id       = "7654321"
        github_repository_owner_id = "1234567"
        subject_prefix             = "repo:EXAMPLE-ORG@1234567/EXAMPLE-REPO@7654321"
        deploy_branches            = ["deploy/nuorten-2027"]
        hosted_zone_id             = "Z00000000000000000000"
        domain                     = "vaa.example.org"
        tenant_zone                = "t.vaa.example.org"
        smoke_hosts                = ["t1..vaa.example.org"]
      }
    }
  }

  expect_failures = [var.deployments]
}
