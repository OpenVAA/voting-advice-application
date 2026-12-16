# Phase 198: Account Lookups and Session Round Trip - Research

**Researched:** 2026-11-28
**Domain:** PostgreSQL index use for lookups in `auth.users` (Supabase, PG 17), and SvelteKit server auth verification (`@supabase/ssr` and `@supabase/supabase-js` `getUser()`)
**Confidence:** HIGH for the code paths (read in the tree). MEDIUM for the Supabase platform limits (taken from Supabase's changelog; not run here, because Docker was not started for this read-only research).

## Summary

**PERF-02, the database side.** Two lookups in the sign-in and link-request paths cannot use any index of `auth.users`:

1. `private.email_holds_grant_in_project` (`schema/506-invitation-rpcs.sql` ~l.923) compares `lower(btrim(u.email)) = p_email`. It runs on every link request without a code (`invitation_link_request`) and on every recovery request (`recovery_link_request`).
2. `public.identity_account_find` (~l.1308) has two arms. One compares `u.raw_app_meta_data ->> 'identity_match_value'`, which has no index at all. The other compares `lower(u.email)` without an `instance_id` predicate, and the only index on `lower(email)` leads with `instance_id`.

The auth service's own indexes on `auth.users` are `users_instance_id_email_idx (instance_id, lower(email))` and `users_email_partial_key UNIQUE (email) WHERE is_sso_user = false`. The auth service looks a user up with `instance_id = uuid.Nil AND LOWER(email) = ?`. The phase therefore needs:

- **(a)** The email comparisons rewritten to GoTrue's own indexable shape: `u.instance_id = '00000000-0000-0000-0000-000000000000'::uuid AND lower(u.email) = <normalised>`.
- **(b)** A derived lookup table for `identity_match_value` in a schema the project owns (`private`). It needs its own index, a trigger on `auth.users` that keeps it in step, and a backfill.

**The critical constraint: do not `CREATE INDEX ... ON auth.users`.** Since 21 April 2025 Supabase forbids creating indexes on existing tables in the `auth` schema. Creating triggers on `auth.users` is still allowed. A migration that indexes `auth.users` may apply locally and then fail on `supabase db push` to the hosted project.

**PERF-03, the frontend side.** A protected Contestant App request makes **two** `getUser()` round trips today:

1. `locals.safeGetSession()` makes the first. It is memoised per access token per request (`lib/supabase/safeGetSession.ts`), so the gate in `hooks.server.ts`, `routes/contestant/+layout.server.ts` (`sessionProjectionLoad`) and the protected layout share it.
2. `dataWriter.getBasicUserData()` → `SupabaseDataWriter._getBasicUserData` (`lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` l.369–383) makes the second. It calls `this.supabase.auth.getUser()` and then `getSession()` on its own, outside the memo.

No other server path of a protected Contestant page load calls `getUser()`. The entity-level loads call `getEntityUserData`, `get_user_entities` and similar RPCs, and PostgREST verifies the JWT itself.

The fix: let the writer, on the server `{ fetch, locals }` arm, verify through the request's `locals.safeGetSession` (the codebase's "ONE verification path") instead of making its own call. The browser and `{ client }` arms keep their own `getUser()` then `getSession()`. This also removes the same duplicate from the Admin App's protected layout, from `requireAdminIdentity` (via `getUserData({ fetch, locals })`) and from `api/contestant/identity-provider`.

**Primary recommendation:**
- **Database (one appended migration, `00006_…`):** rewrite the email predicates to `instance_id = nil AND lower(email) = …`. Add `private.identity_match_values (user_id PK → auth.users ON DELETE CASCADE, match_value text NOT NULL)` with an index on `match_value`, kept in step by an `AFTER INSERT OR UPDATE OF raw_app_meta_data` trigger on `auth.users`, and backfill it. Prove index use in pgTAP with a seeded set of several thousand users through `pg_stat_xact_all_tables` scan deltas plus `EXPLAIN`.
- **Frontend:** route `_getBasicUserData`'s verification through `locals.safeGetSession` when the adapter is built from `locals`. Pin the count with a request-level vitest test over a counting fake client that is red at 2.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Grant-holder lookup by address (link and recovery request) | Database (`private.email_holds_grant_in_project`) | Edge Function `account-access` (caller only, unchanged) | The predicate lives in SQL. `account-access` only calls `invitation_link_request` and `recovery_link_request`. |
| Identity → account lookup (bank sign-in) | Database (`public.identity_account_find` + new `private.identity_match_values`) | Edge Function `identity-callback` (caller only, unchanged) | The index has to live in a schema the project owns; the function signature stays the same. |
| Keeping the match-value index in step | Database trigger on `auth.users` | — | Every writer of `raw_app_meta_data` (the RPC, the admin API, direct SQL in tests) passes through it. |
| Verifying the request's access token | Frontend server (`hooks.server.ts` → `locals.safeGetSession`) | — | It is already the single memoised verification per request. |
| Reading user-level data (`getBasicUserData`) | Frontend server adapter (`SupabaseDataWriter`) | Browser adapter (own `getUser`) | On the server it should consume the request's verification. In the browser there is no `locals`. |

