# Phase 211: Operator checklist for PRIV-09

This is a planning record. It is not shipped. The code of Phase 211 makes the application collect only what the notices say. The items below are what the code cannot do. Each one is the operator's or the legal reviewer's.

PRIV-09 is ticked when sections 1 to 7 are done. Section 8 lists the questions for the reviewer, and the sign-off in section 7 covers the answers. Sections 9 and 10 are notes for later work, not conditions.

Each item says where it is done and what proves it.

## 1. PostHog

- [ ] **Execute PostHog's data processing agreement (DPA)** for the deployment's PostHog organisation (GDPR Art. 28).
  - **Where:** PostHog organisation settings, Legal / DPA (PostHog signs on request).
  - **Proof:** the signed DPA, filed with the DPIA (section 3).
- [ ] **Set the project's data retention to `ANALYTICS_RETENTION_DAYS`.** The prompts and the privacy pages state that number as the retention period, so PostHog must keep the events no longer.
  - **Where:** PostHog project settings, data retention, on every project an environment sends to (staging and production).
  - **Proof:** a screenshot or API read-back of the setting, next to the environment's `ANALYTICS_RETENTION_DAYS` value.
- [ ] **Confirm the EU cloud host.** `ANALYTICS_POSTHOG_HOST` is `https://eu.i.posthog.com` (the default when unset). The notice then names PostHog's EU cloud (`posthog-eu`). Another host makes the notice name an unspecified PostHog host (`posthog-other`).
  - **Where:** the task environment (`terraform.tfvars` of each AWS root) and the PostHog project.
  - **Proof:** the value in tfvars, and the privacy page on the deployed environment naming the EU cloud.

## 2. Deployments using the `log` provider

- [ ] **Set CloudWatch `log_retention_days` to `ANALYTICS_RETENTION_DAYS`.** With `ANALYTICS_PROVIDER=log`, the events are lines in the frontend's log group, which `infra/modules/frontend-service` (`service.tf`, variable `log_retention_days`) keeps for its retention. The example and staging roots set 90 days. The module accepts only the values CloudWatch Logs offers, so `ANALYTICS_RETENTION_DAYS` must be one of them.
  - **Where:** the AWS root's `terraform.tfvars`.
  - **Proof:** `aws logs describe-log-groups` shows `retentionInDays` equal to the environment's `ANALYTICS_RETENTION_DAYS`.

## 3. DPIA

- [ ] **Write the data protection impact assessment** for the voter's linked answers. The answers to the statements, linked within a visit, reveal political opinions. They are special-category data under Art. 9, collected on explicit consent (Art. 9(2)(a)) for one research purpose.
  - **Scope:** the survey link that carries the visit id (`onWithVisitId`), the per-browser scope of the choice, PostHog as processor, and the retention period.
  - **Where:** the controller's records.
  - **Proof:** the dated DPIA document. The legal reviewer has seen it.

## 4. Transfer record

- [ ] **Write the transfer record.**
  - **PostHog:** the EU cloud processes in Germany. PostHog is a US company, so its remote access is a transfer, covered by the 2021 SCCs in its DPA. The EU–US adequacy decision is under appeal (C-703/25 P, pending). Watch it.
  - **AWS:** AWS's data processing terms cover the ECS service, the ALB and CloudWatch.
  - **CloudFront:** requests, consented answers included, may terminate at edge locations outside the EU, among them the US and Israel. Israel has an adequacy decision. Document the US leg.
  - **Where:** the controller's record of processing (Art. 30).
  - **Proof:** the dated record names each recipient, country and transfer mechanism.

## 5. Access-log check

The code does not keep the visitor's address with a pageview or an event. Access logs could re-link them. Verified in the repository:

