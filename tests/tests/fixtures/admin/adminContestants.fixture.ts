/**
 * @file Composition root for the Admin App's contestant-management spec.
 *
 * Consumed by `specs/admin/admin-contestants.spec.ts`.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the worker-scoped `adminContestants` steps, which act through the service role:
 *       - `createPersonas()` — make the spec's four users and answer them as {@link AdminContestantsPersonas}: a project admin, the editor of the reserved candidate whose account the tests fix, an admin of another project only, and an identity-provider account that edits the reserved candidate kept for it.
 *       - `removeEverythingUnderPrefix()` — remove every user whose address begins with the spec's prefix and the identity-provider account, with their grants and invitations, every invitation on a reserved row and every editor grant on one. The audit rows the tests cause on the reserved rows stay: they go only with the project.
 *       - `restoreReservedRows()` — put the reserved rows' names, images and confirmation back as the dataset seeds them, and their nominations' confirmation.
 *       - `leftoversUnderPrefix()` — what a run left behind: `{ users, grants, invitations }`.
 *       - `readEntity(externalId)` — a reserved row as the database holds it now, `updated_at` included.
 *       - `readNominations(externalIds)` — reserved nominations as the database holds them now.
 *       - `identityAccount()` — the identity-provider account's id and `app_metadata`, or `undefined`.
 *       - `personaExists(email)` — whether an auth user holds the address.
 *   - `adminContestantsList` — the test-scoped page object of the contestant list, {@link createAdminContestantsList}.
 *   - `signInToAdminApp(page, persona)` — sign a persona in through the Admin App's login and wait for the Admin home.
 *   - `accessTokenOf(persona)` — a persona's access token from a password sign-in, for a call made outside the browser.
 *   - `listThroughFunction(accessToken?)` — the status the `contestant-admin` Edge Function answers a valid `list` request with, as the token's holder or with no token.
 *   - `expect` — re-exported from @playwright/test.
 *
 * The steps are worker-scoped, so `beforeAll` and `afterAll` speak in them too.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions. Every step throws on a failed read or write; none answers a failure as "nothing there".
 */

