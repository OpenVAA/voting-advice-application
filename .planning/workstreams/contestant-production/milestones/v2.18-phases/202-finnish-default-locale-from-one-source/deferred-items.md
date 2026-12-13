# Phase 202 — deferred items (out of scope)

- **Load-sensitive frontend unit tests** (found in 202-06's repo `yarn test:unit`, 2026-12-02): `apps/frontend/src/routes/contestant/login/page.svelte.test.ts` (2 identity-provider cases) and `apps/frontend/src/routes/contestant/register/page.svelte.test.ts` (6 provider-mode/type cases) failed when turbo ran every workspace's tests concurrently; they pass alone and in the frontend suite alone (9857/9857). Not touched by Phase 202. Their `settle()` waits a fixed five microtask turns; a step of the authorize path probably needs more when the host is loaded. Needs a root-cause fix (wait on the observed effect instead of a fixed turn count), not a retry.
- **`developers-guide/quick-start/+page.md` format warning**: pre-existing, untouched.
  status: acknowledged
