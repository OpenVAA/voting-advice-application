import { randomUUID } from 'node:crypto';
import { staticSettings } from '@openvaa/app-shared';
import { expect, test } from '@playwright/test';
import {
  contestantPageAddress,
  createAdminContestantPage,
  createAdminContestantsList,
  signInToAdminApp
} from '../../fixtures/admin/adminContestants.fixture';
import { TIMEOUTS } from '../../helpers';
import { LIST_TEST_IDS, PAGE_TEST_IDS } from '../../utils/adminContestantsData';
import { EDITOR_TEST_IDS, LIST_TEST_IDS as QUESTION_LIST_TEST_IDS } from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import { expectDocumentLocale } from '../../utils/documentLocale';
import { ENGLISH_LOCALE, expectNoEnglishLeak } from '../../utils/englishLeakScan';
import { ADMIN_A11Y_SCAN_ADDRESS_PREFIX, freshInvitationAddress } from '../../utils/invitationConstants';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Page } from '@playwright/test';
import type { Route } from '../../../../apps/frontend/src/lib/routes/route';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';

/**
 * # The Admin App's accessibility scans
 *
 * The eleven protected pages of the Admin App, each scanned as it loads, in the light theme and in a browser context created dark, through the shared scan core: the home, the contestant list, a contestant's page, Pending tasks, Support, the question list, a question's editor, the jobs page, question info, argument condensation and branding. Then the same eleven pages opened in every supported locale but English, each checked with the English-leak scan, which fails on any English catalogue string the locale translates differently: one test per locale, two with the upstream settings, so twenty-four tests in all.
 *
 * The scans read and write nothing on the dataset. The contestant page scanned is that of a base-dataset candidate no other spec names, and the question editor scanned is that of a base-dataset question no other spec edits, each found by its external id. On the question-info page the scan first chooses an election and "Selected questions", so that the scrolling question list is laid out, and asserts that the list is capped at half the viewport's height.
 *
 * The entry screens a visitor with no session meets are scanned by `admin-account-flows`, and the dialogs, banners and no-result states a page reaches only through an action by `admin-contestants` and `admin-nomination-review`.
 *
 * ## What it writes
 *
 * One admin of the suite's project, under the spec's own address prefix. `beforeAll` removes what an interrupted run left under the prefix and makes the admin; `afterAll` removes it and asserts that no user is left under the prefix.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation). No expectation takes a password as its subject.
 */

// Every test signs in from scratch.
test.use({ storageState: { cookies: [], origins: [] } });

/** External id of the base-dataset candidate whose contestant page is scanned. */
const SUBJECT_EXTERNAL_ID = 'test-e2e-base-ca-ba-1';

/** External id of the base-dataset question whose editor is scanned. */
const QUESTION_SUBJECT_EXTERNAL_ID = 'test-e2e-base-qu-info-singleChoiceCategorical';

let svc: SupabaseAdminClient;
let persona: Persona;
let subjectId = '';
let questionSubjectId = '';

test.beforeAll(async () => {
  svc = new SupabaseAdminClient();
  await svc.removeUsersByEmailPrefix(ADMIN_A11Y_SCAN_ADDRESS_PREFIX);
  persona = {
    email: freshInvitationAddress(ADMIN_A11Y_SCAN_ADDRESS_PREFIX),
    password: `Adm1n!A11y-${randomUUID().slice(0, 12)}`
  };
  await svc.forceRegisterAdmin(persona.email, persona.password);
  subjectId = await svc.idByExternalId('candidates', SUBJECT_EXTERNAL_ID);
  questionSubjectId = await svc.idByExternalId('questions', QUESTION_SUBJECT_EXTERNAL_ID);
});

test.afterAll(async () => {
  await svc.removeUsersByEmailPrefix(ADMIN_A11Y_SCAN_ADDRESS_PREFIX);
  expect(await svc.countUsersByEmailPrefix(ADMIN_A11Y_SCAN_ADDRESS_PREFIX)).toBe(0);
});

/**
 * Sign the admin in and open a page of the Admin App.
 *
 * @param page - A page with no session.
 * @param route - The page's route.
 */
async function signInAndOpen(page: Page, route: Route): Promise<void> {
  await signInToAdminApp(page, persona);
  await page.goto(buildRoute({ route, locale: 'en' }), { waitUntil: 'domcontentloaded' });
}

/**
 * Wait until the page shows the test id.
 *
 * @param page - The page.
 * @param testId - The test id.
 */
