# Phase 229: Milestone Close - Context

**Gathered:** 2026-12-22
**Status:** Ready for research, then planning
**Source:** discussion with Kalle (2026-12-22, three rounds); questions prepared from the code at 04c6f61e7, origin/akita-ship-wip at 1fe3f8ec2 and the open items of the 219-228 VERIFICATION files

<domain>
## Phase Boundary

The milestone is proven green end to end on the code that will be reviewed, accessible in the changed voter flows, and documented. Requirements CLOSE-01, CLOSE-02, CLOSE-03.

Two small product changes are in, both from open sign-off items Kalle decided here: the single election's name and info on the results page (D-06), and a share event (D-07). Nothing else adds a feature.

Out of scope: cutting the branch into review PRs (`ship-review-stack`), squashing in-phase fix-up commits, deployment, taking PR #961 out of draft.
</domain>

<decisions>
## Implementation Decisions

### D-01 Merge the base first (Kalle)
`origin/akita-ship-wip` is **merged** into `feat/voter-production-readiness` before anything else in the phase. No rebase and no force-push. This replaces the handoff's `rebase --onto` plan.
- At 1fe3f8ec2 the base is 8 commits ahead (v2.21: Admin kit, question drafts, import and export) and a trial `git merge-tree` reports 26 conflicting files. Fetch again at execution: the base may have moved.
- Both sides added migrations 00033-00035. The base keeps its numbers (up to 00037); ours (`public_branding`, `account_mail_branding`, `public_posters`) take the next free ones, with `migrations.manifest.json`, the declarative schema, pgTAP and every reference to the old numbers following. `deploy/staging` is at 00025, so it has applied none of them. Other hosted databases were not checked.
- A file that merges without a conflict can still be wrong: both sides changed the Admin App, `AdminNav`, routes, events, the seed writer and app-shared exports. The merge closes only on the full local gates and targeted runs of the affected projects.

### D-02 Adopt all seven parked throwaways, tidied (Kalle)
All 46 tests of 224 (6), 225 (7), 226 (11), 227 (8 + 2) and 228 (8 + 4) become canonical: test ids registered in `testIds.ts`, tests that write shared rows given a dataset of their own or `workers: 1`, overlaps merged. A test may be merged into another only when every assertion survives; record where each of the 46 went. The parked copies are then removed. Notes for adoption are in 225-VERIFICATION, 227-11-SUMMARY and 228-12/228-13-SUMMARY.

### D-03 One full run, on the final code (CLOSE-01)
Made after the merge, the adoption and every fix. Judged against the last full run with the summed per-phase deltas, plus the base's own delta from v2.21 and the adopted tests. The E2E Hard Rule holds. Any later change to product or test code voids it as the closing evidence.

### D-04 Accessibility sign-off: automated, then Kalle's walk (CLOSE-02)
- Automated: axe in both colour schemes, keyboard, 320 px reflow and overflow, and screenshots, over the front page, top bar, content pages, video, weights and live results. Findings are fixed in the phase.
- Then **one** consolidated checklist for Kalle covering screen reader and device checks, folding in every open human item of 219 and 222-228. CLOSE-02 is complete only when Kalle has walked it; until then it is recorded as awaiting the walk, never as passed.

### D-05 CI evidence and visual baselines through an evidence branch (Kalle authorizes the push)
Pushing one-commit `ci-evidence/229-*` branches is authorized, as in 221/222 (a single commit on `origin/main` without `.planning/`; 221-15-SUMMARY records why). The `Voter Results - Desktop` and `- Mobile` baselines are re-captured from CI's Linux actuals only after the diff is seen to show nothing but intended changes. If the artifacts cannot be downloaded here, ask Kalle to fetch them. No other branch may be pushed.

### D-06 Results page with one election to show (Kalle)
When the project has several elections but exactly one of the voter's selected elections has nominations, the page shows that election's **name as plain text** where the picker was, with its **info text** below when it has one. No one-option picker. It applies both when the voter selected one election and when they selected several of which one has nominations. Unchanged: a project with a single election shows neither, and two or more elections with nominations show the picker.

### D-07 Share event (Kalle's privacy approval, 2026-12-22; replaces 223's A8)
`share {method: 'sheet' | 'clipboard', outcome: 'completed' | 'cancelled'}`
- `sheet` + `completed` when the share sheet resolves; `sheet` + `cancelled` on its `AbortError`; `clipboard` + `completed` when the link is copied, also as the fallback after a failed sheet. A failed copy sends nothing. `clipboard` + `cancelled` cannot occur, and the schema should refuse it.
- Not sensitive; the consent rules of every other event. No address, page, app or recipient.
- A schema member, fixtures, catalogue row, the ShareAction docblock ("no analytics event is sent" becomes untrue), tests, and a dated addendum to 228-PRIVACY-REVIEW.md.

