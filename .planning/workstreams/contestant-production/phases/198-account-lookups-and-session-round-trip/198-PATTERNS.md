# Phase 198: Account Lookups and Session Round Trip - Pattern Map

**Mapped:** 2026-11-28
**Files analyzed:** 13 (11 from RESEARCH.md § Files the phase owns, plus 2 existing test files that need cases added)
**Analogs found:** 13 / 13. Every file has an in-tree analog; one (`getUserRoundTrip.test.ts`) needs a placement decision, see § Pitfall for the planner.

All paths are relative to `/home/user/voting-advice-application`.

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `apps/supabase/supabase/schema/506-invitation-rpcs.sql` (modify: `email_holds_grant_in_project`, `identity_account_find`; add `private.identity_match_values`, `private.sync_identity_match_value`, trigger) | schema / model | CRUD + event-driven (trigger) | same file: `private.identity_registrations` (l.1275-1294), `private.access_throttle` + `access_throttle_take` (l.614-678), `cleanup_access_throttle_on_delete` trigger (l.800-833) | exact |
| `apps/supabase/supabase/schema/301-auth-functions.sql` (optional, Open Q2: `caller_pending_email_taken`) | schema / function | request-response | same function, l.943-979 | exact |
| `apps/supabase/supabase/migrations/<NNNNN>_account_lookup_indexes.sql` (new; number taken at execution) | migration | batch (DDL + backfill) | `migrations/00004_access_caller_limit.sql` (header + `CREATE OR REPLACE` + `REVOKE`), `migrations/00003_invitation_caller_limit.sql` | exact |
| `apps/supabase/supabase/migrations.manifest.json` (modify) | config | n/a | its own last entry | exact |
| `apps/supabase/supabase/tests/database/60-account-lookup-indexes.test.sql` (new) | test (pgTAP) | request-response + seeded batch | `tests/database/59-identity-provider-entry.test.sql` (frame, `auth.users` inserts, `identity_account_find` calls); `39c-invitations-service-helpers.test.sql` l.1560-1609 (private-table RLS/privilege listing) | role-match (no existing file uses `pg_stat_xact_*` or `EXPLAIN`) |
| `apps/supabase/supabase/tests/database/39c-invitations-service-helpers.test.sql` (optional modify: add `identity_match_values` to the private-table listing) | test (pgTAP) | n/a | itself, l.1560-1609 | exact |
| `packages/supabase-types/` (regenerated, likely empty diff) | generated types | n/a | `yarn db:types` output | n/a |
| `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts` (modify: `verifySession?` in `SupabaseAdapterConfig`) | type / config | n/a | the existing optional members `locale?`, `defaultLocale?`, `projectId?` of `SupabaseAdapterConfig` | exact |
| `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts` (modify: mixin stores it) | adapter mixin | n/a | the mixin's own `#supabase` / `#projectId` private fields + getters (l.65-95) | exact |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` (modify: `_getBasicUserData`) | service (adapter) | request-response | itself, l.369-383 | exact |
| `apps/frontend/src/lib/api/dataProvider.ts` (modify: `AdapterSource` locals arm + `resolveAdapterConfig`) | selector / config | transform | itself, l.25-59 | exact |
| `apps/frontend/src/routes/contestant/(protected)/getUserRoundTrip.test.ts` (new; placement, see pitfall) | test (vitest) | request-response | `apps/frontend/src/lib/server/admin/requireAdminIdentity.test.ts` (`localsWith` fake client over the real writer), `routes/contestant/(protected)/layout.server.test.ts` (driving `load` with a fake event) | role-match |
| `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts` (add cases) | test (vitest) | request-response | itself: `mockVerifiedSession` (l.163-178), forged-token case (l.935-957) | exact |
| `apps/frontend/src/lib/api/dataProvider.test.ts` (add case: locals arm forwards `safeGetSession`) | test (vitest) | transform | itself, l.23-36 | exact |

## Pattern Assignments

### `apps/supabase/supabase/schema/506-invitation-rpcs.sql` (schema, CRUD + trigger)

**1. Rewriting `private.email_holds_grant_in_project`.** Current body (l.913-946). Keep header comment structure, `LANGUAGE sql STABLE`, `SET search_path = ''`, and the trailing `REVOKE`. Change only the `WHERE` line and the sentence "The stored address is trimmed and lower-cased before it is compared."

