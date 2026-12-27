# Phase 302: Agent Guide — summary

**Status:** built and pushed, 2026-12-26; awaits the operator's review. No pull request, nothing deployed, no migration.

## What there is

- `apps/docs/static/agents/`: `project-file.md` (the instructions), `openvaa-project.schema.json` (generated, a step of `generate:docs`) and `openvaa-project.example.json`.
- `interchangeJsonSchema` in `@openvaa/app-shared`, for any interchange format.
- The page "Filling a project with an AI agent" in the Publishers' Guide, linked from the setup page and the developers' AI agents page.

## Checks

- Unit tests of `app-shared`, the docs scripts and `lib/admin/project`, type check, `yarn lint:check` and the docs link check pass.
- Browser, on a local database after the wizard: a workbook and a JSON file written by the rules of the instructions, and the example, each imported without an error; the example a second time changes nothing. Between them they use every collection, nine of the ten question types and answers to eight.
- A candidate confirmed under an unconfirmed party is refused at the import, as the instructions say.

## Known limits

- The files of the trial were written by the author of the instructions. No independent agent has been given them alone, so success criterion 1 is not fully shown.
- `https://openvaa.org/agents/…` answers only after the branch reaches `main`, from which the site is published.
- The example test covers the import's rules in the browser's planner, not the database's.
