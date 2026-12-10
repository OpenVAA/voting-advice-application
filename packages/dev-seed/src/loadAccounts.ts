/**
 * Accounts and clean-up for the election-scale load test.
 *
 * The `load` template seeds candidates but no users. This module gives each seeded `load_` candidate a confirmed Auth user that can sign in to the Contestant App, removes those users afterwards, creates and drops the load project, and reads back that nothing is left.
 *
 * Every operation runs over the narrow {@link LoadAccountsClient}, so the orchestration is tested without a network; {@link createLoadAccountsClient} adapts a service-role supabase-js client to it. The CLI in `cli/load-accounts.ts` decides whether a target may be reached at all before any client exists.
 */

import { E2E_PROJECT_ID, TEST_PROJECT_ID } from './supabaseAdminClient';
import type { SupabaseClient } from '@supabase/supabase-js';

/** The external id prefix of every row the `load` and `load-served` templates write. */
export const LOAD_EXTERNAL_ID_PREFIX = 'load_';

/** The address prefix the load accounts get unless the operator names another. */
export const DEFAULT_LOAD_EMAIL_PREFIX = 'load-207-';

/** The address domain the load accounts get unless the operator names another. */
export const DEFAULT_LOAD_EMAIL_DOMAIN = 'example.org';

/** The domain the E2E suite's users live under; load accounts never use it, so the two never collide. */
const E2E_EMAIL_DOMAIN = 'openvaa.test';

/** The shortest address prefix accepted, so that a slip cannot name every user of a project. */
export const MIN_EMAIL_PREFIX_LENGTH = 8;

/** Users per page when listing the Auth users. A page shorter than this is the last. */
export const AUTH_USERS_PAGE_SIZE = 1000;

/** Account writes run at once unless the operator names another number. */
export const DEFAULT_CONCURRENCY = 4;

/** The most account writes that run at once. */
export const MAX_CONCURRENCY = 8;

/** Rows per page when reading candidates, below PostgREST's default row limit. */
const ROWS_PAGE_SIZE = 1000;

/** `load_%` with the underscore escaped, so that LIKE matches the prefix literally. */
const LOAD_EXTERNAL_ID_PATTERN = 'load\\_%';

/** The projects no load-accounts command may create or drop. */
const PROTECTED_PROJECT_IDS: ReadonlySet<string> = new Set([TEST_PROJECT_ID, E2E_PROJECT_ID]);

/** An Auth user as listed: its id and address. */
export interface LoadAuthUser {
  id: string;
  email?: string;
}

/** A question of the load election, with what groups it in the accounts file. */
export interface LoadQuestionRow {
  id: string;
  external_id: string;
  category_type: string;
  long_text: boolean;
}

/**
 * The operations the load-account commands need, and nothing more.
 *
 * Every read is scoped to the project it is given; every listing of users reads one page.
 */
export interface LoadAccountsClient {
  /** Create the project row, attach it to its account, open it to voters and give it an empty settings row; idempotent. */
  ensureProject(projectId: string): Promise<void>;
  /** The project's candidates whose external id starts with `load_`, ordered by external id. */
  listLoadCandidates(projectId: string): Promise<Array<{ id: string; external_id: string }>>;
  /** The project's `load_` election and constituency. */
  readLoadContest(projectId: string): Promise<{ electionId: string; constituencyId: string }>;
  /** The project's `load_` questions, in their display order. */
  listLoadQuestions(projectId: string): Promise<Array<LoadQuestionRow>>;
  /** Create an Auth user. */
  createUser(attributes: { email: string; password: string; email_confirm: boolean }): Promise<{ id: string }>;
  /** Delete an Auth user; its grants and terms rows go with it. */
  deleteUser(userId: string): Promise<void>;
  /** One page of Auth users. */
  listUsers(params: { page: number; perPage: number }): Promise<Array<LoadAuthUser>>;
  /** Make the user the editor of the candidate. */
  insertEntityEditorGrant(userId: string, candidateId: string): Promise<void>;
  /** Record that the user accepted the project's terms of use. */
  insertTermsOfUseAcceptance(userId: string, projectId: string): Promise<void>;
  /** Mint a sign-in link for the address without sending any mail. */
  generateSignInLink(email: string): Promise<{ tokenHash: string; linkType: string }>;
  /** Delete the project's settings row; returns how many rows went. */
  deleteAppSettings(projectId: string): Promise<number>;
  /** Delete the project row, and with it every content row that references it; returns how many rows went. */
  deleteProjectRow(projectId: string): Promise<number>;
  /** How many `load_` candidates the project has. */
  countLoadCandidates(projectId: string): Promise<number>;
  /** Whether the project row exists. */
  projectExists(projectId: string): Promise<boolean>;
}

