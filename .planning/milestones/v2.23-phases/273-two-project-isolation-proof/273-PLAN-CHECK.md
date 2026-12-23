# Phase 273 — Plan Check

**Checked:** 2026-12-21 against tip `6e751be67` (plans 273-01..06, CONTEXT, OPERATOR-ROUND, RESEARCH, VALIDATION; ROADMAP § 273/274; REQUIREMENTS RES-05; CLAUDE.md). Read-only; spot-checked against the code.
**Verdict: REVISE.** 2 blockers, 6 warnings, 6 info. Both blockers are automated `<verify>` commands that fail when the work is done correctly. Each is a one-line fix. Coverage, decisions, waves, plant design and close scope are sound.

## Goal-backward coverage

| Must be true | Plan / task | Status |
|---|---|---|
| SC1: host-mode preflight H1/H2/H3, aborts naming both ids | 01 T1 (unit), T2 (global setup), T3 (W1–W3 on a real server) | Covered; T1 and T3 verifies broken (B1, B2) |
| SC1: single mode unchanged | 01 T1 (byte-move plus pinned literals), T3 run 5, 06 run 1 | Covered |
| SC2: data and settings under bursts | 03 test (1), P1 | Covered |
| SC2: overrides | 03 test (2), P1/P3 | Covered |
| SC2: default locale and subset | 03 tests (3)/(4), P2 | Covered |
| SC2: admin gates, including `projectChoices` (S3 (b)) | 04 T1 (unit plus control), T2 test (6), P4 | Covered |
| SC2: ticket in its own project, own queue, own admins' notices, central link (270.1 hand-over, ROADMAP:308) | 05 test (7), P5 | Covered |
| SC3: five plants, each red in its own run, green without them (S2) | 03 T2, 04 T2, 05 T2 | Covered; red verifies are weak (W3) |
| SC3: full run moved to 274 with a dated note (S1) | 06 T3 | Covered |
| RES-05 in `requirements:` of every plan | 01–06 | Yes |

**Spot-checks that held up:**
- `global-setup.ts:33-69`, `:86`: the plan's description of the preflight is correct.
- `servedProject.ts` has no imports. `preflight.ts:82` has no import side effects.
- `e2e-run.sh`:
  - step 5a is at `:1679-1684`;
  - the spawn is at `:1720`;
  - `E2E_FRONTEND_HOST_MODE` is set and unset at `:1793/1796`;
  - the exit 6 path is at `:1841-1861`;
  - the downstream refusals are at `:833/:845`.
- Code the plants and H3 rely on:
  - `projectResolutionHandle.ts:70-79` gives a bare 404 for a deployment host or an unmapped host (`refuse.ts`: `new Response(null)`);
  - `/` is in the `/(voters)` tenant class;
  - `localhostResolution.isLabelledLocalhost` accepts `preflight-<hex>.localhost`;
  - `projectLocales.ts:85` `entryOf(reader.projectId)`;
  - `requestScope.ts:17-19`.
- `namedProjectHandle.ts:72-79`, and `projectChoicesFor` with its admin-shape filter at `+layout.server.ts:123`.
- `SupportForm.svelte:98` files for `page.data?.projectId` first, so P5 reaches the filing path (A4 holds by reading). Under P4 the protected layout answers `{admitted:false}` for α on B (`+layout.server.ts:68`), not a bare 404, so the exact assertion bites (A3 holds by reading).
- Helpers, fixtures and paths all exist:
  - `support-throttle-clear.psql`, `supportForm`/`supportQueue`/`supportNotify` fixtures;
  - `centralOriginFromEnv`, `supabaseUrl`, `supabasePublishableKey`, `readServedLocales`;
  - `removeUsersByEmailPrefix` (prefix `e2e-273-` is exactly the 8-character minimum);
  - `api/admin/[[project=uuid]]/jobs/active`;
  - the docs testing page, `E2E-EXPECTED.json`, and the `272-close-*` run directories.
