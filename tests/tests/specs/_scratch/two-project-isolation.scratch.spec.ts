import { staticSettings } from '@openvaa/app-shared';
import {
  BUILT_IN_OVERRIDES,
  BUILT_IN_TEMPLATES,
  createServiceRoleClient,
  fanOutLocales,
  runPipeline,
  Writer
} from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { extractServedProjectId } from '../../support/servedProject';
import { freshPassword } from '../../utils/invitationConstants';
import { centralOriginFromEnv, runOriginFromEnv } from '../../utils/runOrigin';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';

/**
 * # Two projects served by one host-mode frontend never cross
 *
 * A throwaway, tightly scoped test outside the canonical suite: it runs only in the opt-in project `scratch-two-project-isolation`, under both `PLAYWRIGHT_FRONTEND_HOST_MODE` and `PLAYWRIGHT_EDGE_HOST_MODE`, with the wrapper serving the frontend in host mode on `*.localhost:5173` and the Edge Functions in host mode. To be integrated into the canonical suite at milestone close (see phase 274).
 *
 * Two projects of the spec's own, A and B, are served on their own tenant hosts of the one frontend process.
 *
 * 0. Both modes are on: the central host's `/` answers 404, the functions accept an Admin App recovery that names no project, and each tenant host is mapped to its own project and serves it.
 *
 * The tests run in file order in one worker, and each is independent of the others' outcome.
 *
 * ## What it writes
 *
 * Two projects of fixed ids under the default account, each with the `perm-1e1cg1co` dataset and its settings row, made distinct by three tokens, each read by the checks of its own kind alone: a data tag in each election's name in every locale, a contact token in the project's published contact, and an override token in its `dynamic.appName` translation override per offered locale. A is offered in `en` and `fi` with `en` its default, B in `fi` and `sv` with `fi` its default. Three admins under the address prefix `e2e-273-`: α of A, β of B and γ of both, through two project-scope admin grants and no account or global grant, since both projects share the default account with the default project. Each tenant host is mapped last, so nothing reaches a tenant host before every value it serves is written, and nothing writes a served value afterwards.
 *
 * `beforeAll` first removes both projects, with every row in them, and every user under the prefix, whatever run left them; `afterAll` removes them again and asserts that nothing is left. The wrapper's teardown removes every subdomain host under `localhost`.
 */

/** Project A: a fixed id under the default account, so a run that stopped half way leaves nothing the next run cannot find. */
const PROJECT_A = '00000000-0000-0000-0000-000000273a01';

/** Project B, as {@link PROJECT_A}. */
const PROJECT_B = '00000000-0000-0000-0000-000000273b01';

/** Each project's tenant label under the run's `tenant_zone`. */
const LABEL = { a: 'e2e-273-a', b: 'e2e-273-b' } as const;

/** The prefix of every address the spec makes. */
const ADDRESS_PREFIX = 'e2e-273-';

/** The dataset each project holds: one election, one constituency group, one constituency. */
const DATASET_TEMPLATE = 'perm-1e1cg1co';

/** One project of the spec's own and everything that tells it apart from the other. */
interface OwnProject {
  id: string;
  label: string;
  /** In every locale of each election's name. */
  dataTag: string;
  /** Inside the address of the project's published contact. */
  contactToken: string;
  /** The `dynamic.appName` override is this token followed by the locale. */
  appNameToken: string;
  defaultLocale: string;
  locales: ReadonlyArray<string>;
}

const A: OwnProject = {
  id: PROJECT_A,
  label: LABEL.a,
  dataTag: 'TWOPROJ-A-273',
  contactToken: 'contact-a-273',
  appNameToken: 'APPNAME-A-273',
  defaultLocale: 'en',
  locales: ['en', 'fi']
};

const B: OwnProject = {
  id: PROJECT_B,
  label: LABEL.b,
  dataTag: 'TWOPROJ-B-273',
  contactToken: 'contact-b-273',
  appNameToken: 'APPNAME-B-273',
  defaultLocale: 'fi',
  locales: ['fi', 'sv']
};

/** The three admins: α of A, β of B, γ of both. */
const ADMIN = {
  alpha: { email: `${ADDRESS_PREFIX}alpha@example.org`, password: freshPassword() },
  beta: { email: `${ADDRESS_PREFIX}beta@example.org`, password: freshPassword() },
  gamma: { email: `${ADDRESS_PREFIX}gamma@example.org`, password: freshPassword() }
} as const;

/** Every locale of the deployment's pool. */
const POOL_LOCALES = staticSettings.supportedLocales.map(({ code }) => code);

/** Time for `beforeAll` and `afterAll`, which write and remove two datasets. */
const HOOK_TIMEOUT = 300_000;

