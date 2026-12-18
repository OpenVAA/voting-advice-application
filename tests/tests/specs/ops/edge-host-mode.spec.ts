import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { serverAnswersTimeout } from '../../helpers';
import { checkCode, requestRecovery } from '../../utils/accountAccessClient';
import { signInWithPassword } from '../../utils/authApi';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * # The Edge Functions in host mode, for two projects
 *
 * Observes on the running stack, with the functions served in host mode by `tests/scripts/e2e-run.sh` under `PLAYWRIGHT_EDGE_HOST_MODE`, that each project with a verified primary host is served as itself:
 *
 * 1. A Contestant App recovery mail of each of projects A and B carries a link on that project's own origin, `http://<its host>:5173/`, under the project's display name (A) or the deployment sender alone (B), with the project's explicit contact (A) or the deployment's default contact `MAIL_REPLY_TO` (B) as its Reply-To.
 * 2. An Admin App recovery mail of A's admin carries a link on the central origin `http://admin.localhost:5173/` (the run's `ADMIN_ORIGIN`) with `next=%2Fadmin`. The link is not opened: the frontend of this run is single mode.
 * 3. A bulk mail of each project's admin carries the same sender name and Reply-To as its account mail.
 * 4. Project C, which has no host, is refused with each function's bad-request answer.
 * 5. The edge runtime's log (`E2E_EDGE_LOG`) holds a `mail` line of each function for each of A and B, and no line of the spec names C or a test address.
 *
 * ## What it writes
 *
 * Three projects with fixed ids under the default account, each with a settings row; a verified primary host for A and B through the test-only `test_project_primary_host_set`, which the wrapper installs for this run alone; per project an admin with a password and a candidate's editor with a password, under the spec's address prefix. `beforeAll` and `afterAll` remove the users under the prefix and the three projects, whatever run left them, and `afterAll` asserts that nothing is left.
 *
 * ## How the log is read
 *
 * The runtime writes each function line as `<timestamp> [<level>] {json}`, so a line is parsed from its first `{`. Only the lines after the spec's start are judged. Without `E2E_EDGE_LOG` the spec fails by name: run it through the wrapper.
 *
 * Rigidity contract: hard assertions only, none soft, none inside a try-catch or a swallowed promise. No token, key or password is logged.
 */

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

/** The functions' template, from which the run's Edge file copies `SMTP_FROM` and `MAIL_REPLY_TO`. */
const FUNCTIONS_TEMPLATE = fs
  .readFileSync(path.join(REPO_ROOT, 'apps/supabase/supabase/functions/.env.example'), 'utf8')
  .split('\n');

/** The value of a template line. */
function templateValue(name: string): string {
  const line = FUNCTIONS_TEMPLATE.find((l) => l.startsWith(`${name}=`));
  if (!line) throw new Error(`the functions template has no ${name}`);
  return line.slice(name.length + 1).trim();
}

/** The deployment's sending address and default contact in this run. */
const SMTP_FROM = templateValue('SMTP_FROM');
const MAIL_REPLY_TO = templateValue('MAIL_REPLY_TO');

/** The Mailpit REST API, resolved as the shared mail fixture resolves it. */
const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:54324';

/** The account every project of the spec belongs to. */
const DEFAULT_ACCOUNT_ID = '00000000-0000-0000-0000-000000000001';

/** The spec's projects: A with a host, a display name and a contact; B with a host only; C with nothing. */
const PROJECT = {
  a: '00000000-0000-0000-0000-000000270a01',
  b: '00000000-0000-0000-0000-000000270a02',
  c: '00000000-0000-0000-0000-000000270a03'
} as const;
type ProjectKey = keyof typeof PROJECT;

/** The verified primary hosts of A and B. */
const HOST = { a: 'e2e-270-a.localhost', b: 'e2e-270-b.localhost' } as const;

/** The port the run's links carry. */
const PORT = '5173';

/** The central origin the run's Admin App links start with. */
const ADMIN_ORIGIN = `http://admin.localhost:${PORT}`;

/** A's display name. */
const SENDER_NAME_A = 'Edge Host A';

/** The beginning of every address the spec writes, which the cleanup finds them by. */
const ADDRESS_PREFIX = 'edge-host-mode-';

