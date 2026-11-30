# Deferred items — Phase 211

- **Found during 211-10, out of scope:** `yarn format:check` warns on `apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md` (last touched by 211-08 `2899f5abd`). `yarn lint:check` passes. Fix with `npx prettier --write` on that file; plan 13 edits the docs and can take it.
