import { describe, expect, it } from 'vitest';
import { CONTESTANT_ADMIN_RESULT_SCHEMAS } from './contestantAdminResult.schema';
import {
  EntityNoticesSchema,
  NameChangeRequestReplySchema,
  NOMINATION_ACTION_OUTCOMES,
  NominationActionSchema,
  NominationActionsReplySchema,
  NominationPanelSchema,
  NotifyReplySchema,
  ParentEntityListSchema,
  PendingTasksPageSchema,
  QUEUE_KINDS
} from './nominationReview.schema';

const VERSION = '2026-12-01T10:00:00.123456+00:00';
const ELECTION = { id: 'e1', name: { en: 'Election' } };
const CONSTITUENCY = { id: 'k1', name: { en: 'North' } };

/** A member of a requested-party group. */
function member(n: number) {
  return {
    nomination_id: `n${n}`,
    version: VERSION,
    entity_type: 'candidate',
    entity_id: `c${n}`,
    contestant_name: `Anna ${n}`,
    constituency: CONSTITUENCY
  };
}

/** A requested-party group of three members with the given accept effect. */
function group(acceptEffect: Record<string, unknown>) {
  return {
    kind: 'requested-party',
    id: 'group:e1:0cc175b9c0f1b6a831c399e269772661',
    sort_at: VERSION,
    election: ELECTION,
    requested_name: 'Green Party',
    name_key: 'green party',
    parent_required: false,
    accept_effect: acceptEffect,
    members: [member(1), member(2), member(3)]
  };
}

const PROVISIONAL = {
  kind: 'provisional',
  id: 'n9',
  sort_at: VERSION,
  nomination_id: 'n9',
  version: VERSION,
  entity_type: 'organization',
  entity_id: 'o9',
  name: { en: 'New party' },
  entity_confirmed: false,
  election: ELECTION,
  constituency: CONSTITUENCY,
  children_count: 2,
  parent_required: true,
  created_at: VERSION
};

const UNCONFIRMED = {
  kind: 'unconfirmed',
  id: 'n7',
  sort_at: VERSION,
  nomination_id: 'n7',
  version: VERSION,
  entity_type: 'candidate',
  entity_id: 'c7',
  contestant_name: 'Bea Berg',
  entity_confirmed: true,
  election: ELECTION,
  constituency: CONSTITUENCY,
  election_symbol: null
};

const NAME_CHANGE = {
  kind: 'name-change',
  id: 'r1',
  sort_at: VERSION,
  request_id: 'r1',
  request_version: VERSION,
  entity_type: 'organization',
  entity_id: 'o1',
  entity_version: VERSION,
  current: { name: { en: 'Old' } },
  requested: { name: { en: 'New' }, short_name: { en: 'N' } }
};

/** A queue page holding the given rows. */
function page(rows: Array<unknown>) {
  return {
    rows,
    total: rows.length,
    may_resolve_nominations: true,
    may_resolve_names: true,
    default_locale: 'en',
    elections: [ELECTION]
  };
}

describe('QUEUE_KINDS and NOMINATION_ACTION_OUTCOMES', () => {
  it('name the five kinds and the eight outcomes', () => {
    expect(QUEUE_KINDS).toEqual(['requested-party', 'requested-alliance', 'provisional', 'unconfirmed', 'name-change']);
    expect(NOMINATION_ACTION_OUTCOMES).toEqual([
      'done',
      'changed',
      'parent-required',
      'forbidden',
      'duplicate',
      'ambiguous',
      'not-found',
      'failed'
    ]);
  });
});

