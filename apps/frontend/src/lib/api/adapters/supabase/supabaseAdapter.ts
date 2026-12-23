import { getDefaultLocale, getProjectLocales } from '#lib/i18n/index.ts';
import { normaliseProjectId, projectIdProblem } from '#lib/utils/projectId.ts';
import type { PickLocalizedOptions } from '@openvaa/core';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import type { DataWriterConfig, ProjectScopedTable, ScopedTableAccess, SupabaseAdapter } from './supabaseAdapter.type';

/**
 * Resolve the project this adapter is scoped to, from the constructor config alone.
 *
 * There is deliberately NO fallback value: an empty or malformed project throws here rather than quietly resolving to some other project, because a silently-defaulted id produces queries that succeed while reading somebody else's rows. Every adapter is built for the request's project, and none reads one from the environment.
 * @param configured - The `projectId` the caller passed; `null` only for a data writer built without one, see {@link DataWriterConfig}.
 * @returns The trimmed, lower-cased project id, or `null` when there is none.
 */
function resolveProjectId(configured: string | null): string | null {
  if (configured === null) return null;
  const problem = projectIdProblem(configured);
  if (problem === 'missing')
    throw new Error("This adapter was constructed with no project; every adapter is built for the request's project.");
  const normalised = normaliseProjectId(configured);
  if (problem === 'invalid')
    throw new Error(`An adapter's project must be a canonical 8-4-4-4-12 hexadecimal uuid; got '${normalised}'.`);
  return normalised;
}

/**
 * Obtain the PostgREST query builder for one project-scoped table.
 *
 * This exists so `ScopedTableAccess` can name the builder's type. The client's `from` is overloaded — one signature for tables, one for views — and a conditional `infer` over an overloaded method resolves to the LAST signature, whose table-name constraint is `never` because the schema declares no views. Reading the type off THIS function's inferred return instead goes through normal overload resolution and yields the per-table builder.
 * @param client - The client to reach the table through.
 * @param table - The project-scoped table.
 * @returns The query builder for that table.
 */
export function tableBuilder<TTable extends ProjectScopedTable>(client: SupabaseClient<Database>, table: TTable) {
  return client.from(table);
}

// reason: the TypeScript mixin pattern requires a constructor signature whose rest parameter is `any[]`; `unknown[]` makes `extends base` unassignable for every base class with typed constructor parameters. The lint rule does not fire here because `@typescript-eslint/no-explicit-any` is configured with `ignoreRestArgs: true` (shared-config/eslint.config.mjs:98-102) — so this `any` is exempted by configuration, not by conformance, and is documented rather than suppressed.
type Constructor<TClass = UniversalAdapter> = abstract new (...args: Array<any>) => TClass;

/**
 * A mixin for all Supabase Data API services.
 * Provides a typed SupabaseClient<Database>, locale, defaultLocale and the offered locales.
 * This exposes the Supabase client directly -- the PostgREST query builder IS the abstraction.
 *
 * The client is an INPUT, never an inference: the mixin builds none of its own and reads no environment flag to decide which one it should have. Whoever constructs the adapter has already named the client, and a caller who names none does not compile.
 * @param base - The base class to extend with the mixin.
 * @returns A class extending both the base and SupabaseAdapter.
 */
