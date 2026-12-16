---
gsd_state_version: 1.0
milestone: v2.20
milestone_name: Voter App — Readiness for Production Release
current_plan: 9
status: executing
stopped_at: 222-08 complete (app-rendered captions in the player from VTT or SRT: fetch tied to the load token and aborted by the next load, VideoCaptions overlay, hidden blob track, cue transcript and jump; q1 en VTT / fi SRT; 210421706/518574124, targeted run 222-08-perm-question-video green 544/544, perm-question-video 20 -> 24); next execute 222-09
last_updated: "2026-12-16T17:20:00.000Z"
last_activity: 2026-12-16
progress:
  total_phases: 13
  completed_phases: 5
  total_plans: 63
  completed_plans: 55
  percent: 87
---

# Project State

## Project Reference

See: .planning/PROJECT.md (section "Current Milestone (workstream `voter-production`)")

**Core value:** A reliable, well-tested VAA framework that developers can confidently extend, customize, and deploy for real elections.
**Current focus:** Phase 222 (App-Rendered Captions): 16 plans, 8 done, next 222-09

## Current Position

Phase: 222 (App-Rendered Captions) — EXECUTING
Plan: 8 of 16 done (222-01 app-shared `StoredVideoContentSchema`/`StoredVideoFieldSchema` (caption locale map or legacy string, `noSpeech` + localized description, strict at every level, root-relative/http(s) URLs) and `resolveVideoContent` (locale, language subtag, default locale, first key; caption `lang` from the file key), 73a13736c/4fe01511f, no E2E run (nothing served consumes it), delta 0 against 220-full-3; 222-02 frontend `captions/` modules: `parseCaptions` (VTT/SRT by content, D-11 leniency, broken cues skipped and counted, top/bottom placement, 1 MiB / 10 000-cue caps), `parseCueText`/`cueNodesToText` (text/i/b/u nodes only, voice names dropped, unknown tags literal), `decodeCaptionBytes` (UTF-16 BOM, strict UTF-8, windows-1252), 8-file malformed corpus, 6b2b60483/a1d28abdd, no E2E run (nothing served imports them), delta 0 against 220-full-3; 222-03 `videoViewerPreferences.ts` (size/colour/background/speed option lists, defaults '100'/white/translucent/1, member-by-member allowlist sanitiser) and `captionStyle.ts` (frozen lookup tables, solid under prefers-contrast: more, outline for none, translucent alpha 0.75, 4.5:1 per preset pinned by a calcContrast test), 4bdc39065/b950eaaa8, no E2E run (nothing served imports them), delta 0 against 220-full-3; 222-04 `serializeVtt` (all `&<>` escaped, blank payload lines dropped, `line:0` for top, round trip deep-equal on the 8 fixtures), `activeCues`/`findCueIndex` (binary search on start), `buildTranscriptBlocks` (node paragraphs, dash continuation), `loadCaptionCues` (content-length precheck, streamed 1 MiB cap, abort, typed `CaptionLoadError`), `pictureRect`, 1e979de7f/4f231b302, no E2E run (nothing served imports them), delta 0 against 220-full-3; 222-05 `CueText` (recursive snippet, text interpolation and i/b/u only, no wrapper, hostile cue renders as text) and `VideoCaptions` (aria-hidden, lang, pointer-events-none, top/bottom stacks at the picture rect, `--video-captions-lift` 4.5rem with controls else 0.75rem, `captionStyle` via style directives, axe clean), barrel exports, 2274642a1/83dba4965/86b744a5c/6f0eb6bde, no E2E run (not mounted by Video.svelte yet), delta 0 against 220-full-3; 222-06 data seam: `custom_data.video` typed `StoredVideoField` (`VideoContent`/`LocalizedVideoContent` deleted), `VideoController.load` resolves with getLocale/getDefaultLocale and refuses invalid content with a warn plus `reportClientError` without touching the player, `translateVideoContent` deleted, `Video.load`/`VideoProps` on `ResolvedVideoContent`, track `srclang={captions?.lang}`, font-utility gate skips `style:` directives, 0e4c4e5d4/d673b61f6/437936a6f/f9736f491, targeted run 222-06-perm-question-video green 538/538 at f9736f491, perm-question-video 18 -> 18, delta 0 and no title change against 220-full-3; 222-07 dev-seed Writer Pass 0d (`StoredVideoFieldSchema` on every question and category `custom_data.video`, refusal names template, collection, row and paths, nothing written) and the player's `noSpeech` path (caption control hidden, no `<track>`, `sr-only` description wired by `aria-describedby`, transcript falls back to the description as text, `captionsShown` false), q5 the `noSpeech` carrier, 2726173d8/c95d11005, red run 222-07-perm-question-video-red failed exactly the 5 q5 tests (q5 hidden), targeted run 222-07-perm-question-video green 540/540 at c95d11005, perm-question-video 18 -> 20 (+2, two new title pins) against 220-full-3; known gap: no DB check on custom_data.video until the Admin video editor phase; 222-08 app-rendered captions in `Video.svelte`: `loadCaptionCues` from `load()` and on mount, AbortController plus load-token check, `VideoCaptions` over `pictureRect` with DEFAULT preferences, keyed `<track>` fed a `serializeVtt` blob and set `hidden`, blob revoked on the next load and on destroy, `toggleCaptions` flips the overlay only, `jump` by `findCueIndex`, transcript from `buildTranscriptBlocks` via `CueText`, `::cue`/webkit rules and `buildTranscript`/`findCue` removed, `load()` no longer inherits the previous transcript; q1 stores en `q1-en.vtt` (hostile top cue) and fi `q1-fi.srt` (CRLF, unnumbered cue, `{\an8}`), 210421706/518574124, red run 222-08-perm-question-video-red failed exactly the 4 new caption tests (no `video-captions`), targeted run 222-08-perm-question-video green 544/544 at 518574124, perm-question-video 20 -> 24 (+4; cumulative +6, four new title pins) against 220-full-3); next 222-09
Last activity: 2026-12-16

Phase: 220 (Admin Branding Editor and Branded Account Mail) — COMPLETE (220-VERIFICATION 4/4; 220-13 closed by full run 220-full-3 green 1085/1085 at 2657c36ff)
Plan: 12 of 13 done (220-01 app-shared `measureThemeContrast`/`evaluateTheme`, `deriveTheme` built on it, and `readWoff2Metrics` moved to the Node-only `@openvaa/app-shared/fonts` subpath, eac9fbe00/e61b0de08/167bf03ce, targeted run 220-01-perm-closed-project green 1059/1059 at 167bf03ce, delta 0 and no title change against 219-full-2; 220-02 migration 00028, `account_access_mail_settings` answers `branding: {theme, logo}` (light theme inputs, light logo path), pgTAP 78 pins the subset and that non-holders of `project.edit_app_settings` cannot write branding through `app_settings` or Storage while project admins and editors can, d7dc32225/95650f86a/0058c82b2, targeted run 220-02-candidate-mail green 5/5 at 0058c82b2, delta 0 against 219-full-2; 220-03 localized poster alt (D-12 first half): `StoredPosterSchema` (alt a locale object on `poster`/`contestantPoster`), dev-seed `TemplatePosterRef`, `parseStoredPoster` in the provider, `PosterImage` alt on the voter front page and contestant login, ee297b854/0ef939d25/a2ea44bbf/65f4a0c61/7027b5123/bd2000378/1d03ce566, no E2E run of its own: 220-04's red and whole-suite runs cover it; 220-04 poster alt seeded (D-12 second half): `PERM_BRANDING_POSTER_ALT` (en/fi/sv) on the `perm-branding` poster, `expectPoster` alt assertion, app-customization docs and the regenerated PosterImage page, f52c34fa0/54b5e0f1b/545c1acd5/9e75698b5, red run 220-04-perm-branding-red failed only the two poster tests on their alt, targeted run 220-04-perm-closed-project green 1059/1059 at 9e75698b5, delta 0 and no title change against 219-full-2; 220-05 branded sign-in and recovery mails (BRAND-06, D-07/D-08/D-13): `_shared/mailBranding.ts` (raster light logo by its public URL on `PUBLIC_ASSETS_URL`, else a bold app-name line; light-primary button with the `deriveTheme` content colour, dropped below 4.5:1; parity test against `evaluateTheme`/`deriveTheme`), `escapeHtml` moved to `_shared/escapeHtml.ts`, `render()` hook, `PUBLIC_ASSETS_URL` required in `account-access` link issues and wired in both env templates, the E2E wrapper and Terraform, candidate-mail plain-html assertions, 413c6550a/786ef8362/05ef62b9c/d4df76fc5/a227781e7/85ce4fac1/5c2d7d05e/dbb0f7a02, red run 220-05-candidate-mail-red failed only the account-access test, green 220-05-candidate-mail 5/5, targeted run 220-05-perm-closed-project green 1059/1059 at dbb0f7a02, delta 0 and no title change against 219-full-2 and 220-04-perm-closed-project; 220-06 branding building blocks (BRAND-05 groundwork, D-01/D-04/D-06/D-11): `themeInputFromFields`/`themeFormValues` and `brandingGroups` (browser-safe), `sanitizeSvg` (strict XML parse, DOMPurify SVG profile on its own jsdom window with `<use>` added, XMLSerializer, refusal decided on the re-parsed output), `brandingUpload` (magic-byte types, per-slot limits, `describeFontUpload`, `brandingObjectPath`, `referencedBrandingPaths`, `BRANDING_FORM_MAX_BYTES` 10.25 MiB), jsdom moved to frontend dependencies, `ENV BODY_SIZE_LIMIT=11M` with a guard test that fails at 512K, b326be37e/ffe797631/40c58bffd/f554c59b4/0195628ca, no E2E run (no served change), delta 0 against 219-full-2; 220-07 admin writer branding methods (BRAND-05, D-04/D-05/D-06/D-10/D-11): `getBranding` (raw customization, `updated_at` version, null with no row), `saveBranding` (update filtered by `updated_at` selecting it back; 0 rows answers `changed` or `forbidden` by `user_can('project.edit_app_settings')`; insert with no row, 23505 `changed`, 42501 `forbidden`), `uploadBrandingObject` (`upsert: false`, `STORED_IMAGE_CACHE_CONTROL`, throws outside `<project>/project/branding/`), `removeBrandingObjects` (this project's branding files only, best effort, logged by step), 7e79877d0/36fcf947e/fd644238a/7dd61dd3e, no E2E run (no served change), delta 0 against 219-full-2; 220-08 branding route server side (BRAND-05, D-04/D-05/D-06/D-10/D-11/D-12): `ROUTE.AdminAppBranding` and its pageview entry, `brandingAction.type.ts` (the action result contract), `requireBrandingEditor` (shared `requireAdminAction`, then `project.edit_app_settings`), `brandingActions.ts` (`loadBranding`, `saveColours`, `saveFont`, `saveImage`, `removeImage`, `reset` over an injected writer: early 409, merge one group, `validateStoredCustomization` on the whole, `invalidStored` for issues outside the group, uploads only after every check with fresh paths validated first, new uploads removed when the write does not land, replaced objects removed after it lands), `+page.server.ts` with the gate before the form read in all five actions, `referencedBrandingPaths` reads an unvalidated row, `toPublicAssetUrl` re-exported from the admin writer selector, dcb208993/a6d89ff54/2eda2f1e5/499682721, no E2E run (no test project reaches the route), delta 0 against 219-full-2; 220-09 branding copy and colours group (BRAND-05, D-01/D-02): `adminApp.branding` in en/fi/sv/da/et/fr/lb registered in inlang (remove confirmations renamed `images.remove*Confirm`, `images.variants.*` added, 14 same-word strings allowlisted), `ContrastCheck` and `ColourForm` in `#lib/admin/branding/components`, 97e9ded9e/bc818cd04/baf5a5e22/9df9f75fe/4551e4e61, full run 220-09-full-1 green 1059/1059 at 4551e4e61 (catalogue served on every page), delta 0 and no title change against 219-full-2; 220-10 font and image groups and the editor page (BRAND-05, D-04/D-06/D-11/D-12): `FontForm`, `ImageSlot` and `imageSlotInfo` (types and limits pinned to `IMAGE_SLOT_RULES` by a test, `images.sizeInfoSvg` in 7 catalogues), `ColourForm` `onBackgrounds` feeding the image previews, the font/image summaries moved to the browser-safe `brandingAction.type.ts`, `/admin/branding` `+page.svelte` (one enhance callback, reload then announce, focus kept or moved to the group h2, 409 reload then focused changed alert, D-11 alert as `disabledReasonId` of every Save outside its group), Branding after Pending tasks in AdminNav and on the Admin home (icon `settings`), 9397b948d/b259aee42/57fc466c9/0426f2985, targeted run 220-10-perm-closed-project green 1059/1059 at 0426f2985 (also covers plan 08's served route constant, pageview entry and adminWriter re-export), delta 0 and no title change against 219-full-2 and 220-09-full-1; 220-11 `perm-branding-editor` triad (13 editor tests incl. refused non-holder writes), b07e62367/74634664e/ff8d32fc8/26145e4ed, red runs then targeted run 220-11-perm-closed-project green 1074/1074 at 26145e4ed, +3 projects and +15 titles against 219-full-2, no other change; 220-12 `perm-branding-mail` triad after `perm-branding-editor` (raster `logo.png`, prefix `e2e-perm-brand-mail-`; 9 tests: sign-in and recovery mails branded in en/fi/sv in Mailpit, logo 200 image/png from the browser-facing origin, SVG-only logo gives the app name, `{}` gives the plain html), bf9eb0efb/c35c632c1/8f396b20a, red runs 220-12-perm-branding-mail-red-a/-red-b2 (every new test red for its cause; -red-b's plan mutation also failed candidate-mail), targeted runs 220-12-perm-branding-mail 431/431 and 220-12-perm-closed-project green 1085/1085 at 8f396b20a, +3 projects and +11 titles against 220-11-perm-closed-project, +6/+26 against 219-full-2, no other change); next 220-13
Last activity: 2026-12-15

