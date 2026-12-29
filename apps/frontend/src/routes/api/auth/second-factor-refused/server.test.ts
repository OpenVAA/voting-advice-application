import { describe, expect, it, vi } from 'vitest';
import { POST } from './+server';

const { logSecurityEvent } = vi.hoisted(() => ({ logSecurityEvent: vi.fn() }));

// Hoisted because `vi.mock`'s factory is lifted above every import.
vi.mock('#lib/auth/securityEvent.ts', () => ({ logSecurityEvent }));

function eventWith({ user, search = '' }: { user: object | null; search?: string }) {
  return {
    locals: { safeGetSession: async () => ({ session: null, user }) },
    url: new URL(`https://app.test/api/auth/second-factor-refused${search}`)
  } as unknown as Parameters<typeof POST>[0];
}

describe('POST /api/auth/second-factor-refused', () => {
  it('records a refused code of a signed-in caller', async () => {
    const response = await POST(eventWith({ user: { id: 'u' } }));
    expect(response.status).toBe(200);
    expect(logSecurityEvent).toHaveBeenLastCalledWith('second-factor-failed', '[auth/second-factor]');
  });

  it('records a refusal at the rate limit as throttled', async () => {
    await POST(eventWith({ user: { id: 'u' }, search: '?throttled' }));
    expect(logSecurityEvent).toHaveBeenLastCalledWith('second-factor-throttled', '[auth/second-factor]');
  });

  it('answers 401 and records nothing for a caller who is not signed in', async () => {
    logSecurityEvent.mockClear();
    const response = await POST(eventWith({ user: null }));
    expect(response.status).toBe(401);
    expect(logSecurityEvent).not.toHaveBeenCalled();
  });
});
