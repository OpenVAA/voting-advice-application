import { describe, expect, it } from 'vitest';
import { OfficialListChangeSchema } from './officialList.schema';

/** Uuid-shaped, but of no version `z.uuid()` takes. */
const ID = '00000000-0000-0000-0000-00000000a001';

describe('OfficialListChangeSchema', () => {
  const nomination = {
    election_id: ID,
    constituency_id: ID,
    election_symbol: 'x'.repeat(51),
    parent: { kind: 'entity', entity_type: 'organization', entity_id: ID }
  };

  it('takes any uuid-shaped id, and a symbol of any length, which the database checks', () => {
    expect(OfficialListChangeSchema.safeParse({ action: 'add', entity_id: ID, nomination }).success).toBe(true);
  });

  it('refuses the round and the confirmation, which a list does not give', () => {
    for (const extra of [{ election_round: 1 }, { confirmed: true }])
      expect(
        OfficialListChangeSchema.safeParse({ action: 'add', entity_id: ID, nomination: { ...nomination, ...extra } })
          .success
      ).toBe(false);
  });
});
