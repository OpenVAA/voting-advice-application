/**
 * @file Composition root for the Admin App's contestant-management spec.
 *
 * Consumed by `specs/admin/admin-contestants.spec.ts`.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the worker-scoped `adminContestants` steps, which act through the service role:
 *       - `createPersonas()` — make the spec's four users and answer them as {@link AdminContestantsPersonas}: a project admin, the editor of the reserved candidate whose account the tests fix, an admin of another project only, and an identity-provider account that edits the reserved candidate kept for it.
 *       - `removeEverythingUnderPrefix()` — remove every user whose address begins with the spec's prefix and the identity-provider account, with their grants and invitations, every invitation on a reserved row and every editor grant on one. The audit rows the tests cause on the reserved rows stay: they go only with the project.
 *       - `restoreReservedRows()` — put the reserved rows' names, images, confirmation and answers back as the dataset seeds them, remove every portrait stored under a reserved candidate, put their nominations' symbol, parent and confirmation back and delete a nomination a test added. The answers and the nominations are read once per worker, on the first call, before any test writes them.
 *       - `leftoversUnderPrefix()` — what a run left behind: `{ users, grants, invitations }`.
 *       - `readEntity(externalId)` — a reserved row as the database holds it now, `updated_at` included.
 *       - `readNominations(externalIds)` — reserved nominations as the database holds them now.
 *       - `identityAccount()` — the identity-provider account's id and `app_metadata`, or `undefined`.
 *       - `personaExists(email)` — whether an auth user holds the address.
 *       - `bumpEntityVersion(externalId)` — write a reserved row with its own values, so its version moves on and nothing else changes.
 *       - `setEntityConfirmed(externalId, confirmed)` — set a reserved row's confirmation.
 *       - `writeEntityNames(externalId, names)` — write a reserved candidate's names as another writer would, so its version moves on.
 *       - `invitationsOf(externalId)` — the invitations on a reserved row.
 *       - `mailsTo(address)` — the subjects of the mail the address has received, newest first.
 *       - `entityIdOf(externalId)`, `userIdOf(email)`, `questionIdOf(externalId)` — the id of a reserved row, of an auth user and of a question.
 *       - `auditRowsOn(externalId)` — the audit rows on a reserved row, as {@link AuditRow}.
 *       - `copyAnswers(fromExternalId, toExternalId)` — write another candidate's answers onto a reserved candidate, as an administrator's import would.
 *       - `lastSignInAt(userId)` — when the auth service last issued the user a session, or `null`.
 *       - `termsAcceptanceCount(userId)` — the user's terms-of-use acceptances in the suite's project.
 *   - `adminContestantsList` — the test-scoped page object of the contestant list, {@link createAdminContestantsList}.
 *   - `signInToAdminApp(page, persona)` — sign a persona in through the Admin App's login and wait for the Admin home.
 *   - `accessTokenOf(persona)` — a persona's access token from a password sign-in, for a call made outside the browser.
 *   - `listThroughFunction(accessToken?)` — the status the `contestant-admin` Edge Function answers a valid `list` request with, as the token's holder or with no token.
 *   - `adminContestantPage` — the test-scoped page object of one contestant's page, {@link createAdminContestantPage}; its `nominationsPanel()` answers the steps of the page's Nominations panel, {@link createNominationsPanel}.
 *   - `contestantPageAddress(type, id)` — the address of a contestant's page.
 *   - `contestantAppEntityAddress(type, id)` — the address of an entity's home in the Contestant App, which an admin opens to act as the entity.
 *   - `commandPost(page, command, payload)` — send a Command of the Admin App as the page's browser session, and answer what the application answered.
 *   - `rpcAs(persona, name, args)` — call a database function through the REST API as the persona.
 *   - `restAs(persona, method, path, body)` — call the REST API as the persona.
 *   - `sessionContextOf(browser, persona, cookieName)` — a browser context holding the persona's session in the application's session cookie, for a user no sign-in screen keeps signed in.
 *   - `sessionCookieNameOf(page)` — the name of the session cookie a signed-in page holds.
 *   - `expect` — re-exported from @playwright/test.
 *
 * The steps are worker-scoped, so `beforeAll` and `afterAll` speak in them too.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions. Every step throws on a failed read or write; none answers a failure as "nothing there".
 */