describe('PendingTasksPageSchema', () => {
  it.each([
    ['create', { type: 'create' }],
    ['ambiguous', { type: 'ambiguous' }],
    ['link', { type: 'link', entity_id: 'o1', name: { en: 'Green Party' } }]
  ])('accepts a group of three members whose accept effect is %s', (_, effect) => {
    expect(PendingTasksPageSchema.safeParse(page([group(effect)])).success).toBe(true);
  });

  it('accepts an alliance group, a provisional parent, an unconfirmed nomination and a name change', () => {
    const alliance = { ...group({ type: 'create' }), kind: 'requested-alliance', id: 'group:e1:x:alliance' };
    const candidateName = {
      ...NAME_CHANGE,
      entity_type: 'candidate',
      current: { first_name: 'Anna', last_name: 'Aalto' },
      requested: { first_name: 'Anna', last_name: 'Berg' }
    };
    const parsed = PendingTasksPageSchema.safeParse(
      page([alliance, PROVISIONAL, UNCONFIRMED, NAME_CHANGE, candidateName])
    );
    expect(parsed.success).toBe(true);
    expect(parsed.data?.rows.map((row) => row.kind)).toEqual([
      'requested-alliance',
      'provisional',
      'unconfirmed',
      'name-change',
      'name-change'
    ]);
  });

  it('keeps versions as the exact strings received', () => {
    const parsed = PendingTasksPageSchema.parse(page([UNCONFIRMED]));
    const row = parsed.rows[0];
    expect(row.kind === 'unconfirmed' && row.version).toBe(VERSION);
  });

  it('refuses an extra key, a missing key and an unknown kind', () => {
    expect(PendingTasksPageSchema.safeParse({ ...page([]), extra: 1 }).success).toBe(false);
    const { may_resolve_names: _names, ...noNames } = page([]);
    expect(PendingTasksPageSchema.safeParse(noNames).success).toBe(false);
    expect(PendingTasksPageSchema.safeParse({ ...noNames, may_resolve: true }).success).toBe(false);
    const { entity_confirmed: _confirmed, ...noConfirmation } = PROVISIONAL;
    expect(PendingTasksPageSchema.safeParse(page([noConfirmation])).success).toBe(false);
    expect(PendingTasksPageSchema.safeParse(page([{ ...UNCONFIRMED, extra: 1 }])).success).toBe(false);
    const { election_symbol: _, ...missing } = UNCONFIRMED;
    expect(PendingTasksPageSchema.safeParse(page([missing])).success).toBe(false);
    expect(PendingTasksPageSchema.safeParse(page([{ ...UNCONFIRMED, kind: 'orphan' }])).success).toBe(false);
    expect(PendingTasksPageSchema.safeParse(page([group({ type: 'merge' })])).success).toBe(false);
    expect(
      PendingTasksPageSchema.safeParse(page([{ ...group({ type: 'create' }), members: [{ ...member(1), x: 1 }] }]))
        .success
    ).toBe(false);
  });
});

describe('NominationActionSchema', () => {
  const MEMBERS = [
    { id: 'n1', version: VERSION },
    { id: 'n2', version: VERSION }
  ];

  it.each([
    { action: 'link', members: MEMBERS, parent_entity_id: 'o1' },
    {
      action: 'create',
      members: MEMBERS,
      entity: { name: { en: 'Green' }, short_name: null, color: { normal: '#0a0' } }
    },
    { action: 'accept', members: MEMBERS },
    { action: 'reject', members: MEMBERS, reason: 'No such party' },
    { action: 'confirm', id: 'n1', version: VERSION },
    { action: 'unconfirm', id: 'n1', version: VERSION },
    { action: 'symbol', id: 'n1', version: VERSION, symbol: null },
    { action: 'merge', id: 'n9', version: VERSION, parent_entity_id: 'o1' },
    { action: 'delete', id: 'n9', version: VERSION },
    { action: 'approve-name', request_id: 'r1', request_version: VERSION, entity_version: VERSION },
    { action: 'reject-name', request_id: 'r1', request_version: VERSION, reason: null }
  ])('accepts $action', (action) => {
    expect(NominationActionSchema.safeParse(action).success).toBe(true);
  });

  it('refuses an extra key, a missing key, an unknown action, duplicate members and a long symbol', () => {
    expect(NominationActionSchema.safeParse({ action: 'confirm', id: 'n1', version: VERSION, x: 1 }).success).toBe(
      false
    );
    expect(NominationActionSchema.safeParse({ action: 'confirm', id: 'n1' }).success).toBe(false);
    expect(NominationActionSchema.safeParse({ action: 'promote', id: 'n1', version: VERSION }).success).toBe(false);
    expect(
      NominationActionSchema.safeParse({
        action: 'accept',
        members: [
          { id: 'n1', version: VERSION },
          { id: 'N1', version: VERSION }
        ]
      }).success
    ).toBe(false);
    expect(
      NominationActionSchema.safeParse({ action: 'symbol', id: 'n1', version: VERSION, symbol: 'x'.repeat(51) }).success
    ).toBe(false);
  });
});

