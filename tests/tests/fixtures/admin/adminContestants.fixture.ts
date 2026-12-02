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
 *   - `expect` — re-exported from @playwright/test.
 *
 * The steps are worker-scoped, so `beforeAll` and `afterAll` speak in them too.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions. Every step throws on a failed read or write; none answers a failure as "nothing there".
 */

import { expect, test as base } from '@playwright/test';
import {
  ADMIN_CONTESTANTS_ADDRESS_PREFIX,
  CANDIDATE_FIX,
  CANDIDATE_IDP,
  IDENTITY_MATCH_PROP,
  IDENTITY_MATCH_VALUE,
  IDENTITY_PLACEHOLDER_EMAIL,
  IDENTITY_PROVIDER,
  ORGANIZATION,
  OTHER_PROJECT_ID,
  RESERVED_CANDIDATES,
  RESERVED_NOMINATIONS
} from '../../utils/adminContestantsData';
import { freshInvitationAddress } from '../../utils/invitationConstants';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';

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

export const test = base.extend<object, { adminContestants: AdminContestantsFixture }>({
  adminContestants: [
    async ({}, use) => {
      await use(createAdminContestants());
    },
    { scope: 'worker' }
  ]
});

export { expect };