async function expectShown(page: Page, testId: string): Promise<void> {
  await expect(page.getByTestId(testId)).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

/**
 * Assert that the page's level-1 heading is shown with the text.
 *
 * @param page - The page.
 * @param name - The heading's text; absent, any level-1 heading.
 */
async function expectHeading(page: Page, name?: string): Promise<void> {
  await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
}

const QUESTION_INFO_FORM = 'admin-question-info-form';

declareLightAndDarkScans({
  name: 'admin-home',
  routeId: 'AdminAppHome',
  contentTestId: 'header-logout',
  open: (page) => signInToAdminApp(page, persona),
  reach: (page) => expectShown(page, 'header-logout'),
  proveReach: async (page) => {
    await expect(page.getByRole('link', { name: messageOf('adminApp.jobs', 'title') })).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-contestants-list',
  routeId: 'AdminAppContestants',
  contentTestId: LIST_TEST_IDS.table,
  open: (page) => signInAndOpen(page, 'AdminAppContestants'),
  reach: (page) => createAdminContestantsList(page).expectLoaded(),
  proveReach: async (page) => {
    await expect(page.getByTestId(LIST_TEST_IDS.row).first()).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-contestant-page',
  routeId: 'AdminAppContestant',
  contentTestId: PAGE_TEST_IDS.fieldsForm,
  open: async (page) => {
    await signInToAdminApp(page, persona);
    await page.goto(contestantPageAddress('candidate', subjectId), { waitUntil: 'domcontentloaded' });
  },
  reach: (page) => createAdminContestantPage(page).expectLoaded(),
  proveReach: async (page) => {
    const contestant = createAdminContestantPage(page);
    const firstName = contestant.field('first_name');
    await expect(firstName).toBeVisible();
    await expect(firstName).not.toHaveValue('');
    await expect(contestant.field('last_name')).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-pending-tasks',
  routeId: 'AdminAppPendingTasks',
  contentTestId: 'admin-pending-tasks-total',
  open: (page) => signInAndOpen(page, 'AdminAppPendingTasks'),
  reach: (page) => expectShown(page, 'admin-pending-tasks-total'),
  proveReach: (page) => expectHeading(page)
});

declareLightAndDarkScans({
  name: 'admin-support',
  routeId: 'AdminAppSupport',
  contentTestId: 'admin-support-total',
  open: (page) => signInAndOpen(page, 'AdminAppSupport'),
  reach: (page) => expectShown(page, 'admin-support-total'),
  proveReach: (page) => expectHeading(page, messageOf('adminApp.support', 'title'))
});

declareLightAndDarkScans({
  name: 'admin-questions-list',
  routeId: 'AdminAppQuestions',
  contentTestId: QUESTION_LIST_TEST_IDS.total,
  open: (page) => signInAndOpen(page, 'AdminAppQuestions'),
  reach: (page) => expectShown(page, QUESTION_LIST_TEST_IDS.total),
  proveReach: async (page) => {
    await expect(page.getByTestId(QUESTION_LIST_TEST_IDS.category).first()).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-question-editor',
  routeId: 'AdminAppQuestion',
  contentTestId: EDITOR_TEST_IDS.form,
  open: async (page) => {
    await signInToAdminApp(page, persona);
    await page.goto(
      buildRoute({ route: 'AdminAppQuestion', locale: 'en', params: { questionId: questionSubjectId } }),
      { waitUntil: 'domcontentloaded' }
    );
  },
  reach: (page) => expectShown(page, EDITOR_TEST_IDS.form),
  proveReach: async (page) => {
    const name = page.getByTestId(`${EDITOR_TEST_IDS.namePrefix}-en`);
    await expect(name).toBeVisible();
    await expect(name).not.toHaveValue('');
    await expect(page.getByTestId(EDITOR_TEST_IDS.type)).toHaveValue('singleChoiceCategorical');
    await expect(page.getByTestId(EDITOR_TEST_IDS.choice).first()).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-jobs',
  routeId: 'AdminAppJobs',
  contentTestId: 'admin-jobs-stats',
  open: (page) => signInAndOpen(page, 'AdminAppJobs'),
  reach: (page) => expectShown(page, 'admin-jobs-stats'),
  proveReach: (page) => expectHeading(page, messageOf('adminApp.jobs', 'title'))
});

declareLightAndDarkScans({
  name: 'admin-question-info',
  routeId: 'AdminAppQuestionInfoGeneration',
  contentTestId: QUESTION_INFO_FORM,
  open: (page) => signInAndOpen(page, 'AdminAppQuestionInfoGeneration'),
  reach: async (page) => {
    await expectShown(page, QUESTION_INFO_FORM);
    // Choose the first election and "Selected questions", so that the question list is shown.
    await page
      .getByRole('combobox', { name: messageOf('adminApp.questionInfo', 'selectElection') })
      .selectOption({ index: 1 });
    await page.getByRole('radio', { name: messageOf('adminApp.questionInfo', 'generate.selectedQuestions') }).check();
  },
  proveReach: async (page) => {
    // The question list's fieldset is a group named by its legend, and so is the scrolling region inside it.
    const legend = messageOf('adminApp.questionInfo', 'selectQuestions');
    const list = page.getByRole('group', { name: legend }).getByRole('group', { name: legend });
    await expect(list).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(list).toHaveAttribute('tabindex', '0');
    await expect(list).toHaveCSS('overflow-y', 'auto');
    // The list is capped at half the viewport, so a long list scrolls inside the form instead of pushing the submit away.
    await expect(list).toHaveCSS('max-height', `${(page.viewportSize()?.height ?? 0) / 2}px`);
  }
});

declareLightAndDarkScans({
  name: 'admin-argument-condensation',
  routeId: 'AdminAppArgumentCondensation',
  contentTestId: 'admin-argument-condensation-form',
  open: (page) => signInAndOpen(page, 'AdminAppArgumentCondensation'),
  reach: (page) => expectShown(page, 'admin-argument-condensation-form'),
  proveReach: (page) => expectHeading(page, messageOf('adminApp.argumentCondensation', 'title'))
});

declareLightAndDarkScans({
  name: 'admin-branding',
  routeId: 'AdminAppBranding',
  contentTestId: testIds.admin.branding.colors,
  open: (page) => signInAndOpen(page, 'AdminAppBranding'),
  reach: (page) => expectShown(page, testIds.admin.branding.colors),
  proveReach: (page) => expectHeading(page, messageOf('adminApp.branding', 'title'))
});

/** A page of the Admin App the locale tests open, the test id it is settled on and, as `dataRegionTestIds`, the test ids of its data regions. */
interface LocalePage {
  readonly label: string;
  readonly path: () => string;
  readonly contentTestId: string;
  readonly dataRegionTestIds?: ReadonlyArray<string>;
  readonly settle?: (page: Page, locale: string) => Promise<void>;
}

const LOCALE_PAGES: ReadonlyArray<LocalePage> = [
  {
    label: 'admin-home',
    path: () => buildRoute({ route: 'AdminAppHome', locale: 'en' }),
    contentTestId: 'header-logout'
  },
  {
    label: 'admin-contestants-list',
    path: () => buildRoute({ route: 'AdminAppContestants', locale: 'en' }),
    contentTestId: LIST_TEST_IDS.table,
    dataRegionTestIds: [LIST_TEST_IDS.row]
  },
  {
    label: 'admin-contestant-page',
    path: () => contestantPageAddress('candidate', subjectId),
    contentTestId: PAGE_TEST_IDS.fieldsForm,
    dataRegionTestIds: [PAGE_TEST_IDS.title]
  },
  {
    label: 'admin-pending-tasks',
    path: () => buildRoute({ route: 'AdminAppPendingTasks', locale: 'en' }),
    contentTestId: 'admin-pending-tasks-total'
  },
  {
    label: 'admin-support',
    path: () => buildRoute({ route: 'AdminAppSupport', locale: 'en' }),
    contentTestId: 'admin-support-total',
    dataRegionTestIds: ['admin-support-row']
  },
  {
    label: 'admin-questions-list',
    path: () => buildRoute({ route: 'AdminAppQuestions', locale: 'en' }),
    contentTestId: QUESTION_LIST_TEST_IDS.total
  },
  {
    label: 'admin-question-editor',
    path: () => buildRoute({ route: 'AdminAppQuestion', locale: 'en', params: { questionId: questionSubjectId } }),
    contentTestId: EDITOR_TEST_IDS.form
  },
  {
    label: 'admin-jobs',
    path: () => buildRoute({ route: 'AdminAppJobs', locale: 'en' }),
    contentTestId: 'admin-jobs-stats'
  },
  {
    label: 'admin-question-info',
    path: () => buildRoute({ route: 'AdminAppQuestionInfoGeneration', locale: 'en' }),
    contentTestId: QUESTION_INFO_FORM,
    settle: async (page, locale) => {
      await page
        .getByRole('combobox', { name: messageOf('adminApp.questionInfo', 'selectElection', locale) })
        .selectOption({ index: 1 });
      await page
        .getByRole('radio', { name: messageOf('adminApp.questionInfo', 'generate.selectedQuestions', locale) })
        .check();
      const legend = messageOf('adminApp.questionInfo', 'selectQuestions', locale);
      await expect(page.getByRole('group', { name: legend }).first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    }
  },
  {
    label: 'admin-argument-condensation',
    path: () => buildRoute({ route: 'AdminAppArgumentCondensation', locale: 'en' }),
    contentTestId: 'admin-argument-condensation-form'
  },
  {
    label: 'admin-branding',
    path: () => buildRoute({ route: 'AdminAppBranding', locale: 'en' }),
    contentTestId: testIds.admin.branding.colors
  }
];

for (const locale of staticSettings.supportedLocales
  .map(({ code }) => code)
  .filter((code) => code !== ENGLISH_LOCALE)) {
  test(`locale: ${locale} — no Admin page shows an English catalogue string`, async ({ page }) => {
    await signInToAdminApp(page, persona);
    for (const entry of LOCALE_PAGES) {
      await page.goto(`${localePath(locale)}${entry.path()}`, { waitUntil: 'domcontentloaded' });
      await expectShown(page, entry.contentTestId);
      await expectDocumentLocale(page, locale);
      await entry.settle?.(page, locale);
      await expectNoEnglishLeak(page, locale, entry.label, { dataRegionTestIds: entry.dataRegionTestIds });
    }
  });
}
