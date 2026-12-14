---
phase: 245
slug: category-and-question-management
status: draft
nyquist_compliant: true
wave_0_complete: false
created: 2026-12-13
---

# Phase 245 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Built from `245-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (jsdom, `expectNoAxeViolations`); pgTAP (`supabase test db`); Playwright through `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions src/routes/admin/\(protected\)/questions src/lib/api/adapters/supabase/adminWriter src/lib/analytics/pageviewRoutes.test.ts` |
| **Full suite command** | `yarn test:unit && yarn lint:check && yarn workspace @openvaa/frontend check && yarn typecheck`; DB, inside one stack-lock hold: `yarn db:reset && yarn workspace @openvaa/supabase test:db && yarn db:lint:sql && yarn check:schema-equivalence` |
| **Estimated runtime** | quick ~60 s; unit suite ~10 min; pgTAP ~3 min; full E2E ~55 min |

---

## Sampling Rate

- **After every task commit:** the quick vitest command. For DB tasks, pgTAP `83` plus `00-helpers` in a hold.
- **After every plan:** `yarn lint:check`, `frontend check` and `yarn test:unit` (the whole frontend suite, not only admin). Also a targeted E2E run per touched project: `admin-questions`; `admin-a11y-scan` whenever `/admin/questions` changes; `admin-contestants` after a `supabaseAdminWriter.ts` / `refusalCodes.ts` change (245-03, 245-13) and for the menu (245-14); `admin-access`, `admin-nomination-review` and `admin-account-flows` for the AdminNav and front-page change (245-14); `voter-journey` in 245-06, 245-08 and 245-13. Every new test is red first.
- **Phase gate (final plan):** the full run `245-full`. The expected total, 1044 + 42 (`admin-questions`) + 2 (`admin-a11y-scan`) = 1088 plus any review-session deltas recorded in `245-baseline.md`, and the per-project expectation `245-14-expected.json`, are committed before the run. Every other project must equal `restack-full` title for title.
- **Max feedback latency:** 120 s for the quick loop.

---

## Per-Task Verification Map

### Per-task rows

One row per task of the 14 plans. Command = the task's `<verify><automated>` (every command runs from `/home/user/voting-advice-application`; the leading `cd` is omitted). "E2E (run evidence)" commands read a run directory written by the phase's `e2e-hold.sh`; red-run checks read `summary.json` `byProject[<project>]`. File Exists: ✅ = the command's test files exist before the task; ❌ W0 = the task writes the test first (RED) and it exists after its first commit.