```sql
--------------------------------------------------------------------------------
-- email_holds_grant_in_project: does a user with this confirmed address hold a grant that reaches the project?
-- ...
-- The stored address is trimmed and lower-cased before it is compared. p_email is compared as given, so the callers pass it trimmed and lower-cased.
--
-- It runs as its caller. The two callers are definer functions, so no API role holds EXECUTE.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.email_holds_grant_in_project (p_project_id uuid, p_email text) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.users u
    WHERE lower(btrim(u.email)) = p_email          -- l.930: becomes u.instance_id = '00000000-0000-0000-0000-000000000000'::uuid AND lower(u.email) = p_email
      AND u.email_confirmed_at IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.grants g
        WHERE g.user_id = u.id
          AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_project_id)
      )
  );
$$;

REVOKE
EXECUTE ON FUNCTION private.email_holds_grant_in_project (uuid, text)
FROM
  PUBLIC,
  anon,
  authenticated;
```

**2. Rewriting `public.identity_account_find`.** Current (l.1297-1320). Keep the header comment (update "A null argument matches nothing on its side. Where several rows match one side, the oldest is answered." only if wording changes), `SECURITY DEFINER`, the signature, and do NOT touch the shared `REVOKE`/`GRANT` blocks at l.1525-1549 (it stays in both lists). Replacement body is RESEARCH.md § Pattern 2 (two `COALESCE`d indexed probes).

```sql
CREATE OR REPLACE FUNCTION public.identity_account_find (p_match_value text, p_placeholder_email text) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object('id', u.id, 'email', u.email, 'raw_app_meta_data', u.raw_app_meta_data)
  FROM auth.users u
  WHERE (p_match_value IS NOT NULL AND u.raw_app_meta_data ->> 'identity_match_value' = p_match_value)
     OR (p_placeholder_email IS NOT NULL AND lower(u.email) = lower(p_placeholder_email))
  ORDER BY
    (p_match_value IS NOT NULL AND u.raw_app_meta_data ->> 'identity_match_value' = p_match_value) DESC NULLS LAST,
    u.created_at,
    u.id
  LIMIT 1;
$$;
```

**3. New table `private.identity_match_values`.** Copy the shape of `private.identity_registrations` (l.1275-1294), which sits directly above `identity_account_find` and is the right neighbour for placement: same FK to `auth.users ... ON DELETE CASCADE`, a one-line comment justifying index coverage of FKs, RLS on, all four roles revoked.

```sql
CREATE TABLE private.identity_registrations (
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects (id) ON DELETE CASCADE,
  ...
  PRIMARY KEY (user_id, project_id, entity_type)
);

-- The primary key leads with user_id; the project's foreign key gets its own index for the cascade.
CREATE INDEX idx_identity_registrations_project_id ON private.identity_registrations (project_id);

ALTER TABLE private.identity_registrations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.identity_registrations
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;
```

Precede it with a banner comment in the style of `access_throttle` (l.614-628): `-- identity_match_values: ...` / what one row means / "Only the SECURITY DEFINER functions of this file read or write it: row-level security is enabled with no policy and every API role's privileges are revoked." Index naming convention: `idx_<table>_<column>` -> `idx_identity_match_values_match_value`.

**4. New trigger function + trigger on `auth.users`.** Analog is `public.cleanup_access_throttle_on_delete` + `CREATE TRIGGER cleanup_access_throttle` (l.800-833): definer plpgsql trigger function, pinned `search_path`, a banner comment that says why SECURITY DEFINER, the trigger, then the "Not an RPC" revoke comment.

```sql
--------------------------------------------------------------------------------
-- cleanup_access_throttle_on_delete: a deleted invitation leaves no throttle key
--
-- Deletes the `link:` keys of ...
--
-- SECURITY DEFINER because the deleting caller holds nothing on the throttle table. search_path is pinned as on every definer function here.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_access_throttle_on_delete () RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
BEGIN
  -- A null address or code hash makes its key null, which matches no row.
  DELETE FROM private.access_throttle t
  WHERE t.key IN (...);
  RETURN OLD;
END;
$$;

CREATE TRIGGER cleanup_access_throttle
AFTER DELETE ON public.invitations FOR EACH ROW
EXECUTE FUNCTION public.cleanup_access_throttle_on_delete ();

-- Not an RPC. A trigger fires whatever EXECUTE its function carries, so nothing is lost by revoking it from the API roles.
REVOKE
EXECUTE ON FUNCTION public.cleanup_access_throttle_on_delete ()
FROM
  PUBLIC,
  anon,
  authenticated;
```