/** One account of the accounts file. */
export interface LoadAccount {
  email: string;
  /** The candidate the account edits. */
  entityId: string;
  /** The hashed token of a sign-in link, with `--link-tokens` only. */
  tokenHash?: string;
  /** The link's type, for the confirm page, with `--link-tokens` only. */
  linkType?: string;
}

/**
 * What `create` writes for the load run: the ids the journeys address and one entry per account. It never holds a password.
 */
export interface LoadAccountsFile {
  projectId: string;
  electionId: string;
  constituencyId: string;
  questions: {
    opinion: Array<string>;
    infoLongText: Array<string>;
    info: Array<string>;
  };
  accounts: Array<LoadAccount>;
}

/** Options of {@link runCreate}. */
export interface CreateOptions {
  projectId: string;
  /** How many accounts to make. */
  count: number;
  /** The index of the first candidate, in external-id order, and of the first address. Defaults to 0. */
  offset?: number;
  /** The address prefix, at least {@link MIN_EMAIL_PREFIX_LENGTH} characters. */
  prefix: string;
  domain: string;
  /** The password every account gets; it is never written or printed. */
  password: string;
  /** Also mint one sign-in link token per account. */
  linkTokens?: boolean;
  concurrency?: number;
}

/** The counts {@link runVerifyClean} reads; `project` is `undefined` for a served project, whose row is kept. */
export interface CleanCounts {
  users: number;
  candidates: number;
  project: number | undefined;
}

/**
 * The address of the load account with the given index: the prefix, the index in four digits, and the domain.
 *
 * @param prefix - the address prefix.
 * @param index - the account's index.
 * @param domain - the address domain.
 */
export function accountEmail(prefix: string, index: number, domain: string): string {
  return `${prefix}${String(index).padStart(4, '0')}@${domain}`;
}

/**
 * Throw unless the address prefix is long enough to name only load accounts.
 *
 * @param prefix - the address prefix.
 * @throws Error when it is shorter than {@link MIN_EMAIL_PREFIX_LENGTH}.
 */
export function assertEmailPrefix(prefix: string): void {
  if (prefix.length < MIN_EMAIL_PREFIX_LENGTH) {
    throw new Error(
      `the address prefix must be at least ${MIN_EMAIL_PREFIX_LENGTH} characters (got '${prefix}'), so that it cannot name other users.`
    );
  }
}

/**
 * Throw unless the concurrency is a whole number from 1 to {@link MAX_CONCURRENCY}.
 *
 * @param concurrency - the number of writes to run at once.
 */
export function assertConcurrency(concurrency: number): void {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > MAX_CONCURRENCY) {
    throw new Error(`--concurrency must be a whole number between 1 and ${MAX_CONCURRENCY} (got ${concurrency}).`);
  }
}

/**
 * Throw when the address domain is empty, holds an `@`, or is the E2E suite's.
 *
 * @param domain - the address domain.
 */
export function assertEmailDomain(domain: string): void {
  if (domain.trim() === '' || domain.includes('@')) {
    throw new Error(`the address domain must be a domain such as ${DEFAULT_LOAD_EMAIL_DOMAIN} (got '${domain}').`);
  }
  if (domain.trim().toLowerCase() === E2E_EMAIL_DOMAIN) {
    throw new Error(`the address domain must not be ${E2E_EMAIL_DOMAIN}, which the E2E suite's users use.`);
  }
}

/**
 * Whether the project is the default or the E2E project, which a load run creates and drops never.
 *
 * @param projectId - the project id.
 */
export function isProtectedProject(projectId: string): boolean {
  return PROTECTED_PROJECT_IDS.has(projectId.toLowerCase());
}

function assertDisposableProject(projectId: string, action: string): void {
  if (isProtectedProject(projectId)) {
    throw new Error(`load-accounts refuses to ${action} ${projectId}: it is the default or the E2E project.`);
  }
}

/**
 * Run `worker` over `items` with at most `concurrency` calls in flight, and stop starting new ones after the first failure.
 *
 * @returns the first failure, if any; every started call has settled by then.
 */
