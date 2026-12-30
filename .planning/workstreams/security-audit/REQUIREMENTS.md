# Requirements: v2.26 Security Audit and Policy

**Defined:** 2026-12-27
**Workstream:** `security-audit` (branch `claude/project-thread-coim79`)
**Base:** `claude/project-thread-c82y0e` at `6be8b3771`, the tip of the closed PR #1012. Its tree is identical to the top of the review stack #1013 to #1017 (`ship/v2.25-05-planning` at `dd90e5f1a`), so the audit reads v2.25 as it is under review.
**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Goal:** every requirement of the standards below has a recorded verdict against this codebase, with evidence, and a running policy keeps the codebase and its deployments in line with them from here on.

**Operator rulings, 2026-12-27:**

- **R1 The standards:** OWASP ASVS Level 2, OWASP AISVS Level 2 (the operator wrote "AISCS"; read as the AI Security Verification Standard, which is the only standard of that shape with levels), the GDPR and the EU AI Act, each in its latest stable version. Other standards that fit the case, SOC 2 included, are added.
- **R2 A running policy:** written alongside the audit, not after it.
- **R3 Scope:** this repository first. The private downstream `vaa-saas` is audited after it, as a later phase of the same milestone; its findings stay in that repository.

**Defaults of the plan, which stand unless the operator overrules them:**

- **A1** The audit changes no application code. A finding is recorded with a severity and a proposed fix; fixes are planned in Phase 319 and built only on the operator's go-ahead, except that a finding that exposes data or lets one user act as another is reported to the operator the moment it is confirmed.
- **A2** A verdict is one of `pass`, `fail`, `partial`, `not applicable` and `deployment`: the last marks a requirement only a deployment's operator can meet (hosting, contracts, organisation), which the policy then assigns.
- **A3** Every verdict but `not applicable` names its evidence: a file and line, a test, a configuration value or a command and its output. A verdict without evidence is not a verdict.
- **A4** ASVS Level 2 means its Level 1 and Level 2 requirements, 253 of the 345 in version 5.0.0. AISVS Level 2 likewise.
- **A5** The legal parts (GDPR, AI Act, CRA) are an engineer's gap analysis against the texts and the regulators' guidance. They are not legal advice, and each open legal question is listed for a lawyer or the data protection officer.
- **A6** The durable results live in `security/` in the repository: the standards register, the policy and the per-requirement registers. The planning record lives here.

## Requirements

### Scope and standards (STD)

- [ ] **STD-01**: A register names every standard in scope with its exact version, its release date, where its text was read, why it applies, and the date and trigger of its next re-check.
- [ ] **STD-02**: A system description states what is audited: the applications, the Edge Functions, the database, the infrastructure code, the build and release pipeline, and the trust boundaries between them.
- [ ] **STD-03**: An inventory lists every category of personal data the system holds or passes on, where, for whom, for how long, and to which third parties.
- [ ] **STD-04**: An inventory lists every use of an AI model: the feature, the provider, the data sent, who sees the output, and whether a person reviews it.

### OWASP ASVS 5.0.0 Level 2 (ASVS)

- [ ] **ASVS-01**: Chapters V1 to V5 (encoding and sanitization, validation and business logic, web frontend, API and web service, file handling): a verdict for each of 76 requirements.
- [ ] **ASVS-02**: Chapters V6 to V10 (authentication, session management, authorization, self-contained tokens, OAuth and OIDC): a verdict for each of 96 requirements.
- [ ] **ASVS-03**: Chapters V11 to V17 (cryptography, secure communication, configuration, data protection, secure coding and architecture, logging and error handling, WebRTC): a verdict for each of 81 requirements.
- [ ] **ASVS-04**: The row-level security of every table and the authority of every database function are checked against the roles that can reach them, beyond what a single ASVS line asks.

### OWASP AISVS 1.01 Level 2 (AISVS)

