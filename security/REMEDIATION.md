# Remediation roadmap

Version 1.0 (2026-12-27), proposed. The 40 findings of `FINDINGS.md` in the order to fix them. Nothing here has been built: the audit changed no application code, and each wave starts on the operator's go-ahead. Sizes: **S** up to a day, **M** a few days, **L** a week or more.

**Totals.** 4 high, 21 medium, 15 low. No finding lets an outsider read or change another person's stored data today.

## Wave 1: before the next election deployment

**Built on 2026-12-27, commits up to `11f3ddf80`, not merged and not deployed.** Left for the repository's owner: secret scanning with push protection, required status checks, private vulnerability reporting, the names in `CODEOWNERS`. Left for each deployment: a Terraform apply, which brings the CloudFront headers, the HTTPS-only API paths and the narrowed API schema; and one bank sign-in on the live identity provider to confirm PKCE. See the status lines in `FINDINGS.md`.

Small changes that remove the ways a contestant, a model or a stolen token could mislead voters or reach the pipeline.

| #   | Finding                                                       | Severity | Size   | Change                                                                                                                                                      |
| --- | ------------------------------------------------------------- | -------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | F-002 Contestant HTML on public profiles                      | High     | S      | Render contestants' text with the strict sanitizer profile or as plain text; a unit test with the four payloads                                             |
| 2   | F-027, F-036 AI text unreviewed and unlabelled                | High     | M      | Draft, review and publish step; label; plain-text rendering; data sent as delimited user content. Until built: the guide says to keep the `llm` feature off |
| 3   | F-001, F-018, F-009 Security headers, charset, HTTPS-only API | High     | S to M | CloudFront response headers policy; SvelteKit CSP with nonces; header test                                                                                  |
| 4   | F-037, F-040 Repository settings and `SECURITY.md`            | Medium   | S      | Secret scanning with push protection, required checks, CODEOWNERS, actions pinned by commit, CodeQL, private vulnerability reporting, `SECURITY.md`         |
| 5   | F-012 Bank sign-in checks                                     | Medium   | S      | Compare the nonce, name the algorithms, add PKCE                                                                                                            |
| 6   | F-014, F-006 Anonymous surface                                | Low      | S      | Revoke `anon` EXECUTE on administrative functions with a pgTAP list; drop `graphql_public`                                                                  |

## Wave 2: account and data protection

| #   | Finding                                            | Severity    | Size   | Change                                                                                                                                                                                                                                                    |
| --- | -------------------------------------------------- | ----------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7   | F-011 Second factor for administrators             | High        | M to L | Built: TOTP set-up and challenge in the Admin App; administrative grants count only at assurance level 2; a lost device is reset by an operator                                                                                                           |
| 8   | F-016, F-010 Sessions and password change          | Medium      | M      | F-010 built: the current password is asked and other sessions end on a change. F-016 open: time limits, sign out everywhere                                                                                                                               |
| 9   | F-005, F-003 Size and type limits                  | Medium      | M      | Built: byte limits on an entity's row for every writer; contestants upload only to a path the database issues per field, with its size limit and images only                                                                                              |
| 10  | F-024 Signed-in pages kept by the browser          | Medium      | S      | Built: `no-store` on the signed-in apps. `Clear-Site-Data` on sign-out was removed on 2026-12-30: Chrome stalled the sign-out on it. The voter's saved answers are planned separately (operator, 2026-12-27)                                              |
| 11  | F-031, F-032 Retention, erasure, identity codes    | Medium      | M to L | Built in part: `RETENTION.md`, a daily clean-up with periods a deployment sets, a contestant's own account deletion; open: the periods, an end-of-election action. F-032 built: only the birth date is read and stored, stored identity codes are deleted |
| 12  | F-026, F-038 Logging and cloud hardening           | Medium      | M      | Log inventory, log drain, security alarms; audit-logging module; non-root container, read-only filesystem, managed WAF rules                                                                                                                              |
| 13  | F-028, F-030, F-029 Model input, budget, inventory | Medium, Low | M      | Normalise, limit and screen input; moderation; token budget and call log; pinned model; evaluation set                                                                                                                                                    |
| 14  | F-017 Connected programs                           | Medium      | M      | Per-program rights by `client_id` in the database; removal effective at once                                                                                                                                                                              |

## Wave 3: documents, decisions and smaller hardening

| #   | Finding                                           | Severity    | Size   | Change                                                                                                                                                                                                     |
| --- | ------------------------------------------------- | ----------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 15  | F-033, F-034, F-035, F-022 Controller's documents | Medium, Low | M      | Publisher's privacy details in settings and wizard (settings, generated page sections and a wizard step built); guide page for the templates; AI provider named (built); youth preset; data classification |
| 16  | F-023 Analytics in `free` mode and research links | Medium      | S      | Built: no `trackingId` without consent, hourly times, research override. Basis of `free` mode: the deployer's                                                                                              |
| 17  | F-019 Keys                                        | Medium      | S      | Key table, rotation runbook, 3072-bit RSA, pinned key-wrap algorithm                                                                                                                                       |
| 18  | F-039 SOC 2 and ISO readiness                     | Medium      | L      | **Operator's decision** whether a report is wanted; owner named; evidence calendar                                                                                                                         |
| 19  | F-004, F-008, F-020 Accepted-by-design items      | Medium, Low | S      | Recorded as exceptions under `POLICY.md` § 8, accepted by the operator on 2026-12-28 together with F-007 (CSP for F-004, host mode for F-008)                                                              |
| 20  | F-013, F-015, F-007, F-021, F-025                 | Low         | S each | Code length and lifetimes, password word list, CORS allow-list, outbound host list and redirects, written time frames and SBOM                                                                             |

## Decisions that are the operator's

1. Who the security contact is (`POLICY.md` § 1.4); the policy takes effect when they adopt it.
2. Whether a lawyer reads `GDPR.md` and `AI-ACT.md`. The points marked **legal** there decide the AI Act class and three GDPR questions.
3. Whether the `llm` feature may be used in an election deployment before wave 1, item 2 is built.
4. Whether a SOC 2 or ISO 27001 report is wanted for the hosted service.
5. Which waves to build, and when.

## After the fixes

Each fix moves its register rows to `pass` at the fixing commit and closes the finding in `FINDINGS.md`. The policy's status column is updated in the same pull request (`POLICY.md` § 9.4). A full re-audit follows once a year and after any change to sign-in, access rules, tenancy or AI features (§ 9.3).