describe('NominationActionsReplySchema', () => {
  it('accepts every outcome, a created party and a null batch', () => {
    const results = NOMINATION_ACTION_OUTCOMES.map((outcome, index) => ({ index, outcome }));
    results.push({
      index: results.length,
      outcome: 'done',
      parents_created: 1,
      created_entity_id: 'o2',
      created_entity_type: 'organization',
      created_entity_version: VERSION
    } as (typeof results)[number]);
    expect(NominationActionsReplySchema.safeParse({ batch_id: 'b1', results }).success).toBe(true);
    expect(NominationActionsReplySchema.safeParse({ batch_id: null, results: [] }).success).toBe(true);
  });

  it('refuses an extra key, a missing key and an unknown outcome', () => {
    expect(NominationActionsReplySchema.safeParse({ batch_id: null, results: [], x: 1 }).success).toBe(false);
    expect(NominationActionsReplySchema.safeParse({ results: [] }).success).toBe(false);
    expect(
      NominationActionsReplySchema.safeParse({ batch_id: null, results: [{ index: 0, outcome: 'skipped' }] }).success
    ).toBe(false);
    expect(
      NominationActionsReplySchema.safeParse({ batch_id: null, results: [{ index: 0, outcome: 'done', x: 1 }] }).success
    ).toBe(false);
  });
});

describe('EntityNoticesSchema', () => {
  const NAME_NOTICE = {
    id: 'r1',
    kind: 'name',
    status: 'rejected',
    nomination_id: null,
    details: { first_name: 'Anna', last_name: 'Berg' },
    reason: 'Spelling',
    decided_at: VERSION
  };
  const PARENT_NOTICE = {
    id: 'r2',
    kind: 'parent',
    status: 'approved',
    nomination_id: 'n1',
    details: { requested: 'Green', parent_entity_type: 'organization', parent_entity_id: 'o1' },
    reason: null,
    decided_at: VERSION
  };

  it('accepts notices with and without a pending request', () => {
    expect(EntityNoticesSchema.safeParse({ pending: null, notices: [NAME_NOTICE, PARENT_NOTICE] }).success).toBe(true);
    expect(
      EntityNoticesSchema.safeParse({
        pending: { id: 'r3', updated_at: VERSION, requested: { name: { en: 'New' } } },
        notices: [
          {
            ...PARENT_NOTICE,
            status: 'removed',
            details: { requested: null, parent_entity_type: 'organization', parent_entity_id: 'o9' }
          }
        ]
      }).success
    ).toBe(true);
  });

  it('accepts a parent approval that created its party', () => {
    expect(
      EntityNoticesSchema.safeParse({
        pending: null,
        notices: [{ ...PARENT_NOTICE, details: { ...PARENT_NOTICE.details, created: true } }]
      }).success
    ).toBe(true);
  });

  it('accepts a pending request that asks for the short name to be cleared', () => {
    expect(
      EntityNoticesSchema.safeParse({
        pending: { id: 'r4', updated_at: VERSION, requested: { name: { en: 'New' }, short_name: null } },
        notices: []
      }).success
    ).toBe(true);
  });

  it('refuses an extra key, a missing key and an unknown status', () => {
    expect(EntityNoticesSchema.safeParse({ pending: null, notices: [], x: 1 }).success).toBe(false);
    expect(EntityNoticesSchema.safeParse({ notices: [] }).success).toBe(false);
    expect(
      EntityNoticesSchema.safeParse({ pending: null, notices: [{ ...NAME_NOTICE, status: 'removed' }] }).success
    ).toBe(false);
    expect(
      EntityNoticesSchema.safeParse({ pending: null, notices: [{ ...PARENT_NOTICE, details: { outcome: 'linked' } }] })
        .success
    ).toBe(false);
    expect(
      EntityNoticesSchema.safeParse({
        pending: null,
        notices: [{ ...PARENT_NOTICE, details: { ...PARENT_NOTICE.details, outcome: 'linked' } }]
      }).success
    ).toBe(false);
    expect(
      EntityNoticesSchema.safeParse({
        pending: null,
        notices: [{ ...PARENT_NOTICE, details: { ...PARENT_NOTICE.details, created: false } }]
      }).success
    ).toBe(false);
  });
});

