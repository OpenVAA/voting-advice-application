// @vitest-environment node
/**
 * The real `SupabaseAdminWriter`'s project administration methods against a live local Supabase, through signed-in users' own sessions.
 *
 * The unit tests read the writer over a mocked client, so they cannot see whether a function name, an argument name or a reply shape still matches the database. Every case here calls the real function or table with the arguments the writer builds.
 *
 * What it proves, with `G` a global admin, `PA` and `PA2` admins and `PE` an editor of a project `P` the file creates:
 *
 * 1. **A global admin creates a project.** `createProject` answers `success` with the new project's id; the project's admins and editor are granted on it.
 * 2. **Project creation answers each refusal with its own outcome.** A subdomain on a stack with no tenant zone is `no-tenant-zone`; on a stack that has one, a label with a dot is `invalid-label` and a reserved label `reserved-label`. A project admin is `forbidden`, an unknown account `not-found`, a default locale outside the locales `invalid-locales`, refused by the writer before any request, and a blank name `invalid`.
 * 3. **Only an account or global admin sets a project's status.** Suspending and reactivating `P` are `success` for `G`; `PA` is `forbidden`; an unknown project is `not-found` for `G`.
 * 4. **A user lists the projects their grants reach**, through `readUserProjects`. `PA` reads `P` with the project admin role and `project.manage_editors`; `PE` reads it without that permission.
 * 5. **A project admin invites editors and not admins.** `PA` invites an editor (`success`), the same address again is `duplicate`, an admin is `forbidden` and a malformed address `invalid`; `G` invites an admin (`success`).
 * 6. **A project admin reads the project's people.** `PA` reads the three project grants with their addresses, not `G`'s global grant, and the open editor invitation but not the admin one; `PE` is `forbidden`.
 * 7. **The audit log records the project's writes, and no address.** `G`, reading through the read policy, finds one `project.create`, two `project.status` and two `invitation.insert` rows; `PA` deletes the editor invitation (`success`), a second delete is `not-deleted`, `PE` deleting the admin invitation is `not-deleted`, and one `invitation.delete` row follows. No row's `details` or `fields` holds an `@`.
 * 8. **A project admin revokes an editor's grant and not another admin's.** `PA` revoking `PE`'s grant is `success` and writes one `grant.revoke` row naming `PE`; revoking `PA2`'s grant is `forbidden` and an unknown grant `not-found`.
 * 9. **The combined pending-task queue reads only where the caller has authority.** `G` asking for `P` reads an empty page that lists `P`; a project editor of `P` asking for the default project reads an empty page that lists no project, without a refusal.
 * 10. **Only an account or global admin writes a project's enabled features, and only a project admin opts in to its support-ticket notifications.** An account admin `AA` of the account sets `['x']` on `P` and reads `['x']` back through a writer of `P`; resetting with `null` reads the deployment default `['llm']`; `PA` writing the list is `forbidden`. `PA` opting in and out is `success` both times; an editor of `P` opting in is `forbidden`.
 * 11. **A project admin writes a project's offered locales, and an editor may not.** `PA` sets `['en', 'fi']` with the default `fi`, and an anonymous `project_locale_settings` answers them; an editor of `P` writing a list is `forbidden` and changes nothing; `PA` restoring with `null` and `en` reads back no stored subset.
 * 12. **A global admin sets an account up and operates it, and its own admin may only manage it.** `G` sets an account up once per key, limits and suspends it; `XA`, its account admin, lists that account and its project alone, renames both, meets the project limit, cannot end the suspension and is `forbidden` to resume, reads the project's history, which another project's admin may not, and deletes the project.
 *
 * Refusals an API session cannot provoke on a stock local stack, and where they are proven instead: `invalid-label` (OV101) and `reserved-label` (OV102) need a tenant zone, which only the database owner writes, so they are observed here only when the stack has one, and are proven by pgTAP file 85 and the writer's unit tests. `own-authority` (OV106) cannot arise under the permission matrix as it stands, because no grant of a project is what authorises its own holder to revoke it; it is proven by pgTAP file 90, under a matrix replaced inside the test transaction, and by the unit tests.
 *
 * Gating: the file runs only when `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` are all set, and skips otherwise, which includes the default unit run: a checkout with a stack slot sets the address there, but no key. The CI job `dev-seed-integration` in `.github/workflows/main.yaml` runs it against the stack it starts. A run that is meant to execute it sets `ADMIN_WRITER_INTEGRATION_REQUIRED=1`, which makes the file throw at import when any of them is unset, so it cannot skip silently.
 *
 * To run it, with the local stack up: `SUPABASE_URL=… SUPABASE_PUBLISHABLE_KEY=… SUPABASE_SECRET_KEY=… ADMIN_WRITER_INTEGRATION_REQUIRED=1 yarn workspace @openvaa/frontend vitest run supabaseAdminWriter.integration`.
 *
 * It creates its own project and users, under identifiers unique to the run, and leaves nothing behind but the `project.create` row the audit log keeps in the account for each project the run created, which no role may delete: the teardown deletes every project the run created (their settings, invitations, audit rows and grants go with them), then the remaining grants of the run's users and the users, whether or not an assertion failed, and fails the run if any of them is still there.
 *
 * Timeout: a hang guard only. Nothing in this file asserts on time.
 */

