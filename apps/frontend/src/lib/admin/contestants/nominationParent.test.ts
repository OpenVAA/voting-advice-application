import { describe, expect, test } from 'vitest';
import { parentName } from './nominationParent';
import type { NominationPanelElement } from '@openvaa/app-shared';

function nomination(overrides: Partial<NominationPanelElement>): NominationPanelElement {
  return {
    id: 'n-1',
    election_id: 'e-1',
    election_name: { en: 'Parliament' },
    constituency_id: 'c-1',
    constituency_name: { en: 'Helsinki' },
    election_round: null,
    election_symbol: null,
    confirmed: false,
    custom_data: null,
    updated_at: '2026-12-05T10:00:00.123456+00:00',
    writable: true,
    parent: null,
    parent_status: 'none',
    parent_nomination_id: null,
    parent_confirmed: null,
    parent_required: false,
    listed_under: 0,
    confirmed_under: 0,
    ...overrides
  };
}

describe('parentName', () => {
  test('a linked parent is named in the locale', () => {
    const linked = nomination({
      parent: {
        entity_type: 'organization',
        entity_id: 'o-1',
        name: { en: 'Green Party', fi: 'Vihreät' },
        short_name: null
      },
      parent_status: 'linked'
    });
    expect(parentName(linked, 'fi')).toBe('Vihreät');
  });

  test('a requested parent is named by the name the contestant asked for', () => {
    const requested = nomination({
      parent_status: 'requested',
      custom_data: { requestedParentOrganization: 'New Party' }
    });
    expect(parentName(requested, 'en')).toBe('New Party');
  });

  test('a requested parent without a usable asked-for name, and a nomination without a parent, give an empty text', () => {
    expect(parentName(nomination({ parent_status: 'requested', custom_data: ['New Party'] }), 'en')).toBe('');
    expect(
      parentName(nomination({ parent_status: 'requested', custom_data: { requestedParentOrganization: 3 } }), 'en')
    ).toBe('');
    expect(parentName(nomination({ custom_data: { requestedParentOrganization: 'New Party' } }), 'en')).toBe('');
  });
});