export function supabaseAdapterMixin<TBase extends Constructor>(base: TBase): Constructor<SupabaseAdapter> & TBase {
  abstract class WithMixin extends base {
    readonly #supabase: SupabaseClient<Database>;
    readonly #projectId: string | null;
    #locale = '';
    readonly #defaultLocale: string;
    readonly #locales: ReadonlyArray<string>;

    // reason: TS2545 requires a mixin class to declare exactly one rest parameter of type `any[]`, so this signature cannot name its own parameter; the `any` is exempted by `ignoreRestArgs: true` for the reason given on `Constructor` above. It is what makes the explicit `constructor(config: …)` on each concrete adapter class load-bearing rather than decorative — a subclass's own signature is what every caller is checked against.
    constructor(...args: Array<any>) {
      super(...args);
      const config = args[0] as DataWriterConfig;
      this.#supabase = config.client;
      this.#projectId = resolveProjectId(config.projectId);
      if (config.locale) this.#locale = config.locale;
      this.#defaultLocale = config.defaultLocale || getDefaultLocale();
      this.#locales = getProjectLocales();
    }

    get supabase(): SupabaseClient<Database> {
      return this.#supabase;
    }

    get locale(): string {
      return this.#locale;
    }

    get defaultLocale(): string {
      return this.#defaultLocale;
    }

    /**
     * The locales the project offers, read from the i18n scope at construction: a localized column is resolved only among them, so a value stored in another locale is never shown.
     */
    get locales(): ReadonlyArray<string> {
      return this.#locales;
    }

    /**
     * The options every localized read of this adapter resolves with.
     * @param locale - The requested locale. Default: the adapter's own.
     * @returns The requested locale with the adapter's default locale and offered locales.
     */
    localeOptions(locale = this.locale): Required<PickLocalizedOptions> {
      return { locale, defaultLocale: this.defaultLocale, locales: this.locales };
    }

    /**
     * The project every query of this adapter is scoped to, read when a method needs it.
     * @throws When the adapter is a data writer built without a project, so a project-scoped method fails before any request.
     */
    get projectId(): string {
      if (this.#projectId === null) throw new Error('No project for this page');
      return this.#projectId;
    }

    /**
     * Whether this adapter has a project, read without throwing: `false` only for a data writer built without one, see {@link DataWriterConfig}.
     */
    get hasProject(): boolean {
      return this.#projectId !== null;
    }

    /**
     * The project-scoped entry point to a table.
     *
     * Every read and write against a table carrying a `project_id` foreign key to `public.projects` goes through here. Reads, updates and deletes get the project filter appended; inserts and upserts get the project column supplied, because neither carries a filter. An upsert is always sent in the ignore-duplicates form, so it can add a row and can never change one. The union of tables this accepts is the set of tables holding that foreign key.
     * @param table - The project-scoped table to reach.
     * @returns The five operations, each already carrying this adapter's project.
     */
    scopedFrom<TTable extends ProjectScopedTable>(table: TTable): ScopedTableAccess<TTable> {
      const projectId = this.projectId;
      const builder = tableBuilder(this.#supabase, table);
      /**
       * Append this adapter's project filter to a builder, returning it unchanged in type.
       * @param builderToScope - The builder to filter.
       * @returns The same builder, now carrying the project filter.
       */
      function scoped<TBuilder>(builderToScope: TBuilder): TBuilder {
        // reason: the ONE cast, and it is deliberately the narrowest possible. Inside a method generic over `TTable` the builder's row type is the UNION of every scoped table, so PostgREST's `eq(column, value)` resolves its value parameter to an unresolvable conditional and rejects a plain `string`. The cast names only the call being made and returns `TBuilder` unchanged, so the builder's own static type — the caller's real table, its real columns — survives untouched. Widening to `any` here would erase it.
        return (builderToScope as unknown as { eq: (column: string, value: string) => TBuilder }).eq(
          'project_id',
          projectId
        );
      }
      // reason: the second and last cast, for the same generic-union reason as `scoped` above. `insert`, `upsert` and `update` type their payload as a conditional over `TTable`, which does not resolve while `TTable` is still a type parameter, so a payload assembled here cannot be shown to match it. The cast names only the three write calls and preserves each of their return types, so the caller still sees the real builder for the real table.
      const writes = builder as unknown as {
        insert: (values: Record<string, unknown>) => ReturnType<ScopedTableAccess<TTable>['insert']>;
        upsert: (
          values: Record<string, unknown>,
          options: { ignoreDuplicates: true }
        ) => ReturnType<ScopedTableAccess<TTable>['upsert']>;
        update: (values: Record<string, unknown>) => ReturnType<ScopedTableAccess<TTable>['update']>;
      };
      return {
        // reason: the third and last cast. `select` is generic over the column-projection string and that generic decides the result row type, so the wrapper is written against the erased parameter list and then named as the builder's own method type. Without the cast the wrapper would be assignable only at the erased instantiation, which is what makes every scoped read return `{}`.
        select: ((...args: Parameters<typeof builder.select>) =>
          scoped(builder.select(...args))) as ScopedTableAccess<TTable>['select'],
        insert: (values) => writes.insert({ ...values, project_id: projectId }),
        // The option is fixed here and no caller can pass one. The default form of an upsert updates the row it collides with, and a table reached through this member may grant its callers INSERT without UPDATE.
        upsert: (values) => writes.upsert({ ...values, project_id: projectId }, { ignoreDuplicates: true }),
        update: (values) => scoped(writes.update({ ...values })),
        delete: () => scoped(builder.delete())
      };
    }
  }
  return WithMixin;
}