| Task ID | Plan | Wave | Requirement | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|-----------|-------------------|-------------|--------|
| 245-01-T1 | 245-01 | 1 | MANAGE-01, MANAGE-02, MANAGE-03, MANAGE-04, MANAGE-05, MANAGE-06 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && bash -n $P/scripts/e2e-hold.sh && bash -n $P/scripts/applied-gate.sh && node --check $P/scripts/project-pins.mjs && command grep -q 'WT=/home/user/voting-advice-application' $P/scripts/e2e-hold.sh && command grep -q '245-applied-versions.txt' $P/scripts/applied-gate.sh && command grep -q "tests/e2e-runs/" $P/scripts/project-pins.mjs && test -f tests/e2e-runs/restack-full/summary.json -o -n "$(command grep -o 'Baseline: .*' $P/evidence/245-baseline.md)" && command grep -q '^Baseline: restack-full' $P/evidence/245-baseline.md && command grep -q 'Review-session deltas' $P/evidence/245-baseline.md && test "$(git ls-files \| command grep -c 'jobStore\.type\.ts')" = 0 && test -n "$(git ls-files apps/frontend/src/lib/server/admin/jobs/jobInfo.type.ts)" && test ! -e apps/frontend/src/lib/components/controller && test -n "$(git ls-files apps/frontend/src/lib/admin/components/jobs/)" && ! git grep -q getUUID -- apps packages tests && test -z "$(git ls-files 'apps/frontend/messages/*/adminApp.factorAnalysis.json')" && node -e "const b=require('./tests/e2e-runs/restack-full/summary.json').byProject; const want={'admin-access':17,'admin-contestants':47,'a11y-smoke':26,'admin-a11y-scan':14}; for (const [k,v] of Object.entries(want)) if(!b[k] \|\| b[k].total!==v) process.exit(1)"` | ❌ W0 | ⬜ pending |
| 245-01-T2 | 245-01 | 1 | MANAGE-01, MANAGE-02, MANAGE-03, MANAGE-04, MANAGE-05, MANAGE-06 | unit | `for l in da en et fi fr lb sv; do node -e "const j=require('./apps/frontend/messages/'+process.argv[1]+'/adminApp.questions.json'); if(!j['adminApp.questions']) process.exit(1)" $l \|\| exit 1; done && command grep -q 'adminApp.questions.json' apps/frontend/project.inlang/settings.json && command grep -q "adminApp.questions.reorder.leaveConfirm" apps/frontend/src/lib/types/generated/translationKey.ts && yarn workspace @openvaa/frontend vitest run src/lib/i18n && yarn assert:i18n-catalog-namespaces` | ✅ | ⬜ pending |
| 245-01-T3 | 245-01 | 1 | MANAGE-01, MANAGE-02, MANAGE-03, MANAGE-04, MANAGE-05, MANAGE-06 | static | `command grep -q '245-01 gates' .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-baseline.md && yarn assert:admin-kit-markup && yarn assert:comment-hygiene` | ✅ | ⬜ pending |
| 245-02-T1 | 245-02 | 1 | MANAGE-01, MANAGE-02, MANAGE-04 | unit (TDD) | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/questionAdmin.schema.test.ts && yarn workspace @openvaa/frontend vitest run src/lib/admin/questions/externalId.test.ts src/lib/admin/questions/listQuery.test.ts` | ❌ W0 | ⬜ pending |
| 245-02-T2 | 245-02 | 1 | MANAGE-01, MANAGE-02, MANAGE-04 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions && yarn workspace @openvaa/app-shared test:unit && yarn assert:comment-hygiene` | ❌ W0 | ⬜ pending |
| 245-03-T1 | 245-03 | 2 | MANAGE-01, MANAGE-02, MANAGE-04, MANAGE-05 | unit (TDD) | `! yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts -t 'question management' && yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts -t 'nomination review'` | ❌ W0 | ⬜ pending |
| 245-03-T2 | 245-03 | 2 | MANAGE-01, MANAGE-02, MANAGE-04, MANAGE-05 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts && yarn assert:project-scoped-queries && yarn assert:adapter-casts && yarn assert:comment-hygiene` | ❌ W0 | ⬜ pending |
| 245-04-T1 | 245-04 | 2 | MANAGE-01 | unit | `yarn workspace @openvaa/frontend vitest run src/lib/routes src/lib/analytics && yarn test:unit:tests && yarn typecheck:tests && command grep -q "name: 'admin-questions'" tests/playwright.config.ts && node -e "const s=require('fs').readFileSync('tests/playwright.config.ts','utf8'); const a=s.slice(s.indexOf('const PERM_CHAIN_ANCHOR'), s.indexOf('];', s.indexOf('const PERM_CHAIN_ANCHOR'))); if(!a.includes(\"'admin-questions'\")) process.exit(1)"` | ✅ | ⬜ pending |
| 245-04-T2 | 245-04 | 2 | MANAGE-01 | static | `yarn typecheck:tests && yarn eslint tests/tests/fixtures/admin/adminQuestions.fixture.ts && command grep -q "restoreBaseSortOrders" tests/tests/fixtures/admin/adminQuestions.fixture.ts && command grep -q "UI_NAME_MARKER" tests/tests/fixtures/admin/adminQuestions.fixture.ts` | ✅ | ⬜ pending |
| 245-04-T3 | 245-04 | 2 | MANAGE-01 | E2E (run evidence) | `yarn typecheck:tests && test -f tests/e2e-runs/245-04-red-admin-questions/summary.json && node -e "const q=require('./tests/e2e-runs/245-04-red-admin-questions/summary.json').byProject['admin-questions']; if(q.failed!==2 \|\| q.passed!==0 \|\| q.didNotRun!==0) process.exit(1)" && command grep -q 'green comes in 245-07' .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-04-e2e.md` | ❌ W0 | ⬜ pending |
| 245-04-T4 | 245-04 | 2 | MANAGE-01 | unit | `yarn lint:check && yarn workspace @openvaa/frontend check && yarn workspace @openvaa/frontend test:unit && command grep -q "^## Gates" .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-04-e2e.md` | ✅ | ⬜ pending |
| 245-05-T1 | 245-05 | 2 | MANAGE-03 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions/reorderModel.test.ts` | ❌ W0 | ⬜ pending |
| 245-05-T2 | 245-05 | 2 | MANAGE-03 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions && yarn assert:admin-kit-markup && git diff --quiet origin/feat/admin-content-editing~0 -- apps/frontend/src/lib/components/ranking/sortable.svelte.ts` | ❌ W0 | ⬜ pending |
| 245-06-T1 | 245-06 | 3 | MANAGE-01 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run 'src/routes/admin/(protected)/questions/page.server.test.ts' src/lib/analytics/pageviewRoutes.test.ts src/lib/routes/routeConsistency.test.ts` | ❌ W0 | ⬜ pending |
| 245-06-T2 | 245-06 | 3 | MANAGE-01 | E2E (run evidence) | `yarn typecheck:tests && yarn assert:a11y-scan-wiring && for r in 245-06-red-admin-questions 245-06-red-admin-a11y-scan; do test -f tests/e2e-runs/$r/summary.json \|\| exit 1; done && node -e "const q=require('./tests/e2e-runs/245-06-red-admin-questions/summary.json').byProject['admin-questions']; const a=require('./tests/e2e-runs/245-06-red-admin-a11y-scan/summary.json').byProject['admin-a11y-scan']; if(q.failed!==4 \|\| q.passed!==0 \|\| q.didNotRun!==0 \|\| a.failed!==2 \|\| a.passed!==a.total-2 \|\| a.didNotRun!==0) process.exit(1)" && command grep -q 'green comes in 245-07' .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-06-e2e.md` | ❌ W0 | ⬜ pending |
| 245-06-T3 | 245-06 | 3 | MANAGE-01 | unit | `yarn lint:check && yarn workspace @openvaa/frontend check && yarn workspace @openvaa/frontend test:unit && command grep -q "^## Gates" .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-06-e2e.md` | ✅ | ⬜ pending |
| 245-07-T1 | 245-07 | 4 | MANAGE-01 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions && yarn assert:admin-kit-markup` | ❌ W0 | ⬜ pending |
| 245-07-T2 | 245-07 | 4 | MANAGE-01 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run 'src/routes/admin/(protected)/questions' && yarn assert:admin-kit-markup && yarn workspace @openvaa/frontend check` | ❌ W0 | ⬜ pending |
| 245-07-T3 | 245-07 | 4 | MANAGE-01 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && for p in admin-questions admin-a11y-scan voter-journey; do d=$(ls -d tests/e2e-runs/245-07-$p tests/e2e-runs/245-07-$p-r* 2>/dev/null \| tail -1); test -n "$d" && node $P/scripts/project-pins.mjs "$d" $p \|\| exit 1; done && command grep -q 'admin-questions +4' $P/evidence/245-07-e2e.md` | ✅ | ⬜ pending |
| 245-08-T1 | 245-08 | 5 | MANAGE-04 | E2E (run evidence) | `yarn typecheck:tests && node -e "const p=require('./tests/e2e-runs/245-08-red-admin-questions/summary.json').byProject['admin-questions']; if(p.failed!==9 \|\| p.passed!==4 \|\| p.didNotRun!==0) process.exit(1)"` | ❌ W0 | ⬜ pending |
| 245-08-T2 | 245-08 | 5 | MANAGE-04 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run 'src/routes/admin/(protected)/questions/page.server.test.ts'` | ❌ W0 | ⬜ pending |
| 245-08-T3 | 245-08 | 5 | MANAGE-04 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run 'src/routes/admin/(protected)/questions' src/lib/admin/questions && yarn assert:admin-kit-markup` | ❌ W0 | ⬜ pending |
| 245-08-T4 | 245-08 | 5 | MANAGE-04 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && for p in admin-questions admin-a11y-scan voter-journey; do d=$(ls -d tests/e2e-runs/245-08-$p tests/e2e-runs/245-08-$p-r* 2>/dev/null \| tail -1); test -n "$d" && node $P/scripts/project-pins.mjs "$d" $p \|\| exit 1; done && command grep -q '+9' $P/evidence/245-08-e2e.md` | ✅ | ⬜ pending |
| 245-09-T1 | 245-09 | 6 | MANAGE-05, MANAGE-02 | E2E (run evidence) | `yarn typecheck:tests && node -e "const p=require('./tests/e2e-runs/245-09-red-admin-questions/summary.json').byProject['admin-questions']; if(p.failed!==11 \|\| p.passed!==13 \|\| p.didNotRun!==0) process.exit(1)"` | ❌ W0 | ⬜ pending |
| 245-09-T2 | 245-09 | 6 | MANAGE-05, MANAGE-02 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run 'src/routes/admin/(protected)/questions/page.server.test.ts' src/lib/admin/questions/components/DeleteQuestionBody.svelte.test.ts` | ❌ W0 | ⬜ pending |
| 245-09-T3 | 245-09 | 6 | MANAGE-05, MANAGE-02 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run 'src/routes/admin/(protected)/questions' src/lib/admin/questions && yarn assert:admin-kit-markup` | ❌ W0 | ⬜ pending |
| 245-09-T4 | 245-09 | 6 | MANAGE-05, MANAGE-02 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && for p in admin-questions admin-a11y-scan; do d=$(ls -d tests/e2e-runs/245-09-$p tests/e2e-runs/245-09-$p-r* 2>/dev/null \| tail -1); test -n "$d" && node $P/scripts/project-pins.mjs "$d" $p \|\| exit 1; done && command grep -q '+11' $P/evidence/245-09-e2e.md` | ✅ | ⬜ pending |
| 245-10-T1 | 245-10 | 7 | MANAGE-02 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions/categoryForm.test.ts` | ❌ W0 | ⬜ pending |
| 245-10-T2 | 245-10 | 7 | MANAGE-02 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run 'src/routes/admin/(protected)/questions' src/lib/analytics/pageviewRoutes.test.ts src/lib/routes/routeConsistency.test.ts` | ❌ W0 | ⬜ pending |
| 245-10-T3 | 245-10 | 7 | MANAGE-02 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && for p in admin-questions admin-a11y-scan; do d=$(ls -d tests/e2e-runs/245-10-$p tests/e2e-runs/245-10-$p-r* 2>/dev/null \| tail -1); test -n "$d" && node $P/scripts/project-pins.mjs "$d" $p \|\| exit 1; done && node -e "const q=require('./tests/e2e-runs/'+process.argv[1]+'/summary.json').byProject['admin-questions']; if(q.passed!==24) process.exit(1)" "$(ls tests/e2e-runs \| command grep '^245-10-admin-questions' \| tail -1)"` | ✅ | ⬜ pending |
| 245-11-T1 | 245-11 | 8 | MANAGE-02 | E2E (run evidence) | `yarn typecheck:tests && node -e "const p=require('./tests/e2e-runs/245-11-red-admin-questions/summary.json').byProject['admin-questions']; if(p.failed!==7 \|\| p.passed!==24 \|\| p.didNotRun!==0) process.exit(1)"` | ❌ W0 | ⬜ pending |
| 245-11-T2 | 245-11 | 8 | MANAGE-02 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions 'src/routes/admin/(protected)/questions' && yarn assert:admin-kit-markup && yarn workspace @openvaa/frontend check` | ❌ W0 | ⬜ pending |
| 245-11-T3 | 245-11 | 8 | MANAGE-02 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && for p in admin-questions admin-a11y-scan; do d=$(ls -d tests/e2e-runs/245-11-$p tests/e2e-runs/245-11-$p-r* 2>/dev/null \| tail -1); test -n "$d" && node $P/scripts/project-pins.mjs "$d" $p \|\| exit 1; done && command grep -q '+7' $P/evidence/245-11-e2e.md` | ✅ | ⬜ pending |
| 245-12-T1 | 245-12 | 9 | MANAGE-03, MANAGE-05 | pgTAP (red at 00035, output evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && command grep -q "Failed" $P/evidence/245-12-red-00035.txt && ! command grep -q "Bad plan" $P/evidence/245-12-red-00035.txt && tail -1 $P/evidence/245-applied-versions.txt \| command grep -q "red last:00035 .*verdict=ok" && git log -1 --format=%s \| command grep -q "^test(245-12)"` | ❌ W0 | ⬜ pending |
| 245-12-T2 | 245-12 | 9 | MANAGE-03, MANAGE-05 | pgTAP | `flock -o /tmp/claude-0/openvaa-stack.lock bash -c 'yarn db:reset && bash .planning/workstreams/admin-content/phases/245-category-and-question-management/scripts/applied-gate.sh task2-verify last 00036 && yarn workspace @openvaa/supabase test:db supabase/tests/database/00-helpers.test.sql supabase/tests/database/83-admin-reorder-questions.test.sql && yarn db:lint:sql' && yarn assert:migrations-frozen && yarn assert:rpc-nullability` | ✅ | ⬜ pending |
| 245-12-T3 | 245-12 | 9 | MANAGE-03, MANAGE-05 | pgTAP | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && git log -1 --format=%s \| command grep -q "^feat(245-12): admin_reorder_questions" && git branch -r --contains HEAD \| command grep -q "origin/feat/admin-content-editing" && command grep -q "full-pgtap last:00036 .*verdict=ok" $P/evidence/245-applied-versions.txt && yarn assert:migrations-frozen && yarn assert:rpc-nullability && command grep -q "admin_reorder_questions" .claude/skills/database/schema-reference.md` | ✅ | ⬜ pending |
| 245-13-T1 | 245-13 | 10 | MANAGE-03 | E2E (run evidence) | `yarn typecheck:tests && node -e "const p=require('./tests/e2e-runs/245-13-red-admin-questions/summary.json').byProject['admin-questions']; if(p.failed!==9 \|\| p.passed!==31 \|\| p.didNotRun!==0) process.exit(1)"` | ❌ W0 | ⬜ pending |
| 245-13-T2 | 245-13 | 10 | MANAGE-03 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/adminWriter 'src/routes/admin/(protected)/questions/page.server.test.ts'` | ❌ W0 | ⬜ pending |
| 245-13-T3 | 245-13 | 10 | MANAGE-03 | unit (TDD) | `yarn workspace @openvaa/frontend vitest run src/lib/admin/questions 'src/routes/admin/(protected)/questions' && yarn assert:admin-kit-markup && yarn workspace @openvaa/frontend check` | ❌ W0 | ⬜ pending |
| 245-13-T4 | 245-13 | 10 | MANAGE-03 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && for p in admin-questions admin-a11y-scan admin-contestants voter-journey; do d=$(ls -d tests/e2e-runs/245-13-$p tests/e2e-runs/245-13-$p-r* 2>/dev/null \| tail -1); test -n "$d" && node $P/scripts/project-pins.mjs "$d" $p \|\| exit 1; done && command grep -q '+9' $P/evidence/245-13-e2e.md` | ✅ | ⬜ pending |
| 245-14-T1 | 245-14 | 11 | MANAGE-01, MANAGE-02, MANAGE-03, MANAGE-04, MANAGE-05, MANAGE-06 | E2E (red run) + static | `command grep -c "getRoute.current('AdminAppQuestions')" apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte 'apps/frontend/src/routes/admin/(protected)/+page.svelte' && node -e "const p=require('./tests/e2e-runs/245-14-red-admin-questions/summary.json').byProject['admin-questions']; if(p.failed!==2 \|\| p.passed!==40 \|\| p.didNotRun!==0) process.exit(1)" && command grep -q "origin/feat/voter-production-readiness" .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-14-v220.md` | ❌ W0 | ⬜ pending |
| 245-14-T2 | 245-14 | 11 | MANAGE-01, MANAGE-02, MANAGE-03, MANAGE-04, MANAGE-05, MANAGE-06 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && for p in admin-questions admin-contestants admin-access admin-a11y-scan admin-nomination-review admin-account-flows; do d=$(ls -d tests/e2e-runs/245-14-$p tests/e2e-runs/245-14-$p-r* 2>/dev/null \| tail -1); test -n "$d" && node $P/scripts/project-pins.mjs "$d" $p && node -e "const e=require('./'+process.argv[3]); const s=require('./'+process.argv[1]+'/summary.json').byProject[process.argv[2]]; if(s.passed!==e[process.argv[2]]) process.exit(1)" "$d" $p $P/evidence/245-14-expected.json \|\| exit 1; done && command grep -q "^Expected: " $P/evidence/245-14-full-run.md && git log --format=%s -- $P/evidence/245-14-full-run.md \| command grep -q "full-run expectation"` | ✅ | ⬜ pending |
| 245-14-T3 | 245-14 | 11 | MANAGE-01, MANAGE-02, MANAGE-03, MANAGE-04, MANAGE-05, MANAGE-06 | E2E (run evidence) | `P=.planning/workstreams/admin-content/phases/245-category-and-question-management && d=$(ls -d tests/e2e-runs/245-full tests/e2e-runs/245-full-r* 2>/dev/null \| tail -1) && test -n "$d" && ! test -f "$d/VOID-host-suspend.txt" && node -e "const s=require('./'+process.argv[1]+'/summary.json'); const e=Number(require('fs').readFileSync(process.argv[2],'utf8').match(/^Expected: (\d+)/m)[1]); const x=require('./'+process.argv[3]); if(s.counts.failed!==0 \|\| s.counts.didNotRun!==0 \|\| s.counts.passed!==e \|\| x.total!==e) process.exit(1); for (const [p,n] of Object.entries(x)) { if (p==='total') continue; const b=s.byProject[p]; if(!b \|\| b.passed!==n \|\| b.total!==n) { console.error(p, b && b.passed, n); process.exit(1); } }" "$d" $P/evidence/245-14-full-run.md $P/evidence/245-14-expected.json && node $P/scripts/project-pins.mjs "$d" $(node -e "console.log(Object.keys(require('./'+process.argv[1])).filter(k=>k!=='total').join(' '))" $P/evidence/245-14-expected.json) --baseline tests/e2e-runs/restack-full && command grep -q "MANAGE-06" $P/evidence/245-14-full-run.md` | ✅ | ⬜ pending |

