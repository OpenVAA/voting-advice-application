/**
 * @openvaa/dev-seed SupabaseAdminClient — bulk-write surface for dev data seeding.
 *
 * The tests/ file `tests/tests/utils/supabaseAdminClient.ts` subclasses this base with the E2E harness's auth, email and query helpers. The Auth-user primitives both it and `load-accounts` need (listing every user, registering a user with its grants under a rollback, recording a terms-of-use acceptance) live here.
 *
 * Env-var handling: a client constructed without a URL or a key reads `SUPABASE_URL` and `SUPABASE_SECRET_KEY` when the constructor runs, which lets the tests/ E2E harness construct a client with no arguments. Either variable unset or blank throws, naming it; there is no fallback URL and no fallback key. The Writer (packages/dev-seed/src/writer.ts) also enforces that `SUPABASE_URL` is present; `createServiceRoleClient`, which this constructor calls, enforces that the URL it hands to `createClient` is local (see `./localSupabaseUrl`). Pure generators never construct this client, so `yarn test:unit` needs no env fixture.
 *
 * Bulk-import routing note: `bulk_import` RPC's `processing_order` accepts exactly 11 of 16 non-system tables. `accounts`, `projects`, `feedback`, `constituency_group_constituencies`, `election_constituency_groups` are NOT in that list. The two join tables arrive as link keys of `elections` and `constituency_groups` items, which `bulk_import` writes before any nomination and `bulkImport` below sends; callers route the other three elsewhere (writer strips accounts/projects, feedback via direct upsert). This file does not enforce the routing — it is a thin RPC wrapper.
 */

import { fetchAllRows, SETTINGS_REPLACED_WHOLE, STORED_IMAGE_CACHE_CONTROL } from '@openvaa/app-shared';
import { createClient } from '@supabase/supabase-js';
import { planImportCalls, sumImportResults } from './bulkCalls';
import { assertLocalSupabaseUrl } from './localSupabaseUrl';
import { importLinkFor, planLinks } from './template/linkSentinels';
import {
  ANSWERS_BY_EXTERNAL_ID_KEY,
  COLLECTION_NON_COLUMNS,
  FIELD_MAP,
  NON_COLUMN_FIELDS,
  resolveCollectionName
} from './template/permittedKeys';
import type { Enums } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BulkDeleteCollections, TeardownRow } from './bulkCalls';
import type { TeardownTable } from './cli/teardown';
import type { LocalityGuardOptions } from './localSupabaseUrl';
import type { JsonbRefTable, LinkPlanEntry } from './template/linkSentinels';

/**
 * Stable UUID for the default test project, from seed.sql.
 */
export const TEST_PROJECT_ID = '00000000-0000-0000-0000-000000000001';

/**
 * The fixed project the E2E suite owns.
 *
 * Deliberately distinct from {@link TEST_PROJECT_ID}: a harness sharing the default project reads and writes the same rows a local development session does, which is the condition per-project scoping exists to remove. The value is committed rather than configured so the harness is correct with no environment set up at all.
 *
 * It is NOT the default of the constructor below. Applying it there would re-point every argument-less client in the repository, `yarn db:seed` included.
 */
export const E2E_PROJECT_ID = '00000000-0000-0000-0000-0000000000e2';

/**
 * The account the E2E project belongs to.
 *
 * Distinct from the default account for the reason {@link E2E_PROJECT_ID} is distinct from the default project: an account grant the suite writes on its project's account must not reach the default project. {@link SupabaseAdminClient.ensureProject} creates the row and attaches the E2E project to it.
 */
export const E2E_ACCOUNT_ID = '00000000-0000-0000-0000-0000000000e2';

/**
 * The extensions a branding asset may have.
 */
export type BrandingAssetExtension = 'woff2' | 'svg' | 'png';

/** The content type each branding asset extension is stored with. */
const BRANDING_CONTENT_TYPES: Readonly<Record<BrandingAssetExtension, string>> = {
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  png: 'image/png'
};

/** The page size of a storage listing. */
const STORAGE_LIST_PAGE = 1000;

/** Canonical 8-4-4-4-12 lower-case hexadecimal uuid. */
const CANONICAL_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The account row every project created by {@link SupabaseAdminClient.ensureProject} is attached to, except the E2E project, which belongs to {@link E2E_ACCOUNT_ID}.
 *
 * `seed.sql` inserts it unconditionally, so it is present in any database migrations have run against.
 */
const DEFAULT_ACCOUNT_ID = '00000000-0000-0000-0000-000000000001';

/**
 * Resolve the project id the E2E harness targets.
 *
 * Returns {@link E2E_PROJECT_ID} when `E2E_PROJECT_ID` is unset or blank — the variable is an override, not a requirement. An override is trimmed and lower-cased before use, and is rejected in two cases:
 *
 *   - it equals {@link TEST_PROJECT_ID}, which would put the harness back inside the default project while every log line claimed otherwise;
 *   - it is not a canonical uuid, which reaches the database as a malformed-input error at the first query rather than at the point the value was chosen.
 *
 * @returns the resolved project id, lower-cased.
 * @throws Error when the override collides with the default project or is not a canonical uuid.
 */
export function resolveE2eProjectId(): string {
  const raw = (process.env.E2E_PROJECT_ID ?? '').trim().toLowerCase();
  if (raw === '') return E2E_PROJECT_ID;
  if (raw === TEST_PROJECT_ID) {
    throw new Error(
      `E2E_PROJECT_ID is set to ${TEST_PROJECT_ID}, which is the default project. The E2E suite must ` +
        'own a project of its own; sharing the default project means its data and a local ' +
        "development session's data are the same rows. Unset E2E_PROJECT_ID to use the committed " +
        `default (${E2E_PROJECT_ID}), or set it to some other uuid.`
    );
  }
  if (!CANONICAL_UUID.test(raw)) {
    throw new Error(
      `E2E_PROJECT_ID is set to '${raw}', which is not a canonical uuid. Expected the ` +
        '8-4-4-4-12 hexadecimal form, e.g. ' +
        `${E2E_PROJECT_ID}. Unset the variable to use that committed default.`
    );
  }
  return raw;
}

/** Users read per page when listing every Auth user. A page shorter than this is the last. */
export const AUTH_USERS_PAGE_SIZE = 200;

/** An Auth user as the listing returns it, narrowed to the fields the callers read. */
export interface AuthUserRow {
  id: string;
  email?: string;
  app_metadata?: Record<string, unknown>;
}

/**
 * Read the secret key of the Supabase stack from the process environment as it is when this is called.
 *
 * Both dev-seed CLIs and the E2E harness authenticate with it, acting as the `service_role` role. Call it where the key is needed, not at module load: a CLI loads the repo-root `.env` after its imports are evaluated.
 *
 * @returns `SUPABASE_SECRET_KEY`, trimmed.
 * @throws Error when `SUPABASE_SECRET_KEY` is unset or blank. The message names the variable, the retired `SUPABASE_SERVICE_ROLE_KEY` it replaces, and the `SECRET_KEY` line of `yarn workspace @openvaa/supabase supabase status -o env` as the local value.
 */
export function supabaseSecretKey(): string {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error(
      'SUPABASE_SECRET_KEY is required but not set. ' +
        'It replaces SUPABASE_SERVICE_ROLE_KEY, which is no longer read: rename that variable. ' +
        'For a local stack the value is the SECRET_KEY line of `yarn workspace @openvaa/supabase supabase status -o env`.'
    );
  }
  return key;
}

/**
 * Result of a find operation.
 *
 * Consumed by the `findData` helper that lives in the tests/ subclass; re-exported from here so tests/ can `export type { FindDataResult } from '@openvaa/dev-seed'`.
 */
export interface FindDataResult {
  type: 'success' | 'failure';
  data?: Array<Record<string, unknown>>;
  cause?: string;
}

/** The entity tables an invitation's promise can name. */
export type InvitationTargetType = Enums<'entity_type'>;

/** The fields every item of an invitation batch may carry, whatever its scope. */
interface InvitationSeedCommon {
  /** The invited address. An item without one gets a generated code. */
  email?: string;
  /** An ISO timestamp after which the invitation cannot be claimed. Absent means it does not expire. */
  expires_at?: string;
}

