import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect, test } from '@playwright/test';
import { createContestantLoginPage } from '../../fixtures/contestant/contestantLoginPage.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { serverAnswersTimeout, SIGN_IN_TO_TARGET_TIMEOUT } from '../../helpers';
import { signInWithPassword } from '../../utils/authApi';
import { buildRoute } from '../../utils/buildRoute';
import { CANDIDATE_MAIL_ADDRESS_PREFIX } from '../../utils/invitationConstants';
import { draftMassMail, startMassMail } from '../../utils/massMailClient';
import { resolveE2eProjectId, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import type { SupabaseClient, User } from '@supabase/supabase-js';

/**
 * # A candidate's mail in the candidate's language
 *
 * Observes on the running stack, in the mail catcher, the two things a candidate's mail depends on:
 *
 * 1. The Contestant App stores the language a signed-in candidate uses as the account's `preferred_locale`, once per change: signing in under `/sv/` stores `sv`, a second load in the same language writes nothing, and opening the app under `/fi/` stores `fi`.
 * 2. A mass mail sends each candidate the text in their stored language, and a candidate in whose stored language nothing is written, or who has none stored, the text in the project's default locale.
 *
 * ## What it writes
 *
 * Users whose address begins with the spec's own prefix and holds this run's tag: four candidates' editors, each with a password and the editor grant of one unnominated candidate the spec creates, which no voter is shown, and one project admin who sends the mail. Test 2 starts one mailing, which stays on record in the project. `beforeAll` and `afterAll` remove every user and candidate under the prefix, whatever run left them, and `afterAll` asserts that nothing is left.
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

/** How long a poll of a stored value or of a mail waits: the sign-in or the request, the load or the background work, and the read. */
const STORED_VALUE_TIMEOUT = serverAnswersTimeout(4);

test.describe('candidate mail in the candidate’s language', () => {
  test.describe.configure({ mode: 'serial' });

  const projectId = resolveE2eProjectId();
  /** The service-role client, made in `beforeAll`: its constructor throws when `SUPABASE_URL` is unset, which in a describe body would fail `playwright test --list`. */
  let dataset: SupabaseAdminClient;
  let service: SupabaseClient;
  /** Each role's user id. */
  const userIds = {} as Record<Role, string>;
  /** Each role's candidate. */
  const candidateIds = {} as Record<Role, string>;

  /** The stored metadata of a user. */
  async function userOf(userId: string): Promise<User> {
    const { data, error } = await service.auth.admin.getUserById(userId);
    if (error || !data.user) throw new Error(`userOf: ${error?.message ?? 'no user'}`);
    return data.user;
  }

  /** Remove every user and candidate under the spec's prefix, whatever run made them. */
  async function removeEverything(): Promise<void> {
    await dataset.removeCandidatesByLastNamePrefix(CANDIDATE_MAIL_ADDRESS_PREFIX);
    await dataset.removeUsersByEmailPrefix(CANDIDATE_MAIL_ADDRESS_PREFIX);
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
      candidateIds[role] = await dataset.createCandidateEditedBy(user.id, {
        firstName: FIRST_NAMES[role],
        lastName: LAST_NAME
      });
    }
    await dataset.forceRegisterAdmin(addressOf('admin'), PASSWORD);
  });

  test.afterAll(async () => {
    await removeEverything();
    expect(await dataset.countUsersByEmailPrefix(CANDIDATE_MAIL_ADDRESS_PREFIX)).toBe(0);
    expect(await dataset.countCandidatesByLastNamePrefix(CANDIDATE_MAIL_ADDRESS_PREFIX)).toBe(0);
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

  test('a mass mail uses each candidate’s language and the project default', async () => {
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
    // Written in Finnish first: a recipient in whose language nothing is written must not be sent the first text.
    const templates: Record<string, { subject: string; body: string }> = {};
    for (const locale of ['fi', 'en', 'sv']) {
      templates[locale] = { subject: `${RUN_TAG} ${locale}`, body: `(${locale}) {{ candidate.first_name }}` };
    }
    const draft = await draftMassMail({
      accessToken,
      projectId,
      candidateIds: ROLES.map((role) => candidateIds[role]),
      templates
    });
    expect(await startMassMail(draft)).toBe(4);

    const expected: Record<Role, string> = { a: 'fi', b: 'sv', c: defaultLocale, d: defaultLocale };
    for (const role of ROLES) {
      const mail = await createEmailBucket(null, addressOf(role)).getEmail(new RegExp(`^${RUN_TAG} `));
      expect(mail.subject).toBe(`${RUN_TAG} ${expected[role]}`);
      expect(mail.text).toContain(`(${expected[role]}) ${FIRST_NAMES[role]}`);
    }
  });
});