describe('NominationPanelSchema', () => {
  /** A panel element with the given parent status. */
  function element(status: string) {
    return {
      id: 'n1',
      election_id: 'e1',
      election_name: { en: 'Election' },
      constituency_id: 'k1',
      constituency_name: null,
      election_round: 1,
      election_symbol: '12',
      confirmed: false,
      custom_data: { requestedParentOrganization: 'Green' },
      updated_at: VERSION,
      writable: true,
      parent:
        status === 'none' || status === 'requested'
          ? null
          : { entity_type: 'organization', entity_id: 'o1', name: { en: 'Green' }, short_name: null },
      parent_status: status,
      parent_nomination_id: status === 'none' || status === 'requested' ? null : 'p1',
      parent_confirmed: status === 'none' || status === 'requested' ? null : status === 'linked',
      parent_required: false
    };
  }

  it.each(['requested', 'provisional', 'linked', 'none'])('accepts an element whose parent is %s', (status) => {
    expect(NominationPanelSchema.safeParse([element(status)]).success).toBe(true);
  });

  it('refuses an extra key, a missing key and an unknown parent status', () => {
    expect(NominationPanelSchema.safeParse([{ ...element('none'), x: 1 }]).success).toBe(false);
    const { parent_required: _, ...missing } = element('none');
    expect(NominationPanelSchema.safeParse([missing]).success).toBe(false);
    expect(NominationPanelSchema.safeParse([element('orphan')]).success).toBe(false);
  });
});

describe('NotifyReplySchema', () => {
  it('accepts the counts and whether more remain, and refuses an extra key, a missing key and a negative count', () => {
    expect(NotifyReplySchema.safeParse({ mailed: 2, failed: 0, more: false }).success).toBe(true);
    expect(NotifyReplySchema.safeParse({ mailed: 2, failed: 0, more: true }).success).toBe(true);
    expect(NotifyReplySchema.safeParse({ mailed: 2, failed: 0, more: false, x: 1 }).success).toBe(false);
    expect(NotifyReplySchema.safeParse({ mailed: 2, failed: 0 }).success).toBe(false);
    expect(NotifyReplySchema.safeParse({ mailed: -1, failed: 0, more: false }).success).toBe(false);
  });
});

describe('the notify result of contestant-admin', () => {
  it('is validated by NotifyReplySchema', () => {
    expect(CONTESTANT_ADMIN_RESULT_SCHEMAS.notify).toBe(NotifyReplySchema);
  });
});

describe('ParentEntityListSchema', () => {
  it('accepts parties by id and name and refuses an extra or a missing key', () => {
    expect(
      ParentEntityListSchema.safeParse([
        { id: 'o1', name: { en: 'Green' } },
        { id: 'o2', name: null }
      ]).success
    ).toBe(true);
    expect(ParentEntityListSchema.safeParse([{ id: 'o1', name: null, color: null }]).success).toBe(false);
    expect(ParentEntityListSchema.safeParse([{ id: 'o1' }]).success).toBe(false);
  });
});

describe('NameChangeRequestReplySchema', () => {
  it('accepts the id and version and refuses an extra or a missing key', () => {
    expect(NameChangeRequestReplySchema.safeParse({ id: 'r1', updated_at: VERSION }).success).toBe(true);
    expect(NameChangeRequestReplySchema.safeParse({ id: 'r1', updated_at: VERSION, x: 1 }).success).toBe(false);
    expect(NameChangeRequestReplySchema.safeParse({ id: 'r1' }).success).toBe(false);
  });
});