- Waves 1→6 are linear and acyclic. No two plans in one wave share a file. Every plan has 2–3 tasks.
- No product source is committed. Plants exist only as patch files. No env-flag seam, which matches S2 and D5 (c).
- Close scope matches the change footprint: global setup runs on every path; `servedProject.ts` is imported by `central-bank-id.scratch.spec.ts` (run at close) and `deployedTarget.ts` (unit-covered). The config change only touches host-mode-gated lists and guard texts, and the listing is checked at 1199.

## BLOCKERS

**B1. [task_completeness/verify] 273-01 Task 3 checks `exit = 6`, but `exit` holds Playwright's status, not the wrapper's.**
- Evidence:
  - `e2e-run.sh:1817` writes `echo "$PW_STATUS" > "$RUN_DIR/exit"` before the preflight verdict.
  - The `exit 6` comes later (`:1853`, `:1861`).
  - The wrapper's own status goes to `wrapper-exit` (`:1380`).
  - A global-setup abort makes Playwright exit 1, so each W1–W3 run has `exit = 1` and `wrapper-exit = 6`.
- Effect: `273-01-PLAN.md:210` (`test "$(cat tests/e2e-runs/$d/exit)" = 6`) fails on three correct aborts. The "Expected: exit 6" column (`:201-203`) and VALIDATION's run table (`:63-65`) will be recorded from the wrong file.
- Fix: in the verify and the table, use `wrapper-exit` = 6 and `exit` = 1, plus `preflight-failures` ≥ 1 and `preflight-successes` = 0.

**B2. [task_completeness/verify] 273-01 Task 1's body-diff check also captures the new `assertServedProjectByHost`.**
- Evidence: `273-01-PLAN.md:149` and `:153` use `sed -n '/^export async function assertServedProject/,/^}/p'`. That regex also matches `export async function assertServedProjectByHost(` (the interface at `:85`). sed prints both function bodies, so `grep -c '^[<>]'` is far above 2 and the verify fails on a correct move.
- Fix: anchor both ranges on the open paren:
  - `/^export async function assertServedProject(/,/^}/p`
  - `/^async function assertServedProject(/,/^}/p`

## WARNINGS

**W1. [scope/test design] Under P3, test (1) can go red, but the plan says it must stay green; the plan's own rule then forces a stop.**
- Evidence:
  - `273-03-PLAN.md:85` has `servedAs` fail when "the other project's tag [is] present anywhere".
  - Test (2)'s `dynamic.appName` override carries the same tag (`TWOPROJ-<P>-273 <locale>`, D-07) and is rendered in the title of every `/` answer.
  - P3 shares `overrides` across concurrent requests, so A's tag can appear in B's `/` answer in test (1).
  - The P3 row says "Expected green (0), (1)" (`:120`; VALIDATION `:72`), and `:122` says a red in a must-be-green test is "a defect … root cause before going on".
- The same applies to P2 and test (1) unless the election-name tag is written in every locale of the pool: under P2, B is served in `en`.
- Fix (either one):
  - use a separate token for the override text (e.g. `APPNAME-A-273`), check data and settings tags only in test (1), and write the election tag in all four locales; or
  - mark (1) as "may go red" under P2 and P3.

**W2. [key_links/test data] γ's "admin of both" can silently become an account admin, which breaks the landing in test (6).**
- Evidence:
  - `SupabaseAdminClient` has no public way to add a project grant to an existing user. `insertGrant` is private (`supabaseAdminClient.ts:1442`); the public options are `grantAccount` (`:1027`) and `grantGlobal`.
  - `273-02-PLAN.md:103` tells the executor to "pick the one the client supports".
  - `ensureProject` attaches A and B to the default account `…0001` (`packages/dev-seed/src/supabaseAdminClient.ts:695`), which also holds the default project `…0001`.
  - An account grant would make γ an admin of `…0001` too, which changes γ's landing (D-10 test (6) expects A) and the choices.
- Fix: require γ's B grant to be a project-scope admin row. Use a second `forceRegisterAdmin` only if it handles an existing user; otherwise use a service-role insert into the grants table, local to the spec. Never `grantAccount` or `grantGlobal`.