Phase: 219 (Runtime Per-Project Branding) — COMPLETE (219-VERIFICATION: 5/5, human_needed only for the post-deploy hosted Storage CORS check)
Plan: 10 of 10 done (219-01 spike: verdicts in 219-SPIKE.md, 4b08607c2; 219-02 app-shared branding schemas, validator and fallback maths, e5fdafbc4; 219-03 migration 00027, get_public_app_settings answers the branding subset, 806214e47/9713d9cfb/747ed56cb, targeted run 219-03-perm-closed-project-4 green 1041/1041, delta 0 against 221-full-2); 219-04 provider derive/resolve and closed-project branding ladder, df2e2c081/5f3301ef6/da19607a3/c523f05ef, targeted run 219-04-perm-closed-project-2 green 1041/1041 at c1b06022c, delta 0 against 221-full-2); 219-05 dev-seed woff2/sfnt metrics reader, branding assets, admin-client branding methods, 5a74697a9/fb2722169/6fdce0860/f916c219e/a98bd7f51, no served change; 219-06 SSR emission (`projectThemeCss`, `ProjectTheme`, root head theme-color from `header.background`, project favicon, static font link only without a project font), 89fe4d8be/3fcfe434a/6a850ec4e/526645186/60fa2e742, targeted run 219-06-perm-closed-project green 1041/1041 at 60fa2e742, delta 0 against 219-04-perm-closed-project-2; 219-07 logo by prefers-color-scheme and colours on the project's base-300, 3d9293bc8/8e24b786b/b4ddbc3fd/344913812, targeted run 219-07-perm-closed-project green 1041/1041 at 344913812, delta 0 against 219-06-perm-closed-project; 219-08 dev-seed writer customization passes (validate before write, replace whole), perm-branding template, e2e/base customization {}, eae04b0cb/9e2dd7b4f/b41a3833f/d4fe5ccaf, targeted run 219-08-perm-closed-project green 1041/1041 at d4fe5ccaf, delta 0 against 219-07-perm-closed-project; 219-09 branded E2E proof (perm-branding triad second in PERM_CHAIN, 14 tests; setupFromTemplate step 3c; closed project branded, +2 tests), 5e0ec5b42/99090e502/ba6e6a8cd/898baae2d/48eb8127c/161a37952/5af2adb71/e017e533d, red runs 219-09-perm-branding-red-2/-red-contrast-drop/-red-axe-4 and 219-09-perm-closed-project-red-2, targeted run 219-09-perm-closed-project green 1059/1059 at 5af2adb71, delta +18 against 219-08-perm-closed-project; 219-10 docs (app-customization Branding section, styling/static-settings/publishers pointers, generated ProjectTheme/AppLogo pages) 114118c41, todo #844 closed 301ce8a38, visual check 219-10-visual-check exit 0 with no baseline written, focusNavigationTarget yields to a focus move or press before its first frame bcab5bf47/1c8f39366 (found by the red full run 219-full: 1 failed, 559 did not run), full run 219-full-2 green 1059/1059 at 1c8f39366, per-project counts = 219-09-perm-closed-project and = 221-full-2 + plan 09's +18; open post-deploy item: hosted Storage CORS curl check

