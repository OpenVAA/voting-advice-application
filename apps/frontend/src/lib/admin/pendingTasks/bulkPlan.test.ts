import { NominationActionsSchema } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { planBulk } from './bulkPlan';
import type { PendingTask } from '@openvaa/app-shared';

const ELECTION = { id: 'e1', name: { en: 'Election' } };
const CONSTITUENCY = { id: 'c1', name: { en: 'Helsinki' } };
const V1 = '2026-12-04T10:00:00.123456+00:00';
const V2 = '2026-12-04T11:00:00.654321+00:00';

type GroupRow = Extract<PendingTask, { kind: 'requested-party' }>;
type ProvisionalRow = Extract<PendingTask, { kind: 'provisional' }>;

function group(id: string, overrides: Partial<GroupRow> = {}): GroupRow {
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

function provisional(id: string, parentRequired = false): ProvisionalRow {
  return {
    kind: 'provisional',
    id,
    sort_at: V1,
    nomination_id: id,
    version: V1,
    entity_type: 'organization',
    entity_id: 'o-1',
    entity_confirmed: false,
    election: ELECTION,
    constituency: CONSTITUENCY,
    name: { en: 'Provisional' },
    children_count: 2,
    parent_required: parentRequired,
    created_at: V1
  };
}

function unconfirmed(id: string): PendingTask {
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

function nameChange(id: string): PendingTask {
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

describe('planBulk — accept', () => {
  it('accepts a group that links, counting it as a link, with every member and its version unchanged', () => {
    const row = group('g1', { accept_effect: { type: 'link', entity_id: 'p1', name: { en: 'Party' } } });
    const plan = planBulk([row], 'accept');
    expect(plan.actions).toEqual([
      {
        action: 'accept',
        members: [
          { id: 'g1-n1', version: V1 },
          { id: 'g1-n2', version: V2 }
        ]
      }
    ]);
    expect(plan.rowIdOfAction).toEqual(['g1']);
    expect(plan.counts).toEqual({ link: 1, create: 0, confirm: 0, approve: 0, reject: 0, delete: 0 });
    expect(plan.skipped).toEqual([]);
  });

  it('accepts a group that creates, counting it as a create', () => {
    const plan = planBulk([group('g1')], 'accept');
    expect(plan.actions[0].action).toBe('accept');
    expect(plan.counts.create).toBe(1);
    expect(plan.counts.link).toBe(0);
  });

  it('skips a group whose match is ambiguous, as one that needs a choice', () => {
    const plan = planBulk([group('g1', { accept_effect: { type: 'ambiguous' } })], 'accept');
    expect(plan.actions).toEqual([]);
    expect(plan.skipped).toEqual([{ rowId: 'g1', why: 'needs-choice' }]);
  });

  it('confirms a provisional party and an unconfirmed nomination with their versions', () => {
    const plan = planBulk([provisional('p1', true), unconfirmed('u1')], 'accept');
    expect(plan.actions).toEqual([
      { action: 'confirm', id: 'p1', version: V1 },
      { action: 'confirm', id: 'u1', version: V2 }
    ]);
    expect(plan.counts.confirm).toBe(2);
  });

  it('approves a name change with both versions', () => {
    const plan = planBulk([nameChange('r1')], 'accept');
    expect(plan.actions).toEqual([
      { action: 'approve-name', request_id: 'r1', request_version: V1, entity_version: V2 }
    ]);
    expect(plan.counts.approve).toBe(1);
  });

  it('sends no reason with an accept', () => {
    const plan = planBulk([nameChange('r1'), provisional('p1')], 'accept', 'Because');
    for (const action of plan.actions) expect(action).not.toHaveProperty('reason');
  });
});

describe('planBulk — reject', () => {
  it('never sends a plain reject for a parent-required row, neither a group nor a provisional party', () => {
    const plan = planBulk([group('g1', { parent_required: true }), provisional('p1', true)], 'reject', 'No');
    expect(plan.actions).toEqual([]);
    expect(plan.skipped).toEqual([
      { rowId: 'g1', why: 'parent-required' },
      { rowId: 'p1', why: 'parent-required' }
    ]);
    expect(plan.counts).toEqual({ link: 0, create: 0, confirm: 0, approve: 0, reject: 0, delete: 0 });
  });

  it('rejects a group with the reason and every member unchanged', () => {
    const plan = planBulk([group('g1')], 'reject', 'Not a party');
    expect(plan.actions).toEqual([
      {
        action: 'reject',
        members: [
          { id: 'g1-n1', version: V1 },
          { id: 'g1-n2', version: V2 }
        ],
        reason: 'Not a party'
      }
    ]);
    expect(plan.counts.reject).toBe(1);
  });

  it('deletes a provisional party that needs no parent, with the reason', () => {
    const plan = planBulk([provisional('p1')], 'reject', 'Duplicate');
    expect(plan.actions).toEqual([{ action: 'delete', id: 'p1', version: V1, reason: 'Duplicate' }]);
    expect(plan.counts.delete).toBe(1);
  });

  it('does not apply to an unconfirmed nomination', () => {
    const plan = planBulk([unconfirmed('u1')], 'reject');
    expect(plan.actions).toEqual([]);
    expect(plan.skipped).toEqual([{ rowId: 'u1', why: 'not-applicable' }]);
  });

  it('rejects a name change with the reason', () => {
    const plan = planBulk([nameChange('r1')], 'reject', 'Offensive');
    expect(plan.actions).toEqual([
      { action: 'reject-name', request_id: 'r1', request_version: V1, reason: 'Offensive' }
    ]);
    expect(plan.counts.reject).toBe(1);
  });

  it('sends one trimmed reason for every row, and none when it is blank', () => {
    const withReason = planBulk([group('g1'), provisional('p1'), nameChange('r1')], 'reject', '  Same  ');
    for (const action of withReason.actions) expect(action).toHaveProperty('reason', 'Same');
    const blank = planBulk([group('g1'), provisional('p1'), nameChange('r1')], 'reject', '   ');
    for (const action of blank.actions) expect(action).not.toHaveProperty('reason');
  });
});

describe('planBulk — the plan as a whole', () => {
  it('keeps the rows’ order, maps each action to its row, and answers actions the server schema accepts', () => {
    const rows = [unconfirmed('u1'), group('g1'), provisional('p1'), nameChange('r1')];
    for (const intent of ['accept', 'reject'] as const) {
      const plan = planBulk(rows, intent, 'Reason');
      expect(plan.actions.length).toBe(plan.rowIdOfAction.length);
      expect(plan.actions.length + plan.skipped.length).toBe(rows.length);
      expect(NominationActionsSchema.safeParse(plan.actions).success).toBe(true);
    }
    expect(planBulk(rows, 'accept').rowIdOfAction).toEqual(['u1', 'g1', 'p1', 'r1']);
    expect(planBulk(rows, 'reject').rowIdOfAction).toEqual(['g1', 'p1', 'r1']);
  });

  it('splits a group larger than one action takes into actions of at most 1000 members, counted once, beside the other rows', () => {
    const members = Array.from({ length: 2500 }, (_, i) => ({
      nomination_id: `big-n${i}`,
      version: V1,
      entity_type: 'candidate' as const,
      entity_id: `c-${i}`,
      contestant_name: `Member ${i}`,
      constituency: CONSTITUENCY
    }));
    const rows = [group('big', { members }), unconfirmed('u1')];

    const accept = planBulk(rows, 'accept');
    expect(accept.actions.map((action) => ('members' in action ? action.members.length : 1))).toEqual([
      1000, 1000, 500, 1
    ]);
    expect(accept.actions.slice(0, 3).every(({ action }) => action === 'accept')).toBe(true);
    expect(accept.actions.flatMap((action) => ('members' in action ? action.members.map(({ id }) => id) : []))).toEqual(
      members.map(({ nomination_id }) => nomination_id)
    );
    expect(accept.rowIdOfAction).toEqual(['big', 'big', 'big', 'u1']);
    expect(accept.counts).toEqual({ link: 0, create: 1, confirm: 1, approve: 0, reject: 0, delete: 0 });
    expect(NominationActionsSchema.safeParse(accept.actions).success).toBe(true);

    const reject = planBulk(rows, 'reject', 'No');
    expect(reject.actions.map((action) => ('members' in action ? action.members.length : 1))).toEqual([
      1000, 1000, 500
    ]);
    expect(reject.actions.every((action) => action.action === 'reject' && action.reason === 'No')).toBe(true);
    expect(reject.counts.reject).toBe(1);
    expect(NominationActionsSchema.safeParse(reject.actions).success).toBe(true);
  });

  it('answers an empty plan for no rows', () => {
    expect(planBulk([], 'accept')).toEqual({
      actions: [],
      rowIdOfAction: [],
      skipped: [],
      counts: { link: 0, create: 0, confirm: 0, approve: 0, reject: 0, delete: 0 }
    });
  });
});
