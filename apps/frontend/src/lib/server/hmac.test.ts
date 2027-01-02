import { describe, expect, it } from 'vitest';
import { hmacBase64Url } from './hmac';

describe('hmacBase64Url', () => {
  it('answers the HMAC-SHA-256 of the message in unpadded base64url', () => {
    // RFC 4231, test case 2: 5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843.
    expect(hmacBase64Url('Jefe', 'what do ya want for nothing?')).toBe('W9zBRr9gdU5qBCQmCJV1x1oAPwidJzmDnexYuWTsOEM');
  });

  it('answers another value for another message or another secret', () => {
    const value = hmacBase64Url('secret', 'message');
    expect(hmacBase64Url('secret', 'other')).not.toBe(value);
    expect(hmacBase64Url('other', 'message')).not.toBe(value);
  });
});