### Requirement-level map

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| MANAGE-01 | Grouping, filter semantics, effective status (3 states), Status filter overlap, totals | unit | `listModel.test.ts`, `listQuery.test.ts` | ❌ W0 | ⬜ pending |
| MANAGE-01 | Load: draft-inclusive reads, counts joined, counts failure → "—", no calls when not admitted | unit | `questions/page.server.test.ts` | ❌ W0 | ⬜ pending |
| MANAGE-01 | Writer `readQuestionManagement`, `questionAnswerCounts` | unit | `supabaseAdminWriter.test.ts` | ✅ extend | ⬜ pending |
| MANAGE-01 | Sections, five filters, counts equal service-role counts | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-02 | Create (draft, appended, non-UUID external id), edit (merge locales, OV007 banner), type change confirm | unit | `categories/**/page.server.test.ts`, `externalId.test.ts`, `CategoryForm.svelte.test.ts` | ❌ W0 | ⬜ pending |
| MANAGE-02 | Create, edit in all 7 locales, delete empty category, conflict banner | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-03 | `admin_reorder_questions`: role matrix, 22023, OV013, positions, only moved rows bump, refusal leaves order whole | pgTAP | `83-admin-reorder-questions.test.sql` (red before `00036`) | ❌ W0 | ⬜ pending |
| MANAGE-03 | `reorderModel`, `reorderDrag`, `ReorderControls` + axe, action refusals | unit | quick run | ❌ W0 | ⬜ pending |
| MANAGE-03 | Keyboard and drag reorder; reload keeps order; forced failure leaves old order; stale → Reload | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-04 | `readiness.ts` rules; actions re-check on the re-read row; 422 reasons | unit | `readiness.test.ts`, `questions/page.server.test.ts` | ❌ W0 | ⬜ pending |
| MANAGE-04 | Publish disabled with reason; category dialog states N; publish/unpublish owned category | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-05 | Question delete strips answers; non-empty category delete → 23503 | pgTAP | `83-…` (negative control in a hold) | ❌ W0 | ⬜ pending |
| MANAGE-05 | Delete body: counts 0 / n / unknown, Unpublish instead + axe | component | quick run | ❌ W0 | ⬜ pending |
| MANAGE-05 | Counts named, type-to-confirm delete, Unpublish instead, non-empty category explained | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| MANAGE-06 | Route constants and `pageviewRoutes` registration | unit | `pageviewRoutes.test.ts`, `routeConsistency.test.ts` | ✅ | ⬜ pending |
| MANAGE-06 | AdminNav entry (en, fi) and front-page entry lead to the list | E2E | `--project admin-questions` | ❌ W0 | ⬜ pending |
| all | 7-locale parity of `adminApp.questions.json`; catalog namespaces | unit/static | `translations.test.ts`; `yarn assert:i18n-catalog-namespaces` | ✅ extend | ⬜ pending |
| all | Admin kit markup guard | static | `yarn assert:admin-kit-markup` | ✅ | ⬜ pending |
| all | Light/dark axe of the list page | E2E | `--project admin-a11y-scan` (14 → 16) | ✅ extend | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red*

---

## Wave 0 Requirements

- [ ] `apps/supabase/supabase/tests/database/83-admin-reorder-questions.test.sql` — red before migration `00036`
- [ ] `apps/frontend/src/lib/admin/questions/{readiness,listQuery,listModel,reorderModel,externalId}.test.ts`
- [ ] Component tests for the new components and `CategoryForm`
- [ ] `routes/admin/(protected)/questions/page.server.test.ts` and `categories/**/page.server.test.ts`
- [ ] `tests/tests/specs/admin/admin-questions.spec.ts`, its fixture and data module; the `admin-questions` project in `playwright.config.ts`
- [ ] `245-…/scripts/e2e-hold.sh` and `applied-gate.sh` (copied from an earlier phase, paths adjusted)

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| Visual fit of the list and reorder mode with the operator's branding | MANAGE-01, MANAGE-03 | Taste; axe and E2E cover function and contrast | Open `/admin/questions` in light and dark, reorder a category, check against `245-UI-SPEC.md` |
| Native review of the six non-en locales of `adminApp.questions.json` | all | Translation quality | A native speaker reads each locale file |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120 s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
