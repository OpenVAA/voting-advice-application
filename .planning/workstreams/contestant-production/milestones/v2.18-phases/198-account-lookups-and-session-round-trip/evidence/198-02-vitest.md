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

## GREEN (after change)

- Tree: HEAD 49daeddcd plus the uncommitted Task 2 change (supabaseAdapter.type.ts, supabaseDataWriter.ts, dataProvider.ts). Date: 2026-11-28T19:41:49Z.
- Quick command: `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/getUserRoundTrip.test.ts src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts src/lib/api/dataProvider.test.ts src/lib/supabase/safeGetSession.test.ts src/lib/server/admin/requireAdminIdentity.test.ts` exit 0: `Test Files  5 passed (5)`, `Tests  354 passed (354)`. The pre-existing forged-token case of supabaseDataWriter.test.ts is among them.
- Count test, verbose (`--reporter=verbose` over getUserRoundTrip.test.ts and dataProvider.test.ts):

```
 ✓ src/lib/api/dataProvider.test.ts > resolveAdapterConfig — every arm is named, and the fourth is a throw > takes the request-scoped client from the `locals` arm 1ms
 ✓ src/lib/api/dataProvider.test.ts > resolveAdapterConfig — every arm is named, and the fourth is a throw > forwards the request's own verification from the `locals` arm, and no other arm carries one 1ms
 ✓ src/lib/api/dataProvider.test.ts > resolveAdapterConfig — every arm is named, and the fourth is a throw > takes the finished client from the `client` arm 0ms
 ✓ src/lib/api/dataProvider.test.ts > resolveAdapterConfig — every arm is named, and the fourth is a throw > reads the `browser` discriminant rather than falling through to it 0ms
 ✓ src/lib/api/dataProvider.test.ts > resolveAdapterConfig — every arm is named, and the fourth is a throw > forwards the locales on every arm, so the mixin fallback is live rather than dead configuration 1ms
 ✓ src/lib/api/dataProvider.test.ts > resolveAdapterConfig — every arm is named, and the fourth is a throw > leaves the locales undefined when the caller names none, so the mixin defaults still apply 0ms
 ✓ src/lib/api/dataProvider.test.ts > resolveAdapterConfig — every arm is named, and the fourth is a throw > throws on a source naming no client, instead of handing back the shared browser client 1ms
 ✓ src/lib/api/adapters/supabase/getUserRoundTrip.test.ts > a protected request verifies its token once > makes one getUser() round trip for a Contestant App protected page 12ms
 ✓ src/lib/api/adapters/supabase/getUserRoundTrip.test.ts > a protected request verifies its token once > makes one getUser() round trip for an Admin App protected page 1ms
      Tests  9 passed (9)
```

- Full frontend unit suite `yarn workspace @openvaa/frontend test:unit` exit 0: `Test Files  340 passed | 1 skipped (341)`, `Tests  8901 passed | 33 skipped (8934)`.
- `yarn workspace @openvaa/frontend check` exit 0: `COMPLETED 3229 FILES 0 ERRORS 0 WARNINGS 0 FILES_WITH_PROBLEMS`.

## MUTANT (claim from getSession)

Mutant: on the `verifySession` path, `session` is read from `this.supabase.auth.getSession()` instead of from the verified pair (`user` still from the pair). Applied by `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/198-02/mutate.py`, run and restored in one locked shell (lock substitution per orchestrator ruling):

```
W=apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts; sha256sum $W > $S/writer.sha
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c "cd /home/user/vaa-wt/p198 && cp $W $S/writer.fixed && trap 'cp $S/writer.fixed $W' EXIT && python3 $S/mutate.py $W && yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts > $S/mutant.txt 2>&1; echo mutant_exit=\$?"
sha256sum -c $S/writer.sha
```

