/**
 * The load of an entity's nominations tree states the facts the nominations view and the nomination editor both rest on: whether the nominations may be edited, which elections admit the entity's type, and which of its nominations the editor manages.
 *
 * An admin acting as the entity, whom the parent's `actAs` names, may edit the nominations under every lock of the entity's own users.
 *
 * The load is driven directly with a fake event whose `parent` resolves the parent loads' data. The event is a recording Proxy, so the last case can say which of its members the load took.
 */

import { describe, expect, it } from 'vitest';
import { load } from './+layout';
import type { ElectionData } from '@openvaa/data';

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';

/** One election of each nomination shape, and a second-round election that admits candidates alone, ordered as listed. */
const ELECTION_DATA: Array<ElectionData> = (
  [
    { id: 'closed', name: 'Closed lists', constituencyGroupIds: ['regions'], nominationShape: 'organization_list' },
    {
      id: 'open',
      name: 'Lists and independents',
      constituencyGroupIds: ['nation'],
      nominationShape: 'organization_list_and_independents'
    },
    { id: 'candidates', name: 'Candidates alone', constituencyGroupIds: ['nation'], nominationShape: 'candidate_only' },
    { id: 'parties', name: 'Parties alone', constituencyGroupIds: ['nation'], nominationShape: 'organization_only' },
    {
      id: 'second-round',
      name: 'Second round',
      constituencyGroupIds: ['nation'],
      nominationShape: 'candidate_only',
      multipleRounds: true,
      round: 2
    }
  ] satisfies Array<ElectionData>
).map((election, order) => ({ ...election, order }));

const CONSTITUENCY_DATA = {
  groups: [
    { id: 'nation', constituencyIds: ['whole-country'] },
    { id: 'regions', constituencyIds: ['region-1', 'region-2'] }
  ],
  constituencies: [
    { id: 'whole-country', name: 'The whole country' },
    { id: 'region-1', name: 'Region 1' },
    { id: 'region-2', name: 'Region 2' }
  ].map((constituency, order) => ({ ...constituency, order }))
};

/** A nomination as far as the facts read one. */
type FakeNomination = { id: string; electionId: string; electionRound: number; writable: boolean };

/** The data of the parent loads of an ungated user whose entity was read, with the parts a case replaces. */
function parentDataOf({
  entityType = 'candidate',
  nominations = [],
  access = {},
  overrides = {}
}: {
  entityType?: 'candidate' | 'organization';
  nominations?: Array<FakeNomination>;
  access?: { contestantEditing?: 'open' | 'nominationsLocked' | 'locked' };
  overrides?: Record<string, unknown>;
} = {}): Record<string, unknown> {
  return {
    gate: null,
    entities: [{ type: entityType, id: ENTITY_ID, confirmed: true }],
    contestantUserData: { entity: { type: entityType, id: ENTITY_ID }, nominations },
    questionData: { categories: [], questions: [] },
    appSettingsData: { access },
    electionData: ELECTION_DATA,
    constituencyData: CONSTITUENCY_DATA,
    ...overrides
  };
}

/** An event whose `parent` resolves `parentData`, and the names of the members the load took from it. */
function eventOf(parentData: Record<string, unknown>) {
  const eventReads: Array<string> = [];
  const event = new Proxy(
    {
      params: { entityType: 'candidate', entityId: ENTITY_ID },
      parent: async () => parentData,
      url: new URL(`http://localhost/contestant/candidate/${ENTITY_ID}/nominations`)
    },
    {
      get(target, prop) {
        if (typeof prop === 'string') eventReads.push(prop);
        return Reflect.get(target, prop, target);
      }
    }
  );
  return { event: event as unknown as Parameters<typeof load>[0], eventReads };
}

/** The facts the load states for the parent data given. */
async function factsOf(parentData: Record<string, unknown>) {
  return (await load(eventOf(parentData).event)).nominationScope;
}

describe('contestant/(protected)/[entityType]/[entityId]/nominations/+layout.ts', () => {
  it('states no facts while a user-level gate is pending', async () => {
    expect(await factsOf({ gate: 'termsOfUse', user: {} })).toBeUndefined();
    expect(await factsOf(parentDataOf({ overrides: { gate: 'termsOfUse' } }))).toBeUndefined();
  });

  it("states no facts when the parent's data holds no entity or no list of its nominations", async () => {
    expect(await factsOf(parentDataOf({ overrides: { contestantUserData: undefined } }))).toBeUndefined();
    expect(
      await factsOf(
        parentDataOf({ overrides: { contestantUserData: { entity: { type: 'candidate', id: ENTITY_ID } } } })
      )
    ).toBeUndefined();
  });

  it.each(['appSettingsData', 'electionData', 'constituencyData'])(
    'states no facts when the root load could not read %s',
    async (member) => {
      expect(await factsOf(parentDataOf({ overrides: { [member]: new Error('the read failed') } }))).toBeUndefined();
    }
  );

  it('admits a candidate to every election but the one for parties alone, in the order of the elections', async () => {
    expect((await factsOf(parentDataOf({ entityType: 'candidate' })))?.admissibleElectionIds).toEqual([
      'closed',
      'open',
      'candidates',
      'second-round'
    ]);
  });

  it('admits a party to the two list elections and the one for parties alone', async () => {
    expect((await factsOf(parentDataOf({ entityType: 'organization' })))?.admissibleElectionIds).toEqual([
      'closed',
      'open',
      'parties'
    ]);
  });

  it('holds as writable the nominations the database marks writable', async () => {
    const nominations: Array<FakeNomination> = [
      { id: 'in-closed', electionId: 'closed', electionRound: 1, writable: true },
      { id: 'in-an-earlier-round', electionId: 'second-round', electionRound: 1, writable: false },
      { id: 'in-the-current-round', electionId: 'second-round', electionRound: 2, writable: true },
      { id: 'in-no-election', electionId: 'unknown', electionRound: 1, writable: false }
    ];

    expect((await factsOf(parentDataOf({ entityType: 'candidate', nominations })))?.writableNominationIds).toEqual([
      'in-closed',
      'in-the-current-round'
    ]);
    expect((await factsOf(parentDataOf()))?.writableNominationIds).toEqual([]);
  });

  it.each([
    { title: 'contestant editing is not stated', access: {}, editable: true },
    { title: 'contestant editing is open', access: { contestantEditing: 'open' as const }, editable: true },
    { title: 'nominations are locked', access: { contestantEditing: 'nominationsLocked' as const }, editable: false },
    { title: 'everything is locked', access: { contestantEditing: 'locked' as const }, editable: false }
  ])('says the nominations are editable: $editable when $title', async ({ access, editable }) => {
    expect((await factsOf(parentDataOf({ access })))?.editable).toBe(editable);
  });

  it.each([
    { title: 'nominations are locked', access: { contestantEditing: 'nominationsLocked' as const } },
    { title: 'everything is locked', access: { contestantEditing: 'locked' as const } }
  ])('says the nominations are editable for an admin acting as the entity when $title', async ({ access }) => {
    const actAs = { entityType: 'candidate', entityId: ENTITY_ID, contestantLock: access.contestantEditing };

    expect((await factsOf(parentDataOf({ access, overrides: { entities: [], actAs } })))?.editable).toBe(true);
  });

  it('takes parent from the event and nothing else', async () => {
    const { event, eventReads } = eventOf(parentDataOf());

    expect((await load(event)).nominationScope).toBeDefined();
    expect(eventReads).toEqual(['parent']);
  });
});
