import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSafeGetSession } from './safeGetSession';
import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '#lib/api/adapters/supabase/supabaseAdapter.type.ts';

/**
 * `createSafeGetSession` verifies each access token once per request and re-reads the session on every call.
 *
 * The re-read is what keeps password login working: the login action calls the helper after `signInWithPassword` on the same request, when a session exists that did not exist on the first call.
 */

/**
 * A session stub carrying only the access token the helper keys on.
 * @param accessToken - The token the session reports.
 * @returns The stub, typed as a `Session`.
 */
function sessionWith(accessToken: string): Session {
  return { access_token: accessToken } as Session;
}

/**
 * Thrown when the helper reaches the client other than by reading `auth.getSession` or `auth.getUser`: a read of another member, an `in` probe, a write, a delete or a key enumeration.
 */
class UnexpectedClientAccess extends Error {
  override name = 'UnexpectedClientAccess';
}

/** Every reach of the client other than a read of `auth.getSession` or `auth.getUser`, in access order. */
const unexpectedAccesses: Array<string> = [];

/**
 * Wrap a stub so that reading any member outside `allowed`, probing any member with `in`, writing or deleting any member, or enumerating the keys is recorded and throws `UnexpectedClientAccess`.
 * @param target - The stub to wrap.
 * @param path - The member path reported for a stray access, such as `supabase.auth`.
 * @param allowed - The members the helper may read.
 * @returns The wrapped stub.
 */
function strict<TTarget extends object>(target: TTarget, path: string, allowed: ReadonlySet<PropertyKey>): TTarget {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      if (allowed.has(prop)) return Reflect.get(obj, prop, receiver);
      // Symbols (inspection, `toStringTag`) and `then` (thenable probing) are not round trips.
      if (typeof prop === 'symbol' || prop === 'then') return undefined;
      return refuse(`${path}.${String(prop)}`);
    },
    has(obj, prop) {
      if (allowed.has(prop)) return Reflect.has(obj, prop);
      return refuse(`${path}.${String(prop)} (in)`);
    },
    set(_obj, prop) {
      return refuse(`${path}.${String(prop)} (set)`);
    },
    deleteProperty(_obj, prop) {
      return refuse(`${path}.${String(prop)} (delete)`);
    },
    ownKeys() {
      return refuse(`${path} (keys)`);
    }
  });
}

/**
 * Record a stray reach of the client and throw.
 * @param access - The reach, as the member path and, for anything but a read, its kind.
 */
function refuse(access: string): never {
  unexpectedAccesses.push(access);
  throw new UnexpectedClientAccess(access);
}

/**
 * A client stub whose `getSession` reads a mutable storage slot, as auth-js reads its cookie storage, and whose `getUser` is a spy. Any other client member is recorded and throws `UnexpectedClientAccess`.
 * @param initial - The session storage holds at first.
 * @returns The stub client, its storage slot and the two spies.
 */
function fakeClient(initial: Session | null) {
  const storage: { session: Session | null } = { session: initial };
  const getSession = vi.fn(async () => ({ data: { session: storage.session } }));
  const getUser = vi.fn<() => Promise<{ data: { user: User | null }; error: Error | null }>>();
  const auth = strict({ getSession, getUser }, 'supabase.auth', new Set(['getSession', 'getUser']));
  const supabase = strict({ auth }, 'supabase', new Set(['auth'])) as unknown as SupabaseClient<SupabaseDatabase>;
  return { supabase, storage, getSession, getUser };
}

const USER = { id: 'user-1' } as User;
const VERIFIED = { data: { user: USER }, error: null };

