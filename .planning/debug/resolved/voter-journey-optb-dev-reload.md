---
status: resolved
trigger: "207-15 targeted run 207-15-perm-candidate-editing-7: voter-journey 'full voter journey end-to-end', step 'skip the Opt-A category, and the deselected Opt-B category never appears' — after Skip on Opt-A the next intro was '[qg-opin-opt-b-Skipped] Optional Opinion Questions B · 1 question' (21 polls / 2 s). Host load ~15-19. Green in 207-final-full-4."
created: 2026-12-10T17:20:00Z
updated: 2026-12-10T19:15:00Z
---

## Current Focus

bug_class: Mandelbug — environment-triggered (a dev-server full reload the test never asked for), deterministic from the reload onward
known_pattern_candidate: "voter-journey-category-intro — the same assertion and received text, 2026-10-10: a page reload re-seeds the in-memory category selection; that time the reload came from a host sleep closing the Vite socket"
hypothesis: CONFIRMED in isolation (E1, E3) — late FSEvents notices of SvelteKit's own start-up writes make Vite full-reload every open page; the reload re-seeds the voter's in-memory category selection.
test: E2E red/green with an uncommitted probe (byte-identical rewrite of client/app.js just before the Opt-A skip): R1 without the fix, R2 with it; then R3 the plain spec with the fix
expecting: R1 red with the Opt-B intro and a 'page reload' in devserver.log; R2 green, devserver.log shows the event reached Vite (DEBUG=vite:hmr '[file change]') and no reload; R3 green
next_action: none — resolved; the fix held in the targeted run 207-15-perm-candidate-editing-8 and the phase-end full run 207-final-full-5

reasoning_checkpoint:
  hypothesis: "The walk met Opt-B because the page was reloaded under it at 17:01:06Z. The reload was a Vite full-reload sent for .svelte-kit/generated/dev files that the dev server itself wrote at 17:00:43Z after `dev:clean`; macOS delivered their creation notices to Vite's watcher 8 s and 23 s late under load 14-19, Vite treats every notice for a served module without an accepting boundary as a change, and the reload re-seeds `#selectedQuestionCategoryIds` (plain $state) with every category."
  confirming_evidence:
    - "Trace: document GET of the question page at 17:01:06.289Z, new Vite socket 17:01:06.651Z, no connection-lost line (the reload was server-sent)."
    - "devserver.log: '19.01.06 [vite] (client) page reload .svelte-kit/generated/dev/client/nodes/61.js' / app.js / env/public/client.js in that second."
    - "stat: those files have birth = mtime = ctime = 19:00:43 — no write and no metadata change after the start-up sync."
    - "E1: in isolation, start-up writes at 38.2 s produce watcher notices at 41.0 s and Vite full-reloads for every served one."
    - "E3: a byte-identical rewrite of served client/app.js, notice 12.5 s late, reloads a held page; with the plugin it does not, while real changes still reload."
  falsification_test: "R1 (probe, no plugin) green, or R2 (probe + plugin) red with a reload in devserver.log; or a devserver.log of R2 without the '[file change]' line (the notice never reached Vite, so the green says nothing)."
  fix_rationale: "The defective link is Vite answering a notice whose content is unchanged with a full reload. SvelteKit writes a generated file only when its content changes, so such a notice is never a change; dropping exactly those hot updates removes every reload of this class (late start-up notices, repeated notices, identical rewrites) and keeps every real one, which the route-add path depends on."
  blind_spots: "Which FSEvents mechanism delays the notices is not observed (fseventsd lag under host I/O is the reading). The late mass reloads 12-15 min into runs -2 and -4 were not examined at the time; if another process wrote DIFFERENT content into generated/dev during those runs, the plugin rightly lets that reload through, and that would be a separate hazard. The plugin covers only .svelte-kit/generated; a late notice for an unchanged source file would still give an HMR update."
  candidate_causes:
    - "environment: FSEvents notices delivered seconds late on a busy host — CONFIRMED as the trigger (E1, E3, red run)"
    - "config: the wrapper's `dev:clean` makes every generated file new at each start — CONFIRMED as the precondition; left as is (a cache reset the wrapper wants)"
    - "code (dev tooling): Vite full-reloads on a notice whose content is unchanged — CONFIRMED as the link, FIXED by the plugin"
    - "code (product): the category selection is plain $state, re-seeded on reload — CONFIRMED as a link; a documented design choice, not changed"
    - "code (product/test): the skip handler computing 'next category' from a stale list, or the test advancing before the deselection commits — ELIMINATED: the trace shows a document reload, and the earlier session's snapshots show the deselection reaches state (12 → 11 questions) before any reload"
    - "environment: another process syncing the project into generated/dev — ELIMINATED for run -7 (ctime unchanged); unexamined for runs -2/-4"
  and_gate: "Yes. A late notice AND a dev server that reloads on an unchanged notice AND state that does not survive a reload. Removing the middle link removes the reload itself, which also protects every other in-memory state of every page under test."

