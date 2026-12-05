---
created: 2026-11-20T00:00:00.000Z
title: Restore drill into the throwaway project
area: operations / database
severity: minor
source: Phase 189 (E-02)
owner: a later phase, before a production project relies on the restore procedure
files:
  - apps/docs/src/routes/(content)/developers-guide/deployment/operations/+page.md
  - infra/envs/staging/supabase/README.md
  - infra/envs/scratch/supabase/terraform.tfvars
  - infra/scripts/bootstrap.sql
tags: [supabase, infra, improvement]
keywords: [restore, backup, drill, disaster-recovery, supabase]
completed: 2026-12-03
status: completed
---

## Problem

No restore has been run on any of the project's Supabase projects. The operations page's `## Restore` (plan 189-14) is written from Supabase's documentation, read on 2026-11-21 (backups, restore to a new project, the two Management API endpoints), and from the repository's apply order; staging's side of it is one read, Step 24 of the Supabase runbook on 2026-11-20 (PITR off, eight backups, all `COMPLETED`, no physical-backup range in the answer). What a restore does to an OpenVAA project, how long it takes and what has to be re-applied afterwards rests on no run.

Points the page states from mechanism and that a drill would settle:

- in place: the project's downtime, the migrations pushed after the backup listed as pending again, the `bootstrap.sql` rows back at their old values, and a Supabase root plan of `No changes` afterwards;
- to a new project: the Supabase root's plan after `terraform state rm module.supabase.supabase_project.this` and the new ref (an import, and which settings resources are replaced), whether the two buckets exist in the copy, and whether the copied `storage_config` rows make the storage cleanup triggers call the source project before `bootstrap.sql` runs;
- what Storage loses: objects deleted after the backup, objects uploaded after it left without a row, and the time to copy both buckets with `supabase storage cp`.

## Solution

A drill on the throwaway project (`R=scratch`), never on the persistent one, as its own sitting with the operator's approval:

1. Deploy the repository to the throwaway project as Steps 14 to 23 do, with the smoke dataset and a few Storage objects, and take note of the latest daily backup's time (Step 24's read, with `inserted_at`).
2. Change data after that backup: delete a row that owns an object, upload an object, push nothing else.
3. Restore in place from the dashboard, timing from the confirmation to the project answering again; then read the migration history against `push-migrations.sh`, the `storage_config` rows, a Supabase root plan and the conformance probe.
4. Restore to a new project, then apply the page's order (Supabase root, functions, `bootstrap.sql`, Storage objects) and point a frontend at it; measure the time to a serving project, record each plan, and list what Storage lost.
5. Record each result as a dated row in the Supabase runbook's Observations and correct the operations page where the drill disagrees with it. Delete the new project afterwards (it is outside Terraform's state once the drill is done).

## Where this stands (2026-12-02, phase 190.1.1, decision D-D1)

Not closed: the drill itself, plan 190.1.1-22, has not run.

- **Done.** Plan 16 created the throwaway `openvaa-scratch-drill-20261202` (`dcsjurmfmymogmamdreb`, eu-north-1), deployed the
  repository and loaded the smoke dataset (`SETUP=complete`, `DATA_READY_UTC=2026-12-02T10:28:48Z`). Plan 19 wrote the drill
  half of the script, with a self-test of 16 scenarios (`READY_FOR_DRILL=yes`).
- **Waiting for.** The first daily backup after `DATA_READY_UTC`, expected about 2026-12-03T10:12Z, and the operator's two
  dashboard restores (in place, and to a new project).
- **Then.** Plan 22 measures both restores and deletes both projects. A docs follow-up writes § Restore of the operations page
  as drilled, corrects each `PAGE_DISAGREES=` point and adds the Supabase runbook's `190.1.1-22-restore-drill` row
  (`D1_RESTORE_SECTION=deferred to after plan 22`, plan 25). Until then § Restore's "No restore has been run" stays true.
- **Cost.** The throwaway project exists and is billed until plan 22's last step deletes it.

Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-16-restore-drill-setup.md`, `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-19-drill-steps.md`, `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-25-docs.md`.

## Resolution (2026-12-03, phase 190.1.1, workstream deployment)

Closed by plan 190.1.1-22, the drill (`DRILL=complete`, `5c590c2c4`), and the follow-up 190.1.1-32, which wrote § Restore of
the operations page as drilled (`23d001171`).

- **The drill.** The throwaway's daily physical backup of 2026-12-03T00:42:25Z (PITR off) was restored by the operator in
  place, then to a new project, `vvywyfweebqtsraustdg`. In place: 5 s of downtime at a 5-second poll (1 failed read of
  261); the restore's length unmeasured; the history equal to the manifest; the deleted candidate's row back and its
  portrait's file still gone (400); the object uploaded after the backup with no row (400); `storage_config`, the keys
  and the root unchanged (a plan of No changes); the probe green. To a new project: `ACTIVE_HEALTHY` within 339 s; the
  copy had both buckets and a row for every object with no file, no function, only the legacy keys and 13 settings at
  the platform's defaults; brought up and served the smoke election from a production build, 1319 s from the confirm
  net of the drill's own 1535 s stop (the copy of 1000 objects 884 s); the probe passed 23 checks. Both projects were
  deleted and read absent.
- **What the drill settled of the points above.** The Supabase root's plan after `terraform state rm` of the project
  alone updates `supabase_settings.this` in place, and with provider 1.11.0 the apply writes the settings to the OLD
  project; the settings resource must leave the state too. Both buckets exist in the copy, as rows. The copied
  `storage_config` rows point at the source until `bootstrap.sql`. Storage lost the object deleted after the backup
  (its row back with no file, on both projects) and the object uploaded after it (no row, not copied).
- **The page and the runbook.** § Restore states both restores with these figures, opens § Restoring to a new project
  with a warning on the settings, takes `module.supabase.supabase_settings.this` out of the state in step 1, adds a step
  creating the publishable and secret keys, and lists what a restore does not bring back (`RESTORE_CORRECTIONS=5`,
  `D1_RESTORE_SECTION=written`). The Supabase runbook's Observations hold the dated `190.1.1-22-restore-drill` row.
- **Cost.** Nothing is left billed: both drill projects were deleted on 2026-12-03 (`LEFT_THROWAWAY=none`).

Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-22-restore-drill.md`, `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-25-docs.md` (§ The § Restore follow-up), `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-28-trace.md` (`TRACE_D1=`).
