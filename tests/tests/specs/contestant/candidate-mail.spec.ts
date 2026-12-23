import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { serverAnswersTimeout, SIGN_IN_TO_TARGET_TIMEOUT } from '../../helpers';
import { requestRecovery } from '../../utils/accountAccessClient';
import { signInWithPassword } from '../../utils/authApi';
import { buildRoute } from '../../utils/buildRoute';
import { attributeOf, bodyElements, childElements } from '../../utils/htmlElements';
import { CANDIDATE_MAIL_ADDRESS_PREFIX } from '../../utils/invitationConstants';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { EmailRecord } from '../../fixtures/shared/emailBucket.fixture';

/**
 * # A candidate's mail in the candidate's language and the project's name
 *
 * Observes on the running stack, in the mail catcher, the three things a candidate's mail depends on:
 *
 * 1. The Contestant App stores the language a signed-in candidate uses as the account's `preferred_locale`, once per change: signing in under `/sv/` stores `sv`, a second load in the same language writes nothing, and opening the app under `/fi/` stores `fi`.
 * 2. `send-email` sends each candidate the template in their stored language, and a candidate whose stored language has no template, or who has none stored, the template in the project's default locale.
 * 3. The `account-access` recovery mail carries the project's app name and its translation overrides in the mail's locale, inserted as text, while a mail in another locale keeps the shipped Finnish subject. The project has no branding, so both mails' html is the plain shape: no image, no button, the link alone in its own paragraph.
 *
 * ## What it writes
 *
 * Users whose address begins with the spec's own prefix and holds this run's tag: four candidates' editors, each with a password and the editor grant of one unnominated candidate the spec creates, which no voter is shown, and one project admin who sends the mail. Test 3 writes three translation-override keys into the project's settings row and puts back, key by key, what each held before. `beforeAll` and `afterAll` remove every user and candidate under the prefix, whatever run left them, and `afterAll` asserts that nothing is left and that the three keys are as they were.
 *
 * ## Time
 *
 * Every address carries a tag fresh for the run: the one-a-minute and twenty-a-day mail slots of an address outlive its user, so an address of an earlier run could be refused its mail. Each address is sent at most one recovery request per run.
 *
 * Rigidity contract: hard assertions only, none soft, none inside a try-catch or a swallowed promise; the one `finally` restores the override keys and swallows nothing. No token, key or password is logged.
 */

/** This run's tag, in every address and every name the spec writes. */
const RUN_TAG = crypto.randomUUID().slice(0, 8);

/** The password of every user the spec creates. */
const PASSWORD = `Candidate-mail-${crypto.randomUUID()}`;

/** The candidates' roles, one user and one candidate each. */
const ROLES = ['a', 'b', 'c', 'd'] as const;
type Role = (typeof ROLES)[number];

/** The first name of each role's candidate. */
const FIRST_NAMES: Record<Role, string> = { a: 'Aino', b: 'Britt', c: 'Carl', d: 'Dora' };

/** The last name every candidate of the spec carries: its prefix, which the cleanup finds them by. */
const LAST_NAME = `${CANDIDATE_MAIL_ADDRESS_PREFIX}${RUN_TAG}`;

/** The address of a role in this run. */
function addressOf(role: Role | 'admin'): string {
  return `${CANDIDATE_MAIL_ADDRESS_PREFIX}${RUN_TAG}-${role}@test.openvaa.local`;
}

/** The translation-override keys test 3 writes, with the value of each in this run. */
const OVERRIDES: Record<string, Record<string, string>> = {
  'dynamic.appName': { sv: `${RUN_TAG} Valkompass` },
  'accountAccess.recovery.subject': { sv: `{appName}: ${RUN_TAG} återställ <b>x</b>` },
  'accountAccess.recovery.intro': { sv: '<i>Hej</i> från {appName}:' }
};

/** A key's state before test 3 wrote it: its value, or absent. */
type PriorValue = { present: true; value: unknown } | { present: false };

