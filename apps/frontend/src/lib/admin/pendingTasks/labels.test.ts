/**
 * The lookups of the pending-tasks page's labels, for an outcome or a kind the page does not know, and for a row about an alliance.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import {
  acceptEffectKey,
  isAllianceRow,
  outcomeKey,
  QUEUE_KIND_KEYS,
  queueKindKey,
  rowKindKey,
  skipReasonKey
} from './labels';
import { groupRow, provisionalRow } from './testRows.testUtils';

describe('outcomeKey and queueKindKey', () => {
  it('answer the failure for an unknown or inherited outcome', () => {
    expect(outcomeKey('done', false)).toBe('adminApp.pendingTasks.outcomes.done');
    expect(outcomeKey('toString', false)).toBe('adminApp.pendingTasks.outcomes.failed');
    expect(outcomeKey(undefined, true)).toBe('adminApp.pendingTasks.outcomes.failed');
  });

  it('answer undefined for an unknown kind', () => {
    expect(queueKindKey('name-change')).toBe(QUEUE_KIND_KEYS['name-change']);
    expect(queueKindKey('__proto__')).toBeUndefined();
  });
});

describe('the labels that name the parent type', () => {
  it('name a party or an alliance by the row', () => {
    expect(outcomeKey('duplicate', false)).toBe('adminApp.pendingTasks.outcomes.duplicate.party');
    expect(outcomeKey('parent-required', true)).toBe('adminApp.pendingTasks.outcomes.parentRequired.alliance');
    expect(acceptEffectKey('ambiguous', true)).toBe('adminApp.pendingTasks.acceptEffect.ambiguous.alliance');
    expect(acceptEffectKey('link', true)).toBe('adminApp.pendingTasks.acceptEffect.link');
    expect(skipReasonKey('needs-choice', false)).toBe('adminApp.pendingTasks.bulk.skipped.needsChoice.party');
    expect(skipReasonKey('not-applicable', true)).toBe('adminApp.pendingTasks.bulk.skipped.notApplicable');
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
