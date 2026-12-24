---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
plan: 03
subsystem: docs
tags: [docs, deployment, edge-functions, skills, multi-tenant]
requires: [274-02]
provides:
  - deployment guide sections Resolution modes, Adding a project on a subdomain, Upgrading a single-project deployment, and the downstream-contract paragraph
  - five-function wording and support-notify's JWT posture in the guide and the Edge Functions page
  - run commands naming the renamed opt-in projects outside tests/
  - components skill lines for AppLogo and LanguageSelection
affects: [274-04, 274-05, 274-07]
key-files:
  modified:
    - apps/docs/src/routes/(content)/developers-guide/deployment/+page.md
    - apps/docs/src/routes/(content)/developers-guide/backend/edge-functions/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md
    - apps/docs/src/routes/(content)/developers-guide/contestant-app/bank-authentication/+page.md
    - tests/downstream-fixture/README.md
    - .claude/skills/components/SKILL.md
decisions:
  - The upgrade passage names the deployment to upgrade by its migration range ("ends at migration 00037"), not by a release tag, so the docs site carries no milestone reference
  - "Adding a project on a subdomain" sits inside § Serving several projects (host mode), before § Bank-ID sign-in in host mode, whose hosted proof uses that procedure
metrics:
  completed: 2026-12-21
  tasks: 2
  files: 6
---

# Phase 274 Plan 03: Deployment guide, Edge Functions page and components skill Summary

The deployment guide now states both resolution modes, gives a bootstrap-project.sql procedure for a subdomain project, links the downstream contract and carries "Upgrading a single-project deployment" (three steps, nothing to set, the two refused static keys, seven user-visible differences); the Edge Functions page and guide name five functions with `support-notify`; the `components` skill names `AppLogo`'s two tiers and the project-scoped language switcher.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | `43034970c` | docs(274-03): the deployment guide covers both modes, a subdomain project, the downstream contract and the upgrade |
| 2 | `ff05b1775` | docs(274-03): the components skill names the project logo and the locale subset |

## What each gap became

| Gap (F9/F10, D-07/D-08) | Became |
|---|---|
| (i) both modes side by side | `## Resolution modes` before § Serving a tenant zone: `single` default (PUBLIC_PROJECT_ID, ORIGIN, nothing set, no host lookup, no `project_domains` row; checked against `projectResolutionHandle.ts`), `host` via `tenant_zone`; links env-vars § Project resolution. The old closing sentence of the host-mode section shortened to one line pointing at it |
| (ii) subdomain project | `### Adding a project on a subdomain`: `bootstrap-project.sql` with `PUBLIC_PROJECT_ID`, `BOOTSTRAP_PROJECT_NAME`, `BOOTSTRAP_PROJECT_SUBDOMAIN`, `BOOTSTRAP_DEFAULT_LOCALE`, `BOOTSTRAP_PROJECT_LOCALES` (names as the script `\getenv`s them); `grant-project-admin.sql` with `ADMIN_EMAIL`; written verified, served within 10 s (the guide's memo window); functions serve it from then on; no Terraform, secret or redirect change; `createProject` alternative linking admin-app § Project administration and § Downstream pages |
| (iii) downstream contract | One paragraph closing § Adding a deployment from a downstream repository: additions under `instance/` only, linking `/developers-guide/configuration/downstream-contract` |
| (iv) upgrade passage | `## Upgrading a single-project deployment`: push `00038`–`00046` (script or pipeline's confirmed push), deploy all five functions (`support-notify` new, no JWT verification per `config.toml`), deploy the image; nothing set (no Terraform input, secret, task variable, `.env` key, deployment setting, `project_domains` row, no bootstrap re-run) and "do not add a host to the project" (T-274-07); `dataAdapter`/`publisherLogo` in `instance/staticSettings.json` fail the build naming the key (`resolveStaticSettings.ts` REMOVED_KEYS); differences: support form + Admin Support page, 307 locale-prefix redirects + `data-default-locale`/`data-locales` (`app.html`), the logo, analytics project/host stamp, JSON log lines, mail sender/Reply-To unchanged until `mail.senderName`/contact/`MAIL_REPLY_TO`, archived project refuses feedback (`00039`) |
| (v) "four" functions | "five Edge Functions" |
| (vi) `verify_jwt` list | `identity-callback`, `account-access`, `support-notify` without; `send-email`, `contestant-admin` with (the earlier sentence omitted `contestant-admin` too; `config.toml` has no block for it, so the CLI default applies) |
| Edge Functions page `:19` | names `support-notify` with the others and says "the four" (verified: `support-notify/index.ts:11` reads the same four variables via `servedProjectEnv.ts`) |
| Run commands (D-01) | contract page `--project downstream-fixture`; bank-authentication page "(the opt-in project `central-bank-id`)"; fixture README "the fixture's own opt-in project `downstream-fixture` (`tests/tests/specs/admin/downstream-fixture.spec.ts`)", pointing at the opt-in rows of `tests/README.md` instead of `_scratch/README.md` |
| components skill | Two bullets under § Library Purpose (`AppLogo`, `LanguageSelection`), Freshness entry "Reviewed 2026-12-21" |

The bootstrap and central-callback sections are unchanged, including "Until it has, the central callback has been run only against the local mock issuer".

## Gates

- Task 1 verify grep chain: OK; `git grep` for the old scratch names outside `.planning/` and `CLAUDE.md`: empty.
- `yarn workspace @openvaa/docs build`: exit 0. `yarn workspace @openvaa/docs validate:links`: 0 findings (448 anchors, 678 GitHub links).
- `yarn assert:downstream-contract`: 247 surface lines match.
- `yarn format:check`: green. `yarn lint:check`: exit 0.
- `git diff --name-only 0a33c32e9..HEAD -- apps/frontend packages apps/supabase instance`: empty.

`audit-skill-drift.sh` after the Task 2 commit:

```
  components      OK    (synced as of 2026-12-21)
  database        OK    (synced as of 2026-12-21)
```

(The `database` line is date-based and does not catch its stale headline counts; those are 274-04's, Q6.)

## Deviations from Plan

**1. [Rule 1 - Bug] `contestant-admin` named in the guide's JWT sentence.** The sentence listed only `send-email` as deployed with JWT verification; `contestant-admin` has no `config.toml` block and is deployed with it too. Named both. Commit `43034970c`.

**2. Fixture README pointer.** It pointed at `tests/tests/specs/_scratch/README.md`, which no longer lists the spec; it now names the spec file and the opt-in rows of `tests/README.md`'s inventory. Commit `43034970c`.

Otherwise as written. The guide's verify ran the docs build; `validate:links` was run in addition, as the build itself does not validate links.

## Hand-backs

- **274-05:** the upgrade passage lists seven user-visible differences from F12 (item 3, the static keys, is its own paragraph). If `upgrade/ALLOWLIST.md` words an item differently or an operator-accepted difference appears, 274-07 amends `deployment/+page.md` § Upgrading a single-project deployment.
- **274-04:** the `database` skill's headline counts (unchanged here).

## Known Stubs

None.

## Self-Check: PASSED

- Six modified files exist with the edits; commits `43034970c` and `ff05b1775` are in `git log`.
