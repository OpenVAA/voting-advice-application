# 198-02 vitest evidence

## RED (today's code)

- HEAD: 39a8c4227 (198-01 complete; no 198-02 source change). Date: 2026-11-28T19:25:09Z UTC.
- Command: `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/getUserRoundTrip.test.ts src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts src/lib/api/dataProvider.test.ts` (exit 1)
- Result: `Tests  6 failed | 308 passed (314)`. The 6 failures are exactly the 6 new cases; every pre-existing test of the three files passed.
- Both count tests reached the ungated load answer (`toMatchObject` on the line before passed) and failed on the count: received 2.
- The writer cases fail because the writer ignores `verifySession` and calls its own `getUser()` (the mock answers nothing, so destructuring throws); the provider case fails because the locals arm forwards no `verifySession`. The new config key also does not type-check yet (part of the red).

```
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 6 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  src/lib/api/dataProvider.test.ts > resolveAdapterConfig — every arm is named, and the fourth is a throw > forwards the request's own verification from the `locals` arm, and no other arm carries one
AssertionError: expected undefined to be [AsyncFunction Mock] // Object.is equality
- Expected:
[Function Mock]
+ Received:
undefined
 ❯ src/lib/api/dataProvider.test.ts:35:34
     33|     const safeGetSession = vi.fn(async () => ({ session: null, user: n…
     34|     const config = resolveAdapterConfig({ fetch: globalThis.fetch, loc…
     35|     expect(config.verifySession).toBe(safeGetSession);
       |                                  ^
     36|     expect(resolveAdapterConfig({ fetch: globalThis.fetch, client }).v…
     37|     expect(resolveAdapterConfig({ fetch: globalThis.fetch, browser: tr…
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/6]⎯
 FAIL  src/lib/api/adapters/supabase/getUserRoundTrip.test.ts > a protected request verifies its token once > makes one getUser() round trip for a Contestant App protected page
AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
 ❯ src/lib/api/adapters/supabase/getUserRoundTrip.test.ts:143:33
    141|     );
    142|     expect(result).toMatchObject({ gate: null, entities: [] });
    143|     expect(client.auth.getUser).toHaveBeenCalledTimes(1);
       |                                 ^
    144|   });
    145|
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/6]⎯
 FAIL  src/lib/api/adapters/supabase/getUserRoundTrip.test.ts > a protected request verifies its token once > makes one getUser() round trip for an Admin App protected page
AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times
 ❯ src/lib/api/adapters/supabase/getUserRoundTrip.test.ts:153:33
    151|     );
    152|     expect(result).toMatchObject({ admitted: true, gate: null });
    153|     expect(client.auth.getUser).toHaveBeenCalledTimes(1);
       |                                 ^
    154|   });
    155| });
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/6]⎯
 FAIL  src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts > SupabaseDataWriter > getBasicUserData > with the request verification configured > rejects when the verification found no session, and reads no grants from storage
AssertionError: expected [Function] to throw error including 'No active session' but got 'Cannot destructure property \'data\' …'
Expected: "No active session"
Received: "Cannot destructure property 'data' of '(intermediate value)' as it is undefined."
 ❯ src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts:992:56
    990|         const { verifiedWriter, verifySession } = writerVerifyingWith(…
    991|
    992|         await expect(verifiedWriter.getBasicUserData()).rejects.toThro…
       |                                                        ^
    993|         expect(verifySession).toHaveBeenCalledTimes(1);
    994|         expect(mockSupabase.auth.getUser).not.toHaveBeenCalled();
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[4/6]⎯
 FAIL  src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts > SupabaseDataWriter > getBasicUserData > with the request verification configured > reads the role from the verified session's token, not from the forged token in storage
TypeError: Cannot destructure property 'data' of '(intermediate value)' as it is undefined.
 ❯ SupabaseDataWriter._getBasicUserData src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts:374:13
 ❯ src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts:1005:24
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[5/6]⎯
 FAIL  src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts > SupabaseDataWriter > getBasicUserData > with the request verification configured > rejects a verification that answers a user without a session
AssertionError: expected [Function] to throw error including 'No active session' but got 'Cannot destructure property \'data\' …'
Expected: "No active session"
Received: "Cannot destructure property 'data' of '(intermediate value)' as it is undefined."
 ❯ src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts:1014:56
    1012|         const { verifiedWriter } = writerVerifyingWith({ session: null…
    1013|
    1014|         await expect(verifiedWriter.getBasicUserData()).rejects.toThro…
       |                                                        ^
    1015|         expect(mockSupabase.rpc).not.toHaveBeenCalled();
    1016|       });
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[6/6]⎯
 Test Files  3 failed (3)
      Tests  6 failed | 308 passed (314)
```
