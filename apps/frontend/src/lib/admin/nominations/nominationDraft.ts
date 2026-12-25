import { allowedParentTypes, ENTITY_TYPE } from '@openvaa/data';
import type { LocalizedString, NominationInput, NominationPanelElement } from '@openvaa/app-shared';
import type { EntityType, NominationShape } from '@openvaa/data';

/**
 * A nomination while an administrator fills it in: what can be chosen under each election's nomination shape, and how the choices become what `admin_save_nomination` takes. The database holds the same rules and decides.
 */

/** The value of the parent that a nomination asks for and keeps asking for. */
export const KEEP_PARENT = 'keep';

/** An election to be nominated in, the constituencies it is held in, the round it is at and whether it has several. */
export type NominationElection = {
  id: string;
  name: LocalizedString | null;
  shape: NominationShape;
  constituencies: Array<string>;
  round: number;
  multipleRounds: boolean;
};

/** An entity to be nominated under. `of`: the organization of a faction. */
export type NominationParent = {
  type: EntityType;
  id: string;
  name: LocalizedString | null;
  of?: LocalizedString | null;
};

/** What a nomination of one type of entity can be made of. Only elections that admit the type are among them. */
export type NominationChoices = {
  elections: Array<NominationElection>;
  constituencies: Record<string, LocalizedString | null>;
  parents: Array<NominationParent>;
};

/** What an entity's page is given of its nominations. `nominations` and `choices` are null when they could not be read. */
export type EntityNominationsData = {
  nominations: Array<NominationPanelElement> | null;
  choices: NominationChoices | null;
  /** Whether the caller may add, edit and remove nominations. */
  mayEdit: boolean;
  /** Whether the caller may confirm them. */
  mayConfirm: boolean;
};

/** The choices made so far. An empty text is no choice, and `parent` is a {@link parentValue} or {@link KEEP_PARENT}. */
export type NominationDraft = {
  election: string;
  constituency: string;
  round: string;
  parent: string;
  symbol: string;
  confirmed: boolean;
  /** Whether what the nomination is under is confirmed with it. */
  confirmParents: boolean;
};

/** A field of a draft that must be filled. */
export type NominationDraftField = 'election' | 'constituency' | 'round' | 'parent';

/** Whether text is a round: a whole number, 1 or more. */
export function isRound(text: string): boolean {
  return /^[1-9]\d{0,3}$/.test(text);
}

/** A parent as the value of a choice. */
export function parentValue({ type, id }: { type: EntityType; id: string }): string {
  return `${type}:${id}`;
}

/**
 * The draft a form starts with.
 * @param nomination - The stored nomination; none for a new one.
 */
export function draftOf(nomination?: NominationPanelElement): NominationDraft {
  if (!nomination)
    return {
      election: '',
      constituency: '',
      round: '',
      parent: '',
      symbol: '',
      confirmed: false,
      confirmParents: false
    };
  const { parent } = nomination;
  return {
    election: nomination.election_id,
    constituency: nomination.constituency_id,
    round: String(nomination.election_round ?? 1),
    parent: parent
      ? parentValue({ type: parent.entity_type, id: parent.entity_id })
      : nomination.parent_status === 'requested'
        ? KEEP_PARENT
        : '',
    symbol: nomination.election_symbol ?? '',
    confirmed: nomination.confirmed,
    confirmParents: false
  };
}

/**
 * The types of parent an administrator chooses among, and whether one must be chosen. A candidate can also be nominated under a faction of an organization. A faction's parent is the organization it belongs to, which nobody chooses.
 * @param shape - The election's nomination shape.
 * @param type - The nominated entity's type.
 */
export function parentRule(
  shape: NominationShape | undefined,
  type: EntityType
): { types: ReadonlyArray<EntityType>; required: boolean } {
  if (!shape || type === ENTITY_TYPE.Faction) return { types: [], required: false };
  return allowedParentTypes(shape, type, { factions: true });
}

/**
 * Whether a draft can be confirmed only along with what it is under: it is confirmed under something, a faction under its organization always, and that is not known to be confirmed.
 * @param draft - The draft.
 * @param type - The nominated entity's type.
 * @param stored - The stored nomination, whose parent is known where the draft leaves it.
 */
export function mayNeedParentConfirmed(
  draft: NominationDraft,
  type: EntityType,
  stored?: NominationPanelElement
): boolean {
  if (!draft.confirmed || draft.parent === KEEP_PARENT) return false;
  if (!draft.parent && type !== ENTITY_TYPE.Faction) return false;
  if (!stored?.parent_confirmed) return true;
  const before = draftOf(stored);
  return (['election', 'constituency', 'round', 'parent'] as const).some((field) => draft[field] !== before[field]);
}

/** The election a draft names. */
export function electionOf(draft: NominationDraft, { elections }: NominationChoices): NominationElection | undefined {
  return elections.find(({ id }) => id === draft.election);
}

/**
 * The draft after its election was chosen: the round is the election's current one, a constituency or a parent that the election does not have is dropped, and the only constituency there is chosen.
 */
export function withElection(
  draft: NominationDraft,
  election: string,
  choices: NominationChoices,
  type: EntityType
): NominationDraft {
  const next = { ...draft, election };
  const chosen = electionOf(next, choices);
  const constituencies = chosen?.constituencies ?? [];
  const { types } = parentRule(chosen?.shape, type);
  return {
    ...next,
    round: chosen ? String(chosen.round) : '',
    constituency: constituencies.includes(draft.constituency)
      ? draft.constituency
      : constituencies.length === 1
        ? constituencies[0]
        : '',
    parent: types.some((parentType) => draft.parent === KEEP_PARENT || draft.parent.startsWith(`${parentType}:`))
      ? draft.parent
      : ''
  };
}

/** The fields of a draft that must still be filled. */
export function missingFields(
  draft: NominationDraft,
  choices: NominationChoices,
  type: EntityType
): Array<NominationDraftField> {
  const election = electionOf(draft, choices);
  if (!election) return ['election'];
  const missing = new Array<NominationDraftField>();
  if (!election.constituencies.includes(draft.constituency)) missing.push('constituency');
  if (!isRound(draft.round)) missing.push('round');
  if (parentRule(election.shape, type).required && !draft.parent) missing.push('parent');
  return missing;
}

/**
 * A draft as it is sent.
 * @param draft - The draft, with nothing missing.
 * @param mayConfirm - Whether the caller may confirm nominations. Without it, whether the nomination is confirmed is left out.
 */
export function nominationInput(draft: NominationDraft, mayConfirm: boolean): NominationInput {
  const [entityType, entityId] = draft.parent.split(':');
  const confirmed = draft.confirmed && draft.parent !== KEEP_PARENT;
  return {
    election_id: draft.election,
    constituency_id: draft.constituency,
    election_round: Number(draft.round),
    election_symbol: draft.symbol.trim() || null,
    parent:
      draft.parent === KEEP_PARENT
        ? { kind: 'keep' }
        : entityId
          ? { kind: 'entity', entity_type: entityType as EntityType, entity_id: entityId }
          : { kind: 'none' },
    ...(mayConfirm && { confirmed, ...(confirmed && draft.confirmParents && { confirm_parents: true }) })
  };
}