import { FEATURE_KEYWORDS } from '@openvaa/app-shared';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { totpCode } from '#lib/testing/totp.testUtils.ts';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import { readUserProjects } from '../utils/userProjects';
import type { Database, Enums } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL ?? '';
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY ?? '';
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY ?? '';
const hasSupabase = Boolean(SUPABASE_URL && PUBLISHABLE_KEY && SECRET_KEY);

if (process.env.ADMIN_WRITER_INTEGRATION_REQUIRED === '1' && !hasSupabase) {
  throw new Error(
    'ADMIN_WRITER_INTEGRATION_REQUIRED=1 but SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY or SUPABASE_SECRET_KEY is unset. This file is required to EXECUTE in this run; ' +
      'skipping it would silently drop the proof that the admin writer and the database agree on names, arguments and refusals. ' +
      'Start Supabase and export SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY, or unset the variable.'
  );
}

/** The project `seed.sql` creates. */
const DEFAULT_PROJECT_ID = '00000000-0000-0000-0000-000000000001';
const HANG_GUARD_MS = 120_000;

/** Unique to this run, so two runs never meet and the teardown can find exactly its own rows. */
const RUN_ID = crypto.randomUUID();
const PASSWORD = `Pw-${RUN_ID}`;

/**
 * An address unique to the run.
 * @param label - Distinguishes the address within the run.
 */
function addressOf(label: string): string {
  return `admin-writer-integration-${label}-${RUN_ID}@example.test`;
}

/** The grant a user of the file is created with. */
type GrantSpec = { scope: Enums<'grant_scope_type'>; role: Enums<'grant_role_type'>; targetId: string | null };

/** A signed-in user: its id, its address and its own client. */
type Actor = { userId: string; email: string; client: SupabaseClient<Database> };

/** The audit row columns the file reads. */
type AuditRow = {
  action: string;
  project_id: string | null;
  subject_user_id: string | null;
  fields: Array<string>;
  details: unknown;
};