For the new function in `private`, use the four-role revoke form of `private.access_throttle_take` (l.672-678: `PUBLIC, anon, authenticated, service_role`). Body: RESEARCH.md § Pattern 2 (`AFTER INSERT OR UPDATE OF raw_app_meta_data ON auth.users`, `RETURN NULL`, upsert with `ON CONFLICT (user_id) DO UPDATE ... WHERE ... IS DISTINCT FROM`). The upsert-with-`ON CONFLICT` style matches `access_throttle_take` l.661-665 (`INSERT INTO private.access_throttle AS t (...) VALUES (...) ON CONFLICT (key) DO UPDATE SET ...`); use a table alias (`AS m`) the same way.

**This is the first trigger on `auth.users` in the schema** (grep for `ON auth\.` in `schema/` finds none). No in-tree analog exists for that part; the only `auth.users` references are FKs and definer reads.

**5. File header.** `506-invitation-rpcs.sql` l.1-35 lists every function (`-- - private.email_holds_grant_in_project() - ...`, `-- - identity_account_find() - ...`) and dependencies (`-- - auth.users (Supabase Auth)`). Add lines for `private.identity_match_values` and `private.sync_identity_match_value()` in the same `-- - name() - one-line purpose` form.

---

### `apps/supabase/supabase/schema/301-auth-functions.sql` (optional, Open Q2)

**Analog:** itself, `private.caller_pending_email_taken` (l.943-979). One-line change at l.961, plus the header sentence "both compared trimmed and lower-cased" at l.945:

```sql
        FROM auth.users other
        WHERE other.id <> me.id
          AND lower(btrim(other.email)) = lower(btrim(me.email_change))   -- -> other.instance_id = '00000000-0000-0000-0000-000000000000'::uuid AND lower(other.email) = lower(btrim(me.email_change))
```

Keep the existing `REVOKE ... FROM PUBLIC, anon;` + `GRANT ... TO authenticated;` (l.972-979) unchanged; the migration must re-issue the `CREATE OR REPLACE` only (privileges survive `CREATE OR REPLACE`).

---

### `apps/supabase/supabase/migrations/<NNNNN>_account_lookup_indexes.sql` (migration, batch)

**Analog:** `migrations/00004_access_caller_limit.sql` (l.1-8 header, then bare DDL), `00005_drop_invitation_caller_take.sql` (shortest form).

**Header pattern** (00004 l.1-7):
```sql
--------------------------------------------------------------------------------
-- The per-caller limit of the anonymous account-access operations, renamed, configurable and keyed by one shared address rule
--
-- WHAT IT CHANGES. Adds private.client_address_bucket, ... Adds public.access_caller_take, ... with the privileges public.invitation_caller_take had: the service role alone. ...
--
-- WHAT IT LEAVES. Every other table, policy and function, the window of ten minutes, ...
--------------------------------------------------------------------------------
```

Rules from `apps/supabase/README.md` l.26-35: one-line title, `WHAT IT ADDS.` or `WHAT IT CHANGES.` paragraph, `WHAT IT LEAVES.` paragraph; the full description of a re-issued function stays in `schema/`, so the migration's `CREATE OR REPLACE` bodies carry no long banner (00004 l.9 onward goes straight to `CREATE OR REPLACE FUNCTION ...` followed by its `REVOKE`). Order inside the migration: table -> index -> RLS -> revoke -> trigger function -> revoke -> trigger -> backfill `INSERT ... SELECT` -> the rewritten functions (`email_holds_grant_in_project`, `identity_account_find`, optionally `caller_pending_email_taken`). `yarn check:schema-equivalence` compares the built databases, so the migration's definitions must be byte-equivalent in effect to the `schema/` ones (same comments are not required, same objects and privileges are).

