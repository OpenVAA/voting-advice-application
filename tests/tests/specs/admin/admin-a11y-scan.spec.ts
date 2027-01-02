import { randomUUID } from 'node:crypto';
import { staticSettings } from '@openvaa/app-shared';
import { expect, test } from '@playwright/test';
import { SETTINGS_GROUPS } from '../../../../apps/frontend/src/lib/admin/settings/settingsFields';
import { ADMIN_COLLECTIONS } from '../../fixtures/admin/adminCollection.fixture';
import {
  contestantListAddress,
  contestantPageAddress,
  createAdminContestantPage,
  createAdminContestantsList,
  signInToAdminApp
} from '../../fixtures/admin/adminContestants.fixture';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { TIMEOUTS } from '../../helpers';
import { LIST_TEST_IDS, PAGE_TEST_IDS } from '../../utils/adminContestantsData';
import {
  CATEGORY_PAGE_TEST_IDS,
  EDITOR_TEST_IDS,
  LIST_TEST_IDS as QUESTION_LIST_TEST_IDS
} from '../../utils/adminQuestionsData';
import { assertAxeScan } from '../../utils/axeScan';
import { buildRoute } from '../../utils/buildRoute';
import { expectDocumentLocale } from '../../utils/documentLocale';
import { ENGLISH_LOCALE, expectNoEnglishLeak } from '../../utils/englishLeakScan';
import { ADMIN_A11Y_SCAN_ADDRESS_PREFIX, freshInvitationAddress } from '../../utils/invitationConstants';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans, toScanEntry } from '../../utils/themedAxeScans';
import type { Page } from '@playwright/test';
import type { Route } from '../../../../apps/frontend/src/lib/routes/route';
import type { AdminCollectionPages } from '../../fixtures/admin/adminCollection.fixture';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';

/**
 * # The Admin App's accessibility scans
 *
 * The protected pages of the Admin App, each scanned as it loads, in the light theme and in a browser context created dark, through the shared scan core. The home, the contestant list, a contestant's page, Pending tasks, Support, the question list, a question's editor, the jobs page, question info, argument condensation and branding have two tests each. A part that a page keeps behind a tab is scanned by an entry of its own: `admin-question-editor-scope`, `admin-question-editor-settings`, `admin-question-editor-scale` (the choices of a scale), `admin-question-category-scope` and `admin-contestant-page-history`. The pages of `COLLECTION_PAGES`, the lists and forms of the project's structure, entities, settings, texts, mailings, official list and project file, are scanned section by section: two tests per section, which also check that no page is wider than a 320 px screen. Then every page is opened in every supported locale but English and checked with the English-leak scan, which fails on any English catalogue string the locale translates differently.
 *
 * The scans read and write nothing on the dataset. The contestant page scanned is that of a base-dataset candidate no other spec names, and the question editors and the category page scanned are those of base-dataset rows no other spec edits, each found by its external id. On the question-info page the scan first chooses an election and "Selected questions", so that the scrolling question list is laid out, and asserts that the list is capped at half the viewport's height.
 *
 * The states of the official list, a mailing, the nomination dialog, the new-candidate page and the collections' import and export dialogs that show only after an action are checked by `admin-project-setup`. The setup's steps on the list of getting started, which a project with content does not show, are checked by `admin-getting-started`. The entry screens a visitor with no session meets are scanned by `admin-account-flows`, and the dialogs, banners and no-result states a page reaches only through an action by `admin-contestants`, `admin-nomination-review` and `admin-questions`, the last of which also scans the open popovers and menus of a list.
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

/** External id of the base-dataset scale question whose choices are scanned: other questions share its scale, so its choices are locked. */
const SCALE_SUBJECT_EXTERNAL_ID = 'test-e2e-base-qu-opin-opt-a-1';

/** External id of the base-dataset category whose page is scanned. */
const CATEGORY_SUBJECT_EXTERNAL_ID = 'test-e2e-base-qg-info';

