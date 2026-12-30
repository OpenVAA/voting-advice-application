# Roadmap: OpenVAA

This file is the roadmap of the `security-audit` workstream (branch `claude/project-thread-coim79`). Phase numbers are shared across the workstreams; **310 to 329 are reserved for this workstream's v2.26**.

## Milestones

- 📋 **v2.26 Security Audit and Policy** — Phases 310-320 (started 2026-12-27)

## Phases

- [ ] **Phase 310: Scope, Standards and Policy Skeleton** — what is audited, against which versions, and the policy's first version
- [ ] **Phase 311: ASVS — Input, Frontend, API and Files** — V1 to V5
- [ ] **Phase 312: ASVS — Identity and Access** — V6 to V10, with the row-level security review
- [ ] **Phase 313: ASVS — Cryptography, Configuration, Data and Logging** — V11 to V17
- [ ] **Phase 314: AISVS** — the AI features and the MCP seams
- [ ] **Phase 315: GDPR** — the data inventory against the regulation
- [ ] **Phase 316: EU AI Act** — classification and obligations
- [ ] **Phase 317: SOC 2, ISO 27001 and the Supply Chain** — the organisational and pipeline standards
- [ ] **Phase 318: Elections Rules, CRA and Infrastructure Benchmarks** — the remaining standards
- [ ] **Phase 319: Findings, Remediation Roadmap and Policy 1.0** — one list, one plan, gates named
- [ ] **Phase 320: The SaaS Downstream** — the same audit of `vaa-saas`

## Phase Details

### Phase 310: Scope, Standards and Policy Skeleton
**Goal**: The audit has a fixed object and fixed yardsticks, and the policy exists.
**Depends on**: v2.25 (the base)
**Requirements**: STD-01 to STD-04, POL-01 (first version)
**Success Criteria** (what must be TRUE):
  1. `security/STANDARDS.md` names each standard's version and source, and none is cited from memory.
  2. `security/SYSTEM.md` describes the system, its data and its AI uses from the code, each statement with a path.
  3. `security/POLICY.md` exists with rules, sources and owners, and marks what the audit has not yet verified.
**Plans**: 310-01

### Phase 311: ASVS — Input, Frontend, API and Files
**Goal**: Chapters V1 to V5 have verdicts.
**Depends on**: 310
**Requirements**: ASVS-01
**Success Criteria**:
  1. `security/registers/asvs-5.0.0.csv` has a verdict and evidence for each of the 76 Level 1 and 2 requirements of V1 to V5.
  2. Every `fail` and `partial` is a finding in `security/FINDINGS.md`.
**Plans**: TBD

### Phase 312: ASVS — Identity and Access
**Goal**: Chapters V6 to V10 have verdicts, and the database's own access rules are checked.
**Depends on**: 310
**Requirements**: ASVS-02, ASVS-04
**Success Criteria**:
  1. The register has a verdict for each of the 96 requirements.
  2. Every table's policies and every `security definer` function are listed with who can reach them, checked against a running local database.
**Plans**: TBD

### Phase 313: ASVS — Cryptography, Configuration, Data and Logging
**Goal**: Chapters V11 to V17 have verdicts.
**Depends on**: 310
**Requirements**: ASVS-03
**Success Criteria**:
  1. The register has a verdict for each of the 81 requirements; V17 (WebRTC) is reasoned out if the application has none.
**Plans**: TBD

### Phase 314: AISVS
**Goal**: The AI features have verdicts against AISVS 1.01 Level 2.
**Depends on**: 310
**Requirements**: AISVS-01 to AISVS-03
**Success Criteria**:
  1. `security/registers/aisvs-1.01.csv` has a verdict for each Level 1 and 2 requirement, per AI use where they differ.
**Plans**: TBD

### Phase 315: GDPR
**Goal**: Each processing has its basis and its gaps.
**Depends on**: 310, and 312 and 313 for Article 32
**Requirements**: GDPR-01 to GDPR-07
**Success Criteria**:
  1. `security/registers/gdpr.md` walks the articles that bind a controller or processor of this software, each with a verdict.
  2. A record-of-processing template and a DPIA template a deployment can complete are in `security/templates/`.
  3. The open legal questions are listed for a lawyer.
**Plans**: TBD

### Phase 316: EU AI Act
**Goal**: Each AI use, and the matching algorithm, is classified with reasons.
**Depends on**: 310, 314
**Requirements**: AIA-01 to AIA-03
**Success Criteria**:
  1. `security/registers/ai-act.md` states the class of each use, the obligations, the dates and the gaps, citing the regulation as amended and the Commission's guidelines.
**Plans**: TBD

### Phase 317: SOC 2, ISO 27001 and the Supply Chain
**Goal**: The organisational standards are mapped to controls that exist or are missing.
**Depends on**: 311 to 313
**Requirements**: OTH-01, OTH-02, OTH-04, OTH-05
**Success Criteria**:
  1. `security/registers/controls.csv` maps each SOC 2 criterion and Annex A control to a control, its evidence and its owner.
  2. The release and deploy pipelines have a Scorecard result and a SLSA level with the steps to the next.
**Plans**: TBD

### Phase 318: Elections Rules, CRA and Infrastructure Benchmarks
**Goal**: The remaining standards are in or out, with reasons.
**Depends on**: 310
**Requirements**: OTH-03, OTH-06, OTH-07
**Plans**: TBD

### Phase 319: Findings, Remediation Roadmap and Policy 1.0
**Goal**: The operator can decide what is fixed, and the policy is complete.
**Depends on**: 311 to 318
**Requirements**: FIX-01, FIX-02, POL-01 to POL-05
**Success Criteria**:
  1. `security/FINDINGS.md` is ordered by severity and every finding has a fix and a size.
  2. Every policy rule has a source, a check and an owner, and every gate is marked existing or to be built.
  3. The review checklist and the skills point to the policy.
**Plans**: TBD

### Phase 320: The SaaS Downstream
**Goal**: `vaa-saas` has the same audit of what it adds.
**Depends on**: 319
**Requirements**: FIX-03
**Plans**: TBD
