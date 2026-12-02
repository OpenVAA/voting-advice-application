# 204 — frame-path fix (verification advisory A)

**Defect:** `safeFrames` admitted any same-origin path, so a frame whose script is the page document
(e.g. ` /en/contestant/candidate/<entity uuid>:31:12`) or a path with an `@` segment could reach the
`Client error` log line and the PostHog `$exception` event, against the operator docs' "never recorded:
the page's URL … route parameters, the locale".

**Fix (commit `3bf152326`, `fix(204): …`), in the shared scrubber used by both the browser reporter and `/api/client-error`:**

- `clientErrorReport.ts` `FRAME_PATTERN`: the path must end in a script extension
  (`.js|.mjs|.cjs|.ts|.mts|.cts|.jsx|.tsx|.svelte`) before `:line:column`; any other frame is dropped.
  `[`/`]` are admitted (SvelteKit route file names, the scrubber's own placeholders). The browser
  already strips Vite's `?query` before the pattern is tested.
- `scrub.ts` `safeFrames`: each kept frame's path is redacted with the existing JWT and UUID rules and
  a per-segment email rule (`[^/\s@]+@[^/\s@]+`, so `/@fs/` and `/@scope/` survive). The generic
  20-char run and digit rules are not applied to paths (they would eat `_app/immutable/chunks` and
  build hashes). Output is again of `FRAME_PATTERN`'s form, so the server's re-scrub is a no-op
  (asserted).

**Tests first, seen red (5 failed / 62 passed in `scrub.test.ts`), then green:**
page path with a uuid dropped; page path with `matti@example.fi` dropped; `.css` path dropped;
control: five script frames (`/_app/immutable/...js`, `/node_modules/@sveltejs/...js`,
`/@fs/.../index.mjs`, `/src/routes/candidate/[id]/+page.svelte`, `/src/lib/x.ts`) kept intact;
id/email/JWT in a script path redacted and idempotent.

**Gates:** frontend unit suite 373 files / 10138 passed (33 skipped, unchanged); `yarn workspace
@openvaa/frontend check` 0 errors 0 warnings; eslint + prettier clean on the three touched files.
Operator docs unchanged: they already say "at most five frames of the app's own scripts", which now holds.

**E2E (targeted, clean tree at `3bf152326`):** `tests/e2e-runs/waveB-204-frames-green`, wrapper exit 0,
`client-error-reporting` 5/5 passed (+4 setup/teardown), 0 failed / flaky / did not run, no void marker.
Test-count delta against the last full run (872/872): 0; titles unchanged. The probe errors carry no
script frames in this run or in `waveB-204-03-green` / `waveB-final-full` (their `Client error` lines
have no `stack`), so the E2E proves the pipeline is unbroken; the frame filter itself is proven by the unit tests.