const runOrigin = runOriginFromEnv();
const centralOrigin = centralOriginFromEnv();

/**
 * A tenant host's origin: the run's origin with its hostname replaced by `<label>.localhost`.
 *
 * @param label - The tenant label.
 */
function tenantOrigin(label: string): string {
  const url = new URL(runOrigin);
  url.hostname = `${label}.localhost`;
  return url.origin;
}

/** A service-role client, for the rows no project-scoped helper reaches. */
function serviceClient() {
  return createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
}

/**
 * The admin client of a project.
 *
 * @param projectId - The project.
 */
function adminClientOf(projectId: string): SupabaseAdminClient {
  return new SupabaseAdminClient(supabaseUrl(), supabaseSecretKey(), projectId);
}

/** The published contact of a project, its address holding the project's contact token. */
function contactOf(project: OwnProject): string {
  return `${project.contactToken}@example.org`;
}

/** Remove both projects with every row in them, and every user under the address prefix with the user's grants. */
async function removeEverything(): Promise<void> {
  await adminClientOf(PROJECT_A).removeUsersByEmailPrefix(ADDRESS_PREFIX);
  const { error } = await serviceClient().from('projects').delete().in('id', [PROJECT_A, PROJECT_B]);
  if (error) throw new Error(`removeEverything: deleting the projects failed: ${error.message}`);
}

/**
 * Create a project with its dataset, its tagged election names, its published contact, its `dynamic.appName` overrides and its locales. Its host is mapped separately, by {@link mapHost}.
 *
 * @param project - The project.
 */
async function createProject(project: OwnProject): Promise<void> {
  const service = serviceClient();
  const client = adminClientOf(project.id);
  await client.ensureProject();

  const template = BUILT_IN_TEMPLATES[DATASET_TEMPLATE];
  if (!template) throw new Error(`createProject: no template ${DATASET_TEMPLATE}`);
  const rows = runPipeline({ ...template, projectId: project.id }, BUILT_IN_OVERRIDES[DATASET_TEMPLATE] ?? {});
  fanOutLocales(rows, template, template.seed ?? 42);
  await new Writer({ projectId: project.id }).write(rows, template.externalIdPrefix ?? '', {
    openForVoters: template.openForVoters,
    portraits: template.portraits,
    templateName: DATASET_TEMPLATE
  });

  const { data: elections, error: electionsError } = await service
    .from('elections')
    .select('id, name')
    .eq('project_id', project.id);
  if (electionsError) throw new Error(`createProject: reading the elections failed: ${electionsError.message}`);
  if (!elections || elections.length === 0) throw new Error(`createProject: ${project.id} holds no election`);
  for (const election of elections) {
    const written = (election.name ?? {}) as Record<string, string>;
    const locales = new Set([...Object.keys(written), ...POOL_LOCALES]);
    const name = Object.fromEntries(
      [...locales].map((locale) => [locale, `${project.dataTag} ${written[locale] ?? written.en ?? locale}`])
    );
    const { error } = await service.from('elections').update({ name }).eq('id', election.id);
    if (error) throw new Error(`createProject: tagging election ${election.id} failed: ${error.message}`);
  }

  await client.updateAppSettings({ admin: { email: contactOf(project) } });
  const appName = Object.fromEntries(project.locales.map((locale) => [locale, `${project.appNameToken} ${locale}`]));
  const { data: updated, error: customizationError } = await service
    .from('app_settings')
    .update({ customization: { translationOverrides: { 'dynamic.appName': appName } } })
    .eq('project_id', project.id)
    .select('id');
  if (customizationError)
    throw new Error(`createProject: writing the translation overrides failed: ${customizationError.message}`);
  if (!updated || updated.length !== 1) throw new Error(`createProject: ${project.id} has no settings row`);

  await client.setProjectLocales(project.locales, project.defaultLocale);
}

/**
 * Map a project's tenant label under the run's `tenant_zone` to it, as its verified primary subdomain host.
 *
 * @param project - The project.
 */
async function mapHost(project: OwnProject): Promise<void> {
  const { data: host, error } = await serviceClient().rpc('test_project_subdomain_set', {
    p_project_id: project.id,
    p_label: project.label
  });
  if (error) throw new Error(`mapHost: test_project_subdomain_set failed for ${project.label}: ${error.message}`);
  expect(String(host), `the host test_project_subdomain_set wrote for ${project.id}`).toBe(
    `${project.label}.localhost`
  );
}

