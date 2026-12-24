import { readFileSync } from 'node:fs';
import path from 'node:path';
import { deriveTheme, staticSettings, themeDeclarations, validateStoredCustomization } from '@openvaa/app-shared';
import { readWoff2Metrics } from '@openvaa/app-shared/fonts';
import { createServiceRoleClient, PERM_BRANDING_THEME } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { expectHostModeRun, mapSubdomain } from '../../fixtures/host-mode/hostMode.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { createSupportForm, routeSupportFilings, supportDialog } from '../../fixtures/support/supportForm.fixture';
import { expectNotifyState, noticesFor, NOTIFY_TIMEOUT } from '../../fixtures/support/supportNotify.fixture';
import { setContactOptIn, ticketsByMarker } from '../../fixtures/support/supportQueue.fixture';
import { createVoterNav } from '../../fixtures/voter/voterNavFixture.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { setupFromTemplate } from '../../setup/shared/setupFromTemplate';
import { extractServedProjectId } from '../../support/servedProject';
import { requestRecovery } from '../../utils/accountAccessClient';
import { projectForHost, rpcAs, signInWithPassword } from '../../utils/authApi';
import {
  brandingUrlsOf,
  expectBrandFavicon,
  expectBrandFont,
  expectFontLoaded,
  expectHeaderLogo,
  expectPalettePainted,
  expectPoster
} from '../../utils/branding';
import { readPreviewTags } from '../../utils/frontPage';
import { freshPassword, TWO_PROJECT_ISOLATION_ADDRESS_PREFIX as ADDRESS_PREFIX } from '../../utils/invitationConstants';
import { messageOf } from '../../utils/messages';
import { centralOriginFromEnv, tenantOrigin } from '../../utils/runOrigin';
import { readRootAttribute, readServedLocales } from '../../utils/servedLocales';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { testIds } from '../../utils/testIds';
import { TESTS_DIR } from '../../utils/testsDir';
import type { ThemeInput } from '@openvaa/app-shared';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import type { BrandingUrls } from '../../utils/branding';

/**
 * # Two projects served by one host-mode frontend never cross
 *
 * It runs only in the opt-in project `two-project-isolation`, under both `PLAYWRIGHT_FRONTEND_HOST_MODE` and `PLAYWRIGHT_EDGE_HOST_MODE`, with the wrapper serving the frontend in host mode on `*.localhost:5173` and the Edge Functions in host mode. No default run serves that posture, since it answers 404 on every host no project holds.
 *
 * Two projects of the spec's own, A and B, are served on their own tenant hosts of the one frontend process.
 *
 * 0. Both modes are on: the central host's `/` answers 404, the functions accept an Admin App recovery that names no project, and each tenant host is mapped to its own project and serves it.
 * 1. Under bursts of concurrent requests to both hosts, every answer serves its own project's id, data tag and contact, and never the other's.
 * 2. Under bursts, every answer's title carries its own project's `dynamic.appName` override in the locale it is served in, and no answer carries the other's; the same reads made one at a time come first.
 * 3. Under bursts, `/` is served in each project's own default locale.
 * 4. Under bursts, each project publishes its own offered locales, a prefix it does not serve answers 307 to the unprefixed path, and a prefix it offers is served in that locale.
 * 5. Under bursts, every answer carries its own project's brand and nothing of the other's: the colours of both schemes, the font family and its file, the logo, the favicon, the poster and the link preview image; the same reads made one at a time come first.
 * 6. Two browser contexts opening the two hosts at once each show their own title, language and language switcher, and paint their own colours, font, header logo, favicon, poster and link preview image.
 * 7. On the central host, α, β and γ signed in in contexts of their own each land in their own first project, γ reaches both, and a project the admin holds no Admin App grant in answers a bare 404, its page and its API alike; a tenant host's `/admin` answers 404.
 * 8. A support ticket filed through the form on each tenant host, in two contexts at once, lands in its own project, is listed in its own admin's queue and not the other's, and is mailed to its own opted-in admin and never to the other project's, with a link to the ticket in the Admin App on the central host.
 *
 * A burst is one sequential request per host, to warm the server, and then rounds of requests all made at once; every answer is checked on its own, and a failure says how many of how many answers crossed.
 *
 * The tests run in file order in one worker, and each is independent of the others' outcome.
 *
 * ## What it writes
 *
 * Two projects of fixed ids under the default account, each with the `perm-1e1cg1co` dataset and its settings row, made distinct by three tokens and a brand, each read by the checks of its own kind alone: a data tag in each election's name in every locale, a contact token in the project's published contact, and an override token in its `dynamic.appName` translation override per offered locale. The brand is a theme, a font family, a logo, a favicon, a poster and a link preview image, none the same in both; the files are the committed ones of `@openvaa/dev-seed`, uploaded under each project's own storage prefix, so an address names its project. A is offered in `en` and `fi` with `en` its default, B in `fi` and `sv` with `fi` its default. Three admins under the address prefix `two-project-isolation-`: α of A, β of B and γ of both, through two project-scope admin grants and no account or global grant, since both projects share the default account with the default project. α opts in to A's ticket notifications and β to B's, each with their own session. Each tenant host is mapped last, so nothing reaches a tenant host before every value it serves is written, and nothing writes a served value afterwards. Test (8) files one ticket in each project, marked with this run's tag, and mails each project's opted-in admin and its published contact; the tickets and the opt-ins go with the projects.
 *
 * `beforeAll` first removes both projects, with every row in them, their branding files, and every user under the prefix, whatever run left them; `afterAll` removes them again and asserts that nothing is left. The wrapper's teardown removes every subdomain host under `localhost`.
 */

