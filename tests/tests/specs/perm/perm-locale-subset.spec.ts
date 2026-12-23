/**
 * @file perm-locale-subset.spec.ts — a project that offers a subset of the deployment's locales, with a default of its own.
 *
 * Runs after the terminal Playwright node: the project `perm-locale-subset` depends on `perm-closed-project`, which runs after every leaf of the suite. Changing the served project's default switches every unprefixed page the dev server serves into another language, so no other spec may be running while this one does.
 *
 * What it pins, on the E2E project with its subset set to `fi, en` and its default to `fi`:
 * - the unprefixed front page is served in Finnish, the HTML root publishes the default and the offered locales, the language switcher offers exactly Suomi and English, the current one disabled, and `/en` is served in English;
 * - a request under the default's own prefix (`/fi/…`) or under a pool locale the project does not offer (`/sv/…`) answers 307 to the unprefixed path, its query kept, and lands in Finnish;
 * - a description stored only in Swedish is not shown on its voter question page and the admin question form has no Swedish input; with `sv` added back the description is shown through the fallback, `/sv/…` is served in Swedish and the form's Swedish input holds the stored text; the stored value is the same throughout;
 * - a question named and labelled in Finnish and English only is ready to publish while `sv` is outside the subset;
 * - a candidate whose stored preferred locale is `sv` is sent a `send-email` mail in the project's default, `fi`, and a page asked for under `/sv/` lands unprefixed in Finnish;
 * - a `send-email` mail is in one language throughout: an election name missing in the recipient's `en` puts the whole mail in the default `fi`, and one missing in both reports the recipient as failed;
 * - a signed-in candidate's profile offers only the subset: the switcher lists Suomi and English, and the translatable input has fields for `fi` and `en` only.
 *
 * Each test starts by polling a fresh load of the front page until the HTML root shows the routing the test expects: the server keeps the subset it read for its memo window (10 s), so a change is seen within that window plus one request, never at once.
 *
 * The tests do not depend on each other's outcome: each starts from the state `beforeAll` leaves, and a test that changes the subset puts it back before it ends. They run in file order in one worker (`fullyParallel: false`), and a failed test does not skip the ones after it.
 *
 * Restore layers: `afterAll` puts the project back to `locales = NULL, default_locale = 'en'`, removes the template's rows and the spec's users; the next run's global setup restores the same locales, so a run that crashed here cannot leave the next one in Finnish.
 *
 * `beforeAll` seeds the `perm-locale-subset` template itself, force-registers its candidate and a project admin, and sets the subset, so a `--no-deps` run of this project needs nothing else. Every dataset seeded before it in the run is still in the project, because the teardown projects run after this one, so it first clears the base (`test-`), perm (`e2e-perm-`) and identity-provider (`e2e-bankauth-`) rows, and asserts that its election is then the project's only one: with a second election the voter pages ask which election to show.
 *
 * Rigidity contract: every assertion is HARD — no soft expectation, no try/catch wrapping expect(), no .catch fallbacks, no fixed sleeps. Testids via `testIds` and the page objects; user-facing strings are read from the message catalogue.
 */

