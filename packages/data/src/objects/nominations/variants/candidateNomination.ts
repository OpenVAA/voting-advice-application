import { ENTITY_TYPE, Nomination, OBJECT_TYPE } from '../../../internal';
import type {
  CandidateNominationData,
  DataAccessor,
  FactionNomination,
  OrganizationNomination
} from '../../../internal';

/**
 * A nomination for a `Candidate`. The nomination may be part of an `OrganizationNomination`, i.e., a party list, or a `FactionNomination`.
 * NB. The same `Candidate` may be nominated multiple times in the same `Election`-`Constituency` pair if it has different parent nominations.
 */
export class CandidateNomination
  extends Nomination<
    typeof ENTITY_TYPE.Candidate,
    typeof ENTITY_TYPE.Faction | typeof ENTITY_TYPE.Organization,
    CandidateNominationData
  >
  implements DataAccessor<CandidateNominationData>
{
  readonly objectType = OBJECT_TYPE.CandidateNomination;

  /**
   * A utility synonym for `parentNomination` in the case when the `Candidate` is nominated on a `Faction`.
   */
  get factionList(): FactionNomination | null {
    return this.data.parentNominationType === ENTITY_TYPE.Faction ? (this.parentNomination as FactionNomination) : null;
  }

  /**
   * The `OrganizationNomination`, i.e. the party list, this nomination sits on, either directly or via a `FactionNomination`.
   */
  get organizationNomination(): OrganizationNomination | null {
    return this.list ?? this.factionList?.list ?? null;
  }

  /**
   * A utility synonym for `parentNomination` in the case when the `Candidate` is nominated on an `Organization`.
   */
  get list(): OrganizationNomination | null {
    return this.data.parentNominationType === ENTITY_TYPE.Organization
      ? (this.parentNomination as OrganizationNomination)
      : null;
  }
}
