# Other standards: SOC 2, ISO 27001, supply chain, Cyber Resilience Act, AWS, elections

Version 0.1 (2026-12-27), judged at `6be8b3771`. SOC 2 and ISO 27001 certify an organisation, not a codebase, so this page says what the code and its pipelines already give an auditor, and what only the organisation (the OpenVAA association, or a deployer) can supply. Finding numbers refer to `FINDINGS.md`.

## SOC 2 (Trust Services Criteria 2017, 2022 points of focus)

| Criteria | Subject | From the code and pipelines | Missing | Who |
| --- | --- | --- | --- | --- |
| CC1 | Control environment | Contribution guide, code review checklist | Named security owner, roles, code of conduct for staff with production access | Organisation |
| CC2 | Communication | Developer and deployment guides; `security/` | Security contact and disclosure page (F-040); customer-facing security description | Organisation |
| CC3 | Risk assessment | `security/FINDINGS.md`, this audit | A risk register that is owned, dated and reviewed; fraud and vendor risk | Organisation |
| CC4 | Monitoring of controls | CI gates (lint, unit, pgTAP, E2E), the asserts in `lint:check` | A calendar of control checks; evidence kept per period (`POLICY.md` § 10 starts it) | Both |
| CC5 | Control activities | `security/POLICY.md` | Adoption: an owner signs it and exceptions are recorded | Organisation |
| CC6 | Logical access | Row-level security with 5,653 passing tests, grants, invitation flow, least-privilege deploy roles through OIDC, secrets in SSM | MFA (F-011), session limits (F-016), access reviews of AWS, Supabase, GitHub and npm, leaver process | Both |
| CC7 | Operations, detection, incidents | Health check, availability alarms, structured logs | Security event logging and alerting (F-026), vulnerability scanning in CI (F-025, F-037), incident procedure tested (`POLICY.md` § 7) | Both |
| CC8 | Change management | Pull requests with one required review, gated deploy pipeline with environment approval, immutable image tags, migrations in order | Required status checks and rules that bind administrators too (F-037); evidence that each production change was reviewed | Both |
| CC9 | Risk mitigation, vendors | Processors listed in `SYSTEM.md` | Vendor reviews (Supabase, AWS, PostHog, OpenAI, Idura), their reports on file, business continuity plan | Organisation |
| A1 | Availability | Autoscaling service behind CloudFront, load test and restore rehearsal in the hosted service's records | Stated targets, backup policy and a restore test on a schedule; size limits (F-005) | Both |
| C1 | Confidentiality | Private schema, column grants, TLS, secrets handling | Data classification and retention (F-022, F-031), key management (F-019) | Both |
| PI1 | Processing integrity | Matching is deterministic and unit-tested; imports are validated | Integrity of published content against contestants and AI (F-002, F-027) | Code |
| P1 to P8 | Privacy | See `GDPR.md` | F-023, F-031 to F-035 | Both |

**Readiness in one line:** the technical base would stand up well in a SOC 2 audit once the high and medium findings are fixed; the organisational half (owner, risk register, access reviews, vendor files, incident drills, evidence over a period of at least three months for a Type II report) does not exist yet. A report makes sense for the hosted service, not for the open source project. F-039.

## ISO/IEC 27001:2022 (Annex A)

The same gaps, by Annex A theme. An ISO certificate additionally needs the management system itself (clauses 4 to 10): scope, risk method, statement of applicability, internal audit, management review.

| Theme | Covered by the code | Gap |
| --- | --- | --- |
| A.5 Organisational (37 controls) | Policies drafted (`POLICY.md`), supplier list, privacy analysis | Ownership, asset inventory, supplier agreements, incident management in practice, legal register, threat intelligence (A.5.7), cloud services policy (A.5.23) |
| A.6 People (8) | None | Screening, terms, awareness training, remote working, reporting channel |
| A.7 Physical (14) | Inherited from AWS and Supabase | Their certificates on file |
| A.8 Technological (34) | Access control, cryptography in transit, secure development (review checklist, tests, CI), separation of environments, change control, redundancy | MFA (A.8.5), logging and monitoring (A.8.15, A.8.16; F-026), vulnerability management (A.8.8; F-025), configuration hardening (A.8.9; F-001, F-038), data deletion and masking (A.8.10, A.8.11; F-031, F-032), secure coding items in F-002 to F-005, key management (A.8.24; F-019) |

## Supply chain: OpenSSF Scorecard and SLSA

