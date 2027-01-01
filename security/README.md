# Security and compliance

The audit of this repository against its security, privacy and AI standards, and the running policy that keeps it in line with them.

| File                                         | What it holds                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `POLICY.md`                                  | The rules for every change, release and deployment, each with its source, its check and its current status                     |
| `STANDARDS.md`                               | Which standards apply, in which version, and when each is re-checked                                                           |
| `SYSTEM.md`                                  | What the system is: components, trust boundaries, personal data, AI use                                                        |
| `FINDINGS.md`                                | Every finding, open or closed, with what it is, why it matters and how to fix it                                               |
| `KEYS.md`                                    | The keys and secrets of a deployment: purpose, form, store, interval and how each is changed                                   |
| `RETENTION.md`                               | How long each store of personal data is kept, what removes it, and the periods a deployment sets                               |
| `LOGGING.md`                                 | What a deployment logs, where and for how long, the security events the server records and what watches them                   |
| `REMEDIATION.md`                             | The order to fix the findings, and the decisions that are the operator's                                                       |
| `registers/`                                 | One row per requirement of OWASP ASVS 5.0.0 Level 2 and OWASP AISVS 1.01 Level 2, with verdict, evidence and the commit judged |
| `GDPR.md`, `AI-ACT.md`, `OTHER-STANDARDS.md` | The gap analyses for the GDPR, the EU AI Act, and SOC 2, ISO 27001, supply chain, the Cyber Resilience Act and the AWS set-up  |
| `templates/`                                 | Record of processing and impact assessment templates for a deployment's controller                                             |
| `audit-baseline.json`                        | Dependency advisories accepted by the audit gate                                                                               |

The legal parts are an engineer's gap analysis, not legal advice.
