import { describe, expect, it } from 'vitest';
import {
  AdminCandidateRowSchema,
  AdminEntityUpdateReplySchema,
  AdminInvitationReplySchema,
  AdminOrganizationRowSchema,
  CONTESTANT_ADMIN_REFUSALS,
  CONTESTANT_ADMIN_RESULT_SCHEMAS,
  ContestantAccountSummarySchema,
  ContestantAdminEnvelopeSchema,
  ContestantListPageSchema
} from './contestantAdminResult.schema';

/**
 * An operation's answer validated as the admin writer validates it: the envelope, then the operation's result.
 * @param operation - The operation the answer is for.
 * @returns A schema-like `safeParse` over the whole answer.
 */
function contestantAdminAnswerSchema(operation: keyof typeof CONTESTANT_ADMIN_RESULT_SCHEMAS) {
  return {
    safeParse(raw: unknown): { success: boolean; data?: unknown; error?: { issues: Array<unknown> } } {
      const envelope = ContestantAdminEnvelopeSchema.safeParse(raw);
      if (!envelope.success) return { success: false, error: envelope.error };
      if (!envelope.data.ok) return { success: true, data: envelope.data };
      const result = CONTESTANT_ADMIN_RESULT_SCHEMAS[operation].safeParse(envelope.data.result);
      return result.success
        ? { success: true, data: { ok: true, result: result.data } }
        : { success: false, error: result.error };
    }
  };
}

const LIST_PAGE = {
  total: 1,
  rows: [
    {
      id: 'c1',
      first_name: 'Anna',
      last_name: 'Aalto',
      name: null,
      short_name: null,
      confirmed: true,
      external_id: 'candidate-1',
      updated_at: '2026-12-01T10:00:00.123456+00:00',
      account_state: 'email',
      account_count: 2,
      accounts: [
        { user_id: 'u1', email: 'anna@example.test', masked_identifier: null },
        { user_id: 'u2', email: null, masked_identifier: '010190-***A' }
      ],
      nominations: [
        {
          election_id: 'e1',
          election_symbol: '12',
          parent_name: { en: 'Party' },
          constituency_name: null,
          confirmed: false
        }
      ]
    }
  ],
  elections: [{ id: 'e1', name: { en: 'Election' }, sort_order: null }],
  constituencies: [{ id: 'k1', name: { en: 'North' }, election_ids: ['e1'] }],
  organizations: [{ id: 'o1', name: { en: 'Party' } }]
};

const ACCOUNT_SUMMARY = {
  accounts: [
    {
      user_id: 'u1',
      email: 'anna@example.test',
      email_confirmed: true,
      password_set: false,
      sign_in_method: 'email',
      last_sign_in_at: null,
      preferred_locale: 'fi',
      masked_identifier: null,
      privileged: false
    }
  ],
  invitations: [
    { id: 'i1', kind: 'code', email: null, state: 'open', created_at: '2026-12-01T10:00:00Z', expires_at: null },
    {
      id: 'i2',
      kind: 'email',
      email: 'invited@example.test',
      state: 'suspended',
      created_at: '2026-12-01T09:00:00Z',
      expires_at: null
    }
  ],
  history: [
    {
      action: 'entity.update',
      fields: ['first_name'],
      details: {},
      created_at: '2026-12-01T10:00:00Z',
      actor_email: null
    }
  ]
};