($S = the session scratchpad's 198-02/ directory.) Output: `mutant_exit=1`, `Tests  3 failed | 302 passed (305)`; all three verifySession cases fail, case (b) with the forged admin role, and case (c) resolves with `role: 'admin'`:

```
⎯⎯⎯⎯⎯⎯⎯ Failed Tests 3 ⎯⎯⎯⎯⎯⎯⎯
 FAIL  src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts > SupabaseDataWriter > getBasicUserData > with the request verification configured > rejects when the verification found no session, and reads no grants from storage
AssertionError: expected "vi.fn()" to not be called at all, but actually been called 1 times
Received:
  1st vi.fn() call:
    Array []
Number of calls: 1
 ❯ src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts:998:50
    996|         expect(verifySession).toHaveBeenCalledTimes(1);
    997|         expect(mockSupabase.auth.getUser).not.toHaveBeenCalled();
    998|         expect(mockSupabase.auth.getSession).not.toHaveBeenCalled();
       |                                                  ^
    999|         expect(mockSupabase.rpc).not.toHaveBeenCalled();
    1000|       });
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/3]⎯
 FAIL  src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts > SupabaseDataWriter > getBasicUserData > with the request verification configured > reads the role from the verified session's token, not from the forged token in storage
AssertionError: expected 'admin' to be 'contestant' // Object.is equality
Expected: "contestant"
Received: "admin"
 ❯ src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts:1009:29
    1007|
    1008|         const result = await verifiedWriter.getBasicUserData();
    1009|         expect(result.role).toBe('contestant');
       |                             ^
    1010|         expect(result.id).toBe('user-1');
    1011|         expect(mockSupabase.auth.getUser).not.toHaveBeenCalled();
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/3]⎯
 FAIL  src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts > SupabaseDataWriter > getBasicUserData > with the request verification configured > rejects a verification that answers a user without a session
AssertionError: promise resolved "{ id: 'user-1', …(9) }" instead of rejecting
- Expected
+ Received
- Error {
-   "message": "rejected promise",
+ {
+   "address": {
+     "state": "proved",
+   },
+   "email": "cand@test.com",
+   "id": "user-1",
+   "ownOrganizationId": null,
+   "ownOrganizationUnnamed": false,
+   "passwordSet": true,
+   "role": "admin",
+   "settings": {
+     "language": "en",
+   },
+   "termsOfUseAccepted": null,
+   "username": "cand@test.com",
  }
 ❯ src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.test.ts:1017:56
    1015|         const { verifiedWriter } = writerVerifyingWith({ session: null…
    1016|
    1017|         await expect(verifiedWriter.getBasicUserData()).rejects.toThro…
       |                                                        ^
    1018|         expect(mockSupabase.rpc).not.toHaveBeenCalled();
    1019|       });
⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[3/3]⎯
 Test Files  1 failed (1)
```

Restore confirmation: `sha256sum -c` printed `supabaseDataWriter.ts: OK` (the fixed file, byte-identical to before the mutant), and `git diff` of the file shows only the intended Task 2 change.

## Gates (after change)

- `yarn lint:check`: first run exit 1 on `simple-import-sort/imports` in the new `getUserRoundTrip.test.ts` (fixed with `eslint --fix`, imports reordered only). Second run exit 1 only at `@openvaa/supabase#typecheck`: `deno check` could not fetch `@supabase/supabase-js` from the registry (`invalid peer certificate: UnknownIssuer`), because turbo's strict env mode strips `DENO_CERT` (the proxy CA) from the task; no Edge Function file is touched by this plan. Third run `TURBO_ENV_MODE=loose yarn lint:check` exit 0 (adapter-boundary ESLint guard, `assert:adapter-casts`, `assert:no-session-in-loads`, `assert:comment-hygiene`, frontend typecheck `0 ERRORS`). The one frontend lint warning is in `IdentityProviderGate.svelte.test.ts`, not touched here.
- `yarn test:unit`: first run exit 1 in `@openvaa/dev-seed` `tests/integration/default-template.integration.test.ts` (2 cases: "An invalid response was received from the upstream server" and a zero rowcount, i.e. the shared local Supabase stack was unavailable mid-run; it was run without the stack lock), and turbo stopped before the frontend task. That file alone re-run under `flock -o "$HOME/.openvaa-e2e-v2.lock"`: `Tests  3 passed (3)`. Then `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c "cd /home/user/vaa-wt/p198 && yarn test:unit ..."` exit 0: `Tasks: 27 successful, 27 total`; dev-seed `1145 passed (1145)`; frontend `8901 passed | 33 skipped (8934)`.
- Hygiene grep over the added lines of the three source files (`D-[0-9]|\.planning|198-0|CR-[0-9]|[Pp]reviously|used to`): no match.
- `git diff --stat` over `hooks.server.ts`, `routes/contestant/(protected)/+layout.server.ts`, `lib/api/base/dataWriter.type.ts`, `lib/api/base/universalDataWriter.ts`: empty.