## Symptoms

expected: after Skip on the Opt-A category intro, the walk shows the "Opinion Questions for Regional Elections Only" intro; Opt-B (deselected on the questions intro) never appears.
actual: the intro shown is "[qg-opin-opt-b-Skipped] Optional Opinion Questions B  1 question", stable for 21 polls over 2000 ms.
errors: |
  Error: expect(locator).toHaveText(expected) failed
  Locator: getByTestId('voter-questions-category-intro')
  Expected pattern: /Opinion Questions for Regional Elections Only/i
  Received string:  "[qg-opin-opt-b-Skipped] Optional Opinion Questions B  1 question"
  Timeout: 2000ms
reproduction: one occurrence, tests/e2e-runs/207-15-perm-candidate-editing-7 (targeted, --no-watch, FRONTEND_PORT=5273, load 14-19)
started: 2026-12-10 17:01Z; same test green in 207-final-full-4 (1018/1018) on a quieter host

## Eliminated

- hypothesis: the skip handler or a derived block list computes "next category" from a stale selection (a destructured accessor, a derived list read before the deselection settled, a persisted-store write racing the navigation)
  evidence: the red run's trace shows a full document load of the page at 17:01:06.289Z between the deselection and the skip; a stale in-page computation would not refetch the document. With the reload removed (R2, R3) the same walk is green under the same load.
  timestamp: 2026-12-10T17:28:00Z

- hypothesis: the test advances before the deselection is committed, in a way a real user could not
  evidence: the deselection is followed by eight answered questions before the skip; the selection is lost only across the reload (R1 probe: reload → Opt-B; R2 same probe without reload → green).
  timestamp: 2026-12-10T17:46:00Z