The number is taken at execution: the next free one after the highest present (today `00005`; another phase also plans a migration, so assume no fixed number). Refer to the file by its name, `*_account_lookup_indexes.sql`.

---

### `apps/supabase/supabase/migrations.manifest.json` (config)

**Analog:** its last entry. Append:
```json
    {
      "file": "00005_drop_invitation_caller_take.sql",
      "sha256": "0598f3bccac3e89c52e529d49208b5392cf9ead05aeac2165cc1652ab5cd57ec"
    }
```
with `<NNNNN>_account_lookup_indexes.sql` and `shasum -a 256 <file>`. Gate: `yarn assert:migrations-frozen`.

---

### `apps/supabase/supabase/tests/database/60-account-lookup-indexes.test.sql` (pgTAP, new)

Numbering: `59-access-caller-limit.test.sql` and `59-identity-provider-entry.test.sql` both exist; `60-` is the next free prefix.

**Analog:** `tests/database/59-identity-provider-entry.test.sql`.

**File header + frame** (l.1-25 and tail l.385-393):
```sql
-- 59-identity-provider-entry.test.sql: the identity provider's entry rules and the Contestant App switch
--
-- `identity_provider_entity_types (p_project_id)` answers ... `identity_account_find (p_match_value, p_placeholder_email)` answers the account an identity resolves to: ...
--
-- Every assertion's description begins with `IDP-ENTRY: `.
--
-- Depends on:
-- - 00-helpers.test.sql (create_test_data, test_id, test_user_id, set_test_user, reset_role)
-- - 506-invitation-rpcs.sql (private.invitation_mode_allowed, identity_account_find)
BEGIN;

SET
  search_path = public,
  extensions;

-- Reset pgTAP internal state from previous test files
DROP TABLE IF EXISTS __tcache__;

SELECT
  plan (19);
...
SELECT
  reset_role ();

SELECT
  *
FROM
  finish ();

ROLLBACK;
```
Use a description prefix of the same form, e.g. `ACCOUNT-LOOKUP: `.

**Inserting accounts straight into `auth.users`** (l.231-284), the column list to copy for the 5000-row `generate_series` seed and for the trigger cases:
```sql
INSERT INTO
  auth.users (
    id,
    instance_id,
    email,
    encrypted_password,
    aud,
    role,
    email_confirmed_at,
    raw_user_meta_data,
    raw_app_meta_data,
    created_at,
    updated_at
  )
VALUES
  (
    'cccccccc-cccc-cccc-cccc-0000000059a1',
    '00000000-0000-0000-0000-000000000000',
    'idp-entry-bound@placeholder.test',
    '',
    'authenticated',
    'authenticated',
    now(),
    '{}'::jsonb,
    '{"identity_provider": "idura-ftn", "identity_match_prop": "sub", "identity_match_value": "Entry-Match-1"}'::jsonb,
    now(),
    now()
  ),
```

**Calling the service-role function** (l.286-297):
```sql
SET
  LOCAL ROLE service_role;

SELECT
  is (
    public.identity_account_find (
      'Entry-Match-1',
      'idp-entry-fresh@placeholder.test'
    ) ->> 'id',
    'cccccccc-cccc-cccc-cccc-0000000059a1',
    'IDP-ENTRY: the account holding the match value is answered before an account on the placeholder address'
  );
```
For the `pg_stat_xact_all_tables` delta reads, stay as the default test role (postgres) or `reset_role ()` first; `email_holds_grant_in_project` is private and only callable as owner, so call it directly as postgres, or through `invitation_link_request`/`recovery_link_request` as `service_role` (see `39c`/`39e`/`49` for their argument shapes).

**Private-table RLS and privilege listing** (`39c-invitations-service-helpers.test.sql` l.1560-1609): either add `'private.identity_match_values'::regclass` to that `c.oid IN (...)` list and its expected string (`'access_throttle true 0, identity_match_values true 0, identity_registrations true 0, invitation_link_witness true 0'`, alphabetical by `relname`, and change "the three private tables" in the description), or copy the query into the new file for the one table:
```sql
          c.relname || ' ' || c.relrowsecurity::text || ' ' || (
            SELECT count(*)
            FROM (VALUES ('anon'), ('authenticated'), ('service_role')) AS r (rolname)
            WHERE has_table_privilege(r.rolname, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
               OR has_any_column_privilege(r.rolname, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')
          )::text
      ...
      WHERE c.oid IN ('private.access_throttle'::regclass, 'private.identity_registrations'::regclass, 'private.invitation_link_witness'::regclass)
    ),
    'access_throttle true 0, identity_registrations true 0, invitation_link_witness true 0',
```