- [ ] **AISVS-01**: A verdict for each Level 1 and Level 2 requirement of chapters C1 to C12, for every AI use of STD-04.
- [ ] **AISVS-02**: The seams for a downstream MCP server (v2.25 Phase 303) are checked against chapter C10 as far as upstream code decides the outcome.
- [ ] **AISVS-03**: Appendix C (AI-assisted coding) is checked against how this repository is developed.

### GDPR (GDPR)

- [ ] **GDPR-01**: For each processing of STD-03: its purpose, lawful basis, controller and processor, with the Article 9 condition where political opinions are processed.
- [ ] **GDPR-02**: Data subject rights (access, rectification, erasure, restriction, portability, objection): what the software lets a controller do, and what is missing.
- [ ] **GDPR-03**: Data protection by design and by default, retention and deletion, and security of processing (Articles 5, 25 and 32) against the code.
- [ ] **GDPR-04**: Third-country transfers and processors: every sub-processor a deployment uses, and what the software sends to each.
- [ ] **GDPR-05**: Storage on the voter's device and analytics against the ePrivacy rules and consent.
- [ ] **GDPR-06**: Whether a data protection impact assessment is required, and a template of one a deployment can complete.
- [ ] **GDPR-07**: Breach detection and the 72-hour notification: what the logs make possible.

### EU AI Act (AIA)

- [ ] **AIA-01**: A classification of each AI use of STD-04, and of the matching algorithm itself, with reasons: whether it is an AI system at all, prohibited, high-risk under Annex III point 8(b), subject to the transparency duties of Article 50, or none.
- [ ] **AIA-02**: For each class that applies: the obligations, on whom they fall (provider or deployer), the date they apply from, and the gap.
- [ ] **AIA-03**: AI literacy (Article 4) and the general-purpose model terms the project relies on.

### Other standards (OTH)

- [ ] **OTH-01**: SOC 2 Trust Services Criteria (security, availability, confidentiality, privacy; processing integrity where matching results are concerned): a mapping of each criterion to a control that exists, or a gap.
- [ ] **OTH-02**: ISO/IEC 27001:2022 Annex A, mapped through the same controls.
- [ ] **OTH-03**: The Cyber Resilience Act: the project's role (open-source software steward, manufacturer, or outside), and what follows.
- [ ] **OTH-04**: Software supply chain: OpenSSF Scorecard and SLSA build levels for the release and deploy pipelines.
- [ ] **OTH-05**: OWASP Top 10:2025, OWASP API Security Top 10 and the OWASP Top 10 for LLM Applications as cross-checks: no category without a covering requirement.
- [ ] **OTH-06**: The infrastructure code against the CIS AWS Foundations Benchmark and Supabase's production checklist.
- [ ] **OTH-07**: Rules particular to elections: Regulation (EU) 2024/900 on political advertising, the Digital Services Act's election guidance and the Finnish Data Protection Act, each with a reasoned in-or-out.

### The running policy (POL)

- [ ] **POL-01**: A policy in the repository states the rules that keep the codebase compliant: what every change must meet, what every release must meet, and what every deployment must meet.
- [ ] **POL-02**: Every rule names its source requirement, how it is checked (a gate in CI, a review step, a scheduled check) and who owns it.
- [ ] **POL-03**: The policy states how a new version of a standard is taken up, how an exception is granted and when it expires, and how a vulnerability report and an incident are handled.
- [ ] **POL-04**: The rules a machine can check are listed as gates, each marked as existing or to be built.
- [ ] **POL-05**: The review checklist (`.agents/code-review-checklist.md`) and the project skills point to the policy, so that agents and reviewers meet it without looking for it.

### Close (FIX)

- [ ] **FIX-01**: One list of findings ordered by severity, each with the requirements it fails, the proposed fix and its size.
- [ ] **FIX-02**: A remediation roadmap the operator can approve item by item.
- [ ] **FIX-03**: The downstream `vaa-saas` additions audited against the same standards, recorded in that repository.