- the CloudFront distribution (`infra/modules/frontend-service/edge.tf`) has no `logging_config`;
- the ALB (`origin.tf`) has no `access_logs` block;
- the WAF rate rule on `/api/usage` (`waf.tf`) has `sampled_requests_enabled = false` and no logging configuration;
- the frontend server reads a client address only in `/api/diagnostics`, which `DEPLOYMENT_DIAGNOSTICS` gates and which returns the address in the response without logging it;
- `handleError` logs the error and status only.

- [ ] **Confirm the same on the hosted account.** No CloudFront standard or real-time logging, no ALB access logs and no WAF logging or sampled requests have been switched on outside Terraform.
  - **Where:** the AWS console or CLI of each environment's account (`aws cloudfront get-distribution-config`, `aws elbv2 describe-load-balancer-attributes`, `aws wafv2 get-logging-configuration`).
  - **Proof:** the read-backs, dated.
- [ ] **Confirm the ECS task logs.** They carry no client address for `/api/usage` or for page paths.
  - **Where:** CloudWatch Logs Insights over the frontend log group, after a short browse of the deployed site.
  - **Proof:** a query result with no address field and no per-request page-path line.

## 6. Environment values

- [ ] **Staging.** Plan 211-01 left the three notice variables empty in `infra/envs/staging/aws/terraform.tfvars`:
  - `ANALYTICS_RETENTION_DAYS = ""`
  - `ANALYTICS_CONTROLLER_NAME = ""`
  - `ANALYTICS_CONTROLLER_CONTACT = ""`

  Analytics on staging stays inactive until all three are set. The server starts and logs an error naming the variable, and it counts and collects nothing.
  - **Fill in:** the retention, the same number as the PostHog project's (section 1); the staging controller's name (at most 200 characters); and its contact (an email address or an `https` URL).
  - **Where:** the tfvars, through the gated deploy pipeline (Terraform is an operator-attended session).
  - **Proof:** the staging privacy page shows the controller, the contact and the retention, and the server log has no analytics notice error.
- [ ] **Downstream `deploy-nuortenvaalikone`.** Add the three variables at its next sync with upstream. Without them its analytics is inactive, with a logged error. Its retention must match its own PostHog project (or CloudWatch) retention.
  - **Proof:** the downstream tfvars and its privacy page.
- [ ] **Translation overrides.** Overrides of the retired keys are now inert, because the keys no longer exist:
  - `privacy.analytics.*`, `privacy.dataCollection.*`, `privacy.dataConsentIntro.*`, `privacy.dataConsentLabel.*`, `privacy.trackingOptOut.*`, `privacy.usageData.*`;
  - `common.privacy.*` and `dynamic.privacy.dataConsentIntro.*`.

  `privacy.notice.*` cannot be overridden at all. Remove such overrides from a deployment's stored translations to avoid confusion.
  - **Proof:** a query of the stored overrides shows none of these keys.

## 7. Legal sign-off

- [ ] **Sign off every `privacy.notice.*` text in fi, sv and en.** These are the prompts of the three apps, the three privacy pages, the opt-in label and the choice texts, in `apps/frontend/messages/<locale>/privacy.json`. The texts are assembled from the live configuration, so the reviewer should read them in the configurations that matter:
  - `gated` with `trackEvents` on;
  - `trackEvents` off;
  - `free`;
  - provider inactive;
  - voter app closed;
  - survey link with the visit id.

  The I18N-10 native review in Phase 206 waits for these strings. da, et, fr and lb follow the signed English text.
- [ ] **Sign off the legal bases the texts state:**
  - the voter's research events: explicit consent, Art. 6(1)(a) and 9(2)(a);
  - Contestant and Admin events: consent, Art. 6(1)(a), for improving the application;
  - the server's page-load count, and events in `free` mode: legitimate interests, Art. 6(1)(f), with Global Privacy Control honoured as an objection.
- [ ] **Sign off on keeping existing voter grants.** Grants given before this phase are kept, with no re-prompt (operator answer A1, on the ground that no real user had granted yet). The reviewer confirms that no production grant predates the new text.
  - **Proof:** the reviewer's dated written sign-off naming the commit or release of the texts.