/** This run's tag, in every address. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** A's explicit public contact. Not a user. */
const CONTACT_A = `${ADDRESS_PREFIX}contact-a@test.openvaa.local`;

/** The password of every user the spec creates. */
const PASSWORD = `Edge-host-${crypto.randomUUID()}`;

/** The address of a project's admin or candidate editor in this run. */
function addressOf(project: ProjectKey, role: 'admin' | 'candidate'): string {
  return `${ADDRESS_PREFIX}${RUN_TAG}-${project}-${role}@test.openvaa.local`;
}

/** How long a poll of a mail or a log line waits. */
const POLL_TIMEOUT = serverAnswersTimeout(4);

/** A message's sender and Reply-To as Mailpit read them. */
interface MailHeaders {
  fromName: string;
  fromAddress: string;
  replyTo: Array<string>;
}

/** The sender and Reply-To of one Mailpit message, read from its message API by id. */
async function mailHeaders(id: string): Promise<MailHeaders> {
  const response = await fetch(`${MAILPIT_URL}/api/v1/message/${id}`);
  expect(response.status, `Mailpit answered the message read of ${id}`).toBe(200);
  const message = (await response.json()) as {
    From: { Name: string; Address: string };
    ReplyTo?: Array<{ Name: string; Address: string }> | null;
  };
  return {
    fromName: message.From.Name,
    fromAddress: message.From.Address,
    replyTo: (message.ReplyTo ?? []).map((entry) => entry.Address)
  };
}

/** The confirm-page link of a mail's HTML. */
function confirmLinkOf(html: string): string {
  const links = [...html.matchAll(/href="([^"]+)"/g)].map((match) => match[1].replace(/&amp;/g, '&'));
  const confirm = links.filter((link) => link.includes('/auth/confirm?'));
  expect(confirm, 'the mail holds one confirm-page link').toHaveLength(1);
  return confirm[0];
}

/** One function line of the edge log. */
interface EdgeLine {
  fn?: string;
  event?: string;
  project?: string;
  mail?: string;
  outcome?: string;
}

/** The path of the edge runtime's log, which the wrapper hands the specs. */
function edgeLogPath(): string {
  const logPath = process.env.E2E_EDGE_LOG;
  if (!logPath) {
    throw new Error(
      'E2E_EDGE_LOG is not set: run this spec through tests/scripts/e2e-run.sh with PLAYWRIGHT_EDGE_HOST_MODE=1'
    );
  }
  return logPath;
}

/** The log's text from a byte offset on. */
function edgeLogFrom(offset: number): string {
  return fs.readFileSync(edgeLogPath()).subarray(offset).toString('utf8');
}

/** The function lines of a log text, each parsed from its first `{`. */
function functionLines(text: string): Array<EdgeLine> {
  return text
    .split('\n')
    .filter((line) => line.includes('"fn":'))
    .map((line) => JSON.parse(line.slice(line.indexOf('{'))) as EdgeLine);
}