/** Project A: a fixed id under the default account, so a run that stopped half way leaves nothing the next run cannot find. */
const PROJECT_A = '00000000-0000-0000-0000-000000273a01';

/** Project B, as {@link PROJECT_A}. */
const PROJECT_B = '00000000-0000-0000-0000-000000273b01';

/** Each project's tenant label under the run's `tenant_zone`. */
const LABEL = { a: 'two-project-a', b: 'two-project-b' } as const;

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
  brand: OwnBrand;
}

/** The committed branding files the two brands are made from. */
const ASSETS_DIR = path.join(TESTS_DIR, '../../packages/dev-seed/src/assets/branding');

/** A committed image with a light and a dark file, each named within {@link ASSETS_DIR}. */
interface SchemedFiles {
  light: string;
  dark: string;
}

/** The font files both brands upload, each project under its own family name, by weight. */
const FONT_FILES = { 400: 'brand-400.woff2', 700: 'brand-700.woff2' } as const;

/** What a project's brand is made from; the files are named within {@link ASSETS_DIR}. */
interface OwnBrand {
  theme: ThemeInput;
  fontFamily: string;
  logo: SchemedFiles;
  favicon: SchemedFiles;
  poster: SchemedFiles;
  shareImage: string;
}

/** The colours of B: a green primary with a blue accent, where A's primary is plum and its accent warm. */
const THEME_B: ThemeInput = {
  light: {
    primary: '#0b5d3b',
    secondary: '#4d5f57',
    accent: '#1f4fa3',
    neutral: '#1d2b25',
    'base-100': '#f5fbf7',
    warning: '#9a1f3d',
    tint: '#dff0e6'
  },
  dark: {
    primary: '#7fd1a8',
    secondary: '#9db3a8',
    accent: '#8fb4f0',
    neutral: '#deeae4',
    'base-100': '#0d1512',
    warning: '#f58ba0',
    tint: '#1c2f26'
  }
};

const A: OwnProject = {
  id: PROJECT_A,
  label: LABEL.a,
  dataTag: 'TWOPROJ-A',
  contactToken: 'two-project-contact-a',
  appNameToken: 'APPNAME-A',
  defaultLocale: 'en',
  locales: ['en', 'fi'],
  brand: {
    theme: PERM_BRANDING_THEME,
    fontFamily: 'Two Project Sans A',
    logo: { light: 'logo.svg', dark: 'logo-dark.svg' },
    favicon: { light: 'favicon.svg', dark: 'favicon-dark.svg' },
    poster: { light: 'poster.png', dark: 'poster-dark.png' },
    shareImage: 'share.png'
  }
};