import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { expect, test as base } from '@playwright/test';
import { kitSaveRow, openFilters, openMenu, showPagePart } from './adminKit.fixture';
import { createAdminLoginPage } from './adminLoginPage.fixture';
import { createNominationsPanel } from './adminNominationsPanel.fixture';
import { escapeRegExp } from '../../../../apps/frontend/src/lib/utils/regexp';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import {
  accountFieldTestId,
  ADMIN_CONTESTANTS_ADDRESS_PREFIX,
  CANDIDATE_FIX,
  CANDIDATE_IDP,
  FIELD_TEST_IDS,
  fieldCellTestId,
  IDENTITY_MATCH_PROP,
  IDENTITY_MATCH_VALUE,
  IDENTITY_PLACEHOLDER_EMAIL,
  IDENTITY_PROVIDER,
  LIST_TEST_IDS,
  ORGANIZATION,
  OTHER_PROJECT_ID,
  PAGE_TEST_IDS,
  RESERVED_CANDIDATES,
  RESERVED_NOMINATIONS
} from '../../utils/adminContestantsData';
import { PANEL_TEST_IDS } from '../../utils/adminNominationReviewData';
import { signInWithPassword } from '../../utils/authApi';
import { buildRoute } from '../../utils/buildRoute';
import { freshInvitationAddress, freshPassword } from '../../utils/invitationConstants';
import { runOriginFromEnv } from '../../utils/mailedLink';
import { questionId, readRows } from '../../utils/permStateSteps';
import { E2E_PROJECT_ID, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { testIds } from '../../utils/testIds';
import { createEmailBucket } from '../shared/emailBucket.fixture';
import { createMultilingualTextField } from '../shared/multilingualTextFieldFixture.fixture';
import type { Browser, BrowserContext, Locator, Page } from '@playwright/test';
import type { AccountField, ContestantFieldColumn, ContestantPageFieldColumn } from '../../utils/adminContestantsData';
import type { Row } from '../../utils/permStateSteps';
import type { AuditRow, EntityGrantTarget } from '../../utils/supabaseAdminClient';

/** A user the spec signs in as. The password is a credential: it is typed and never asserted on. */
export interface Persona {
  readonly email: string;
  readonly password: string;
}

/** The identity-provider account: made as `identity-callback` makes one, with no password, so nobody signs in as it with one. */
export interface IdentityPersona {
  readonly email: string;
  readonly matchValue: string;
}

/** The spec's users. */
export interface AdminContestantsPersonas {
  /** An admin of the suite's project. */
  readonly admin: Persona;
  /** The editor of the reserved candidate whose account the tests fix. */
  readonly candidate: Persona;
  /** An admin of the stack's default project only. */
  readonly otherAdmin: Persona;
  /** The identity-provider account, the editor of the reserved candidate kept for it. */
  readonly idpUser: IdentityPersona;
}

/** A reserved entity row as the database holds it. */
export type EntityRow = Record<string, unknown> & { id: string; updated_at: string; confirmed: boolean };

export const test = base.extend<
  { adminContestantsList: AdminContestantsListFixture; adminContestantPage: AdminContestantPageFixture },
  { adminContestants: AdminContestantsFixture }
>({
  adminContestants: [
    async ({}, use) => {
      await use(createAdminContestants());
    },
    { scope: 'worker' }
  ],
  adminContestantsList: async ({ page }, use) => {
    await use(createAdminContestantsList(page));
  },
  adminContestantPage: async ({ page }, use) => {
    await use(createAdminContestantPage(page));
  }
});

export { expect };

/**
 * The spec's service-role steps.
 *
 * @param admin - The suite project's service-role client.
 */
export function createAdminContestants(admin: AdminContestantsClient = new AdminContestantsClient()) {
  /** The ids of every reserved entity that exists now. */
  async function reservedEntityIds(): Promise<Array<string>> {
    const candidates = await readRows(admin, STEP, 'candidates', {
      external_id: { $in: RESERVED_CANDIDATES.map((c) => c.externalId) }
    });
    const organizations = await readRows(admin, STEP, 'organizations', {
      external_id: { $in: [ORGANIZATION.externalId] }
    });
    return [...candidates, ...organizations].map((row) => String(row.id));
  }

  /** The invitations of the suite's project on a reserved row or addressed under the spec's prefix. */
  async function invitationsOfTheSpec(): Promise<Array<{ id: string }>> {
    const onRows = await readRows(admin, STEP, 'invitations', { target_id: { $in: await reservedEntityIds() } });
    const addressed = await readRows(admin, STEP, 'invitations', {
      email: { $like: `${ADMIN_CONTESTANTS_ADDRESS_PREFIX}%` }
    });
    const ids = new Set([...onRows, ...addressed].map((row) => String(row.id)));
    return [...ids].map((id) => ({ id }));
  }

  /** The editor grants on a reserved row. */
  async function editorGrantsOnReservedRows(): Promise<Array<Row>> {
    return readRows(admin, STEP, 'grants', {
      scope: { $eq: 'entity' },
      target_id: { $in: await reservedEntityIds() }
    });
  }

  /** The ids of the reserved candidates. */
  async function reservedCandidateIds(): Promise<Array<string>> {
    return (
      await readRows(admin, STEP, 'candidates', { external_id: { $in: RESERVED_CANDIDATES.map((c) => c.externalId) } })
    ).map((row) => String(row.id));
  }

  /** Every nomination of a reserved row, the ones a write added included. */
  async function nominationsOfReservedRows(): Promise<Array<Row>> {
    const byCandidate = await readRows(admin, STEP, 'nominations', {
      candidate_id: { $in: await reservedCandidateIds() }
    });
    const [organization] = await readRows(admin, STEP, 'organizations', {
      external_id: { $in: [ORGANIZATION.externalId] }
    });
    const byOrganization = organization
      ? await readRows(admin, STEP, 'nominations', { organization_id: { $eq: String(organization.id) } })
      : [];
    return [...byCandidate, ...byOrganization];
  }

  /** The reserved rows' answers and their nominations' editable details as the dataset seeded them, read before any test writes them. */
  let seededState: SeededState | undefined;

  /** Read the reserved rows' answers and their nominations' editable details as they are now. */
  async function readSeededState(): Promise<SeededState> {
    const rows = [
      ...(await readRows(admin, STEP, 'candidates', {
        external_id: { $in: RESERVED_CANDIDATES.map((c) => c.externalId) }
      })),
      ...(await readRows(admin, STEP, 'organizations', { external_id: { $in: [ORGANIZATION.externalId] } }))
    ];
    const nominations = await nominationsOfReservedRows();
    return {
      answers: new Map(rows.map((row) => [String(row.id), row.answers ?? null])),
      nominations: new Map(
        nominations.map((row) => [
          String(row.id),
          {
            election_symbol: row.election_symbol ?? null,
            parent_nomination_id: row.parent_nomination_id ?? null,
            confirmed: row.confirmed ?? null
          }
        ])
      )
    };
  }

  return {
    async createPersonas(): Promise<AdminContestantsPersonas> {
      const persona = (role: string): Persona => ({
        email: freshInvitationAddress(`${ADMIN_CONTESTANTS_ADDRESS_PREFIX}${role}-`),
        password: freshPassword()
      });
      const personas: AdminContestantsPersonas = {
        admin: persona('admin'),
        candidate: persona('candidate'),
        otherAdmin: persona('other-admin'),
        idpUser: { email: IDENTITY_PLACEHOLDER_EMAIL, matchValue: IDENTITY_MATCH_VALUE }
      };
      await admin.forceRegisterAdmin(personas.admin.email, personas.admin.password);
      await admin.forceRegisterUser(personas.candidate.email, personas.candidate.password, {
        entityGrants: [{ entityType: 'candidate', externalId: CANDIDATE_FIX.externalId }]
      });
      await new SupabaseAdminClient(undefined, undefined, OTHER_PROJECT_ID).forceRegisterAdmin(
        personas.otherAdmin.email,
        personas.otherAdmin.password
      );
      // Made as `identity-callback` makes an identity-provider account: a confirmed placeholder address, no password, and the provider, the match property and the match value in `app_metadata`.
      await admin.forceRegisterUser(personas.idpUser.email, undefined, {
        appMetadata: {
          identity_provider: IDENTITY_PROVIDER,
          identity_match_prop: IDENTITY_MATCH_PROP,
          identity_match_value: IDENTITY_MATCH_VALUE
        },
        entityGrants: [{ entityType: 'candidate', externalId: CANDIDATE_IDP.externalId }],
        acceptTermsOfUse: false
      });
      return personas;
    },

    async removeEverythingUnderPrefix(): Promise<void> {
      await admin.removeUsersByEmailPrefix(ADMIN_CONTESTANTS_ADDRESS_PREFIX);
      await admin.removeUsersByEmailPrefix(IDENTITY_PLACEHOLDER_EMAIL);
      await admin.removeInvitations({ targetIds: await reservedEntityIds() });
      const addressed = await readRows(admin, STEP, 'invitations', {
        email: { $like: `${ADMIN_CONTESTANTS_ADDRESS_PREFIX}%` }
      });
      await admin.removeInvitations({ emails: addressed.map((row) => String(row.email)) });
      for (const grant of await editorGrantsOnReservedRows()) {
        await admin.revokeEntityGrantById(
          String(grant.user_id),
          grant.target_type as 'candidate' | 'organization',
          String(grant.target_id)
        );
      }
    },

    async restoreReservedRows(): Promise<void> {
      const seeded = (seededState ??= await readSeededState());
      for (const candidate of RESERVED_CANDIDATES) {
        const [row] = await readRows(admin, STEP, 'candidates', { external_id: { $in: [candidate.externalId] } });
        if (!row) throw new Error(`adminContestants: no candidate with external_id ${candidate.externalId}`);
        await admin.update('candidates', String(row.id), {
          first_name: candidate.firstName,
          last_name: candidate.lastName,
          image: null,
          confirmed: false,
          answers: seeded.answers.get(String(row.id)) ?? null
        });
      }
      const [organization] = await readRows(admin, STEP, 'organizations', {
        external_id: { $in: [ORGANIZATION.externalId] }
      });
      if (!organization)
        throw new Error(`adminContestants: no organization with external_id ${ORGANIZATION.externalId}`);
      await admin.update('organizations', String(organization.id), {
        name: { en: ORGANIZATION.name },
        short_name: { en: ORGANIZATION.shortName },
        image: null,
        confirmed: false,
        answers: seeded.answers.get(String(organization.id)) ?? null
      });
      const portraits = await admin.listCandidatePortraitPaths(await reservedCandidateIds());
      if (portraits.length) await admin.removeStorageObjects(portraits);

      const nominations = await readRows(admin, STEP, 'nominations', {
        external_id: { $in: RESERVED_NOMINATIONS.map((n) => n.externalId) }
      });
      if (nominations.length !== RESERVED_NOMINATIONS.length) {
        throw new Error(
          `adminContestants: ${nominations.length} of the ${RESERVED_NOMINATIONS.length} reserved nominations were found`
        );
      }
      for (const nomination of await nominationsOfReservedRows()) {
        const details = seeded.nominations.get(String(nomination.id));
        if (!details) {
          await admin.deleteNomination(String(nomination.id));
          continue;
        }
        if (NOMINATION_DETAILS.some((column) => !isDeepStrictEqual(nomination[column], details[column])))
          await admin.update('nominations', String(nomination.id), details);
      }
    },

    async leftoversUnderPrefix(): Promise<{ users: number; grants: number; invitations: number }> {
      return {
        users:
          (await admin.countUsersByEmailPrefix(ADMIN_CONTESTANTS_ADDRESS_PREFIX)) +
          (await admin.countUsersByEmailPrefix(IDENTITY_PLACEHOLDER_EMAIL)),
        grants: (await editorGrantsOnReservedRows()).length,
        invitations: (await invitationsOfTheSpec()).length
      };
    },

    async readEntity(externalId: string): Promise<EntityRow | undefined> {
      const [row] = await readRows(admin, STEP, reservedTable(externalId), { external_id: { $in: [externalId] } });
      return row as EntityRow | undefined;
    },

    readNominations(externalIds: ReadonlyArray<string>): Promise<Array<Record<string, unknown>>> {
      return readRows(admin, STEP, 'nominations', { external_id: { $in: [...externalIds] } });
    },

    identityAccount(): Promise<{ id: string; app_metadata: Record<string, unknown> } | undefined> {
      return admin.identityAccountOf(IDENTITY_PLACEHOLDER_EMAIL);
    },

    personaExists(email: string): Promise<boolean> {
      return admin.hasAuthUser(email);
    },

    bumpEntityVersion(externalId: string): Promise<void> {
      return admin.bumpEntityVersion(reservedTarget(externalId));
    },

    async setEntityConfirmed(externalId: string, confirmed: boolean): Promise<void> {
      await admin.update(reservedTable(externalId), await admin.entityId(reservedTarget(externalId)), { confirmed });
    },

    async writeEntityNames(externalId: string, names: { first_name?: string; last_name?: string }): Promise<void> {
      await admin.update('candidates', await admin.entityId({ entityType: 'candidate', externalId }), names);
    },

    async invitationsOf(externalId: string): Promise<Array<Row>> {
      return readRows(admin, STEP, 'invitations', {
        target_id: { $eq: await admin.entityId(reservedTarget(externalId)) }
      });
    },

    mailsTo(address: string): Promise<Array<string>> {
      return createEmailBucket(null, address).listSubjects();
    },

    entityIdOf(externalId: string): Promise<string> {
      return admin.entityId(reservedTarget(externalId));
    },

    async userIdOf(email: string): Promise<string> {
      const user = await admin.getAuthUserByEmail(email);
      if (!user) throw new Error(`adminContestants: no user holds ${email}`);
      return user.id;
    },

    questionIdOf(externalId: string): Promise<string> {
      return questionId(admin, STEP, externalId);
    },

    auditRowsOn(externalId: string): Promise<Array<AuditRow>> {
      return admin.auditRows(reservedTarget(externalId));
    },

    async copyAnswers(fromExternalId: string, toExternalId: string): Promise<void> {
      const [from] = await readRows(admin, STEP, 'candidates', {
        id: { $eq: await admin.entityId({ entityType: 'candidate', externalId: fromExternalId }) }
      });
      await admin.update('candidates', await admin.entityId(reservedTarget(toExternalId)), { answers: from.answers });
    },

    lastSignInAt(userId: string): Promise<string | null> {
      return admin.lastSignInAt(userId);
    },

    termsAcceptanceCount(userId: string): Promise<number> {
      return admin.termsAcceptanceCount(userId);
    }
  };
}

export type AdminContestantsFixture = ReturnType<typeof createAdminContestants>;

/** The columns of a nomination that its entity's own editor can change, which the hooks put back. */
const NOMINATION_DETAILS = ['election_symbol', 'parent_nomination_id', 'confirmed'] as const;

/** The reserved rows' answers by row id, and their nominations' editable details by nomination id. */
interface SeededState {
  readonly answers: ReadonlyMap<string, unknown>;
  readonly nominations: ReadonlyMap<string, Record<(typeof NOMINATION_DETAILS)[number], unknown>>;
}

/** The service-role client of the spec, with the reads and the one delete the shared client has no step for. */
class AdminContestantsClient extends SupabaseAdminClient {
  /**
   * The auth user holding an address, with its `app_metadata`, read over every page of users.
   *
   * @throws Error if a page cannot be read.
   */
  async identityAccountOf(email: string): Promise<{ id: string; app_metadata: Record<string, unknown> } | undefined> {
    const user = await this.getAuthUserByEmail(email);
    return user ? { id: user.id, app_metadata: (user.app_metadata ?? {}) as Record<string, unknown> } : undefined;
  }

  /**
   * Delete one nomination of the suite's project.
   *
   * @throws Error if the delete fails.
   */
  async deleteNomination(id: string): Promise<void> {
    const { error } = await this.client.from('nominations').delete().eq('id', id).eq('project_id', this.projectId);
    if (error) throw new Error(`deleteNomination: ${error.message}`);
  }

  /**
   * When the auth service last issued a session to the user, or `null` when it never has. Every sign-in, by password, by a mailed link or by an identity provider, sets it.
   *
   * @throws Error if the user cannot be read.
   */
  async lastSignInAt(userId: string): Promise<string | null> {
    const { data, error } = await this.client.auth.admin.getUserById(userId);
    if (error) throw new Error(`lastSignInAt: getUserById failed: ${error.message}`);
    return data.user.last_sign_in_at ?? null;
  }

  /**
   * The number of the user's terms-of-use acceptances in this client's project.
   *
   * @throws Error if the read fails.
   */
  async termsAcceptanceCount(userId: string): Promise<number> {
    const { count, error } = await this.client
      .from('terms_of_use_acceptances')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('project_id', this.projectId);
    if (error) throw new Error(`termsAcceptanceCount: ${error.message}`);
    return count ?? 0;
  }
}

/** The name the spec's service-role steps throw under. */
const STEP = 'adminContestants';

/** A reserved row as the grant target the shared client takes. */
function reservedTarget(externalId: string): EntityGrantTarget {
  return { entityType: externalId === ORGANIZATION.externalId ? 'organization' : 'candidate', externalId };
}

/** The table of a reserved row. */
function reservedTable(externalId: string): 'candidates' | 'organizations' {
  return externalId === ORGANIZATION.externalId ? 'organizations' : 'candidates';
}

/**
 * The page object of the Admin App's contestant list. Every step waits for what it caused; none asserts the list's content.
 *
 * @param page - The page, signed in as whoever the test needs.
 */
export function createAdminContestantsList(page: Page) {
  const rows = page.getByTestId(LIST_TEST_IDS.row);

  return {
    /** Open the list at the address with these search parameters, and wait until the page has hydrated. What the address then shows is the caller's to assert. */
    async open(params: Record<string, string> = {}): Promise<void> {
      await page.goto(contestantListAddress(params), { waitUntil: 'domcontentloaded' });
      await waitForNavigationFocusReset(page);
    },

    /** Wait until the list shows its total, which it does whenever it has read a page. */
    async expectLoaded(): Promise<void> {
      await expect(page.getByTestId(LIST_TEST_IDS.total)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Open the list of an entity type, by its own address, and wait until the address names it. */
    async openList(type: 'candidate' | 'organization'): Promise<void> {
      await this.open({ entityType: type });
      await this.expectUrl({ entityType: type });
    },

    /** Search for the text and wait until the address holds it. */
    async search(text: string): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.searchInput).fill(text);
      await page.getByTestId(LIST_TEST_IDS.searchInput).press('Enter');
      await this.expectUrl({ q: text.trim() });
    },

    /** Open Filters and choose an option of a filter, by its value or its label. The filter applies when {@link applyFilters} is pressed. */
    async filter(name: ContestantListFilter, option: { value: string } | { label: string }): Promise<void> {
      await openFilters(page, 'admin-contestants');
      await page.getByTestId(FILTER_TEST_IDS[name]).selectOption(option);
    },

    /** Press the filters' apply button. */
    async applyFilters(): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.filtersApply).click();
    },

    /** Every row the list shows. */
    rows(): Locator {
      return rows;
    },

    /** The row whose name links to the contestant's page with exactly this name. */
    row(name: string): Locator {
      return rows.filter({ has: page.getByRole('link', { name, exact: true }) });
    },

    /** A row's cell in a field column. */
    fieldCell(rowName: string, column: ContestantFieldColumn): Locator {
      return this.row(rowName).getByTestId(fieldCellTestId(column));
    },

    /** Switch on columns the table does not show until the admin asks for them. */
    async showColumns(...columns: Array<ContestantFieldColumn>): Promise<void> {
      const picker = page.getByTestId(`${LIST_TEST_IDS.table}-columns`);
      await openMenu(picker);
      for (const column of columns) await page.getByTestId(`${LIST_TEST_IDS.table}-columns-${column}`).check();
      await page.keyboard.press('Escape');
      await expect(picker).toHaveAttribute('aria-expanded', 'false');
    },

    /** The link of a row's name. */
    nameLink(name: string): Locator {
      return this.row(name).getByRole('link', { name, exact: true });
    },

    /**
     * The nomination cell of a row in the column of an election, found by the column's header.
     *
     * @throws Error if no nomination column is headed by the election's name.
     */
    async cell(rowName: string, electionName: string): Promise<Locator> {
      const headers = page.getByTestId(LIST_TEST_IDS.nominationHeader);
      await expect(headers.first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
      const index = (await headers.allTextContents()).map((text) => text.trim()).indexOf(electionName);
      if (index < 0) throw new Error(`adminContestantsList: no nomination column is headed ${electionName}`);
      return this.row(rowName).getByTestId(LIST_TEST_IDS.nominationCell).nth(index);
    },

    /** Every nomination column's header text, in order. */
    async nominationHeaders(): Promise<Array<string>> {
      return (await page.getByTestId(LIST_TEST_IDS.nominationHeader).allTextContents()).map((text) => text.trim());
    },

    /** Press the pager's previous-page link. */
    async previousPage(): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.previous).click();
    },

    /** Press the pager's next-page link. */
    async nextPage(): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.next).click();
    },

    /** Select every contestant on the list's page and wait until the selection bar counts them. */
    async selectAll(count: number): Promise<void> {
      await page
        .getByTestId(LIST_TEST_IDS.table)
        .getByRole('columnheader')
        .getByRole('checkbox')
        .check({ timeout: TIMEOUTS.slowPage });
      await expect(page.getByTestId(LIST_TEST_IDS.bulkCount)).toContainText(String(count));
    },

    /** Press the selection bar's button that starts a mail to the selected contestants. */
    async writeMail(): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.bulkMail).click();
    },

    /** Make registration codes for the selected contestants, and answer the spreadsheet of them that is downloaded. `existing` says what becomes of a contestant's open code. */
    async makeCodes({ existing }: { existing: 'skip' | 'replace' }): Promise<Buffer> {
      await page.getByTestId(LIST_TEST_IDS.bulkCodes).click();
      await page.getByTestId(LIST_TEST_IDS.codesExisting).selectOption(existing);
      const [download] = await Promise.all([
        page.waitForEvent('download', { timeout: TIMEOUTS.slowPage }),
        page.getByTestId(LIST_TEST_IDS.codesConfirm).click()
      ]);
      expect(download.suggestedFilename()).toMatch(/registration-codes.*\.xlsx$/);
      return readFile(await download.path());
    },

    /** Announce their invitations to the selected contestants, through the dialog that says to how many addresses, and wait until the list says that the sending has started. */
    async announce(count: number): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.bulkAnnounce).click();
      await expect(page.getByTestId(LIST_TEST_IDS.announceAudience)).toContainText(String(count), {
        timeout: TIMEOUTS.slowPage
      });
      await page.getByTestId(LIST_TEST_IDS.announceConfirm).click();
      await expect(page.getByTestId(LIST_TEST_IDS.status)).toContainText(String(count), {
        timeout: TIMEOUTS.slowPage
      });
    },

    /**
     * Wait until the address is a list's and its search parameters match: a string or pattern for a parameter that must hold one, `null` for one that must be absent. `entityType` names the list the path must be of, the candidates' for `null`; without it either list will do. Parameters not named are not read.
     */
    async expectUrl({
      entityType,
      ...params
    }: { entityType?: string | null } & Record<string, string | RegExp | null | undefined>): Promise<void> {
      const types = entityType === undefined ? ['candidate', 'organization'] : [entityType ?? 'candidate'];
      await expect(page).toHaveURL(
        (url) =>
          types.some((type) => url.pathname === contestantListAddress({ entityType: type })) &&
          url.searchParams.get('entityType') === null &&
          Object.entries(params).every(([key, expected]) => {
            const actual = url.searchParams.get(key);
            if (expected === null || expected === undefined) return actual === null;
            return typeof expected === 'string' ? actual === expected : actual !== null && expected.test(actual);
          }),
        { timeout: TIMEOUTS.slowPage }
      );
    }
  };
}

