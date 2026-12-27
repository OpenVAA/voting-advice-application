# Security and compliance policy

**Version 0.1, 2026-12-27.** A running policy: it is amended in the same pull request as the change that makes an amendment necessary, and reviewed in full at the start of each milestone. The standards and their versions are in `STANDARDS.md`; what the system is, in `SYSTEM.md`; the verdict on each requirement, in `registers/`; the open findings, in `FINDINGS.md`.

**How to read a rule.** Each rule has a number, its source in a standard, and how it is checked. The check is one of: **gate** (a command in CI that fails the build; the command is named), **review** (a line of `.agents/code-review-checklist.md` a reviewer answers), **scheduled** (done on a date), or **deployment** (the operator of a deployment does it; this repository can only document it). A status says whether the audit has confirmed that the codebase meets the rule: **verified**, **gap** (with the finding's number) or **unaudited**. Until the audit phase that covers a rule is done, its status is unaudited, which is not a claim either way.

## 1. Scope and roles

- **1.1** The policy binds this repository: the applications, Edge Functions, database, infrastructure code, pipelines and published packages. A downstream repository adopts it and adds its own.
- **1.2 Maintainers** (the OpenVAA core team) own the rules checked by gate, review or schedule.
- **1.3 A deployment's operator** owns the rules marked deployment. Under the GDPR the publisher of a VAA is normally the controller, and whoever hosts it for them a processor; under the AI Act the same parties are the deployer and, where the software's AI features are concerned, the association is the provider. Phases 315 and 316 confirm these roles.
- **1.4** One maintainer is named the **security contact**, and one person per deployment the **data protection contact**. _Open: both are to be named by the operator._

## 2. Every change

| #    | Rule                                                                                                                                                                                                                 | Source                                          | Check                                                                                                                | Status                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| 2.1  | Every table has row-level security enabled, and every policy and `security definer` function is scoped to the caller's project and role. A new table, policy or function comes with a pgTAP test of who is refused.  | ASVS V8; GDPR Art. 25, 32                       | gate: `yarn db:lint:sql`, pgTAP, `assert:project-scoped-queries`, `assert:grant-permission-enum`; review             | unaudited (Phase 312)       |
| 2.2  | Authorization is decided on the server or in the database, never by what the browser hides.                                                                                                                          | ASVS V8.3                                       | review                                                                                                               | unaudited (312)             |
| 2.3  | Input that crosses a trust boundary is validated against a schema on the trusted side, and output is encoded for its context. No `{@html}` of content a user can write without sanitization.                         | ASVS V1, V2                                     | review; gate to be built (a scan for raw HTML sinks)                                                                 | unaudited (311)             |
| 2.4  | No secret, key or personal data in the repository, in a log line, in an analytics event or in a URL.                                                                                                                 | ASVS V13.3, V14.2, V16.2; GDPR Art. 5(1)(c), 32 | gate: `secret-scan` (trufflehog); `assert:test-keys-scope`; review                                                   | unaudited (313)             |
| 2.5  | A new environment variable is declared, paired and documented, and a secret is never `PUBLIC_`.                                                                                                                      | ASVS V13                                        | gate: `assert:env-pair-registry`, `assert:env-names-current`, `assert:edge-function-env`, `assert:edge-env-defaults` | unaudited (313)             |
| 2.6  | Sessions live in cookies set by the server with `HttpOnly`, `Secure` and `SameSite`; no session reaches a universal `load`.                                                                                          | ASVS V7, V3.3                                   | gate: `assert:cookie-names`, `assert:no-session-in-loads`                                                            | unaudited (312)             |
| 2.7  | A new dependency is declared where it is used, pinned by the lockfile, and has no advisory at high severity or above. An accepted advisory is a reviewed row in `security/audit-baseline.json` with a re-check date. | ASVS V15.2; SOC 2 CC7.1; CRA Annex I            | gate: `yarn audit:deps`, `assert:declared-imports`, `yarn dedupe --check`                                            | unaudited (313, 317)        |
| 2.8  | A new category of personal data, a new recipient of it, or a new purpose is entered in `SYSTEM.md` in the same pull request, with its retention and its lawful basis.                                                | GDPR Art. 5, 30                                 | review                                                                                                               | gate to be considered (319) |
| 2.9  | Personal data is collected only when a named feature needs it, kept no longer than that feature needs it, and deletable.                                                                                             | GDPR Art. 5(1)(c), (e), 17, 25                  | review                                                                                                               | unaudited (315)             |
| 2.10 | A voter's answers do not leave the voter's device unless the voter has been told and has agreed, and never together with anything that identifies the voter.                                                         | GDPR Art. 9, 25; ePrivacy Art. 5(3)             | review; gate to be built (the analytics event schema holds no answer values)                                         | unaudited (315)             |
| 2.11 | A security-relevant event (sign-in, failed sign-in, a change of access, an administrator's act on another person's data) is logged with who, what and when, and without secrets or needless personal data.           | ASVS V16; SOC 2 CC7.2                           | review                                                                                                               | unaudited (313)             |
| 2.12 | An error shown to a user reveals nothing about the system's inside.                                                                                                                                                  | ASVS V16.5                                      | review                                                                                                               | unaudited (313)             |
| 2.13 | Database changes are appended migrations; applied migrations are never edited.                                                                                                                                       | SOC 2 CC8.1                                     | gate: `assert:migrations-frozen`, `check:schema-equivalence`                                                         | unaudited (317)             |
| 2.14 | Every change is reviewed by a person other than its author before it reaches `main`, and code written by an AI agent is reviewed as any other.                                                                       | SOC 2 CC8.1; AISVS Appendix C                   | deployment of the repository's settings (branch protection)                                                          | unaudited (317)             |

## 3. AI features

| #   | Rule                                                                                                                                                                                                                                                                                          | Source                           | Check                                     | Status               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------- | -------------------- |
| 3.1 | Every use of an AI model is in the inventory of `SYSTEM.md` before it merges: provider, model, data sent, who sees the output.                                                                                                                                                                | AISVS C3; AI Act Art. 4, 50      | review                                    | unaudited (314)      |
| 3.2 | No voter's personal data and no special-category data of a voter is sent to a model. What is sent about candidates is what they have published.                                                                                                                                               | GDPR Art. 9; AISVS C1, C2        | review                                    | unaudited (314, 315) |
| 3.3 | Model output is untrusted input: validated against a schema, encoded when shown, never executed, and never given authority the calling user lacks.                                                                                                                                            | AISVS C7, C9; OWASP LLM05        | review                                    | unaudited (314)      |
| 3.4 | Text a model wrote is shown to voters only after an administrator has reviewed it, and is marked as AI-generated where the AI Act requires.                                                                                                                                                   | AI Act Art. 50; AISVS C7         | review                                    | unaudited (314, 316) |
| 3.5 | The matching algorithm stays deterministic, documented and reproducible: the same answers give the same result, and the method is public. A change that would make it learn from data, or rank by anything but the voter's own answers, needs a new AI Act classification before it is built. | AI Act Art. 3(1), Annex III 8(b) | review; unit tests of `packages/matching` | unaudited (316)      |
| 3.6 | Models and prompts are versioned in the repository; a model change is a reviewed change.                                                                                                                                                                                                      | AISVS C3, C6                     | review                                    | unaudited (314)      |
| 3.7 | A tool or endpoint offered to an external AI client acts with the signed-in user's own authority and scope, is off by default, and is consented to per client.                                                                                                                                | AISVS C9, C10                    | review; tests                             | unaudited (314)      |

## 4. Every release

- **4.1** The build is green on every gate above; no gate is skipped or weakened to release. _(SOC 2 CC8.1)_
- **4.2** Published packages are built in CI from a tagged commit. _Provenance attestation (SLSA) is assessed in Phase 317._
- **4.3** The release notes name any change to what personal data is processed, and any fix of a security finding. _(GDPR Art. 30; CRA)_

## 5. Every deployment

| #    | Rule                                                                                                                                                                                                         | Source                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| 5.1  | The controller has a record of processing, a privacy notice in every language the VAA is offered in, and, where required, a data protection impact assessment. Templates: `security/templates/` (Phase 315). | GDPR Art. 13, 14, 30, 35        |
| 5.2  | There is a data processing agreement with each processor a deployment uses: the host, Supabase, AWS (SES), the identity provider, and the analytics and language-model providers where they are switched on. | GDPR Art. 28, 44 to 49          |
| 5.3  | Data stays in the EU or EEA unless a transfer mechanism is recorded.                                                                                                                                         | GDPR Ch. V                      |
| 5.4  | Hosted settings are written only by the Terraform module from `hosted-settings.json`, never by hand.                                                                                                         | ASVS V13; SOC 2 CC6, CC8        |
| 5.5  | Secrets are held in the platform's secret store, unique per environment, and rotated on a schedule and whenever someone with access leaves.                                                                  | ASVS V13.3; SOC 2 CC6.1         |
| 5.6  | Administrator accounts are personal, use multi-factor authentication where the platform offers it, and are removed when no longer needed; access is reviewed before each election.                           | ASVS V6; SOC 2 CC6.2, CC6.3     |
| 5.7  | Backups exist, are encrypted, and a restore has been rehearsed.                                                                                                                                              | SOC 2 A1.2; GDPR Art. 32(1)(c)  |
| 5.8  | After the election, personal data is deleted or anonymised on a stated date.                                                                                                                                 | GDPR Art. 5(1)(e)               |
| 5.9  | Analytics is off unless the controller has decided on it, and then in the consent mode the law of the place requires.                                                                                        | ePrivacy Art. 5(3); GDPR Art. 6 |
| 5.10 | If AI-written text is published to voters, the deployer has reviewed it and keeps a record of the review.                                                                                                    | AI Act Art. 26, 50              |

## 6. Vulnerabilities

- **6.1** A vulnerability is reported privately to the security contact. _Gap: the repository has no `SECURITY.md`; adding one, with the address and the response times below, is proposed in Phase 319._ _(CRA Art. 24; ASVS V15.1; SOC 2 CC7.3)_
- **6.2** A report is acknowledged within 3 working days. Fixes are released within 7 days for critical severity, 30 for high and 90 for the rest, counted from confirmation.
- **6.3** A fixed vulnerability is published as an advisory with the versions affected.
- **6.4** Dependency advisories are read by the gate on every build and by Dependabot.

## 7. Incidents

- **7.1** An incident is anything that may have exposed, altered or lost personal data, or let someone act beyond their authority.
- **7.2** Whoever notices one tells the security contact at once. The contact records the time, and that clock is the one the law counts from.
- **7.3** A personal data breach is notified by the controller to the supervisory authority within 72 hours of becoming aware, and to the data subjects when the risk is high. A processor notifies its controller without undue delay. _(GDPR Art. 33, 34)_
- **7.4** Every incident ends with a written review: cause, effect, fix, and the rule or gate that would have prevented it.
- **7.5** During an election period, the security contact or a deputy is reachable every day.

## 8. Exceptions

- **8.1** A rule may be set aside only by a written exception in `FINDINGS.md`: the rule, the reason, the compensating control, who accepted the risk, and an expiry date no more than six months away.
- **8.2** An expired exception is a finding of the severity it was first given.

## 9. Keeping the standards current

- **9.1** At the start of each milestone, and at the latest quarterly, `STANDARDS.md` is checked against each standard's source. A new stable version is recorded with the date it was noticed.
- **9.2** A new version is taken up within one milestone: its changed requirements are diffed against the register, each changed requirement is re-judged, and the register's version moves only when that is done.
- **9.3** A full re-audit is made once a year, and after any change to authentication, authorization, the tenancy model or the AI features.
- **9.4** The registers record, for each verdict, the commit it was judged at. A verdict is stale once the files it cites as evidence have changed; stale verdicts are re-judged in the next review.

## 10. Gates

Existing: `secret-scan`, `yarn audit:deps`, `yarn db:lint:sql`, the pgTAP suite, the `assert:*` commands named in § 2, `lint:workflows`, `assert:no-inline-iam-policies`, `assert:hosted-settings-parity`, `assert:auth-signup-closed`.

To be built or decided, each proposed in Phase 319 with the finding that calls for it: a scan for raw HTML sinks (2.3); a check that the analytics event schema carries no answer values (2.10); a check that `SYSTEM.md` names every table that holds personal data (2.8); a stale-verdict report (9.4); `SECURITY.md` (6.1).

## Change log

- 0.1 (2026-12-27): first version, written with the audit's scope. Every status is unaudited.
