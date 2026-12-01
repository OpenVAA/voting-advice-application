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
