import { describe, expect, it } from 'vitest';
import { totpCode, untilNextTotpCode } from './totp';

// The secret and the codes of RFC 6238's appendix B, SHA-1, cut to six digits.
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('totpCode', () => {
  it.each([
    [59_000, '287082'],
    [1_111_111_109_000, '081804'],
    [1_234_567_890_000, '005924']
  ])('answers the code of the RFC at %i ms', (at, code) => {
    expect(totpCode(RFC_SECRET, at)).toBe(code);
  });

  it('counts the time left in the step', () => {
    expect(untilNextTotpCode(59_000)).toBe(1_000);
  });
});
