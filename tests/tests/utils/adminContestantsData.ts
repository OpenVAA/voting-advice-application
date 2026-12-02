import { ADMIN_CONTESTANTS_ADDRESS_PREFIX } from './invitationConstants';

/**
 * The rows the `e2e/base` dataset reserves for the Admin App's contestant-management tests, as the suite names them, and the persona values those tests use.
 *
 * Five candidates and one organization, each seeded unconfirmed with unconfirmed nominations (or none), so no voter ever reads them. The values are literals that repeat `packages/dev-seed/src/templates/e2e/base.ts`, so that a change to the template cannot make this module throw at import: a drifted external id fails a state step by name, and a drifted name or symbol fails the `dataset:` test that reads it.
 *
 * SECURITY: the addresses are local, E2E-only addresses on the `test.openvaa.local` domain, and the identifier is a synthetic personal identity code, never a real person's.
 *
 * Plain module, no Playwright import.
 */

export { ADMIN_CONTESTANTS_ADDRESS_PREFIX };

/** A reserved nomination: its `external_id` and the election symbol it is seeded with. */
export interface ReservedNomination {
  readonly externalId: string;
  readonly electionSymbol: string;
}

/** A reserved candidate as the dataset seeds it. */
export interface ReservedCandidate {
  readonly externalId: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly nominations: ReadonlyArray<ReservedNomination>;
}

/** A reserved organization as the dataset seeds it. */
export interface ReservedOrganization {
  readonly externalId: string;
  readonly name: string;
  readonly shortName: string;
  readonly nominations: ReadonlyArray<ReservedNomination>;
}

/** Nominated in both elections: in EL-Reg / CO-Reg-N under OR-AA's nomination, in EL-Mun / CO-Mun-NE under no parent. */
export const CANDIDATE_A: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-a',
  firstName: 'Listed',
  lastName: 'Contestant Alpha',
  nominations: Object.freeze([
    { externalId: 'test-e2e-base-nom-reg-n-ca-admin-contestants-a', electionSymbol: '801' },
    { externalId: 'test-e2e-base-nom-mun-ne-ca-admin-contestants-a', electionSymbol: '802' }
  ])
});

/** Nominated twice in EL-Mun, in CO-Mun-NE and CO-Mun-NW. */
export const CANDIDATE_B: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-b',
  firstName: 'Listed',
  lastName: 'Contestant Bravo',
  nominations: Object.freeze([
    { externalId: 'test-e2e-base-nom-mun-ne-ca-admin-contestants-b', electionSymbol: '803' },
    { externalId: 'test-e2e-base-nom-mun-nw-ca-admin-contestants-b', electionSymbol: '804' }
  ])
});

/** An external id and no nomination. */
export const CANDIDATE_C: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-c',
  firstName: 'Listed',
  lastName: 'Contestant Charlie',
  nominations: Object.freeze([])
});

/** The candidate whose account the tests fix; nominated once in EL-Reg / CO-Reg-S, so its editor has question pages. */
export const CANDIDATE_FIX: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-fix',
  firstName: 'Fixable',
  lastName: 'Contestant Delta',
  nominations: Object.freeze([
    { externalId: 'test-e2e-base-nom-reg-s-ca-admin-contestants-fix', electionSymbol: '805' }
  ])
});

/** The candidate an identity-provider account edits; no nomination. */
export const CANDIDATE_IDP: ReservedCandidate = Object.freeze({
  externalId: 'test-e2e-base-ca-admin-contestants-idp',
  firstName: 'Banked',
  lastName: 'Contestant Echo',
  nominations: Object.freeze([])
});

/** Nominated in EL-Reg / CO-Reg-N under AL-A's nomination. */
export const ORGANIZATION: ReservedOrganization = Object.freeze({
  externalId: 'test-e2e-base-or-admin-contestants',
  name: 'Admin Contestants Party',
  shortName: 'ACP',
  nominations: Object.freeze([{ externalId: 'test-e2e-base-nom-reg-n-or-admin-contestants', electionSymbol: '806' }])
});

/** Every reserved candidate, in the dataset's order. */
export const RESERVED_CANDIDATES: ReadonlyArray<ReservedCandidate> = Object.freeze([
  CANDIDATE_A,
  CANDIDATE_B,
  CANDIDATE_C,
  CANDIDATE_FIX,
  CANDIDATE_IDP
]);

/** Every reserved nomination, candidates' first. */
export const RESERVED_NOMINATIONS: ReadonlyArray<ReservedNomination> = Object.freeze([
  ...RESERVED_CANDIDATES.flatMap((candidate) => candidate.nominations),
  ...ORGANIZATION.nominations
]);

/** The identifier the identity-provider account is matched on: a synthetic Finnish personal identity code. */
export const IDENTITY_MATCH_VALUE = '010190-123X';

/** How the Admin App shows {@link IDENTITY_MATCH_VALUE} under the default mask: the first seven characters, the mask, the last one. */
export const IDENTITY_MATCH_VALUE_MASKED = '010190-***X';

/** The provider keyword the identity-provider account carries, one `identity-callback` accepts. */
export const IDENTITY_PROVIDER = 'signicat-ftn';

/** The claim the identity-provider account is matched on, as `identity-callback` records it. */
export const IDENTITY_MATCH_PROP = 'sub';

/** The placeholder address `identity-callback` creates an identity-provider account with: the match value at the placeholder domain. */
export const IDENTITY_PLACEHOLDER_EMAIL = `${IDENTITY_MATCH_VALUE}@bank-auth.placeholder`;

/** The project `seed.sql` creates on every stack, which is not the suite's project. */
export const OTHER_PROJECT_ID = '00000000-0000-0000-0000-000000000001';
