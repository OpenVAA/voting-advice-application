import type { PickLocalizedOptions } from '@openvaa/core';
import type { Database, TablesInsert, TablesUpdate } from '@openvaa/supabase-types';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import type { AdapterConfig } from '#lib/api/base/universalAdapter.type.ts';
import type { tableBuilder } from './supabaseAdapter';

/**
 * The database schema type the Supabase clients are parameterised with, re-exported so that code outside the adapter does not import the generated types directly.
 */
export type SupabaseDatabase = Database;

/**
 * The tables carrying a `project_id` foreign key to `public.projects`, and therefore the tables every read and write must name a project for.
 *
 * A table joins this union when it gains that foreign key. The declared list in `scripts/assert-project-scoped-queries.mjs` mirrors it, and the guard is what keeps a bare, unscoped access to any of them out of the adapter.
 */
export type ProjectScopedTable =
  | 'admin_jobs'
  | 'alliances'
  | 'app_settings'
  | 'candidates'
  | 'constituencies'
  | 'constituency_groups'
  | 'elections'
  | 'factions'
  | 'feedback'
  | 'invitations'
  | 'nominations'
  | 'organizations'
  | 'question_categories'
  | 'questions'
  | 'terms_of_use_acceptances';

/**
 * The PostgREST query builder for one project-scoped table, read off `tableBuilder`'s inferred return rather than restated here, so there is one opinion about its shape rather than two.
 */
type QueryBuilderFor<TTable extends ProjectScopedTable> = ReturnType<typeof tableBuilder<TTable>>;

/**
 * The project-scoped view of one table: five operations of the raw query builder, each with the project already applied.
 *
 * Reads, updates and deletes carry `project_id = <this adapter's project>` as a filter. Inserts and upserts carry it as a column instead, because neither has a filter to carry it in, and the caller therefore does not supply `project_id` itself. No member of this type can express an operation that reaches another project's rows.
 */
export type ScopedTableAccess<TTable extends ProjectScopedTable> = {
  /**
   * Select from the table, filtered to this adapter's project.
   *
   * The builder's own method type is reused verbatim rather than rebuilt from `Parameters` and `ReturnType`. `select` is GENERIC over the column-projection string, and it is that type parameter which decides the row type of the result; `Parameters` and `ReturnType` each instantiate the method at its constraint before reading it, so the projection is erased and every row comes back as `{}`. Naming the method type carries the generic through, so a caller's `select('*, election_constituency_groups(constituency_group_id)')` still yields the joined row shape.
   */
  select: QueryBuilderFor<TTable>['select'];
  /** Insert one row, with this adapter's project id supplied. */
  insert: (values: Omit<TablesInsert<TTable>, 'project_id'>) => ReturnType<QueryBuilderFor<TTable>['insert']>;
  /** Insert one row, with this adapter's project id supplied, unless a row with the same key exists. An existing row is left as it is and is never updated. */
  upsert: (values: Omit<TablesInsert<TTable>, 'project_id'>) => ReturnType<QueryBuilderFor<TTable>['upsert']>;
  /** Update rows of the table, filtered to this adapter's project. */
  update: (values: Omit<TablesUpdate<TTable>, 'project_id'>) => ReturnType<QueryBuilderFor<TTable>['update']>;
  /** Delete rows of the table, filtered to this adapter's project. */
  delete: () => ReturnType<QueryBuilderFor<TTable>['delete']>;
};

/**
 * What a Supabase adapter is constructed from.
 * Extends the base AdapterConfig with the client this adapter speaks to Supabase through, and with the locales it extracts JSONB in.
 */
export interface SupabaseAdapterConfig extends AdapterConfig {
  /** The Supabase client every read and write of this adapter goes through. Required, and it belongs to one request. */
  client: SupabaseClient<Database>;
  /** Current locale for JSONB localization extraction, and the fallback behind each read method's own `options.locale`. Forwarded from `AdapterSource` by `resolveAdapterConfig`, so a caller that knows the request's language sets it once at construction. */
  locale?: string;
  /** The locale a JSONB column falls back to when it carries no entry for `locale`. Forwarded from `AdapterSource` by `resolveAdapterConfig`; when it is absent, the mixin falls back to `getDefaultLocale()` from `#lib/i18n/index.ts`, the project's default locale. */
  defaultLocale?: string;
  /** The request's or the page's project; required, never read from the environment. */
  projectId: string;
  /** The request's own verification, `locals.safeGetSession` on the server. When set, user-level reads take their session and user from it instead of verifying the token again. */
  verifySession?: () => Promise<{ session: Session | null; user: User | null }>;
}

/**
 * What a data writer, or the writer of the operations on accounts, is constructed from: a {@link SupabaseAdapterConfig} whose project may be missing.
 */
export type DataWriterConfig = Omit<SupabaseAdapterConfig, 'projectId'> & {
  /** The request's or the page's project, or `null` where none is named, as on the central host's login and password pages. A writer with a `null` project serves the session methods and the two requests that name no project, the claim of admin invitations and the Admin App password recovery; its project-scoped methods throw. */
  projectId: string | null;
};

/**
 * Interface provided by supabaseAdapterMixin to all Supabase adapter classes.
 */
export interface SupabaseAdapter {
  /** The typed Supabase client instance. */
  readonly supabase: SupabaseClient<Database>;
  /** The current locale for data extraction. */
  readonly locale: string;
  /** The default locale for fallback. */
  readonly defaultLocale: string;
  /** The locales the project offers, the only ones a localized column is resolved among. */
  readonly locales: ReadonlyArray<string>;
  /** The three values a localized column is resolved with: the given locale, by default the adapter's own, with `defaultLocale` and `locales`. */
  localeOptions: (locale?: string) => Required<PickLocalizedOptions>;
  /** The project every query of this adapter is scoped to, resolved once at construction and read when a method needs it. Throws `No project for this page` on a data writer built without one, see {@link DataWriterConfig}. */
  readonly projectId: string;
  /** Whether this adapter has a project: `false` only for a data writer built without one, see {@link DataWriterConfig}. Read without throwing, so a method can choose a request that names no project before it reads `projectId`. */
  readonly hasProject: boolean;
  /** The project-scoped entry point to a table. Every read and write against a table carrying a `project_id` foreign key to `public.projects` goes through here, so the project is applied by construction rather than by each call site remembering it. */
  scopedFrom: <TTable extends ProjectScopedTable>(table: TTable) => ScopedTableAccess<TTable>;
}
