# 203-02 unit evidence

Worktree `/home/user/vaa-wt/p203`, branch `gsd/v2.18-phase-203-exec`. `apps/frontend` svelte-kit already synced. This plan touches no database.

## Task 1: writer and reader key

### RED

2026-12-01 ~20:22 UTC, `cd apps/frontend && yarn vitest run src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts`, with the cases written and no code change: `Tests  10 failed | 303 passed (313)`. Failing cases:

- `updateUserSettings > stores a supported language as the preferred_locale of the user's own metadata`
- `updateUserSettings > refuses a code that is not a supported locale and writes nothing`
- `updateUserSettings > refuses an empty string and writes nothing`
- `updateUserSettings > refuses no language and writes nothing`
- `updateUserSettings > rejects naming the method when the auth service refuses the write`
- `getBasicUserData > extracts user data from the verified session and its JWT claims` (fixture now stores `preferred_locale: 'fi'`)
- `getBasicUserData > answers no language when no preferred_locale is stored`
- `getBasicUserData > answers no language when the stored preferred_locale is a code that is not a supported locale`
- `getBasicUserData > answers no language when the stored preferred_locale is a value that is not a string`
- `getBasicUserData > does not read a language stored under any other key`

### GREEN

Same command after the code change: `Tests  313 passed (313)`.

## Task 2: the write step in the protected layout load

### RED

2026-12-01 ~20:30 UTC, `cd apps/frontend && yarn vitest run "src/routes/contestant/(protected)/layout.server.test.ts" src/lib/api/adapters/supabase/getUserRoundTrip.test.ts`, with the cases written and the load unchanged: `Tests  5 failed | 53 passed (58)`. Failing cases:

- (b) `… stores the request locale once when no language is stored, and resolves as before` — `expected "vi.fn()" to be called 1 times, but got 0 times`
- (c) `… stores the request locale once when another language is stored` — same
- (d) `… logs a failed store and serves the page as before, signing nobody out` — `expected "error" to be called 1 times, but got 0 times`
- (e) `… stores the request locale before the gates, so a gated user is covered` — `expected "vi.fn()" to be called 1 times, but got 0 times`
- round trip: `a protected request verifies its token once > still makes one getUser() round trip when a Contestant App protected page stores the preferred locale` — `expected "vi.fn()" to be called 1 times, but got 0 times`

Guards that passed before the change too, by design: (a) stored = request locale → no write; (f) no session / failed user read → no write; (g) request locale `da` (compiled, not supported) with stored `en` → no write, no log line; the existing round-trip case now also asserts `updateUser` 0 calls.

### GREEN

- Same files after the load change: 35 files / 792 tests in `src/routes/contestant/(protected)/` plus the round-trip file, all passed.
- `layout.tracking.test.ts` went red with the change (`TypeError: dataWriter.updateUserSettings is not a function`: its fake writer has no such member and its fake user stored no language); its fake user now stores `settings: { language: 'en' }`, the request's own locale, so the load has nothing to store and the tracking assertions run as before. No tracking assertion changed.
- Whole frontend unit suite, `yarn workspace @openvaa/frontend test:unit`: `Test Files  351 passed | 1 skipped (352)`, `Tests  9829 passed | 33 skipped (9862)`, exit 0.
- `TURBO_ENV_MODE=loose yarn lint:check`: exit 0 (frontend `svelte-check`: 3250 files, 0 errors, 0 warnings; the lint warnings it prints are in files this plan does not touch).
- After a prettier pass: `src/routes/contestant/(protected)/` and `src/lib/api/adapters/supabase/`: 58 files passed, 1 skipped; `yarn format:check` reports only the untouched docs quick-start page.