export type AdminContestantsListFixture = ReturnType<typeof createAdminContestantsList>;

/** A filter of the contestant list, by the name of its control. */
export type ContestantListFilter = 'state' | 'confirmed' | 'election' | 'constituency';

/** The test id of each filter's control. */
const FILTER_TEST_IDS: Record<ContestantListFilter, string> = {
  state: LIST_TEST_IDS.filterState,
  confirmed: LIST_TEST_IDS.filterConfirmed,
  election: LIST_TEST_IDS.filterElection,
  constituency: LIST_TEST_IDS.filterConstituency
};

/**
 * The address of a contestant list with the given search parameters.
 *
 * @param params - The search parameters, written as the list writes them. `entityType` names the list, the candidates' without it, and is part of the path.
 */
export function contestantListAddress({ entityType = 'candidate', ...params }: Record<string, string> = {}): string {
  const search = new URLSearchParams(params).toString();
  const path = buildRoute({ route: 'AdminAppContestantList', locale: 'en', params: { entityType } });
  return search ? `${path}?${search}` : path;
}

/**
 * The page object of one contestant's page in the Admin App. Every step waits for what it caused; none asserts the page's content beyond what it needs to go on.
 *
 * @param page - The page, signed in as whoever the test needs.
 */
export function createAdminContestantPage(page: Page) {
  const status = page.getByTestId(PAGE_TEST_IDS.status);
  const multilingual = createMultilingualTextField(page);

  /** The fields of the fields form: a person name's input, or the container of a localized name's fields. */
  function fieldOf(column: ContestantPageFieldColumn): Locator {
    return page.getByTestId(FIELD_TEST_IDS[column]);
  }

  return {
    /** Show a part of the page, by its tab, when another is shown. */
    async showPart(part: 'details' | 'nominations' | 'accounts' | 'history'): Promise<void> {
      await showPagePart(page, 'admin-contestant', part);
    },

    /** Open a contestant's page by its address and wait until it has hydrated and its details are shown. */
    async open(type: 'candidate' | 'organization', id: string): Promise<void> {
      await page.goto(contestantPageAddress(type, id), { waitUntil: 'domcontentloaded' });
      await waitForNavigationFocusReset(page);
      await this.expectLoaded();
    },

    /** Wait until the page shows a contestant's details. */
    async expectLoaded(): Promise<void> {
      await expect(page.getByTestId(PAGE_TEST_IDS.details)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** The page's title. */
    title(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.title);
    },

    /** The link that opens the contestant in the Contestant App, for the admin to act as them. */
    openInContestantAppLink(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.openInContestantApp);
    },

    /** The banner at the top of the page that shows the latest result of every action but a fields save. */
    status(): Locator {
      return status;
    },

    /** The page's always-mounted live region, which announces the latest result of every action. */
    announcer(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.announcer);
    },

    /** An input of the fields form: a person name, or one locale of a localized name. Another locale's input than the displayed one exists only once its translations are open. */
    field(column: ContestantPageFieldColumn, locale?: string): Locator {
      return locale ? multilingual.localeField(fieldOf(column), locale) : fieldOf(column);
    },

    /** Show every locale's input of a localized name. */
    async openFieldTranslations(column: 'name' | 'short_name'): Promise<void> {
      await this.showPart('details');
      await multilingual.openTranslations(fieldOf(column));
    },

    /** Enter a text into an input of the fields form and leave it, which hands the text to the form. */
    async fillField(column: ContestantPageFieldColumn, value: string, locale?: string): Promise<void> {
      await this.showPart('details');
      const field = this.field(column, locale);
      await field.fill(value);
      await field.blur();
    },

    /** Press the fields form's save button. */
    async saveFields(): Promise<void> {
      await this.showPart('details');
      await page.getByTestId(PAGE_TEST_IDS.fieldsSave).click();
    },

    /** The fields form's save row, which holds Save and the messages above it. */
    fieldsRow(): Locator {
      return kitSaveRow(page.getByTestId(PAGE_TEST_IDS.fieldsForm));
    },

    /** The fields form's Save button. */
    fieldsSaveButton(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.fieldsSave);
    },

    /** The latest result of a fields save, shown above the fields' Save. */
    fieldsStatus(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.fieldsStatus);
    },

    /** The message the fields form shows after a save over a newer row. */
    fieldsChanged(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.fieldsChanged);
    },

    /** The portrait the page shows. */
    image(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.imageField).getByTestId(testIds.shared.inputImagePreview);
    },

    /** Choose a file for the portrait and save the fields form, which holds it. */
    async uploadImage(path: string): Promise<void> {
      await this.showPart('details');
      await page.getByTestId(PAGE_TEST_IDS.imageField).getByTestId(testIds.shared.inputImageFile).setInputFiles(path);
      await this.saveFields();
    },

    /** The switch that says whether the contestant is confirmed, a part of the fields form's draft. */
    confirmed(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.confirmed);
    },

    /** Turn the Confirmed switch off, on first when it is off, which opens its question. Nothing is saved. */
    async openUnconfirmDialog(): Promise<Locator> {
      await this.showPart('details');
      if (!(await this.confirmed().isChecked())) await this.confirmed().click();
      await this.confirmed().click();
      const dialog = page.getByRole('dialog').filter({ has: page.getByTestId(PAGE_TEST_IDS.confirmBody) });
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      return dialog;
    },

    /** Every account the page shows. */
    accounts(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.account);
    },

    /** The account whose summary names the address. */
    account(email: string): Locator {
      return page.getByTestId(PAGE_TEST_IDS.account).filter({ hasText: email });
    },

    /** The value of one field of an account's summary. */
    accountField(account: Locator, field: AccountField): Locator {
      return account.getByTestId(accountFieldTestId(field));
    },

    /** Change an account's address, confirming in the prompt that replaces the button. */
    async changeAddress(account: Locator, email: string): Promise<void> {
      await this.showPart('accounts');
      await account.getByTestId(PAGE_TEST_IDS.changeAddressInput).fill(email);
      await account.getByTestId(PAGE_TEST_IDS.changeAddress).click();
      await account.getByTestId(`${PAGE_TEST_IDS.changeAddress}-confirm`).click();
    },

    /** Open an account's copy-link dialog, which first shows its warning. */
    async openCopyLinkDialog(account: Locator): Promise<Locator> {
      await this.showPart('accounts');
      await account.getByTestId(PAGE_TEST_IDS.copyLink).click();
      const dialog = page.getByTestId(`${PAGE_TEST_IDS.copyLink}-dialog`);
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      return dialog;
    },

    /** In an open copy-link dialog, go on past the warning and answer the link it then shows. */
    async showCopiedLink(dialog: Locator): Promise<string> {
      await dialog.getByTestId(`${PAGE_TEST_IDS.copyLink}-show`).click();
      const field = dialog.getByTestId(`${PAGE_TEST_IDS.copyLink}-value`);
      await expect(field).toHaveValue(/\/auth\/confirm\?/, { timeout: TIMEOUTS.slowPage });
      return field.inputValue();
    },

    /** Close an open copy-link dialog. */
    async closeCopyLinkDialog(dialog: Locator): Promise<void> {
      await dialog.getByTestId(`${PAGE_TEST_IDS.copyLink}-close`).click();
      await expect(dialog).toBeHidden({ timeout: TIMEOUTS.page });
    },

    /** Press an account's send-link button. */
    async sendLink(account: Locator): Promise<void> {
      await this.showPart('accounts');
      await account.getByTestId(PAGE_TEST_IDS.sendLink).click();
    },

    /** Press an account's reveal button. */
    async reveal(account: Locator): Promise<void> {
      await this.showPart('accounts');
      await account.getByTestId(PAGE_TEST_IDS.reveal).click();
    },

    /** An account's button that removes its second factor, shown only while it has one. */
    secondFactorRemoval(account: Locator): Locator {
      return account.getByTestId(PAGE_TEST_IDS.removeSecondFactor);
    },

    /** Press an account's button that removes its second factor, which shows its prompt in place of the button, and return the prompt. */
    async openSecondFactorPrompt(account: Locator): Promise<Locator> {
      await this.showPart('accounts');
      await account.getByTestId(PAGE_TEST_IDS.removeSecondFactor).click();
      const prompt = account.getByTestId(`${PAGE_TEST_IDS.removeSecondFactor}-prompt`);
      await expect(prompt).toBeVisible({ timeout: TIMEOUTS.page });
      return prompt;
    },

    /** In an account's open second-factor prompt, confirm removing the factor. */
    async confirmSecondFactorRemoval(account: Locator): Promise<void> {
      await this.showPart('accounts');
      await account.getByTestId(`${PAGE_TEST_IDS.removeSecondFactor}-confirm`).click();
    },

    /** Press an account's detach button, which shows its prompt in place of the button, and return the prompt. */
    async openDetachPrompt(account: Locator): Promise<Locator> {
      await this.showPart('accounts');
      await account.getByTestId(PAGE_TEST_IDS.detach).click();
      const prompt = account.getByTestId(`${PAGE_TEST_IDS.detach}-prompt`);
      await expect(prompt).toBeVisible({ timeout: TIMEOUTS.page });
      return prompt;
    },

    /** In an account's open detach prompt, confirm removing its access. */
    async confirmDetach(account: Locator): Promise<void> {
      await this.showPart('accounts');
      await account.getByTestId(`${PAGE_TEST_IDS.detach}-confirm`).click();
    },

    /** Every invitation the page shows. */
    invitations(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.invitation);
    },

    /** The new-invitation address input. */
    inviteInput(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.createInvitationInput);
    },

    /** Invite an address to edit the contestant. */
    async invite(email: string): Promise<void> {
      await this.showPart('accounts');
      await this.inviteInput().fill(email);
      await page.getByTestId(PAGE_TEST_IDS.createInvitation).click();
    },

    /** Reissue an invitation, to a changed address when one is given, confirming in the dialog opened from its row's menu. */
    async replaceInvitation(invitation: Locator, email?: string): Promise<void> {
      await this.showPart('accounts');
      await openMenu(invitation.getByTestId(PAGE_TEST_IDS.invitationActions));
      await page.getByTestId(PAGE_TEST_IDS.replaceInvitation).click();
      if (email !== undefined) await page.getByTestId(PAGE_TEST_IDS.replaceInvitationInput).fill(email);
      await page.getByTestId(`${PAGE_TEST_IDS.replaceInvitation}-confirm`).click();
    },

    /** Every history entry the page shows, newest first. */
    historyEntries(): Locator {
      return page.getByTestId(PAGE_TEST_IDS.historyEntry);
    },

    /** The history entries an actor recorded with exactly this action. */
    historyEntriesOf(actorEmail: string, action: string): Locator {
      const exactly = new RegExp(`^${escapeRegExp(action)}$`);
      return this.historyEntries()
        .filter({ hasText: actorEmail })
        .filter({ has: page.getByTestId(PANEL_TEST_IDS.historyAction).filter({ hasText: exactly }) });
    },

    /** The steps of the page's Nominations panel, {@link createNominationsPanel}. */
    nominationsPanel() {
      return createNominationsPanel(page);
    }
  };
}