Scorecard was not run (it needs the public API); the estimate below is from the repository and its settings read on 2026-12-27.

| Check | State |
| --- | --- |
| Branch protection | Partly: one review, linear history, no force push; no required status checks, administrators exempt, code-owner review required but no CODEOWNERS file exists |
| Code review | Yes in practice |
| Pinned dependencies | Partly: 30 action uses pinned by commit, 41 by tag (`actions/*`, `supabase/setup-cli`, `trufflesecurity/trufflehog`, `changesets/action`); the container base image is pinned by digest; `yarn.lock` with `--immutable` |
| Token permissions | Good: `permissions: {}` at the top of the deploy workflows, raised per job |
| Dangerous workflow patterns | None seen |
| Dependency update tool | Dependabot, security updates only |
| Vulnerabilities | 10 moderate advisories open, none high |
| SAST | None (no CodeQL) |
| Secret scanning | TruffleHog in CI; GitHub's own secret scanning and push protection are **off**, though free for a public repository |
| Security policy | **Missing** (`SECURITY.md`) |
| Signed releases, provenance | npm packages are published with provenance; the container image has provenance and SBOM turned off; commits are not required to be signed |
| Fuzzing, CII best practices badge | None |

**SLSA build track:** the deploy pipeline is scripted, runs on hosted runners and builds from an exported commit, which meets Build L1 and most of L2; without signed provenance for the image it does not reach L2 formally. F-037.

## Cyber Resilience Act (Regulation (EU) 2024/2847)

- **Role. Legal.** The open source project, published by an association and not sold, most likely makes the association an _open-source software steward_ (Article 24) if it systematically supports the software's development for commercial use by others. The hosted service is a service, not a product placed on the market, but the software it runs is the same; if the association ever supplies the software itself against payment, it becomes a _manufacturer_ with the full duties.
- **A steward's duties:** a documented cybersecurity policy that fosters secure development and the handling and disclosure of vulnerabilities; cooperation with market surveillance authorities; and reporting of actively exploited vulnerabilities and severe incidents it becomes aware of, to the extent it is involved in the development. Stewards cannot be fined.
- **Dates:** reporting duties from 2026-09-11; the remaining duties from 2027-12-11.
- **State:** `security/POLICY.md` is the start of the required policy. No disclosure channel, no `SECURITY.md`, no named contact, no procedure for the 24-hour early warning and 72-hour notification. F-040.

## AWS reference deployment (CIS AWS Foundations Benchmark, read against `infra/`)

Only what Terraform in this repository creates could be judged; account-level settings (root MFA, IAM password policy, CloudTrail, Config, GuardDuty, Security Hub) are the deployer's and are not created by the code.

| Area | State |
| --- | --- |
| Identity | Deploys use GitHub OIDC roles, no stored AWS keys; one IAM user with a long-lived key exists for SES SMTP (`mail-ses/smtp.tf`), which SES requires |
| Logging | Application log group with set retention; **no** CloudTrail, VPC flow logs, load balancer or CloudFront access logs, or WAF logging in the code |
| Networking | Tasks accept traffic only from the load balancer; they have public addresses (`assign_public_ip = true`) and open egress on 443 (F-021); the load balancer accepts only CloudFront with the origin secret |
| Storage | State bucket encrypted; image registry immutable with scan on push |
| Compute | The container image sets no `USER` (runs as root) and the task has a writable root filesystem; load balancer deletion protection is off |
| Edge | TLS 1.2 minimum; WAF holds one rate rule only; no managed rule groups; no response headers policy (F-001) |

F-038.

## Elections-specific material (decided in this phase)

- **Council of Europe / Venice Commission** (Code of Good Practice in Electoral Matters; guidance on digital technologies and elections): not binding on a voter advice application. Adopted as policy principles: equal treatment of contestants, transparency of method, no hidden weighting. The matching method is public and deterministic, which meets them; F-002 and F-027 are the ways a contestant could gain unequal prominence.
- **Regulation (EU) 2024/900 on political advertising:** applies to paid or campaign messages. A neutral voter advice application is not political advertising; a deployment paid for by a party, or one that shows sponsored placement, would be. Recorded as a deployer's check in the policy.
- **Digital Services Act:** binds platforms; not applicable. **NIS2:** the association is outside its sectors and size limits. Both out of scope, to be re-read if the hosted service grows.
- **Accessibility (WCAG 2.1 AA, EN 301 549):** already a project rule with its own gate; not re-audited here.
