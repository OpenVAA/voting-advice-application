# Phase 201 deferred items (out of scope, found during execution)

- `yarn format:check` flags `apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md`: pre-existing, not touched by the phase.
- `@openvaa/dev-seed` integration tier fails its did-not-run guard in a worktree with no root `.env` (`SUPABASE_URL` unset): environmental.
- Pre-existing lint warnings: `IdentityProviderGate.svelte.test.ts` (unused `state` arg), `headerLogout.fixture.ts` (`force: true`), 15 in dev-seed.
  status: acknowledged