export type AdminContestantPageFixture = ReturnType<typeof createAdminContestantPage>;

/**
 * The address of a contestant's page in the Admin App.
 *
 * @param type - The entity type.
 * @param id - The entity's id.
 */
export function contestantPageAddress(type: 'candidate' | 'organization', id: string): string {
  return buildRoute({ route: 'AdminAppContestant', locale: 'en', params: { entityType: type, entityId: id } });
}

/**
 * The address of an entity's home in the Contestant App, which an admin of the project opens to act as the entity.
 *
 * @param type - The entity type.
 * @param id - The entity's id.
 */
export function contestantAppEntityAddress(type: 'candidate' | 'organization', id: string): string {
  return buildRoute({ route: 'ContestantAppEntityHome', locale: 'en', params: { entityType: type, entityId: id } });
}

/**
 * Sign a persona in through the Admin App's login and wait for the Admin home.
 *
 * @param page - A page with no session.
 * @param persona - An admin of the suite's project.
 */
export async function signInToAdminApp(page: Page, persona: Persona): Promise<void> {
  const login = createAdminLoginPage(page);
  await login.goToPage();
  await login.login(persona.email, persona.password);
  await login.expectAdminHome();
}

/**
 * A persona's access token from a password sign-in. The token is a credential: it goes into no log, title or assertion.
 *
 * @param persona - The persona.
 */