/** How long a poll of a stored value or of a mail waits: the sign-in or the request, the load or the background work, and the read. */
const STORED_VALUE_TIMEOUT = serverAnswersTimeout(4);

/**
 * Assert that an account-access mail's html part is the plain shape of an unbranded project: one element whose `lang` is the mail's locale, holding four paragraphs, the second holding only the link the text part carries, with no image, no button table and no background colour.
 *
 * @param mail - The mail as the mail catcher holds it
 * @param locale - The locale the mail was requested in
 */
function expectPlainHtml(mail: EmailRecord, locale: string): void {
  expect(mail.html).not.toContain('<img');
  expect(mail.html).not.toContain('<table');
  expect(mail.html).not.toContain('bgcolor');
  expect(mail.html.startsWith(`<div lang="${locale}"><p>`)).toBe(true);
  const elements = bodyElements(mail.html);
  expect(elements).toHaveLength(1);
  const [root] = elements;
  expect(attributeOf(root, 'lang')).toBe(locale);
  const paragraphs = childElements(root);
  expect(paragraphs.map(({ tagName }) => tagName)).toEqual(['p', 'p', 'p', 'p']);
  const links = childElements(paragraphs[1]);
  expect(links.map(({ tagName }) => tagName)).toEqual(['a']);
  expect(attributeOf(links[0], 'href')).toBeDefined();
  expect(attributeOf(links[0], 'href')).toBe(mail.text.split(/\r?\n/)[1]);
}