## Project Constraints (from CLAUDE.md)

- A schema change is **one commit with three parts**:
  1. the `schema/` edit;
  2. a new `supabase/migrations/<NNNNN>_<name>.sql` (number taken at execution) that opens with `WHAT IT ADDS.`/`WHAT IT CHANGES.` and `WHAT IT LEAVES.`;
  3. its manifest line in `supabase/migrations.manifest.json`, with its sha256.

  A listed migration is never edited. `yarn assert:migrations-frozen` gates this. Then run `yarn check:schema-equivalence` (Docker), `yarn db:types` (commit its output) and `yarn db:lint:sql` (plpgsql_check plus `lint-schema.mjs`, including its unindexed-foreign-key advisor). [CITED: apps/supabase/README.md]
- ROADMAP standing rule: two phases of one wave that both append a migration take their numbers at merge, in wave order. Today's highest is `00005_drop_invitation_caller_take.sql`. [VERIFIED: manifest]
- Each new refusal gets a pgTAP test. A guard or test counts only once it has been **seen failing** (negative control). [CITED: ROADMAP standing rules]
- **The cardinal E2E rule.** Make targeted `--project` runs after the plan's last code commit, one wrapper run per project; the wrapper keeps only its last `--project`. The phase's final plan makes one full-suite run, which waits for Phase 197. Record test-count deltas.
- Comment hygiene: no historical narrative, no `.planning` paths, no D-NN ids in code comments. TSDoc on exported symbols.
- Use TypeScript strictly (no `any`). The adapter-boundary ESLint guard means only `src/lib/api/adapters/**`, `src/lib/supabase/**`, the selector modules (`lib/api/dataProvider.ts`, `dataWriter.ts`, …) and `hooks.server.ts` may touch Supabase directly.
- `scripts/assert-no-session-in-loads.mjs` fails a server load that returns the verified-session binding. Don't return the session from any load.
- In a cloud session, run `openvaa-stack-up` before `yarn db:*`, pgTAP or E2E. Docker is not started at boot.

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| PERF-02 | The account lookups that an identity-provider sign-in and an account-access link request make use an index rather than a scan of `auth.users`. | § Pattern 1 (the email predicate in GoTrue's indexable shape), § Pattern 2 (the `private.identity_match_values` side table + trigger), § Pattern 3 (proof via `pg_stat_xact_all_tables` + `EXPLAIN` over ≥5000 seeded users, negative control by dropping the side-table index), § Pitfall 1 (no index on `auth.users`) |
| PERF-03 | A protected Contestant App page load makes one `getUser()` round trip, not two. | § Pattern 4 (the writer verifies through `locals.safeGetSession`), § Pattern 5 (a request-level counting test, red at 2), § Pitfall 5 (never an unverified `getSession()` claim read) |
</phase_requirements>

## Standard Stack

No new packages. Everything is in the tree.

| Tool | Version | Purpose |
|------|---------|---------|
| PostgreSQL (Supabase local) | 17 (`config.toml` `major_version = 17`) [VERIFIED] | No B-tree skip scan (that is PG 18), so the leading `instance_id` column must be given as an equality. [ASSUMED: skip scan is PG 18] |
| pgTAP via `supabase test db` (`yarn workspace @openvaa/supabase test:db`) | Supabase CLI ^2.118.0 (catalog) [VERIFIED] | Database proofs. |
| vitest | ^5.0.2 (catalog) [VERIFIED] | Frontend count test. |
| `@supabase/supabase-js` / `@supabase/ssr` | ^2.117.2 / ^0.12.7 [VERIFIED] | `auth.getUser()` is the network round trip to `/auth/v1/user`; `getSession()` reads storage. |

## Package Legitimacy Audit

Not applicable. The phase installs no external packages. **Packages removed:** none. **Flagged:** none.

## Architecture Patterns

### System Architecture Diagram

```
Account-access link request (PERF-02)
  browser ─► frontend action ─► account-access (Edge) ─► access_caller_take (throttle)
                                       │
                                       ├─► rpc invitation_link_request / recovery_link_request
                                       │       ├─ invitations by (project_id, email)      [indexed already]
                                       │       └─ email_holds_grant_in_project
                                       │            auth.users WHERE lower(btrim(email)) = …   ◄─ SEQ SCAN today
                                       │            → instance_id = nil AND lower(email) = … ◄─ users_instance_id_email_idx
                                       └─► auth.admin.generateLink(email)  (GoTrue's own indexed lookup)

Identity-provider sign-in (PERF-02)
  OIDC callback ─► frontend server ─► identity-callback (Edge) ─► rpc identity_account_find(match, placeholder)
        today:  auth.users WHERE raw_app_meta_data->>'identity_match_value' = $1 OR lower(email) = lower($2)  ◄─ SEQ SCAN
        after:  private.identity_match_values (match_value idx) → user_id → auth.users PK
                else auth.users WHERE instance_id = nil AND lower(email) = lower($2)
  identity_entity_find_or_create ─► UPDATE auth.users.raw_app_meta_data ─► TRIGGER ─► upsert/delete identity_match_values

Protected Contestant page load (PERF-03)
  request ─► hooks: supabaseHandle (createSafeGetSession memo) ─► appGateHandle: safeGetSession() ──► getUser #1
          ─► contestant/+layout.server (sessionProjectionLoad): safeGetSession() ── memo hit
          ─► contestant/(protected)/+layout.server: safeGetSession() ── memo hit
                 └─ dataWriter.getBasicUserData() ─► _getBasicUserData: auth.getUser() ──► getUser #2  ◄─ remove
                        after: config.verifySession = locals.safeGetSession ── memo hit
          ─► entity-level loads (getEntityUserData, RPCs; no auth round trip)
```

### Files the phase owns

```
apps/supabase/supabase/
├── schema/301-auth-functions.sql        # (optional, see Open Q2) caller_pending_email_taken predicate
├── schema/506-invitation-rpcs.sql       # email_holds_grant_in_project, identity_account_find, new table + trigger fn + trigger
├── migrations/00006_<name>.sql          # same delta, WHAT IT CHANGES / WHAT IT LEAVES
├── migrations.manifest.json             # + line with sha256
└── tests/database/60-account-lookup-indexes.test.sql   # new pgTAP proof (number: next free)
packages/supabase-types/                 # yarn db:types output (the private table is not exposed; diff may be empty)
apps/frontend/src/
├── lib/api/adapters/supabase/supabaseAdapter.type.ts   # optional verifySession in SupabaseAdapterConfig
├── lib/api/adapters/supabase/supabaseAdapter*.ts       # mixin stores it (wherever config is consumed)
├── lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts  # _getBasicUserData uses it
├── lib/api/dataProvider.ts              # AdapterSource locals arm carries safeGetSession; resolveAdapterConfig forwards it
└── routes/contestant/(protected)/getUserRoundTrip.test.ts      # new request-level count test (name free)
```

Coordinate with Phase 199 (FIX-05, protected layout). With this design Phase 198 need not edit `routes/contestant/(protected)/+layout.server.ts` or `hooks.server.ts` at all. The ROADMAP's assumption that 198 edits `hooks.server.ts` and `account-access` turns out to be unnecessary; the dependency lines of 203 and 204 are harmless either way.

### Pattern 1: The email lookup in GoTrue's indexable shape

GoTrue stores addresses lower-cased: `NewUser` uses `strings.ToLower(email)` and `validateEmail` returns `strings.ToLower(email)` after a format check. GoTrue looks users up with `instance_id = uuid.Nil AND LOWER(email) = ?`, served by `users_instance_id_email_idx ON auth.users (instance_id, lower(email))`. [VERIFIED: raw source of supabase/auth `internal/models/user.go` l.762 and `internal/api/mail.go` l.710–722; index from migration `20220114185221_update_user_idx.up.sql` via gh code search]

```sql
-- Source: GoTrue FindUserByEmailAndAudience predicate; index users_instance_id_email_idx
CREATE OR REPLACE FUNCTION private.email_holds_grant_in_project (p_project_id uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE
SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE u.instance_id = '00000000-0000-0000-0000-000000000000'::uuid
      AND lower(u.email) = p_email          -- p_email arrives trimmed and lower-cased from both callers
      AND u.email_confirmed_at IS NOT NULL
      AND EXISTS (SELECT 1 FROM public.grants g
                  WHERE g.user_id = u.id
                    AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_project_id))
  );
$$;
```

- The expression must be `lower(u.email)` exactly; the index expression is `lower((email)::text)`. Do not wrap it in `btrim`.
- Dropping `btrim` on the stored side changes behaviour only for a stored address with surrounding whitespace. GoTrue's format check rejects such an address [ASSUMED: badoux/checkmail regex admits no whitespace]. Update the function's header comment ("The stored address is trimmed…") to match.
- A user whose `instance_id` is not nil could never sign in by address through GoTrue anyway, which uses `uuid.Nil`. The pgTAP fixtures already insert `'00000000-0000-0000-0000-000000000000'`. [VERIFIED: tests/database/00-helpers.test.sql l.466]
- The alternative, `u.email = p_email AND u.is_sso_user = false` (served by `users_email_partial_key`), relies on stored lower case. GoTrue guarantees that, but SQL-inserted rows may not have it. Prefer the `instance_id` form, which is case-tolerant like GoTrue itself.

### Pattern 2: The match value indexed in a project-owned table, kept by a trigger

```sql
-- private.identity_match_values: one row per account that holds an identity_match_value
CREATE TABLE private.identity_match_values (
  user_id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,   -- PK covers the FK for lint-schema.mjs
  match_value text NOT NULL
);
CREATE INDEX idx_identity_match_values_match_value ON private.identity_match_values (match_value);
ALTER TABLE private.identity_match_values ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.identity_match_values FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.sync_identity_match_value () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE v_match text := NEW.raw_app_meta_data ->> 'identity_match_value';
BEGIN
  IF v_match IS NULL THEN
    DELETE FROM private.identity_match_values m WHERE m.user_id = NEW.id;
  ELSE
    INSERT INTO private.identity_match_values (user_id, match_value) VALUES (NEW.id, v_match)
    ON CONFLICT (user_id) DO UPDATE SET match_value = EXCLUDED.match_value
    WHERE private.identity_match_values.match_value IS DISTINCT FROM EXCLUDED.match_value;
  END IF;
  RETURN NULL;
END; $$;

CREATE TRIGGER sync_identity_match_value
AFTER INSERT OR UPDATE OF raw_app_meta_data ON auth.users
FOR EACH ROW EXECUTE FUNCTION private.sync_identity_match_value ();

-- Backfill (migration only)
INSERT INTO private.identity_match_values (user_id, match_value)
SELECT u.id, u.raw_app_meta_data ->> 'identity_match_value' FROM auth.users u
WHERE u.raw_app_meta_data ->> 'identity_match_value' IS NOT NULL;
```

`identity_account_find` is then rewritten as two indexed probes. This is equivalent to today's `ORDER BY (match) DESC, created_at, id LIMIT 1`: the oldest match-value holder if there is one, otherwise the oldest holder of the placeholder address.

```sql
  SELECT jsonb_build_object('id', u.id, 'email', u.email, 'raw_app_meta_data', u.raw_app_meta_data)
  FROM auth.users u
  WHERE u.id = COALESCE(
    (SELECT u1.id FROM private.identity_match_values m JOIN auth.users u1 ON u1.id = m.user_id
      WHERE p_match_value IS NOT NULL AND m.match_value = p_match_value
      ORDER BY u1.created_at, u1.id LIMIT 1),
    (SELECT u2.id FROM auth.users u2
      WHERE p_placeholder_email IS NOT NULL
        AND u2.instance_id = '00000000-0000-0000-0000-000000000000'::uuid
        AND lower(u2.email) = lower(p_placeholder_email)
      ORDER BY u2.created_at, u2.id LIMIT 1));
```

**Why a trigger, not a write inside `identity_entity_find_or_create`:**
- `tests/database/59-identity-provider-entry.test.sql` inserts accounts carrying `identity_match_value` straight into `auth.users`. A side table written only by the RPC would miss them, and the match arm would go red.
- The Admin App's future account fixes (Phase 208) may write `app_metadata` through the admin API. Only a trigger catches every writer.
- Supabase still allows triggers on `auth.users`. [CITED: supabase.com/changelog/34270]

**Trigger risk:** an error in the trigger fails the auth service's own write (sign-up or sign-in). Keep the trigger minimal: `SECURITY DEFINER`, `search_path = ''`, no exceptions raised, no reads of other tables. Revoke EXECUTE from the API roles, as the repo does for `cleanup_access_throttle_on_delete`. `jsonb ->> 'k'` on a non-object `raw_app_meta_data` returns NULL and does not raise. Write a pgTAP case for a malformed (array) metadata value as well.

**Trigger timing:** a column-list trigger (`UPDATE OF raw_app_meta_data`) fires when the column is in the statement's SET list, even when the value is unchanged. Making the upsert a no-op on unchanged values keeps that cheap. [ASSUMED: PG trigger semantics]

### Pattern 3: Proving index use (pgTAP)

`identity_account_find` is a `SECURITY DEFINER` SQL function and is never inlined, so `EXPLAIN SELECT identity_account_find(...)` shows only a `Result` node. Use two complementary checks:

1. **Behavioural, drift-free: `pg_stat_xact_all_tables` deltas around the real function call.** In the test transaction, read `seq_scan`/`idx_scan` for `'auth.users'::regclass` (and for the side table), call the real function, read again, and assert `seq_scan` delta = 0 and `idx_scan` delta ≥ 1. `pg_stat_xact_*` shows the current transaction's not-yet-flushed counts, including scans made inside nested function calls. [ASSUMED: PG monitoring docs; www.postgresql.org was not reachable from this session, so verify in the Wave 0 probe]
2. **The documented plan shape: `EXPLAIN (FORMAT JSON)` of the function's predicate.** Assert that the plan contains an `Index Scan`/`Index Only Scan`/`Bitmap Index Scan` naming `users_instance_id_email_idx` or `idx_identity_match_values_match_value`, and no `Seq Scan` on `users`. This duplicates the predicate text, so check 1 is the one that guards the function itself.

**Seeding several thousand users:** inside the test, `INSERT INTO auth.users (id, instance_id, email, aud, role, raw_app_meta_data, created_at, updated_at) SELECT gen_random_uuid(), '0000…', 'perf-' || g || '@load.test', 'authenticated', 'authenticated', jsonb_build_object('identity_match_value', 'perf-' || g), now(), now() FROM generate_series(1, 5000) g;`. The trigger fills the side table.

Then `ANALYZE auth.users` if the `postgres` role may. PG 17 needs ownership or the MAINTAIN privilege; otherwise it emits a WARNING and skips. **Probe this in Wave 0.** Without ANALYZE the planner estimates from the relation's current page count with default equality selectivity, which should still favour the index at 5000 rows. If the plan is not deterministic, add `SET LOCAL enable_seqscan = off` *only* to a second "index-servable" assertion. With that setting a seq scan still happens when no index serves the predicate, so it remains a valid red/green check. Keep the natural-settings assertion as the primary one.

**Negative controls (red first):**
- (i) Run the new test file against today's schema, before the migration: the seq-scan delta is 1 or more, so it is red.
- (ii) In-test, `DROP INDEX private.idx_identity_match_values_match_value` (the project owns it; pgTAP rolls back) and assert that the match-arm check goes red, using `throws_ok`/`is` on the delta inverted, or record it in the plan's evidence.
- (iii) The `auth.users` email index cannot be dropped: the `postgres` role does not own `auth.users`, and dropping it on hosted is forbidden. The email arm's negative control is therefore (i): the old `lower(btrim(email))` predicate shows a seq scan.

### Pattern 4: The writer verifies through the request's memo

```ts
// SupabaseAdapterConfig (supabaseAdapter.type.ts)
/** The request's verification, `locals.safeGetSession` on the server. When set, user-level reads use it instead of their own getUser(). */
verifySession?: () => Promise<{ session: Session | null; user: User | null }>;

// resolveAdapterConfig (lib/api/dataProvider.ts), the locals arm
if ('locals' in source)
  return { ...locales, fetch: source.fetch, client: source.locals.supabase, verifySession: source.locals.safeGetSession };
// AdapterSource locals arm type: { supabase: SupabaseClient<…>; safeGetSession?: App.Locals['safeGetSession'] }

// _getBasicUserData
const { session, user } = this.verifySession ? await this.verifySession() : await this.#verifyOwnSession();
if (!session || !user) throw new Error('No active session');
const grants = readGrants(session.access_token);   // token of the VERIFIED session, paired by safeGetSession
// #verifyOwnSession = today's getUser() then getSession(), for the browser and { client } arms
```

- `safeGetSession` already pairs the user only with a token that storage held before and after verification, including the refresh case. That makes it strictly at least as safe as the writer's current pair of calls.
- Optional on the type: existing tests and callers that pass `{ fetch, locals: { supabase } }` keep compiling and keep the old behaviour. Every real server caller passes the full `event.locals`, so it gets the memo automatically. This covers the contestant protected layout, the admin protected layout, `getUserData({fetch, locals})` in `requireAdminIdentity`, the admin `question-info` and `argument-condensation` actions, and `api/contestant/identity-provider`.
- Admin jobs that hold `locals` past the response get a fresh verification, because the memo ends. That is the existing behaviour of `safeGetSession`.
- Update the long comment at l.370–372 (comment hygiene: describe what is, not what was).

### Pattern 5: The request-level count test

The new vitest file runs a whole protected request against one counting fake client:

- Build `createSafeGetSession(fake)` (real).
- Set `locals = { supabase: fake, safeGetSession, currentLocale: 'en' }`.
- Run the hook gate's call, `await locals.safeGetSession()`.
- Run `sessionProjectionLoad({ locals })` (real, `routes/contestant/+layout.server.ts`).
- Run the protected layout's `load` with the **real** `createDataWriter`/`createDataProvider`. Do not mock `$lib/api/dataWriter` the way `layout.server.test.ts` does.
- Assert `fake.auth.getUser` `toHaveBeenCalledTimes(1)`.

The fake answers what the load touches:
- `auth.getSession`, a session whose access token carries candidate grants;
- `auth.getUser`;
- `rpc('get_caller_account_state' | 'get_user_entities' | 'get_user_project_grants')`;
- `from('terms_of_use_acceptances').select().eq().maybeSingle()` through `scopedFrom`;
- the provider's app-settings read.

Copy the response shapes from `supabaseDataWriter.test.ts`, whose mock client already has `getUser`/`getSession`/`rpc`/`from`.

Optionally drive the exported `handle` from `hooks.server.ts` with `$lib/supabase/server` and `$lib/paraglide/server` mocked, which proves the hook too. The direct composition above is enough and less brittle.

- **Red first:** on today's code the count is 2. Record the failing run.
- **Negative controls for the security property:**
  - (a) `safeGetSession` resolves `{ session: null, user: null }` while `fake.auth.getSession` hands out a forged admin-claim token. `getBasicUserData` must throw and must not read grants.
  - (b) A variant whose writer reads the claim from `supabase.auth.getSession()` instead of the verified session must fail a test. Give `safeGetSession` a candidate token and storage a forged admin token, then assert `role !== 'admin'`.
- Add the same count assertion for the Admin App's protected layout (one more `it`). It is cheap and guards the shared path.

### Anti-Patterns to Avoid

- **`CREATE INDEX ... ON auth.users ((raw_app_meta_data->>'identity_match_value'))` or `(lower(btrim(email)))`:** forbidden on hosted Supabase since April 2025, and the `postgres` role does not own the table.
- **A side table written only by the RPC:** misses direct SQL inserts (the pgTAP fixtures) and admin-API writes.
- **Removing the writer's verification and decoding from `getSession()`:** reopens the forged-cookie admin escalation described in `requireAdminIdentity.ts`.
- **Passing a verified user object through the `DataWriter` public API (`getBasicUserData(user)`):** this churns the cross-adapter interface (`dataWriter.type.ts`, `universalDataWriter.ts`) when the config-level hook achieves the same.
- **Proving the plan with `EXPLAIN SELECT fn(...)`:** it shows nothing for a non-inlined definer function.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Case-insensitive address lookup in `auth.users` | A new expression index or a mirrored email table | GoTrue's `users_instance_id_email_idx` with `instance_id = nil AND lower(email) = …` | It already exists and is maintained by the auth service. |
| Per-request token verification | A second memo or cache in the writer | `locals.safeGetSession` (`createSafeGetSession`) | It handles refresh, concurrency and error non-caching, and is tested in `safeGetSession.test.ts`. |
| Plan inspection through the server log | `auto_explain` | `pg_stat_xact_all_tables` deltas | Readable inside the pgTAP transaction, no config change needed. |

## Runtime State Inventory

This is a performance and refactor phase, not a rename. Answered for the migration part:

| Category | Items Found | Action Required |
|----------|-------------|------------------|
| Stored data | Existing `auth.users` rows carrying `raw_app_meta_data.identity_match_value` (bank-auth accounts, locally and on staging/production) | **Data migration:** a backfill `INSERT … SELECT` in `00006`. |
| Live service config | None. The hosted auth settings (`hosted-settings.json`) are untouched. | none |
| OS-registered state | None. | none |
| Secrets/env vars | None. | none |
| Build artifacts | `packages/supabase-types` is regenerated by `yarn db:types`. A `private` table is not in the generated public types, so the diff may be empty. | Run `yarn db:types` and commit any diff. |

## Common Pitfalls

### Pitfall 1: Indexing `auth.users`
**What goes wrong:** the migration applies locally, perhaps, and fails on `supabase db push` to hosted with "must be owner of table users". [CITED: supabase.com/changelog/34270, "Create indexes on existing tables" restricted]
**How to avoid:** only rewrite predicates against the existing auth indexes, and add project-owned tables.
**Warning signs:** any `ON auth.users` in a `CREATE INDEX`.

### Pitfall 2: The predicate does not match the index expression
**What goes wrong:** `lower(btrim(email))`, `lower(email)` without `instance_id`, or `email ILIKE` all still seq-scan. PG 17 has no skip scan.
**How to avoid:** use `u.instance_id = '00000000-…'::uuid AND lower(u.email) = $x` verbatim. Check 1 of Pattern 3 catches a regression.

### Pitfall 3: A test that passes because the table is tiny or the plan flips
**What goes wrong:** with a handful of rows the planner chooses a seq scan even when an index serves the predicate, or chooses an index scan by accident.
**How to avoid:** seed 5000 or more rows in the test. Keep the red-before-migration run as evidence. Use `enable_seqscan = off` only as a secondary "servable" check.

### Pitfall 4: The trigger breaks the auth service
**What goes wrong:** an exception, a missing privilege or an unqualified name in the trigger function fails sign-up or sign-in ("Database error saving new user").
**How to avoid:** `SECURITY DEFINER`, `search_path = ''`, fully qualified names, no RAISE. Cover in E2E with `bank-auth` and `contestant-identity-provider` plus one email-registration project.

### Pitfall 5: Losing the verification property
**What goes wrong:** the "optimisation" reads `session.access_token` from `getSession()` without a verified pair.
**How to avoid:** take `session` and `user` from the same `safeGetSession()` result, and fall back to today's own `getUser()` then `getSession()` only when no `verifySession` is configured. Keep the forged-token tests at `supabaseDataWriter.test.ts` l.935 green.

### Pitfall 6: Migration number collision
**What goes wrong:** another wave-A or wave-B phase also writes `00006`.
**How to avoid:** take the number at merge, in wave order (standing rule). `assert:migrations-frozen` fails on gaps and duplicates.

### Pitfall 7: The pending-address check also seq-scans (adjacent)
`private.caller_pending_email_taken` (`301-auth-functions.sql` ~l.955) compares `lower(btrim(other.email)) = lower(btrim(me.email_change))`. It runs on every protected page load (`get_caller_account_state` from `_getBasicUserData`), but only scans when the caller has a pending address. It is not named in PERF-02. The same one-line rewrite (`other.instance_id = nil AND lower(other.email) = lower(btrim(me.email_change))`) fixes it; see Open Q2.

## Code Examples

The patterns above carry the code. The tested baseline it must not break:
- `tests/database/59-identity-provider-entry.test.sql` l.231+: identity_account_find behaviour (match before placeholder, answer shape).
- `tests/database/39e-…`, `39c-…`, `49-invitation-link-bounds.test.sql`: link and recovery request eligibility, with messy-case arguments, which are normalised in the function before comparison.
- `tests/database/07-rpc-security.test.sql` l.428: the service-role-only function list (unchanged; the new function is in `private` and not an RPC).
- `tests/database/39c-…` l.1602: the private-table RLS and grants listing. Add `identity_match_values` there, or assert it in the new file.

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Custom indexes and functions in the `auth` schema | Only triggers, RLS and FKs on auth tables; custom objects in your own schema | Supabase, 21 April 2025 | The derived table lives in `private`. |
| `identity-callback` paging through `listUsers` | `identity_account_find` RPC | Phase 179 (done) | The residual unindexed jsonb arm is this phase's job. |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Locally, `postgres` cannot `CREATE INDEX` on `auth.users`; on hosted it is forbidden | Pitfall 1 | Low. The hosted ban is cited, so avoid it regardless. |
| A2 | `pg_stat_xact_all_tables` exposes `seq_scan`/`idx_scan` for the current transaction, including scans nested inside functions | Pattern 3 | Medium. Fall back to `EXPLAIN (FORMAT JSON)` of the predicate plus a `prosrc` text guard. Probe in Wave 0. |
| A3 | `ANALYZE auth.users` is allowed or skipped with a WARNING for `postgres` in local Supabase | Pattern 3 | Low. The planner still estimates from pages; `enable_seqscan=off` gives a secondary check. |
| A4 | GoTrue's format check rejects whitespace, so dropping `btrim` on the stored side is behaviour-preserving | Pattern 1 | Low. Run the existing pgTAP suite. |
| A5 | PG 17 has no B-tree skip scan | Pitfall 2 | None. Giving `instance_id` explicitly is correct regardless. |
| A6 | Every hosted GoTrue user has `instance_id = uuid.Nil` | Pattern 1 | Low. GoTrue's own lookup requires it. Verify on staging in Phase 207 with `SELECT DISTINCT instance_id FROM auth.users`. |

## Open Questions (RESOLVED)

1. **The ANALYZE privilege and plan stability at 5000 rows locally.**
   - What we know: the tests can insert into `auth.users`.
   - What's unclear: whether ANALYZE runs, and whether the natural plan is stable.
   - Recommendation: a Wave 0 probe task (`openvaa-stack-up`, then psql as `postgres`: seed, ANALYZE, EXPLAIN old and new predicates). Record the output as evidence.
   - RESOLVED: 198-01 Task 1 Part A probes ANALYZE, nested-scan visibility in `pg_stat_xact_all_tables` and both predicates' plans at 5000 rows into `evidence/198-01-probe.md` before the test's assertions are fixed; if the counters miss nested scans, the primary check falls back to `EXPLAIN (FORMAT JSON)` plus a function-definition text guard.
2. **Fold in `caller_pending_email_taken`?**
   - Recommendation: yes, in the same migration. It is the same class of lookup, on the protected page load, and nearly free. Mark it as discretion beyond PERF-02's wording.
   - RESOLVED: yes. 198-01 Task 2 rewrites `private.caller_pending_email_taken` to the indexable predicate in the same migration (recorded as planner discretion), and file 60 asserts its answer and zero seq scans.
3. **Should the success criterion's "check fails when the index is dropped" cover the email arm?**
   - The `auth.users` index cannot be dropped by the project.
   - Recommendation: for the email arm, the red-before-migration run is the negative control. For the match arm, drop the project-owned index in-test.
   - RESOLVED: as recommended. 198-01 Task 1 records file 60 red on today's schema (email arm control); file 60 ends with an in-test `DROP INDEX private.idx_identity_match_values_match_value` and asserts the match arm then seq-scans the side table.
4. **Edits to `account-access` and `hooks.server.ts`.** Not needed by this design. Tell the 203 and 204 planners that 198 leaves both files untouched, unless the planner chooses the `handle`-driven test, which edits no source either.
   - RESOLVED: neither file is edited. 198-02 drives the hook gate's `safeGetSession()` call directly (not the exported `handle`) from a test placed in the adapter-boundary allowlist; the ROADMAP Phase 198 section carries a note for Phases 203 and 204.

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Docker | Supabase local, pgTAP, E2E, schema-equivalence | ✓ binary (`/usr/bin/docker`), daemon not started | — | Run `openvaa-stack-up` first |
| Supabase CLI | `supabase test db`, `db lint` | ✓ `/usr/local/bin/supabase` | — | — |
| psql | Wave 0 probe | ✓ `/usr/bin/psql` | — | `supabase db` shell |
| Node | vitest | ✓ | v24.21.0 | — |

**Missing dependencies with no fallback:** none. **With fallback:** none needed.

## Validation Architecture

### Test Framework
| Property | Value |
|----------|-------|
| Framework | pgTAP (`supabase test db`), vitest ^5 (frontend), Playwright (E2E wrapper) |
| Config file | `apps/supabase/supabase/tests/database/*.test.sql`; `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| Quick run command | `yarn workspace @openvaa/frontend vitest run src/routes/contestant/\(protected\)/getUserRoundTrip.test.ts src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts src/lib/supabase/safeGetSession.test.ts` |
| DB run command | `openvaa-stack-up && yarn db:reset && yarn workspace @openvaa/supabase test:db` |
| Full suite command | `yarn test:unit`; `yarn db:lint:sql`; `yarn check:schema-equivalence`; `yarn lint:check`; E2E full run at phase close |

### Phase Requirements → Test Map
| Req ID | Behavior | Test Type | Automated Command | File Exists? |
|--------|----------|-----------|-------------------|-------------|
| PERF-02 | The link and recovery request grant-holder lookup makes no seq scan of `auth.users` (5000 users) | pgTAP | `supabase test db` (new `60-account-lookup-indexes.test.sql`) | ❌ Wave 0 |
| PERF-02 | `identity_account_find` match arm and placeholder arm use indexes; red when the side-table index is dropped | pgTAP | same | ❌ Wave 0 |
| PERF-02 | The side table follows insert, update, removal and malformed metadata; the backfill matches; RLS on, no API grants | pgTAP | same | ❌ Wave 0 |
| PERF-02 | Existing behaviour unchanged (59, 39c/d/e, 49, 36 PET cases) | pgTAP | `supabase test db` | ✅ |
| PERF-02 | The migration lints | lint | `yarn db:lint:sql`, `yarn assert:migrations-frozen`, `yarn check:schema-equivalence` | ✅ |
| PERF-03 | A protected Contestant request makes exactly 1 `getUser` (red at 2) | vitest | quick run command | ❌ Wave 0 |
| PERF-03 | A forged or unverified session never yields grants or a role through the `verifySession` path | vitest | `supabaseDataWriter.test.ts` (new cases) | ✅ file / ❌ cases |
| PERF-03 + PERF-02 | Real sign-in, protected pages and bank sign-in still work | E2E targeted | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/198-<p> --no-db-reset --no-watch --project <p>` for `contestant-journey`, `contestant-entity-selection`, `contestant-identity-provider`, `bank-auth`, `contestant-password-recovery`, `contestant-email-registration`, `contestant-code-registration`, `invitation-contract`, `admin-access`, `admin-account-flows` (one wrapper run each) | ✅ |

### Sampling Rate
- **Per task commit:** the quick vitest command; `test:db` after any SQL edit.
- **Per plan close:** `yarn test:unit`, `yarn db:lint:sql`, `yarn lint:check`, then the targeted E2E projects above.
- **Phase gate:** one full E2E run (after Phase 197 is green), judged against the last full run with the summed deltas.

### Wave 0 Gaps
- [ ] Probe: as `postgres`, check ANALYZE on `auth.users`, `pg_stat_xact_all_tables` columns, and the plans of the old and new predicates at 5000 rows. Record as evidence.
- [ ] `tests/database/60-account-lookup-indexes.test.sql`, red on today's schema.
- [ ] `routes/contestant/(protected)/getUserRoundTrip.test.ts`, red at 2 on today's code.

## Security Domain

### Applicable ASVS Categories
| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | yes | Token verified once per request by `getUser()` inside `safeGetSession`. The writer must consume that result, never an unverified `getSession()`. |
| V3 Session Management | yes | The memo is per request, dropped at `endRequest`. Never module-scoped. |
| V4 Access Control | yes | The side table is in `private`, RLS enabled with no policy, every API role revoked. The trigger function's EXECUTE is revoked from API roles. `identity_account_find` stays service-role only. |
| V5 Input Validation | yes | Addresses are normalised in SQL (`lower(btrim())`) on the argument side, unchanged. |
| V6 Cryptography | no | — |

### Known Threat Patterns
| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Forged `sb-*` cookie with self-minted admin claim | Elevation of privilege | Claims read only from a session paired with a `getUser()`-verified user. Keep the forged-token tests. |
| Anonymous request flood causing seq scans | DoS | Indexed lookups (this phase) plus the existing `access_caller_take` per-caller limit. |
| Trigger failure blocking sign-up | DoS | A minimal, exception-free definer trigger. E2E registration and bank-auth projects. |
| Enumeration via side table | Information disclosure | No API role can read `private.identity_match_values`. |

## Sources

### Primary (HIGH confidence)
- Repository code read: `apps/supabase/supabase/schema/506-invitation-rpcs.sql` (l.890–950, 1005–1160, 1268–1420), `301-auth-functions.sql` (l.945–970), `functions/account-access/index.ts`, `functions/identity-callback/index.ts`, `apps/frontend/src/hooks.server.ts`, `lib/supabase/safeGetSession.ts`, `routes/contestant/(protected)/+layout.server.ts`, `lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts`, `lib/api/dataProvider.ts`, `apps/supabase/README.md`, `migrations.manifest.json`, the pending todos `2026-11-15-invitation-link-request-sequential-scan.md` and `2026-10-02-writer-second-getuser-round-trip.md`.
- supabase/auth source (raw GitHub): `internal/models/user.go` (`FindUserByEmailAndAudience`, `NewUser` lower-casing) and `internal/api/mail.go` (`validateEmail`). The index migrations `20220114185221_update_user_idx.up.sql` and `20221215195500_modify_users_email_unique_index.up.sql` were found by gh code search.

### Secondary (MEDIUM confidence)
- [Supabase changelog: Restricting Access on Auth, Storage, and Realtime Schemas on April 21, 2025](https://supabase.com/changelog/34270-restricting-access-on-auth-storage-and-realtime-schemas-on-april-21-2025): index creation on auth tables restricted; triggers on `auth.users` allowed.

### Tertiary (LOW confidence, verify in Wave 0)
- PostgreSQL `pg_stat_xact_all_tables` semantics and PG 17 ANALYZE/MAINTAIN rules, from training knowledge. postgresql.org was not reachable from this session.

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH. No new dependencies.
- Architecture: HIGH for PERF-03 (the full call graph was read). MEDIUM-HIGH for PERF-02 (the design is sound; plan stability still needs measurement).
- Pitfalls: MEDIUM-HIGH. The platform restriction is cited; the pg_stat semantics are assumed.

**Research date:** 2026-11-28
**Valid until:** 2026-12-28
