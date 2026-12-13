# @openvaa/frontend

SvelteKit 3 frontend for OpenVAA Voting Advice Applications.

## Dev workflow

`yarn dev` (from repo root) starts three processes concurrently via `concurrently`:

1. **Local Supabase** (`yarn db:start`) — Postgres, Auth, Storage, Edge Functions, Mailpit
2. **Package watcher** (`yarn watch:shared`, which runs `turbo watch build --filter='./packages/*'`) — rebuilds shared `@openvaa/*` packages' `dist/` outputs whenever their source changes
3. **Frontend dev server** (`yarn workspace @openvaa/frontend dev`, which runs `vite dev`) — serves the SvelteKit app with HMR

### Autoreload behavior

When you edit a `@openvaa/*` package source file (e.g. `packages/data/src/foo.ts`):

- Turborepo rebuilds that package's `dist/`
- Vite (with `preserveSymlinks: true` in `vite.config.ts`) picks up the rebuilt `dist/` via its existing module graph
- Hot Module Replacement fires in the browser — no manual reload required

When you edit the root `.env`:

- The `restartOnRootEnv` plugin (`apps/frontend/vite.restartOnRootEnv.ts`, wired in `vite.config.ts`) detects the change
- The Vite server fully restarts (env snapshot must be re-seeded; HMR is insufficient for env vars)

When SvelteKit's generated files (`.svelte-kit/generated`) are reported changed:

- The `ignoreUnchangedGenerated` plugin (`apps/frontend/vite.ignoreUnchangedGenerated.ts`, wired in `vite.config.ts`) drops the report when the file's content is still the content the dev server served, so a report a busy host delivers late, after the start-up sync has written every generated file, does not reload the open pages
- A real regeneration, such as the manifest after a route is added or removed, still reloads them

### When autoreload misbehaves

If you see stale module errors after a fresh clone or after a long-running dev session:

- `yarn dev:reset` resets the database, then relaunches the full stack (Supabase + watcher + Vite, with the vite cache wiped on startup)
- For a cold `dist/` recovery, run `yarn build` first, then `yarn dev`

### Path aliases

- `#lib/*` → `apps/frontend/src/lib`
- `#types/*` → `apps/frontend/src/lib/types`
- `#contestant/*` → `apps/frontend/src/lib/contestant`
- `#layouts/*` → `apps/frontend/src/lib/layouts`

They are Node subpath imports declared in the `imports` field of `apps/frontend/package.json`, and every specifier is written with its file's extension: `#lib/utils/constants.ts`, or `#layouts/main/index.ts` for a directory barrel.

## Build

`yarn build --filter=@openvaa/frontend` (from repo root) produces the SvelteKit `adapter-node` server bundle in `apps/frontend/build/`.

## Tests

- `yarn workspace @openvaa/frontend test:unit` — Vitest unit tests
- `yarn test:e2e` (from repo root, requires `yarn dev` running) — Playwright E2E tests
