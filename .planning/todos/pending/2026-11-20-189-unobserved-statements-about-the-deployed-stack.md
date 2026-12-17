---
created: 2026-11-21T07:45:01.000Z
title: Unobserved statements about the deployed stack (189)
area: deployment / operations
severity: minor
source: Phase 189 (C-01)
owner: the operator of any hosted deployment
files:
  - infra/bootstrap/README.md
  - infra/envs/staging/aws/README.md
  - infra/envs/staging/dns-mail/README.md
tags: [supabase, infra, improvement]
keywords: [observations, aws-budgets, ses, forecast-alert, runbooks]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "infra"
  app: "none"
  type: "docs"
  type2: "test"
  size: M
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "nothing relies on them; low priority verification"
---

## Problem

Phase 189 swept the staging runbooks of every statement about a deployed system that had not been seen (C-01). A statement that a read-only check or an existing record settled became a dated Observations row. The ones below were settled by nothing on record, so they left the runbooks rather than stand there as if they were facts; the dispositions are in `.planning/workstreams/deployment/phases/189-documentation-and-closure/evidence/189-15-c01-bootstrap-aws.md` and `189-16-c01-mail-supabase-modules.md` beside it. Each stays open here with the check that would settle it. Nothing in the runbooks or the guide relies on any of them.

## Statements

- **A forecast alert fires.** Was in `infra/bootstrap/README.md`, § "Not yet observed" (checked by a later stage). AWS documents that a forecast alert needs about five weeks of usage data. Check: on an account with more than five weeks of usage, read the budget's forecast alert state in the AWS Budgets console (or `aws budgets describe-notifications-for-budget` and the console's history) once the forecast passes 100 percent of the limit.
- **For an SES account still in the sandbox: the production-access request is accepted as filed, and how Support answers it.** Was in `infra/envs/staging/dns-mail/README.md`, § "Not yet observed" (checked by Step 8, item 2, and the mail Support sends afterwards). Not applicable to staging: the 2026-10-22 row (Step 8, item 2) records production access already enabled in `eu-north-1`, so no request was filed. A fork whose account is in the sandbox meets it first. Check: on such an account, file the request of Step 8, item 2, record `answer_request_filed_utc=`, then the time and content of Support's answer and `s2_production=` read again by the `get-account` of the same item.
- **For an SES account still in the sandbox: `create-email-identity` for a single address sends a verification mail with a link to that address.** Was in `infra/envs/staging/dns-mail/README.md`, § "Not yet observed" (checked by Step 9, item 3). Not applicable to staging, for the same reason: no mailbox was verified for the sandbox. Check: on a sandbox account, run Step 9, item 3 for your own address and record `s3_mailbox_exit=`, whether the mail with the link arrives, and the identity's status from `aws sesv2 get-email-identity` after the link is followed.

## Observed and closed here (phase 190.1.1, D-D2)

- **The budget's actual alert reaches the operator's mailbox.** Observed 2026-12-02 on a temporary budget with `openvaa-monthly`'s actual alert and subscriber: the alert read `ALARM` and the operator received the mail at 10:19Z, within 48 seconds of the budget's creation. Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-23-observations.md`; runbook row of 2026-12-02 in `infra/bootstrap/README.md` § Observations.
- **The password sign-in's timing difference over a network.** Measured 2026-12-02 on staging from a workstation, nine interleaved sign-ins a case, all `400 invalid_credentials`: a wrong password and an account with no password overlap, an address with no account stays faster than both. Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-23-observations.md`; the figures are on `developers-guide/backend/authentication`, § Known residuals.
- **An account holds one OIDC provider per URL.** Settled by AWS's IAM documentation, read 2026-12-02 ("each IAM OIDC identity provider must use a unique URL"; `CreateOpenIDConnectProvider` answers 409 `EntityAlreadyExists`), and the account's count of GitHub token-host providers read once (1). Nothing was created. Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-23-observations.md`.