/**
 * The parent of a nomination an invitation states: none, an organization's or an alliance's nomination in the same contest, a name the invitee asked for, or the stored parent of a nomination named by its `id`.
 */
export type InvitationNominationParent =
  | { kind: 'none' }
  | { kind: 'entity'; entity_type: 'organization' | 'alliance'; entity_id: string }
  | { kind: 'other'; name: string }
  | { kind: 'keep' };

/** A JSON object, the one shape besides null that `create_invitations` takes for a nomination's localized and presentation columns. */
type InvitationNominationObject = Record<string, unknown>;

/** The columns of {@link InvitationNominationSeed} besides its `id` and `parent`. */
interface InvitationNominationSeedBase {
  election_id: string;
  constituency_id: string;
  /** An integer; absent means the election's current round. */
  election_round?: number;
  election_symbol?: string | null;
  confirmed: boolean;
  name?: InvitationNominationObject | null;
  short_name?: InvitationNominationObject | null;
  info?: InvitationNominationObject | null;
  color?: InvitationNominationObject | null;
  image?: InvitationNominationObject | null;
  /** An integer or null. */
  sort_order?: number | null;
  subtype?: string | null;
  external_id?: string | null;
  /** Written over the stored custom data key by key. It may not carry `requestedParentOrganization`, which only a parent of kind `other` sets. */
  custom_data?: Record<string, unknown>;
}

/**
 * One nomination of the invited entity, in the keys `create_invitations` reads. Every id is a uuid of the batch's project.
 *
 * An object with an `id` updates that nomination of the invited entity, and a column it does not state keeps its stored value; an object without one creates a nomination. `confirmed` is stated on every object.
 */
export type InvitationNominationSeed = InvitationNominationSeedBase &
  (
    | {
        /** A nomination of the invited entity to update. */
        id: string;
        parent: InvitationNominationParent;
      }
    | {
        id?: never;
        /** A created nomination has no stored parent to keep. */
        parent: Exclude<InvitationNominationParent, { kind: 'keep' }>;
      }
  );

/** A promise on one entity, named by exactly one of its row id and its `external_id` in the project. */
export type EntityInvitationSeedItem = InvitationSeedCommon & {
  /** `entity` is the SQL function's default scope. */
  scope?: 'entity';
  /** The promised role; the SQL function defaults it to `editor`, the one role an entity-scope invitation can promise. */
  role?: 'editor';
} & (
    | {
        target_type: 'candidate' | 'organization';
        /** Nominations of the invited entity, created or updated in the same call and never deleted. Every id in them is a uuid. */
        nominations?: ReadonlyArray<InvitationNominationSeed>;
      }
    | {
        target_type: 'faction' | 'alliance';
        /** A faction or an alliance holds no nominations an invitation states. */
        nominations?: never;
      }
  ) &
  ({ target_id: string; external_id?: never } | { external_id: string; target_id?: never });

/** A promise on the project the batch is seeded in. The project is always the client's own, so the item names no target. */
export type ProjectInvitationSeedItem = InvitationSeedCommon & {
  scope: 'project';
  /** The promised role; the SQL function defaults it to `editor`. */
  role?: Enums<'grant_role_type'>;
  target_type?: never;
  target_id?: never;
  external_id?: never;
};

/** One item of the batch `create_invitations` reads, with the keys it reads them under. */
export type InvitationSeedItem = EntityInvitationSeedItem | ProjectInvitationSeedItem;

/** One element of the array `create_invitations` returns, in the order of the items. */
export interface SeededInvitation {
  id: string;
  scope: Extract<Enums<'grant_scope_type'>, 'project' | 'entity'>;
  target_type: InvitationTargetType | null;
  target_id: string;
  role: Enums<'grant_role_type'>;
  /** The invited address, trimmed and lower-cased; null on a code invitation. */
  email: string | null;
  expires_at: string | null;
  /** The generated code as `XXXX-XXXX-XXXX`; null on an email invitation. */
  code: string | null;
  /** Whether the invited entity is confirmed after the call; null on a project-scope item. */
  entity_confirmed: boolean | null;
  /** What the call did with the item's nominations; present only when the item states them. */
  nominations?: SeededInvitationNominations;
}

/** The counts of one item's nominations the call wrote, left as they were, or created as a parent's. */
export interface SeededInvitationNominations {
  inserted: number;
  updated: number;
  unchanged: number;
  /** Parent nominations the call created for a stated parent entity that had none in the contest. */
  parents_created: number;
}

/** Options of `SupabaseAdminClient.createInvitations`. */
export interface CreateInvitationsOptions {
  /** Whether the call confirms each named entity of the batch; `true` when absent. It never unconfirms one. */
  confirmEntity?: boolean;
}

/**
 * Convert a camelCase field name to snake_case using FIELD_MAP, or fall through as-is if already snake_case.
 *
 * `FIELD_MAP` and `resolveCollectionName` now live in `./template/permittedKeys`, which derives the permitted-key sets from them.
 * Keeping a second copy here would let the map that renames keys drift from the map that decides which keys are legal.
 */
function resolveFieldName(field: string): string {
  // `Object.hasOwn`, not `??`: `FIELD_MAP` is a plain object literal, so a bare index also saw inherited members and `resolveFieldName('toString')` returned `Object.prototype.toString` — a function used one line later as a column name. Same defect and same fix as `resolveCollectionName`; `field` is template-controlled data here too.
  return Object.hasOwn(FIELD_MAP, field) ? FIELD_MAP[field] : field;
}

/**
 * The {@link SETTINGS_REPLACED_WHOLE} paths that `settings` names, each as a payload that sets only that path to `null`.
 *
 * `jsonb_recursive_merge` replaces a non-object base whole, so merging one of these payloads before the settings themselves makes the stored value at that path exactly the one `settings` states.
 */
function replacedWholeClearPayloads(settings: Record<string, unknown>): Array<Record<string, unknown>> {
  const payloads: Array<Record<string, unknown>> = [];
  for (const path of SETTINGS_REPLACED_WHOLE) {
    const segments = path.split('.');
    let node: unknown = settings;
    let named = true;
    for (const segment of segments) {
      if (!node || typeof node !== 'object' || Array.isArray(node) || !Object.hasOwn(node, segment)) {
        named = false;
        break;
      }
      node = (node as Record<string, unknown>)[segment];
    }
    if (!named || node === undefined) continue;
    let payload: unknown = null;
    for (const segment of [...segments].reverse()) payload = { [segment]: payload };
    payloads.push(payload as Record<string, unknown>);
  }
  return payloads;
}

/**
 * Read a row's answer payload — under {@link ANSWERS_BY_EXTERNAL_ID_KEY} and no other spelling.
 *
 * ⚠ **`row.answers_by_external_id` is NOT a second legal spelling, and there is deliberately no fallback to it here.** It is not functional in either direction:
 *
 *  - it is not a column, and it is absent from `COLUMN_MAP` / `PROPERTY_MAP`, so `bulkImport`'s strip loop did not recognise it and forwarded it to the RPC as a nonexistent column — `_bulk_upsert_record` rejects the whole row with `column "answers_by_external_id" of relation "candidates" does not exist`;
 *  - and it is on neither side of the permission split, so Pass 0 (which runs above Pass 1 in `Writer.write`) throws on it first.
 *
 * A row carrying it therefore never reaches this method by any path. Reading it here would be worse than dead code: it would advertise a second legal spelling that the guard rejects and the RPC cannot accept. The key is derived from `NON_COLUMN_FIELD_LIST`'s sole member rather than written twice as a literal, so the spelling this reads and the spelling the guard permits are the same string by construction.
 */
function readAnswersByExternalId(row: Record<string, unknown>): Record<string, unknown> | undefined {
  return row[ANSWERS_BY_EXTERNAL_ID_KEY] as Record<string, unknown> | undefined;
}

/**
 * The two `external_id`-lookup failure messages, verbatim.
 *
 * These are the operator-facing contract: triage greps for `linkQuestionScopes: failed to find <noun>`. Held as separate literals — rather than one interpolated `${noun}` — so each stays greppable in the source. Changing a word here changes nothing functionally and breaks triage.
 */
const LINK_LOOKUP_ERRORS: Record<JsonbRefTable, (id: string, m: string) => string> = {
  elections: (id, m) => `linkQuestionScopes: failed to find election ${id}: ${m}`,
  constituencies: (id, m) => `linkQuestionScopes: failed to find constituency ${id}: ${m}`
};

