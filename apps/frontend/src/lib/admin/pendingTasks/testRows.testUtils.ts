import type { QueueRow } from '@openvaa/app-shared';

const ELECTION = { id: 'e1', name: { en: 'Election' } };
const CONSTITUENCY = { id: 'c1', name: { en: 'Helsinki' } };

/** A version string with microseconds, as PostgREST delivers one. */
export const V1 = '2026-12-04T10:00:00.123456+00:00';
/** A second version string. */
export const V2 = '2026-12-04T11:00:00.654321+00:00';

type GroupRow = Extract<QueueRow, { kind: 'requested-party' }>;
type PlaceholderRow = Extract<QueueRow, { kind: 'placeholder' }>;
type UnconfirmedRow = Extract<QueueRow, { kind: 'unconfirmed' }>;
type NameChangeRow = Extract<QueueRow, { kind: 'name-change' }>;

/** A requested-party group of two candidates, which accept would create. */
export function groupRow(id: string, overrides: Partial<GroupRow> = {}): GroupRow {
  return {
    kind: 'requested-party',
    id,
    sort_at: V1,
    election: ELECTION,
    requested_name: 'Uusi Puolue',
    name_key: 'uusi puolue',
    parent_required: false,
    accept_effect: { type: 'create' },
    members: [
      {
        nomination_id: `${id}-n1`,
        version: V1,
        entity_type: 'candidate',
        entity_id: 'c-1',
        contestant_name: 'Anna A',
        constituency: CONSTITUENCY
      },
      {
        nomination_id: `${id}-n2`,
        version: V2,
        entity_type: 'candidate',
        entity_id: 'c-2',
        contestant_name: 'Bertil B',
        constituency: CONSTITUENCY
      }
    ],
    ...overrides
  };
}

/** An unconfirmed party with two nominations under it. */
export function placeholderRow(id: string, parentRequired = false): PlaceholderRow {
  return {
    kind: 'placeholder',
    id,
    sort_at: V1,
    nomination_id: id,
    version: V1,
    entity_type: 'organization',
    entity_id: 'o-1',
    election: ELECTION,
    constituency: CONSTITUENCY,
    name: { en: 'Placeholder Party' },
    children_count: 2,
    parent_required: parentRequired,
    created_at: V1
  };
}

/** An unconfirmed nomination of a confirmed candidate. */
export function unconfirmedRow(id: string): UnconfirmedRow {
  return {
    kind: 'unconfirmed',
    id,
    sort_at: V1,
    nomination_id: id,
    version: V2,
    entity_type: 'candidate',
    entity_id: 'c-3',
    election: ELECTION,
    constituency: CONSTITUENCY,
    contestant_name: 'Carl C',
    entity_confirmed: true,
    election_symbol: null
  };
}

/** A candidate's name-change request. */
export function nameChangeRow(id: string): NameChangeRow {
  return {
    kind: 'name-change',
    id,
    sort_at: V1,
    request_id: id,
    request_version: V1,
    entity_type: 'candidate',
    entity_id: 'c-4',
    entity_version: V2,
    current: { first_name: 'Old', last_name: 'Name' },
    requested: { first_name: 'New', last_name: 'Name' }
  };
}