Phase: 221 (Video Audit and Player Rework) — COMPLETE
Plan: 15 of 15
Status: 221-15 closed by CI evidence run 49267975370 (ci-evidence/221-webkit-video-5, head 1c60100fb, every job green, webkit-video included); full run 221-full-2 green 1041/1041; 221-VERIFICATION passed 5/5 (VIDEO-01..05)
Last activity: 2026-12-14

Progress: [██████████] 100%

## Progress

**Phases Complete:** 2 of 13
**Current Plan:** 222-09 (Phase 222, 8 of 16 done); Phases 219, 220 and 221 complete

## Performance Metrics

**Velocity:**

- Total plans completed: 14
- Phase 221 P02: 15 min, 2 tasks, 10 files
- Phase 221 P03: 15 min, 3 tasks, 4 files
- Phase 221 P04: 50 min, 3 tasks, 13 files
- Phase 221 P05: 15 min, 3 tasks, 2 files
- Phase 221 P06: 3 min, 2 tasks, 3 files
- Phase 221 P07: 3 min, 2 tasks, 5 files
- Phase 221 P08: 35 min, 3 tasks, 7 files
- Phase 221 P09: 40 min, 3 tasks, 14 files
- Phase 221 P10: 115 min, 3 tasks, 17 files
- Phase 221 P11: 140 min, 3 tasks, 7 files
- Phase 221 P12: 125 min, 3 tasks, 17 files
- Phase 221 P13: 70 min, 3 tasks, 6 files
- Phase 221 P15 (Tasks 1-3 of 5): 150 min, 3 tasks, 4 files
- Phase 219 P01: 45 min, 3 tasks, 2 files (spike; no production code)
- Phase 219 P02: 35 min, 3 tasks, 12 files
- Phase 219 P05: 20 min, 3 tasks, 15 files
- Phase 219 P07: 30 min plus a 64-min targeted E2E run, 4 tasks, 12 files
- Phase 219 P09: about 6 h, almost all E2E runs (8 red, 1 green), 3 tasks, 12 files
- Phase 219 P10: about 3 h 40 min, two full E2E runs (1 red, 1 green), 3 tasks, 10 files
- Phase 220 P01: about 20 min plus a 55-min targeted E2E run, 3 tasks, 13 files
- Phase 220 P02: about 12 min plus a 1-min targeted E2E run, 3 tasks, 7 files
- Phase 220 P05: about 30 min plus 60 min of E2E runs (59-min whole-closure run), 3 tasks, 23 files
- Phase 220 P06: about 20 min, no E2E run (no served change), 3 tasks, 12 files
- Phase 220 P07: about 15 min, no E2E run (no served change), 2 tasks, 3 files
- Phase 220 P08: about 15 min, no E2E run (no test project reaches the route), 2 tasks, 12 files
- Phase 220 P09: about 40 min plus a 59-min full E2E run, 3 tasks, 19 files
- Phase 220 P10: about 45 min plus a 61-min targeted E2E run (whole closure), 3 tasks, 23 files
- Phase 222 P01: about 15 min, no E2E run (no served change), 2 tasks, 6 files
- Phase 222 P05: about 15 min, no E2E run (no served change), 2 tasks, 7 files
- Phase 222 P06: about 25 min plus a 31-min targeted E2E run, 3 tasks, 12 files
- Phase 222 P08: about 1 h 25 min including two 33-min targeted E2E runs, 3 tasks, 11 files