describe.skipIf(!hasSupabase)('SupabaseAdminWriter project administration against the local database', () => {
  let service: SupabaseClient<Database>;
  let accountId: string;
  const userIds = new Array<string>();
  /** Every project the run created, the teardown's to delete. */
  const projectIds = new Array<string>();
  /** Every account the run created, the teardown's to delete with the projects in it. */
  const accountIds = new Array<string>();

  let G: Actor;
  let PA: Actor;
  let PA2: Actor;
  let PE: Actor;
  /** The project the file creates and works in. */
  let P: string;
  let editorInvitationId: string;
  let adminInvitationId: string;

  /**
   * Create a confirmed user, give it one grant through the service role, and sign it in on a client of its own. A holder of a global grant also gives a second factor, without which the database counts none of its grants.
   * @param label - Distinguishes the user's address within the run.
   * @param grant - The grant.
   * @returns The user, whose session is opened after the grant is written.
   */
  async function createActor(label: string, grant: GrantSpec): Promise<Actor> {
    const email = addressOf(label);
    const { data, error } = await service.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
    if (error) throw new Error(`createUser failed: ${error.message}`);
    userIds.push(data.user.id);

    const { error: grantError } = await service
      .from('grants')
      .insert({ user_id: data.user.id, scope: grant.scope, role: grant.role, target_id: grant.targetId });
    if (grantError) throw new Error(`insert grant failed: ${grantError.message}`);

    const client = createClient<Database>(SUPABASE_URL, PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { error: signInError } = await client.auth.signInWithPassword({ email, password: PASSWORD });
    if (signInError) throw new Error(`signInWithPassword failed: ${signInError.message}`);
    if (grant.scope === 'global') await giveSecondFactor(client);
    return { userId: data.user.id, email, client };
  }

  /**
   * Enrol an authenticator app for the signed-in user and give its code, which lifts the session to `aal2`.
   * @param client - The user's own client.
   */
  async function giveSecondFactor(client: SupabaseClient<Database>): Promise<void> {
    const { data: factor, error: enrollError } = await client.auth.mfa.enroll({ factorType: 'totp' });
    if (enrollError) throw new Error(`enrolling a factor failed: ${enrollError.message}`);
    const { error: verifyError } = await client.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: totpCode(factor.totp.secret)
    });
    if (verifyError) throw new Error(`verifying the factor failed: ${verifyError.message}`);
  }

  /**
   * The user's own admin writer, acting on a project.
   * @param actor - The signed-in user.
   * @param projectId - The adapter's project.
   */
  function writerOf(actor: Actor, projectId: string): SupabaseAdminWriter {
    return new SupabaseAdminWriter({ fetch, client: actor.client, projectId });
  }

  /**
   * The id of a user's project-scope grant on `P`, read past row-level security.
   * @param actor - The holder.
   */
  async function projectGrantIdOf(actor: Actor): Promise<string> {
    const { data, error } = await service
      .from('grants')
      .select('id')
      .eq('user_id', actor.userId)
      .eq('scope', 'project')
      .eq('target_id', P)
      .single();
    if (error) throw new Error(`read grant failed: ${error.message}`);
    return data.id;
  }

  /** The audit rows of `P`, read by `G` through the table's read policy. */
  async function auditRowsOfP(): Promise<Array<AuditRow>> {
    const { data, error } = await G.client
      .from('admin_audit_log')
      .select('action, project_id, subject_user_id, fields, details')
      .eq('project_id', P);
    if (error) throw new Error(`read audit log failed: ${error.message}`);
    return data;
  }

  /**
   * How many audit rows of `P` carry an action.
   * @param rows - The rows.
   * @param action - The action.
   */
  function countOf(rows: Array<AuditRow>, action: string): number {
    return rows.filter((row) => row.action === action).length;
  }

  beforeAll(async () => {
    service = createClient<Database>(SUPABASE_URL, SECRET_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data, error } = await service.from('projects').select('account_id').eq('id', DEFAULT_PROJECT_ID).single();
    if (error) throw new Error(`read default project failed: ${error.message}`);
    accountId = data.account_id;
    G = await createActor('global', { scope: 'global', role: 'admin', targetId: null });
  }, HANG_GUARD_MS);

  it(
    '1. a global admin creates a project',
    async () => {
      const outcome = await writerOf(G, DEFAULT_PROJECT_ID).createProject({
        accountId,
        name: `Admin writer integration ${RUN_ID}`,
        defaultLocale: 'en'
      });
      if (outcome.type === 'success') projectIds.push(outcome.projectId);
      expect(outcome.type).toBe('success');
      if (outcome.type !== 'success') return;
      expect(outcome.projectId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      P = outcome.projectId;

      PA = await createActor('project-admin', { scope: 'project', role: 'admin', targetId: P });
      PE = await createActor('project-editor', { scope: 'project', role: 'editor', targetId: P });
      PA2 = await createActor('project-admin-2', { scope: 'project', role: 'admin', targetId: P });
    },
    HANG_GUARD_MS
  );

  it(
    '2. project creation answers each refusal with its own outcome',
    async () => {
      const writer = writerOf(G, DEFAULT_PROJECT_ID);
      const base = { accountId, name: `Admin writer integration refused ${RUN_ID}`, defaultLocale: 'en' };

      // No API role can read the tenant zone, so the outcome itself tells which stack this is.
      const withSubdomain = await writer.createProject({ ...base, subdomain: 'one' });
      if (withSubdomain.type === 'success') {
        projectIds.push(withSubdomain.projectId);
        const dotted = await writer.createProject({ ...base, subdomain: 'a.b' });
        if (dotted.type === 'success') projectIds.push(dotted.projectId);
        expect(dotted.type).toBe('invalid-label');
        const reserved = await writer.createProject({ ...base, subdomain: 'admin' });
        if (reserved.type === 'success') projectIds.push(reserved.projectId);
        expect(reserved.type).toBe('reserved-label');
      } else {
        expect(withSubdomain.type).toBe('no-tenant-zone');
      }

      expect((await writerOf(PA, P).createProject(base)).type).toBe('forbidden');
      expect((await writer.createProject({ ...base, accountId: crypto.randomUUID() })).type).toBe('not-found');
      // The writer refuses these locales before any request.
      expect((await writer.createProject({ ...base, locales: ['en'], defaultLocale: 'fi' })).type).toBe(
        'invalid-locales'
      );
      expect((await writer.createProject({ ...base, name: '   ' })).type).toBe('invalid');
    },
    HANG_GUARD_MS
  );

  it(
    '3. only an account or global admin sets a project status',
    async () => {
      const writer = writerOf(G, DEFAULT_PROJECT_ID);
      expect(await writer.setProjectStatus(P, 'suspended')).toEqual({ type: 'success' });
      expect(await writer.setProjectStatus(P, 'active')).toEqual({ type: 'success' });
      expect(await writerOf(PA, P).setProjectStatus(P, 'archived')).toEqual({ type: 'forbidden' });
      expect(await writer.setProjectStatus(crypto.randomUUID(), 'active')).toEqual({ type: 'not-found' });

      const { data } = await service.from('projects').select('status').eq('id', P).single();
      expect(data?.status).toBe('active');
    },
    HANG_GUARD_MS
  );

  it(
    '4. a user lists the projects their grants reach, with the permissions held there',
    async () => {
      const admin = await readUserProjects(PA.client);
      expect(admin.type).toBe('success');
      if (admin.type !== 'success') return;
      const adminEntry = admin.projects.find((project) => project.project_id === P);
      expect(adminEntry?.role).toEqual({ scope: 'project', role: 'admin' });
      expect(adminEntry?.permissions).toContain('project.manage_editors');

      const editor = await readUserProjects(PE.client);
      expect(editor.type).toBe('success');
      if (editor.type !== 'success') return;
      const editorEntry = editor.projects.find((project) => project.project_id === P);
      expect(editorEntry?.role).toEqual({ scope: 'project', role: 'editor' });
      expect(editorEntry?.permissions).not.toContain('project.manage_editors');
    },
    HANG_GUARD_MS
  );

  it(
    '5. a project admin invites editors and not admins, and a global admin invites an admin',
    async () => {
      const writer = writerOf(PA, P);
      const editorAddress = addressOf('invited-editor');
      const invited = await writer.inviteProjectMember('editor', editorAddress);
      expect(invited.type).toBe('success');
      if (invited.type !== 'success') return;
      editorInvitationId = invited.invitationId;

      expect(await writer.inviteProjectMember('editor', editorAddress)).toEqual({ type: 'duplicate' });
      expect(await writer.inviteProjectMember('admin', addressOf('refused-admin'))).toEqual({ type: 'forbidden' });
      expect(await writer.inviteProjectMember('editor', 'not an address')).toEqual({ type: 'invalid' });

      const admin = await writerOf(G, P).inviteProjectMember('admin', addressOf('invited-admin'));
      expect(admin.type).toBe('success');
      if (admin.type !== 'success') return;
      adminInvitationId = admin.invitationId;
    },
    HANG_GUARD_MS
  );

  it(
    "6. a project admin reads the project's own grants and the invitations they could make",
    async () => {
      const outcome = await writerOf(PA, P).listProjectPeople({ page: 1 });
      expect(outcome.type).toBe('success');
      if (outcome.type !== 'success') return;
      const { grants, invitations } = outcome.people;

      const holders = grants.rows.map((row) => ({ user_id: row.user_id, email: row.email, role: row.role }));
      expect(holders).toEqual(
        expect.arrayContaining([
          { user_id: PA.userId, email: PA.email, role: 'admin' },
          { user_id: PA2.userId, email: PA2.email, role: 'admin' },
          { user_id: PE.userId, email: PE.email, role: 'editor' }
        ])
      );
      expect(grants.rows.map((row) => row.user_id)).not.toContain(G.userId);
      expect(grants.total).toBe(3);

      const invitationIds = invitations.rows.map((row) => row.id);
      expect(invitationIds).toContain(editorInvitationId);
      expect(invitations.rows.find((row) => row.id === editorInvitationId)?.expired).toBe(false);
      expect(invitationIds).not.toContain(adminInvitationId);

      expect(await writerOf(PE, P).listProjectPeople({ page: 1 })).toEqual({ type: 'forbidden' });
    },
    HANG_GUARD_MS
  );

  it(
    "7. the audit log records the project's writes and its invitations, and holds no address",
    async () => {
      const before = await auditRowsOfP();
      expect(countOf(before, 'project.create')).toBe(1);
      expect(countOf(before, 'project.status')).toBe(2);
      expect(countOf(before, 'invitation.insert')).toBe(2);
      expect(countOf(before, 'invitation.delete')).toBe(0);

      const writer = writerOf(PA, P);
      expect(await writer.deleteInvitation(editorInvitationId)).toEqual({ type: 'success' });
      expect(await writer.deleteInvitation(editorInvitationId)).toEqual({ type: 'not-deleted' });
      expect(await writerOf(PE, P).deleteInvitation(adminInvitationId)).toEqual({ type: 'not-deleted' });

      const after = await auditRowsOfP();
      expect(countOf(after, 'invitation.delete')).toBe(1);
      for (const row of after) {
        expect(JSON.stringify(row.details)).not.toContain('@');
        expect(row.fields.join(',')).not.toContain('@');
      }
    },
    HANG_GUARD_MS
  );

  it(
    "8. a project admin revokes an editor's grant and not another admin's",
    async () => {
      const writer = writerOf(PA, P);
      const editorGrantId = await projectGrantIdOf(PE);
      const otherAdminGrantId = await projectGrantIdOf(PA2);

      expect(await writer.revokeGrant(editorGrantId)).toEqual({ type: 'success' });
      const revoked = (await auditRowsOfP()).filter((row) => row.action === 'grant.revoke');
      expect(revoked).toHaveLength(1);
      expect(revoked[0].subject_user_id).toBe(PE.userId);

      expect(await writer.revokeGrant(otherAdminGrantId)).toEqual({ type: 'forbidden' });
      expect(await writer.revokeGrant(crypto.randomUUID())).toEqual({ type: 'not-found' });

      const { count } = await service
        .from('grants')
        .select('*', { count: 'exact', head: true })
        .in('id', [editorGrantId, otherAdminGrantId]);
      expect(count).toBe(1);
    },
    HANG_GUARD_MS
  );

  it(
    '9. the combined pending-task queue reads only the projects where the caller has authority',
    async () => {
      const global = await writerOf(G, DEFAULT_PROJECT_ID).listPendingTasksAcross({ projectIds: [P], page: 1 });
      expect(global.type).toBe('success');
      if (global.type !== 'success') return;
      expect(global.page.rows).toEqual([]);
      expect(global.page.total).toBe(0);
      expect(global.page.projects.map((project) => project.id)).toEqual([P]);

      const PE2 = await createActor('project-editor-2', { scope: 'project', role: 'editor', targetId: P });
      const elsewhere = await writerOf(PE2, P).listPendingTasksAcross({ projectIds: [DEFAULT_PROJECT_ID], page: 1 });
      expect(elsewhere).toEqual({ type: 'success', page: { rows: [], total: 0, projects: [] } });
    },
    HANG_GUARD_MS
  );

  it(
    "10. account admins write a project's features, and project admins opt in to its notifications",
    async () => {
      const AA = await createActor('account-admin', { scope: 'account', role: 'admin', targetId: accountId });
      const accountAdmin = writerOf(AA, P);

      expect(await accountAdmin.setProjectFeatures(P, ['x'])).toEqual({ type: 'success' });
      expect(await accountAdmin.getEnabledFeatures()).toEqual({ type: 'success', features: ['x'] });
      expect(await writerOf(PA, P).getEnabledFeatures()).toEqual({ type: 'success', features: ['x'] });

      expect(await accountAdmin.setProjectFeatures(P, null)).toEqual({ type: 'success' });
      expect(await accountAdmin.getEnabledFeatures()).toEqual({ type: 'success', features: [...FEATURE_KEYWORDS] });

      expect(await writerOf(PA, P).setProjectFeatures(P, [])).toEqual({ type: 'forbidden' });
      expect(await accountAdmin.getEnabledFeatures()).toEqual({ type: 'success', features: [...FEATURE_KEYWORDS] });

      expect(await writerOf(PA, P).setSupportNotices(true)).toEqual({ type: 'success' });
      expect(await writerOf(PA, P).setSupportNotices(false)).toEqual({ type: 'success' });

      const PE3 = await createActor('project-editor-3', { scope: 'project', role: 'editor', targetId: P });
      expect(await writerOf(PE3, P).setSupportNotices(true)).toEqual({ type: 'forbidden' });
    },
    HANG_GUARD_MS
  );

  it(
    "11. a project admin writes the project's offered locales, which anyone reads back, and an editor may not",
    async () => {
      const anon = createClient<Database>(SUPABASE_URL, PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      async function localeSettingsOfP(): Promise<unknown> {
        const { data, error } = await anon.rpc('project_locale_settings', { p_project_id: P });
        if (error) throw new Error(`project_locale_settings failed: ${error.message}`);
        return data;
      }

      const projectAdmin = writerOf(PA, P);
      expect(await projectAdmin.setProjectLocales(P, ['en', 'fi'], 'fi')).toEqual({ type: 'success' });
      expect(await localeSettingsOfP()).toEqual({ defaultLocale: 'fi', locales: ['en', 'fi'] });

      const PE4 = await createActor('project-editor-4', { scope: 'project', role: 'editor', targetId: P });
      expect(await writerOf(PE4, P).setProjectLocales(P, ['en'], 'en')).toEqual({ type: 'forbidden' });
      expect(await localeSettingsOfP()).toEqual({ defaultLocale: 'fi', locales: ['en', 'fi'] });

      expect(await projectAdmin.setProjectLocales(P, null, 'en')).toEqual({ type: 'success' });
      expect(await localeSettingsOfP()).toEqual({ defaultLocale: 'en', locales: null });
    },
    HANG_GUARD_MS
  );

  it(
    '12. a global admin sets an account up and operates it, and its own admin may only manage it',
    async () => {
      const operator = writerOf(G, DEFAULT_PROJECT_ID);
      const setUp = {
        key: `integration-${RUN_ID}`,
        accountName: `Integration account ${RUN_ID}`,
        projectName: `Integration first ${RUN_ID}`,
        defaultLocale: 'en',
        adminEmail: addressOf('set-up-admin'),
        limits: {
          maxProjects: 1,
          maxArchivedProjects: 0,
          maxStorageBytes: 3,
          maxDailyMails: 40,
          allowedFeatures: ['llm']
        }
      };
      const first = await operator.setUpAccount(setUp);
      if (first.type === 'success') accountIds.push(first.accountId);
      expect(first).toMatchObject({ type: 'success', created: true });
      if (first.type !== 'success') return;
      const { accountId: X, projectId } = first;
      expect(await operator.setUpAccount(setUp)).toEqual({ ...first, created: false });
      expect(await operator.setUpAccount({ ...setUp, projectName: 'Other' })).toEqual({ type: 'key-reused' });

      const XA = await createActor('own-account-admin', { scope: 'account', role: 'admin', targetId: X });
      const own = writerOf(XA, projectId);
      expect(await own.setUpAccount({ ...setUp, key: `${setUp.key}-2` })).toEqual({ type: 'forbidden' });
      expect(await own.createAccount('Refused')).toEqual({ type: 'forbidden' });
      expect(await own.renameAccount(X, `Renamed ${RUN_ID}`)).toEqual({ type: 'success' });
      expect(await own.renameAccount(accountId, 'Refused')).toEqual({ type: 'not-changed' });
      expect(await own.renameProject(projectId, `Renamed first ${RUN_ID}`)).toEqual({ type: 'success' });
      expect(await own.listAccounts({ page: 1 })).toMatchObject({
        page: {
          total: 1,
          rows: [
            {
              id: X,
              name: `Renamed ${RUN_ID}`,
              limits: { max_projects: 1, max_archived_projects: 0, max_storage_bytes: 3, max_daily_mails: 40 },
              max_projects: 1,
              max_archived_projects: 0,
              max_storage_bytes: 3,
              stored_bytes: 0,
              max_daily_mails: 40,
              daily_mails: 0,
              allowed_features: ['llm']
            }
          ]
        }
      });
      expect(await own.createProject({ accountId: X, name: 'Second', defaultLocale: 'en' })).toEqual({
        type: 'project-limit'
      });
      expect(await own.setProjectFeatures(projectId, ['llm', 'other'])).toEqual({ type: 'feature-not-allowed' });
      expect(
        await own.setAccountLimits(X, {
          maxProjects: null,
          maxArchivedProjects: null,
          maxStorageBytes: null,
          maxDailyMails: null,
          allowedFeatures: null
        })
      ).toEqual({
        type: 'forbidden'
      });

      expect(await own.setProjectStatus(projectId, 'archived')).toEqual({ type: 'archived-limit' });
      expect(await own.listProjectNews(1)).toMatchObject({
        page: { total: 1, rows: [{ kind: 'created', project_id: projectId, account_id: X }] }
      });

      function upload(name: string, bytes: number) {
        return own.uploadBrandingObject({
          path: `${projectId}/project/branding/${name}.png`,
          bytes: new Uint8Array(bytes),
          contentType: 'image/png'
        });
      }
      expect(await upload('too-large', 4)).toEqual({ type: 'storage-full' });
      expect(await upload('fits', 3)).toMatchObject({ type: 'success' });
      expect(await upload('no-room', 1)).toEqual({ type: 'storage-full' });
      await own.removeBrandingObjects([`${projectId}/project/branding/fits.png`]);
      expect(await upload('room-again', 2)).toMatchObject({ type: 'success' });

      expect(await operator.suspendAccount(X, 'integration')).toEqual({ type: 'success' });
      expect(await own.resumeAccount(X, 'integration')).toEqual({ type: 'forbidden' });
      expect(await own.setProjectStatus(projectId, 'active')).toEqual({ type: 'success' });
      const overview = {
        id: projectId,
        account_id: X,
        features: ['llm'],
        pending_tasks: 0,
        hosts: [],
        open_for_voters: false,
        may_manage: true
      };
      expect(await own.listProjectsOverview({ page: 1 })).toMatchObject({
        page: { total: 1, rows: [{ ...overview, status: 'suspended', suspensions: ['integration'] }] }
      });
      expect(await operator.resumeAccount(X, 'integration')).toEqual({ type: 'success' });
      expect(await own.listProjectsOverview({ projectId, accountId: X, status: 'active', page: 1 })).toMatchObject({
        page: { total: 1, rows: [{ ...overview, suspensions: [] }] }
      });

      expect(await own.listAccounts({ accountId: X, page: 1 })).toMatchObject({
        page: { total: 1, may_operate: false }
      });

      const history = await own.listProjectHistory(projectId, 1);
      if (history.type !== 'success') throw new Error(`the history was not read: ${history.type}`);
      expect(history.page.rows).toContainEqual(
        expect.objectContaining({ action: 'project.create', actor_email: null, actor_scope: 'deployment' })
      );
      expect(await writerOf(PA, P).listProjectHistory(projectId, 1)).toEqual({ type: 'forbidden' });

      const template = { version: 1, content: { rows: {} } };
      expect(await own.writeProjectTemplate(projectId, 'Set-up', template)).toEqual({ type: 'forbidden' });
      expect(await operator.writeProjectTemplate(projectId, 'Set-up', template)).toEqual({ type: 'success' });
      expect(await writerOf(PA, P).listProjectTemplates()).toMatchObject({
        templates: expect.arrayContaining([expect.objectContaining({ project_id: projectId, description: 'Set-up' })])
      });
      expect(await writerOf(PA, P).getProjectTemplate(projectId)).toEqual({ type: 'success', template });
      expect(await operator.withdrawProjectTemplate(projectId)).toEqual({ type: 'success' });
      expect(await own.getProjectTemplate(projectId)).toEqual({ type: 'not-found' });

      expect(await writerOf(PA, P).deleteProject(projectId)).toEqual({ type: 'not-deleted' });
      expect(await own.deleteProject(projectId)).toEqual({ type: 'success' });
    },
    HANG_GUARD_MS
  );

  afterAll(async () => {
    if (!service) return;
    const failures = new Array<string>();

    // A project's settings, domains, invitations and audit rows cascade with it, and its grants go with its row's delete trigger.
    for (const projectId of projectIds) {
      const { error } = await service.from('projects').delete().eq('id', projectId);
      if (error) failures.push(`delete project: ${error.message}`);
    }
    for (const id of accountIds) {
      const { error } = await service.from('accounts').delete().eq('id', id);
      if (error) failures.push(`delete account: ${error.message}`);
    }
    if (userIds.length > 0) {
      const { error } = await service.from('grants').delete().in('user_id', userIds);
      if (error) failures.push(`delete grants: ${error.message}`);
    }
    for (const userId of userIds) {
      const { error } = await service.auth.admin.deleteUser(userId);
      if (error) failures.push(`delete user: ${error.message}`);
    }

    // Nothing the run created is left.
    if (projectIds.length > 0) {
      const { count: projects } = await service
        .from('projects')
        .select('*', { count: 'exact', head: true })
        .in('id', projectIds);
      if (projects !== 0) failures.push(`${projects} project(s) left`);
      const { count: invitations } = await service
        .from('invitations')
        .select('*', { count: 'exact', head: true })
        .in('project_id', projectIds);
      if (invitations !== 0) failures.push(`${invitations} invitation(s) left`);
      const { count: auditRows } = await service
        .from('admin_audit_log')
        .select('*', { count: 'exact', head: true })
        .in('project_id', projectIds);
      if (auditRows !== 0) failures.push(`${auditRows} audit row(s) left`);
      const { count: projectGrants } = await service
        .from('grants')
        .select('*', { count: 'exact', head: true })
        .in('target_id', projectIds);
      if (projectGrants !== 0) failures.push(`${projectGrants} grant(s) on a run project left`);
    }
    if (userIds.length > 0) {
      const { count } = await service.from('grants').select('*', { count: 'exact', head: true }).in('user_id', userIds);
      if (count !== 0) failures.push(`${count} grant(s) left`);
      for (const userId of userIds) {
        const { data } = await service.auth.admin.getUserById(userId);
        if (data?.user) failures.push('a user is left');
      }
    }

    if (failures.length > 0) throw new Error(`teardown left state behind: ${failures.join('; ')}`);
  }, HANG_GUARD_MS);
});