import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { createAdminQuestionEditorPage, createAdminQuestionsList } from '../../fixtures/admin/adminQuestions.fixture';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createContestantProfilePage } from '../../fixtures/contestant/contestantProfilePage.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { createMultilingualTextField } from '../../fixtures/shared/multilingualTextFieldFixture.fixture';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { SIGN_IN_TO_TARGET_TIMEOUT, TIMEOUTS } from '../../helpers';
import { runTeardownAsserted } from '../../setup/shared/assertTeardown';
import { setupFromTemplate } from '../../setup/shared/setupFromTemplate';
import { signInWithPassword } from '../../utils/authApi';
import { buildRoute } from '../../utils/buildRoute';
import { messageOf } from '../../utils/messages';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { TEST_PASSWORD } from '../../utils/testCredentials';
import { testIds } from '../../utils/testIds';
import type { APIRequestContext, Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';

const PREFIX = 'e2e-perm-locale-subset-';

/** This run's tag, in the admin's address and in the mail's subject. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** The candidate the template seeds, and the address its force-registered user carries. */
const CANDIDATE_EXTERNAL_ID = `${PREFIX}cand-1`;
const CANDIDATE_EMAIL = `${CANDIDATE_EXTERNAL_ID}@test.openvaa.local`;

/** The project admin the spec registers, under an address prefix of its own. */
const ADMIN_ADDRESS_PREFIX = `${PREFIX}admin-`;
const ADMIN_EMAIL = `${ADMIN_ADDRESS_PREFIX}${RUN_TAG}@test.openvaa.local`;

/** The deployment's pool, in the order the application lists offered locales. */
const POOL = ['en', 'fi', 'sv'] as const;

/** The subset most tests run under, and the one test 3 widens it to. */
const SUBSET = ['fi', 'en'] as const;
const WIDENED = ['fi', 'en', 'sv'] as const;
const DEFAULT_LOCALE = 'fi';

/** The question whose description the template writes only in Swedish, and that description. */
const SV_INFO_QUESTION = `${PREFIX}qu-opin-sv-info`;
const SV_INFO_MARKER = '[LS-SV-INFO]';
const SV_ONLY_TEXT = '[LS-SV-ONLY] Beskrivning bara på svenska';

/** The draft question named and labelled in Finnish and English only, and its English name as the English admin list shows it. */
const FI_EN_QUESTION = `${PREFIX}qu-opin-fi-en`;
const FI_EN_NAME_EN = '[LS-FI-EN] Finnish and English question (en)';

/** The translatable info question the candidate's profile shows. */
const INFO_MARKER = /\[LS-INFO\]/;

/** How long a change of the subset may take to reach a fresh page load: the server's memo window and one more request, with room for a loaded host. */
const ROUTING_POLL_TIMEOUT = 30_000;

/** The routing the HTML root of a page publishes. */
interface ServedRouting {
  lang: string;
  defaultLocale: string;
  locales: string;
}

/** The offered locales as the HTML root lists them: in pool order. */
function listed(locales: ReadonlyArray<string>): string {
  return POOL.filter((code) => locales.includes(code)).join(',');
}

/** The three locale attributes of the HTML root of a fresh load of a path, read from the server's response. */
async function servedRouting(request: APIRequestContext, path = '/'): Promise<ServedRouting> {
  const response = await request.get(path, { maxRedirects: 0 });
  const html = await response.text();
  const root = /<html\b[^>]*>/.exec(html)?.[0] ?? '';
  const attribute = (name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(root)?.[1] ?? '';
  return {
    lang: attribute('lang'),
    defaultLocale: attribute('data-default-locale'),
    locales: attribute('data-locales')
  };
}

/** Poll a fresh load of the front page until it is served in the project's default with the offered locales listed. */
async function expectRouting(
  request: APIRequestContext,
  locales: ReadonlyArray<string> | null,
  defaultLocale: string
): Promise<void> {
  const expected: ServedRouting = {
    lang: defaultLocale,
    defaultLocale,
    locales: listed(locales ?? POOL)
  };
  await expect
    .poll(() => servedRouting(request), {
      message: `the front page is not yet served with ${JSON.stringify(expected)}`,
      timeout: ROUTING_POLL_TIMEOUT
    })
    .toEqual(expected);
}

/** Wait until the document says it is in a locale. */
async function expectLang(page: Page, locale: string): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.lang), { timeout: TIMEOUTS.slowPage })
    .toBe(locale);
}

/** The path and search of the page's settled address. */
function settledPath(page: Page): string {
  const url = new URL(page.url());
  return `${url.pathname}${url.search}`;
}

/** Assert that a request answers 307 to a path, read relative to the request's own address. */
async function expectRedirect(request: APIRequestContext, path: string, target: string): Promise<void> {
  const response = await request.get(path, { maxRedirects: 0 });
  expect(response.status(), `${path} did not answer 307`).toBe(307);
  const location = new URL(response.headers()['location'] ?? '', new URL(path, 'http://origin.invalid'));
  expect(`${location.pathname}${location.search}`, `${path} redirected elsewhere`).toBe(target);
}