/** A table {@link SupabaseAdminClient.resolveExternalId} reads a row id from. */
type ExternalIdTable = JsonbRefTable | 'candidates' | 'organizations';

/**
 * The failure message of an `external_id` lookup: prefixed by the caller when one is named, else the table's `LINK_LOOKUP_ERRORS` message.
 */
function lookupErrorMessage({
  table,
  externalId,
  caller,
  message
}: {
  table: ExternalIdTable;
  externalId: string;
  caller?: string;
  message: string;
}): string {
  if (caller !== undefined) return `${caller}: failed to find ${table} row ${externalId}: ${message}`;
  if (table === 'elections' || table === 'constituencies') return LINK_LOOKUP_ERRORS[table](externalId, message);
  return `resolveExternalId: failed to find ${table} row ${externalId}: ${message}`;
}

/**
 * Build a supabase-js client with the secret key, acting as the `service_role` role, behind the locality guard.
 *
 * The URL goes through {@link assertLocalSupabaseUrl} before `createClient` runs, so a non-local host is refused and nothing is created, unless `options.allowRemote` is set or `DEV_SEED_ALLOW_REMOTE=1` is in the environment. The client neither refreshes nor persists a session.
 *
 * Every service-role client in `packages/dev-seed/src` and `tests/` comes from here: the {@link SupabaseAdminClient} constructor and the E2E specs that need a raw client both call it. `tests/serviceRoleClientCallSites.test.ts` fails when a second supabase-js client construction appears in either tree.
 *
 * @param url - the Supabase URL.
 * @param secretKey - the secret key.
 * @param options - locality guard options.
 * @returns the supabase-js client.
 * @throws Error when the URL is not local and neither opt-out is set.
 */