test.describe('candidate mail in the candidate’s language and the project’s name', () => {
  test.describe.configure({ mode: 'serial' });

  const projectId = resolveE2eProjectId();
  /** The service-role client, made in `beforeAll`: its constructor throws when `SUPABASE_URL` is unset, which in a describe body would fail `playwright test --list`. */
  let dataset: SupabaseAdminClient;
  let service: SupabaseClient;
  /** Each role's user id. */
  const userIds = {} as Record<Role, string>;
  /** The state of each override key before test 3 wrote it, once read. */
  let priorOverrides: Record<string, PriorValue> | undefined;
  /** Whether the settings row had a `translationOverrides` object before test 3. */
  let hadTranslationOverrides = false;

  /** The settings row's `customization` as stored now. */
  async function readCustomization(): Promise<Record<string, unknown>> {
    const { data, error } = await service
      .from('app_settings')
      .select('customization')
      .eq('project_id', projectId)
      .single();
    if (error) throw new Error(`readCustomization: ${error.message}`);
    return (data?.customization ?? {}) as Record<string, unknown>;
  }

  /** Write the settings row's `customization`. */
  async function writeCustomization(customization: Record<string, unknown>): Promise<void> {
    const { error } = await service.from('app_settings').update({ customization }).eq('project_id', projectId);
    if (error) throw new Error(`writeCustomization: ${error.message}`);
  }

  /** The stored `translationOverrides` of a customization, or an empty object. */
  function overridesOf(customization: Record<string, unknown>): Record<string, unknown> {
    const overrides = customization.translationOverrides;
    return typeof overrides === 'object' && overrides !== null && !Array.isArray(overrides)
      ? { ...(overrides as Record<string, unknown>) }
      : {};
  }

  /** Record what each override key and the `translationOverrides` object held before test 3 writes them. */
  async function recordPriorOverrides(): Promise<void> {
    const before = await readCustomization();
    const beforeOverrides = overridesOf(before);
    hadTranslationOverrides = typeof before.translationOverrides === 'object' && before.translationOverrides !== null;
    priorOverrides = Object.fromEntries(
      Object.keys(OVERRIDES).map((key): [string, PriorValue] => [
        key,
        key in beforeOverrides ? { present: true, value: beforeOverrides[key] } : { present: false }
      ])
    );
  }

  /** Put back, key by key on the row as stored now, what each override key held before test 3. Does nothing when test 3 wrote nothing. */
  async function restoreOverrides(): Promise<void> {
    if (priorOverrides === undefined) return;
    const current = await readCustomization();
    const overrides = overridesOf(current);
    for (const [key, prior] of Object.entries(priorOverrides)) {
      if (prior.present) overrides[key] = prior.value;
      else delete overrides[key];
    }
    const restored: Record<string, unknown> = { ...current, translationOverrides: overrides };
    if (!hadTranslationOverrides && Object.keys(overrides).length === 0) delete restored.translationOverrides;
    await writeCustomization(restored);
  }

  /** The stored metadata of a user. */
  async function userOf(userId: string): Promise<User> {
    const { data, error } = await service.auth.admin.getUserById(userId);
    if (error || !data.user) throw new Error(`userOf: ${error?.message ?? 'no user'}`);
    return data.user;
  }

  /** Remove every user and candidate under the spec's prefix, whatever run made them. */
  async function removeEverything(): Promise<void> {
    const { error } = await service
      .from('candidates')
      .delete()
      .eq('project_id', projectId)
      .like('last_name', `${CANDIDATE_MAIL_ADDRESS_PREFIX}%`);
    if (error) throw new Error(`removeEverything: ${error.message}`);
    await dataset.removeUsersByEmailPrefix(CANDIDATE_MAIL_ADDRESS_PREFIX);
  }

  /** How many candidates under the spec's prefix exist. */
  async function candidatesLeft(): Promise<number> {
    const { count, error } = await service
      .from('candidates')
      .select('id', { count: 'exact', head: true })
      .eq('project_id', projectId)
      .like('last_name', `${CANDIDATE_MAIL_ADDRESS_PREFIX}%`);
    if (error) throw new Error(`candidatesLeft: ${error.message}`);
    return count ?? 0;
  }

  test.beforeAll(async () => {
    dataset = new SupabaseAdminClient();
    service = createServiceRoleClient(supabaseUrl(), supabaseSecretKey());
    await removeEverything();
    for (const role of ROLES) {
      await dataset.forceRegisterUser(addressOf(role), PASSWORD);
      const user = await dataset.getAuthUserByEmail(addressOf(role));
      if (!user) throw new Error(`beforeAll: no user for role ${role}`);
      userIds[role] = user.id;
      await dataset.createCandidateEditedBy(user.id, { firstName: FIRST_NAMES[role], lastName: LAST_NAME });
    }
    await dataset.forceRegisterAdmin(addressOf('admin'), PASSWORD);
  });

  test.afterAll(async () => {
    await restoreOverrides();
    await removeEverything();
    expect(await dataset.countUsersByEmailPrefix(CANDIDATE_MAIL_ADDRESS_PREFIX)).toBe(0);
    expect(await candidatesLeft()).toBe(0);
    if (priorOverrides !== undefined) {
      const overrides = overridesOf(await readCustomization());
      for (const [key, prior] of Object.entries(priorOverrides)) {
        expect(key in overrides).toBe(prior.present);
        if (prior.present) expect(overrides[key]).toEqual(prior.value);
      }
    }
  });

  test('stores the language a candidate uses', async ({ page }) => {
    const loginPage = createContestantLoginPage(page);
    await loginPage.openSignIn({ locale: 'sv' });
    await loginPage.signInScriptLoaded();
    await loginPage.login(addressOf('a'), PASSWORD);
    await expect(page).not.toHaveURL(/\/login/, { timeout: SIGN_IN_TO_TARGET_TIMEOUT });

    await expect
      .poll(async () => (await userOf(userIds.a)).user_metadata?.preferred_locale, { timeout: STORED_VALUE_TIMEOUT })
      .toBe('sv');
    const storedAt = (await userOf(userIds.a)).updated_at;

    // A second protected load in the same language: the load runs on the server before the page is answered, so once the page has loaded the write would have been made.
    await page.reload({ waitUntil: 'load' });
    await expect(page).toHaveURL(/\/sv\//);
    expect((await userOf(userIds.a)).updated_at).toBe(storedAt);
    expect((await userOf(userIds.a)).user_metadata?.preferred_locale).toBe('sv');

    await page.goto(`/fi${buildRoute({ route: 'ContestantAppHome', locale: 'fi' })}`);
    await expect
      .poll(async () => (await userOf(userIds.a)).user_metadata?.preferred_locale, { timeout: STORED_VALUE_TIMEOUT })
      .toBe('fi');
  });

  test('send-email uses each candidate’s language and the project default', async () => {
    const stored: Record<Role, string | null> = { a: 'fi', b: 'sv', c: 'da', d: null };
    for (const role of ROLES) {
      const { error } = await service.auth.admin.updateUserById(userIds[role], {
        user_metadata: { preferred_locale: stored[role] }
      });
      expect(error).toBeNull();
    }
    const { data: project, error: projectError } = await service
      .from('projects')
      .select('default_locale')
      .eq('id', projectId)
      .single();
    expect(projectError).toBeNull();
    const defaultLocale = project?.default_locale as string;

    const { accessToken } = await signInWithPassword({ email: addressOf('admin'), password: PASSWORD });
    // Inserted fi first: a recipient whose language has no template must not be sent the first one.
    const templates: Record<string, { subject: string; body: string }> = {};
    for (const locale of ['fi', 'en', 'sv']) {
      templates[locale] = { subject: `${RUN_TAG} ${locale}`, body: `(${locale}) {{ candidate.first_name }}` };
    }
    const response = await fetch(`${supabaseUrl()}/functions/v1/send-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        apikey: supabasePublishableKey()
      },
      body: JSON.stringify({
        templates,
        recipient_user_ids: ROLES.map((role) => userIds[role]),
        project_id: projectId
      })
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as { sent?: number }).sent).toBe(4);

    const expected: Record<Role, string> = { a: 'fi', b: 'sv', c: defaultLocale, d: defaultLocale };
    for (const role of ROLES) {
      const mail = await createEmailBucket(null, addressOf(role)).getEmail(new RegExp(`^${RUN_TAG} `));
      expect(mail.subject).toBe(`${RUN_TAG} ${expected[role]}`);
      expect(mail.text).toContain(`(${expected[role]}) ${FIRST_NAMES[role]}`);
    }
  });

  test('account-access mails carry the project’s name and overrides', async () => {
    await recordPriorOverrides();
    try {
      const current = await readCustomization();
      await writeCustomization({ ...current, translationOverrides: { ...overridesOf(current), ...OVERRIDES } });

      expect(await requestRecovery({ projectId, email: addressOf('b'), locale: 'sv' })).toEqual({
        status: 200,
        body: { accepted: true }
      });
      const branded = await createEmailBucket(null, addressOf('b')).getEmail(new RegExp(`^${RUN_TAG} Valkompass: `));
      expect(branded.subject).toBe(`${RUN_TAG} Valkompass: ${RUN_TAG} återställ <b>x</b>`);
      expect(branded.text).toContain(`<i>Hej</i> från ${RUN_TAG} Valkompass:`);
      expect(branded.html).toContain('&lt;i&gt;Hej&lt;/i&gt;');
      expect(branded.html).not.toContain('<i>Hej');
      expect(branded.text.split('/sv/auth/confirm?').length - 1).toBe(1);
      expectPlainHtml(branded, 'sv');

      expect(await requestRecovery({ projectId, email: addressOf('c'), locale: 'fi' })).toEqual({
        status: 200,
        body: { accepted: true }
      });
      const shipped = await createEmailBucket(null, addressOf('c')).getEmail(/^Vaalikone: /);
      expect(shipped.subject).toBe('Vaalikone: Salasanan palautus');
      expectPlainHtml(shipped, 'fi');
    } finally {
      await restoreOverrides();
    }
  });
});