async function runPool<TItem>(
  items: Array<TItem>,
  concurrency: number,
  worker: (item: TItem) => Promise<void>
): Promise<Error | undefined> {
  let next = 0;
  let failure: Error | undefined;
  async function lane(): Promise<void> {
    while (failure === undefined && next < items.length) {
      const item = items[next++];
      try {
        await worker(item);
      } catch (err) {
        failure ??= err instanceof Error ? err : new Error(String(err));
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane));
  return failure;
}

/**
 * Every Auth user, page by page, until a page shorter than {@link AUTH_USERS_PAGE_SIZE}.
 *
 * A failed page fails the listing: reading it as "no more users" would let a teardown report success while users remain.
 */
async function listAllUsers(client: LoadAccountsClient): Promise<Array<LoadAuthUser>> {
  const all: Array<LoadAuthUser> = [];
  for (let page = 1; ; page++) {
    const users = await client.listUsers({ page, perPage: AUTH_USERS_PAGE_SIZE });
    all.push(...users);
    if (users.length < AUTH_USERS_PAGE_SIZE) return all;
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * The addresses {@link accountEmail} gives load accounts, whatever their index: the prefix, at least four digits and the domain, compared without regard to case.
 *
 * @param prefix - the address prefix.
 * @param domain - the address domain.
 */
export function loadAccountAddressPattern(prefix: string, domain: string): RegExp {
  return new RegExp(`^${escapeRegExp(prefix.toLowerCase())}\\d{4,}@${escapeRegExp(domain.trim().toLowerCase())}$`);
}

function loadAccountUsers(users: Array<LoadAuthUser>, prefix: string, domain: string): Array<LoadAuthUser> {
  const pattern = loadAccountAddressPattern(prefix, domain);
  return users.filter((user) => pattern.test(user.email?.toLowerCase() ?? ''));
}

/**
 * Create the load project: its row, its account attachment, its openness to voters and an empty settings row, which the `load` template then fills.
 *
 * @param options.projectId - the load project's id.
 * @param client - the narrow client.
 * @throws Error for the default or the E2E project, or when a write fails.
 */
export async function runEnsureProject(
  { projectId }: { projectId: string },
  client: LoadAccountsClient
): Promise<void> {
  assertDisposableProject(projectId, 'ensure');
  await client.ensureProject(projectId);
}

/**
 * Give `count` of the project's `load_` candidates, from `offset` in external-id order, one account each.
 *
 * Each account is a confirmed Auth user with the shared password, the editor grant on its candidate and an accepted terms of use, so it signs in straight to the questions. A user whose grant, terms row or link fails is deleted again, no further account is started and the run fails; accounts made before the failure remain, and `teardown` removes them.
 *
 * @param options - {@link CreateOptions}.
 * @param client - the narrow client.
 * @returns the accounts file's content.
 * @throws Error when an option is refused, when there are too few candidates (before any user is made), or when an account fails.
 */
export async function runCreate(options: CreateOptions, client: LoadAccountsClient): Promise<LoadAccountsFile> {
  const { projectId, count, prefix, domain, password } = options;
  const offset = options.offset ?? 0;
  const concurrency = options.concurrency ?? DEFAULT_CONCURRENCY;
  if (password === '') throw new Error('LOAD_CANDIDATE_PASSWORD is empty: set the password the accounts get.');
  assertEmailPrefix(prefix);
  assertEmailDomain(domain);
  assertConcurrency(concurrency);
  if (!Number.isInteger(count) || count < 1) throw new Error(`--count must be a positive whole number (got ${count}).`);
  if (!Number.isInteger(offset) || offset < 0) throw new Error(`--offset must be a whole number (got ${offset}).`);

  const candidates = await client.listLoadCandidates(projectId);
  if (offset + count > candidates.length) {
    throw new Error(
      `the project has only ${candidates.length} ${LOAD_EXTERNAL_ID_PREFIX} candidates; ` +
        `${count} accounts from offset ${offset} need ${offset + count}.`
    );
  }
  const { electionId, constituencyId } = await client.readLoadContest(projectId);
  const questions = await client.listLoadQuestions(projectId);

  const planned = candidates.slice(offset, offset + count).map((candidate, i) => ({
    email: accountEmail(prefix, offset + i, domain),
    entityId: candidate.id
  }));
  const made = new Map<string, LoadAccount>();

  const failure = await runPool(planned, concurrency, async ({ email, entityId }) => {
    const { id: userId } = await client.createUser({ email, password, email_confirm: true });
    try {
      await client.insertEntityEditorGrant(userId, entityId);
      await client.insertTermsOfUseAcceptance(userId, projectId);
      const account: LoadAccount = { email, entityId };
      if (options.linkTokens) {
        const { tokenHash, linkType } = await client.generateSignInLink(email);
        account.tokenHash = tokenHash;
        account.linkType = linkType;
      }
      made.set(email, account);
    } catch (err) {
      const cause = err instanceof Error ? err.message : String(err);
      try {
        await client.deleteUser(userId);
      } catch (cleanupErr) {
        const cleanup = cleanupErr instanceof Error ? cleanupErr.message : String(cleanupErr);
        throw new Error(`${email}: ${cause}; deleting the user again also failed: ${cleanup}`, {
          cause: cleanupErr
        });
      }
      throw new Error(`${email}: ${cause}; the user was deleted again`, { cause: err });
    }
  });
  if (failure) {
    throw new Error(
      `creating the accounts failed after ${made.size} of ${count}: ${failure.message}. ` +
        'The accounts made so far remain; remove them with `load-accounts teardown`.'
    );
  }

  return {
    projectId,
    electionId,
    constituencyId,
    questions: {
      opinion: questions.filter((q) => q.category_type === 'opinion').map((q) => q.id),
      infoLongText: questions.filter((q) => q.category_type === 'info' && q.long_text).map((q) => q.id),
      info: questions.filter((q) => q.category_type === 'info' && !q.long_text).map((q) => q.id)
    },
    accounts: planned.map(({ email }) => made.get(email)!)
  };
}

/**
 * Delete every Auth user whose address has the shape `create` gives, `<prefix><NNNN>@<domain>`, over every page of users.
 *
 * The users are listed in full before any is deleted, so a deletion cannot shift a later page. Grants and terms rows go with their user. A user under the prefix at another domain, or with anything but digits between the prefix and the `@`, is kept.
 *
 * @param options.prefix - the address prefix, at least {@link MIN_EMAIL_PREFIX_LENGTH} characters, compared without regard to case.
 * @param options.domain - the address domain the accounts were created under.
 * @param options.concurrency - deletions at once.
 * @param client - the narrow client.
 * @returns how many users were removed.
 * @throws Error when the prefix is too short or the domain missing, before any listing, or when a listing or a deletion fails.
 */
export async function runTeardown(
  { prefix, domain, concurrency = DEFAULT_CONCURRENCY }: { prefix: string; domain: string; concurrency?: number },
  client: LoadAccountsClient
): Promise<{ removed: number }> {
  assertEmailPrefix(prefix);
  assertEmailDomain(domain);
  assertConcurrency(concurrency);
  const users = loadAccountUsers(await listAllUsers(client), prefix, domain);
  let removed = 0;
  const failure = await runPool(users, concurrency, async (user) => {
    await client.deleteUser(user.id);
    removed += 1;
  });
  if (failure) throw new Error(`removing the accounts failed after ${removed} of ${users.length}: ${failure.message}`);
  return { removed };
}

/**
 * Drop the load project: its settings row, then its project row, whose deletion cascades to every content row of the project.
 *
 * @param options.projectId - the load project's id.
 * @param client - the narrow client.
 * @returns the rows deleted from each table.
 * @throws Error for the default or the E2E project, whatever else is given, or when a delete fails.
 */
export async function runDropProject(
  { projectId }: { projectId: string },
  client: LoadAccountsClient
): Promise<{ settings: number; projects: number }> {
  assertDisposableProject(projectId, 'drop');
  const settings = await client.deleteAppSettings(projectId);
  const projects = await client.deleteProjectRow(projectId);
  return { settings, projects };
}

/**
 * Read back what a load run leaves: Auth users of the shape `<prefix><NNNN>@<domain>`, `load_` candidates in the project, and the project row.
 *
 * @param options.projectId - the project the run used.
 * @param options.prefix - the address prefix of the run's accounts.
 * @param options.domain - the address domain of the run's accounts.
 * @param options.servedProject - the run used a project a deployment serves, whose row stays; its row is not read.
 * @param client - the narrow client.
 * @returns the counts; the run is clean when every defined count is 0.
 * @throws Error when the prefix is too short or the domain missing, before any listing.
 */
export async function runVerifyClean(
  {
    projectId,
    prefix,
    domain,
    servedProject = false
  }: { projectId: string; prefix: string; domain: string; servedProject?: boolean },
  client: LoadAccountsClient
): Promise<CleanCounts> {
  assertEmailPrefix(prefix);
  assertEmailDomain(domain);
  const users = loadAccountUsers(await listAllUsers(client), prefix, domain).length;
  const candidates = await client.countLoadCandidates(projectId);
  const project = servedProject ? undefined : (await client.projectExists(projectId)) ? 1 : 0;
  return { users, candidates, project };
}

/**
 * Whether every count {@link runVerifyClean} read is zero.
 *
 * @param counts - the counts.
 */
export function isClean(counts: CleanCounts): boolean {
  return counts.users === 0 && counts.candidates === 0 && (counts.project ?? 0) === 0;
}

/** A hosted Supabase project's API host: the project ref, then `.supabase.co`. */
const HOSTED_PROJECT_HOST = /^([a-z0-9]+)\.supabase\.co$/;

/** A Supabase project ref. */
const PROJECT_REF_SHAPE = /^[a-z0-9]{20}$/;

/**
 * Throw unless a non-local Supabase URL is the staging project and the operator confirmed it by its ref.
 *
 * The URL must be `https://<ref>.supabase.co`, its `<ref>` must equal `stagingRef`, the staging project's ref as committed in the infrastructure, and `confirmRef` must equal both. Any other hosted project, production included, is refused, whatever else the operator passes. The messages name the host and the refs only.
 *
 * @param url - the Supabase URL.
 * @param confirmRef - the `--confirm-ref` value, if given.
 * @param stagingRef - the staging project's ref.
 * @throws Error when any of the three disagree, or when the URL is not a hosted project's.
 */
export function assertStagingTarget(url: string, confirmRef: string | undefined, stagingRef: string): void {
  let parsed: URL | undefined;
  try {
    parsed = new URL(url);
  } catch {
    parsed = undefined;
  }
  const subdomain = parsed?.protocol === 'https:' ? HOSTED_PROJECT_HOST.exec(parsed.hostname)?.[1] : undefined;
  if (subdomain === undefined) {
    const host = parsed ? `'${parsed.host}'` : '(an unparseable URL)';
    throw new Error(
      `refusing non-local host ${host}: load-accounts reaches only a local stack or the staging project at https://<ref>.supabase.co.`
    );
  }
  if (!PROJECT_REF_SHAPE.test(stagingRef)) {
    throw new Error(`the staging project ref could not be read (got '${stagingRef}'); refusing a hosted run.`);
  }
  if (subdomain !== stagingRef) {
    throw new Error(`host '${parsed!.host}' is not the staging project (${stagingRef}); refusing a hosted run.`);
  }
  if (confirmRef === undefined || confirmRef === '') {
    throw new Error(`a hosted run needs --confirm-ref ${stagingRef}, naming the staging project it reaches.`);
  }
  if (confirmRef !== stagingRef) {
    throw new Error(`--confirm-ref '${confirmRef}' does not name the staging project (${stagingRef}); refusing.`);
  }
}

/**
 * Read `project_ref` out of the staging Supabase root's tfvars text.
 *
 * @param tfvars - the content of `infra/envs/staging/supabase/terraform.tfvars`.
 * @returns the ref.
 * @throws Error when the text names no `project_ref`.
 */
export function parseStagingProjectRef(tfvars: string): string {
  const match = /^\s*project_ref\s*=\s*"([^"]*)"\s*$/m.exec(tfvars);
  if (!match) throw new Error('the staging tfvars name no project_ref; refusing a hosted run.');
  return match[1];
}

function failed(operation: string, error: { message: string } | null): void {
  if (error) throw new Error(`${operation} failed: ${error.message}`);
}

/**
 * Adapt a service-role supabase-js client to {@link LoadAccountsClient}.
 *
 * @param supabase - a client from `createServiceRoleClient`, built only after the target was admitted.
 * @param ensureProject - creates the project; the CLI passes `SupabaseAdminClient.ensureProject`.
 */
export function createLoadAccountsClient(
  supabase: SupabaseClient,
  ensureProject: (projectId: string) => Promise<void>
): LoadAccountsClient {
  return {
    ensureProject,

    async listLoadCandidates(projectId) {
      const rows: Array<{ id: string; external_id: string }> = [];
      for (let from = 0; ; from += ROWS_PAGE_SIZE) {
        const { data, error } = await supabase
          .from('candidates')
          .select('id, external_id')
          .eq('project_id', projectId)
          .like('external_id', LOAD_EXTERNAL_ID_PATTERN)
          .order('external_id')
          .range(from, from + ROWS_PAGE_SIZE - 1);
        failed('listing the load candidates', error);
        rows.push(...((data ?? []) as Array<{ id: string; external_id: string }>));
        if ((data ?? []).length < ROWS_PAGE_SIZE) return rows;
      }
    },

    async readLoadContest(projectId) {
      async function first(table: 'elections' | 'constituencies'): Promise<string> {
        const { data, error } = await supabase
          .from(table)
          .select('id')
          .eq('project_id', projectId)
          .like('external_id', LOAD_EXTERNAL_ID_PATTERN)
          .order('external_id')
          .limit(1);
        failed(`reading the load ${table}`, error);
        const id = (data as Array<{ id: string }> | null)?.[0]?.id;
        if (!id)
          throw new Error(
            `the project has no ${LOAD_EXTERNAL_ID_PREFIX} row in ${table}; seed the load template first.`
          );
        return id;
      }
      return { electionId: await first('elections'), constituencyId: await first('constituencies') };
    },

    async listLoadQuestions(projectId) {
      const { data: categories, error: categoryError } = await supabase
        .from('question_categories')
        .select('id, category_type')
        .eq('project_id', projectId)
        .like('external_id', LOAD_EXTERNAL_ID_PATTERN);
      failed('reading the load question categories', categoryError);
      const typeOf = new Map(
        ((categories ?? []) as Array<{ id: string; category_type: string }>).map((c) => [c.id, c.category_type])
      );
      const { data, error } = await supabase
        .from('questions')
        .select('id, external_id, category_id, custom_data, sort_order')
        .eq('project_id', projectId)
        .like('external_id', LOAD_EXTERNAL_ID_PATTERN)
        .order('sort_order')
        .order('external_id');
      failed('reading the load questions', error);
      return (
        (data ?? []) as Array<{ id: string; external_id: string; category_id: string; custom_data: unknown }>
      ).map((q) => ({
        id: q.id,
        external_id: q.external_id,
        category_type: typeOf.get(q.category_id) ?? 'default',
        long_text: (q.custom_data as { longText?: unknown } | null)?.longText === true
      }));
    },

    async createUser(attributes) {
      const { data, error } = await supabase.auth.admin.createUser(attributes);
      failed('creating the user', error);
      if (!data.user) throw new Error('creating the user returned no user');
      return { id: data.user.id };
    },

    async deleteUser(userId) {
      const { error } = await supabase.auth.admin.deleteUser(userId);
      failed('deleting the user', error);
    },

    async listUsers({ page, perPage }) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
      failed('listing the users', error);
      return data.users.map((user) => ({ id: user.id, email: user.email }));
    },

    async insertEntityEditorGrant(userId, candidateId) {
      const { error } = await supabase
        .from('grants')
        .insert({ user_id: userId, scope: 'entity', target_type: 'candidate', target_id: candidateId, role: 'editor' });
      failed('inserting the editor grant', error);
    },

    async insertTermsOfUseAcceptance(userId, projectId) {
      const { error } = await supabase
        .from('terms_of_use_acceptances')
        .upsert(
          { user_id: userId, project_id: projectId },
          { onConflict: 'user_id,project_id', ignoreDuplicates: true }
        );
      failed('recording the terms-of-use acceptance', error);
    },

    async generateSignInLink(email) {
      const { data, error } = await supabase.auth.admin.generateLink({ type: 'magiclink', email });
      failed('generating the sign-in link', error);
      if (!data.properties) throw new Error('generating the sign-in link returned no link');
      return { tokenHash: data.properties.hashed_token, linkType: data.properties.verification_type };
    },

    async deleteAppSettings(projectId) {
      const { count, error } = await supabase
        .from('app_settings')
        .delete({ count: 'exact' })
        .eq('project_id', projectId);
      failed('deleting the settings row', error);
      return count ?? 0;
    },

    async deleteProjectRow(projectId) {
      const { count, error } = await supabase.from('projects').delete({ count: 'exact' }).eq('id', projectId);
      failed('deleting the project row', error);
      return count ?? 0;
    },

    async countLoadCandidates(projectId) {
      const { count, error } = await supabase
        .from('candidates')
        .select('id', { count: 'exact', head: true })
        .eq('project_id', projectId)
        .like('external_id', LOAD_EXTERNAL_ID_PATTERN);
      failed('counting the load candidates', error);
      return count ?? 0;
    },

    async projectExists(projectId) {
      const { count, error } = await supabase
        .from('projects')
        .select('id', { count: 'exact', head: true })
        .eq('id', projectId);
      failed('reading the project row', error);
      return (count ?? 0) > 0;
    }
  };
}