### D-08 Investigate the slow second tab (Kalle)
Find why the second Contestant App tab spent 9.5 s between the document's answer and its first data request (fc6925984, 227-08-SUMMARY). If the app causes it, fix the app and return the wait to its former budget. If it is this 4-CPU host, keep `CONTESTANT_HOME_SHOWN_TIMEOUT` and record the evidence. If the cause cannot be established, say so rather than choosing one.

### D-09 Phase 223 assumptions (Kalle)
A1-A7 and A9-A12 are confirmed. A8 is replaced by D-07.

### D-10 Translations: no native review (Kalle, 2026-12-22, second answer)
"Review will be skipped." This replaces the review sheet chosen earlier the same day: no sheet is made and no reviewer is awaited. The da, et, fr and lb strings ship machine-written; the milestone records say so. Catalogue parity and the placeholder checks still hold.

### D-11 Docs and skills (CLOSE-03)
Check, do not assume, that the docs site and skills describe branding, the video player, weights, live results and the new settings after the merge. Known item, corrected 2026-12-22: a test condition's `contestantApp.servedEntityTypes` **replaces** the stored map (`SETTINGS_REPLACED_WHOLE` in `mergeSettings.ts`), so a type the variant leaves out is not served. 228-VERIFICATION info 2 says the opposite and is wrong. Document it and pin it with a unit test.

### D-12 Kalle's devices for the walk
iPhone with iOS Safari, and macOS Safari; the screen reader is therefore VoiceOver on both. The checklist asks for nothing else, and names Android/TalkBack and Windows screen readers as not covered.

### D-13 Localized publisher logo stays out
Kalle: already implemented on another branch. Found on `feat/v2.18-contestant-production` (PR #920): a64b7c768b, a872d2b966, 65dbedf0fe, 2a425b6762, 2026-12-20. That branch merged this one through Phase 224 (5792372ef8) and v2.22, and holds our three migrations as 00048-00050. Not built here. The pending todo is annotated, not closed, until that code reaches the base.

### D-14 Settled from the research (Claude, open to Kalle's correction)
- Visual baselines are rendered in the pinned visual container, as the roadmap criterion says; CI on the evidence branch confirms them.
- The CI `e2e-tests` limit is raised to fit the grown suite, by the workflow's own rule scaled to the new test count, with the comment saying so. Sharding is a todo.
- Migrations stay at 00038-00040. PR #960 uses 00039-00046 (and by PROJECT.md 00038); whichever merges second renumbers.
- Seven settings missing from the developers' settings table are documented.

### Claude's Discretion
- Plan split and the order after the merge; which new datasets the adopted tests need; the form of the checklist and the review sheet.
- Whether the closing full run is made here (3 workers) or read from the evidence branch as well.
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/voter-production/ROADMAP.md` § Phase 229; `REQUIREMENTS.md` CLOSE-01..03
- `CLAUDE.md` § E2E Hard Rule, Results Navigation Invariants, Context Destructuring Rule, Comment Hygiene; `.agents/code-review-checklist.md`
- `apps/supabase/README.md` (appended migrations, the manifest); `.claude/skills/database/`
- Open human items: the `human_verification` blocks of `219`, `222`, `223`, `224`, `225`, `226`, `227` and `228`-VERIFICATION.md under `.planning/workstreams/voter-production/phases/`
- Parked specs: `phases/224-content-pages/throwaway/`, `225-question-weights/throwaway/`, `226-live-top-results/throwaway/`, `227-small-ports-and-settings/throwaway/`, `228-analytics-and-research-hooks/throwaway/`
- `phases/221-video-audit-and-player-rework/221-15-SUMMARY.md` and `phases/223-front-pages-and-sharing/223-15-SUMMARY.md` (evidence branches, baselines)
- `phases/227-small-ports-and-settings/227-08-SUMMARY.md` (the slow tab), `227-11-SUMMARY.md` (notes for this phase), `scripts/e2e_check.py`
- `phases/228-analytics-and-research-hooks/228-PRIVACY-REVIEW.md`, `228-13-SUMMARY.md`
- `apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte`; `apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte`; `apps/frontend/src/lib/analytics/events.schema.ts`; `tests/tests/helpers/timeouts.ts`; `tests/playwright.config.ts`
</canonical_refs>

<code_context>
## Existing Code Insights

- The results picker renders when `dataRoot.elections.length > 1 && electionsWithNominations.length > 1`, and the election info text sits inside the same condition, so both vanish together.
- The picker carries `view-transition-name: results-election-select`; the plain-text name must respect the Results Navigation Invariants, and neither results `+layout.ts` changes.
- The base changed `events.schema.ts` too (`adminQuestions_exported`, `adminQuestions_imported`), so the event lists, fixtures and catalogue need the union of both sides.
- The last complete full runs are 220-09-full-1 and 221-full-2, with 223's whole-default-suite run after them; which one is the comparison base is for research to settle.
</code_context>

<deferred>
## Deferred Ideas

- Cutting the branch into a review stack, after the milestone closes.
</deferred>

---

*Phase: 229-milestone-close*
*Context gathered: 2026-12-22*