## Accumulated Context

### Decisions

- Roadmap (2026-12-12): 13 phases. Weights (225) before live results (226). Video (221, 222) runs in parallel with branding (219, 220) after the top bar (218) and must finish before content pages (224), whose video block (D7) needs it. Small ports (227) can run at any point after 217. Analytics (228) follows weights and live results and opens with a privacy review. CLOSE-* in 229.
- Phase 218 (header and banner) starts only when the v2.19 review base is stable enough; record the base tip at its start.
- [Phase 221]: 221-02: Video.load() keeps the current aspectRatio when new content has none, until the fill-mode rework
- [Phase 221]: 221-03: caught errors are reported under the existing kinds error/rejection via reportClientError; CLIENT_ERROR_KINDS stays closed; media errors are reported by code-derived name only
- [Phase 221]: 221-08: VideoTracking.add() merges an updater's result into the event; the watchdog owns error dismissal and watches every requested play regardless of autoPlay
- [Phase 221]: 221-09: VideoControls calls onTryUnmute before the caption, jump and play handlers, so the shell passes plain action handlers; the transcript region takes focus under an accepted a11y_no_noninteractive_tabindex warning
- [Phase 221]: 221-10: startMain('auto' | 'press' | 'resume') is the only caller of the main element's play(); while the central button shows, 'resume' does nothing; the main element's paused state is read from its events, not bind:paused (which calls play() itself); load() runs its synchronous body untracked because callers load from effects
- [Phase 221]: 221-12: VideoLoopToggle (an icon Button named by its action, pauseLoop/resumeLoop) renders in the loop phases only and writes loopPausedPreference on every press; load() recomputes textTracksHidden from the showCaptions it is given while the voter has made no caption choice; a test focuses a control in the Layout's player only after toBeInViewport, since the container stays collapsed and inert until load() settles
- [Phase 221]: 221-13: the box is sized by sizingMode(aspectRatio) alone: in ratio mode width and min-width are both RATIO_MIN_WIDTH, so the video's intrinsic size never widens it, and the video is object-contain; in fitted mode it is w-full at min(36rem, 100cqw) with object-cover at objectPosition(alignment); load() takes no default aspectRatio, so a video without one never inherits the previous video's; the Layout's player wrapper is an @container
- [Phase 221]: 221-11: Layout reads appCtx.appSettings.video.startMode/waitingLoop in markup and passes them to Video; the load-error status keeps its wording, drops aria-live, takes no focus, closes through a labelled icon Button and fades 0 ms under reduced motion
- [Phase 221]: 221-04: route.fulfill({ path }) with a plain 200 is enough for Chromium to load fixture media; no Range/206 handling
- [Phase 221]: 221-04: serveVideoMedia overrides and hold are keyed on the clip label (q1, q3-loop, q5) and apply to both the WebM and MP4 source
- [Phase 221]: 221-05: Library decision is native; Video.js 10 (@videojs/html 10.9.0) met parity but captions are browser-rendered with no SRT parser, the question route gains 82.1 KB gzip (ceiling 50 KB) and 10.x is ten weeks old
- [Phase 221]: 221-15: `video-loopPaused` is allowed device state in the E2E privacy allowlist (a boolean UI preference, no visit identifier); a new storage-state key goes on ALLOWED_DEVICE_STATE in the same change, and its targeted run includes voter-prefs-tracking
- [Phase 221]: 221-05: the 10.9.0 age-gate override stayed in the throwaway worktree's .yarnrc.yml (@videojs/* and video.js@10.9.0); the main tree's .yarnrc.yml and lockfile never changed

