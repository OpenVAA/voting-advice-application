mock_provider "aws" {
  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
    }
  }

  mock_data "aws_kms_alias" {
    defaults = {
      target_key_arn = "arn:aws:kms:eu-north-1:000000000000:key/00000000-0000-0000-0000-000000000000"
    }
  }
}

variables {
  name_prefix    = "openvaa"
  iam_path       = "/openvaa/"
  environment    = "test"
  aws_account_id = "000000000000"
  aws_region     = "eu-north-1"
}

run "no_task_role_by_default" {
  command = plan

  assert {
    condition     = length(aws_iam_role.task) == 0 && length(aws_iam_policy.llm) == 0 && output.task_role_arn == null
    error_message = "Without llm_model the module must make no task role and no model policy."
  }
}

run "task_role_invokes_the_one_profile" {
  command = plan

  variables {
    llm_model = "eu.anthropic.claude-haiku-5-5"
  }

  assert {
    condition     = aws_iam_role.task[0].name == "openvaa-test-frontend-task" && length(aws_iam_role_policies_exclusive.task[0].policy_names) == 0
    error_message = "The task role must be named <prefix>-<environment>-frontend-task and hold no inline policy."
  }

  assert {
    condition = alltrue([
      for s in data.aws_iam_policy_document.llm[0].statement :
      s.actions == toset(["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"])
    ])
    error_message = "The task role may only invoke a model."
  }

  assert {
    condition = (
      [for s in data.aws_iam_policy_document.llm[0].statement : s.resources if s.sid == "InvokeTheProfile"][0]
      == toset(["arn:aws:bedrock:eu-north-1:000000000000:inference-profile/eu.anthropic.claude-haiku-5-5"])
    )
    error_message = "The profile statement must name the one EU inference profile of this account and region."
  }

  assert {
    condition = alltrue([
      for s in data.aws_iam_policy_document.llm[0].statement :
      s.resources == toset(["arn:aws:bedrock:*::foundation-model/anthropic.claude-haiku-5-5*"])
      && one(s.condition).variable == "bedrock:InferenceProfileArn"
      && one(s.condition).values == tolist(["arn:aws:bedrock:eu-north-1:000000000000:inference-profile/eu.anthropic.claude-haiku-5-5"])
      if s.sid == "InvokeTheModelThroughTheProfile"
    ])
    error_message = "The model behind the profile may be invoked only through that profile."
  }
}

run "refuses_a_profile_outside_the_eu" {
  command = plan

  variables {
    llm_model = "us.anthropic.claude-haiku-5-5"
  }

  expect_failures = [var.llm_model]
}
