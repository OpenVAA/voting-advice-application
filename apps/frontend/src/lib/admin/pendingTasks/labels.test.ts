/**
 * The lookups of the pending-tasks page's labels, for an outcome or a kind the page does not know.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest';
import { OUTCOME_KEYS, outcomeKey, QUEUE_KIND_KEYS, queueKindKey } from './labels';

describe('outcomeKey and queueKindKey', () => {
  it('answer the failure for an unknown or inherited outcome', () => {
    expect(outcomeKey('done')).toBe(OUTCOME_KEYS.done);
    expect(outcomeKey('toString')).toBe(OUTCOME_KEYS.failed);
    expect(outcomeKey(undefined)).toBe(OUTCOME_KEYS.failed);
  });

  it('answer undefined for an unknown kind', () => {
    expect(queueKindKey('name-change')).toBe(QUEUE_KIND_KEYS['name-change']);
    expect(queueKindKey('__proto__')).toBeUndefined();
  });
});