/** The language switcher's items in the open navigation menu. */
function switcherItems(page: Page) {
  return page.getByTestId(testIds.shared.langSelector).getByTestId(testIds.shared.navigation.menuItem);
}

/** Assert that the open navigation menu's switcher offers exactly the subset, by the catalogue names, with the current locale's item disabled. */
async function expectSwitcherOffersSubset(page: Page, current: string): Promise<void> {
  const items = switcherItems(page);
  const offered = POOL.filter((code) => (SUBSET as ReadonlyArray<string>).includes(code));
  await expect(items).toHaveCount(offered.length);
  await expect(items).toHaveText(offered.map((code) => messageOf('lang', code, current)));
  for (const [index, code] of offered.entries()) {
    if (code === current) await expect(items.nth(index)).toHaveAttribute('aria-disabled', 'true');
    else await expect(items.nth(index)).not.toHaveAttribute('aria-disabled', 'true');
  }
}

/** Sign the project admin in through the English login page, so the admin pages it opens next are in English. */
async function signInAdmin(page: Page): Promise<void> {
  const login = createAdminLoginPage(page);
  await page.goto(`/en${buildRoute({ route: 'AdminAppLogin', locale: 'en' })}`, { waitUntil: 'domcontentloaded' });
  await login.login(ADMIN_EMAIL, TEST_PASSWORD);
  await login.expectAdminHome();
}