- [Phase 219]: 219-01: runtime theme selectors :root:root / [data-theme='dark']:root / @media dark :root:root:not([data-theme]) confirmed 24/24 in dev and prod, JS off/on, first paint and after a client navigation; the runtime style sits before every app stylesheet, so specificity carries it; no @layer base fallback
- [Phase 219]: 219-01: no culori; no memo (p95 0.26-0.37 ms); fallback constants Liberation Sans {2048, 1854, -434, 67, 915} and Serif {2048, 1825, -443, 87, 830} with the Lewand a-z + space-18 weighting; Storage serves `cache-control: max-age=31536000, immutable`; hosted CORS deferred to a post-deploy curl
- [Phase 219]: 219-02: FontNameSchema and the safe-URL check live in packages/app-shared/src/settings/cssSafe.schema.ts (a leaf), because exporting them from staticSettings.schema.ts closes an import cycle through validateCustomization -> storedCustomization -> storedFont
- [Phase 219]: 219-02: the read StoredCustomizationSchema checks theme shape only; StoredCustomizationWriteSchema / validateStoredCustomization add contrast; font faces may not overlap weight ranges within a style; normal style needs 400+700 static or one variable face covering 400-700
- [Phase 219]: 219-05: the dev-seed branding asset set is 10 files (the plan said 11, a miscount of its own list); removeBrandingObjects has its own remove call so the E2E teardowns' portrait remover stays untouched
- [Phase 219]: 219-07: AppLogo's <img> always carries the light file and the <source> the dark one; inverse changes only the source's media (the plan's pairing did not swap the files)
- [Phase 219]: 219-07: project-theme recolouring happens at the five layouts that provide question/entity data (untracked update functions), and in UniversalDataProvider after its own getAppCustomization; no load changed
- [Phase 219]: 219-09: perm-branding is not serial (beforeAll only reads; the afterAll emptying the column sits on the last describe); the closed project's branded tests are a top-level describe before its serial one; axe treats 1:1 text as incomplete, so the axe red mutation uses base-300 text
- [Phase 219]: 219-10: the post-navigation focus reset (focusNavigationTarget) is cancelled by any focus move or pointer press after afterNavigate, also before its first animation frame (a View Transition holds frames back); focus that fell back to the body is not a move
- [Phase 219]: 219-10: the docs state the Admin App has no customization editor; validateStoredCustomization is the writer's check and the dev-seed writer runs it
- [Phase 220]: 220-01: evaluateTheme measures each scheme with measureThemeContrast and takes its failures from checkThemeContrast (the failing results of the same loop), so deriveTheme still reaches checkThemeContrast with the scheme label, as the 217 test pins
- [Phase 220]: 220-01: readWoff2Metrics lives in the Node-only `@openvaa/app-shared/fonts` subpath (second tsup entry, `splitting: false`), never re-exported by the main barrel
- [Phase 220]: 220-02: `account_access_mail_settings` answers `branding: {theme, logo}` (the light theme inputs and the light logo path, JSON-type checked, null otherwise, null for a project with no settings row); the colours and path are validated by the Edge Function (plan 05)
- [Phase 220]: 220-02: the D-05/D-10 database proof is pgTAP 78 against the unchanged `app_settings` and Storage policies: an entity editor, a no-grant user and another project's admin are refused, a project admin and a project editor admitted
- [Phase 220]: 220-05: the mail's button colour is restated in `_shared/mailBranding.ts` and pinned to app-shared by a parity test over 8 inputs (`evaluateTheme` for all, `deriveTheme` for those it accepts); only raster light logos are mailed, SVG gives a bold app-name line; the address-confirmation mail and notices stay plain
- [Phase 220]: 220-05: `PUBLIC_ASSETS_URL` is the browser-facing Supabase API origin (local: the root `.env`'s `PUBLIC_SUPABASE_URL`, which the E2E wrapper copies into edge.env; hosted: `https://<ref>.supabase.co` from Terraform), required only by `account-access` link issues; `apps/frontend/tsconfig.json` lists every module `mailTemplates.ts` imports
- [Phase 220]: 220-06: an uploaded SVG is parsed as strict XML and the parsed node is handed to DOMPurify (its own instance on its own jsdom window, `<use>` added), serialised with XMLSerializer and accepted only if the re-parsed output passes the post-check; XHTML parser mode was not used because it drops camel-cased SVG names. jsdom moved to the frontend's runtime dependencies (`jsdom.d.ts` types the constructor). `BODY_SIZE_LIMIT=11M` in the Dockerfile, guarded against `BRANDING_FORM_MAX_BYTES` (10.25 MiB); infra sets no override
- [Phase 220]: 220-07: `saveBranding` writes `app_settings.customization` only while `updated_at` equals the version read; a 0-row update is `changed` or `forbidden` by `user_can('project.edit_app_settings')` (RLS UPDATE denial is silent). Branding object paths are accepted only as one file name directly under `<projectId>/project/branding/` (upload throws otherwise, removal ignores the rest); the prefix is inline in the adapter, not imported from `#lib/server/branding`
- [Phase 220]: 220-08: every branding action runs `requireBrandingEditor` (shared `requireAdminAction`, then `callerMayOnProject('project.edit_app_settings')`, fail closed) before the form read, then re-reads the row and answers 409 on a version mismatch before any check or upload; fresh object paths are chosen before upload and the whole next row validated with them once; issues outside the saved group answer `invalidStored` (D-11), a `font.stylesheetUrl` issue `file/stylesheetUrl`, the rest `invalid`. `toPublicAssetUrl` is re-exported from `#lib/api/adminWriter.ts` because ESLint bans `#lib/api/adapters/**` outside the boundary
- [Phase 220]: 220-10: the image previews take each scheme's base-100 from ColourForm's `onBackgrounds` (the same `evaluateTheme` result as the contrast check); an ImageSlot's inputs join its save form by the `form` attribute and its Remove controls submit hidden `?/removeImage` forms outside it, because ButtonWithConfirmation's inline Confirm/Cancel are default-type buttons
- [Phase 220]: 220-10: the Remove trigger's visible text is `images.removeVariant` (WCAG 2.5.3 label in name), `removeLight`/`removeDark` label the inline Confirm and `images.remove` is unused; a saved font/image empties its file inputs instead of a form reset, and a Reset or a 409 redraws the groups by `{#key}` counters
- [Phase 220]: 220-11: the editor fixture uses its own prefix `e2e-perm-brand-editor-` (not `e2e-perm-branding-editor-`, which the perm-branding teardown prefix would match) and a project-editor persona via `forceRegisterProjectEditor`; non-holder writes are proven through REST (`restAs` PATCH answers 200 with no rows) and a Storage upload (4xx), never a supabase-js client in tests
- [Phase 220]: 220-11: an SVG with an external reference is refused while a scripted SVG is stored with its script stripped (the sanitizer strips rather than refuses); the stylesheet font test routes the stylesheet URL in both the admin and voter browser contexts
- [Phase 222]: 222-01: the D-03 flag is `noSpeech: true`; a noSpeech video needs a non-empty description and no captions. `StoredVideoFieldSchema` dispatches on a `sources` key so a refused value keeps the issue paths of the form it was meant as
- [Phase 222]: 222-08: the player loads captions from `load()` and on mount; every load first aborts the previous fetch, empties the cues and revokes the track's blob URL; a stale result is dropped by the load token. The native `<track>` is keyed on the blob URL, has no `default`, and is set `hidden` by an attachment; the overlay is the only visible caption surface and uses DEFAULT_VIDEO_VIEWER_PREFERENCES until plan 10. `load()` no longer defaults `transcript` to the previous video's

### Base Tips

| Date | Event | Base | Tip |
|------|-------|------|-----|
| 2026-12-12 | Branch cut | `ship/preference-order-8-planning` | `46183e4b2` |
| 2026-12-12 | Phase 218 start | `ship/preference-order-8-planning` | `46183e4b2` (unchanged) |

### Pending Todos

- Before Phase 218: confirm the review base is stable enough (research open question 16).
- Before Phase 220: check what the `contestant-production` workstream has landed for instance-branded account mail.

### Blockers/Concerns

- The moving review base: each restack invalidates the comparison with the last full E2E run.

## Session Continuity

**Stopped At:** 222-08 complete; next execute 222-09
**Resume File:** .planning/workstreams/voter-production/phases/222-app-rendered-captions/222-09-PLAN.md
