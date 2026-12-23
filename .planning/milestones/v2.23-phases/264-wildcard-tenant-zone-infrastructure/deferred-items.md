# Phase 264: deferred items

Found while running this phase's gates; outside its scope and not fixed.

1. **`apps/frontend/src/lib/components/labelWrap.test.ts` fails on the base branch** (`a3e7cdd7f`, `feat/multi-tenant-foundations`): "the label wrap rule > is not copied into any component as a utility beside `label`" reports `apps/frontend/src/lib/admin/components/formField/CheckboxGroup.svelte` and `apps/frontend/src/lib/admin/components/formField/FormField.svelte`. Phase 264 changes no file under `apps/frontend`. It makes `yarn test:unit` exit 1.
2. **`packages/dev-seed/tests/integration/default-template.integration.test.ts` fails in a worktree with no `.env` while the shared local Supabase is up**: its wiring guard refuses a reachable but unconfigured stack. Providing a `.env` would run the integration tier, which seeds and bulk-deletes rows on the shared stack, during the orchestrator's E2E run. Environmental; it passes or skips legitimately on a checkout with a `.env` or with no stack.
  status: acknowledged