**W3. [verification] Plant red runs are only checked for existence, not for which test failed or why.**
- Evidence: `273-03-PLAN.md:126`, `273-04-PLAN.md:113` and `273-05-PLAN.md:107` only run `ls -d tests/e2e-runs/<red dir>*`. A plant run that stayed green, or failed for an unrelated reason (sign-in, timeout), passes these verifies.
- Fix: use `tests/scripts/e2e-spec-verdict.mjs`. Example for P1:
  - `node tests/scripts/e2e-spec-verdict.mjs tests/e2e-runs/273-03-p1-root-load-cache-red --failed-test "data and settings never cross" --failure-contains "answers crossed" --failed-test "translation overrides" --passed-test "both projects are served" …`
  - Add the analogous flags for P2, P3, P4 (`--failed-test "admits each admin"`) and P5.
  - The script also fails on did-not-run tests.

**W4. [verification] Green runs never check `wrapper-exit` or the test counts.**
- Evidence: 273-02 `:118`, 273-03 `:126`, 273-04 `:113`, 273-05 `:107` and 273-06 `:100` check only `exit` = 0, the void marker and the posture.
- What that misses:
  - a wrapper exit 9 (stack not restored), a failure under CLAUDE.md;
  - skipped or missing tests (Playwright exits 0 when tests are skipped).
- The acceptance criteria require "7 passed, 0 did not run", but nothing checks that.
- Fix: in each green verify, add:
  - `test "$(cat <dir>/wrapper-exit)" = 0`;
  - `grep -qx "observed_expected=<N>" <dir>/env-posture.txt`, `observed_unexpected=0` and `observed_skipped=0`;
  - or `e2e-spec-verdict.mjs <dir> --passed two-project-isolation.scratch.spec.ts`.

**W5. [scope] Plant runs are the first runs of tests (1)–(5); a test broken on the clean tree reads as plant evidence.**
- Evidence: 273-03 Task 1 makes no E2E run (`:96`). Task 2 runs P1, P2 and P3 before the first green run (`:117-121`). If, say, the contact or election tag is not in the SSR document, test (1) is red under P1 for that reason and counts as P1's red. This only shows at run 4, and the P1 to P3 records are then stale.
- Fix: either make the green run first (rows 4 then 1–3, adding one more green after any test change), or rely on W3's `--failure-contains` to tie each red to its crossed-count message. Apply the same ordering logic to 273-04 and 273-05.

**W6. [research_resolution] The RESEARCH heading is `## Open Questions (★ answers)`, not `(RESOLVED)`.**
- Evidence: `273-RESEARCH.md:589`. Every question has a ★ answer that CONTEXT D-01..D-16 and OPERATOR-ROUND adopt, so in substance they are resolved.
- Fix: retitle to `## Open Questions (RESOLVED)` and mark each "RESOLVED: ★ (CONTEXT D-xx)".

## INFO

- **I1.** P3 cannot change `data-default-locale` or `data-locales`: `renderHtmlRoot` reads `event.locals` (`hooks.server.ts:153-162`), not the i18n scope. P3 reaches overrides, and perhaps `lang` through the strategy. VALIDATION `:44-45` lists P3 as the control of (3)/(4); test (2) is P3's real target. The plan's "at least one of (2)–(4)" is still right; align VALIDATION.
- **I2.** In 273-04 Task 1, `makeEvent` hard-codes `projectId: 'proj-1'` and the `project` param (`layout.server.test.ts:108-131`). γ's "request project B" case needs the executor to extend `makeEvent` or set `event.locals.projectId`. The interface (`273-04-PLAN.md:57`) implies a project param already exists.
- **I3.** 273-01 Task 2 uses one `getHtml` with `redirect: 'manual'` for every check (`:172`), while D-03 says `'follow'` for H2. At `/` no redirect occurs, so the behaviour is the same, but record the deviation or follow D-03.
- **I4.** OPERATOR-ROUND `:128` says "Answers applied" is filled in that file by 273-01 Task 1. The plan writes it to the SUMMARY, and the OPERATOR-ROUND file is outside `files_modified`. Pick one.
- **I5.** 273-01 Task 1 acceptance requires `grep -c PUBLIC_PROJECT_ID servedProject.ts` = 1. A TSDoc or a test-facing comment for `assertServedProjectByHost` saying "never `PUBLIC_PROJECT_ID`" would trip it. Phrase it as a check limited to code lines, or keep the name out of the new TSDoc.
- **I6.** Under P5, the global-setup GET primes the cache with the suite project, so test (7)'s tickets land in the suite project (not A). It is still red as intended. The tickets are left there with their markers until a support-spec teardown, which is harmless (the canonical specs count by marker and reference). Note it in the P5 record. 273-06 is `autonomous: false` with only `auto` tasks; that is consistent with "orchestrator-owned" but has no checkpoint task.

