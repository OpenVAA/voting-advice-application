# Phase 254 deferred items

## From 254-03

- `apps/supabase/scripts/lint-schema.mjs` interpolates `DB_URL` unquoted into `execSync` shell strings (`psql ${DB_URL} ...`, in `runQuery` and `ensurePostgresAvailable`). A `DATABASE_URL` with shell metacharacters would be read by the shell. The value comes from the operator's own environment, so this is not a trust-boundary crossing, but passing it as an argument (`execFileSync('psql', [DB_URL, ...])`) would be cleaner. Not changed: it is outside the plan's edit (the import block and the old line 28), and v2.21 and multi-tenant change the same file.
- `lint-schema.mjs` has 21 pre-existing ESLint errors (`no-console` on `console.log`, two `func-style`). The workspace's `lint` script lints `supabase/functions` only, so no gate reports them. Count unchanged by 254-03.