describe('createSafeGetSession', () => {
  beforeEach(() => {
    unexpectedAccesses.length = 0;
  });

  afterEach(() => {
    expect(unexpectedAccesses).toEqual([]);
  });

  it('verifies a token once and returns the same session and user on every call', async () => {
    const session = sessionWith('token-a');
    const { supabase, getSession, getUser } = fakeClient(session);
    getUser.mockResolvedValue(VERIFIED);
    const { safeGetSession } = createSafeGetSession(supabase);

    const first = await safeGetSession();
    const second = await safeGetSession();

    expect(getUser).toHaveBeenCalledTimes(1);
    // One read per call, plus the one read that follows the single verification.
    expect(getSession).toHaveBeenCalledTimes(3);
    expect(first).toEqual({ session, user: USER });
    expect(second).toEqual({ session, user: USER });
  });

  it('shares one verification between concurrent calls', async () => {
    const { supabase, getSession, getUser } = fakeClient(sessionWith('token-a'));
    getUser.mockResolvedValue(VERIFIED);
    const { safeGetSession } = createSafeGetSession(supabase);

    await Promise.all([safeGetSession(), safeGetSession()]);

    expect(getUser).toHaveBeenCalledTimes(1);
    expect(getSession).toHaveBeenCalledTimes(3);
  });

  it('returns nulls without verifying when there is no session, then verifies a session that appears later', async () => {
    const { supabase, storage, getSession, getUser } = fakeClient(null);
    getUser.mockResolvedValue(VERIFIED);
    const { safeGetSession } = createSafeGetSession(supabase);

    expect(await safeGetSession()).toEqual({ session: null, user: null });
    expect(getUser).toHaveBeenCalledTimes(0);
    expect(getSession).toHaveBeenCalledTimes(1);

    const session = sessionWith('token-after-login');
    storage.session = session;
    expect(await safeGetSession()).toEqual({ session, user: USER });
    expect(getUser).toHaveBeenCalledTimes(1);
    expect(getSession).toHaveBeenCalledTimes(3);
  });

  it('verifies again when the access token changes', async () => {
    const { supabase, storage, getSession, getUser } = fakeClient(sessionWith('token-a'));
    getUser.mockResolvedValue(VERIFIED);
    const { safeGetSession } = createSafeGetSession(supabase);

    await safeGetSession();
    const refreshed = sessionWith('token-b');
    storage.session = refreshed;
    const second = await safeGetSession();

    expect(getUser).toHaveBeenCalledTimes(2);
    expect(getSession).toHaveBeenCalledTimes(4);
    expect(second).toEqual({ session: refreshed, user: USER });
  });

  it('pairs the user only with the token getUser() verified when it refreshes the session mid-verification', async () => {
    const { supabase, storage, getSession, getUser } = fakeClient(sessionWith('token-a'));
    const refreshed = sessionWith('token-b');
    // Without a token argument, getUser() refreshes a session inside the expiry margin and verifies the new token.
    getUser
      .mockImplementationOnce(async () => {
        storage.session = refreshed;
        return VERIFIED;
      })
      .mockResolvedValue(VERIFIED);
    const { safeGetSession } = createSafeGetSession(supabase);

    expect(await safeGetSession()).toEqual({ session: refreshed, user: USER });
    expect(getUser).toHaveBeenCalledTimes(2);
    // Each of the two attempts reads the session before its verification and once after it.
    expect(getSession).toHaveBeenCalledTimes(4);

    expect(await safeGetSession()).toEqual({ session: refreshed, user: USER });
    expect(getUser).toHaveBeenCalledTimes(2);
    expect(getSession).toHaveBeenCalledTimes(5);
  });

  it('returns nulls when every verification replaces the token it was asked to verify', async () => {
    const { supabase, storage, getSession, getUser } = fakeClient(sessionWith('token-0'));
    let rotations = 0;
    getUser.mockImplementation(async () => {
      rotations += 1;
      storage.session = sessionWith(`token-${rotations}`);
      return VERIFIED;
    });
    const { safeGetSession } = createSafeGetSession(supabase);

    expect(await safeGetSession()).toEqual({ session: null, user: null });
    expect(getUser).toHaveBeenCalledTimes(2);
    expect(getSession).toHaveBeenCalledTimes(4);
  });

  it('returns nulls on every call of the request once verification errors, and verifies again after the request has ended', async () => {
    const session = sessionWith('token-a');
    const { supabase, getSession, getUser } = fakeClient(session);
    getUser
      .mockResolvedValueOnce({ data: { user: null }, error: new Error('invalid JWT') })
      .mockResolvedValueOnce(VERIFIED);
    const { safeGetSession, endRequest } = createSafeGetSession(supabase);

    expect(await safeGetSession()).toEqual({ session: null, user: null });
    expect(await safeGetSession()).toEqual({ session: null, user: null });
    expect(getUser).toHaveBeenCalledTimes(1);
    // A failed verification returns before reading the session again.
    expect(getSession).toHaveBeenCalledTimes(2);

    endRequest();
    expect(await safeGetSession()).toEqual({ session, user: USER });
    expect(getUser).toHaveBeenCalledTimes(2);
  });

  it('verifies a new token in storage after the verification of the first one errored', async () => {
    const { supabase, storage, getUser } = fakeClient(sessionWith('token-a'));
    getUser
      .mockResolvedValueOnce({ data: { user: null }, error: new Error('service unavailable') })
      .mockResolvedValueOnce(VERIFIED);
    const { safeGetSession } = createSafeGetSession(supabase);

    expect(await safeGetSession()).toEqual({ session: null, user: null });
    const signedIn = sessionWith('token-b');
    storage.session = signedIn;
    expect(await safeGetSession()).toEqual({ session: signedIn, user: USER });
    expect(getUser).toHaveBeenCalledTimes(2);
  });

  it('propagates a thrown verification and does not cache it', async () => {
    const session = sessionWith('token-a');
    const { supabase, getSession, getUser } = fakeClient(session);
    getUser.mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce(VERIFIED);
    const { safeGetSession } = createSafeGetSession(supabase);

    await expect(safeGetSession()).rejects.toThrow('network down');
    expect(await safeGetSession()).toEqual({ session, user: USER });
    expect(getUser).toHaveBeenCalledTimes(2);
    expect(getSession).toHaveBeenCalledTimes(3);
  });

  it('verifies afresh on every call once the request has ended', async () => {
    const session = sessionWith('token-a');
    const { supabase, getSession, getUser } = fakeClient(session);
    getUser.mockResolvedValue(VERIFIED);
    const { safeGetSession, endRequest } = createSafeGetSession(supabase);

    await safeGetSession();
    endRequest();
    expect(await safeGetSession()).toEqual({ session, user: USER });
    expect(await safeGetSession()).toEqual({ session, user: USER });

    expect(getUser).toHaveBeenCalledTimes(3);
    expect(getSession).toHaveBeenCalledTimes(6);
  });

  it('keeps no memo between two helpers, as two requests would each build their own', async () => {
    const { supabase, getSession, getUser } = fakeClient(sessionWith('token-a'));
    getUser.mockResolvedValue(VERIFIED);

    await createSafeGetSession(supabase).safeGetSession();
    await createSafeGetSession(supabase).safeGetSession();

    expect(getUser).toHaveBeenCalledTimes(2);
    expect(getSession).toHaveBeenCalledTimes(4);
  });
});

describe('the strict client stub', () => {
  it('records and refuses an `in` probe, a write, a delete and a key enumeration, not only a read', () => {
    unexpectedAccesses.length = 0;
    const client = fakeClient(null).supabase as unknown as Record<string, unknown>;

    expect(() => 'from' in client).toThrow(UnexpectedClientAccess);
    expect(() => {
      client.from = () => undefined;
    }).toThrow(UnexpectedClientAccess);
    expect(() => delete client.auth).toThrow(UnexpectedClientAccess);
    expect(() => Object.keys(client)).toThrow(UnexpectedClientAccess);
    expect(unexpectedAccesses).toEqual([
      'supabase.from (in)',
      'supabase.from (set)',
      'supabase.auth (delete)',
      'supabase (keys)'
    ]);
    unexpectedAccesses.length = 0;
  });
});
