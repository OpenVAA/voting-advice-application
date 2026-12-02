import { expect, test } from '../../fixtures/admin/adminContestants.fixture';
import {
  IDENTITY_MATCH_VALUE,
  IDENTITY_PROVIDER,
  ORGANIZATION,
  RESERVED_CANDIDATES,
  RESERVED_NOMINATIONS
} from '../../utils/adminContestantsData';
import type { AdminContestantsPersonas } from '../../fixtures/admin/adminContestants.fixture';

/**
 * # The Admin App's contestant management
 *
 * An admin of the project finds, reads and fixes the project's contestants in the Admin App, on rows the base dataset reserves for these tests.
 *
 * ## The cases
 *
 * - `dataset:` the reserved contestants are seeded as the tests expect them: five candidates and one organization, each unconfirmed, with their unconfirmed nominations and election symbols.
 * - `dataset:` the spec's users exist, and the identity-provider account carries the identifier it is matched on.
 *
 * ## What it writes
 *
 * Users whose address begins with the spec's own prefix, and the identity-provider account at its placeholder address: a project admin, the editor of the reserved candidate whose account the tests fix, an admin of the stack's default project only, and the identity-provider account, which edits the reserved candidate kept for it. The tests write on the reserved rows only, which are unconfirmed, as are their nominations, so nothing it writes is read by a voter. `beforeAll` removes what an interrupted run left and puts the reserved rows back as the dataset seeds them, then makes the users; `afterAll` does the same removal and restore and asserts that no user, grant or invitation of the spec is left. Audit rows the tests cause on the reserved rows stay: they go only with the project.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation). No expectation takes a password as its subject.
 */

// Every test signs in from scratch.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe('the reserved contestants', () => {
  test('dataset: the reserved contestants are seeded unconfirmed, with their nominations', async ({
    adminContestants
  }) => {
    for (const candidate of RESERVED_CANDIDATES) {
      const row = await adminContestants.readEntity(candidate.externalId);
      expect(row, candidate.externalId).toBeDefined();
      expect(row?.confirmed, candidate.externalId).toBe(false);
      expect([row?.first_name, row?.last_name]).toEqual([candidate.firstName, candidate.lastName]);
    }
    const organization = await adminContestants.readEntity(ORGANIZATION.externalId);
    expect(organization?.confirmed).toBe(false);
    expect(organization?.name).toEqual({ en: ORGANIZATION.name });

    const nominations = await adminContestants.readNominations(RESERVED_NOMINATIONS.map((n) => n.externalId));
    expect(
      nominations
        .map((n) => ({ externalId: n.external_id, electionSymbol: n.election_symbol, confirmed: n.confirmed }))
        .sort((a, b) => String(a.electionSymbol).localeCompare(String(b.electionSymbol)))
    ).toEqual(RESERVED_NOMINATIONS.map((n) => ({ ...n, confirmed: false })));
  });
});

test.describe("the Admin App's contestant management", () => {
  test.describe.configure({ mode: 'serial' });

  let personas: AdminContestantsPersonas;

  test.beforeAll(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
    personas = await adminContestants.createPersonas();
  });

  test.afterAll(async ({ adminContestants }) => {
    await adminContestants.removeEverythingUnderPrefix();
    await adminContestants.restoreReservedRows();
    expect(await adminContestants.leftoversUnderPrefix()).toEqual({ users: 0, grants: 0, invitations: 0 });
  });

  test('dataset: the personas exist and the identity-provider account carries its identifier', async ({
    adminContestants
  }) => {
    for (const { email } of [personas.admin, personas.candidate, personas.otherAdmin]) {
      expect(await adminContestants.personaExists(email)).toBe(true);
    }
    const account = await adminContestants.identityAccount();
    expect(account?.app_metadata.identity_provider).toBe(IDENTITY_PROVIDER);
    expect(account?.app_metadata.identity_match_value).toBe(IDENTITY_MATCH_VALUE);
  });
});
