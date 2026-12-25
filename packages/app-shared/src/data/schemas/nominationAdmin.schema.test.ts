import { describe, expect, test } from 'vitest';
import { InvitationCodesReplySchema, NominationInputSchema } from './nominationAdmin.schema';

const ID = '00000000-0000-4000-8000-00000000a001';

describe('NominationInputSchema', () => {
  const nomination = { election_id: ID, constituency_id: ID, election_symbol: null, parent: { kind: 'none' } };

  test('takes no parent, the one there is, or an entity', () => {
    for (const parent of [
      { kind: 'none' },
      { kind: 'keep' },
      { kind: 'entity', entity_type: 'organization', entity_id: ID }
    ])
      expect(NominationInputSchema.safeParse({ ...nomination, parent }).success).toBe(true);
  });

  test('refuses an unknown key, an unknown parent and a symbol that is too long', () => {
    for (const change of [{ extra: 1 }, { parent: { kind: 'entity' } }, { election_symbol: 'x'.repeat(51) }])
      expect(NominationInputSchema.safeParse({ ...nomination, ...change }).success).toBe(false);
  });
});

describe('InvitationCodesReplySchema', () => {
  test('gives a code to a created invitation alone', () => {
    const created = { id: ID, outcome: 'created', invitation_id: ID, code: 'A' };
    const leftOut = { id: ID, outcome: 'account', invitation_id: null, code: null };
    expect(InvitationCodesReplySchema.safeParse([created, leftOut]).success).toBe(true);
    expect(InvitationCodesReplySchema.safeParse([{ ...created, code: null }]).success).toBe(false);
    expect(InvitationCodesReplySchema.safeParse([{ ...leftOut, code: 'A' }]).success).toBe(false);
  });
});
