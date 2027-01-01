# Roadmap: OpenVAA

This file is the roadmap of the `voter-compare` workstream. Phase numbers are shared across the workstreams; **330 to 339 were reserved for this workstream's v2.27**, and all are used. 345 to 349 are reserved for v2.27.1 (340 to 344 are v2.28's, `admin-components`).

## Milestones

- ✅ **v2.27 Voter App — Answering and Comparison** — Phases 330-339 (shipped 2026-12-31)
- 📋 **v2.27.1 Voter Tools — Opinions, Browsers and Screen Readers** — Phase 345 (started 2026-12-31)

## Phases

- [x] **Phase 345: Voter Tools in Opinions, Every Browser and a Screen Reader** (completed 2027-01-01)

### Phase 345: Voter Tools in Opinions, Every Browser and a Screen Reader
**Goal**: The questions of an entity's opinions are searched and ordered, and the voter tools work in Safari's engine, Firefox and with VoiceOver.
**Requirements**: OPIN-01 to OPIN-03, BROW-01, BROW-02, SR-01, SR-02
**Plan**: `phases/345-voter-tools-in-every-browser/345-PLAN.md`
**Success Criteria**:
  1. A voter finds a question in a candidate's opinions by its text, and sees first the ones they disagree on most.
  2. The voter's browser tests are green in WebKit and Firefox.
  3. A VoiceOver walk of the voter tools is in the suite, and passes on the operator's Mac.

<details>
<summary>✅ v2.27 Voter App — Answering and Comparison (Phases 330-339) — SHIPPED 2026-12-31</summary>

Archives: `.planning/milestones/v2.27-ROADMAP.md`, `v2.27-REQUIREMENTS.md`, `v2.27-MILESTONE-AUDIT.md`, `v2.27-phases/`. The spikes stay in `.planning/spikes/` (046 to 048, 052 to 056).

- [x] Phase 330: Spikes
- [x] Phase 331: Settings, One Question Component and Editing in the Details
- [x] Phase 332: Editing Answers in the Results
- [x] Phase 333: Bookmarks
- [x] Phase 334: Comparison
- [x] Phase 335: Selection and Returning Voter
- [x] Phase 336: Two Columns
- [x] Phase 337: Milestone Close
- [x] Phase 338: Review Round of PR 1041
- [x] Phase 339: Bookmarks and Comparison as One Page

</details>
