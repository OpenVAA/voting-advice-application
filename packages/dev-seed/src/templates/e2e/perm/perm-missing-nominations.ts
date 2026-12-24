/**
 * perm-missing-nominations minimal-data template.
 *
 * Topology: 3 elections sharing 1 CG with 1 CO. 1 organisation, 1 candidate.
 * Nominations in el-1 and el-3 only — el-2 has ZERO nominations. The election picker lists el-2 disabled with its "No candidates yet" note and selects el-1 and el-3; a deep link naming el-2 bypasses the picker and reaches the missing-nominations modal's 'some' variant (el-2 = close).
 * With el-3's nominations unconfirmed, el-1 is the only election with nominations and the picker is skipped.
 *
 * el-1 alone has an English info text, which the results page shows below the election's name when no other selected election has nominations.
 *
 * Prefix discipline: `externalIdPrefix: 'e2e-perm-missnoms-'` (distinct from every other perm template).
 *
 * Settings: spreads MINIMAL_BASE_APP_SETTINGS verbatim (locale-count irrelevant to the picker and the modal).
 *
 * Helper config:
 *   - `elections: 3` produces el-1, el-2 and el-3, all linked to the single CG, so each is held in the voter's constituency.
 *   - `nominationsInElectionIndices: [0, 2]` writes nominations ONLY for el-1 and el-3; el-2 ends up with ZERO nominations. Two elections keep nominations so that the picker is shown rather than skipped.
 *   - `organizations: 1` truncates to a single party.
 *   - `candidates: 1` → single candidate, nominated in el-1 and el-3.
 *
 * The spec asserts on the `[EL1]`, `[EL2]` and `[EL3]` election-name markers (helper-generated names `[ELn] Election n`) and on the elections' external ids, not on candidate or question external ids. It also asserts el-1's info text.
 */

import { buildMinimal } from '../../_helpers/buildMinimal';
import type { Template } from '../../../template/types';

const P = 'e2e-perm-missnoms-';

const base = buildMinimal({
  externalIdPrefix: P,
  elections: 3,
  candidates: 1,
  organizations: 1,
  opinionQuestions: 1,
  infoQuestions: 0,
  // INTENTIONAL: el-2 has zero nominations; it is listed disabled on the picker and reaches the modal only through a deep link.
  nominationsInElectionIndices: [0, 2]
});

export const permMissingNominationsTemplate: Template = {
  ...base,
  // The helper writes no election info.
  elections: {
    ...base.elections,
    fixed: base.elections?.fixed?.map((election) =>
      election.external_id === 'el-1' ? { ...election, info: { en: 'About election 1.' } } : election
    )
  }
};

export default permMissingNominationsTemplate;
