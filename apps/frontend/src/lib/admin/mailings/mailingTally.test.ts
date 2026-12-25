import { describe, expect, it } from 'vitest';
import { mailingTally } from './mailingTally';

describe('mailingTally', () => {
  it('counts every recipient who was not reached, and leaves the incomplete ones out of the total', () => {
    const counts = { sent: 4, failed: 1, gone: 1, unknown: 2, incomplete: 3, waiting: 1, sending: 1 };
    expect(mailingTally(counts)).toEqual({ sent: 4, unsent: 7, waiting: 2, total: 10, share: 0.8 });
  });

  it('is done when there is nobody to send to', () => {
    expect(mailingTally({})).toEqual({ sent: 0, unsent: 0, waiting: 0, total: 0, share: 1 });
  });
});
