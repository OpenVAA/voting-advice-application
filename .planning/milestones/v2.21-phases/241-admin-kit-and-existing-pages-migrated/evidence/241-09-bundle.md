# 241-09 — KIT-04 bundle and CSS measurement against the pre-phase tree

## Snapshots

- **PRE** = `7b4c9acbc22109b4fc97e8252996f3836377de85`, the parent of `eac400c41` (`feat(241-01): admin kit messages, FormField and CheckboxGroup`), the first commit that added `apps/frontend/messages/en/adminApp.kit.json` (`git log --diff-filter=A --format=%H -- apps/frontend/messages/en/adminApp.kit.json | tail -1`).
- **HEAD** = `db3edc892689b9cd4fd649eda9828e625a76b244` (`fix(241-09): muted text on the jobs surfaces meets AA contrast`), the tree as committed. No E2E hold of this worktree ran during the builds (the queued hold was stopped before its lock was taken, and requeued after the last build).
- `PATHS_SRC` = `apps/frontend/src/lib/admin apps/frontend/src/routes/admin`; `PATHS_MSG` = `apps/frontend/messages apps/frontend/project.inlang/settings.json apps/frontend/src/lib/types/generated/translationKey.ts`.
- **A** (pre-phase): `git restore --source=$PRE --staged --worktree -- $PATHS_SRC $PATHS_MSG`, `paraglide:compile`, build.
- **B** (pre-phase sources, the phase's messages): HEAD restored, then `git restore --source=$PRE --staged --worktree -- $PATHS_SRC`, `paraglide:compile`, build.
- After B: `git restore --source=HEAD --staged --worktree -- $PATHS_SRC $PATHS_MSG`, `paraglide:compile`; `git status --porcelain` then listed only this plan's own uncommitted Task 1-3 files and nothing under `apps/frontend`.
- Builds: `yarn build --filter='./packages/*'` once, then `yarn workspace @openvaa/frontend build` per snapshot, each `apps/frontend/build` copied to `/tmp/claude-0/241-bundle/<name>/build`. Script: `/tmp/claude-0/s/532302628273/scratchpad/bundle.sh` (steps exactly as above).
- Measured with `P241/scripts/measure.mjs` (the 240 audit's script, verbatim) and `P241/scripts/bundle-compare.mjs A B HEAD`.

## `git diff --name-only $PRE HEAD -- apps/frontend` (97 paths)

- 64 under `PATHS_SRC` (`src/lib/admin/**`, `src/routes/admin/**`)
- 28 under `apps/frontend/messages/` and `project.inlang/settings.json`, `src/lib/types/generated/translationKey.ts` (`PATHS_MSG`)
- 3 outside both, none of them in the client bundle:
  - `apps/frontend/scripts/translation-review/csv.ts`, `apps/frontend/scripts/translation-review/csv.test.ts` — `48b7f6a6b refactor(244-03): CSV reader and writer move to @openvaa/app-shared` (phase 244; a build-time script)
  - `apps/frontend/src/lib/i18n/tests/translations.test.ts` — `854e84d00 feat(241-07): localize the job details and feature jobs widgets` (a unit test)

The full list:

```
apps/frontend/messages/da/adminApp.contestants.json
apps/frontend/messages/da/adminApp.jobs.json
apps/frontend/messages/da/adminApp.kit.json
apps/frontend/messages/da/adminApp.pendingTasks.json
apps/frontend/messages/en/adminApp.contestants.json
apps/frontend/messages/en/adminApp.jobs.json
apps/frontend/messages/en/adminApp.kit.json
apps/frontend/messages/en/adminApp.pendingTasks.json
apps/frontend/messages/et/adminApp.contestants.json
apps/frontend/messages/et/adminApp.jobs.json
apps/frontend/messages/et/adminApp.kit.json
apps/frontend/messages/et/adminApp.pendingTasks.json
apps/frontend/messages/fi/adminApp.contestants.json
apps/frontend/messages/fi/adminApp.jobs.json
apps/frontend/messages/fi/adminApp.kit.json
apps/frontend/messages/fi/adminApp.pendingTasks.json
apps/frontend/messages/fr/adminApp.contestants.json
apps/frontend/messages/fr/adminApp.jobs.json
apps/frontend/messages/fr/adminApp.kit.json
apps/frontend/messages/fr/adminApp.pendingTasks.json
apps/frontend/messages/lb/adminApp.contestants.json
apps/frontend/messages/lb/adminApp.jobs.json
apps/frontend/messages/lb/adminApp.kit.json
apps/frontend/messages/lb/adminApp.pendingTasks.json
apps/frontend/messages/sv/adminApp.contestants.json
apps/frontend/messages/sv/adminApp.jobs.json
apps/frontend/messages/sv/adminApp.kit.json
apps/frontend/messages/sv/adminApp.pendingTasks.json
apps/frontend/project.inlang/settings.json
apps/frontend/scripts/translation-review/csv.test.ts
apps/frontend/scripts/translation-review/csv.ts
apps/frontend/src/lib/admin/components/dialog/AdminDialog.svelte
apps/frontend/src/lib/admin/components/dialog/AdminDialog.svelte.test.ts
apps/frontend/src/lib/admin/components/dialog/AdminDialog.type.ts
apps/frontend/src/lib/admin/components/dialog/ConfirmDialog.svelte
apps/frontend/src/lib/admin/components/dialog/ConfirmDialog.svelte.test.ts
apps/frontend/src/lib/admin/components/dialog/ConfirmDialog.type.ts
apps/frontend/src/lib/admin/components/dialog/index.ts
apps/frontend/src/lib/admin/components/emptyState/EmptyState.svelte
apps/frontend/src/lib/admin/components/emptyState/EmptyState.svelte.test.ts
apps/frontend/src/lib/admin/components/emptyState/EmptyState.type.ts
apps/frontend/src/lib/admin/components/emptyState/index.ts
apps/frontend/src/lib/admin/components/errorSummary/ErrorSummary.svelte
apps/frontend/src/lib/admin/components/errorSummary/ErrorSummary.svelte.test.ts
apps/frontend/src/lib/admin/components/errorSummary/ErrorSummary.type.ts
apps/frontend/src/lib/admin/components/errorSummary/index.ts
apps/frontend/src/lib/admin/components/formField/CheckboxGroup.svelte
apps/frontend/src/lib/admin/components/formField/CheckboxGroup.svelte.test.ts
apps/frontend/src/lib/admin/components/formField/CheckboxGroup.type.ts
apps/frontend/src/lib/admin/components/formField/FormField.svelte
apps/frontend/src/lib/admin/components/formField/FormField.svelte.test.ts
apps/frontend/src/lib/admin/components/formField/FormField.type.ts
apps/frontend/src/lib/admin/components/formField/index.ts
apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte
apps/frontend/src/lib/admin/components/jobs/FeatureJobs.svelte.test.ts
apps/frontend/src/lib/admin/components/jobs/FeatureJobs.type.ts
apps/frontend/src/lib/admin/components/jobs/JobDetails.svelte
apps/frontend/src/lib/admin/components/jobs/JobDetails.svelte.test.ts
apps/frontend/src/lib/admin/components/localizedField/LocalizedField.svelte
apps/frontend/src/lib/admin/components/localizedField/LocalizedField.svelte.test.ts
apps/frontend/src/lib/admin/components/localizedField/LocalizedField.type.ts
apps/frontend/src/lib/admin/components/localizedField/index.ts
apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.svelte
apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.svelte.test.ts
apps/frontend/src/lib/admin/components/statusBanner/StatusBanner.type.ts
apps/frontend/src/lib/admin/components/statusBanner/index.ts
apps/frontend/src/lib/admin/components/table/AdminTable.svelte
apps/frontend/src/lib/admin/components/table/AdminTable.svelte.test.ts
apps/frontend/src/lib/admin/components/table/AdminTable.type.ts
apps/frontend/src/lib/admin/components/table/Pagination.svelte
apps/frontend/src/lib/admin/components/table/Pagination.svelte.test.ts
apps/frontend/src/lib/admin/components/table/Pagination.type.ts
apps/frontend/src/lib/admin/components/table/index.ts
apps/frontend/src/lib/admin/contestants/components/AccountSummary.svelte
apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte
apps/frontend/src/lib/admin/contestants/components/ContestantTable.svelte.test.ts
apps/frontend/src/lib/admin/contestants/components/ContestantTable.type.ts
apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte
apps/frontend/src/lib/admin/contestants/components/CopyLinkDialog.svelte.test.ts
apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte
apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte.test.ts
apps/frontend/src/lib/admin/contestants/components/InvitationList.svelte
apps/frontend/src/lib/admin/contestants/components/NominationsPanel.svelte
apps/frontend/src/lib/admin/pendingTasks/components/BulkActionBar.svelte
apps/frontend/src/lib/admin/pendingTasks/components/CreatePartyDialog.svelte
apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte
apps/frontend/src/lib/admin/pendingTasks/components/ResolveRequestDialog.svelte.test.ts
apps/frontend/src/lib/admin/pendingTasks/components/RowActions.svelte
apps/frontend/src/lib/i18n/tests/translations.test.ts
apps/frontend/src/lib/types/generated/translationKey.ts
apps/frontend/src/routes/admin/(protected)/argument-condensation/+page.svelte
apps/frontend/src/routes/admin/(protected)/contestants/+page.svelte
apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte
apps/frontend/src/routes/admin/(protected)/jobs/+page.svelte
apps/frontend/src/routes/admin/(protected)/jobs/jobsPage.svelte.test.ts
apps/frontend/src/routes/admin/(protected)/pending-tasks/+page.svelte
apps/frontend/src/routes/admin/(protected)/question-info/+page.svelte
```

## `measure.mjs` outputs (the `largest` lists dropped)

```
A: {"voterJs":{"files":86,"raw":1914660,"gzip":583667,"bitsUiFiles":0},"adminOnlyJs":{"files":37,"raw":225840,"gzip":76926,"bitsUiFiles":0},"appCss":{"files":2,"raw":188070,"gzip":30748,"bitsUiFiles":0},"allClientCss":{"files":4,"raw":188578,"gzip":31080,"bitsUiFiles":0},"allClientJs":{"files":244,"raw":2369662,"gzip":756826,"bitsUiFiles":0},"nodes":68,"voterNodes":21,"adminNodes":16}
B: {"voterJs":{"files":86,"raw":1919004,"gzip":585008,"bitsUiFiles":0},"adminOnlyJs":{"files":37,"raw":225840,"gzip":76964,"bitsUiFiles":0},"appCss":{"files":2,"raw":188070,"gzip":30748,"bitsUiFiles":0},"allClientCss":{"files":4,"raw":188578,"gzip":31080,"bitsUiFiles":0},"allClientJs":{"files":244,"raw":2374006,"gzip":758281,"bitsUiFiles":0},"nodes":68,"voterNodes":21,"adminNodes":16}
HEAD: {"voterJs":{"files":86,"raw":1919245,"gzip":584749,"bitsUiFiles":0},"adminOnlyJs":{"files":37,"raw":237046,"gzip":80804,"bitsUiFiles":0},"appCss":{"files":2,"raw":187352,"gzip":30704,"bitsUiFiles":0},"allClientCss":{"files":4,"raw":187860,"gzip":31036,"bitsUiFiles":0},"allClientJs":{"files":244,"raw":2385391,"gzip":761550,"bitsUiFiles":0},"nodes":68,"voterNodes":21,"adminNodes":16}
```

| Measure | A (pre-phase) | B (A + phase messages) | HEAD | HEAD − A |
|---|---|---|---|---|
| Voter JS closure (86 files) raw / gzip | 1,914,660 / 583,667 | 1,919,004 / 585,008 | 1,919,245 / 584,749 | +4,585 / +1,082 |
| Admin-only JS (37 files) raw / gzip | 225,840 / 76,926 | 225,840 / 76,964 | 237,046 / 80,804 | +11,206 / +3,878 |
| `app.css` (2 files) raw / gzip | 188,070 / 30,748 | 188,070 / 30,748 | 187,352 / 30,704 | −718 / −44 |
| Files containing `bits-ui`: voter / all client JS / all client CSS | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 | — |

A differs from the 240 audit's baseline (voter closure 1,916,663 at `8a68b5fa6`) because other phases' commits changed non-admin code between `8a68b5fa6` and HEAD; A, B and HEAD share everything outside the restored paths, so their differences are this phase's alone.

## `bundle-compare.mjs` — markers and CSS probes

```
A {"bitsUi":{"voterJs":0,"allClientJs":0,"allClientCss":0},"markers":{"max-h-[50vh]":{"voterJs":0,"adminOnlyJs":0},"rounded-box border-s-4":{"voterJs":0,"adminOnlyJs":0},"items-start border-s-4":{"voterJs":0,"adminOnlyJs":0}},"cssProbes":{"max-height:50vh":{"appCss":false,"allClientCss":false},"border-inline-start-width:4px":{"appCss":false,"allClientCss":false}}}
B {"bitsUi":{"voterJs":0,"allClientJs":0,"allClientCss":0},"markers":{"max-h-[50vh]":{"voterJs":0,"adminOnlyJs":0},"rounded-box border-s-4":{"voterJs":0,"adminOnlyJs":0},"items-start border-s-4":{"voterJs":0,"adminOnlyJs":0}},"cssProbes":{"max-height:50vh":{"appCss":false,"allClientCss":false},"border-inline-start-width:4px":{"appCss":false,"allClientCss":false}}}
HEAD {"bitsUi":{"voterJs":0,"allClientJs":0,"allClientCss":0},"markers":{"max-h-[50vh]":{"voterJs":0,"adminOnlyJs":1},"rounded-box border-s-4":{"voterJs":0,"adminOnlyJs":0},"items-start border-s-4":{"voterJs":0,"adminOnlyJs":1}},"cssProbes":{"max-height:50vh":{"appCss":true,"allClientCss":true},"border-inline-start-width:4px":{"appCss":true,"allClientCss":true}}}
deltas {"voterJs":{"B-A":{"raw":4344,"gzip":1341,"files":0},"HEAD-B":{"raw":241,"gzip":-259,"files":0},"HEAD-A":{"raw":4585,"gzip":1082,"files":0}},"adminOnlyJs":{"HEAD-A":{"raw":11206,"gzip":3878,"files":0}},"appCss":{"B-A":{"raw":0,"gzip":0,"files":0},"HEAD-B":{"raw":-718,"gzip":-44,"files":0},"HEAD-A":{"raw":-718,"gzip":-44,"files":0}}}
appCssClasses {"added (HEAD not A)":["border-error","border-info","border-s-4","border-success","border-warning","link-primary","max-h-[50vh]","rounded-box"],"removed (A not HEAD)":["alert-error","alert-warning","border-base-200","last:border-0","my-16","space-x-10","space-x-8","text-base-content/60","text-base-content/70"]}
```

## Verdicts

1. **`bits-ui`: 0 files** in A, B and HEAD (voter closure, all client JS, all client CSS).
2. **Kit markers in voter-closure files: 0 in A, 0 in HEAD** (equal). Markers: `max-h-[50vh]` (CheckboxGroup), `items-start border-s-4` (StatusBanner), `rounded-box border-s-4` (ErrorSummary).
3. **Positive control:** HEAD's admin-only files hold `max-h-[50vh]` ×1 and `items-start border-s-4` ×1, A's 0. `rounded-box border-s-4` is in no file of any build: `ErrorSummary` has no consumer yet (`git grep -l ErrorSummary -- apps/frontend/src` outside its own directory is empty), so it is tree-shaken. The StatusBanner marker is listed beside the planned two for that reason: the plan's `rounded-box border-s-4` is the ErrorSummary's class string, while StatusBanner writes `… rounded-box bg-base-200 p-md text-base-content flex items-start border-s-4 …`.
4. **Voter closure B − A = +4,344 raw / +1,341 gzip: the message catalogue.** Exactly one voter file differs between A and B (`chunks/qgh2Jc0b.js` 1,177,279 → `chunks/wOSTFIOX.js` 1,181,623, the compiled Paraglide catalogue), with 0 kit markers. In `en`: 18 keys added (10 `adminApp.kit`, 8 `adminApp.jobs` for the localized job widgets), 10 retired (`adminApp.contestants.fields.localized`, the two lists' `pager.*` ×4 each, `adminApp.jobs.id`), and the U-17 retext of the fields-form save; × 7 locales. `t()` imports the whole catalogue, so admin messages reach the voter closure by design.
5. **Voter closure HEAD − B = +241 raw / −259 gzip, not 0.** 50 paired voter files differ in size, every one with 0 kit markers:
   - `chunks/CZGeHxV3.js` → `chunks/CAh8MEby.js` **+314**: the shared Svelte runtime chunk. At HEAD it carries Svelte's customizable-`<select>` support (the `<option><span>t</span></option>` feature probe, `document.createComment` anchors), absent from every file of A and B. The kit's `FormField` `kind="select"` renders its options through a snippet inside `<select>`, which compiles to these runtime calls; Rollup emits runtime exports into the one runtime chunk the voter app already loads. It is framework code reached by an admin component, not a kit module.
   - `chunks/wOSTFIOX.js` → `chunks/lGwYYMzm.js` **−47**: the catalogue chunk; identical messages, shorter minified binding names after the runtime chunk's exports were renumbered.
   - `entry/app.ClPTJCVx.js` → `entry/app.DzAjFYIh.js` **+25**: the start entry's list of hashed chunk and stylesheet names, which changed with the chunks.
   - The other 47 files: −7 to +6 bytes each, renamed import bindings (`import{x as y}`) after the same renumbering; no code change.

| delta (bytes) | B file | HEAD file | kit markers in HEAD file |
|---|---|---|---|
| 25 | `entry/app.ClPTJCVx.js` | `entry/app.DzAjFYIh.js` | 0 |
| -1 | `nodes/0.CPIygVCB.js` | `nodes/0.CUsNwvuA.js` | 0 |
| -1 | `nodes/1.0WpCVflA.js` | `nodes/1.CByjgnVJ.js` | 0 |
| -1 | `nodes/2.CdWqiHuS.js` | `nodes/2.G9bJp2Ep.js` | 0 |
| -1 | `nodes/20.p_3ekpqp.js` | `nodes/20.Dl7gYJ9z.js` | 0 |
| -6 | `nodes/21.wU5Ojv20.js` | `nodes/21.BPhq_r9U.js` | 0 |
| -1 | `nodes/23.B1-UWp07.js` | `nodes/23.ypSmY6Ri.js` | 0 |
| -1 | `nodes/24.CpSGeFbW.js` | `nodes/24.D2PcXMpB.js` | 0 |
| -1 | `nodes/25.CLgyZhe6.js` | `nodes/25.CfcVl0T3.js` | 0 |
| -1 | `nodes/26.Cf5HEaCc.js` | `nodes/26.D1LRkUAN.js` | 0 |
| -1 | `nodes/27.CxEpwJzD.js` | `nodes/27.BRw9suxJ.js` | 0 |
| -1 | `nodes/28._DmidS_x.js` | `nodes/28.DD8tDffG.js` | 0 |
| -1 | `nodes/29.CmbHSBBJ.js` | `nodes/29.B-PGfVR8.js` | 0 |
| -1 | `nodes/3.Bkp76d-_.js` | `nodes/3.DoSGCxok.js` | 0 |
| -1 | `nodes/30.CzhMu5ag.js` | `nodes/30.Cjih7RBV.js` | 0 |
| -1 | `nodes/31.CW3jwQez.js` | `nodes/31.DhH7pw7B.js` | 0 |
| -1 | `nodes/32.C-nBIpJr.js` | `nodes/32.BFw_q5f8.js` | 0 |
| -1 | `nodes/4.DHsbiLHc.js` | `nodes/4.DO2p-7wz.js` | 0 |
| -6 | `nodes/5.B92YVSiH.js` | `nodes/5.BUpLdbId.js` | 0 |
| -1 | `nodes/6.BpuvliCd.js` | `nodes/6.DFDA_gJ3.js` | 0 |
| -47 | `chunks/wOSTFIOX.js` | `chunks/lGwYYMzm.js` | 0 |
| 314 | `chunks/CZGeHxV3.js` | `chunks/CAh8MEby.js` | 0 |
| 6 | `chunks/DE_7djRG.js` | `chunks/DnHXmrgh.js` | 0 |
| -1 | `chunks/D0rrTE3D.js` | `chunks/vLe3DoX0.js` | 0 |
| -1 | `chunks/C3wSNkjR.js` | `chunks/BRJACm9P.js` | 0 |
| -6 | `chunks/g8esc_0J.js` | `chunks/b5ZMSA4T.js` | 0 |
| -1 | `chunks/osT0t8_E.js` | `chunks/BMYAhlN8.js` | 0 |
| -7 | `chunks/o1X_a9mO.js` | `chunks/Dvnz6tkY.js` | 0 |
| 2 | `chunks/CIFkSklG.js` | `chunks/MHT4sCst.js` | 0 |
| -4 | `chunks/lSeAeEf8.js` | `chunks/CV1GpRsj.js` | 0 |
| -1 | `chunks/SrHRKqzs.js` | `chunks/Cu4f4H6H.js` | 0 |
| -1 | `chunks/DoK0J8yz.js` | `chunks/Cy9OCwKD.js` | 0 |
| -6 | `chunks/iBmlm-Lt.js` | `chunks/BoMUW3AJ.js` | 0 |
| -1 | `chunks/C2Bh05R0.js` | `chunks/Cw-ulA-t.js` | 0 |
| -1 | `chunks/09Fl7to0.js` | `chunks/CoyMI2tX.js` | 0 |
| -1 | `chunks/CvLnuBK0.js` | `chunks/BeuReeOL.js` | 0 |
| 4 | `chunks/CvftNRYv.js` | `chunks/BQyC_fWn.js` | 0 |
| -1 | `chunks/Drp2NdEv.js` | `chunks/jBlaPplc.js` | 0 |
| -1 | `chunks/CyyRZxk_.js` | `chunks/e6xsRYQ0.js` | 0 |
| -1 | `chunks/BRB9e1TZ.js` | `chunks/CO28tmiI.js` | 0 |
| 4 | `chunks/DXuB-ouz.js` | `chunks/Bipd3U8a.js` | 0 |
| -1 | `chunks/D3vHrwgC.js` | `chunks/Cn3mUGpJ.js` | 0 |
| -1 | `chunks/BnxczSCf.js` | `chunks/DD-TWKPo.js` | 0 |
| 4 | `chunks/BdtdsGug.js` | `chunks/rjFB7lgD.js` | 0 |
| -1 | `chunks/Di14IUKt.js` | `chunks/D3_YPzut.js` | 0 |
| -1 | `chunks/BAO1ImJF.js` | `chunks/ipOsAm5W.js` | 0 |
| -1 | `chunks/CVUSTkd1.js` | `chunks/5PCBIJmp.js` | 0 |
| -1 | `chunks/C__GQ_79.js` | `chunks/wdWmYBT0.js` | 0 |
| -1 | `chunks/ByxccZQW.js` | `chunks/DJA-45NW.js` | 0 |
| -1 | `chunks/BNIO8-C1.js` | `chunks/Dh9yotw3.js` | 0 |

6. **`app.css` HEAD − A = −718 raw / −44 gzip** (B − A = 0: messages add no CSS). Class selectors added and removed in the root-layout stylesheets:
   - Added: `border-s-4`, `rounded-box`, `border-error` (StatusBanner, ErrorSummary); `border-info`, `border-success`, `border-warning` (StatusBanner tones); `max-h-[50vh]` (CheckboxGroup's K2 cap); `link-primary` (ErrorSummary's links). No migrated page writes a class the kit does not.
   - Removed (no file at HEAD writes them any more): `alert-error`, `alert-warning`, `space-x-8` (the question-info page's old alerts and rows), `border-base-200`, `last:border-0`, `space-x-10` (both LLM pages' question rows), `my-16` (argument condensation), `text-base-content/60`, `text-base-content/70` (the jobs widgets' muted text, replaced by `text-secondary` in this plan's fix).
7. **Generated:** HEAD's `app.css` contains `max-height:50vh` (K2's cap) and `border-inline-start-width:4px` (the banners' start border); A's and B's contain neither.

## U-13

Phase 240 adopted no external library (`240-AUDIT.md` § bits-ui decision: none; D-06). The clause "any external library is importable only from `lib/admin/components/**`, a lint rule refuses it elsewhere (seen failing)" is therefore vacuous: there is no library to restrict and no rule is added. The evidence that nothing external entered is this measurement: `bits-ui` in 0 client files of A, B and HEAD, and no kit module in the voter closure (0 kit markers in its files, both kit markers present in HEAD's admin-only files). The alternative — a pre-emptive `no-restricted-imports` ban on `bits-ui`, spread into the existing arrays of `apps/frontend/eslint.config.mjs` (never a new block: the flat-config REPLACE trap) with a negative control — is left to the operator.