const B: OwnProject = {
  id: PROJECT_B,
  label: LABEL.b,
  dataTag: 'TWOPROJ-B',
  contactToken: 'two-project-contact-b',
  appNameToken: 'APPNAME-B',
  defaultLocale: 'fi',
  locales: ['fi', 'sv'],
  brand: {
    theme: THEME_B,
    fontFamily: 'Two Project Sans B',
    logo: { light: 'partner-a.svg', dark: 'partner-a-dark.svg' },
    favicon: { light: 'favicon-dark.svg', dark: 'favicon.svg' },
    poster: { light: 'admin-poster.png', dark: 'admin-poster-dark.png' },
    shareImage: 'contestant-poster.png'
  }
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

const centralOrigin = centralOriginFromEnv();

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

/** Remove both projects with every row in them, their branding files, and every user under the address prefix with the user's grants. */
async function removeEverything(): Promise<void> {
  const client = adminClientOf(PROJECT_A);
  await client.removeUsersByEmailPrefix(ADDRESS_PREFIX);
  await client.removeProjects([PROJECT_A, PROJECT_B]);
  for (const projectId of [PROJECT_A, PROJECT_B]) await adminClientOf(projectId).removeBrandingObjects();
}

/** The addresses of each project's stored branding files, by project id, written by {@link createProject}. */
const brandingUrls = new Map<string, BrandingUrls>();

/**
 * The addresses of a project's stored branding files.
 *
 * @param project - The project.
 */
function urlsOf(project: OwnProject): BrandingUrls {
  const urls = brandingUrls.get(project.id);
  if (!urls) throw new Error(`urlsOf: ${project.id} has no stored brand`);
  return urls;
}

/**
 * Upload a project's branding files and answer the customization members that name them, with its theme.
 *
 * @param client - The project's admin client.
 * @param brand - The project's brand.
 */
async function storeBrand(client: SupabaseAdminClient, brand: OwnBrand) {
  const read = (file: string) => new Uint8Array(readFileSync(path.join(ASSETS_DIR, file)));
  const upload = (file: string) =>
    client.uploadBrandingAsset(read(file), path.extname(file).slice(1) as 'woff2' | 'svg' | 'png');
  const schemed = async ({ light, dark }: SchemedFiles) => ({
    path: await upload(light),
    pathDark: await upload(dark)
  });
  const { unitsPerEm, ascent, descent, lineGap, xWidthAvg } = readWoff2Metrics(read(FONT_FILES[400]), FONT_FILES[400]);
  return {
    theme: brand.theme,
    font: {
      source: 'upload',
      family: brand.fontFamily,
      style: 'sans',
      faces: [
        { path: await upload(FONT_FILES[400]), weight: 400 },
        { path: await upload(FONT_FILES[700]), weight: 700 }
      ],
      metrics: { unitsPerEm, ascent, descent, lineGap, xWidthAvg }
    },
    publisherLogo: await schemed(brand.logo),
    favicon: await schemed(brand.favicon),
    poster: await schemed(brand.poster),
    shareImage: { path: await upload(brand.shareImage) }
  };
}

/**
 * Create a project with its dataset, its tagged election names, its published contact, its `dynamic.appName` overrides, its brand and its locales. Its host is mapped separately, by {@link mapHost}.
 *
 * @param project - The project.
 */
async function createProject(project: OwnProject): Promise<void> {
  const service = serviceClient();
  const client = adminClientOf(project.id);
  await client.ensureProject();
  await setupFromTemplate(DATASET_TEMPLATE, { projectId: project.id });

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
  const customization = validateStoredCustomization({
    ...(await storeBrand(client, project.brand)),
    translationOverrides: { 'dynamic.appName': appName }
  });
  await client.replaceAppCustomization(customization);
  brandingUrls.set(project.id, brandingUrlsOf(customization));

  await client.setProjectLocales(project.locales, project.defaultLocale);
}

/**
 * Map a project's tenant label under the run's `tenant_zone` to it, as its verified primary subdomain host.
 *
 * @param project - The project.
 */
async function mapHost(project: OwnProject): Promise<void> {
  expect(
    await mapSubdomain(project.id, project.label),
    `the host test_project_subdomain_set wrote for ${project.id}`
  ).toBe(`${project.label}.localhost`);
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
  await setContactOptIn((await signInWithPassword(ADMIN.alpha)).accessToken, A.id, true);
  await setContactOptIn((await signInWithPassword(ADMIN.beta)).accessToken, B.id, true);
  await mapHost(A);
  await mapHost(B);
});

test.afterAll(async () => {
  test.setTimeout(HOOK_TIMEOUT);
  await removeEverything();
  const { data, error } = await serviceClient().from('projects').select('id').in('id', [PROJECT_A, PROJECT_B]);
  if (error) throw new Error(`afterAll: reading the projects failed: ${error.message}`);
  expect(data, 'the projects the spec left').toEqual([]);
  for (const projectId of [PROJECT_A, PROJECT_B])
    expect(await adminClientOf(projectId).listBrandingPaths(), `the branding files left of ${projectId}`).toEqual([]);
  expect(
    await adminClientOf(PROJECT_A).countUsersByEmailPrefix(ADDRESS_PREFIX),
    'the users the spec left under its address prefix'
  ).toBe(0);
});