/** Make α admin of A, β admin of B and γ admin of both, each through project-scope admin grants alone. */
async function createAdmins(): Promise<void> {
  const clientA = adminClientOf(PROJECT_A);
  await clientA.forceRegisterAdmin(ADMIN.alpha.email, ADMIN.alpha.password);
  await adminClientOf(PROJECT_B).forceRegisterAdmin(ADMIN.beta.email, ADMIN.beta.password);
  await clientA.forceRegisterAdmin(ADMIN.gamma.email, ADMIN.gamma.password);

  const gamma = await clientA.getAuthUserByEmail(ADMIN.gamma.email);
  if (!gamma) throw new Error(`createAdmins: no user ${ADMIN.gamma.email}`);
  const { error } = await serviceClient()
    .from('grants')
    .insert({ user_id: gamma.id, scope: 'project', target_type: null, target_id: PROJECT_B, role: 'admin' });
  if (error) throw new Error(`createAdmins: inserting γ's grant on ${PROJECT_B} failed: ${error.message}`);

  const byTarget = (rows: Array<{ target_id: string | null }>) =>
    [...rows].sort((x, y) => String(x.target_id).localeCompare(String(y.target_id)));
  expect(
    byTarget(await clientA.grantRowsForUser(ADMIN.gamma.email)),
    "γ's grants: a project admin of A and of B"
  ).toEqual([
    { scope: 'project', target_type: null, target_id: PROJECT_A, role: 'admin' },
    { scope: 'project', target_type: null, target_id: PROJECT_B, role: 'admin' }
  ]);
}

test.beforeAll(async () => {
  test.setTimeout(HOOK_TIMEOUT);
  await removeEverything();
  await createProject(A);
  await createProject(B);
  await createAdmins();
  await mapHost(A);
  await mapHost(B);
});

test.afterAll(async () => {
  test.setTimeout(HOOK_TIMEOUT);
  await removeEverything();
  const { data, error } = await serviceClient().from('projects').select('id').in('id', [PROJECT_A, PROJECT_B]);
  if (error) throw new Error(`afterAll: reading the projects failed: ${error.message}`);
  expect(data, 'the projects the spec left').toEqual([]);
  expect(
    await adminClientOf(PROJECT_A).countUsersByEmailPrefix(ADDRESS_PREFIX),
    'the users the spec left under its address prefix'
  ).toBe(0);
});

/**
 * One `POST` to `account-access` as an anonymous visitor, with a body that names no project.
 *
 * @param body - The body, which carries no `project_id`.
 * @returns The status and the parsed body.
 */
async function projectlessAccountAccess(body: Record<string, string>): Promise<{ status: number; body: unknown }> {
  const key = supabasePublishableKey();
  const response = await fetch(`${supabaseUrl()}/functions/v1/account-access`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify(body)
  });
  return { status: response.status, body: await response.json() };
}

/**
 * The project the database maps a host to, asked anonymously, as the frontend server asks.
 *
 * @param host - The host asked.
 * @returns The project's id, or `null` when no project holds the host.
 */
async function projectForHost(host: string): Promise<string | null> {
  const key = supabasePublishableKey();
  const response = await fetch(`${supabaseUrl()}/rest/v1/rpc/project_for_host`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify({ p_host: host })
  });
  if (!response.ok) throw new Error(`project_for_host(${host}): HTTP ${response.status} ${await response.text()}`);
  const project: unknown = await response.json();
  return project === null ? null : String(project);
}

test('two-project isolation: both projects are served on their own hosts, and the functions in host mode', async () => {
  expect(
    new URL(runOrigin).hostname,
    'the runner names no tenant host: E2E_FRONTEND_HOST_MODE is unset, so the wrapper did not run with PLAYWRIGHT_FRONTEND_HOST_MODE'
  ).toBe('e2e.localhost');
  expect(new URL(centralOrigin).hostname, 'the runner names no central host').toBe('admin.localhost');

  const centralRoot = await fetch(`${centralOrigin}/`, { redirect: 'manual' });
  expect(
    centralRoot.status,
    'the central host admin.localhost serves a page at /: the frontend runs in single mode, not host mode'
  ).toBe(404);

  const recovery = await projectlessAccountAccess({
    operation: 'request-recovery',
    email: `${ADDRESS_PREFIX}nobody-${Date.now()}@example.org`,
    locale: 'en',
    app: 'admin'
  });
  expect(
    recovery,
    'account-access refuses an Admin App recovery that names no project: the functions run in single mode, not host mode'
  ).toEqual({ status: 200, body: { accepted: true } });

  for (const { label, id } of [A, B]) {
    const host = `${label}.localhost`;
    expect(await projectForHost(host), `the project the database maps ${host} to`).toBe(id);
    const response = await fetch(`${tenantOrigin(label)}/`);
    expect(response.status, `the status of ${host}/`).toBe(200);
    expect(extractServedProjectId(await response.text()), `the project ${host} serves`).toBe(id);
  }
});
