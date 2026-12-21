# Phase 274: the upgrade proof (CLOSE-03)

**Requirement.** CLOSE-03: a single-project deployment at v2.21 upgrades to the tip with no setting change (neither the frontend's nor the functions'), no behaviour change outside a written allowlist fixed before the observation, and no `project_domains` row.

**Venue.** A local scratch deployment on the shared stack `openvaa-local` (operator S2 ★ (a), locked 2026-12-21): v2.21 from a worktree at the base `1fe3f8ec2`, upgraded in place to the tip of `feat/multi-tenant-foundations`. The hosted upgrade on staging is `274-HUMAN-UAT.md` item 1, an operator item.

**The allowlist** is `upgrade/ALLOWLIST.md` (A1–A14), committed before any stack step of this proof (S4 ★ (a), D-11). `upgrade/snapshot.sh` writes each snapshot, `upgrade/compare.sh` matches each difference to an item or prints `UNLISTED`.

**What a local proof cannot show** (research F13):

- the hosted `pg_net` → `support-notify` reach (the trigger's request leaves a hosted database for the hosted functions; 270.1 A1);
- the deploy pipeline's confirmed migration push (`push-migrations.sh`, `deploy.yml`);
- an `adapter-node` task behind CloudFront and its load balancer.

**Static evidence made elsewhere** (cited, not repeated): 274-04-SUMMARY § CLOSE-03 static evidence — Terraform's single-mode module cases green with the checksum-verified Terraform 1.17.2 (`frontend-service` 59/59, `pipeline-roles` 23/23, `supabase` 34/34; the new inputs' defaults `tenant_zone = null`, `mail_reply_to = null`, `central_host_label = "admin"` read only with a zone), and the downstream overlay build (`deploy-nuortenvaalikone` `42e0716`'s `instance/` builds the tip unchanged, A7 of the research).

## Before: the v2.21 deployment

(Task 2.)

## The upgrade

(Task 3.)

## After

(Task 3.)

## Comparison

(Task 3.)

## Allowlist items: observed or not observable here

(Task 3.)

## Verdict

(Task 3.)