test('two-project isolation: both projects are served on their own hosts, and the functions in host mode', async () => {
  await expectHostModeRun();

  const recovery = await requestRecovery({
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

/** How many times a burst asks every target in one round, all at once. */
const BURST_SIZE = 8;

/** How many rounds a burst makes, one after another. */
const BURST_ROUNDS = 3;

/** How many reasons, and of how many answers, a failure lists. */
const REPORTED_ANSWERS = 5;

/** How many times the browser test opens both hosts at once. */
const BROWSER_ROUNDS = 3;

/** One request of a burst: the project whose host it asks, and the path. */
interface Target {
  project: OwnProject;
  path: string;
}

/** One answer of a tenant host, read without following a redirect. */
interface Answer {
  url: string;
  status: number;
  location: string | null;
  html: string;
}

/** An answer with the project whose host was asked. */
interface ProjectAnswer extends Answer {
  project: OwnProject;
}

/** The project that is not `project`. */
function otherOf(project: OwnProject): OwnProject {
  return project.id === A.id ? B : A;
}

/**
 * Ask a URL with Node's `fetch`, which reaches `*.localhost` through the worker's resolution, without following a redirect.
 *
 * @param url - The URL.
 */
async function getHtml(url: string): Promise<Answer> {
  const response = await fetch(url, { redirect: 'manual' });
  return { url, status: response.status, location: response.headers.get('location'), html: await response.text() };
}

/**
 * Ask every target of a burst: first one request per host, one at a time, then `rounds` rounds in which each target is asked {@link BURST_SIZE} times, all at once.
 *
 * @param targets - The requests of one round, each asked {@link BURST_SIZE} times.
 * @param rounds - How many rounds.
 * @returns Every answer of the rounds; the warm-up answers are not among them.
 */
async function burst(targets: ReadonlyArray<Target>, rounds = BURST_ROUNDS): Promise<Array<ProjectAnswer>> {
  for (const project of [A, B]) await getHtml(`${tenantOrigin(project.label)}/`);
  const answers: Array<ProjectAnswer> = [];
  for (let round = 0; round < rounds; round++) {
    const asked = Array.from({ length: BURST_SIZE }, () => targets).flat();
    answers.push(
      ...(await Promise.all(
        asked.map(async ({ project, path }) => ({
          project,
          ...(await getHtml(`${tenantOrigin(project.label)}${path}`))
        }))
      ))
    );
  }
  return answers;
}

/**
 * Ask every target once, one after another.
 *
 * @param targets - The requests.
 */
async function oneAtATime(targets: ReadonlyArray<Target>): Promise<Array<ProjectAnswer>> {
  const answers: Array<ProjectAnswer> = [];
  for (const { project, path } of targets)
    answers.push({ project, ...(await getHtml(`${tenantOrigin(project.label)}${path}`)) });
  return answers;
}

/**
 * Fail, naming how many answers crossed and the first few of them with their reasons, when any answer has a reason.
 *
 * @param answers - The answers.
 * @param reasonsOf - The reasons an answer is not wholly its own project's, empty when it is.
 * @param what - What the answers were checked for.
 */
function expectNoneCrossed(
  answers: ReadonlyArray<ProjectAnswer>,
  reasonsOf: (answer: ProjectAnswer) => Array<string>,
  what: string
): void {
  const crossed = answers
    .map((answer) => ({ url: answer.url, reasons: reasonsOf(answer) }))
    .filter(({ reasons }) => reasons.length > 0);
  const listed = crossed
    .slice(0, REPORTED_ANSWERS)
    .map(({ url, reasons }) => `${url}: ${reasons.join('; ')}`)
    .join('\n  ');
  expect(
    crossed,
    `${what}: ${crossed.length} of ${answers.length} answers crossed${listed ? `\n  ${listed}` : ''}`
  ).toHaveLength(0);
}

/**
 * The reasons an answer does not serve its own project's data and settings alone: a status other than 200, another `data-project-id`, its own data tag or contact token missing, or the other project's data tag or contact token present anywhere. Override tokens are not read.
 *
 * @param answer - The answer.
 */
function servedAs(answer: ProjectAnswer): Array<string> {
  const { project, html } = answer;
  const other = otherOf(project);
  const reasons: Array<string> = [];
  if (answer.status !== 200) reasons.push(`status ${answer.status}`);
  const served = extractServedProjectId(html);
  if (served !== project.id) reasons.push(`data-project-id ${served ?? '(absent)'}`);
  if (!html.includes(project.dataTag)) reasons.push(`no ${project.dataTag}`);
  if (!html.includes(project.contactToken)) reasons.push(`no ${project.contactToken}`);
  if (html.includes(other.dataTag)) reasons.push(`holds ${other.dataTag}`);
  if (html.includes(other.contactToken)) reasons.push(`holds ${other.contactToken}`);
  return reasons;
}

/**
 * The text of every `<title>` element of a document, joined.
 *
 * @param html - The document.
 */
function titleOf(html: string): string {
  return [...html.matchAll(/<title\b[^>]*>([^<]*)<\/title>/g)].map((match) => match[1]).join(' | ');
}

/**
 * The reasons a document is not served in a locale.
 *
 * @param html - The document.
 * @param locale - The locale.
 */
function servedInLocale(html: string, locale: string): Array<string> {
  const lang = readRootAttribute(html, 'lang');
  return lang === locale ? [] : [`lang "${lang}", not "${locale}"`];
}

/**
 * The locale an answer is served in: the path's prefix, or the project's default for an unprefixed path.
 *
 * @param project - The project.
 * @param path - The path asked.
 */
function localeOfPath(project: OwnProject, path: string): string {
  return path.split('/')[1] || project.defaultLocale;
}

/**
 * The reasons an answer's title does not carry its own project's `dynamic.appName` override in the locale asked, or the document carries the other project's override token anywhere.
 *
 * @param answer - The answer.
 */
function overridesOf(answer: ProjectAnswer): Array<string> {
  const { project, html } = answer;
  const reasons: Array<string> = [];
  if (answer.status !== 200) reasons.push(`status ${answer.status}`);
  const expected = `${project.appNameToken} ${localeOfPath(project, new URL(answer.url).pathname)}`;
  const title = titleOf(html);
  if (!title.includes(expected)) reasons.push(`title "${title}" lacks "${expected}"`);
  const other = otherOf(project).appNameToken;
  if (html.includes(other)) reasons.push(`holds ${other}`);
  return reasons;
}

/** Each project's unprefixed path and the prefix of each locale it offers besides its default. */
const OVERRIDE_TARGETS: ReadonlyArray<Target> = [
  { project: A, path: '/' },
  { project: A, path: '/fi' },
  { project: B, path: '/' },
  { project: B, path: '/sv' }
];

test('two-project isolation: data and settings never cross under concurrent requests', async () => {
  const answers = await burst([
    { project: A, path: '/' },
    { project: B, path: '/' }
  ]);
  expectNoneCrossed(answers, servedAs, 'the project id, data tag and contact of each answer');
});

test('two-project isolation: translation overrides never cross under concurrent requests', async () => {
  await test.step('the same reads, one at a time', async () => {
    expectNoneCrossed(
      await oneAtATime(OVERRIDE_TARGETS),
      overridesOf,
      'the dynamic.appName override in the title of each answer, asked one at a time'
    );
  });

  await test.step('the reads in bursts', async () => {
    expectNoneCrossed(
      await burst(OVERRIDE_TARGETS),
      overridesOf,
      'the dynamic.appName override in the title of each answer'
    );
  });
});

test('two-project isolation: the default locale never crosses under concurrent requests', async () => {
  const answers = await burst([
    { project: A, path: '/' },
    { project: B, path: '/' }
  ]);
  expectNoneCrossed(
    answers,
    ({ project, status, html }) => {
      const reasons = status === 200 ? servedInLocale(html, project.defaultLocale) : [`status ${status}`];
      const { defaultLocale } = readServedLocales(html);
      if (defaultLocale !== project.defaultLocale)
        reasons.push(`data-default-locale "${defaultLocale}", not "${project.defaultLocale}"`);
      return reasons;
    },
    'the default locale of each answer'
  );
});

/** Each project's prefixes: the one it offers besides its default answers 200 in that locale, the others 307 to `/`. */
const PREFIX_TARGETS: ReadonlyArray<Target & { served: boolean }> = [
  { project: A, path: '/sv', served: false },
  { project: A, path: '/en', served: false },
  { project: A, path: '/fi', served: true },
  { project: B, path: '/en', served: false },
  { project: B, path: '/fi', served: false },
  { project: B, path: '/sv', served: true }
];

test('two-project isolation: the locale subset never crosses under concurrent requests', async () => {
  const answers = await burst([{ project: A, path: '/' }, { project: B, path: '/' }, ...PREFIX_TARGETS]);
  expectNoneCrossed(
    answers,
    (answer) => {
      const { project, status, html } = answer;
      const path = new URL(answer.url).pathname;
      const prefix = PREFIX_TARGETS.find((target) => target.project === project && target.path === path);
      if (prefix && !prefix.served) {
        if (status !== 307) return [`status ${status}, not 307`];
        const target = answer.location ? new URL(answer.location, answer.url).pathname : '(no location)';
        return target === '/' ? [] : [`redirected to ${target}, not /`];
      }
      if (status !== 200) return [`status ${status}, not 200`];
      const reasons = servedInLocale(html, localeOfPath(project, path));
      const served = extractServedProjectId(html);
      if (served !== project.id) reasons.push(`data-project-id ${served ?? '(absent)'}`);
      const offered = readServedLocales(html).locales.join(',');
      if (offered !== project.locales.join(','))
        reasons.push(`data-locales "${offered}", not "${project.locales.join(',')}"`);
      return reasons;
    },
    'the offered locales and the prefix routing of each answer'
  );
});

/**
 * The declarations of a project's colours in both schemes, each as the served CSS writes it.
 *
 * @param project - The project.
 */
function colorDeclarationsOf({ brand }: OwnProject): Set<string> {
  const { light, dark } = deriveTheme(brand.theme);
  return new Set([light, dark].flatMap(themeDeclarations).map(([name, value]) => `${name}:${value}`));
}

/** The path every branding file of a project is stored under, which its public address holds. */
function brandingPrefixOf({ id }: OwnProject): string {
  return `${id}/project/branding/`;
}

/**
 * The reasons an answer does not carry its own project's brand alone: a colour declaration, the font family or the address of its font, light logo, favicon or poster missing, another link preview image, or a colour declaration, the font family or any branding file of the other project present.
 *
 * @param answer - The answer.
 */
function brandOf({ project, status, html }: ProjectAnswer): Array<string> {
  if (status !== 200) return [`status ${status}`];
  const reasons: Array<string> = [];
  const other = otherOf(project);
  const urls = urlsOf(project);

  const css = /<style id="project-theme">([^<]*)<\/style>/.exec(html)?.[1] ?? '';
  const own = colorDeclarationsOf(project);
  const missing = [...own].filter((declaration) => !css.includes(declaration));
  if (missing.length > 0) reasons.push(`no ${missing[0]} and ${missing.length - 1} more colours`);
  const foreign = [...colorDeclarationsOf(other)].filter(
    (declaration) => !own.has(declaration) && css.includes(declaration)
  );
  if (foreign.length > 0) reasons.push(`holds ${foreign[0]} and ${foreign.length - 1} more colours of the other`);

  if (!css.includes(`--font-base:'${project.brand.fontFamily}'`)) reasons.push(`no ${project.brand.fontFamily}`);
  if (!css.includes(urls.preloadedFace)) reasons.push('no font file of its own');
  if (html.includes(other.brand.fontFamily)) reasons.push(`holds ${other.brand.fontFamily}`);

  for (const member of ['logo', 'favicon', 'poster'] as const)
    if (!html.includes(`"${urls[member].light}"`)) reasons.push(`no ${member} of its own`);
  const preview = /<meta property="og:image" content="([^"]*)"/.exec(html)?.[1];
  if (preview !== urls.shareImage?.light) reasons.push(`og:image ${preview ?? '(absent)'}`);
  if (html.includes(brandingPrefixOf(other))) reasons.push('holds a branding file of the other');
  return reasons;
}

/** The voter front page of each project, which shows every part of the brand. */
const BRAND_TARGETS: ReadonlyArray<Target> = [
  { project: A, path: '/' },
  { project: B, path: '/' }
];

test('two-project isolation: the brand never crosses under concurrent requests', async () => {
  const what = 'the colours, font, logo, favicon, poster and link preview image of each answer';

  await test.step('the same reads, one at a time', async () => {
    expectNoneCrossed(await oneAtATime(BRAND_TARGETS), brandOf, `${what}, asked one at a time`);
  });

  await test.step('the reads in bursts', async () => {
    expectNoneCrossed(await burst(BRAND_TARGETS), brandOf, what);
  });
});

/**
 * Assert that a page paints its project's own brand: the light palette on the root, the loaded font, the header logo, the favicon, the poster and the link preview image.
 *
 * @param page - The page, on its project's `/` in the light scheme.
 * @param project - The project.
 */
async function expectOwnBrand(page: Page, project: OwnProject): Promise<void> {
  const urls = urlsOf(project);
  await expectPalettePainted(page, deriveTheme(project.brand.theme).light);
  await expectBrandFont(page, project.brand.fontFamily);
  await expectFontLoaded(page, project.brand.fontFamily);
  await expectHeaderLogo(page, urls.logo.light);
  await expectBrandFavicon(page, urls.favicon);
  await expectPoster(page, urls.poster, urls.poster.light);
  expect((await readPreviewTags(page))['og:image'], `the link preview image of ${project.label}`).toBe(
    urls.shareImage?.light
  );
}

/**
 * Assert that a page shows its project's own title, language and language switcher, the switcher's items named in the page's language.
 *
 * @param page - The page, on its project's `/`.
 * @param project - The project.
 */
async function expectOwnHydratedPage(page: Page, project: OwnProject): Promise<void> {
  const locale = project.defaultLocale;
  await expect(page, `the title of ${project.label}`).toHaveTitle(new RegExp(`${project.appNameToken} ${locale}`));
  await expect
    .poll(() => page.evaluate(() => document.documentElement.lang), {
      message: `the language of ${project.label}`,
      timeout: TIMEOUTS.slowPage
    })
    .toBe(locale);
  const navMenu = createNavMenu(page);
  await navMenu.openMobileNav();
  const offered = POOL_LOCALES.filter((code) => project.locales.includes(code));
  await expect(
    page.getByTestId(testIds.shared.langSelector).getByTestId(testIds.shared.navigation.menuItem),
    `the language switcher of ${project.label}`
  ).toHaveText(offered.map((code) => messageOf('lang', code, locale)));
  await expect(page, `the title of ${project.label}`).not.toHaveTitle(new RegExp(otherOf(project).appNameToken));
  await navMenu.closeNavByEscape();
}

/**
 * Open a fresh context with an empty stored session.
 *
 * @param browser - The browser.
 */
async function freshContext(browser: Browser) {
  return browser.newContext({ storageState: { cookies: [], origins: [] } });
}

test('two-project isolation: the hydrated pages never cross in parallel contexts', async ({ browser }) => {
  const contextA = await freshContext(browser);
  const contextB = await freshContext(browser);
  try {
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    for (let round = 0; round < BROWSER_ROUNDS; round++) {
      const [responseA, responseB] = await Promise.all([
        pageA.goto(`${tenantOrigin(A.label)}/`),
        pageB.goto(`${tenantOrigin(B.label)}/`)
      ]);
      expect(responseA?.status(), `the status of ${A.label}/`).toBe(200);
      expect(responseB?.status(), `the status of ${B.label}/`).toBe(200);
      await Promise.all([expectOwnHydratedPage(pageA, A), expectOwnHydratedPage(pageB, B)]);
      await Promise.all([expectOwnBrand(pageA, A), expectOwnBrand(pageB, B)]);
    }
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

/** One of the three admins, named for the messages. */
interface Admin {
  name: string;
  email: string;
  password: string;
}

/** What answered a request: its status, its body and its `location` header, absent when it had none. */
interface Refusal {
  status: number;
  body: string;
  location: string | null;
}

/**
 * A pattern of the Admin App's home of a project on the central host, with or without a locale prefix.
 *
 * @param projectId - The project.
 */
function adminHomeOf(projectId: string): RegExp {
  return new RegExp(`^${centralOrigin.replace(/\./g, '\\.')}(/[a-z]{2})?/admin/${projectId}/?$`);
}

/**
 * Open a context on the central host with an empty stored session, and sign an admin in there.
 *
 * @param browser - The browser.
 * @param admin - The admin.
 * @returns The context and its page, signed in and in the Admin App.
 */
async function signedInOnCentralHost(browser: Browser, admin: Admin): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext({ baseURL: centralOrigin, storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  const loginPage = createAdminLoginPage(page);
  await loginPage.goToPage('en');
  await loginPage.login(admin.email, admin.password);
  await expect(page, `${admin.name} is signed in and in the Admin App`).toHaveURL(/\/admin\/[0-9a-f-]{36}\/?$/, {
    timeout: TIMEOUTS.slowPage
  });
  return { context, page };
}

/**
 * Open the central host's `/admin` and assert where it lands.
 *
 * @param page - A signed-in page.
 * @param admin - The admin.
 * @param projectId - The project the admin lands in.
 */
async function expectLandsIn(page: Page, admin: Admin, projectId: string): Promise<void> {
  const response = await page.goto(`${centralOrigin}/admin`);
  expect(response?.status(), `${admin.name} at /admin lands on a page`).toBe(200);
  await expect(page, `${admin.name} at /admin lands in ${projectId}`).toHaveURL(adminHomeOf(projectId), {
    timeout: TIMEOUTS.slowPage
  });
}

/**
 * Open a page of the central host by its address and read its first answer, before any redirect is followed. When that answer is a redirect, its body is described by where the redirects ended.
 *
 * @param page - A signed-in page.
 * @param path - The path.
 */
async function pageAnswer(page: Page, path: string): Promise<Refusal> {
  const last = await page.goto(`${centralOrigin}${path}`);
  if (!last) throw new Error(`pageAnswer: no response for ${path}`);
  let request = last.request();
  for (let from = request.redirectedFrom(); from; from = from.redirectedFrom()) request = from;
  const first = request === last.request() ? last : await request.response();
  if (!first) throw new Error(`pageAnswer: no first response for ${path}`);
  const body =
    first === last ? await last.text() : `(a redirect, followed to ${last.url()}, answered ${last.status()})`;
  return { status: first.status(), body, location: first.headers()['location'] ?? null };
}

/**
 * Ask the central host's API from inside the page, with the page's session, following no redirect.
 *
 * @param page - A signed-in page on the central host.
 * @param path - The path.
 */
async function apiAnswer(page: Page, path: string): Promise<Refusal> {
  return page.evaluate(async (url) => {
    const response = await fetch(url, { redirect: 'manual' });
    return { status: response.status, body: await response.text(), location: response.headers.get('location') };
  }, `${centralOrigin}${path}`);
}

/**
 * Assert that an answer is a bare 404: status 404, an empty body and no `location`.
 *
 * @param answer - The answer.
 * @param what - Who asked for what, for the message.
 */
function expectBare404(answer: Refusal, what: string): void {
  expect(answer, `${what} is answered a bare 404`).toEqual({ status: 404, body: '', location: null });
}

/**
 * Sign an admin in, land them in their own project and assert that the other project's Admin App page and API answer a bare 404.
 *
 * @param browser - The browser.
 * @param admin - The admin.
 * @param own - The admin's project.
 * @param foreign - The project the admin holds no Admin App grant in.
 * @param contexts - Where the opened context is recorded, to be closed by the caller.
 */
async function expectAdmittedToOwnOnly(
  browser: Browser,
  admin: Admin,
  own: OwnProject,
  foreign: OwnProject,
  contexts: Array<BrowserContext>
): Promise<void> {
  const { context, page } = await signedInOnCentralHost(browser, admin);
  contexts.push(context);
  await expectLandsIn(page, admin, own.id);
  expectBare404(await pageAnswer(page, `/admin/${foreign.id}`), `${admin.name} at /admin/<${foreign.label}>`);
  expectBare404(
    await apiAnswer(page, `/api/admin/${foreign.id}/jobs/active`),
    `${admin.name} at /api/admin/<${foreign.label}>/jobs/active`
  );
}

test('two-project isolation: the Admin App admits each admin to their own projects only', async ({ browser }) => {
  const contexts: Array<BrowserContext> = [];
  try {
    const tenantAdmin = await getHtml(`${tenantOrigin(A.label)}/admin`);
    expect(tenantAdmin.status, `${A.label}/admin answers 404`).toBe(404);

    await Promise.all([
      expectAdmittedToOwnOnly(browser, { name: 'α', ...ADMIN.alpha }, A, B, contexts),
      expectAdmittedToOwnOnly(browser, { name: 'β', ...ADMIN.beta }, B, A, contexts),
      (async () => {
        const gamma = { name: 'γ', ...ADMIN.gamma };
        const { context, page } = await signedInOnCentralHost(browser, gamma);
        contexts.push(context);
        await expectLandsIn(page, gamma, A.id);
        const home = await page.goto(`${centralOrigin}/admin/${B.id}`);
        expect(home?.status(), `γ at /admin/<${B.label}> is served its home`).toBe(200);
        await expect(page, `γ at /admin/<${B.label}> stays in ${B.id}`).toHaveURL(adminHomeOf(B.id), {
          timeout: TIMEOUTS.slowPage
        });
      })()
    ]);
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});

/** This run's tag, in each ticket's marker. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** The text both tickets of this run hold, which a queue search finds them by. */
const TICKET_TAG = `two-project-${RUN_TAG}`;

/** A project's ticket of this run: its project, the admin opted in to its notifications and the marker its message holds. */
interface OwnTicket {
  project: OwnProject;
  admin: Admin;
  marker: string;
}

const TICKETS: ReadonlyArray<OwnTicket> = [
  { project: A, admin: { name: 'α', ...ADMIN.alpha }, marker: `TICKET-A-${TICKET_TAG}` },
  { project: B, admin: { name: 'β', ...ADMIN.beta }, marker: `TICKET-B-${TICKET_TAG}` }
];

/**
 * Open a project's front page on its tenant host in a context of its own, open the support form from the menu, file a ticket holding the marker, and answer the reference the form shows.
 *
 * @param browser - The browser.
 * @param ticket - The ticket.
 * @param contexts - Where the opened context is recorded, to be closed by the caller.
 */
async function fileOnTenantHost(
  browser: Browser,
  { project, marker }: OwnTicket,
  contexts: Array<BrowserContext>
): Promise<string> {
  const context = await freshContext(browser);
  contexts.push(context);
  const page = await context.newPage();
  await routeSupportFilings(page);
  const response = await page.goto(`${tenantOrigin(project.label)}/`, { waitUntil: 'domcontentloaded' });
  expect(response?.status(), `the status of ${project.label}/`).toBe(200);
  await waitForNavigationFocusReset(page);
  // The controls are found in the language the page is in: whether that is the project's own language is the locale tests' subject.
  const locale = await page.evaluate(() => document.documentElement.lang);
  await createVoterNav(page).open();
  await page
    .getByTestId(testIds.shared.navigation.menu)
    .getByRole('button', { name: messageOf('support', 'contactSupport', locale), exact: true })
    .click();
  const form = createSupportForm(supportDialog(page, locale));
  await form.expectShown();
  await form.chooseCategory('results');
  await form.fillMessage(`${marker}\nfiled on ${project.label}.localhost`);
  await form.send();
  return form.expectSent();
}

/**
 * The references an admin's queue of a project lists for a search, read through `admin_support_tickets` with the admin's session.
 *
 * @param accessToken - The admin's access token.
 * @param projectId - The project.
 * @param search - The search.
 */
async function queueOf(accessToken: string, projectId: string, search: string): Promise<Array<string>> {
  const answer = await rpcAs(
    'admin_support_tickets',
    { p_project_id: projectId, p_status: null, p_category: null, p_search: search, p_offset: 0, p_limit: 50 },
    accessToken
  );
  expect(answer.status, `the status of admin_support_tickets for ${projectId}`).toBe(200);
  return ((answer.body as { rows: Array<{ reference: string }> }).rows ?? []).map(({ reference }) => reference);
}

/**
 * Wait until an admin has a notice of a ticket, and answer the admin's notices of it.
 *
 * @param admin - The admin.
 * @param reference - The ticket's reference.
 */
async function arrivedNotices(admin: Admin, reference: string) {
  await expect
    .poll(async () => (await noticesFor(admin.email, reference)).length, {
      message: `${admin.name}'s notice of ticket ${reference} arrives`,
      timeout: NOTIFY_TIMEOUT
    })
    .toBeGreaterThan(0);
  return noticesFor(admin.email, reference);
}

test('two-project isolation: a support ticket lands in its own project and notifies only its own admins', async ({
  browser
}) => {
  const contexts: Array<BrowserContext> = [];
  let references: Array<string>;
  try {
    references = await Promise.all(TICKETS.map((ticket) => fileOnTenantHost(browser, ticket, contexts)));
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }

  const service = serviceClient();
  const ids: Array<string> = [];
  for (const [i, { project, marker }] of TICKETS.entries()) {
    const own = await ticketsByMarker(service, project.id, marker);
    expect(
      own.map(({ reference }) => reference),
      `the ticket filed on ${project.label}.localhost lands in its own project`
    ).toEqual([references[i]]);
    ids.push(own[0].id);
    const other = otherOf(project);
    expect(
      await ticketsByMarker(service, other.id, marker),
      `the ticket filed on ${project.label}.localhost is not in ${other.label}`
    ).toHaveLength(0);
  }

  for (const [i, { project, admin }] of TICKETS.entries()) {
    const { accessToken } = await signInWithPassword(admin);
    expect(
      await queueOf(accessToken, project.id, TICKET_TAG),
      `${admin.name}'s queue of ${project.label} lists its own ticket and not the other's`
    ).toEqual([references[i]]);
  }

  for (const id of ids) await expectNotifyState(service, id, 'sent');

  for (const [i, { project, admin }] of TICKETS.entries()) {
    const notices = await arrivedNotices(admin, references[i]);
    expect(notices, `${admin.name}'s notices of ticket ${references[i]}`).toHaveLength(1);
    const link = `${centralOrigin}/admin/${project.id}/support?ticket=${ids[i]}`;
    expect(
      new RegExp(`${link.replace(/[.?]/g, '\\$&')}\\b`).test(notices[0].Text),
      `${admin.name}'s notice links to the ticket in ${project.label}'s Admin App on the central host`
    ).toBe(true);
  }
  for (const [i, { admin }] of TICKETS.entries()) {
    const other = TICKETS[1 - i];
    expect(
      await noticesFor(admin.email, references[1 - i]),
      `${admin.name} has no notice of ${other.project.label}'s ticket ${references[1 - i]}`
    ).toHaveLength(0);
  }
});