export async function accessTokenOf(persona: Persona): Promise<string> {
  return (await signInWithPassword({ email: persona.email, password: persona.password })).accessToken;
}

/**
 * Send the `contestant-admin` Edge Function a valid `list` request for the suite's project and answer the status it responds with.
 *
 * @param accessToken - The caller's access token; absent, the request carries the publishable key alone.
 */
export async function listThroughFunction(accessToken?: string): Promise<number> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: supabasePublishableKey() };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const response = await fetch(`${supabaseUrl()}/functions/v1/contestant-admin`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      operation: 'list',
      project_id: E2E_PROJECT_ID,
      entity_type: 'candidate',
      page: 1,
      filters: {}
    })
  });
  await response.body?.cancel();
  return response.status;
}

/** What the application answered a Command. */
export interface CommandAnswer {
  /** The HTTP status of the response. */
  readonly httpStatus: number;
  /** The result's type: `success`, `failure` or `error`. */
  readonly type: string | undefined;
  /** The result's own status. */
  readonly status: number | undefined;
}

/**
 * Send a Command of the Admin App as the page's browser session, without the page.
 *
 * @param page - A page whose browser context holds the session to send as, or none.
 * @param command - The Command's name.
 * @param payload - Its payload.
 */
export async function commandPost(page: Page, command: string, payload: unknown): Promise<CommandAnswer> {
  const response = await page.request.post(`${runOriginFromEnv()}/api/admin/commands/${command}`, {
    data: payload,
    maxRedirects: 0
  });
  const body: unknown = await response.json().catch(() => undefined);
  const result = (typeof body === 'object' && body !== null ? body : {}) as { type?: unknown; status?: unknown };
  return {
    httpStatus: response.status(),
    type: typeof result.type === 'string' ? result.type : undefined,
    status: typeof result.status === 'number' ? result.status : undefined
  };
}

