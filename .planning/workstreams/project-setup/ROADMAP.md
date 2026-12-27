# Roadmap: OpenVAA

This file is the roadmap of the `project-setup` workstream (branch `claude/project-thread-c82y0e`). Phase numbers are shared across the workstreams; **300 to 309 are reserved for this workstream's v2.25**.

## Milestones

- 📋 **v2.25 Guided Project Creation** — Phases 300-303 (started 2026-12-26)

## Phases

- [x] **Phase 300: Project Setup Wizard** — questions about languages, elections, constituencies and registration set an empty project up
- [x] **Phase 301: Project Workbook** — one spreadsheet with a sheet per thing to fill, made from the wizard's answers
- [x] **Phase 302: Agent Guide** — an agent fills the workbook or project file, and an administrator imports it
- [x] **Phase 303: Seams for an MCP Server** — what a downstream needs to host one

## Phase Details

### Phase 300: Project Setup Wizard
**Goal**: An administrator of an empty project answers a few questions and has its languages, settings, elections and constituency groups in place.
**Depends on**: v2.24 (Phases 285, 286 and 287)
**Requirements**: WIZ-01 to WIZ-08
**Success Criteria** (what must be TRUE):
  1. From an empty project, the wizard gives two elections of different shapes held in different levels of constituencies, in two languages, and the ordinary pages show them.
  2. With one constituency for the whole area, a voter meets no constituency selection.
  3. Taking it again with other answers leaves nothing of the first ones, and nothing twice.
  4. A project with questions, candidates or parties is not offered it, and the server refuses a posted one.
  5. Every step passes axe in light and dark, and focus follows the steps.
**Plans**: 300-01
**UI hint**: yes

### Phase 301: Project Workbook
**Goal**: What is left to fill is filled in one spreadsheet.
**Depends on**: 300
**Requirements**: BOOK-01 to BOOK-05
**Success Criteria** (what must be TRUE):
  1. The workbook of a project set up by the wizard has only the sheets and columns that project needs.
  2. Filled and imported, it gives a project a voter can use from the first question to the results.
  3. An error names the sheet, the row and the column, and nothing is written.
**Plans**: TBD
**UI hint**: yes

### Phase 302: Agent Guide
**Goal**: An agent prepares a project's content without write access to its database.
**Depends on**: 301
**Requirements**: AGENT-01, AGENT-02
**Success Criteria** (what must be TRUE):
  1. An agent given the guide alone writes a file that imports without an error.
**Plans**: 302-01

### Phase 303: Seams for an MCP Server
**Goal**: A downstream hosts an MCP server without editing an upstream file.
**Depends on**: 300
**Requirements**: SEAM-01, SEAM-02, SEAM-03
**Success Criteria** (what must be TRUE):
  1. The downstream fixture serves an endpoint of its own, and previews an import from it.
  2. The approval page is absent unless a deployment turns it on.
**Plans**: 303-01
**UI hint**: yes

## Progress

| Phase | Plans | Status |
|---|---|---|
| 300 | 1/1 | Built, awaits review |
| 301 | 301-01 | Built and reviewed 2026-12-26 |
| 302 | 302-01 | Built 2026-12-26, awaits review |
| 303 | 303-01 | Built 2026-12-26, awaits review |
