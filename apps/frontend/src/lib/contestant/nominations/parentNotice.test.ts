import { describe, expect, it } from 'vitest';
import { parentNoticeSentence } from './parentNotice';
import type { ParentNotice } from './parentNotice';

const PARTY_ID = '22222222-2222-4222-8222-222222222222';

/** A decided parent notice of `nomination-1`. */
function notice(
  status: ParentNotice['status'],
  details: ParentNotice['details'],
  overrides: Partial<ParentNotice> = {}
): ParentNotice {
  return {
    kind: 'parent',
    id: 'notice-1',
    reason: null,
    decided_at: '2026-12-01T10:00:00+00:00',
    status,
    nomination_id: 'nomination-1',
    details,
    ...overrides
  };
}

const PARENT = { entityType: 'organization' as const, entityId: PARTY_ID, name: 'Linked Party', shortName: 'LP' };

describe('parentNoticeSentence', () => {
  it.each(['candidate', 'organization'] as const)('names the party a request was linked to, for a %s', (type) => {
    const sentence = parentNoticeSentence(
      notice('approved', {
        requested: 'Typed Party',
        parent_entity_type: 'organization',
        parent_entity_id: PARTY_ID
      }),
      { parent: PARENT },
      type
    );
    expect(sentence).toEqual({
      key: `contestantApp.nominations.parentNotice.linked.${type}`,
      values: { party: 'Linked Party' }
    });
  });

  it('names the party a request was added as', () => {
    const sentence = parentNoticeSentence(
      notice('approved', {
        requested: 'Typed Party',
        created: true,
        parent_entity_type: 'organization',
        parent_entity_id: PARTY_ID
      }),
      { parent: PARENT },
      'candidate'
    );
    expect(sentence).toEqual({
      key: 'contestantApp.nominations.parentNotice.created.candidate',
      values: { party: 'Linked Party' }
    });
  });

  it('names the party by its short name when it has no name', () => {
    const sentence = parentNoticeSentence(
      notice('approved', {
        requested: 'Typed Party',
        parent_entity_type: 'organization',
        parent_entity_id: PARTY_ID
      }),
      { parent: { ...PARENT, name: '' } },
      'candidate'
    );
    expect(sentence.values).toEqual({ party: 'LP' });
  });

  it.each([
    ['the nomination stands under another party', { parent: { ...PARENT, entityId: 'another' } }],
    ['the nomination stands under nothing', { parent: undefined }]
  ])('says the request was accepted, naming what was asked, where %s', (_, nomination) => {
    const sentence = parentNoticeSentence(
      notice('approved', {
        requested: 'Typed Party',
        parent_entity_type: 'organization',
        parent_entity_id: PARTY_ID
      }),
      nomination,
      'organization'
    );
    expect(sentence).toEqual({
      key: 'contestantApp.nominations.parentNotice.accepted.organization',
      values: { requested: 'Typed Party' }
    });
  });

  it('names what was asked for in a rejection', () => {
    const sentence = parentNoticeSentence(notice('rejected', { requested: 'Typed Party' }), {}, 'candidate');
    expect(sentence).toEqual({
      key: 'contestantApp.nominations.parentNotice.rejected.candidate',
      values: { requested: 'Typed Party' }
    });
  });

  it('says a removed party leaves the nomination under nothing', () => {
    const sentence = parentNoticeSentence(
      notice('removed', { requested: null, parent_entity_type: 'organization', parent_entity_id: PARTY_ID }),
      {},
      'candidate'
    );
    expect(sentence).toEqual({ key: 'contestantApp.nominations.parentNotice.removed.candidate', values: {} });
  });
});