test.describe('a project that offers a subset of the locales', () => {
  test.describe.configure({ mode: 'default' });

  const projectId = resolveE2eProjectId();
  const client = new SupabaseAdminClient();
  let service: SupabaseClient;
  /** The ids of the template's two opinion questions. */
  let svInfoQuestionId: string;
  let fiEnQuestionId: string;

  /** The id of a question of the project, by its external id. */
  async function questionId(externalId: string): Promise<string> {
    const { data, error } = await service
      .from('questions')
      .select('id')
      .eq('project_id', projectId)
      .eq('external_id', externalId)
      .single();
    if (error || !data) throw new Error(`questionId: ${error?.message ?? `no question ${externalId}`}`);
    return String(data.id);
  }

  /** The external ids of every election of the project. */
  async function electionExternalIds(): Promise<Array<string>> {
    const { data, error } = await service.from('elections').select('external_id').eq('project_id', projectId);
    if (error) throw new Error(`electionExternalIds: ${error.message}`);
    return (data ?? []).map((row) => String(row.external_id)).sort();
  }

  /** The template's election, with its stored name. */
  async function templateElection(): Promise<{ id: string; name: unknown }> {
    const { data, error } = await service
      .from('elections')
      .select('id, name')
      .eq('project_id', projectId)
      .eq('external_id', `${PREFIX}el-1`)
      .single();
    if (error || !data) throw new Error(`templateElection: ${error?.message ?? 'no election'}`);
    return { id: String(data.id), name: data.name };
  }

  /** The id of an auth user, by address. */
  async function authUserId(email: string): Promise<string> {
    const user = await client.getAuthUserByEmail(email);
    if (!user) throw new Error(`authUserId: no user for ${email}`);
    return user.id;
  }

  /** A question's stored name and description, as their JSON text. */
  async function storedTexts(id: string): Promise<string> {
    const { data, error } = await service.from('questions').select('name, info').eq('id', id).single();
    if (error || !data) throw new Error(`storedTexts: ${error?.message ?? `no question ${id}`}`);
    return JSON.stringify(data);
  }

  /** Mail one user through `send-email` as the project admin, with a template in every locale of the pool whose body names its locale and one placeholder. */
  async function sendBulkMail({
    userId,
    placeholder,
    dryRun
  }: {
    userId: string;
    placeholder: string;
    dryRun?: boolean;
  }): Promise<{ sent?: number; results: Array<Record<string, unknown>> }> {
    const { accessToken } = await signInWithPassword({ email: ADMIN_EMAIL, password: TEST_PASSWORD });
    const templates = Object.fromEntries(
      POOL.map((locale) => [locale, { subject: `${RUN_TAG} ${locale}`, body: `(${locale}) {{ ${placeholder} }}` }])
    );
    const response = await fetch(`${supabaseUrl()}/functions/v1/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabasePublishableKey()
      },
      body: JSON.stringify({ templates, recipient_user_ids: [userId], project_id: projectId, dry_run: dryRun })
    });
    expect(response.status).toBe(200);
    return (await response.json()) as { sent?: number; results: Array<Record<string, unknown>> };
  }

  test.beforeAll(async () => {
    service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
    await setupFromTemplate('perm-locale-subset', { extraTeardownPrefix: ['test-', 'e2e-perm-', 'e2e-bankauth-'] });
    expect(await electionExternalIds(), 'the project holds an election besides the template’s').toEqual([
      `${PREFIX}el-1`
    ]);
    await client.unregisterUser(CANDIDATE_EMAIL);
    await client.forceRegister(CANDIDATE_EXTERNAL_ID, CANDIDATE_EMAIL, TEST_PASSWORD);
    await client.removeUsersByEmailPrefix(ADMIN_ADDRESS_PREFIX);
    await client.forceRegisterAdmin(ADMIN_EMAIL, TEST_PASSWORD);
    svInfoQuestionId = await questionId(SV_INFO_QUESTION);
    fiEnQuestionId = await questionId(FI_EN_QUESTION);
    await client.setProjectLocales(SUBSET, DEFAULT_LOCALE);
  });

  test.afterAll(async () => {
    await client.setProjectLocales(null, 'en');
    await client.unregisterUser(CANDIDATE_EMAIL);
    await client.removeUsersByEmailPrefix(ADMIN_ADDRESS_PREFIX);
    await runTeardownAsserted(PREFIX, client);
    expect(await client.countUsersByEmailPrefix(ADMIN_ADDRESS_PREFIX)).toBe(0);
  });

  test('the front page is served in the default without a prefix, and the switcher offers exactly the subset', async ({
    page,
    request
  }) => {
    await expectRouting(request, SUBSET, DEFAULT_LOCALE);

    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    expect(response?.request().redirectedFrom()).toBeNull();
    expect(settledPath(page)).toBe('/');
    await expectLang(page, DEFAULT_LOCALE);

    await createNavMenu(page).openMobileNav();
    await expectSwitcherOffersSubset(page, DEFAULT_LOCALE);
    const english = switcherItems(page).nth(
      POOL.filter((code) => (SUBSET as ReadonlyArray<string>).includes(code)).indexOf('en')
    );
    await expect(english).toHaveAttribute('href', /^\/en(\/|$)/);

    const englishResponse = await page.goto('/en');
    expect(englishResponse?.status()).toBe(200);
    await expectLang(page, 'en');
  });

  test('the default’s own prefix and a prefix outside the subset answer 307 to the unprefixed path', async ({
    page,
    request
  }) => {
    await expectRouting(request, SUBSET, DEFAULT_LOCALE);
    const privacy = buildRoute({ route: 'Privacy', locale: DEFAULT_LOCALE });

    await expectRedirect(request, '/fi', '/');
    await expectRedirect(request, `/fi${privacy}?x=1`, `${privacy}?x=1`);
    await expectRedirect(request, `/sv${privacy}?x=1`, `${privacy}?x=1`);

    for (const [path, landing] of [
      ['/fi', '/'],
      [`/sv${privacy}?x=1`, `${privacy}?x=1`]
    ] as const) {
      const response = await page.goto(path);
      expect(response?.request().redirectedFrom(), `${path} was not redirected`).not.toBeNull();
      expect(settledPath(page)).toBe(landing);
      await expectLang(page, DEFAULT_LOCALE);
    }
  });

  test('a description stored only in a locale outside the subset is hidden, and shown again when the locale is offered', async ({
    page,
    request
  }) => {
    // reason: two subset changes, each polled until a fresh load shows it (up to one memo window each), plus an admin sign-in and four page loads; the global ceiling is sized for one walk.
    test.setTimeout(TIMEOUTS.testMax * 2);
    await expectRouting(request, SUBSET, DEFAULT_LOCALE);
    const stored = await storedTexts(svInfoQuestionId);
    const questionPath = buildRoute({
      route: 'Question',
      locale: DEFAULT_LOCALE,
      params: { questionId: svInfoQuestionId }
    });
    const heading = page.getByTestId(testIds.voter.questions.heading);
    const infoButton = page.getByTestId(testIds.voter.questions.infoButton);
    const editor = createAdminQuestionEditorPage(page);
    const editorPath = `/en${editor.path(svInfoQuestionId)}`;

    // Hidden: the voter page shows the question without its description, the admin form has no Swedish input.
    await page.goto(questionPath);
    await expect(heading).toContainText(SV_INFO_MARKER, { timeout: TIMEOUTS.slowPage });
    await expect(infoButton).toHaveCount(0);
    await expect(page.getByRole('main')).not.toContainText(SV_ONLY_TEXT);

    await signInAdmin(page);
    await page.goto(editorPath, { waitUntil: 'domcontentloaded' });
    await editor.expectLoaded();
    for (const field of ['name', 'info'] as const) {
      await expect(editor.field(field, 'fi')).toBeVisible();
      await expect(editor.field(field, 'en')).toBeVisible();
      await expect(editor.field(field, 'sv')).toHaveCount(0);
    }
    expect(await storedTexts(svInfoQuestionId)).toBe(stored);

    // Offered again: the description returns through the fallback on the Finnish page, `/sv/` is served in Swedish, and the form's Swedish input holds the stored text.
    await client.setProjectLocales(WIDENED, DEFAULT_LOCALE);
    await expectRouting(request, WIDENED, DEFAULT_LOCALE);

    await page.goto(questionPath);
    await expect(heading).toContainText(SV_INFO_MARKER, { timeout: TIMEOUTS.slowPage });
    await expectLang(page, DEFAULT_LOCALE);
    await expect(infoButton).toBeVisible({ timeout: TIMEOUTS.element });
    await infoButton.click({ timeout: TIMEOUTS.click });
    await expect(infoButton).toContainText(SV_ONLY_TEXT, { timeout: TIMEOUTS.element });

    const swedishResponse = await page.goto(`/sv${questionPath}`);
    expect(swedishResponse?.status()).toBe(200);
    expect(settledPath(page)).toBe(`/sv${questionPath}`);
    await expectLang(page, 'sv');

    await page.goto(editorPath, { waitUntil: 'domcontentloaded' });
    await editor.expectLoaded();
    await expect(editor.field('info', 'sv')).toHaveValue(SV_ONLY_TEXT);
    expect(await storedTexts(svInfoQuestionId)).toBe(stored);

    // Withdrawn again for the tests after this one.
    await client.setProjectLocales(SUBSET, DEFAULT_LOCALE);
    await expectRouting(request, SUBSET, DEFAULT_LOCALE);
    expect(await storedTexts(svInfoQuestionId)).toBe(stored);
  });

  test('a question named in the subset’s locales only is ready to publish', async ({ page, request }) => {
    await expectRouting(request, SUBSET, DEFAULT_LOCALE);
    await signInAdmin(page);

    const list = createAdminQuestionsList(page);
    await page.goto(`/en${buildRoute({ route: 'AdminAppQuestions', locale: 'en' })}`, {
      waitUntil: 'domcontentloaded'
    });
    await list.expectLoaded();
    const toggle = list.questionToggle(FI_EN_NAME_EN);
    await expect(toggle).toHaveAccessibleName(messageOf('adminApp.questions', 'publish.question'));
    await expect(toggle).not.toHaveAttribute('aria-disabled', 'true');
    await expect(list.readinessOf(list.rowsNamed(FI_EN_NAME_EN), fiEnQuestionId)).toHaveCount(0);

    const editor = createAdminQuestionEditorPage(page);
    await page.goto(`/en${editor.path(fiEnQuestionId)}`, { waitUntil: 'domcontentloaded' });
    await editor.expectLoaded();
    await expect(editor.field('name', 'fi')).toBeVisible();
    await expect(editor.readinessLine()).toHaveCount(0);
  });

  test('a candidate whose stored locale is outside the subset is mailed in the default, and a page under that prefix lands unprefixed', async ({
    page,
    request
  }) => {
    await expectRouting(request, SUBSET, DEFAULT_LOCALE);
    const candidateId = await authUserId(CANDIDATE_EMAIL);
    const { error: updateError } = await service.auth.admin.updateUserById(candidateId, {
      user_metadata: { preferred_locale: 'sv' }
    });
    expect(updateError).toBeNull();

    // `send-email` writes each recipient's mail in the locale `resolve_email_variables` answers, which admits a stored preferred locale only inside the project's subset.
    const answer = await sendBulkMail({ userId: candidateId, placeholder: 'candidate.first_name' });
    expect(answer.sent).toBe(1);
    const mail = await createEmailBucket(null, CANDIDATE_EMAIL).getEmail(new RegExp(`^${RUN_TAG} `));
    expect(mail.subject).toBe(`${RUN_TAG} ${DEFAULT_LOCALE}`);
    expect(mail.text).toContain(`(${DEFAULT_LOCALE}) `);

    const forgotPassword = buildRoute({ route: 'ContestantAppForgotPassword', locale: DEFAULT_LOCALE });
    await expectRedirect(request, `/sv${forgotPassword}`, forgotPassword);
    const landed = await page.goto(`/sv${forgotPassword}`);
    expect(landed?.request().redirectedFrom()).not.toBeNull();
    expect(settledPath(page)).toBe(forgotPassword);
    await expectLang(page, DEFAULT_LOCALE);
  });

  test('a bulk mail is written in one language throughout, or not at all', async () => {
    const candidateId = await authUserId(CANDIDATE_EMAIL);
    const { error: updateError } = await service.auth.admin.updateUserById(candidateId, {
      user_metadata: { preferred_locale: 'en' }
    });
    expect(updateError).toBeNull();
    const stored = await templateElection();

    /** The one result of a dry run naming the election, with the election's name replaced. */
    const resultFor = async (name: Record<string, string>) => {
      const { error } = await service.from('elections').update({ name }).eq('id', stored.id);
      expect(error).toBeNull();
      const answer = await sendBulkMail({
        userId: candidateId,
        placeholder: 'nomination.election.name',
        dryRun: true
      });
      expect(answer.results).toHaveLength(1);
      return answer.results[0];
    };

    try {
      expect(await resultFor({ en: 'Election', fi: 'Vaalit' })).toMatchObject({
        subject: `${RUN_TAG} en`,
        body: '(en) Election'
      });
      expect(await resultFor({ fi: 'Vaalit', sv: 'Valet' })).toMatchObject({
        subject: `${RUN_TAG} fi`,
        body: '(fi) Vaalit'
      });
      const failed = await resultFor({ sv: 'Valet' });
      expect(failed).toMatchObject({ status: 'failed', error: expect.any(String) });
      expect(failed).not.toHaveProperty('body');
    } finally {
      await service.from('elections').update({ name: stored.name }).eq('id', stored.id);
    }
  });

  test('a signed-in candidate meets only the subset on the profile page', async ({ page, request }) => {
    await expectRouting(request, SUBSET, DEFAULT_LOCALE);
    const loginPage = createContestantLoginPage(page);
    await loginPage.goToPage(DEFAULT_LOCALE);
    await loginPage.login(CANDIDATE_EMAIL, TEST_PASSWORD);
    await expect(page).not.toHaveURL(/\/login/, { timeout: SIGN_IN_TO_TARGET_TIMEOUT });

    const profile = createContestantProfilePage(page);
    await profile.open(DEFAULT_LOCALE);
    await expectLang(page, DEFAULT_LOCALE);

    const info = profile.getQuestion(INFO_MARKER).first();
    const multilingual = createMultilingualTextField(page);
    await expect(info).toBeVisible({ timeout: TIMEOUTS.page });
    await multilingual.openTranslations(info);
    await expect(multilingual.localeField(info, 'fi')).toBeVisible();
    await expect(multilingual.localeField(info, 'en')).toBeVisible();
    await expect(multilingual.localeField(info, 'sv')).toHaveCount(0);
    await expect(info.getByRole('textbox')).toHaveCount(SUBSET.length);

    await createNavMenu(page).openMobileNav();
    await expectSwitcherOffersSubset(page, DEFAULT_LOCALE);
  });
});