**Trigger existence assertions:** `pg_trigger t` lookups exist in `08-triggers.test.sql` l.930-945, `19-entity-immutability.test.sql` l.1267+, `39a-invitations-seeding.test.sql` l.320 (pattern: `SELECT ... FROM pg_trigger t WHERE t.tgrelid = '<table>'::regclass AND t.tgname = '<name>'`).

**No analog:** no existing pgTAP file reads `pg_stat_xact_*` or runs `EXPLAIN`. Use RESEARCH.md § Pattern 3 directly, and the Wave 0 probe to confirm the counters see nested scans (Assumption A2).

---

### `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.type.ts` (type)

**Analog:** the optional members of `SupabaseAdapterConfig` (l.65-75). One TSDoc line per member:
```ts
export interface SupabaseAdapterConfig extends AdapterConfig {
  /** The Supabase client every read and write of this adapter goes through. Required, and it belongs to one request. */
  client: SupabaseClient<Database>;
  /** Current locale for JSONB localization extraction, ... Forwarded from `AdapterSource` by `resolveAdapterConfig`, ... */
  locale?: string;
  /** Default locale fallback (from projects.default_locale). */
  defaultLocale?: string;
  /** Overrides the configured project id; for tests. ... */
  projectId?: string;
}
```
Add `verifySession?: () => Promise<{ session: Session | null; user: User | null }>` with the same TSDoc style; import `Session`, `User` as types from `@supabase/supabase-js` next to the existing `SupabaseClient` import (l.2). If a getter is added to the mixin, mirror it in the `SupabaseAdapter` interface (l.80-92) with a TSDoc line, as `projectId` is.

---

### `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.ts` (mixin)

**Analog:** the mixin's own fields and constructor (l.65-95):
```ts
  abstract class WithMixin extends base {
    readonly #supabase: SupabaseClient<Database>;
    readonly #projectId: string;
    #locale = '';
    #defaultLocale = 'en';

    constructor(...args: Array<any>) {
      super(...args);
      const config = args[0] as SupabaseAdapterConfig;
      this.#supabase = config.client;
      this.#projectId = resolveProjectId(config.projectId);
      if (config.locale) this.#locale = config.locale;
      if (config.defaultLocale) this.#defaultLocale = config.defaultLocale;
    }

    get supabase(): SupabaseClient<Database> {
      return this.#supabase;
    }
```
Add `readonly #verifySession: SupabaseAdapterConfig['verifySession']` set from `config.verifySession`, and a getter. Alternative with smaller blast radius: store it only in `SupabaseDataWriter`'s own constructor (l.186-188, which currently only calls `super(config)`), since the writer is the only consumer. Either is consistent with the codebase; the writer-only form avoids touching the four-adapter mixin.

---

### `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts` (adapter, request-response)