/** What the REST API answered: its status and the PostgreSQL error code, when it sent one. */
export interface RestAnswer {
  readonly status: number;
  readonly code: string | undefined;
  readonly body: unknown;
}

/**
 * Call the REST API as a persona. The token is a credential: it goes into no log, title or assertion.
 *
 * @param persona - The persona.
 * @param method - The HTTP method.
 * @param path - The path under `/rest/v1/`.
 * @param body - The JSON body.
 */
export async function restAs(persona: Persona, method: string, path: string, body?: unknown): Promise<RestAnswer> {
  const response = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      apikey: supabasePublishableKey(),
      Authorization: `Bearer ${await accessTokenOf(persona)}`,
      Prefer: 'return=representation'
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const answer: unknown = await response.json().catch(() => undefined);
  const code = (answer as { code?: unknown } | undefined)?.code;
  return { status: response.status, code: typeof code === 'string' ? code : undefined, body: answer };
}

/**
 * Call a database function through the REST API as a persona.
 *
 * @param persona - The persona.
 * @param name - The function.
 * @param args - Its arguments.
 */
export function rpcAs(persona: Persona, name: string, args: Record<string, unknown>): Promise<RestAnswer> {
  return restAs(persona, 'POST', `rpc/${name}`, args);
}

/** The largest value one session cookie chunk holds, as the session cookies are written. */
const SESSION_COOKIE_CHUNK = 3180;

