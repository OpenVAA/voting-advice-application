import { DataNotFoundError, DataProvisionError, ENTITY_TYPE, Nomination, OBJECT_TYPE } from '../../../internal';
import type {
  CandidateNomination,
  DataAccessor,
  DataRoot,
  FactionNominationData,
  OrganizationNomination,
  WithOptional
} from '../../../internal';

/**
 * A nomination for a `Faction`. The nomination must part of an `OrganizationNomination`, i.e., a party list.
 * @param data - The data for the nomination. If it does not contain an explicit `entityId`, a generic `Alliance` `Entity` will be created.
 * @param root - The `DataRoot`.
 */
export class FactionNomination
  extends Nomination<typeof ENTITY_TYPE.Faction, typeof ENTITY_TYPE.Organization, FactionNominationData>
  implements DataAccessor<FactionNominationData, 'candidates'>
{
  readonly objectType = OBJECT_TYPE.FactionNomination;

  //////////////////////////////////////////////////////////////////////////////
  // Initialization
  //////////////////////////////////////////////////////////////////////////////

  /**
   * The constructor accepts the faction's `CandidateNomination`s either as nested `candidates` data, created during initialization, or as `candidateNominationIds` of nominations provided separately. At least one of the two must be non-empty.
   *
   * The constructor can also be called with nested `candidates` but without an explicit `entityId`, in which case a `Faction` entity with a deterministic, unique `id` will be generated. Data with `candidateNominationIds` alone must name the `entityId`.
   */
  constructor({ data, root }: { data: WithOptional<FactionNominationData, 'id'>; root: DataRoot }) {
    if (!data.candidates?.length && !data.candidateNominationIds?.length)
      throw new DataProvisionError(
        'A FactionNomination must have at least one candidate, provided either as nested `candidates` data or as `candidateNominationIds`.'
      );
    if (!data.parentNominationId || !data.parentNominationType)
      throw new DataProvisionError('A FactionNomination must have parentNominationType and parentNominationId');

    // Create the possible implied entity before calling super(), because entityId will be needed by it for id generation
    if (!data.entityId) {
      const { name, shortName } = data;
      const id = root.createId({ type: 'faction', data });
      root.provideEntityData([
        {
          type: ENTITY_TYPE.Faction,
          isGenerated: true,
          id,
          name,
          shortName
        }
      ]);
      data.entityId = id;
    }

    super({ data, root });

    // Create nested nominations
    if (this.data.candidates?.length) {
      const { candidateNominations } = this.root.provideNominationData(
        this.data.candidates.map((d) => ({
          ...d,
          ...this.getInheritableData(),
          entityType: ENTITY_TYPE.Candidate,
          parentNominationType: ENTITY_TYPE.Faction
        }))
      );
      this.data.candidateNominationIds = candidateNominations.map((n) => n.id);
    }
  }

  //////////////////////////////////////////////////////////////////////////////
  // Property and collection getters
  //////////////////////////////////////////////////////////////////////////////

  /**
   * The `CandidateNomination`s in the faction nomination.
   */
  get candidateNominations(): Array<CandidateNomination> {
    return this.data.candidateNominationIds?.map((id) => this.root.getCandidateNomination(id)) ?? [];
  }

  /**
   * A utility synonym for `parentNomination`. A `FactionNomination` always belongs to an `OrganizationNomination`.
   */
  get list(): OrganizationNomination {
    const nom = this.parentNomination;
    if (!nom) throw new DataNotFoundError('No parent nomination for FactionNomination');
    return nom;
  }
}