/** The base-dataset rows whose editors are scanned, by table: no spec edits them. */
const EDITED_ROWS = {
  elections: 'test-e2e-base-el-reg',
  constituency_groups: 'test-e2e-base-cg-reg',
  constituencies: 'test-e2e-base-co-reg-n',
  alliances: 'test-e2e-base-al-a'
} as const;

let svc: SupabaseAdminClient;
let persona: Persona;
let subjectId = '';
let questionSubjectId = '';
let scaleSubjectId = '';
let categorySubjectId = '';
const editedIds = new Map<keyof typeof EDITED_ROWS, string>();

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
  scaleSubjectId = await svc.idByExternalId('questions', SCALE_SUBJECT_EXTERNAL_ID);
  categorySubjectId = await svc.idByExternalId('question_categories', CATEGORY_SUBJECT_EXTERNAL_ID);
  for (const [table, externalId] of Object.entries(EDITED_ROWS) as Array<[keyof typeof EDITED_ROWS, string]>)
    editedIds.set(table, await svc.idByExternalId(table, externalId));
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

/** The address of a question's editor. */
function questionAddress(questionId: string): string {
  return buildRoute({ route: 'AdminAppQuestion', locale: 'en', params: { questionId } });
}

/**
 * Sign the admin in and open one part of a page whose parts are behind tabs. axe does not judge the parts that are not shown, so each is scanned by an entry of its own.
 *
 * @param page - A page with no session.
 * @param address - The page's address.
 * @param part - The id of the part.
 */