## Structured issues

```yaml
issues:
  - plan: "273-01"
    dimension: task_completeness
    severity: blocker
    task: 3
    description: "Verify reads tests/e2e-runs/<W-run>/exit = 6, but exit holds Playwright's status (1 on a global-setup abort); the wrapper's 6 is in wrapper-exit (e2e-run.sh:1817 vs :1380/:1853)."
    fix_hint: "Check wrapper-exit = 6 and exit = 1, preflight-failures >= 1, preflight-successes = 0; fix the expected-table and VALIDATION wording."
  - plan: "273-01"
    dimension: task_completeness
    severity: blocker
    task: 1
    description: "Body-diff sed range /^export async function assertServedProject/ also matches assertServedProjectByHost, so the diff count is far above 2 on a correct move."
    fix_hint: "Anchor on the open paren: /^export async function assertServedProject(/ and /^async function assertServedProject(/."
  - plan: "273-03"
    dimension: verification_derivation
    severity: warning
    task: 2
    description: "Test (1) treats 'other project's tag anywhere' as crossed while the appName override (rendered on every page) carries the same tag; under P3 (and P2 if the election tag is not in every locale) test (1) can go red, but the plan says it must be green and a red there stops the plan."
    fix_hint: "Separate override token from data tag, write election tag in all pool locales; or mark (1) 'may go red' under P2/P3."
  - plan: "273-02"
    dimension: key_links_planned
    severity: warning
    task: 2
    description: "gamma's second grant: the only public existing-user grant methods are grantAccount/grantGlobal; A and B are in the default account …0001 (with the default project), so an account grant changes gamma's landing and choices."
    fix_hint: "Require a project-scope admin grant row for gamma on B (service-role insert local to the spec); forbid grantAccount/grantGlobal."
  - plan: "273-03, 273-04, 273-05"
    dimension: verification_derivation
    severity: warning
    description: "Plant red-run verifies only check the directory exists; a run that stayed green or failed for another reason passes."
    fix_hint: "Use tests/scripts/e2e-spec-verdict.mjs with --failed-test/--failure-contains for the must-be-red tests and --passed-test for the must-be-green ones."
  - plan: "273-02, 273-03, 273-04, 273-05, 273-06"
    dimension: verification_derivation
    severity: warning
    description: "Green-run verifies check only exit (Playwright's status); wrapper-exit (9 = stack not restored) and counts/skips are not checked."
    fix_hint: "Add wrapper-exit = 0 and observed_expected=N / observed_unexpected=0 / observed_skipped=0 from env-posture.txt (or e2e-spec-verdict --passed)."
  - plan: "273-03"
    dimension: task_completeness
    severity: warning
    task: 2
    description: "Tests (1)-(5) are first executed under plants; a test red on the clean tree would be counted as plant evidence until run 4."
    fix_hint: "Green run first (then plants), or tie each red to its crossed-count message via --failure-contains."
  - plan: null
    dimension: research_resolution
    severity: warning
    description: "273-RESEARCH.md:589 '## Open Questions (★ answers)' lacks the (RESOLVED) marker although CONTEXT adopts every ★."
    fix_hint: "Retitle to '## Open Questions (RESOLVED)' and mark each RESOLVED with its D-xx."
  - plan: null
    dimension: verification_derivation
    severity: info
    description: "P3 cannot change data-default-locale/data-locales (rendered from event.locals, hooks.server.ts:153-162); VALIDATION lists P3 as control of (3)/(4)."
    fix_hint: "Name test (2) as P3's primary target in VALIDATION."
  - plan: "273-04"
    dimension: task_completeness
    severity: info
    task: 1
    description: "makeEvent hard-codes projectId 'proj-1'; the gamma-on-B case needs an extension the interface implies exists."
    fix_hint: "State that makeEvent gains a project argument (or set event.locals.projectId)."
  - plan: "273-01"
    dimension: context_compliance
    severity: info
    task: 2
    description: "One getHtml with redirect 'manual' for H2, while D-03 says 'follow' for H2; no behavioural difference at /."
    fix_hint: "Follow D-03 or record the deviation."
  - plan: "273-01"
    dimension: task_completeness
    severity: info
    task: 1
    description: "OPERATOR-ROUND says Answers applied is filled in that file; the plan writes it to the SUMMARY (the file is outside files_modified)."
    fix_hint: "Pick one location."
  - plan: "273-01"
    dimension: task_completeness
    severity: info
    task: 1
    description: "grep -c PUBLIC_PROJECT_ID = 1 acceptance would trip on any mention in the new function's TSDoc."
    fix_hint: "Keep the name out of the new TSDoc, or restrict the check."
  - plan: "273-05"
    dimension: verification_derivation
    severity: info
    task: 2
    description: "Under P5 the cache is primed by global setup with the suite project, so (7)'s tickets land in the suite project; still red as intended, leftover tickets harmless."
    fix_hint: "Note in the P5 record."
```