describe('contestantAdminAnswerSchema', () => {
  it('accepts a list page and keeps every value', () => {
    const answer = { ok: true, result: LIST_PAGE };
    const parsed = contestantAdminAnswerSchema('list').safeParse(answer);
    expect(parsed.success === false ? parsed.error?.issues : parsed.success).toBe(true);
    expect(parsed.data).toEqual(answer);
  });

  it('accepts the ids of a search, none among them, and refuses anything beside them', () => {
    const schema = contestantAdminAnswerSchema('matches');
    expect(schema.safeParse({ ok: true, result: { ids: ['c1', 'c2'] } }).success).toBe(true);
    expect(schema.safeParse({ ok: true, result: { ids: [] } }).success).toBe(true);
    expect(schema.safeParse({ ok: true, result: { ids: [1] } }).success).toBe(false);
    expect(schema.safeParse({ ok: true, result: { ids: [], total: 0 } }).success).toBe(false);
  });

  it('accepts an account summary, a reveal, an address change and both link answers', () => {
    expect(contestantAdminAnswerSchema('account').safeParse({ ok: true, result: ACCOUNT_SUMMARY }).success).toBe(true);
    expect(
      contestantAdminAnswerSchema('reveal').safeParse({ ok: true, result: { value: null, personal_identifiers: {} } })
        .success
    ).toBe(true);
    expect(
      contestantAdminAnswerSchema('change-address').safeParse({
        ok: true,
        result: { email: 'new@example.test', notice_failed: true, audit_failed: false }
      }).success
    ).toBe(true);
    expect(contestantAdminAnswerSchema('send-link').safeParse({ ok: true, result: { mail: 'recovery' } }).success).toBe(
      true
    );
    expect(
      contestantAdminAnswerSchema('copy-link').safeParse({
        ok: true,
        result: { mail: 'sign-in', link: 'https://example.test/auth/confirm?token_hash=x' }
      }).success
    ).toBe(true);
  });

  it.each(CONTESTANT_ADMIN_REFUSALS)('accepts the refusal %s from any operation', (reason) => {
    expect(contestantAdminAnswerSchema('list').safeParse({ ok: false, refused: reason }).success).toBe(true);
    expect(contestantAdminAnswerSchema('copy-link').safeParse({ ok: false, refused: reason }).success).toBe(true);
  });

  it('refuses an unknown refusal, a fixed error body and another operation’s result', () => {
    expect(contestantAdminAnswerSchema('list').safeParse({ ok: false, refused: 'busy' }).success).toBe(false);
    expect(contestantAdminAnswerSchema('list').safeParse({ error: 'internal' }).success).toBe(false);
    expect(contestantAdminAnswerSchema('copy-link').safeParse({ ok: true, result: { mail: 'recovery' } }).success).toBe(
      false
    );
  });

  it('refuses an unknown key at each level of a list page', () => {
    const extraTop = { ...LIST_PAGE, pageSize: 50 };
    const extraRow = { ...LIST_PAGE, rows: [{ ...LIST_PAGE.rows[0], password: 'x' }] };
    const extraAccount = {
      ...LIST_PAGE,
      rows: [{ ...LIST_PAGE.rows[0], accounts: [{ ...LIST_PAGE.rows[0].accounts[0], token: 'x' }] }]
    };
    for (const result of [extraTop, extraRow, extraAccount])
      expect(contestantAdminAnswerSchema('list').safeParse({ ok: true, result }).success).toBe(false);
  });

  it('refuses an account state outside the four', () => {
    const result = { ...LIST_PAGE, rows: [{ ...LIST_PAGE.rows[0], account_state: 'admin' }] };
    expect(ContestantListPageSchema.safeParse(result).success).toBe(false);
  });

  it('refuses a history entry without fields and an account with an unknown sign-in method', () => {
    const noFields = { ...ACCOUNT_SUMMARY, history: [{ action: 'x', created_at: 'y', actor_email: null }] };
    const unknownMethod = {
      ...ACCOUNT_SUMMARY,
      accounts: [{ ...ACCOUNT_SUMMARY.accounts[0], sign_in_method: 'password' }]
    };
    expect(ContestantAccountSummarySchema.safeParse(noFields).success).toBe(false);
    expect(ContestantAccountSummarySchema.safeParse(unknownMethod).success).toBe(false);
  });
});

describe('the admin RPC replies and entity rows', () => {
  it('reads the update reply with the columns set, and refuses one without a version or with another key', () => {
    const version = '2026-12-01T10:00:00.1+00:00';
    expect(
      AdminEntityUpdateReplySchema.safeParse({ updated_at: version, image: { path: 'p/a.png' }, confirmed: true })
        .success
    ).toBe(true);
    expect(
      AdminEntityUpdateReplySchema.safeParse({ updated_at: version, name: { en: 'Party' }, short_name: null }).success
    ).toBe(true);
    expect(AdminEntityUpdateReplySchema.safeParse({ updated_at: '' }).success).toBe(false);
    expect(AdminEntityUpdateReplySchema.safeParse({ confirmed: true }).success).toBe(false);
    expect(AdminEntityUpdateReplySchema.safeParse({ updated_at: version, changed: ['image'] }).success).toBe(false);
  });

  it('reads an invitation reply with and without a code', () => {
    expect(AdminInvitationReplySchema.safeParse({ invitation_id: 'i1', code: null }).success).toBe(true);
    expect(AdminInvitationReplySchema.safeParse({ invitation_id: 'i1', code: 'K7QP-3M9R' }).success).toBe(true);
    expect(AdminInvitationReplySchema.safeParse({ invitation_id: 'i1' }).success).toBe(false);
  });

  it('reads a candidate row and an organization row, and refuses a candidate without a last name', () => {
    const base = {
      id: 'x',
      short_name: null,
      image: { path: 'p/candidates/x/y.png' },
      confirmed: false,
      external_id: 'ext-1',
      updated_at: '2026-12-01T10:00:00.123456+00:00'
    };
    expect(AdminCandidateRowSchema.safeParse({ ...base, first_name: 'A', last_name: 'B' }).success).toBe(true);
    expect(AdminOrganizationRowSchema.safeParse({ ...base, name: { en: 'Party' } }).success).toBe(true);
    expect(AdminCandidateRowSchema.safeParse({ ...base, first_name: 'A' }).success).toBe(false);
  });
});