async function openPart(page: Page, address: string, part: string): Promise<void> {
  await signInToAdminApp(page, persona);
  await page.goto(`${address}?part=${part}`, { waitUntil: 'domcontentloaded' });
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
  routeId: 'AdminAppContestantList',
  contentTestId: LIST_TEST_IDS.table,
  open: async (page) => {
    await signInToAdminApp(page, persona);
    await createAdminContestantsList(page).open();
  },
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
    await expect(page.getByTestId(QUESTION_LIST_TEST_IDS.group).first()).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-question-editor',
  routeId: 'AdminAppQuestion',
  contentTestId: EDITOR_TEST_IDS.form,
  // The type, the choices and their settings.
  open: (page) => openPart(page, questionAddress(questionSubjectId), 'answers'),
  reach: (page) => expectShown(page, EDITOR_TEST_IDS.form),
  proveReach: async (page) => {
    await expect(page.getByTestId(`${EDITOR_TEST_IDS.namePrefix}-en`)).not.toHaveValue('');
    await expect(page.getByTestId(EDITOR_TEST_IDS.type)).toHaveValue('singleChoiceCategorical');
    await expect(page.getByTestId(EDITOR_TEST_IDS.choice).first()).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-question-editor-scope',
  routeId: 'AdminAppQuestion',
  contentTestId: `${EDITOR_TEST_IDS.panelPrefix}-scope`,
  open: (page) => openPart(page, questionAddress(questionSubjectId), 'scope'),
  reach: (page) => expectShown(page, `${EDITOR_TEST_IDS.panelPrefix}-scope`),
  proveReach: async (page) => {
    await expect(page.getByTestId(EDITOR_TEST_IDS.entityTypes)).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-question-editor-settings',
  routeId: 'AdminAppQuestion',
  contentTestId: `${EDITOR_TEST_IDS.panelPrefix}-settings`,
  open: (page) => openPart(page, questionAddress(questionSubjectId), 'settings'),
  reach: (page) => expectShown(page, `${EDITOR_TEST_IDS.panelPrefix}-settings`),
  proveReach: async (page) => {
    await expect(page.getByTestId(EDITOR_TEST_IDS.allowOpen)).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-question-editor-scale',
  routeId: 'AdminAppQuestion',
  contentTestId: `${EDITOR_TEST_IDS.panelPrefix}-answers`,
  open: (page) => openPart(page, questionAddress(scaleSubjectId), 'answers'),
  reach: (page) => expectShown(page, `${EDITOR_TEST_IDS.panelPrefix}-answers`),
  proveReach: async (page) => {
    await expect(page.getByTestId(EDITOR_TEST_IDS.type)).toHaveValue('singleChoiceOrdinal');
    await expect(page.getByTestId(EDITOR_TEST_IDS.choice).first()).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-question-category-scope',
  routeId: 'AdminAppQuestionCategory',
  contentTestId: `${CATEGORY_PAGE_TEST_IDS.panelPrefix}-scope`,
  open: (page) =>
    openPart(
      page,
      buildRoute({ route: 'AdminAppQuestionCategory', locale: 'en', params: { categoryId: categorySubjectId } }),
      'scope'
    ),
  reach: (page) => expectShown(page, `${CATEGORY_PAGE_TEST_IDS.panelPrefix}-scope`),
  proveReach: async (page) => {
    await expect(page.getByTestId(CATEGORY_PAGE_TEST_IDS.type)).toBeVisible();
  }
});

declareLightAndDarkScans({
  name: 'admin-contestant-page-history',
  routeId: 'AdminAppContestant',
  contentTestId: 'admin-contestant-panel-history',
  open: (page) => openPart(page, contestantPageAddress('candidate', subjectId), 'history'),
  reach: (page) => expectShown(page, 'admin-contestant-panel-history'),
  proveReach: async (page) => {
    await expect(page.getByTestId(PAGE_TEST_IDS.history)).toBeVisible();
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

/** A page scanned with its section: its route, and the test id it is settled on. */
interface CollectionPage {
  readonly label: string;
  readonly route: Route;
  readonly params?: () => Record<string, string>;
  readonly search?: () => Record<string, string>;
  readonly contentTestId: string;
}

/** The list and the new page of a collection and, with the table of the row to edit, its editor. */
function pagesOf(
  { testId, list, create, edit }: AdminCollectionPages,
  table?: keyof typeof EDITED_ROWS,
  listContent = 'total'
): Array<CollectionPage> {
  const pages: Array<CollectionPage> = [
    { label: `${testId}-list`, route: list, contentTestId: `${testId}-${listContent}` },
    { label: `${testId}-new`, route: create, contentTestId: `${testId}-form` }
  ];
  if (table)
    pages.push({
      label: `${testId}-editor`,
      route: edit,
      params: () => ({ id: editedIds.get(table) ?? '' }),
      contentTestId: `${testId}-form`
    });
  return pages;
}

const COLLECTION_PAGES: Readonly<Record<string, ReadonlyArray<CollectionPage>>> = {
  structure: [
    ...pagesOf(ADMIN_COLLECTIONS.elections, 'elections'),
    ...pagesOf(ADMIN_COLLECTIONS.constituencyGroups, 'constituency_groups').slice(1),
    ...pagesOf(ADMIN_COLLECTIONS.constituencies, 'constituencies', 'table')
  ],
  entities: [
    ...pagesOf(ADMIN_COLLECTIONS.alliances, 'alliances'),
    ...pagesOf(ADMIN_COLLECTIONS.factions),
    {
      label: 'admin-candidate-new',
      route: 'AdminAppContestantNew',
      params: () => ({ entityType: 'candidate' }),
      contentTestId: 'admin-candidates-form'
    },
    {
      label: 'admin-organization-new',
      route: 'AdminAppContestantNew',
      params: () => ({ entityType: 'organization' }),
      contentTestId: 'admin-organizations-form'
    },
    {
      label: 'admin-candidate-editor',
      route: 'AdminAppContestantEdit',
      params: () => ({ entityType: 'candidate', entityId: subjectId }),
      contentTestId: 'admin-candidates-form'
    }
  ],
  settings: [
    { label: 'admin-settings', route: 'AdminAppSettings', contentTestId: 'admin-settings-form' },
    ...SETTINGS_GROUPS.map(({ id }) => ({
      label: `admin-settings-${id}`,
      route: 'AdminAppSettings' as const,
      search: () => ({ group: id }),
      contentTestId: 'admin-settings-form'
    }))
  ],
  communication: [
    { label: 'admin-texts-list', route: 'AdminAppTexts', contentTestId: 'admin-texts-total' },
    {
      label: 'admin-text-editor',
      route: 'AdminAppText',
      params: () => ({ textKey: 'dynamic.frontPage.startButton' }),
      contentTestId: 'admin-text-form'
    },
    { label: 'admin-mailings-list', route: 'AdminAppMailings', contentTestId: 'admin-mailings-total' },
    { label: 'admin-official-list', route: 'AdminAppOfficialList', contentTestId: 'admin-list-file' },
    { label: 'admin-project-file', route: 'AdminAppProjectFile', contentTestId: 'admin-project-file-export' },
    { label: 'admin-getting-started', route: 'AdminAppGettingStarted', contentTestId: 'getting-started-count' },
    { label: 'admin-your-settings', route: 'AdminAppUserSettings', contentTestId: 'admin-second-factor' },
    { label: 'admin-try-apps', route: 'AdminAppTryApps', contentTestId: 'admin-try-links' }
  ]
};

/** The address of a page scanned with its section. */
function addressOf({ route, params, search }: CollectionPage): string {
  const query = search ? `?${new URLSearchParams(search())}` : '';
  return buildRoute({ route, locale: 'en', params: params?.() }) + query;
}

for (const [section, pages] of Object.entries(COLLECTION_PAGES))
  for (const colorScheme of ['light', 'dark'] as const)
    test.describe(() => {
      test.use({ colorScheme });

      test(`axe accessibility scan and 320 px — the ${section} pages (${colorScheme})`, async ({ page }, testInfo) => {
        await signInToAdminApp(page, persona);
        for (const entry of pages) {
          const label = `${entry.label}-${colorScheme}`;
          await page.goto(addressOf(entry), { waitUntil: 'domcontentloaded' });
          const scan = {
            name: entry.label,
            routeId: entry.route,
            contentTestId: entry.contentTestId,
            reach: () => expectShown(page, entry.contentTestId),
            proveReach: () => expectHeading(page)
          };

          await test.step(label, async () => {
            await assertAxeScan(page, toScanEntry(scan, label, colorScheme === 'dark'), testInfo, label);
            await createPageGeometry(page).expectNoHorizontalOverflowAt(320);
          });
        }
      });
    });

/** A page of the Admin App the locale tests open, the test id it is settled on and, as `dataRegionTestIds`, the test ids of its data regions. */
interface LocalePage {
  readonly label: string;
  readonly path: () => string;
  readonly contentTestId: string;
  readonly dataRegionTestIds?: ReadonlyArray<string>;
  readonly settle?: (page: Page, locale: string) => Promise<void>;
}

const LOADED_PAGES: ReadonlyArray<LocalePage> = [
  {
    label: 'admin-home',
    path: () => buildRoute({ route: 'AdminAppHome', locale: 'en' }),
    contentTestId: 'header-logout'
  },
  {
    label: 'admin-contestants-list',
    path: () => contestantListAddress(),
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

/** Every page the locale tests open, by section. */
const LOCALE_PAGES: Readonly<Record<string, ReadonlyArray<LocalePage>>> = {
  overview: LOADED_PAGES,
  ...Object.fromEntries(
    Object.entries(COLLECTION_PAGES).map(([section, pages]) => [
      section,
      pages.map((entry) => ({ ...entry, path: () => addressOf(entry) }))
    ])
  )
};

const OTHER_LOCALES = staticSettings.supportedLocales.map(({ code }) => code).filter((code) => code !== ENGLISH_LOCALE);

for (const locale of OTHER_LOCALES)
  for (const [section, pages] of Object.entries(LOCALE_PAGES))
    test(`locale: ${locale} — none of the ${section} pages shows an English catalogue string`, async ({ page }) => {
      await signInToAdminApp(page, persona);
      for (const entry of pages) {
        await page.goto(`${localePath(locale)}${entry.path()}`, { waitUntil: 'domcontentloaded' });
        await expectShown(page, entry.contentTestId);
        await expectDocumentLocale(page, locale);
        await entry.settle?.(page, locale);
        await expectNoEnglishLeak(page, locale, entry.label, { dataRegionTestIds: entry.dataRegionTestIds });
      }
    });
