import { NOMINATION_SHAPE } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import {
  draftOf,
  KEEP_PARENT,
  mayNeedParentConfirmed,
  missingFields,
  nominationInput,
  parentRule,
  withElection
} from './nominationDraft';
import type { NominationPanelElement } from '@openvaa/app-shared';
import type { NominationChoices } from './nominationDraft';

const CHOICES: NominationChoices = {
  elections: [
    {
      id: 'lists',
      name: null,
      shape: NOMINATION_SHAPE.OrganizationList,
      constituencies: ['north', 'south'],
      round: 1,
      multipleRounds: false
    },
    {
      id: 'people',
      name: null,
      shape: NOMINATION_SHAPE.CandidateOnly,
      constituencies: ['whole'],
      round: 2,
      multipleRounds: true
    }
  ],
  constituencies: {},
  parents: []
};

const STORED = {
  id: 'n1',
  election_id: 'lists',
  constituency_id: 'north',
  election_round: 1,
  election_symbol: '7',
  confirmed: true,
  parent: { entity_type: 'organization', entity_id: 'party' },
  parent_status: 'linked'
} as unknown as NominationPanelElement;

describe('parentRule', () => {
  it('asks for a party where the shape requires one, and for none where candidates stand alone', () => {
    expect(parentRule(NOMINATION_SHAPE.OrganizationList, 'candidate')).toMatchObject({ required: true });
    expect(parentRule(NOMINATION_SHAPE.OrganizationList, 'candidate').types).toContain('organization');
    expect(parentRule(NOMINATION_SHAPE.CandidateOnly, 'candidate').types).toEqual([]);
  });

  it('lets nobody choose the party of a faction', () => {
    for (const shape of Object.values(NOMINATION_SHAPE)) expect(parentRule(shape, 'faction').types).toEqual([]);
  });
});

describe('withElection', () => {
  it('drops the constituency and the parent the election does not have, and chooses its only constituency', () => {
    const draft = draftOf(STORED);
    expect(withElection(draft, 'people', CHOICES, 'candidate')).toEqual({
      ...draft,
      election: 'people',
      constituency: 'whole',
      round: '2',
      parent: ''
    });
    expect(withElection(draft, 'lists', CHOICES, 'candidate')).toEqual(draft);
    expect(withElection(draft, '', CHOICES, 'candidate')).toMatchObject({ constituency: '', parent: '' });
  });
});

describe('missingFields', () => {
  it('names each field to fill, the election alone while there is none', () => {
    expect(missingFields(draftOf(), CHOICES, 'candidate')).toEqual(['election']);
    expect(missingFields({ ...draftOf(), election: 'lists', round: '1' }, CHOICES, 'candidate')).toEqual([
      'constituency',
      'parent'
    ]);
    expect(missingFields(draftOf(STORED), CHOICES, 'candidate')).toEqual([]);
    for (const round of ['', '0', '1.5', 'x'])
      expect(missingFields({ ...draftOf(STORED), round }, CHOICES, 'candidate')).toEqual(['round']);
  });
});

describe('mayNeedParentConfirmed', () => {
  const UNDER_CONFIRMED = { ...STORED, parent_confirmed: true };

  it('is false for a nomination that is not confirmed, or is under nothing', () => {
    expect(mayNeedParentConfirmed({ ...draftOf(STORED), confirmed: false }, 'candidate', STORED)).toBe(false);
    expect(mayNeedParentConfirmed({ ...draftOf(STORED), parent: '' }, 'candidate')).toBe(false);
    expect(mayNeedParentConfirmed({ ...draftOf(STORED), parent: KEEP_PARENT }, 'candidate')).toBe(false);
  });

  it('is true for a faction, which is always under a party', () => {
    expect(mayNeedParentConfirmed({ ...draftOf(STORED), parent: '' }, 'faction')).toBe(true);
  });

  it('is false while the draft leaves a nomination under its confirmed parent, and true once it is moved', () => {
    const draft = draftOf(UNDER_CONFIRMED);
    expect(mayNeedParentConfirmed({ ...draft, symbol: '8' }, 'candidate', UNDER_CONFIRMED)).toBe(false);
    for (const moved of [{ parent: 'organization:other' }, { constituency: 'south' }, { round: '2' }])
      expect(mayNeedParentConfirmed({ ...draft, ...moved }, 'candidate', UNDER_CONFIRMED)).toBe(true);
  });

  it('is true under a parent that is not confirmed', () => {
    expect(mayNeedParentConfirmed(draftOf(STORED), 'candidate', { ...STORED, parent_confirmed: false })).toBe(true);
  });
});

describe('nominationInput', () => {
  it('confirms the parents only along with the nomination', () => {
    const draft = { ...draftOf(STORED), confirmParents: true };
    expect(nominationInput(draft, true)).toMatchObject({ confirmed: true, confirm_parents: true });
    expect(nominationInput({ ...draft, confirmed: false }, true)).not.toHaveProperty('confirm_parents');
    expect(nominationInput(draft, false)).not.toHaveProperty('confirm_parents');
  });

  it('sends the stored nomination as it is', () => {
    expect(nominationInput(draftOf(STORED), true)).toEqual({
      election_id: 'lists',
      constituency_id: 'north',
      election_round: 1,
      election_symbol: '7',
      parent: { kind: 'entity', entity_type: 'organization', entity_id: 'party' },
      confirmed: true
    });
  });

  it('keeps a requested parent, and never confirms with it', () => {
    const requested = { ...STORED, parent: null, parent_status: 'requested' } as NominationPanelElement;
    const draft = draftOf(requested);
    expect(draft.parent).toBe(KEEP_PARENT);
    expect(nominationInput(draft, true)).toMatchObject({ parent: { kind: 'keep' }, confirmed: false });
  });

  it('says nothing of the confirmation for a caller who may not confirm', () => {
    expect(nominationInput({ ...draftOf(STORED), parent: '', symbol: ' ' }, false)).toEqual({
      election_id: 'lists',
      constituency_id: 'north',
      election_round: 1,
      election_symbol: null,
      parent: { kind: 'none' }
    });
  });
});