test.describe('the Edge Functions in host mode, for two projects', () => {
  test.describe.configure({ mode: 'serial' });

  const e2eProjectId = resolveE2eProjectId();
  let service: SupabaseClient;
  /** The byte length of the edge log when the spec started. */
  let logOffset = 0;
  /** Each project's candidate editor's user id. */
  const candidateUserIds = {} as Record<ProjectKey, string>;

  /** Remove every user under the prefix, whatever run made them, then the three projects with every row in them. */
  async function removeEverything(): Promise<void> {
    await new SupabaseAdminClient().removeUsersByEmailPrefix(ADDRESS_PREFIX);
    const { error } = await service.from('projects').delete().in('id', Object.values(PROJECT));
    if (error) throw new Error(`removeEverything: projects delete failed: ${error.message}`);
  }

  /** How many of the spec's projects exist. */
  async function projectsLeft(): Promise<number> {
    const { count, error } = await service
      .from('projects')
      .select('id', { count: 'exact', head: true })
      .in('id', Object.values(PROJECT));
    if (error) throw new Error(`projectsLeft: ${error.message}`);
    return count ?? 0;
  }

  /** A project's admin's access token. */
  async function adminToken(project: ProjectKey): Promise<string> {
    return (await signInWithPassword({ email: addressOf(project, 'admin'), password: PASSWORD })).accessToken;
  }

  /** One `send-email` call by a project's admin. */
  async function sendEmail(project: ProjectKey, recipients: Array<string>): Promise<{ status: number; body: unknown }> {
    const response = await fetch(`${supabaseUrl()}/functions/v1/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await adminToken(project)}`,
        apikey: supabasePublishableKey()
      },
      body: JSON.stringify({
        templates: { en: { subject: `${RUN_TAG} bulk ${project}`, body: 'Hello {{ candidate.first_name }}' } },
        recipient_user_ids: recipients,
        project_id: PROJECT[project]
      })
    });
    return { status: response.status, body: await response.json() };
  }

  test.beforeAll(async () => {
    service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
    logOffset = fs.statSync(edgeLogPath()).size;
    await removeEverything();
    const settings: Record<ProjectKey, Record<string, unknown>> = {
      a: { mail: { senderName: SENDER_NAME_A }, admin: { email: CONTACT_A } },
      b: {},
      c: {}
    };
    for (const project of ['a', 'b', 'c'] as const) {
      const id = PROJECT[project];
      const { error: projectError } = await service
        .from('projects')
        .insert({ id, account_id: DEFAULT_ACCOUNT_ID, name: `Edge host ${project}`, default_locale: 'en' });
      if (projectError) throw new Error(`beforeAll: projects insert failed: ${projectError.message}`);
      const { error: settingsError } = await service
        .from('app_settings')
        .insert({ project_id: id, settings: settings[project] });
      if (settingsError) throw new Error(`beforeAll: app_settings insert failed: ${settingsError.message}`);
      if (project !== 'c') {
        const { error: hostError } = await service.rpc('test_project_primary_host_set', {
          p_project_id: id,
          p_host: HOST[project]
        });
        if (hostError) throw new Error(`beforeAll: test_project_primary_host_set failed: ${hostError.message}`);
      }
      const dataset = new SupabaseAdminClient(undefined, undefined, id);
      await dataset.forceRegisterAdmin(addressOf(project, 'admin'), PASSWORD);
      await dataset.forceRegisterUser(addressOf(project, 'candidate'), PASSWORD, { acceptTermsOfUse: false });
      const user = await dataset.getAuthUserByEmail(addressOf(project, 'candidate'));
      if (!user) throw new Error(`beforeAll: no user for project ${project}`);
      candidateUserIds[project] = user.id;
      await dataset.createCandidateEditedBy(user.id, { firstName: `Edge${project.toUpperCase()}`, lastName: RUN_TAG });
    }
  });

  test.afterAll(async () => {
    if (!service) return;
    await removeEverything();
    expect(await new SupabaseAdminClient().countUsersByEmailPrefix(ADDRESS_PREFIX)).toBe(0);
    expect(await projectsLeft()).toBe(0);
  });

  test('runs with the functions in host mode, on port 5173', async () => {
    expect(process.env.FRONTEND_PORT, 'the opt-in run is made with FRONTEND_PORT=5173').toBe(PORT);
    const { data: e2eHosts, error } = await service
      .from('project_domains')
      .select('host')
      .eq('project_id', e2eProjectId);
    expect(error).toBeNull();
    expect(e2eHosts, 'the suite’s own project has no host, so host mode refuses it').toEqual([]);
    // Single mode serves the suite's own project and refuses A; host mode does the reverse.
    expect(
      {
        suiteProject: await checkCode({ projectId: e2eProjectId, code: 'NOCODE' }),
        projectA: await checkCode({ projectId: PROJECT.a, code: 'NOCODE' })
      },
      'the functions run in host mode: run this spec with FRONTEND_PORT=5173 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh … --project edge-host-mode'
    ).toEqual({
      suiteProject: { status: 400, body: { error: 'bad-request' } },
      projectA: { status: 200, body: { status: 'unknown' } }
    });
  });

  test('mails each project’s Contestant App link on its own origin, as itself', async () => {
    for (const project of ['a', 'b'] as const) {
      expect(
        await requestRecovery({ projectId: PROJECT[project], email: addressOf(project, 'candidate'), locale: 'en' })
      ).toEqual({
        status: 200,
        body: { accepted: true }
      });
    }
    const expected = {
      a: { fromName: SENDER_NAME_A, replyTo: [CONTACT_A] },
      b: { fromName: '', replyTo: [MAIL_REPLY_TO] }
    };
    for (const project of ['a', 'b'] as const) {
      const mail = await createEmailBucket(null, addressOf(project, 'candidate')).getEmail(0);
      const link = confirmLinkOf(mail.html);
      expect(link.startsWith(`http://${HOST[project]}:${PORT}/`), `${project}'s link starts with its own origin`).toBe(
        true
      );
      expect(new URL(link).searchParams.has('next')).toBe(false);
      expect(await mailHeaders(mail.id)).toEqual({ ...expected[project], fromAddress: SMTP_FROM });
    }
  });

  test('mails an Admin App link on the central origin', async () => {
    expect(
      await requestRecovery({ projectId: PROJECT.a, email: addressOf('a', 'admin'), locale: 'en', app: 'admin' })
    ).toEqual({ status: 200, body: { accepted: true } });
    const mail = await createEmailBucket(null, addressOf('a', 'admin')).getEmail(0);
    const link = confirmLinkOf(mail.html);
    expect(link.startsWith(`${ADMIN_ORIGIN}/`)).toBe(true);
    expect(link.startsWith(`http://${HOST.a}:${PORT}/`)).toBe(false);
    expect(link).toContain('next=%2Fadmin');
    expect(await mailHeaders(mail.id)).toEqual({
      fromName: SENDER_NAME_A,
      fromAddress: SMTP_FROM,
      replyTo: [CONTACT_A]
    });
  });

  test('sends each project’s bulk mail as itself', async () => {
    const expected = {
      a: { fromName: SENDER_NAME_A, replyTo: [CONTACT_A] },
      b: { fromName: '', replyTo: [MAIL_REPLY_TO] }
    };
    for (const project of ['a', 'b'] as const) {
      const answer = await sendEmail(project, [candidateUserIds[project]]);
      expect(answer.status).toBe(200);
      expect((answer.body as { sent?: number }).sent).toBe(1);
      const mail = await createEmailBucket(null, addressOf(project, 'candidate')).getEmail(
        `${RUN_TAG} bulk ${project}`
      );
      expect(await mailHeaders(mail.id)).toEqual({ ...expected[project], fromAddress: SMTP_FROM });
    }
  });

  test('refuses a project without a verified primary host', async () => {
    expect(await checkCode({ projectId: PROJECT.c, code: 'NOCODE' })).toEqual({
      status: 400,
      body: { error: 'bad-request' }
    });
    expect(await requestRecovery({ projectId: PROJECT.c, email: addressOf('c', 'candidate'), locale: 'en' })).toEqual({
      status: 400,
      body: { error: 'bad-request' }
    });
    expect(await sendEmail('c', [candidateUserIds.c])).toEqual({ status: 400, body: { error: 'Invalid project_id' } });
  });

  test('logs each project’s mail under its own id', async () => {
    const wanted: Array<EdgeLine> = [
      { fn: 'account-access', project: PROJECT.a },
      { fn: 'account-access', project: PROJECT.b },
      { fn: 'send-email', project: PROJECT.a },
      { fn: 'send-email', project: PROJECT.b }
    ];
    await expect
      .poll(
        () => {
          const mails = functionLines(edgeLogFrom(logOffset)).filter(
            (line) => line.event === 'mail' && line.outcome === 'sent'
          );
          return wanted.filter((want) => !mails.some((line) => line.fn === want.fn && line.project === want.project));
        },
        { message: 'a sent mail line of each function for each of A and B', timeout: POLL_TIMEOUT }
      )
      .toEqual([]);

    const lines = functionLines(edgeLogFrom(logOffset)).filter(
      (line) => (line.fn === 'account-access' || line.fn === 'send-email') && line.project !== undefined
    );
    const allowed: Array<string> = [PROJECT.a, PROJECT.b, e2eProjectId];
    expect(lines.filter((line) => !allowed.includes(line.project as string))).toEqual([]);

    const wholeLog = fs.readFileSync(edgeLogPath(), 'utf8').toLowerCase();
    for (const project of ['a', 'b', 'c'] as const) {
      for (const role of ['admin', 'candidate'] as const) {
        expect(wholeLog.includes(addressOf(project, role).toLowerCase()), `the log names ${project}'s ${role}`).toBe(
          false
        );
      }
    }
    expect(wholeLog.includes(CONTACT_A.toLowerCase())).toBe(false);
  });
});
