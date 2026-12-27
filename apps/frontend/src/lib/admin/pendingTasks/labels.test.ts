/**
 * The lookups of the pending-tasks page's labels, for an outcome or a kind the page does not know, and for a row about an alliance.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { isAllianceRow, outcomeKey, QUEUE_KIND_KEYS, queueKindKey, rowKindKey } from './labels';
import { groupRow, provisionalRow } from './testRows.testUtils';

describe('outcomeKey and queueKindKey', () => {
  it('answer the failure for an unknown or inherited outcome', () => {
    expect(outcomeKey('done', false)).toBe('adminApp.pendingTasks.outcomes.done');
    expect(outcomeKey('toString', false)).toBe('adminApp.pendingTasks.outcomes.failed');
    expect(outcomeKey(undefined, true)).toBe('adminApp.pendingTasks.outcomes.failed');
  });

  it('name the limit on contestants for an action refused by it', () => {
    expect(outcomeKey('contestant-limit', false)).toBe('adminApp.common.contestantLimit');
    expect(outcomeKey('contestant-limit', true)).toBe('adminApp.common.contestantLimit');
  });

  it('answer undefined for an unknown kind', () => {
    expect(queueKindKey('name-change')).toBe(QUEUE_KIND_KEYS['name-change']);
    expect(queueKindKey('__proto__')).toBeUndefined();
  });
});

describe('the labels that name the parent type', () => {
  it('pick the alliance variant only for a label whose wording names the type', () => {
    expect(outcomeKey('duplicate', true)).not.toBe(outcomeKey('duplicate', false));
    expect(outcomeKey('done', true)).toBe(outcomeKey('done', false));
  });

  it('take a requested alliance and a provisional alliance for alliances', () => {
    const alliance = { ...provisionalRow('p1'), entity_type: 'alliance' as const };
    expect(isAllianceRow(provisionalRow('p2'))).toBe(false);
    expect(isAllianceRow(alliance)).toBe(true);
    expect(isAllianceRow({ ...groupRow('g1'), kind: 'requested-alliance' as const })).toBe(true);
    expect(rowKindKey(alliance)).toBe('adminApp.pendingTasks.kinds.provisional.alliance');
    expect(rowKindKey(provisionalRow('p2'))).toBe('adminApp.pendingTasks.kinds.provisional.party');
  });
});
