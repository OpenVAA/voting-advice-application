---
phase: 220
slug: admin-branding-editor-and-branded-account-mail
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-15
---

# Phase 220 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: 220-RESEARCH.md § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (app-shared, frontend, dev-seed, `apps/supabase` functions), pgTAP (`supabase test db`), Playwright E2E |
| **Config file** | `packages/app-shared/vitest.config.*`, `apps/frontend/vitest.config.ts`, `apps/supabase/vitest.config.ts`, `tests/playwright.config.ts` |
| **Quick run command** | the touched workspace's vitest subset (`yarn workspace @openvaa/app-shared test:unit`; `cd apps/frontend && yarn vitest run <paths>`; `yarn workspace @openvaa/supabase test:unit`) |
| **Full suite command** | `yarn test:unit`; `yarn workspace @openvaa/supabase test:db`; `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/220-full --no-db-reset --no-watch` |
| **Estimated runtime** | unit ~120 s; pgTAP ~60 s; full E2E ~56 min |

---

## Sampling Rate

- **After every task commit:** the touched workspace's vitest subset (pgTAP when SQL changes).
- **After every plan:** red-then-green one-project runs for new or rewritten specs, then one targeted green `e2e-run.sh --project <p>` run per affected project (CLAUDE.md operator ruling 2026-11-09); deltas recorded against `tests/e2e-runs/219-full-2` (1059).
- **Before `/gsd:verify-work`:** the phase's final plan makes one full-suite run, green, judged against 1059 plus the summed deltas.
- **Max feedback latency:** 120 s for unit sampling.

---

## Per-Task Verification Map

Plans run strictly one at a time on one stack (wave = plan number). Every `auto` task carries an `<automated>` verify; the one checkpoint (220-13 Task 2) is followed by an automated full-suite run. E2E tasks check the run directory's `wrapper-exit` and the absence of `VOID-host-suspend.txt`; the red-first runs are asserted non-zero in the same command.

### Per-task map