## Recommendation

Fix B1 and B2 in 273-01 (two verify lines and the expected-table wording) and address W1–W5. The fixes are local edits; no plan needs restructuring. After that the plans will deliver RES-05 and SC1–SC3, with SC3's full run moved to 274 as the operator decided.

---

## Re-check (revision 1)

**Checked:** 2026-12-21 against `93214430c` ("plans revised after the plan check (revision 1)"). I re-read every `<automated>` verify and the changed task bodies of 273-01..06, CONTEXT § Revision 1, VALIDATION and RESEARCH. Read-only.

**Verdict: PASS.** 0 blockers, 1 warning, 2 info. Every earlier finding is resolved. The remaining warning is one predictable verify expectation; the plan already has a procedure that handles it, but editing it now saves a red-run cycle.

### Earlier findings

| Finding | Status | Evidence |
|---|---|---|
| B1 | Resolved | 273-01 `:212` checks `wrapper-exit` = 6, `exit` = 1, `preflight-failures` ≥ 1 and no `E2E SERVED PROJECT OK`. VALIDATION `:39`, `:63-65` agree. |
| B1 deviation (`preflight-successes` = 1 in an abort) | **Correct** | `global-setup.ts:83-86` calls `assertServedApp` first. It prints `` `${SUCCESS_HEADLINE} …` `` (`preflight.ts:382`, `SUCCESS_HEADLINE = 'E2E PREFLIGHT OK'` at `:89`) before `assertServedProject` runs. The wrapper counts `PREFLIGHT_OK_HEADLINE='E2E PREFLIGHT OK'` (`e2e-run.sh:104`, `:1844`). So a served-project abort gives successes = 1 and failures ≥ 1; the failures test (`:1851`) wins and the wrapper exits 6. The check's suggestion "successes = 0" was wrong. The verify sensibly does not pin successes and uses the absence of `E2E SERVED PROJECT OK` instead. |
| B2 | Resolved | 273-01 `:155`: both sed ranges are anchored on `assertServedProject(`. |
| W1 | Resolved | There are now three tokens: data `TWOPROJ-<P>-273` in election names in every locale, contact `contact-<p>-273`, and override `APPNAME-<P>-273 <locale>`. `servedAs` never reads override tokens (273-03 `:85`). Test (1) therefore stays green under P2 and P3 for the right reason. |
| W2 | Resolved | 273-02 `:113`: γ gets A by `forceRegisterAdmin` and B by a spec-local insert into `grants` (`insertGrant` writes `grants`, `supabaseAdminClient.ts:1442`; `getAuthUserByEmail` exists at `:1313`). `grantAccount`/`grantGlobal` are forbidden and γ's two rows are asserted. |
| W3 | Resolved | Every red run is judged by `e2e-spec-verdict.mjs` with `--failed-test` and `--failure-contains` / `--passed-test`. I checked each flag set against the script's rules (`--passed-test` requires *every* matching title to pass; unexpected reds fail the run). The bare `--failed-test "never cross"` in P3 and P5 correctly admits the optional reds, while `--passed-test "data and settings never cross"` still pins (1). Every failure text named is produced by an assertion message the plans define: `answers crossed`, `bare 404`, `lands in its own project`, `e2e-273-a.localhost`. |
| W4 | Resolved | Every green verify checks `wrapper-exit` 0, `exit` 0, `observed_expected` (exact in 273-01, ≥ elsewhere for the D-05 fallback), `observed_unexpected=0`, `observed_skipped=0`, and the bare verdict. The `272-close-*` runs show `observed_skipped=0` for all three 272 projects, so the gate is satisfiable. |
| W5 | Resolved | In 273-03, 04 and 05 the green run comes first. A test change repeats the green run (`…-2`), and the verifies select the latest suffix with `sort -V`. |
| W6 | Resolved | `273-RESEARCH.md:589` now reads `## Open Questions (RESOLVED)`. |
| I1–I6 | Resolved | VALIDATION names (2) as P3's target. `makeEvent` is extended (273-04 T1). D-03's redirect modes are followed. "Answers applied" is in OPERATOR-ROUND, which is now in `files_modified`. The `PUBLIC_PROJECT_ID` check is scoped to the host-mode body. The P5 suite-project landing is expected and recorded. |