**Analog:** itself, `_getBasicUserData` l.369-386:
```ts
  protected async _getBasicUserData(): DWReturnType<BasicUserData> {
    // THE VERIFYING ROUND-TRIP, AND IT COMES FIRST. ... (l.370-372, rewrite per comment hygiene)
    const {
      data: { user },
      error: userError
    } = await this.supabase.auth.getUser();
    if (userError || !user) throw new Error('No active session');

    const {
      data: { session },
      error
    } = await this.supabase.auth.getSession();
    if (error || !session) throw new Error('No active session');

    // Read the VERIFIED access token's grant claim through the shared reader ...
    const grants = readGrants(session.access_token);
```
Keep the `'No active session'` error string (the forged-token test at `supabaseDataWriter.test.ts` l.954 and the layout's catch rely on it). Move today's two calls into a private `#verifyOwnSession()` (JS-private method; the class already uses the mixin's `#` fields), and branch per RESEARCH § Pattern 4. `user` must come from the same verified pair as `session`; everything below l.383 (`role`, `language`, `terms_of_use_acceptances`, `get_caller_account_state`, `addressStateOf`) stays unchanged.

---

### `apps/frontend/src/lib/api/dataProvider.ts` (selector, transform)

**Analog:** itself, l.25-28 and l.51-59:
```ts
export type AdapterSource =
  | ({ fetch: Fetch; locals: { supabase: SupabaseClient<SupabaseDatabase> } } & AdapterLocales)
  | ({ fetch: Fetch; client: SupabaseClient<SupabaseDatabase> } & AdapterLocales)
  | ({ fetch: Fetch; browser: true } & AdapterLocales);

export function resolveAdapterConfig(source: AdapterSource): SupabaseAdapterConfig {
  // Every arm forwards the same locales.
  const locales = { locale: source.locale, defaultLocale: source.defaultLocale };
  if ('locals' in source) return { ...locales, fetch: source.fetch, client: source.locals.supabase };
  if ('client' in source) return { ...locales, fetch: source.fetch, client: source.client };
  if ('browser' in source) return { ...locales, fetch: source.fetch, client: createSupabaseBrowserClient() };
  throw new Error('resolveAdapterConfig: no client source named. Pass { locals }, { client } or { browser: true }.');
}
```
Widen the locals arm to `locals: { supabase: ...; safeGetSession?: App.Locals['safeGetSession'] }` and add `verifySession: source.locals.safeGetSession` to that return only. Update the `**locals**` bullet of the TSDoc above `AdapterSource` (l.21) to say the arm also carries the request's verification. `createDataWriter` (`lib/api/dataWriter.ts` l.12-14) needs no change: it already calls `resolveAdapterConfig(source)`.

**Unit test to add** in `lib/api/dataProvider.test.ts`, copying l.24-29:
```ts
  it('takes the request-scoped client from the `locals` arm', () => {
    const client = fakeClient('per-request');
    const config = resolveAdapterConfig({ fetch: globalThis.fetch, locals: { supabase: client } });
    expect(config.client).toBe(client);
    expect(config.fetch).toBe(globalThis.fetch);
  });
```
New case: `locals: { supabase: client, safeGetSession }` -> `expect(config.verifySession).toBe(safeGetSession)`; `client` and `browser` arms -> `verifySession` undefined.

---

### `apps/frontend/src/routes/contestant/(protected)/getUserRoundTrip.test.ts` (vitest, new)

**Primary analog:** `apps/frontend/src/lib/server/admin/requireAdminIdentity.test.ts`: the only existing test that drives the **real** `SupabaseDataWriter` from a fake `App.Locals` (no `vi.mock('$lib/api/dataWriter')`).

**Fake client + locals** (l.66-131):
```ts
function localsWith({ session, verifiedUser, userCan = ..., passwordFact = { data: { password_set: true, pending_email_taken: false }, error: null }, rpc }: {...}): App.Locals {
  // The one table read the identity read makes: the caller's terms-of-use acceptance. ...
  const acceptanceRead = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn(async () => ({ data: null, error: null }))
  };
  // Only `auth`, `rpc` and that one table read are stubbed: ... the adapter-boundary guard bans naming the client's own type outside `src/lib/api/adapters/**`, so the object stays structural and is cast once, at the `App.Locals` boundary below.
  const supabase = {
    from: vi.fn(() => acceptanceRead),
    auth: {
      getSession: vi.fn(async () => ({ data: { session }, error: null })),
      getUser: vi.fn(async () =>
        verifiedUser
          ? { data: { user: verifiedUser }, error: null }
          : { data: { user: null }, error: { message: 'invalid JWT: unable to parse or verify signature' } }
      )
    },
    rpc: vi.fn(async (name: string, args?: unknown) => {
      if (name === 'get_caller_account_state') return passwordFact;
      if (name === 'get_user_entities') return { data: { entities: [] }, error: null };
      return rpc ? rpc(name, args) : userCan;
    })
  };

  return {
    supabase,
    // Follows `createSafeGetSession`: `getSession()` first, then the verifying `getUser()` round-trip, and BOTH values discarded when it errors.
    safeGetSession: async () => { ... },
    currentLocale: 'en'
  } as unknown as App.Locals;
}
```
The fake for the protected layout additionally needs `rpc('get_user_project_grants')` (only if the token holds an admin grant: `isAdminOnlyInProject`), the provider's app-settings read through `from('app_settings')`, and `rpc('get_user_entities')` for stage 5. Use a candidate-editor token so stage 2 makes no grants read.

**Token helper and `$env` mock:** `layout.server.test.ts` l.67-89 (`accessTokenFor(shapes)` = `header.${btoa(JSON.stringify({ grants }))}.signature`, built from `GrantShape` constants), and the `vi.mock('$env/dynamic/public', ...)` block from `supabaseDataWriter.test.ts` l.13-20 (the real writer resolves `PUBLIC_PROJECT_ID` at construction).

**Driving the load:** `layout.server.test.ts` l.90-160 (`FakeEvent` type, `runLoad = load as unknown as LoadFn`, `makeEvent` with `cookies`, `fetch`, `locals`, `params`, `request`, `url`). Do **not** copy its `vi.mock('$lib/api/dataWriter')` / `vi.mock('$lib/api/dataProvider')` (l.53-54): the point of this test is the real writer. `sessionProjectionLoad` is `apps/frontend/src/lib/server/auth/accountLoads.ts` l.73-80 (`({ locals }) => locals.safeGetSession()`), re-exported as `load` by `routes/contestant/+layout.server.ts`.

**Count assertion:** `expect(fakeClient.auth.getUser).toHaveBeenCalledTimes(1)` (style of `onlyRpcArguments`, `supabaseDataWriter.test.ts` l.130-133).

#### Pitfall for the planner: the adapter-boundary lint rule
`apps/frontend/eslint.config.mjs` l.310-318 bans `^\$lib/(supabase|api/adapters)(/|$)` and `^@supabase/` imports in every file outside `ADAPTER_BOUNDARY_ALLOWLIST` (l.19-40), tests included, and l.333+ bans the member expression `.supabase`. RESEARCH § Pattern 5 says "Build `createSafeGetSession(fake)` (real)", but a test under `src/routes/contestant/(protected)/` **cannot import `$lib/supabase/safeGetSession`**. `requireAdminIdentity.test.ts` l.23 hits the same rule and transcribes `safeGetSession` by hand, which drops the memo, and the memo is exactly what PERF-03 measures. Two options:
1. **Place the count test inside the allowlist**, e.g. `apps/frontend/src/lib/api/adapters/supabase/getUserRoundTrip.test.ts` or `apps/frontend/src/lib/supabase/getUserRoundTrip.test.ts`. There it may import `createSafeGetSession` (allowlisted files are exempt from the guard) and reach the route's `load` and `sessionProjectionLoad` by import path. Recommended: it keeps the real memo under test.
2. Keep it under `routes/` and transcribe a memoising `safeGetSession` (weaker: the test then pins a copy, not the real memo).
Also avoid writing `locals.supabase` or `x.supabase` in a routes test (member-expression ban); object-literal keys `supabase: ...` are fine (as in `layout.server.test.ts` l.150).

---

### `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts` (add cases)

**Analog:** itself.

Writer construction (l.296-304), new variant passes `verifySession`:
```ts
  beforeEach(() => {
    mockSupabase = createMockSupabaseClient();
    const config: SupabaseAdapterConfig = {
      fetch: vi.fn(),
      client: asSupabaseMock(mockSupabase)
    };
    writer = new SupabaseDataWriter(config);
```

Verified-session stub (l.163-178):
```ts
function mockVerifiedSession(client: MockClient, { user, grants }: { user: Record<string, unknown>; grants: Array<Record<string, unknown>> }): void {
  const accessToken = `header.${btoa(JSON.stringify({ grants }))}.signature`;
  client.auth.getUser.mockResolvedValue({ data: { user }, error: null });
  client.auth.getSession.mockResolvedValue({ data: { session: { user, access_token: accessToken } }, error: null });
}
```

Forged-token case to mirror for the `verifySession` path (l.935-957): `verifySession` resolves `{ session: null, user: null }` while `mockSupabase.auth.getSession` returns a forged global-admin token -> `rejects.toThrow('No active session')` and `expect(mockSupabase.auth.getSession).not.toHaveBeenCalled()`, `expect(mockSupabase.auth.getUser).not.toHaveBeenCalled()`. Second negative control: `verifySession` returns a candidate token, storage holds a forged admin token -> `result.role` is `'contestant'`. RPC answers by name via `mockAccountReads` (l.800-815).

## Shared Patterns

### Definer function hygiene (all SQL functions)
**Source:** `schema/506-invitation-rpcs.sql` l.653-678, l.808-833
**Apply to:** `private.sync_identity_match_value`, rewritten `identity_account_find`, `email_holds_grant_in_project`, `caller_pending_email_taken`
- `SET search_path = ''` with fully qualified names (`auth.users`, `private.…`, `public.grants`).
- A banner comment that states *why* `SECURITY DEFINER` (e.g. "SECURITY DEFINER because it reads auth.users, which no API role can." 301 l.951).
- `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated[, service_role]` right after the definition; trigger functions carry the "Not an RPC" comment.

### Private table hygiene
**Source:** `schema/506-invitation-rpcs.sql` l.629-645 and l.1275-1294
**Apply to:** `private.identity_match_values`
`ENABLE ROW LEVEL SECURITY`, no policy, `REVOKE ALL ... FROM PUBLIC, anon, authenticated, service_role`; FK covered by an index (here, the PK) for `lint-schema.mjs`'s unindexed-FK advisor.

### Schema change = three parts in one commit
**Source:** `apps/supabase/README.md` l.26-50
`schema/` edit + `migrations/0000N_<name>.sql` (WHAT IT ADDS/CHANGES + WHAT IT LEAVES) + manifest line with sha256; then `yarn check:schema-equivalence`, `yarn db:types`, `yarn db:lint:sql`.

### The one verification path (frontend)
**Source:** `apps/frontend/src/lib/supabase/safeGetSession.ts` (`createSafeGetSession`, memo per access token, `endRequest`); `apps/frontend/src/lib/server/admin/requireAdminIdentity.ts` l.20-22 ("`locals.safeGetSession()` ... is this codebase's ONE verification path")
**Apply to:** `_getBasicUserData`, `resolveAdapterConfig`
Claims are read only from the `session` of a verified `{ session, user }` pair; never from a bare `getSession()`.

### Fake Supabase clients in vitest
**Source:** `supabaseDataWriter.test.ts` l.66-112 (`createMockSupabaseClient`, `asSupabaseMock` cast with a `// reason:` comment, l.152-155), `requireAdminIdentity.test.ts` l.66-131 (structural client cast once at `App.Locals`)
**Apply to:** the count test and new writer cases. Mock `$env/dynamic/public` before imports wherever the real adapter is constructed.

### Comment hygiene
No historical narrative, no `.planning` paths or D-NN ids in code/SQL comments; the rewritten l.370-372 comment in `supabaseDataWriter.ts` and the 506 header sentence about trimming must describe the code as it is.

## No Analog Found

| File / part | Role | Data Flow | Reason |
|-------------|------|-----------|--------|
| Trigger on `auth.users` (part of 506 + the `*_account_lookup_indexes.sql` migration) | trigger | event-driven | No trigger on any `auth.*` table exists in `schema/`. Use the `cleanup_access_throttle_on_delete` shape plus RESEARCH § Pattern 2; the risk notes in RESEARCH Pitfall 4 apply. |
| Index-use assertions in `60-account-lookup-indexes.test.sql` | test | n/a | No pgTAP file uses `pg_stat_xact_all_tables` or `EXPLAIN`. Use RESEARCH § Pattern 3; confirm in the Wave 0 probe. |
| Backfill `INSERT ... SELECT` in the `*_account_lookup_indexes.sql` migration | migration | batch | Migrations 00002-00005 contain no data backfill. Plain `INSERT INTO private.identity_match_values ... SELECT ... FROM auth.users WHERE ... IS NOT NULL`, placed after the trigger is created (the trigger does not fire for this insert, which targets the side table). |

## Metadata

**Analog search scope:** `apps/supabase/supabase/{schema,migrations,tests/database}`, `apps/supabase/README.md`, `apps/frontend/src/lib/{api,supabase,server/admin,server/auth}`, `apps/frontend/src/routes/contestant`, `apps/frontend/src/routes/admin/(protected)`, `apps/frontend/eslint.config.mjs`, `apps/frontend/src/app.d.ts`
**Files scanned:** ~25 read or grepped
**Pattern extraction date:** 2026-11-28
