# Requirements: v2.25 Guided Project Creation

**Defined:** 2026-12-26
**Workstream:** `project-setup` (branch `claude/project-thread-c82y0e`)
**Base:** `akita-ship-wip` at `0986dca13`, which holds v2.24.
**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.

**Goal:** an administrator with an empty project answers a few questions, gets the project set up from the answers, fills a workbook made for exactly that project, and can have an agent do the filling.

**Operator rulings, 2026-12-26:**

- **R1 A milestone of its own:** the wizard, the workbook and the agent work are one new milestone.
- **R2 The wizard first:** Phase 300 was shown to the operator before Phase 301 started. The operator approved Phase 301 on 2026-12-26. The operator approved Phase 302 on the same day, after the review of 301. The operator approved Phase 303 on the same day.
- **R4 The workbook checks itself (2026-12-26):** the file validates what is filled in as far as a spreadsheet can. It uses the formats of the other Admin imports, and the existing machinery wherever possible, the validation and the way errors show included.
- **R5 Groups on the constituencies (2026-12-26):** in the workbook a constituency names its group in a column of its own, as a question names its category. JSON and CSV keep the group's list.
- **R3 The split:** what a single deployment can use is built here. What needs several customers in one installation, a hosted MCP server first of all, is a downstream's own work; Phase 303 gives it the seams it needs.

**Defaults of the plan, which stand unless the operator overrules them:**

- **A1** The wizard sets up the open project. It creates no project row: a `single` deployment serves one project, and `create_project` is for those who run several.
- **A2** It can be taken again until the project has question categories, candidates or parties, or an election or constituency group made by other means. After that the ordinary pages are used.
- **A3** It asks for the constituency groups, not for the constituencies, except where the whole area is one. The constituencies come from the workbook or the ordinary pages.
- **A4** It never opens the project to voters and sends no mail.

## Requirements

### The wizard (WIZ)

- [x] **WIZ-01**: An administrator of an empty project is offered the wizard on the Admin App's front page, and can pass it by.
- [x] **WIZ-02**: The wizard asks which languages the project is offered in and which is the default, before any name is written, and every name has a field for each chosen language.
- [x] **WIZ-03**: It asks for one or several elections, each with a name, an optional day and one of the four nomination shapes.
- [x] **WIZ-04**: It asks how the constituencies are arranged: one for the whole area, one set for every election, a set for each election, or smaller ones inside larger ones with a level for each election.
- [x] **WIZ-05**: It asks who answers in the Contestant App and how they register, and offers only the entity types the elections admit and the ways the deployment has. With nobody chosen the Contestant App is closed.
- [x] **WIZ-06**: It shows a summary, then writes the languages, the settings, the elections and the constituency groups. A failure half-way can be repeated without duplicates.
- [x] **WIZ-07**: Taken again, it is filled with the stored answers, changes what it made before and removes what is no longer needed.
- [x] **WIZ-08**: It works by keyboard and screen reader, in light and dark, on a phone, and in all seven languages.

### The workbook (BOOK)

- [x] **BOOK-01**: From a set-up project an administrator downloads one workbook with a sheet for each thing left to fill: constituencies, parties, candidates, question categories and questions, with what the wizard made already in it.
- [x] **BOOK-02**: A sheet shows only the columns the project needs, one per language for a text; the rarer ones are in a second, extended form of the workbook.
- [x] **BOOK-03**: A cell that takes one of a few values has a drop-down, and one that names a row of another sheet lists those rows.
- [x] **BOOK-04**: The filled workbook is imported in one go, with the preview and the errors of today's imports naming the sheet, row and column.
- [x] **BOOK-05**: A workbook exported from a filled project has the same sheets, so it can be corrected and imported again.

### Agents (AGENT)

- [x] **AGENT-01**: A guide tells an agent, with or without the Supabase MCP server, how to fill a project file or workbook that an administrator then imports, and why it does not write to the database directly.
- [x] **AGENT-02**: The formats an agent needs are published in a form it can read, and held to the code by a test.

### Seams for a hosted MCP server (SEAM)

- [x] **SEAM-01**: A downstream can add a web endpoint of its own without editing an upstream file.
- [x] **SEAM-02**: Server code can ask what an import would do, without doing it.
- [x] **SEAM-03**: The application has a page on which a signed-in user allows another program to act for them, off unless a deployment turns it on.

## Out of scope

- A hosted MCP server, and creating the project row itself: a downstream's.
- Opening the project to voters, invitations and mail from the wizard.

## Traceability

| Requirements | Phase | Status |
|---|---|---|
| WIZ-01 to WIZ-08 | 300 | Built, awaits review |
| BOOK-01 to BOOK-05 | 301 | Built, reviewed |
| AGENT-01, AGENT-02 | 302 | Built, awaits review |
| SEAM-01 to SEAM-03 | 303 | Built |