export function createServiceRoleClient(
  url: string,
  secretKey: string,
  options: LocalityGuardOptions = {}
): SupabaseClient {
  assertLocalSupabaseUrl(url, options);
  return createClient(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

/**
 * Admin-client base for the dev-seed package.
 *
 * Narrow bulk-write surface: bulkImport, bulkDelete, createInvitations, importAnswers, linkQuestionScopes, updateAppSettings; and the Auth-user primitives: listAuthUsers, registerEntityEditor, deleteAuthUser, with the protected helpers behind them. The email and E2E query helpers live in the tests/ subclass.
 *
 * `client` and `projectId` are `protected` (not `private`) so the tests/subclass can reuse the Supabase REST client for its auth helpers without re-creating a second client.
 */
export class SupabaseAdminClient {
  protected client: SupabaseClient;
  protected projectId: string;

  /**
   * Create the service-role client.
   *
   * @param url - Supabase URL; defaults to `SUPABASE_URL` as read when the constructor runs.
   * @param secretKey - secret key, acting as the `service_role` role; defaults to {@link supabaseSecretKey}, which reads `SUPABASE_SECRET_KEY` when the constructor runs.
   * @param projectId - project every scoped query targets; defaults to {@link TEST_PROJECT_ID}.
   * @param options - locality guard options. The resolved URL must be local unless `allowRemote` is set or `DEV_SEED_ALLOW_REMOTE=1` is in the environment.
   * @throws Error when no `url` is passed and `SUPABASE_URL` is unset or blank.
   * @throws Error when no `secretKey` is passed and `SUPABASE_SECRET_KEY` is unset or blank.
   * @throws Error when the resolved URL is not local and neither opt-out is set. Nothing is created in that case.
   */
  constructor(url?: string, secretKey?: string, projectId?: string, options: LocalityGuardOptions = {}) {
    const resolvedUrl = (url ?? process.env.SUPABASE_URL)?.trim();
    if (!resolvedUrl) {
      throw new Error(
        'SUPABASE_URL is not set: export it or set it in the repository root .env (the local stack is http://127.0.0.1:54321).'
      );
    }
    this.client = createServiceRoleClient(resolvedUrl, secretKey ?? supabaseSecretKey(), options);
    this.projectId = projectId ?? TEST_PROJECT_ID;
  }

  /**
   * The service-role supabase-js client this admin client reads and writes through, for a caller whose reads have no method here.
   */
  get supabase(): SupabaseClient {
    return this.client;
  }

  // ---------------------------------------------------------------------------
  // Bulk data operations
  // ---------------------------------------------------------------------------

  /**
   * Bulk import data via the bulk_import RPC.
   *
   * A dataset of at most `BULK_CALL_MAX_ROWS` rows is sent in one call, one transaction. A larger one is sent in several calls planned by `planImportCalls` (`./bulkCalls`), each its own transaction, so that no call outlasts a hosted `statement_timeout`; a failed call leaves the calls before it committed. Re-running the same seed is safe either way: `bulk_import` upserts by external id.
   *
   * @param data - Object mapping collection names to arrays of records to import
   * @returns The bulk_import result JSON with created/updated counts per collection, summed across the calls
   * @throws Error if a call fails, naming the call and how many there were when there were several
   */
  async bulkImport(data: Record<string, Array<unknown>>): Promise<Record<string, unknown>> {
    // `NON_COLUMN_FIELDS` and `COLLECTION_NON_COLUMNS` (`./template/permittedKeys`) declare what is stripped, beside the permission decision.
    //
    // ⚠ `elections.constituencyGroups` / `.constituency_groups` and `constituency_groups.constituencies` are stripped here, but `LINK_SENTINELS` is the authority for whether they are PERMITTED. See the note on `COLLECTION_NON_COLUMN_LIST` in `./template/permittedKeys`.
    //
    // An election's constituency groups and a constituency group's constituencies, under any key form `LINK_SENTINELS` accepts, are sent as the item's `bulk_import` link key (`importLinkFor`), so `bulk_import` writes both join tables before it writes a nomination.

    // The four entity tables and `nominations` carry `confirmed boolean NOT NULL DEFAULT false`, and `confirmed` is a term of public read, so a seeded row that states nothing is given `confirmed: true`; an explicit value from a template is kept, so a template can seed an unconfirmed control.
    //
    // For `candidates`, as for the other three entity tables, this default is the whole entity-side condition of public read: a row that is confirmed, reached by a confirmed nomination and in a project open for voters is visible to the voter app's anon client. A template that must keep an entity hidden states `confirmed: false` on the row, as `e2e/base` does for its `ca-aa-hidden` and `ca-aa-unregistered` controls.
    //
    // Before adding a table to this set, read that table's anon policy: the default is sufficient only where `confirmed` is the one row-state term the policy reads.
    const CONFIRMABLE_TABLES = new Set(['organizations', 'candidates', 'factions', 'alliances', 'nominations']);

    const cleaned: Record<string, Array<unknown>> = {};
    for (const [collection, records] of Object.entries(data)) {
      // Convert collection name to snake_case table name
      const tableName = resolveCollectionName(collection);
      // Own-property lookup for the same reason as `resolveFieldName` above: `COLLECTION_NON_COLUMNS` is an `Object.fromEntries` result and `tableName` is template-controlled, so a bare index could hand back an inherited member and `extraStrip?.has(key)` would throw a TypeError instead of stripping.
      const extraStrip = Object.hasOwn(COLLECTION_NON_COLUMNS, tableName)
        ? COLLECTION_NON_COLUMNS[tableName]
        : undefined;
      const isConfirmable = CONFIRMABLE_TABLES.has(tableName);
      cleaned[tableName] = (records as Array<Record<string, unknown>>).map((record) => {
        const stripped: Record<string, unknown> = {};
        // Nominations are polymorphic: only one entity FK allowed (candidate OR organization).
        // When a candidate nomination has an 'organization' field (the candidate's organization), strip it to avoid check constraint violation. But for organization nominations (no 'candidate' field), keep 'organization' as it's the nominated entity.
        const isNomination = tableName === 'nominations';
        const hasCandidateRef = isNomination && ('candidate' in record || 'candidateExternalId' in record);
        for (const [key, value] of Object.entries(record)) {
          if (key.startsWith('_') || NON_COLUMN_FIELDS.has(key) || extraStrip?.has(key)) continue;
          if (isNomination && key === 'organization' && hasCandidateRef) continue;
          // Convert camelCase property to snake_case column
          const snakeKey = resolveFieldName(key);
          // Convert nested relationship reference objects: {externalId: "..."} → {external_id: "..."}
          if (
            value &&
            typeof value === 'object' &&
            !Array.isArray(value) &&
            'externalId' in (value as Record<string, unknown>)
          ) {
            stripped[snakeKey] = { external_id: (value as Record<string, unknown>).externalId };
          } else {
            stripped[snakeKey] = value;
          }
        }
        if (isConfirmable && !('confirmed' in stripped)) {
          stripped.confirmed = true;
        }
        const link = importLinkFor(tableName, record);
        if (link) stripped[link.key] = link.refs;
        return stripped;
      });
    }
    const calls = planImportCalls(cleaned);
    const results: Array<Record<string, unknown>> = [];
    for (const [index, payload] of calls.entries()) {
      const { data: result, error } = await this.client.rpc('bulk_import', {
        p_data: payload as Record<string, unknown>
      });
      if (error) {
        const committed =
          index === 0
            ? 'nothing is committed'
            : index === 1
              ? 'call 1 is committed'
              : `calls 1 to ${index} are committed`;
        const position = calls.length > 1 ? ` (call ${index + 1} of ${calls.length}; ${committed})` : '';
        throw new Error(`bulkImport failed: ${error.message}${position}`);
      }
      results.push(result as Record<string, unknown>);
    }
    return calls.length === 1 ? results[0] : sumImportResults(results);
  }

  /**
   * Bulk delete data via the bulk_delete RPC.
   *
   * @param collections - Object mapping collection names to deletion criteria
   * @returns The bulk_delete result JSON with deleted counts per collection
   * @throws Error if the RPC call fails
   */
  async bulkDelete(collections: BulkDeleteCollections): Promise<Record<string, unknown>> {
    const { data: result, error } = await this.client.rpc('bulk_delete', {
      p_data: {
        project_id: this.projectId,
        collections
      }
    });
    if (error) throw new Error(`bulkDelete failed: ${error.message}`);
    return result as Record<string, unknown>;
  }

  // ---------------------------------------------------------------------------
  // Invitations
  // ---------------------------------------------------------------------------

  /**
   * Seed a batch of invitations in this client's project through the `create_invitations` RPC.
   *
   * The whole batch is one transaction: a refused item, a duplicate or an unknown `external_id` fails the call and no row of the batch is written. When `confirmEntity` is true, the default, the call confirms each named entity of the batch that has a name; when it is false it confirms none, and it never unconfirms one. An item's nominations are created or updated, never deleted.
   *
   * The `code` of a returned element is the only place the plaintext of a generated code exists: the table holds its hash, which no role can read back. A caller that needs the code keeps it from this return value.
   *
   * @param items - the invitations to seed, in the keys the SQL function reads.
   * @param options - `confirmEntity`: whether the call confirms the named entities; `true` when absent.
   * @returns one element per item, in order.
   * @throws Error naming the database error's code and nothing else. The database's message and details can quote a row, and a row holds an invitee's address.
   */
  async createInvitations(
    items: ReadonlyArray<InvitationSeedItem>,
    { confirmEntity = true }: CreateInvitationsOptions = {}
  ): Promise<Array<SeededInvitation>> {
    const { data, error } = await this.client.rpc('create_invitations', {
      p_project_id: this.projectId,
      p_invitations: items,
      p_confirm_entity: confirmEntity
    });
    if (error) throw new Error(`createInvitations failed with database error ${error.code ?? 'unknown'}`);
    return (data ?? []) as Array<SeededInvitation>;
  }

  // ---------------------------------------------------------------------------
  // Answer import with question UUID resolution
  // ---------------------------------------------------------------------------

  /**
   * Import answers from dataset entries that use `answersByExternalId`.
   *
   * After bulk_import creates questions, candidates, and organizations, this method resolves question external_ids to UUIDs, builds the `answers` JSONB, and updates each answer-bearing entity record. BOTH candidates AND organizations carry an `answers` JSONB column and may declare `answersByExternalId` (the org path backs `matching.organizationMatching=answersOnly`).
   *
   * @param data - The same dataset passed to bulkImport, containing candidates
   *   and/or organizations with `answersByExternalId` fields
   */
  async importAnswers(data: Record<string, Array<unknown>>): Promise<void> {
    // Both `candidates` AND `organizations` carry an `answers` JSONB column (apps/supabase/.../schema/105-answers.sql) and can declare `answersByExternalId` in a template. The org path matters for `matching.organizationMatching=answersOnly` where an organization is matched on its OWN answers. The two tables share the same (external_id, answers, project_id) shape, so we generalise over both.
    const answerSources: Array<{ table: 'candidates' | 'organizations'; rows: Array<Record<string, unknown>> }> = [];
    const candidates = data.candidates as Array<Record<string, unknown>> | undefined;
    if (candidates) answerSources.push({ table: 'candidates', rows: candidates });
    const organizations = data.organizations as Array<Record<string, unknown>> | undefined;
    if (organizations) answerSources.push({ table: 'organizations', rows: organizations });

    if (answerSources.length === 0) return;

    // Collect all question external_ids referenced across all answer-bearing rows
    const questionExtIds = new Set<string>();
    for (const { rows } of answerSources) {
      for (const row of rows) {
        const answersByExtId = readAnswersByExternalId(row);
        if (!answersByExtId) continue;
        for (const extId of Object.keys(answersByExtId)) {
          questionExtIds.add(extId);
        }
      }
    }

    if (questionExtIds.size === 0) return;

    // Query question UUIDs by external_id
    const { data: questions, error: qError } = await this.client
      .from('questions')
      .select('id, external_id')
      .in('external_id', [...questionExtIds])
      .eq('project_id', this.projectId);

    if (qError) throw new Error(`importAnswers: failed to query questions: ${qError.message}`);
    if (!questions || questions.length === 0) {
      throw new Error(`importAnswers: no questions found for external_ids: ${[...questionExtIds].join(', ')}`);
    }

    // Build external_id -> UUID map
    const extIdToUuid = new Map<string, string>();
    for (const q of questions) {
      extIdToUuid.set(q.external_id, q.id);
    }

    // For each answer-bearing row (candidate or organization), build the UUID-keyed answers JSONB and update the matching entity row.
    for (const { table, rows } of answerSources) {
      for (const row of rows) {
        const answersByExtId = readAnswersByExternalId(row);
        if (!answersByExtId) continue;

        const entityExtId = (row.externalId ?? row.external_id) as string;
        if (!entityExtId) continue;

        // Build answers JSONB keyed by question UUID
        const answers: Record<string, unknown> = {};
        for (const [extId, answer] of Object.entries(answersByExtId)) {
          const uuid = extIdToUuid.get(extId);
          if (uuid) {
            answers[uuid] = answer;
          }
        }

        // Look up the entity id by external_id
        const { data: entityRow, error: eError } = await this.client
          .from(table)
          .select('id')
          .eq('external_id', entityExtId)
          .eq('project_id', this.projectId)
          .single();

        if (eError) {
          throw new Error(`importAnswers: failed to find ${table} row ${entityExtId}: ${eError.message}`);
        }

        // Update the entity's answers
        const { error: uError } = await this.client.from(table).update({ answers }).eq('id', entityRow.id);

        if (uError) {
          throw new Error(`importAnswers: failed to update ${table} row ${entityExtId} answers: ${uError.message}`);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Questions external_id → UUID lookup
  // ---------------------------------------------------------------------------

  /**
   * Build a Map<external_id, uuid> by SELECTing all questions in the bootstrap project. Used by Writer Pass-5's cardContents resolver (`resolveAppSettingsExternalIds`) to flatten {externalId} → UUID at seed time. Mirrors the importAnswers map-build at lines 243-270 in shape.
   *
   * Skips rows with NULL `external_id` (defensive — most seed-generated rows have one; legacy rows from bootstrap seed.sql may not).
   *
   * @throws Error wrapped with the underlying Supabase error message.
   */
  async selectQuestionExternalIds(): Promise<Map<string, string>> {
    const { data, error } = await this.client
      .from('questions')
      .select('id, external_id')
      .eq('project_id', this.projectId);
    if (error) {
      throw new Error(`selectQuestionExternalIds: failed to query questions: ${error.message}`);
    }
    const map = new Map<string, string>();
    for (const row of data ?? []) {
      if (row.external_id) map.set(row.external_id, row.id);
    }
    return map;
  }

  // ---------------------------------------------------------------------------
  // Question scoping
  // ---------------------------------------------------------------------------

  /**
   * Populate the JSONB scoping columns (`election_ids`, `constituency_ids`) of question categories and questions after bulk_import.
   *
   * The two constituency join tables are not written here: `bulk_import` writes them from the link keys `bulkImport` sends, before any nomination.
   *
   * ⚠ **The resolution set is NOT declared here.** It is the `jsonb` rules of `LINK_SENTINELS` in `./template/linkSentinels`, and this method ITERATES them via that module's pure `planLinks`, so adding a `jsonb` pair to the const cannot leave it unresolved — and the const cannot grow silently, because `tests/template/linkSentinels.test.ts` holds it to a hand-enumerated expectation. To add a scoping link, edit `LINK_SENTINELS` — not this method.
   *
   * This method owns only the I/O: `external_id` → UUID lookups and the JSONB column update.
   *
   * @param data - The same dataset passed to bulkImport
   */
  async linkQuestionScopes(data: Record<string, Array<unknown>>): Promise<void> {
    for (const entry of planLinks(data as Record<string, Array<Record<string, unknown>>>)) {
      await this.updateJsonbRefs(entry);
    }
  }

  /**
   * Resolve one `external_id` to its row UUID within this project.
   *
   * @param table - The table to look in.
   * @param externalId - The `external_id` to resolve.
   * @param caller - Name of the public method making the call; it prefixes the error text. Without one, a scoping-link table's error is its greppable `LINK_LOOKUP_ERRORS` message.
   * @returns The row's UUID.
   * @throws Error if the lookup fails.
   */
  protected async resolveExternalId(table: ExternalIdTable, externalId: string, caller?: string): Promise<string> {
    const { data: row, error } = await this.client
      .from(table)
      .select('id')
      .eq('external_id', externalId)
      .eq('project_id', this.projectId)
      .single();
    if (error) throw new Error(lookupErrorMessage({ table, externalId, caller, message: error.message }));
    return row.id;
  }

  /**
   * Overwrite a scoping column on the declaring row.
   *
   * `planLinks` never emits an entry with an empty id list, so this cannot clear a column that meant "all".
   *
   * @param entry - The planned link.
   */
  private async updateJsonbRefs(entry: LinkPlanEntry): Promise<void> {
    const { target } = entry;
    const ids: Array<string> = [];
    for (const refExternalId of entry.refExternalIds) {
      ids.push(await this.resolveExternalId(entry.refTable, refExternalId));
    }
    // No cast: the entry's collection type is `JsonbParentCollection` — the two tables that carry a scoping column.
    const { error: updateError } = await this.client
      .from(entry.collection)
      .update({ [target.column]: ids })
      .eq('external_id', entry.parentExternalId)
      .eq('project_id', this.projectId);
    if (updateError) {
      throw new Error(
        `linkQuestionScopes: failed to update ${entry.collection} ${entry.parentExternalId} ${target.column}: ${updateError.message}`
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Project bootstrap
  // ---------------------------------------------------------------------------

  /**
   * Create a project and its `app_settings` row if they are not already there.
   *
   * Idempotent: both writes are conflict-ignoring upserts, so a second call reuses what the first created and a caller never has to ask which case it is in.
   *
   * Not routed through `bulk_import`: that RPC's `processing_order` does not accept `projects` or `accounts`, so project creation has to be a direct write. See the routing note in this module's header.
   *
   * The `app_settings` row is required, not optional. Template setup asserts a persisted `app_settings` row immediately after seeding, and the feedback writer used to resolve a project from one — a project without it is a project the harness cannot use.
   *
   * Order matters: `app_settings.project_id` is a foreign key to `public.projects`, so the project row is written first.
   *
   * A project is attached to the default account, which `seed.sql` inserts unconditionally, except {@link E2E_PROJECT_ID}: that project is attached to {@link E2E_ACCOUNT_ID}, whose `accounts` row this creates, so an account grant on the suite's account stops at the suite's project. The attachment is written by an unconditional update as well, so an E2E project created on the default account is moved to its own.
   *
   * @param projectId - The project to ensure. Defaults to this client's configured project.
   * @throws Error if either write fails, naming which of the two it was.
   */
  async ensureProject(projectId?: string): Promise<void> {
    const id = projectId ?? this.projectId;
    const accountId = id === E2E_PROJECT_ID ? E2E_ACCOUNT_ID : DEFAULT_ACCOUNT_ID;

    if (accountId === E2E_ACCOUNT_ID) await this.ensureE2eAccount(id);

    const { error: projectError } = await this.client.from('projects').upsert(
      {
        id,
        account_id: accountId,
        name: `Project ${id}`,
        default_locale: 'en'
      },
      { onConflict: 'id', ignoreDuplicates: true }
    );
    if (projectError) throw new Error(`ensureProject: failed to upsert the projects row: ${projectError.message}`);

    if (accountId === E2E_ACCOUNT_ID) {
      const { error: accountError } = await this.client.from('projects').update({ account_id: accountId }).eq('id', id);
      if (accountError) {
        throw new Error(`ensureProject: failed to attach the project to its account: ${accountError.message}`);
      }
    }

    // Open the project to voters, as a SEPARATE unconditional update rather than as a column on the upsert above.
    //
    // The upsert passes `ignoreDuplicates: true` and must keep doing so, because it is also the path that must not clobber a name or a locale on a project that already exists. But `ignoreDuplicates` means the row it hands a pre-existing project is discarded entirely — including this column. And `tests/global-setup.ts` states in its own comment that nothing ever deletes the E2E project: "the per-family `teardown:` projects clear the run's content by external_id prefix, which is what makes back-to-back runs work without a reset." So a developer database carrying an E2E project created before the column existed would keep `open_for_voters` at its default for ever, and the whole voter suite, which reads the column, would go dark — on a developer machine, with no reset, and with no visible cause.
    //
    // This method is therefore simultaneously the E2E project's CREATION path and its UPGRADE path, and it has to be both. The update is unconditional and idempotent: a second caller re-performs it to the same result.
    const { error: opennessError } = await this.client.from('projects').update({ open_for_voters: true }).eq('id', id);
    if (opennessError) {
      throw new Error(`ensureProject: failed to open the projects row to voters: ${opennessError.message}`);
    }

    const { error: settingsError } = await this.client
      .from('app_settings')
      .upsert({ project_id: id, settings: {} }, { onConflict: 'project_id', ignoreDuplicates: true });
    if (settingsError) {
      throw new Error(`ensureProject: failed to upsert the app_settings row: ${settingsError.message}`);
    }
  }

  /**
   * Create the E2E account's `accounts` row if it is not already there.
   *
   * @param projectId - The project being ensured; it names the failure.
   * @throws Error if the write fails.
   */
  private async ensureE2eAccount(projectId: string): Promise<void> {
    const { error } = await this.client
      .from('accounts')
      .upsert({ id: E2E_ACCOUNT_ID, name: 'E2E Account' }, { onConflict: 'id', ignoreDuplicates: true });
    if (error) throw new Error(`ensureProject: failed to upsert the accounts row of ${projectId}: ${error.message}`);
  }

  /**
   * Set `projects.open_for_voters` on an existing project.
   *
   * This method only updates the one column. It never creates a project; {@link SupabaseAdminClient.ensureProject} is the creation path. Updating an id that has no row is a silent no-op, as with any PostgREST update.
   *
   * Callers: the Writer's final pass when a template declares `openForVoters`, and the dev-seed teardown CLI, which reopens the project it targets.
   *
   * @param open - the value to write; `false` closes the project's public data to anon.
   * @param projectId - the project to update; defaults to the client's configured project.
   * @throws Error prefixed `setProjectOpenForVoters` when the update fails.
   */
  async setProjectOpenForVoters(open: boolean, projectId?: string): Promise<void> {
    const id = projectId ?? this.projectId;
    const { error } = await this.client.from('projects').update({ open_for_voters: open }).eq('id', id);
    if (error) {
      throw new Error(`setProjectOpenForVoters: failed to set open_for_voters=${open} on ${id}: ${error.message}`);
    }
  }

  // ---------------------------------------------------------------------------
  // App settings
  // ---------------------------------------------------------------------------

  /**
   * Deep-merge partial settings into the app_settings.settings JSONB column.
   *
   * Uses the merge_jsonb_column RPC for recursive deep merge. Callers only need to send the settings they want to change. A member at a path of `SETTINGS_REPLACED_WHOLE` (`@openvaa/app-shared`), today only `contestantApp.servedEntityTypes`, is replaced whole instead: when `partialSettings` names it, a first merge sets that path to `null` and the second stores exactly the value given, so a served type the stored map has and the new one leaves out is dropped. The two merges are separate writes, so a failed second one leaves the member `null`.
   *
   * Baseline test-setup no longer calls this method: it lives in the `@openvaa/dev-seed` e2e template's `app_settings.fixed[]` block, and in the per-variant filesystem templates at `tests/tests/setup/templates/variant-*.ts`. Do not reintroduce
   * `updateAppSettings({ ... })` blocks into `tests/tests/setup/*.setup.ts`.
   *
   * The method is RETAINED for two legitimate use cases:
   *   1. Per-test scenario mutations from `*.spec.ts` files (e.g.
   *      `candidate-settings.spec.ts`, `voter-popups.spec.ts`, `results-sections.spec.ts`) that need to flip specific keys to test behavior-under-different-settings.
   *   2. The dev-seed Writer Pass-5 itself (`packages/dev-seed/src/writer.ts:174-181`), which iterates `app_settings.fixed[]` rows from any template and calls this method per row.
   *
   * Do NOT call this method from a `*.setup.ts` file for baseline settings — extend the appropriate template instead.
   *
   * @param partialSettings - Partial settings object to deep-merge
   * @throws Error if the app_settings row is not found or the merge fails
   */
  async updateAppSettings(partialSettings: Record<string, unknown>): Promise<void> {
    // Get the app_settings row ID for this project
    const { data: row, error: fetchError } = await this.client
      .from('app_settings')
      .select('id')
      .eq('project_id', this.projectId)
      .single();

    if (fetchError) throw new Error(`updateAppSettings: failed to fetch app_settings: ${fetchError.message}`);

    for (const payload of [...replacedWholeClearPayloads(partialSettings), partialSettings]) {
      const { error } = await this.client.rpc('merge_jsonb_column', {
        p_table_name: 'app_settings',
        p_column_name: 'settings',
        p_row_id: row.id,
        p_partial_data: payload
      });
      if (error) throw new Error(`updateAppSettings: merge failed: ${error.message}`);
    }
  }

  /**
   * REPLACE (full overwrite) the entire `app_settings.settings` JSONB column for this client's project with the given settings object.
   *
   * Unlike {@link updateAppSettings} (additive `merge_jsonb_column` deep-merge), this is a destructive full-set write: any key NOT present in `settings` is DROPPED from the persisted row. It is the authoritative-write primitive used to defeat the perm-* singleton-merge contamination class (see `tests/tests/setup/shared/setupFromTemplate.ts`): the local test DB has a SINGLE `app_settings` row that every perm setup mutates, and entity teardown deliberately excludes `app_settings` (resetting it is `db:reset`'s job), so additive merges accumulate foreign keys from prior perms. A REPLACE with a perm's OWN complete settings object wipes that accumulation deterministically.
   *
   * SAFE because every E2E/perm template emits a COMPLETE settings object in `app_settings.fixed[0].settings` (MINIMAL_BASE_APP_SETTINGS or a deep-merge of it), and the frontend fills any omitted keys from the TS/staticSettings defaults (the bootstrap DB row is seeded `'{}'::jsonb`). Do NOT use this for templates that intend a PARTIAL settings merge into the bootstrap row (e.g.
   * the `default` dev-seed template) — those must keep the additive {@link updateAppSettings} path.
   *
   * @param settings - Complete settings object to persist verbatim (full overwrite)
   * @throws Error if the app_settings row is not found or the update fails
   */
  async replaceAppSettings(settings: Record<string, unknown>): Promise<void> {
    const { data: row, error: fetchError } = await this.client
      .from('app_settings')
      .select('id')
      .eq('project_id', this.projectId)
      .single();

    if (fetchError) throw new Error(`replaceAppSettings: failed to fetch app_settings: ${fetchError.message}`);

    const { error } = await this.client.from('app_settings').update({ settings }).eq('id', row.id);

    if (error) throw new Error(`replaceAppSettings: update failed: ${error.message}`);
  }

  // ---------------------------------------------------------------------------
  // Branding surface
  // ---------------------------------------------------------------------------

  /**
   * REPLACE (full overwrite) the `app_settings.customization` JSONB column of this client's project, as {@link replaceAppSettings} does for `settings`. Any key not present in `customization` is dropped.
   *
   * @param customization - The complete customization object to persist verbatim.
   * @throws Error naming the method if the row is not found or the update fails.
   */
  async replaceAppCustomization(customization: Record<string, unknown>): Promise<void> {
    const { data: row, error: fetchError } = await this.client
      .from('app_settings')
      .select('id')
      .eq('project_id', this.projectId)
      .single();
    if (fetchError) throw new Error(`replaceAppCustomization: failed to fetch app_settings: ${fetchError.message}`);

    const { error } = await this.client.from('app_settings').update({ customization }).eq('id', row.id);
    if (error) throw new Error(`replaceAppCustomization: ${error.message}`);
  }

  /**
   * Read the `app_settings.customization` JSONB column of this client's project.
   *
   * @returns The stored customization, or `{}` when the column is null.
   * @throws Error naming the method if the row is not found or the read fails.
   */
  async getAppCustomization(): Promise<Record<string, unknown>> {
    const { data: row, error } = await this.client
      .from('app_settings')
      .select('customization')
      .eq('project_id', this.projectId)
      .single();
    if (error) throw new Error(`getAppCustomization: fetch failed: ${error.message}`);
    return (row?.customization ?? {}) as Record<string, unknown>;
  }

  /**
   * Upload a branding asset to the `public-assets` bucket under `${projectId}/project/branding/<random uuid>.<ext>`, the path the customization's stored fonts and images name.
   *
   * The object name is a fresh `crypto.randomUUID()`, so an upload never overwrites (`upsert: false`). The content type comes from a fixed extension map, and an extension outside it is refused before any request. `cacheControl` is the shared `STORED_IMAGE_CACHE_CONTROL`: an object under a random name never changes.
   *
   * @param bytes - The file's bytes.
   * @param ext - The file's extension: `woff2`, `svg` or `png`.
   * @returns The storage path that was written.
   * @throws Error naming the extension if it is unsupported or the upload fails.
   */
  async uploadBrandingAsset(bytes: Uint8Array, ext: BrandingAssetExtension): Promise<string> {
    if (!Object.hasOwn(BRANDING_CONTENT_TYPES, ext))
      throw new Error(`uploadBrandingAsset: unsupported extension "${ext}" (expected woff2, svg or png)`);
    const path = `${this.brandingPrefix()}/${crypto.randomUUID()}.${ext}`;
    const { error } = await this.client.storage.from('public-assets').upload(path, bytes, {
      contentType: BRANDING_CONTENT_TYPES[ext],
      upsert: false,
      cacheControl: STORED_IMAGE_CACHE_CONTROL
    });
    if (error) throw new Error(`uploadBrandingAsset: upload of a ${ext} failed: ${error.message}`);
    return path;
  }

  /**
   * List every object under this project's `${projectId}/project/branding/` storage prefix.
   *
   * @returns The objects' full paths, or `[]` when the prefix does not exist.
   * @throws Error naming the method on any other list error.
   */
  async listBrandingPaths(): Promise<Array<string>> {
    const prefix = this.brandingPrefix();
    const paths: Array<string> = [];
    for (let offset = 0; ; offset += STORAGE_LIST_PAGE) {
      const { data, error } = await this.client.storage
        .from('public-assets')
        .list(prefix, { limit: STORAGE_LIST_PAGE, offset });
      if (error) {
        const msg = (error as { message?: string }).message ?? String(error);
        if (/not found|does not exist/i.test(msg)) return paths;
        throw new Error(`listBrandingPaths: list failed at ${prefix}: ${msg}`);
      }
      const page = (data ?? []) as Array<{ name?: string }>;
      for (const { name } of page) if (name && name !== '.emptyFolderPlaceholder') paths.push(`${prefix}/${name}`);
      if (page.length < STORAGE_LIST_PAGE) return paths;
    }
  }

  /**
   * Remove every object under this project's branding prefix.
   *
   * @returns The count of removed objects.
   * @throws Error naming the method if the list or the remove fails.
   */
  async removeBrandingObjects(): Promise<number> {
    const paths = await this.listBrandingPaths();
    if (paths.length === 0) return 0;
    const { data, error } = await this.client.storage.from('public-assets').remove(paths);
    if (error) {
      const msg = (error as { message?: string }).message ?? String(error);
      throw new Error(`removeBrandingObjects failed: ${msg}`);
    }
    return (data ?? []).length;
  }

  /** This project's branding storage prefix. */
  private brandingPrefix(): string {
    return `${this.projectId}/project/branding`;
  }

  // ---------------------------------------------------------------------------
  // Portrait upload surface
  // ---------------------------------------------------------------------------

  /**
   * Select candidate rows for portrait upload.
   *
   * `bulk_import` returns aggregate counts, not inserted rows. Portrait upload needs the Postgres-assigned UUIDs + plain-text names for alt-text.
   *
   * Filters: `project_id = this.projectId AND external_id LIKE ${prefix}%`. The prefix keeps the result, and the request, small; it does not by itself identify the rows a write wrote, since an empty prefix matches every candidate of the project. The writer therefore keeps only the returned rows whose `external_id` its write sent, and gives portraits to those alone.
   * Deterministic order: sorted by `external_id` ascending so the portrait cycling (portraits[i % 30]) is stable across runs at a fixed seed.
   */
  async selectCandidatesForPortraitUpload(
    externalIdPrefix: string
  ): Promise<Array<{ id: string; external_id: string; first_name: string; last_name: string }>> {
    const { data, error } = await this.client
      .from('candidates')
      .select('id, external_id, first_name, last_name')
      .eq('project_id', this.projectId)
      .like('external_id', `${externalIdPrefix}%`)
      .order('external_id', { ascending: true });
    if (error) throw new Error(`selectCandidatesForPortraitUpload failed: ${error.message}`);
    return (data ?? []) as Array<{ id: string; external_id: string; first_name: string; last_name: string }>;
  }

  /**
   * Upload a portrait JPEG to the `public-assets` bucket.
   *
   * Path: `${projectId}/candidates/${candidateId}/${filename}` — 3-segment RLS-compliant (VERIFIED at migration line 1934-1936).
   * The writer passes `${crypto.randomUUID()}.jpg` as `filename`, the application's own upload convention: the storage cleanup trigger deletes only UUID object names, and a fixed name would be guessable.
   *
   * `upsert: true` lets a retried upload of the same path succeed; with random names a re-seed writes a new object rather than overwriting.
   * `contentType: 'image/jpeg'` keeps Storage metadata correct.
   * `cacheControl` is the shared `STORED_IMAGE_CACHE_CONTROL`, the same lifetime the app's own uploads carry.
   *
   * Upload failure is seed-blocking — throws with a candidate-scoped message the CLI surfaces + exits 1.
   *
   * @returns the storage path that was written (caller writes it into
   *          `candidates.image.path` via `updateCandidateImage`).
   */
  async uploadPortrait(candidateId: string, externalId: string, filename: string, bytes: Uint8Array): Promise<string> {
    const path = `${this.projectId}/candidates/${candidateId}/${filename}`;
    const { error } = await this.client.storage
      .from('public-assets')
      .upload(path, bytes, { contentType: 'image/jpeg', upsert: true, cacheControl: STORED_IMAGE_CACHE_CONTROL });
    if (error) throw new Error(`Portrait upload failed for ${externalId}: ${error.message}`);
    return path;
  }

  /**
   * Write the `candidates.image` JSONB column for a single candidate.
   *
   * Column name is `image` (JSONB) — NOT `image_id`.
   * Shape is `{ path, alt }` matching the canonical StoredImage (VERIFIED: apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts:9-16).
   *
   * `alt` MUST be populated (WCAG 2.1 AA). Caller builds it as `"${first_name} ${last_name}".trim()`.
   *
   * Direct UPDATE — no merge semantics needed, since dev-seed authors the full shape.
   */
  async updateCandidateImage(
    candidateId: string,
    externalId: string,
    image: { path: string; alt: string }
  ): Promise<void> {
    const { error } = await this.client.from('candidates').update({ image }).eq('id', candidateId);
    if (error) throw new Error(`Image column update failed for ${externalId}: ${error.message}`);
  }

  // ---------------------------------------------------------------------------
  // Storage cleanup surface (teardown Path 2)
  // ---------------------------------------------------------------------------

  /**
   * List all candidate-portrait file paths under `${projectId}/candidates/` in the `public-assets` bucket — used by `seed:teardown` Path 2 explicit cleanup.
   *
   * Storage layout, as written by `uploadPortrait`:
   *   `${projectId}/candidates/${candidateId}/${filename}`
   *
   * The writer names each file `<random uuid>.jpg`. The enumeration lists folders and never depends on the file names.
   *
   * Enumeration is 2-level: first list candidate-UUID directories, then list files under each. Returns a flat array of fully-qualified paths ready to hand to `.storage.from(...).remove(paths)`.
   *
   * ⚠ The AFTER-DELETE `pg_net` trigger may or may not have reclaimed these files by the time the teardown CLI gets here.
   * Either way, the explicit list+remove is deterministic — this is the PRIMARY path; the trigger is a nice-to-have async fallback.
   *
   * Missing bucket / missing path is treated as empty (initial state after `db:reset` with no seed data yet) — only non-"not found" list errors throw.
   */
  async listCandidatePortraitPaths(candidateIds?: Array<string>): Promise<Array<string>> {
    const rootPath = `${this.projectId}/candidates`;

    // When a UUID list is supplied, scope the enumeration to those folders only. The storage layout is `${projectId}/candidates/${uuid}/...`, so we skip the top-level list() entirely — its only purpose is to find UUID folders, and the caller already told us which ones matter.
    let dirs: Array<{ name?: string }>;
    if (candidateIds) {
      if (candidateIds.length === 0) return [];
      dirs = candidateIds.map((id) => ({ name: id }));
    } else {
      const { data, error: dirError } = await this.client.storage.from('public-assets').list(rootPath, { limit: 1000 });
      if (dirError) {
        const msg = (dirError as { message?: string }).message ?? String(dirError);
        // Bucket missing or path absent — treat as empty (initial state).
        if (/not found|does not exist/i.test(msg)) return [];
        throw new Error(`listCandidatePortraitPaths: list dirs failed: ${msg}`);
      }
      if (!data || data.length === 0) return [];
      dirs = data as Array<{ name?: string }>;
    }

    const paths: Array<string> = [];
    for (const dir of dirs) {
      if (!dir.name || dir.name === '.emptyFolderPlaceholder') continue;
      const subpath = `${rootPath}/${dir.name}`;
      const { data: files, error: fileError } = await this.client.storage
        .from('public-assets')
        .list(subpath, { limit: 100 });
      if (fileError) {
        const msg = (fileError as { message?: string }).message ?? String(fileError);
        throw new Error(`listCandidatePortraitPaths: list files failed at ${subpath}: ${msg}`);
      }
      for (const f of (files ?? []) as Array<{ name?: string }>) {
        if (f.name && f.name !== '.emptyFolderPlaceholder') {
          paths.push(`${subpath}/${f.name}`);
        }
      }
    }
    return paths;
  }

  /**
   * Return candidate UUIDs whose `external_id` matches the given prefix.
   *
   * Must be called BEFORE `bulkDelete` — once the DB rows are gone, this query returns an empty list.
   */
  async listCandidateIdsByPrefix(prefix: string): Promise<Array<string>> {
    const { data, error } = await this.client.from('candidates').select('id').like('external_id', `${prefix}%`);
    if (error) {
      throw new Error(`listCandidateIdsByPrefix failed: ${error.message}`);
    }
    return (data ?? []).map((row) => (row as { id: string }).id);
  }

  /**
   * The rows of a table in this client's project whose `external_id` matches the prefix, read page by page.
   *
   * The match is `bulk_delete`'s own, `external_id LIKE prefix || '%'`. Nominations come with the nomination each stands under, so that a split teardown can delete children before parents; candidates come with their `image`, so that the portrait cleanup lists only the candidates that have one.
   *
   * @param table - a table `bulk_delete` clears.
   * @param prefix - the external id prefix.
   * @returns the rows' ids, for nominations their `parent_nomination_id`, and for candidates their `image`.
   * @throws Error if a read fails.
   */
  async listTeardownRows(table: TeardownTable, prefix: string): Promise<Array<TeardownRow>> {
    const columns = table === 'nominations' ? 'id, parent_nomination_id' : table === 'candidates' ? 'id, image' : 'id';
    return fetchAllRows<TeardownRow>(
      (from, to) =>
        this.client
          .from(table)
          .select(columns)
          .eq('project_id', this.projectId)
          .like('external_id', `${prefix}%`)
          .order('id')
          .range(from, to) as unknown as PromiseLike<{
          data: Array<TeardownRow> | null;
          error: { message: string } | null;
        }>,
      { pageSize: 1000, label: `listTeardownRows ${table}` }
    );
  }

  /**
   * Remove storage objects in bulk from the `public-assets` bucket.
   *
   * Returns the count of successfully removed objects (Supabase Storage `.remove(paths)` returns `{ data: FileObject[] }` on success; we count the entries of `data`).
   *
   * No-ops for an empty path list (avoids an unnecessary HTTP round-trip).
   *
   * Teardown uses this to reclaim portrait files that the AFTER-DELETE trigger didn't clean up (`pg_net` async race; Path 2 is authoritative).
   */
  async removePortraitStorageObjects(paths: Array<string>): Promise<number> {
    if (paths.length === 0) return 0;
    const { data, error } = await this.client.storage.from('public-assets').remove(paths);
    if (error) {
      const msg = (error as { message?: string }).message ?? String(error);
      throw new Error(`removePortraitStorageObjects failed: ${msg}`);
    }
    return (data ?? []).length;
  }

  // ---------------------------------------------------------------------------
  // Auth users
  // ---------------------------------------------------------------------------

  /**
   * Every Auth user, read page by page.
   *
   * @returns each user's id, address and `app_metadata`.
   * @throws Error if any page fails; a failed listing is never read as "no more users".
   */
  async listAuthUsers(): Promise<Array<AuthUserRow>> {
    return this.listAllUsers('listAuthUsers');
  }

  /**
   * Create a confirmed Auth user that edits one candidate of this client's project and has accepted the project's terms of use.
   *
   * The grant and the acceptance are written under {@link registerWithGrants}'s rollback, so a failed write leaves no user behind.
   *
   * @param email - the new user's address.
   * @param password - the new user's password.
   * @param candidateId - the candidate the user is made the editor of.
   * @returns the new user's id.
   * @throws Error if any step fails. On a failure after the user exists the user is deleted again and the original cause is re-thrown.
   */
  async registerEntityEditor(email: string, password: string, candidateId: string): Promise<string> {
    const caller = 'registerEntityEditor';
    return this.registerWithGrants(caller, email, password, async (userId) => {
      await this.insertEntityEditorGrant({ userId, entityType: 'candidate', entityId: candidateId, caller });
      await this.insertTermsOfUseAcceptance(userId, caller);
    });
  }

  /**
   * Delete an Auth user; its grants and terms-of-use rows go with it.
   *
   * @param userId - the user to delete.
   * @throws Error if the deletion fails.
   */
  async deleteAuthUser(userId: string): Promise<void> {
    const { error } = await this.client.auth.admin.deleteUser(userId);
    if (error) throw new Error(`deleteAuthUser: deleteUser failed: ${error.message}`);
  }

  /**
   * List every auth user, page by page, and fail when a page cannot be read.
   *
   * A listing that stopped at the first page, or that answered a failure with an empty list, would let "no such user" pass for a user who exists: a negative assertion would pass and a cleanup would remove nobody and report success.
   *
   * @param caller - Name of the public method making the call; it prefixes the error text.
   * @throws Error if any page fails.
   */
  protected async listAllUsers(caller: string): Promise<Array<AuthUserRow>> {
    const all: Array<AuthUserRow> = [];
    for (let page = 1; ; page++) {
      const { data, error } = await this.client.auth.admin.listUsers({ page, perPage: AUTH_USERS_PAGE_SIZE });
      if (error) throw new Error(`${caller}: listing the auth users failed: ${error.message}`);
      all.push(...data.users.map((user) => ({ id: user.id, email: user.email, app_metadata: user.app_metadata })));
      if (data.users.length < AUTH_USERS_PAGE_SIZE) return all;
    }
  }

  /**
   * Create an auth user, then write what the caller gives the user: its grants and, where the caller records it, its acceptance of the terms of use.
   *
   * Every write after the account exists runs inside a compensating `auth.admin.deleteUser` rollback, so a failure never leaves a user without its intended grants: an orphan auth user would surface as "User already exists" on every later run and need manual cleanup.
   *
   * @param caller - Name of the public method making the call; it prefixes the error text.
   * @param email - Email address for the new auth user.
   * @param password - Password for the new auth user, or `undefined` for a user with no password.
   * @param writeGrants - Writes the new user's rows, given the user's id.
   * @param appMetadata - The new user's `app_metadata`, when it carries any.
   * @returns the new user's id.
   * @throws Error if any step fails. On a failure after the account exists the account is rolled back and the original cause is re-thrown.
   */
  protected async registerWithGrants(
    caller: string,
    email: string,
    password: string | undefined,
    writeGrants: (userId: string) => Promise<void>,
    appMetadata?: Record<string, string>
  ): Promise<string> {
    const { data: createData, error: createError } = await this.client.auth.admin.createUser({
      email,
      email_confirm: true,
      ...(password === undefined ? {} : { password }),
      ...(appMetadata === undefined ? {} : { app_metadata: appMetadata })
    });
    if (createError) throw new Error(`${caller}: createUser failed: ${createError.message}`);
    const user = createData.user;

    try {
      // Each row belongs to the auth user, so the rollback below removes it with the user.
      await writeGrants(user.id);
    } catch (mutationErr) {
      // reason: compensating rollback on partial failure prevents orphan auth users. The rollback failure (if any) is logged but not re-thrown, so the caller sees the original cause.
      await this.client.auth.admin.deleteUser(user.id).then(
        () => {},
        (rollbackErr) => {
          console.error(`[${caller}] rollback (auth.admin.deleteUser) failed:`, rollbackErr);
        }
      );
      throw mutationErr;
    }
    return user.id;
  }

  /**
   * Insert one `(entity, <type>, <id>, editor)` grant row.
   *
   * The thrown error carries the PostgREST error as its `cause`, so a subclass can reword a refusal it recognises.
   *
   * @param args.userId - The auth user the grant is written for.
   * @param args.entityType - The entity's type.
   * @param args.entityId - The entity's id.
   * @param args.caller - Name of the public method making the call; it prefixes the error text.
   * @throws Error if the insert fails.
   */
  protected async insertEntityEditorGrant({
    userId,
    entityType,
    entityId,
    caller
  }: {
    userId: string;
    entityType: Enums<'entity_type'>;
    entityId: string;
    caller: string;
  }): Promise<void> {
    const { error } = await this.client
      .from('grants')
      .insert({ user_id: userId, scope: 'entity', target_type: entityType, target_id: entityId, role: 'editor' });
    if (error) throw new Error(`${caller}: insert grant failed: ${error.message}`, { cause: error });
  }

  /**
   * Record that a user accepts the terms of use of this client's project.
   *
   * The table holds one row per user and project. The write ignores a row that already exists, so recording the same acceptance again leaves that row as it is and raises nothing. The service role has no caller identity for the column default to read, so the user is stated explicitly.
   *
   * @param userId - The auth user the acceptance is recorded for.
   * @param caller - Name of the public method making the call; it prefixes the error text.
   * @throws Error if the write fails.
   */
  protected async insertTermsOfUseAcceptance(userId: string, caller: string): Promise<void> {
    const { error } = await this.client
      .from('terms_of_use_acceptances')
      .upsert(
        { user_id: userId, project_id: this.projectId },
        { onConflict: 'user_id,project_id', ignoreDuplicates: true }
      );
    if (error) throw new Error(`${caller}: record terms-of-use acceptance failed: ${error.message}`);
  }
}