## 8. Open questions for the reviewer

- [ ] **The Act on the Protection of Privacy in Working Life and the Admin App (Q5).** Administrators are few, identifiable and often employees. Can an employee's consent to usage events in the Admin App be valid, or does the Act's necessity requirement rule it out? If it does, the deployment turns off events for the Admin App or `trackEvents` as a whole. The code asks the Admin App's own unticked opt-in (operator choice).
- [ ] **The Finnish Data Protection Act's research exemption (Q7).** Does it apply to the voter research purpose, and does it change anything the notice must say?
- [ ] **`free` mode under Art. 5(3) of the ePrivacy Directive.** `free` mode sends events without asking. This phase did not change that mode's lawfulness, only its texts. Is it lawful for any deployment, and under which conditions?
- [ ] **CloudFront geo-restriction of viewers (Q9).** Should viewers outside the EU/EEA be restricted, or only the US edge leg documented? This decision was deferred.
- [ ] **`public.feedback` `user_agent` and `url`.** They are stored with no retention. This is outside this phase's scope; a retention or removal decision is needed.
- [ ] **Consent per browser, not per account (A8).** The choice is stored in the browser and applies to one app in that browser. On a shared computer the next user inherits it. The texts say so (`privacy.notice.scope.perBrowser`). Is that enough?
- [ ] **Residual addresses.**
  - **Feedback limit:** the rows of `private.feedback_rate_limits` whose five-minute window has passed are deleted by the next feedback insert, from anyone, and by the `pg_cron` job `purge-expired-feedback-rate-limits` every five minutes (migration `00007`). An address is kept at most about ten minutes after the start of its last window. Check on the hosted project that the job exists and runs: `SELECT jobname, schedule, active FROM cron.job;` and `SELECT status, end_time FROM cron.job_run_details ORDER BY end_time DESC LIMIT 3;`.
  - **Account-access limit:** the same residue exists in the caller rows of `private.access_throttle` (`account-access`, behind Cloudflare).

  Is the scheduled purge of the feedback limit enough, and is an expiry triggered by the next request enough for the account-access limit, or does it need a scheduled purge too?
- [ ] **The Digital Omnibus.** It is not law. Revisit the pageview count and the cookie rules if it passes.

## 9. Dashboards

- [ ] **Brief whoever reads the analytics.**
  - Pageviews now come from the server. They are page loads (document requests), not in-app views. They are released once an hour, stamped with the hour's start.
  - They drop compared with the old client count: in-app navigations, prefetches, GPC browsers and closed voter apps are not counted.
  - Content blockers no longer reduce them.
  - Per-view data with a duration (the `view` event) exists only for visitors who consented in that app.

## 10. Hand-off to Phases 198 and 204

- [ ] **(a) Merge order.** Whoever merges Phase 198 or Phase 204 resolves `apps/frontend/src/hooks.server.ts` by keeping `serverPageviewHandle` the last element of `sequence(...)`. A handle after it could change the response it counts. The contract and the pre-check result are in `211-04-SUMMARY.md`.
- [ ] **(b) Phase 204 (client error reporting).**
  - Phase 204 must write down its consent position (its success criterion 3).
  - Once it does, its client error records must appear on the three privacy pages. Add the record and its legal basis to the notice model (`buildPrivacySections` and `NOTICE_KEYS`, in all seven locales), in Phase 204 or a follow-up.
  - The legal reviewer signs that text off with the rest (section 7).
  - Until then the privacy pages do not mention client error records, which is accurate only while Phase 204 has not shipped.

## Behaviour note for the reviewer and the operator

The Admin App's prompt is queued when the protected Admin layout mounts. On an administrator's first protected page it can therefore open over a gate view, such as the set-password view. The gate stays under the prompt and is answered after the choice. This was accepted in 211-12: the prompt asks once, and dismissing it is a decline.