### Remaining

**W-R1 (WARNING). Under P1, test (5) is required red, but it will most likely stay green.**
- The P1 row and verify (273-03 `:118`, `:126`) pass `--failed-test "the hydrated pages never cross"`. Neither `--failure-contains` nor an allowance helps: `--failed-test` requires at least one matching test to fail.
- Why (5) stays green under P1:
  - P1 skips the server's reads once the cache is filled (by global setup's request, with the suite project's data). B's document therefore embeds no fetched responses for those reads.
  - In the browser, `routes/+layout.ts` runs again in a fresh document with an empty module cache. It reads B's own customization over the network (`data.projectId` is B's, from the uncached server load) and sets B's overrides.
  - Svelte 5.57 repairs mismatched text on hydration: `set_text` seeds its cache from the SSR `nodeValue` and rewrites it when the client value differs (`node_modules/svelte/src/internal/client/render.js:46-53`).
  - So `<title>` (`MainContent.svelte:62`, `t('dynamic.appName')`) becomes `APPNAME-B-273 …` after hydration, and a polling `toHaveTitle` passes.
  - `lang` and the switcher are not cached by P1 (`+layout.ts:23-26` takes them from the server load).
- Contrast:
  - Under P2, (5) is red deterministically: `data.defaultLocale` and `data.locales` come from the unkeyed memo.
  - Under P5, (5) is red deterministically: `data.projectId` is the suite's, so the client reads the suite's data.
- The plan's rule "a row's expectation is changed only with the measured reason recorded" (`:122`) catches it, but the first P1 run's verify will then fail on a correct tree.
- Fix (one edit to the P1 row and its verify): move (5) to P1's must-be-green set (`--passed-test "the hydrated pages never cross"`), with the reason that the hydrated client re-reads its own project's data, so P1 is a server-render leak. Keep (5) red for P2. Update VALIDATION `:46` to "plants P2, P5".

**I-R1 (INFO).** The P1 interface still says "the first request's … reused"; as with P5, global setup's request primes the cache with the suite project. Tests (1) and (2) go red because the own token is missing, not because the other project's token is present. That is still a cross-project leak, and the reds still carry `answers crossed`. Say so in the P1 record, as 273-05 does for P5.

**I-R2 (INFO).** Under P5, (6) is pinned green (`--passed-test "admits each admin to their own projects only"`). By reading, that holds: the landings and the 404s come from `namedProjectHandle`, which does not read the root data. But γ's `/admin/<B>` home renders with the suite project's root data under P5. Assert (6)'s γ-on-B check only on status and URL, not on project-specific content, or this pin will break.

### Recommendation

PASS. The plans will deliver RES-05 and SC1–SC3, with SC3's full run moved to 274. Applying W-R1 before execution is recommended (a one-line verify change in 273-03 Task 2 and one VALIDATION cell); otherwise the executor will meet it at the P1 run and use the plan's measured-reason procedure.