| Plan | Wave | Task | Name | Requirements | Type | Automated Command | Status |
|------|------|------|------|--------------|------|-------------------|--------|
| 220-01 | 1 | Task 1 | measureThemeContrast and evaluateTheme (deriveTheme unchanged in behaviour) | BRAND-05 | auto | `yarn workspace @openvaa/app-shared test:unit && yarn workspace @openvaa/app-shared typecheck && yarn workspace @openvaa/app-shared lint` | ⬜ |
| 220-01 | 1 | Task 2 | Move readWoff2Metrics into the Node-only subpath @openvaa/app-shared/fonts | BRAND-05 | auto | `yarn build --filter=@openvaa/app-shared && test -f packages/app-shared/dist/fonts.js -o -f packages/app-shared/dist/fonts/index.js && yarn workspace @openvaa/app-shared test:unit && yarn workspace @openvaa/app-shared typecheck && yarn workspace @openvaa/dev-seed test:unit && yarn workspace @openvaa/dev-seed typecheck && yarn assert:declared-imports && ! grep -rn "zlib\\|fonts" packages/app-shared/src/index.ts` | ⬜ |
| 220-01 | 1 | Task 3 | Targeted E2E run of the whole closure (perm-closed-project) | BRAND-05 | auto | `d=tests/e2e-runs/220-01-perm-closed-project; test "$(cat $d/wrapper-exit)" = 0 && ! test -e $d/VOID-host-suspend.txt` | ⬜ |
| 220-02 | 2 | Task 1 | Pin the subset and the refusals in pgTAP (RED), then extend the function (GREEN) | BRAND-05, BRAND-06 | auto | `yarn db:reset && yarn workspace @openvaa/supabase test:db && yarn check:schema-equivalence && yarn assert:migrations-frozen && yarn db:lint:sql` | ⬜ |
| 220-02 | 2 | Task 2 | Types, the stack and the skill texts | BRAND-05, BRAND-06 | auto | `yarn db:types && npx vitest run scripts/tests/generatedTypesTestHelpersGate.test.ts && grep -c "branding" .claude/skills/database/schema-reference.md && yarn prettier --check ".claude/skills/database/*.md"` | ⬜ |
| 220-02 | 2 | Task 3 | Targeted E2E run of the mail project | BRAND-05, BRAND-06 | auto | `d=tests/e2e-runs/220-02-candidate-mail; test "$(cat $d/wrapper-exit)" = 0 && ! test -e $d/VOID-host-suspend.txt` | ⬜ |
| 220-03 | 3 | Task 1 | Stored poster shape (app-shared) and the dev-seed template type | BRAND-05 | auto | `yarn build --filter=@openvaa/app-shared && yarn workspace @openvaa/app-shared test:unit && yarn workspace @openvaa/dev-seed test:unit && yarn workspace @openvaa/dev-seed typecheck` | ⬜ |
| 220-03 | 3 | Task 2 | Read side, PosterImage and the two poster call sites | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/utils src/lib/components/posterImage src/lib/api/adapters/supabase/dataProvider src/routes/contestant/login && yarn workspace @openvaa/frontend check` | ⬜ |
| 220-04 | 4 | Task 1 | perm-branding poster alt, expectPoster, spec and docs | BRAND-05 | auto | `yarn build --filter=@openvaa/dev-seed && yarn workspace @openvaa/dev-seed test:unit && yarn workspace @openvaa/dev-seed typecheck && yarn typecheck:tests && yarn eslint tests/tests/utils/branding.ts tests/tests/specs/perm/perm-branding.spec.ts && yarn prettier --check "apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md"` | ⬜ |
| 220-04 | 4 | Task 2 | Red-first run, then the whole-suite run (perm-closed-project) | BRAND-05 | auto | `d=tests/e2e-runs/220-04-perm-closed-project; test "$(cat $d/wrapper-exit)" = 0 && ! test -e $d/VOID-host-suspend.txt && test "$(cat tests/e2e-runs/220-04-perm-branding-red/wrapper-exit)" != 0 && test -z "$(git status --short apps packages tests)"` | ⬜ |
| 220-05 | 5 | Task 1 | _shared/mailBranding.ts with parity, escaping and fallback tests | BRAND-06 | auto | `yarn workspace @openvaa/supabase test:unit -- supabase/functions/_shared/mailBranding.test.ts && yarn workspace @openvaa/supabase typecheck && yarn assert:edge-env-defaults` | ⬜ |
| 220-05 | 5 | Task 2 | The render hook, account-access wiring and PUBLIC_ASSETS_URL plumbing | BRAND-06 | auto | `yarn workspace @openvaa/supabase test:unit && yarn workspace @openvaa/supabase typecheck && yarn assert:edge-env-defaults && yarn assert:edge-function-env && yarn assert:edge-function-env apps/supabase/supabase/functions/.env && yarn assert:env-pair-registry && yarn assert:env-names-current && grep -c "PUBLIC_ASSETS_URL" infra/modules/supabase/function-secrets.tf tests/scripts/e2e-run.sh apps/supabase/supabase/functions/.env.example` | ⬜ |
| 220-05 | 5 | Task 3 | Unbranded-mail regression in candidate-mail; red-first and targeted runs | BRAND-06 | auto | `yarn typecheck:tests && yarn eslint tests/tests/specs/contestant/candidate-mail.spec.ts && for d in tests/e2e-runs/220-05-candidate-mail tests/e2e-runs/220-05-perm-closed-project; do test "$(cat $d/wrapper-exit)" = 0 && ! test -e $d/VOID-host-suspend.txt \|\| exit 1; done; test "$(cat tests/e2e-runs/220-05-candidate-mail-red/wrapper-exit)" != 0 && test -z "$(git status --short apps packages tests)"` | ⬜ |
| 220-06 | 6 | Task 1 | themeForm and brandingGroups (shared by browser and server) | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/admin/branding && yarn workspace @openvaa/frontend check` | ⬜ |
| 220-06 | 6 | Task 2 | SVG sanitiser and upload rules | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/server/branding && yarn workspace @openvaa/frontend check` | ⬜ |
| 220-06 | 6 | Task 3 | BODY_SIZE_LIMIT in the production image and its guard | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/server/branding/bodySizeLimit.test.ts && grep -n "BODY_SIZE_LIMIT" apps/frontend/Dockerfile` | ⬜ |
| 220-07 | 7 | Task 1 | getBranding and saveBranding (conditional write, silent-refusal disambiguation) | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/adminWriter && yarn assert:project-scoped-queries && yarn assert:adapter-casts && yarn workspace @openvaa/frontend check` | ⬜ |
| 220-07 | 7 | Task 2 | uploadBrandingObject and removeBrandingObjects | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/adminWriter && yarn workspace @openvaa/frontend check` | ⬜ |
| 220-08 | 8 | Task 1 | Route, gate, contract, load, saveColours and reset | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/server/branding "src/routes/admin/(protected)/branding" src/lib/analytics && yarn workspace @openvaa/frontend check && yarn assert:no-session-in-loads && yarn assert:project-scoped-queries` | ⬜ |
| 220-08 | 8 | Task 2 | saveFont, saveImage and removeImage | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/server/branding "src/routes/admin/(protected)/branding" && yarn workspace @openvaa/frontend check && yarn workspace @openvaa/frontend lint && yarn assert:comment-hygiene` | ⬜ |
| 220-09 | 9 | Task 1 | The adminApp.branding namespace in seven catalogues | BRAND-05 | auto | `yarn assert:i18n-catalog-namespaces && yarn workspace @openvaa/frontend generate:translation-key-type && git diff --exit-code apps/frontend/src/lib/types/generated/translationKey.ts >/dev/null && node -e "const fs=require('fs');const flat=(o,p='')=>Object.entries(o).flatMap(([k,v])=>typeof v==='object'?flat(v,p+k+'.'):[[p+k,v]]);const ref=new Map(flat(JSON.parse(fs.readFileSync('apps/frontend/messages/en/adminApp.branding.json'))));for(const l of ['fi','sv','da','et','fr','lb']){const m=new Map(flat(JSON.parse(fs.readFileSync('apps/frontend/messages/'+l+'/adminApp.branding.json'))));for(const [k,v] of ref){if(!m.has(k))throw new Error(l+' lacks '+k);const ph=s=>(s.match(/\{\w+\}/g)\|\|[]).sort().join();if(ph(m.get(k))!==ph(v))throw new Error(l+' placeholders differ at '+k);}if(m.size!==ref.size)throw new Error(l+' has extra keys');}"` | ⬜ |
| 220-09 | 9 | Task 2 | ContrastCheck (summary, live count, accessible tables) | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/admin/branding/components/ContrastCheck && yarn workspace @openvaa/frontend check` | ⬜ |
| 220-09 | 9 | Task 3 | ColourForm (light, dark derived or custom, Advanced overrides, gated Save) | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/admin/branding/components && yarn workspace @openvaa/frontend check && yarn workspace @openvaa/frontend lint` | ⬜ |
| 220-10 | 10 | Task 1 | FontForm and ImageSlot | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run src/lib/admin/branding/components && yarn workspace @openvaa/frontend check && yarn workspace @openvaa/frontend lint` | ⬜ |
| 220-10 | 10 | Task 2 | The branding page, navigation and Admin home entry | BRAND-05 | auto | `yarn workspace @openvaa/frontend vitest run "src/routes/admin/(protected)" src/lib/dynamic-components/navigation && yarn workspace @openvaa/frontend check && yarn workspace @openvaa/frontend lint && yarn assert:comment-hygiene` | ⬜ |
| 220-10 | 10 | Task 3 | Targeted E2E run of the whole closure (perm-closed-project) | BRAND-05 | auto | `d=tests/e2e-runs/220-10-perm-closed-project; test "$(cat $d/wrapper-exit)" = 0 && ! test -e $d/VOID-host-suspend.txt && test -z "$(git status --short apps packages tests)"` | ⬜ |
| 220-11 | 11 | Task 1 | Template, triad, chain entry, README and the project-editor helper | BRAND-05 | auto | `yarn workspace @openvaa/dev-seed test:unit && yarn workspace @openvaa/dev-seed typecheck && yarn typecheck:tests && yarn eslint tests/playwright.config.ts tests/tests/setup/perm/perm-branding-editor.setup.ts tests/tests/setup/perm/perm-branding-editor.teardown.ts tests/tests/utils/supabaseAdminClient.ts && yarn assert:grant-permission-enum` | ⬜ |
| 220-11 | 11 | Task 2 | The perm-branding-editor spec | BRAND-05 | auto | `yarn typecheck:tests && yarn eslint tests/tests/specs/perm/perm-branding-editor.spec.ts && yarn assert:a11y-scan-wiring && yarn assert:e2e-coverage-tags` | ⬜ |
| 220-11 | 11 | Task 3 | Red-first and green targeted runs | BRAND-05 | auto | `d=tests/e2e-runs/220-11-perm-branding-editor; test "$(cat $d/wrapper-exit)" = 0 && ! test -e $d/VOID-host-suspend.txt && for r in red-a red-b; do test "$(cat tests/e2e-runs/220-11-perm-branding-editor-$r/wrapper-exit)" != 0 \|\| exit 1; done && test -z "$(git status --short apps packages tests)"` | ⬜ |
| 220-12 | 12 | Task 1 | Raster logo asset, template, triad and chain entry | BRAND-06 | auto | `file packages/dev-seed/src/assets/branding/logo.png \| grep -q "PNG image data" && yarn workspace @openvaa/dev-seed test:unit && yarn workspace @openvaa/dev-seed typecheck && yarn typecheck:tests && yarn eslint tests/playwright.config.ts tests/tests/setup/perm/perm-branding-mail.setup.ts tests/tests/setup/perm/perm-branding-mail.teardown.ts` | ⬜ |
| 220-12 | 12 | Task 2 | The perm-branding-mail spec | BRAND-06 | auto | `yarn typecheck:tests && yarn eslint tests/tests/specs/perm/perm-branding-mail.spec.ts && yarn assert:e2e-coverage-tags` | ⬜ |
| 220-12 | 12 | Task 3 | Red-first and green targeted runs | BRAND-06 | auto | `d=tests/e2e-runs/220-12-perm-branding-mail; test "$(cat $d/wrapper-exit)" = 0 && ! test -e $d/VOID-host-suspend.txt && for r in red-a red-b; do test "$(cat tests/e2e-runs/220-12-perm-branding-mail-$r/wrapper-exit)" != 0 \|\| exit 1; done && test -z "$(git status --short apps packages tests)"` | ⬜ |
| 220-13 | 13 | Task 1 | Documentation | BRAND-05, BRAND-06 | auto | `yarn prettier --check "apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md" "apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md" "apps/docs/src/routes/(content)/developers-guide/deployment/+page.md" && ! grep -n "has no customization editor" "apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md" && grep -c "PUBLIC_ASSETS_URL\\|BODY_SIZE_LIMIT" "apps/docs/src/routes/(content)/developers-guide/deployment/+page.md" && yarn workspace @openvaa/app-shared lint && yarn assert:comment-hygiene` | ⬜ |
| 220-13 | 13 | Task 2 | Human check of the editor and the branded mail | BRAND-05, BRAND-06 | checkpoint:human-verify | `— (checkpoint: human check; resume signal)` | ⬜ |
| 220-13 | 13 | Task 3 | The phase's full E2E run | BRAND-05, BRAND-06 | auto | `d=$(ls -d tests/e2e-runs/220-full* \| sort -V \| tail -1); test "$(cat $d/wrapper-exit)" = 0 && ! test -e $d/VOID-host-suspend.txt` | ⬜ |

### Requirement → test map


| Requirement | Behavior | Test Type | Automated Command | File Exists |
|-------------|----------|-----------|-------------------|-------------|
| BRAND-05 | `evaluateTheme`/`measureThemeContrast` report every pair per scheme; `deriveTheme`/`checkThemeContrast` unchanged | unit | `yarn workspace @openvaa/app-shared test:unit` | ❌ W0 |
| BRAND-05 | Contrast grid shows ratio and pass/fail as text; Save disabled and failing pairs named | component | frontend vitest | ❌ W0 |
| BRAND-05 | Actions: gate before form read; 401/403; invalid palette 400 with issues; an invalid unrelated member refused and named (D-11); merge preserves other members; 409 on concurrent edit; uploads removed on failure; replaced objects deleted | unit | frontend vitest | ❌ W0 |
| BRAND-05 | SVG sanitiser corpus; magic-byte checks; woff2 face detection; localized poster alt (D-12) | unit | frontend / app-shared vitest | ❌ W0 |
| BRAND-05 (SC3) | Non-holders of `project.edit_app_settings` cannot update `customization` or write `<p>/project/branding/*` (D-10) | pgTAP | `yarn workspace @openvaa/supabase test:db` | partial |
| BRAND-05 (SC1-3) | Editor flows end to end; voter app shows change on next load; non-holder refused through the editor and the direct path | E2E | `e2e-run.sh --project perm-branding-editor` (220-11) | ❌ W0 |
| BRAND-06 | `account_access_mail_settings` answers the branding subset only | pgTAP | `yarn workspace @openvaa/supabase test:db` | ❌ W0 |
| BRAND-06 | Content-colour parity with `deriveTheme`; SVG-only logo → text; unbranded HTML byte-identical; every locale renders | unit | `yarn workspace @openvaa/supabase test:unit` | ❌ W0 |
| BRAND-06 (SC4) | Mailpit: branded sign-in and recovery mails in every supported locale; unbranded mail unchanged | E2E | `e2e-run.sh --project perm-branding-mail` (220-12) | ❌ W0 |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

- [ ] app-shared theme tests for `evaluateTheme`/`measureThemeContrast`
- [ ] woff2 reader tests moved with the reader
- [ ] frontend SVG sanitiser test (malicious corpus + benign logo)
- [ ] branding page server-action tests
- [ ] `functions/_shared/mailBranding.test.ts` (parity)
- [ ] pgTAP test for the mail settings branding subset and the non-holder refusals
- [ ] `perm-branding-editor` spec + triad in `PERM_CHAIN` (220-11)
- [ ] `perm-branding-mail` spec + triad in `PERM_CHAIN` + raster logo fixture for the mail proof (220-12)
- [ ] localized poster alt tests: `StoredPosterSchema`, `parseStoredPoster`, `PosterImage` (220-03) and the `perm-branding` poster alt (220-04)
- [ ] `bodySizeLimit.test.ts` guard (220-06)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Production upload body limit (`BODY_SIZE_LIMIT`) | BRAND-05 | E2E runs on the Vite dev server, which has no adapter-node limit | After deploy, upload the largest permitted file through the editor on staging |
| Branded mail in real mail clients | BRAND-06 | Mailpit shows HTML, not client rendering | Send a sign-in mail from staging to Gmail/Outlook/Apple Mail and look |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 120 s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