import { expect, test as base } from '@playwright/test';
import { createAdminLoginPage } from './adminLoginPage.fixture';
import { TIMEOUTS } from '../../helpers';
import {
  ADMIN_CONTESTANTS_ADDRESS_PREFIX,
  CANDIDATE_FIX,
  CANDIDATE_IDP,
  fieldCellTestId,
  IDENTITY_MATCH_PROP,
  IDENTITY_MATCH_VALUE,
  IDENTITY_PLACEHOLDER_EMAIL,
  IDENTITY_PROVIDER,
  LIST_TAB_INDEX,
  LIST_TEST_IDS,
  ORGANIZATION,
  OTHER_PROJECT_ID,
  RESERVED_CANDIDATES,
  RESERVED_NOMINATIONS
} from '../../utils/adminContestantsData';
import { signInWithPassword } from '../../utils/authApi';
import { buildRoute } from '../../utils/buildRoute';
import { freshInvitationAddress } from '../../utils/invitationConstants';
import { E2E_PROJECT_ID, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import type { Locator, Page } from '@playwright/test';
import type { ContestantFieldColumn } from '../../utils/adminContestantsData';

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

/** The service-role client of the spec, with the one auth write the shared client has no step for. */
class AdminContestantsClient extends SupabaseAdminClient {
  /**
   * Create an auth user as `identity-callback` creates an identity-provider account: a confirmed placeholder address, no password, and the provider, the match property and the match value in `app_metadata`.
   *
   * @throws Error if the user cannot be created.
   */
  async createIdentityAccount(email: string, appMetadata: Record<string, string>): Promise<void> {
    const { error } = await this.client.auth.admin.createUser({
      email,
      email_confirm: true,
      app_metadata: appMetadata
    });
    if (error) throw new Error(`createIdentityAccount: createUser failed: ${error.message}`);
  }

  /**
   * The auth user holding an address, with its `app_metadata`, read over every page of users.
   *
   * @throws Error if a page cannot be read.
   */
  async identityAccountOf(email: string): Promise<{ id: string; app_metadata: Record<string, unknown> } | undefined> {
    const user = await this.getAuthUserByEmail(email);
    return user ? { id: user.id, app_metadata: (user.app_metadata ?? {}) as Record<string, unknown> } : undefined;
  }
}

/** A password the auth service's policy accepts, unique per call. */
function freshPassword(): string {
  return `Adm1n!Cont-${crypto.randomUUID().slice(0, 12)}`;
}

/**
 * The spec's service-role steps.
 *
 * @param admin - The suite project's service-role client.
 */
export function createAdminContestants(admin: AdminContestantsClient = new AdminContestantsClient()) {
  /** Rows of a table of the suite's project, found by `external_id`. Throws when the read fails. */
  async function rowsByExternalId(
    table: string,
    externalIds: ReadonlyArray<string>
  ): Promise<Array<Record<string, unknown>>> {
    if (externalIds.length === 0) return [];
    const found = await admin.findData(table, { external_id: { $in: [...externalIds] } });
    if (found.type !== 'success') throw new Error(`adminContestants: reading ${table} failed: ${found.cause}`);
    return found.data ?? [];
  }

  /** The ids of every reserved entity that exists now. */
  async function reservedEntityIds(): Promise<Array<string>> {
    const candidates = await rowsByExternalId(
      'candidates',
      RESERVED_CANDIDATES.map((c) => c.externalId)
    );
    const organizations = await rowsByExternalId('organizations', [ORGANIZATION.externalId]);
    return [...candidates, ...organizations].map((row) => String(row.id));
  }

  /** The invitations of the suite's project on a reserved row or addressed under the spec's prefix. */
  async function invitationsOfTheSpec(): Promise<Array<{ id: string }>> {
    const onRows = await admin.findData('invitations', { target_id: { $in: await reservedEntityIds() } });
    if (onRows.type !== 'success') throw new Error(`adminContestants: reading the invitations failed: ${onRows.cause}`);
    const addressed = await admin.findData('invitations', {
      email: { $like: `${ADMIN_CONTESTANTS_ADDRESS_PREFIX}%` }
    });
    if (addressed.type !== 'success') {
      throw new Error(`adminContestants: reading the invitations failed: ${addressed.cause}`);
    }
    const ids = new Set([...(onRows.data ?? []), ...(addressed.data ?? [])].map((row) => String(row.id)));
    return [...ids].map((id) => ({ id }));
  }

  /** The editor grants on a reserved row. */
  async function editorGrantsOnReservedRows(): Promise<Array<Record<string, unknown>>> {
    const found = await admin.findData('grants', {
      scope: { $eq: 'entity' },
      target_id: { $in: await reservedEntityIds() }
    });
    if (found.type !== 'success') throw new Error(`adminContestants: reading the grants failed: ${found.cause}`);
    return found.data ?? [];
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
      await admin.createIdentityAccount(personas.idpUser.email, {
        identity_provider: IDENTITY_PROVIDER,
        identity_match_prop: IDENTITY_MATCH_PROP,
        identity_match_value: IDENTITY_MATCH_VALUE
      });
      await admin.grantEntity(personas.idpUser.email, {
        entityType: 'candidate',
        externalId: CANDIDATE_IDP.externalId
      });
      return personas;
    },

    async removeEverythingUnderPrefix(): Promise<void> {
      await admin.removeUsersByEmailPrefix(ADMIN_CONTESTANTS_ADDRESS_PREFIX);
      await admin.removeUsersByEmailPrefix(IDENTITY_PLACEHOLDER_EMAIL);
      await admin.removeInvitations({ targetIds: await reservedEntityIds() });
      const addressed = await admin.findData('invitations', {
        email: { $like: `${ADMIN_CONTESTANTS_ADDRESS_PREFIX}%` }
      });
      if (addressed.type !== 'success') {
        throw new Error(`adminContestants: reading the invitations failed: ${addressed.cause}`);
      }
      await admin.removeInvitations({ emails: (addressed.data ?? []).map((row) => String(row.email)) });
      for (const grant of await editorGrantsOnReservedRows()) {
        await admin.revokeEntityGrantById(
          String(grant.user_id),
          grant.target_type as 'candidate' | 'organization',
          String(grant.target_id)
        );
      }
    },

    async restoreReservedRows(): Promise<void> {
      for (const candidate of RESERVED_CANDIDATES) {
        const [row] = await rowsByExternalId('candidates', [candidate.externalId]);
        if (!row) throw new Error(`adminContestants: no candidate with external_id ${candidate.externalId}`);
        await admin.update('candidates', String(row.id), {
          first_name: candidate.firstName,
          last_name: candidate.lastName,
          image: null,
          confirmed: false
        });
      }
      const [organization] = await rowsByExternalId('organizations', [ORGANIZATION.externalId]);
      if (!organization)
        throw new Error(`adminContestants: no organization with external_id ${ORGANIZATION.externalId}`);
      await admin.update('organizations', String(organization.id), {
        name: { en: ORGANIZATION.name },
        short_name: { en: ORGANIZATION.shortName },
        image: null,
        confirmed: false
      });
      const nominations = await rowsByExternalId(
        'nominations',
        RESERVED_NOMINATIONS.map((n) => n.externalId)
      );
      if (nominations.length !== RESERVED_NOMINATIONS.length) {
        throw new Error(
          `adminContestants: ${nominations.length} of the ${RESERVED_NOMINATIONS.length} reserved nominations were found`
        );
      }
      for (const nomination of nominations) {
        if (nomination.confirmed !== false)
          await admin.update('nominations', String(nomination.id), { confirmed: false });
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
      const table = externalId === ORGANIZATION.externalId ? 'organizations' : 'candidates';
      const [row] = await rowsByExternalId(table, [externalId]);
      return row as EntityRow | undefined;
    },

    readNominations(externalIds: ReadonlyArray<string>): Promise<Array<Record<string, unknown>>> {
      return rowsByExternalId('nominations', externalIds);
    },

    identityAccount(): Promise<{ id: string; app_metadata: Record<string, unknown> } | undefined> {
      return admin.identityAccountOf(IDENTITY_PLACEHOLDER_EMAIL);
    },

    personaExists(email: string): Promise<boolean> {
      return admin.hasAuthUser(email);
    }
  };
}

export type AdminContestantsFixture = ReturnType<typeof createAdminContestants>;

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
 * The address of the contestant list with the given search parameters.
 *
 * @param params - The search parameters, written as the list writes them.
 */
export function contestantListAddress(params: Record<string, string> = {}): string {
  const search = new URLSearchParams(params).toString();
  const path = buildRoute({ route: 'AdminAppContestants', locale: 'en' });
  return search ? `${path}?${search}` : path;
}

/**
 * The page object of the Admin App's contestant list. Every step waits for what it caused; none asserts the list's content.
 *
 * @param page - The page, signed in as whoever the test needs.
 */
export function createAdminContestantsList(page: Page) {
  const rows = page.getByTestId(LIST_TEST_IDS.row);

  return {
    /** Open the list at the address with these search parameters. What the address then shows is the caller's to assert. */
    async open(params: Record<string, string> = {}): Promise<void> {
      await page.goto(contestantListAddress(params), { waitUntil: 'domcontentloaded' });
    },

    /** Wait until the list shows its total, which it does whenever it has read a page. */
    async expectLoaded(): Promise<void> {
      await expect(page.getByTestId(LIST_TEST_IDS.total)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Activate the tab of an entity type and wait until the address names it. */
    async tab(type: keyof typeof LIST_TAB_INDEX): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.tabs).getByTestId(`tab-${LIST_TAB_INDEX[type]}`).click();
      await this.expectUrl({ tab: type === 'candidate' ? null : type });
    },

    /** Search for the text and wait until the address holds it. */
    async search(text: string): Promise<void> {
      await page.getByTestId(LIST_TEST_IDS.searchInput).fill(text);
      await page.getByTestId(LIST_TEST_IDS.searchSubmit).click();
      await this.expectUrl({ q: text.trim() });
    },

    /** Choose an option of a filter, by its value or its label. The filter applies when {@link applyFilters} is pressed. */
    async filter(name: ContestantListFilter, option: { value: string } | { label: string }): Promise<void> {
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

    /**
     * Wait until the address is the list's and its search parameters match: a string or pattern for a parameter that must hold one, `null` for one that must be absent. Parameters not named are not read.
     */
    async expectUrl(params: Record<string, string | RegExp | null>): Promise<void> {
      const path = buildRoute({ route: 'AdminAppContestants', locale: 'en' });
      await expect(page).toHaveURL(
        (url) =>
          url.pathname === path &&
          Object.entries(params).every(([key, expected]) => {
            const actual = url.searchParams.get(key);
            if (expected === null) return actual === null;
            return typeof expected === 'string' ? actual === expected : actual !== null && expected.test(actual);
          }),
        { timeout: TIMEOUTS.slowPage }
      );
    }
  };
}

export type AdminContestantsListFixture = ReturnType<typeof createAdminContestantsList>;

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

export const test = base.extend<
  { adminContestantsList: AdminContestantsListFixture },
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
  }
});

export { expect };
