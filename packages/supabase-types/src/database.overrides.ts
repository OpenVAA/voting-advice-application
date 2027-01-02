/**
 * Hand-maintained nullability corrections for RPCs: the output columns of `RETURNS TABLE` functions, and the arguments that take NULL.
 *
 * PostgreSQL carries no nullability metadata on a function's OUT parameters, so the Supabase type generator declares every output column of a `RETURNS TABLE` function non-null. Several of those columns really can be null at runtime — a LEFT JOIN that did not match, a UNION branch selecting a NULL literal, or a nullable base-table column projected straight through. A null-guard written against such a column reads as dead code to TypeScript, and the absence of one is invisible.
 *
 * Nor does it carry any on a function's arguments, so the generator declares every argument non-null too. Several functions take NULL to mean "no filter", "keep the stored value", "a new row" or "use the default".
 *
 * This file is the single locus that restores the lost nullability. Widen a column or an argument here; never with a per-site cast at the consumer, and never with a non-null assertion or a suppression comment.
 *
 * It is hand-maintained and is NOT rewritten by `yarn db:types`, which regenerates only `src/database.ts`. That separation is what makes these corrections survive regeneration.
 *
 * Per-column evidence and the disposition of every output column of every `RETURNS TABLE` RPC are recorded in `RPC-NULLABILITY.md` in this package.
 */
import type { Database as GeneratedDatabase } from './database';

type GeneratedFunctions = GeneratedDatabase['public']['Functions'];

/** The element type of a `RETURNS TABLE` function's generated `Returns` array. */
type ReturnsRow<F extends keyof GeneratedFunctions> =
  GeneratedFunctions[F]['Returns'] extends ReadonlyArray<infer R> ? R : never;

/**
 * The generated return row of `F` with each column in `K` widened to include null.
 *
 * `Omit` removes the generated column before it is re-declared, so the widened type REPLACES the non-null one. A bare intersection would collapse `string & (string | null)` back to `string` and the override would silently do nothing.
 *
 * The `K extends keyof ReturnsRow<F>` constraint is load-bearing: it turns a key that no longer names a generated column — because a regeneration renamed or dropped it — into a compile error here rather than a silent no-op.
 */
type Nullable<F extends keyof GeneratedFunctions, K extends keyof ReturnsRow<F>> = Omit<ReturnsRow<F>, K> & {
  [P in K]: ReturnsRow<F>[P] | null;
};

/**
 * The generated function entry for `F` with its `Returns` replaced by `Array<Row>`.
 *
 * `Omit<..., 'Returns'>` preserves `Args` and any other postgrest-js member such as `SetofOptions`; a hand-written `{ Args; Returns }` literal would silently drop them.
 */
type WithReturns<F extends keyof GeneratedFunctions, Row> = Omit<GeneratedFunctions[F], 'Returns'> & {
  Returns: Array<Row>;
};

/**
 * The generated function entry for `F` with each argument in `K` widened to accept null.
 *
 * `Omit` drops the generated argument before it is re-declared and preserves every other member of the entry, as in {@link Nullable} and {@link WithReturns}. The `K extends keyof …['Args']` constraint turns a key that no longer names an argument into a compile error here.
 */
type WithNullableArgs<F extends keyof GeneratedFunctions, K extends keyof GeneratedFunctions[F]['Args']> = Omit<
  GeneratedFunctions[F],
  'Args'
> & {
  Args: Omit<GeneratedFunctions[F]['Args'], K> & { [P in K]: GeneratedFunctions[F]['Args'][P] | null };
};

/**
 * The complete set of RPC return-row corrections. Consumed only by `database.merged.ts`.
 *
 * Columns absent from a member are non-null by evidence, not by omission. On `get_nominations` those are the primary key, the two scope keys, the entity discriminator, the nomination's short id, and the derived entity key and entity short id — the last two non-null only because the function's WHERE clause drops every row whose entity joins all resolved to NULL. On `get_entity_user_data` they are the primary key, the project key, `updated_at` and `confirmed`, which both UNION branches select from a real row. On `referenced_storage_fields` it is `field`, a literal on one branch and a jsonb key on the other.
 */
export type FunctionReturnOverrides = {
  get_nominations: WithReturns<
    'get_nominations',
    Nullable<
      'get_nominations',
      | 'parent_nomination_id'
      | 'candidate_id'
      | 'organization_id'
      | 'faction_id'
      | 'alliance_id'
      | 'election_round'
      | 'election_symbol'
      | 'sort_order'
      | 'subtype'
      | 'entity_sort_order'
      | 'entity_subtype'
      | 'entity_first_name'
      | 'entity_last_name'
    >
  >;
  get_entity_user_data: WithReturns<
    'get_entity_user_data',
    Nullable<'get_entity_user_data', 'first_name' | 'last_name' | 'subtype' | 'sort_order'>
  >;
  referenced_storage_fields: WithReturns<'referenced_storage_fields', Nullable<'referenced_storage_fields', 'path'>>;
};

/**
 * The RPC arguments that take NULL. Consumed only by `database.merged.ts`.
 *
 * NULL means no filter for the arguments of the list functions, and every project the caller reaches for `p_project_ids`; `admin_create_mailing` takes either the chosen contestants or a search, and the other is null; the stored note is kept for `p_note`; a new row is created for `p_id` of `admin_save_entity` and `admin_save_structure_row`; `file_support_ticket` is told that the ticket has no such value; the project is reset to the deployment's default for `p_features` and to every supported locale for `p_locales`; the account may use every feature for `p_allowed_features` of `set_account_limits`; and the plan has every feature for `p_features` of `save_plan`, and the project no plan for `p_plan_key`.
 */
export type FunctionArgOverrides = {
  admin_create_mailing: WithNullableArgs<'admin_create_mailing', 'p_ids' | 'p_query'>;
  admin_pending_tasks: WithNullableArgs<'admin_pending_tasks', 'p_kind' | 'p_election_id' | 'p_search'>;
  admin_pending_tasks_across: WithNullableArgs<'admin_pending_tasks_across', 'p_project_ids' | 'p_kind' | 'p_search'>;
  admin_support_tickets: WithNullableArgs<'admin_support_tickets', 'p_status' | 'p_category' | 'p_search'>;
  admin_support_tickets_across: WithNullableArgs<
    'admin_support_tickets_across',
    'p_project_ids' | 'p_status' | 'p_category' | 'p_search'
  >;
  admin_resolve_support_tickets: WithNullableArgs<'admin_resolve_support_tickets', 'p_note'>;
  admin_save_entity: WithNullableArgs<'admin_save_entity', 'p_id'>;
  admin_save_structure_row: WithNullableArgs<'admin_save_structure_row', 'p_id'>;
  file_support_ticket: WithNullableArgs<
    'file_support_ticket',
    'p_reply_email' | 'p_entity_type' | 'p_entity_id' | 'p_user_agent'
  >;
  set_account_limits: WithNullableArgs<'set_account_limits', 'p_allowed_features'>;
  save_plan: WithNullableArgs<'save_plan', 'p_features'>;
  set_project_plan: WithNullableArgs<'set_project_plan', 'p_plan_key'>;
  set_project_features: WithNullableArgs<'set_project_features', 'p_features'>;
  set_project_locales: WithNullableArgs<'set_project_locales', 'p_locales'>;
};
