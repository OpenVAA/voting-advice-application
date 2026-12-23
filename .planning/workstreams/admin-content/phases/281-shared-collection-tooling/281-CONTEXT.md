# Phase 281: Shared Collection Tooling - Context

**Gathered:** 2026-12-23
**Status:** Planned and building. The coordinator started it as the recommended next step; the operator has not ruled on it. Every decision below is Claude's and stands unless overruled.

## Phase boundary

The version guard in the database, the interchange core, the import and export flow, and the description a collection page is made from. No new collection page (282 on), no import RPC for other collections (285), no new route.

## Decisions

- **D-01, version guard:** `enforce_row_version` moves to the utility functions and gets a trigger on the seven remaining content tables. `authenticated` may name `updated_at` on the four entity tables, since a write has to name the version it replaces; the guard admits only the stored value.
- **D-02, one description:** a collection's fields are declared once, each by a field constructor (`fields.localized()`, `fields.reference(...)`, …) that carries its document schema, its patch schema, its table codec, whether it can be cleared and what it refers to. The item schema, the patch schema, the table columns, the stored-row mapping, the `bulk_import` items and the unserved text all derive from the fields.
- **D-03, questions stay as they are:** the question format is one description. Its public functions keep their names and types and become bindings of the core. Format v1 files are unchanged.
- **D-04, where it lives:** the format core in `packages/app-shared/src/data/interchange/core/`, because dev-seed reads files too; the import flow, the dialogs and the page side of a description in `apps/frontend/src/lib/admin/collections/`.
- **D-05, what stays with questions:** answer-fit checks, draft categories, order keys, choice merging and the confirmation of a changed meaning are the question collection's import policy, handed to the shared plan as hooks.
- **D-06, server-callable:** the export, check and commit of an import take a writer and a project, not a request, so that code without an Admin session can call them later (IO-08, Phase 286).
- **D-07, sorting:** `AdminTable` and `CollectionList` take sortable columns; the sort is a key of the list query, so it is in the URL.
- **D-08, proof:** a sample collection that exists only in tests gets a list, an editor, an export and an import from its description.

## Canonical references

- `.claude/skills/components/admin-kit.md`, `.claude/skills/database/SKILL.md`
- `packages/app-shared/src/data/interchange/`, `apps/frontend/src/lib/admin/questions/import/`
- `CLAUDE.md` § Comment Hygiene, § Context Destructuring Rule
