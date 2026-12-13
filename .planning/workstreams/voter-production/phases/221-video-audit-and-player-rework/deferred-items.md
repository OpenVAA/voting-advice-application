# Phase 221 deferred items

Out-of-scope discoveries logged during execution. Not fixed by the plan that found them.

## From 221-11

- **`yarn test:unit` race on the Paraglide output (dev-seed `assertEnvPairRegistryGate.test.ts`).** The first `yarn test:unit` after plan 11's last code commit failed one row: "derives IDENTITY_CALLBACK_SERVER_SECRET, read by identity-callback and the frontend server, as a same-name pair", with `scripts/assert-env-pair-registry.mjs: could not read 'apps/frontend/src/lib/paraglide/messages/fi.js' (ENOENT)`. In the same turbo run `@openvaa/frontend:build` recompiles `apps/frontend/src/lib/paraglide/`, and the guard reads that directory while the build rewrites it; the per-message output that the build leaves behind has no `messages/fi.js`. An immediate rerun of `yarn test:unit` exited 0 (dev-seed 1283 passed). No file plan 11 touched is involved. The guard depends on a generated directory that a concurrently running task rewrites. It should either declare a dependency on the frontend build in `turbo.json` or not read the generated Paraglide output.