- hypothesis: another process in this checkout (vitest, svelte-kit sync, a build) rewrote the generated files during run -7
  evidence: birth = mtime = ctime = 19:00:43 local for every file reported at 19:01:06; `svelte-kit sync` writes only types and `node_modules/$app`, and frontend vitest does not load the SvelteKit plugin. (Runs -2/-4's late mass reloads were not examined at the time; their shape matches the repeated batches seen in R1.)
  timestamp: 2026-12-10T17:32:00Z

- hypothesis: a socket loss from a host sleep (the 2026-10-10 mechanism)
  evidence: no "[vite] server connection lost" line in the red trace; the reload was server-sent ("(client) page reload" in devserver.log in the same second).
  timestamp: 2026-12-10T17:28:00Z

## Evidence

- timestamp: 2026-12-10T17:25:00Z
  checked: .planning/debug/voter-journey-category-intro.md (2026-10-10, same assertion and received text)
  found: that failure was a full page reload by Vite's dev client after a host sleep closed its socket; `#selectedQuestionCategoryIds` in voterContext.svelte.ts is plain `$state` ("not persisted", deliberately) and is re-seeded with every category after a reload. The "[qg-opin-opt-b-Skipped]" prefix is the seed's own category name (the `[<id>]` label the spec pins gauges by), not a debug label.
  implication: a reload under the walk produces exactly this failure. Look for a reload first.

- timestamp: 2026-12-10T17:28:00Z
  checked: the trace of the red test (tests/playwright-results/voter-journey-voter-journey-full-voter-journey-end-to-end-voter-journey/trace.zip), document and websocket requests
  found: documents only at 17:00:54-17:00:57Z (the test's own goto's), then a document GET of the question page the walk was on at 17:01:06.289Z, followed by a new Vite socket at 17:01:06.651Z. No "[vite] server connection lost" console line this time.
  implication: OBSERVED — the page was reloaded under the walk at 17:01:06Z, without a socket loss: the reload was sent by the server.

- timestamp: 2026-12-10T17:30:00Z
  checked: tests/e2e-runs/207-15-perm-candidate-editing-7/devserver.log
  found: "19.01.06 [vite] (client) page reload .svelte-kit/generated/dev/client/nodes/61.js", app.js, matchers.js, env/public/client.js, plus (ssr) page reloads of server.js, shared/error-template.js, env/config.js, env/public/server.js, env/private/server.js. An earlier batch at 19.00.51 (8 s after "ready"): (ssr) page reloads of the same server-side files and a (client) hmr update of +layout.svelte and eight layout components.
  implication: Vite's watcher reported changes to SvelteKit's generated files 8 s and 23 s after the server was ready, and the 23 s one was a client full-reload, in the second the page reloaded.

- timestamp: 2026-12-10T17:32:00Z
  checked: stat of apps/frontend/.svelte-kit/generated/dev/** (the tree of run -7, untouched since; no dev server running)
  found: birth = mtime = ctime = 19:00:43 for app.js, matchers.js, nodes/61.js, server.js, env/config.js, env/public/client.js, shared/error-template.js; atime 19:00:45-19:00:51. Only xattr com.apple.provenance.
  implication: nothing wrote to, renamed or changed the metadata of those files after the dev server's own start-up sync (ctime would have moved). The 19:01:06 events were not caused by another process syncing the project.

- timestamp: 2026-12-10T17:35:00Z
  checked: every devserver.log of the last 40 runs for "page reload .svelte-kit/generated"
  found: present in 8 of the 11 runs of 2026-12-10 (207-15-*: 8-15 s after ready, and also 12 min and 15 min after ready in -4 and -2); absent from 207-final-full-2/3/4, 207-13-*, 207-09-* and every older run. All of these runs start the server with `yarn dev:clean && yarn workspace @openvaa/frontend dev` (package_watcher=false).
  implication: late watcher events on the generated files are new today and frequent; they are harmless only while no page that holds in-memory state is open when they land.

- timestamp: 2026-12-10T17:29:00Z
  checked: EXPERIMENT E1 (scratchpad e1/run1) — `yarn dev:clean`, then `vite dev` with a temporary config (apps/frontend/vite.watchlog.config.ts, untracked) that adds one plugin logging every fs.writeFileSync under .svelte-kit/generated, every watcher event under .svelte-kit (with the file's mtime/atime/ctime at the event), and every full-reload Vite sends; one headless page held on / for 60 s. Load 7.4 at start, 17.7 at end.
  found: |
    SvelteKit writes every generated file at 17:27:38.13-38.34Z (app-manifest, client/nodes/0-67, app.js, matchers.js, shared/error-template.js, server.js, then env/*). Watcher ready 17:27:38.32Z.
    The watcher delivers raw FSEvents "created" for those same files at 17:27:41.02-41.10Z, 2.8 s after the writes; chokidar emits them as `change` for files (addDir for directories), with mtime = ctime = the write time.
    Vite answers with full-reload for every one already in a module graph: "(ssr) page reload" error-template.js, server.js, env/config.js, env/public/server.js, env/private/server.js at 17:27:41.11Z. The held page had not connected yet (its first SSR finished at 41.0), so no client reload was sent this time.
  implication: REPRODUCED in isolation, with no other process writing: the dev server's own start-up writes reach its watcher seconds late, and every late notice of an unchanged file is a full reload of the modules that hold it. The red run shows the same thing 8 s and 23 s late under load 14-19, when the voter-journey page was connected.

- timestamp: 2026-12-10T17:31:00Z
  checked: node_modules/vite/dist/node/chunks/node.js (8.3.8) handleHMRUpdate / updateModules / propagateUpdate; node_modules/@sveltejs/kit/src/core/sync/utils.js and exports/vite/dev/index.js (3.4.0)
  found: Vite runs the plugins' hotUpdate hooks before deciding; a module with no accepting boundary gives "page reload" + `full-reload`; propagation stops at a module that was never analyzed (`isSelfAccepting === undefined`), so only served modules can cause a reload. SvelteKit's write_if_changed compares with the file on disk and writes only when the content differs; SvelteKit sends no reload itself after a route add — it relies on Vite's watcher seeing its rewritten generated files.
  implication: a notice for a generated file whose content equals what was served is never a real change. Ignoring all watcher events for .svelte-kit/generated would break route-add reloads; filtering by content keeps them.

- timestamp: 2026-12-10T17:35:30Z
  checked: EXPERIMENT E3, before any fix (scratchpad e3/before-fix) — vite dev with the logging config, a page held on /, then (1) a byte-identical rewrite of the served .svelte-kit/generated/dev/client/app.js, (2) a real content change, (3) a restore
  found: |
    (1) rewrite 17:34:28.455Z → watcher `change` 17:34:40.923Z (12.5 s late) → FULL-RELOAD client → the held page fetched its document again 17:34:40.975Z.
    (2) change 17:34:48.531Z → event 17:34:49.839Z → reload. (3) restore 17:35:03.568Z → event 17:35:13.539Z (10 s late) → reload.
  implication: REPRODUCED the client half deterministically: a notice for a served generated file whose bytes did not change reloads every open page. On this host right now FSEvents notices arrive 1-12 s after the write.

- timestamp: 2026-12-10T17:37:30Z
  checked: E3 after adding apps/frontend/vite.ignoreUnchangedGenerated.ts (a dev-only `enforce: 'pre'` plugin: `transform` records each generated file's served content; `hotUpdate` drops the modules of a generated file whose content on disk equals it) to vite.config.ts (scratchpad e3/after-fix)
  found: |
    (1) identical rewrite 17:36:34.531Z → `change` 17:36:44.960Z (10.4 s late) → no full-reload, no document fetch, no page navigation.
    (2) content change → event 17:36:59.026Z → reload (kept). (3) restore → event 17:37:14.014Z → reload (kept).
    E1 after the fix (cold start, scratchpad e1/after-fix): the start-up notices arrived 1.1 s late, before the first page, so that run says nothing either way.
  implication: the plugin removes the spurious reload and keeps the real ones, including the route-add path (a regenerated manifest is a content change).

- timestamp: 2026-12-10T17:39:00Z
  checked: `npx vitest run vite.ignoreUnchangedGenerated.test.ts vite.restartOnRootEnv.test.ts`
  found: 2 files, 17 tests passed (9 new: drop unchanged / pass changed / last served content wins / query stripped / never served passes / outside dir passes / delete passes / create keeps re-resolved importers / metadata)
  implication: unit contract of the plugin holds.

- timestamp: 2026-12-10T17:43:00Z
  checked: E2E R1 — tests/e2e-runs/207-15-voter-journey (probe in the spec, plugin NOT wired, DEBUG=vite:hmr; dev server ready 19:40:26 local after dev:clean)
  found: |
    Wrapper exit 1: voter-journey "full voter journey end-to-end" failed at the Opt-A skip step with the original error character for character (Received "[qg-opin-opt-b-Skipped] Optional Opinion Questions B  1 question", 21 polls, 2000 ms). Probe: identical rewrite 17:41:01.046Z, "page reloaded: true" 17:41:06.265Z.
    devserver.log: start-up notices for every generated file at 17:40:41.26Z (~15 s after the writes; client graph still empty, "(ssr) page reload" only); then a SECOND notice for every generated file — app-manifest, all 68 nodes, app.js, matchers, env/*, server.js — plus apps/frontend/README.md (edited by me during the run) at 17:41:05.70Z, with "(client) page reload" for nodes/0-4, 20-23, 27, 28, 30, 32, app.js, matchers.js, env/public/client.js. Only app.js had been written since start-up (by the probe), with identical bytes.
  implication: RED reproduced in the suite. The reload came from a batch of notices for generated files whose content had not changed — including repeated notices for files already reported once — the class seen at 19:00:51/19:01:06 in the original red run and, by shape, the late mass reloads of runs -2 and -4. The README event in the same batch is unrelated (no module) but means the batch timing is not the probe's alone.

- timestamp: 2026-12-10T17:46:00Z
  checked: E2E R2 — tests/e2e-runs/207-15-voter-journey-2 (plugin wired, same probe, DEBUG=vite:hmr, load 11-13)
  found: |
    Wrapper exit 0, 4 passed. Probe: identical rewrite 17:43:28.882Z, "page reloaded: false" after the 30 s wait.
    devserver.log: 157 notices for generated files — the start-up batch at 17:43:03.06Z, a second notice of every generated file at 17:43:08.67Z, and the probe's at 17:43:37.836Z (9 s late) answered "(client) [no modules matched]" while the page held app.js (the same notice reloaded the page in R1). No "page reload", no "hmr update", no "stop propagation" line in the whole log.
  implication: GREEN with the fix under the same probe, and the notices demonstrably reached Vite, so the green is the plugin's doing and not an undelivered event.

- timestamp: 2026-12-10T17:48:00Z
  checked: E2E R3 — tests/e2e-runs/207-15-voter-journey-3 (plain spec, plugin wired, no DEBUG, load 11.6-13.9)
  found: wrapper exit 0, 4 passed (voter-journey's 2 tests + setup/teardown; the same 2 voter-journey titles as 207-final-full-4, delta 0); no void marker; devserver.log holds no "page reload" and no "hmr update" line at all — every earlier run of the day logged at least the start-up "(ssr) page reload" batch.
  implication: targeted green with the fix.

- timestamp: 2026-12-10T17:50:00Z
  checked: mutation of apps/frontend/vite.ignoreUnchangedGenerated.ts against its unit tests (each mutant applied alone, file restored byte-identical after)
  found: "return [] → return undefined: 4 failed. `!==` → `===`: 5 failed. delete guard removed: survived the first version of the delete test (it read ''), killed (1 failed) after the test was changed to a read that rejects with ENOENT as a deleted file does. transform-side directory check removed: survives — behaviourally equivalent for hotUpdate (only the map's size changes)."
  implication: the tests bite on every behavioural line.

## Resolution

root_cause: >
  The page under the voter journey was reloaded by the Vite dev server at 17:01:06Z. The wrapper starts the server after
  `yarn dev:clean`, so SvelteKit's start-up sync writes every file of .svelte-kit/generated/dev afresh (17:00:43Z). On the
  loaded host, macOS delivered the watcher's notices of those writes late and in repeated batches (8 s and 23 s after the
  writes in the red run; 15 s and 40 s in R1), after the test's page had loaded the modules. Vite treats a notice for a
  served module with no accepting boundary as a change and broadcasts a full reload, though the bytes had not changed
  (birth = mtime = ctime = the start-up write). The reload re-seeds the voter's in-memory category selection (plain $state,
  deliberately not persisted) with every category, so the walk met the deselected Opt-B category.
fix: >
  apps/frontend/vite.ignoreUnchangedGenerated.ts — a dev-server-only Vite plugin (`enforce: 'pre'`, first in vite.config.ts)
  that records the content of each .svelte-kit/generated module in `transform` and, in `hotUpdate`, drops that file's
  modules when the content on disk is still the served content. Real regenerations (route added/removed, env change) have
  different content and pass through. Unit tests in apps/frontend/vite.ignoreUnchangedGenerated.test.ts; README section.
  The spec, the wrapper and the voter context are unchanged.
oracle_type: specified — "a file whose bytes are what the page holds needs no reload"; plus the derived E2E oracle (the spec's own Opt-B assertion under an identical-rewrite probe)
verification:
  target_test: { result: pass, note: "R2 (probe + fix) green with the probe's notice observed reaching Vite and dropped; R3 (plain spec + fix) green, no reload of any kind in devserver.log" }
  mutation_check: { result: pass, note: "3 of 4 mutants killed; the survivor (transform-side dir check) is behaviourally equivalent" }
  no_op_deletion: { result: pass, deletion_justified_by_rca: false, note: "additive: one plugin, its wiring, its tests, one README paragraph" }
  adjacent_tests: { result: pass, suites_run: ["yarn workspace @openvaa/frontend typecheck (2661 files, 0 errors, 0 warnings — after listing the two new files in apps/frontend/tsconfig.json `files`)", "yarn workspace @openvaa/frontend test:unit (420 files, 12026 passed, 33 skipped)", "eslint + prettier --check on the five touched files", "E2E voter-journey on the committed HEAD 142a5c410: tests/e2e-runs/207-15-voter-journey-4, 4 passed, no reload line"] }
  revert_and_reconfirm: { result: pass, bug_returned_on_revert: true, fixed_on_reapply: true, note: "R1 (plugin unwired) red with the original error; R2 (plugin rewired) green; E3 before/after the same at dev-server level" }
  guardrail_verdict: accepted
files_changed:
  - apps/frontend/vite.ignoreUnchangedGenerated.ts
  - apps/frontend/vite.ignoreUnchangedGenerated.test.ts
  - apps/frontend/vite.config.ts
  - apps/frontend/tsconfig.json
  - apps/frontend/README.md
commit: 142a5c410
why_not_caught: no gate exercises a late watcher notice; every E2E run starts after dev:clean, so each run carried the start-up notices, and they landed on a page only when the host was loaded enough to delay them past the first page load
recurrence_guard: apps/frontend/vite.ignoreUnchangedGenerated.test.ts (drop-unchanged / pass-changed / delete / create cases, mutation-checked); the probe patch in the scratchpad reproduces the red on demand
specialist_hint: typescript

- timestamp: 2026-12-10T17:52:30Z
  checked: committed HEAD 142a5c410 — typecheck, frontend unit, lint/format, and E2E tests/e2e-runs/207-15-voter-journey-4 (load 10-13.5)
  found: typecheck exit 0 (first attempt exit 1: the new files were not in tsconfig `files`; added); unit 420 files passed; eslint 0, prettier clean; E2E wrapper exit 0, 4 passed, no "page reload"/"hmr update" line, no void marker.
  implication: the fix holds on the committed tree.

## Verification on later runs

- 2026-12-10: `tests/e2e-runs/207-15-perm-candidate-editing-8` at `142a5c410` (`E2E_SLOW_HOST=1`, host load about 9 to 12):
  820/820, wrapper exit 0, `voter-journey` 2/2 among its 112 projects.
- 2026-12-10: `tests/e2e-runs/207-final-full-5` at `142a5c410`, the phase-end full run (`E2E_SLOW_HOST=1`, started at
  load 9.5 / 11.9): 1018/1018, wrapper exit 0, no void marker, `grep -c 'page reload' devserver.log` = 0.
- Closed by the orchestrator's instruction in plan 207-15's close (no separate "confirmed fixed" reply). No
  `.planning/debug` knowledge-base file exists in this repository, so no entry was added.
