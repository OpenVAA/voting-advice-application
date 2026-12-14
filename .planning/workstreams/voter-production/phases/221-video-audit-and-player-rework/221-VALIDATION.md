---
phase: 221
slug: video-audit-and-player-rework
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-13
---

# Phase 221 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `221-RESEARCH.md` § Validation Architecture, with `221-CONTEXT.md` D-14/D-16/D-17 (Chromium-only local E2E; a WebKit video project is declared only in CI).

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest 5.1.1 (frontend: jsdom 30, `conditions: ['browser']`; app-shared through its own vitest config), Playwright 1.63.0 (Chromium only locally) |
| **Config file** | `apps/frontend/vitest.config.ts`, the `packages/app-shared` vitest config, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend test:unit src/lib/components/video src/lib/contexts/layout src/lib/clientErrors src/lib/layouts/main` · `yarn workspace @openvaa/app-shared test:unit` (after `yarn build --filter=@openvaa/app-shared` when its types change) |
| **Targeted E2E** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/221-NN-<project> --no-db-reset --no-watch --project <project>'` — `<project>` is `perm-question-video` (pulls its perm-chain dependencies: 218-02 executed 482 tests for its 4, so each test this phase adds raises that by one, 483 after plan 04), `client-error-reporting` if its spec changes, `voter-journey` / `voter-journey-mobile` when `Layout.svelte` changes. Run `openvaa-stack-up` from the repo root first. |
| **Full suite command** | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/221-full --no-db-reset --no-watch'` (phase's final plan only), judged against `218-full` (1027 passed) plus the summed deltas |
| **WebKit (CI only, D-17)** | A WebKit video project declared only behind an explicit env opt-in that CI sets (`yarn playwright install --with-deps` provides WebKit there), with a wiring assertion that CI declares it. Never declared in local runs: WebKit cannot be installed here (`cdn.playwright.dev` is blocked), so an unconditional project would be red or "did not run" in every local full run. |
| **Estimated runtime** | unit ~30 s (quick command) · targeted E2E 5–15 min (`perm-question-video` with its chain) · full E2E ~42 min (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** the quick unit command above (under 30 s); `yarn workspace @openvaa/app-shared test:unit` when the task touches `VideoContent`, `DynamicSettings` or `StoredSettingsSchema`.
- **Per plan close:** `yarn test:unit` + `yarn lint:check` (includes the comment-hygiene and i18n-catalog gates) + `yarn workspace @openvaa/frontend check`, then one targeted green E2E run per affected project after the plan's last code commit (judged by its `wrapper-exit` being 0 and no `VOID-host-suspend.txt`, not by the directory existing), each new or rewritten test red first, then green; record project test-count deltas and title pins against `218-full` (the existing `[VIDEO-…]` and `[QU1-VIDEO]` titles stay pinned). The audit plan and the spike plan touch no served code and make no E2E run; the spike's prototype lives on a throwaway branch and is never merged.
- **Phase gate:** the final plan's full-suite run green and non-void (1027 + deltas). Exit 8 / `VOID-host-suspend.txt` is not evidence: rerun under a new `--run-dir`.
- **Max feedback latency:** ~30 s for unit.

---

## Per-Task Verification Map

Rows are bound to `221-NN-Tn` (plan NN, task n). Plans and waves: W1 01, 02, 03 · W2 04, 05 · W3 06, 07 · W4 08 · W5 09 · W6 10 · W7 11 · W8 12 · W9 13 · W10 14 · W11 15.

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 221-01-T2 | 221-01 | 1 | VIDEO-01 | — | N/A | doc check | verifier: `grep` `221-AUDIT.md` for findings rows without a `fix-in-221` / `fix-in-222` / `accepted` disposition (expect 0); every PITFALLS Pitfall 5 item present as a row | ❌ created by the audit plan | ⬜ pending |
| 221-05-T1, 221-05-T3 | 221-05 | 2 | VIDEO-01 (D-13/D-16) | — | N/A | doc check | `221-AUDIT.md` § Library decision records the Video.js 10 (`@videojs/html`) verdict on all four criteria with evidence; install behind `checkpoint:human-verify` | ❌ created by the spike plan | ⬜ pending |
| 221-09-T1, 221-09-T2 | 221-09 | 5 | VIDEO-02 | — | N/A | unit (mount) | `yarn workspace @openvaa/frontend test:unit src/lib/components/video/Video.svelte.test.ts` — shell API stable: `load` → `Promise<boolean>`, `togglePlay('pause')`, `toggleTranscript()`, `bind:mode` | ❌ W0 | ⬜ pending |
| 221-08-T2 (re-run by every later plan) | 221-08 | 4 | VIDEO-02 | — | N/A | unit | `yarn workspace @openvaa/frontend test:unit src/lib/contexts/layout/VideoController.svelte.test.ts` (unchanged semantics) | ✅ | ⬜ pending |
| 221-06-T1, 221-06-T2 | 221-06 | 3 | VIDEO-02, VIDEO-04, VIDEO-05 | — | N/A | unit (table, RED→GREEN) | `yarn workspace @openvaa/frontend test:unit src/lib/components/video/videoPlayback.test.ts` — every reducer transition, incl. load-token supersession of overlapping `load()` calls | ❌ W0 | ⬜ pending |
| 221-07-T2 | 221-07 | 3 | VIDEO-02 | T-221-01 | transcript/cue text rendered only through `sanitizeHtml` | unit | `yarn workspace @openvaa/frontend test:unit src/lib/components/video/videoCues.test.ts` | ❌ W0 | ⬜ pending |
| 221-07-T1 | 221-07 | 3 | VIDEO-03 | T-221-04 | unknown `alignment` falls back to `center` via a static lookup, never interpolated | unit (RED→GREEN) | `yarn workspace @openvaa/frontend test:unit src/lib/components/video/videoSizing.test.ts` — sizing mode guard (0, NaN, Infinity → fitted), container-unit expressions, alignment map; no measured-ratio helper (D-18) | ❌ W0 | ⬜ pending |
| 221-13-T1, 221-13-T3 | 221-13 | 9 | VIDEO-03 | — | N/A | E2E (Chromium) | `--project perm-question-video`: fitted box `boundingBox()` equal before/after `loadedmetadata`; configured-equal-ratio equal; configured 16:9 with the 0.8 clip keeps its box (0 resizes) and the video is `object-fit: contain` (D-18) | ❌ W0 | ⬜ pending |
| 221-10-T1/T2 (loop plays, press-to-play, mute rules), 221-12-T1/T2 (toggle, gates, phone) | 221-10, 221-12 | 6, 8 | VIDEO-04 | — | N/A | unit (mount) + E2E (Chromium mobile emulation) | `Video.svelte.test.ts`; `--project perm-question-video`: loop shown with `waitingSources` and allowed; poster under reduced motion (`emulateMedia` + in-page `matchMedia` control assertion), `saveData` stub, kill switch, rejected loop; loop toggle labelled and keyboard-operable; pause sticky; unit: no main-element `play()` under the button (`toggleTranscript(true)` → `toggleTranscript(false)` from `poster` in click mode, `loop`, `loop-paused`), and `togglePlay('pause')` (navigation) pauses the loop element | ❌ W0 | ⬜ pending |
| 221-10-T1, 221-10-T2 (prop, unit); 221-11-T1, 221-11-T2 (Layout wiring, E2E) | 221-10, 221-11 | 6, 7 | VIDEO-04 (D-01/D-02) | T-221-05 | only schema-valid `video` settings reach the player via `Layout` | unit + E2E | `Video.svelte.test.ts`, `Layout.svelte.test.ts`; `--project perm-question-video`: `startMode: 'click'` shows poster plus button (re-seeded via `updateAppSettings`, restored in `afterAll`) | ❌ W0 | ⬜ pending |
| 221-10-T1, 221-10-T2 | 221-10 | 6 | VIDEO-05 | T-221-02, T-221-03 | `NotAllowedError` (play stub gated on a page flag set only by pressing the play button, with an in-page control that the first attempt was rejected) → visible labelled central play button, debug log only, no report; other rejection → button plus one scrubbed POST to `/api/client-error` naming the type, no media URL | unit + E2E | `Video.svelte.test.ts`; `--project perm-question-video` (`addInitScript` play stub, `waitForRequest`) | ❌ W0 | ⬜ pending |
| 221-11-T1, 221-11-T2 | 221-11 | 7 | VIDEO-05 (A10, A18) | — | N/A | unit (mount) + E2E | `Video.svelte.test.ts`: error panel `role="status"` without `aria-live`, labelled close control, no fade under reduced motion; targeted `perm-question-video`, `voter-journey`, `voter-journey-mobile`, `a11y-smoke` (Layout changed) | ❌ W0 | ⬜ pending |
| 221-03-T1 | 221-03 | 1 | VIDEO-05 | T-221-02, T-221-03 | `reportClientError` scrubs, dedups, caps at `MAX_REPORTS_PER_PAGE` | unit | `yarn workspace @openvaa/frontend test:unit src/lib/clientErrors/reporter.test.ts` | ✅ (extend) | ⬜ pending |
| 221-02-T1 | 221-02 | 1 | VIDEO-04 (settings, D-01/D-02) | T-221-05 | strict schema accepts the shipped `video` defaults and rejects an unknown key; an unknown `startMode` parses as absent (tolerant, as `header.background`), so only the two known modes reach the app | unit | `yarn workspace @openvaa/app-shared test:unit` (`storedSettings.schema.test.ts`) | ✅ (extend) | ⬜ pending |
| 221-09-T2, 221-10-T3, 221-12-T2 | 221-09, 221-10, 221-12 | 5, 6, 8 | VIDEO-04 (i18n) | — | N/A | unit + assert | `lib/i18n/tests/translations.test.ts`; `yarn assert:i18n-catalog-namespaces` (new `components.video.*` keys in all 7 catalogs) | ✅ | ⬜ pending |
| 221-15-T3, 221-15-T4, 221-15-T5 | 221-15 | 11 | VIDEO-01..05 | — | N/A | full E2E + CI | full run, `218-full` 1027 + summed deltas (`wrapper-exit` 0), and the head differs from `main` in a non-`.md` path so `paths-ignore` cannot suppress the workflow; the user pushes the head to the evidence branch `ci-evidence/221-webkit-video` (checkpoint T4: the feature branch does not trigger `main.yaml`); the `main.yaml` run for that branch and head, read with `gh api` (REST), has a `webkit-video` job whose conclusion must be `success` (no run or no job blocks) | ✅ | ⬜ pending |
| 221-14-T1 | 221-14 | 10 | D-14/D-17 WebKit | — | N/A | E2E (WebKit, CI only) | the CI-only WebKit video project (rejection, loop, reduced-motion specs) plus the wiring assertion that CI declares it; the assertion runs locally, the project does not | ❌ W0 | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

Threat refs (from `221-RESEARCH.md` § Security Domain): T-221-01 HTML injection via transcript/cue text; T-221-02 report flooding from a looping failure; T-221-03 personal data (tokened media URLs) in reports; T-221-04 CSS injection via `alignment` into `object-position`; T-221-05 unvalidated `video` settings (strict `StoredSettingsSchema`).

---

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/components/video/videoPlayback.test.ts`, `videoSizing.test.ts`, `videoCues.test.ts` — VIDEO-02/03/04/05 (221-06, 221-07)
- [ ] `apps/frontend/src/lib/components/video/Video.svelte.test.ts`, with shared jsdom media stubs (extract the `Layout.svelte.test.ts:80-92` prototype stub into `lib/testing/` and reuse it; `play` stubbed to reject with `DOMException('…', 'NotAllowedError')`, per-instance `videoWidth`/`videoHeight`) (stub: 221-03; mount test: 221-09)
- [ ] `tests/tests/fixtures/media/*` — tiny deterministic WebM (VP9, listed first), VTT and JPEG fixtures generated with `/usr/bin/ffmpeg` (16:9 main 2 s, 9:16 loop 1 s, 0.8-ratio clip, 1-cue `.vtt`, poster), served for `/e2e-placeholder/**` with `page.route(…, r => r.fulfill({ path }))`; verify interception (range requests) in a red-first run, else upload to the seed's public bucket (221-04)
- [ ] `tests/tests/fixtures/shared/video.fixture.ts` — play-button, loop-toggle and loop-element locators (new `testIds.shared.*`) (221-04)
- [ ] dev-seed `perm-question-video.ts` — one carrier with `waitingSources`, one without `aspectRatio` (fitted), existing q1/q3/q5 titles kept (221-04)
- [ ] CI-only WebKit video project behind an env opt-in, plus its wiring assertion (WebKit itself is not installable locally: D-17) (221-14)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Real iPhone: Low Power Mode on (muted autoplay rejected, play events possibly still fired), native fullscreen | VIDEO-04, VIDEO-05 (D-14) | needs a physical device; Playwright WebKit is not iOS | Carried to Phase 222's device walk; does not block closing 221 |
| Library decision (Video.js 10 vs native) | VIDEO-01 (D-16) | judgement over four criteria, including the support horizon | Read `221-AUDIT.md` § Library decision and its evidence at verify-work |
| Fitted-mode box height (`min(36rem, 100cqw)` proposed) and loop-pause persistence (`sessionStorage` proposed) | VIDEO-03, VIDEO-04 | design choices left to discretion | Confirm at the UI checkpoint (221-14-T3) |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 30s (unit)
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