/**
 * The name of the session cookie a signed-in page holds, without a chunk index.
 *
 * @param page - A page signed in to the application.
 * @throws Error when the page holds no session cookie.
 */
export async function sessionCookieNameOf(page: Page): Promise<string> {
  const names = (await page.context().cookies()).map((cookie) =>
    /^(sb-[A-Za-z0-9-]+-auth-token)(?:\.\d+)?$/.exec(cookie.name)
  );
  const name = names.find((match) => match !== null)?.[1];
  if (!name) throw new Error('sessionCookieNameOf: the page holds no session cookie');
  return name;
}

/**
 * A browser context holding a persona's session in the application's session cookie, written as the application writes it. For a user whom every sign-in screen of the application signs out, such as an admin of another project only, so that their requests reach the server with a session.
 *
 * @param browser - The browser.
 * @param persona - The persona.
 * @param cookieName - The session cookie's name, from {@link sessionCookieNameOf}.
 */
export async function sessionContextOf(
  browser: Browser,
  persona: Persona,
  cookieName: string
): Promise<BrowserContext> {
  const response = await fetch(`${supabaseUrl()}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: supabasePublishableKey() },
    body: JSON.stringify({ email: persona.email, password: persona.password })
  });
  if (!response.ok) throw new Error(`sessionContextOf: the sign-in answered ${response.status}`);
  const session: unknown = await response.json();
  const value = `base64-${Buffer.from(JSON.stringify(session), 'utf8').toString('base64url')}`;
  const chunks: Array<string> = [];
  for (let start = 0; start < value.length; start += SESSION_COOKIE_CHUNK)
    chunks.push(value.slice(start, start + SESSION_COOKIE_CHUNK));
  const url = runOriginFromEnv();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  await context.addCookies(
    chunks.length === 1
      ? [{ name: cookieName, value, url }]
      : chunks.map((chunk, index) => ({ name: `${cookieName}.${index}`, value: chunk, url }))
  );
  return context;
}
