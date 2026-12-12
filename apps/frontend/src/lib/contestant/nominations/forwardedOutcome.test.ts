import { describe, expect, it } from 'vitest';
import { forwardedOutcome } from './forwardedOutcome';

/**
 * The contract of `forwardedOutcome.ts`: an outcome is held for one entity, answered once, and never for another entity.
 */

const CANDIDATE = { type: 'candidate', id: 'c-1' };
const OTHER_CANDIDATE = { type: 'candidate', id: 'c-2' };
const ORGANIZATION_OF_SAME_ID = { type: 'organization', id: 'c-1' };

describe('forwardedOutcome', () => {
  it('answers nothing while nothing is held', () => {
    expect(forwardedOutcome.take(CANDIDATE)).toBeUndefined();
  });

  it('answers what was held for the entity once, and then nothing', () => {
    forwardedOutcome.hold(CANDIDATE, 'changed');

    expect(forwardedOutcome.take(CANDIDATE)).toBe('changed');
    expect(forwardedOutcome.take(CANDIDATE)).toBeUndefined();
  });

  it("answers nothing for another entity's key, and leaves the held outcome in place", () => {
    forwardedOutcome.hold(CANDIDATE, 'changed');

    expect(forwardedOutcome.take(OTHER_CANDIDATE)).toBeUndefined();
    expect(forwardedOutcome.take(ORGANIZATION_OF_SAME_ID)).toBeUndefined();
    expect(forwardedOutcome.take(CANDIDATE)).toBe('changed');
  });
});
