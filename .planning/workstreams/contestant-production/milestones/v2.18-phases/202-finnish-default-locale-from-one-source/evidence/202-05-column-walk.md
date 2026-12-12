# 202-05 Task 2 — the column walk

**Status: database half done; the served-app half (the `yarn dev` walk with curl, the 65 s memo waits, the log lines and the election-name follower) DEFERRED** under the wave-B execution rules: it needs a served application, which this worktree does not start.

## Locked shell (database only)

```
cd /home/user/vaa-wt/p202 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash <scratchpad>/col-walk.sh
```

Start 2026-12-02T00:48:03Z, HEAD `a18a406b6`.

### Shared database rule

Before the shell, the applied list was `00001..00008` but `to_regprocedure('public.project_default_locale(uuid)')` was NULL: the applied `00008` was another branch's. So the shell reset first:

```
yarn db:reset            → rc=0
applied: 00001 00002 00003 00004 00005 00006 00007 00008
tree:    00001_initial_schema.sql 00002_refusal_codes.sql 00003_invitation_caller_limit.sql 00004_access_caller_limit.sql 00005_drop_invitation_caller_take.sql 00006_storage_secret_key.sql 00007_account_lookup_indexes.sql 00008_project_default_locale.sql
public.project_default_locale(p_project_id uuid) present
```

### The column through the RPC (default project `00000000-0000-0000-0000-000000000001`)

```
start default_locale=en
UPDATE public.projects SET default_locale = 'fi' WHERE id = '00000000-0000-0000-0000-000000000001'   → UPDATE 1
  anon: fi
  authenticated: fi
UPDATE public.projects SET default_locale = 'sv' WHERE id = '00000000-0000-0000-0000-000000000001'   → UPDATE 1
  anon: sv
  authenticated: sv
anon, missing project: NULL
restored default_locale=en   (trap)
```

The function each role calls (`SET ROLE anon` / `SET ROLE authenticated`) answers the column as it is at the moment of the call; the memo of Plan 202-04 is the only cache between it and the served `defaultLocale`. The served-side following of a change is shown in unit form by `projectDefaultLocale.follow.test.ts` (Plan 202-04).

## Deferred (orchestrator, merged wave tree)

Plan 202-05 Task 2 steps 1–8 as written, in ONE locked shell with the trap (stop dev server, delete the temporary election, restore `default_locale` and `open_for_voters`, remove overlay, rebuild app-shared, remove `.instance`, `paraglide:compile`, check `baseLocale = "en"`, `git status`):

- Overlay `fi`/`sv`/`en` (fi default); `yarn dev` on the default project; wait for `<html lang` ≤ 180 s.
- `curl -s http://localhost:5173/ | grep -o '<html lang="[a-z]*"'` → `fi`; `/sv/` → `sv`; `/en/` → `en`; `curl -sI http://localhost:5173/fi/privacy?q=1` → `307`, `location: /privacy?q=1`.
- Column `en`: HTML of `/` holds `defaultLocale:"en"`; log holds one `but this build's base locale is` line naming `"en"` and `"fi"`.
- Temporary election of the default project, `name = {"fi":"Kokeiluvaali FI","sv":"Provval SV"}` (no `en`), readable by anon (set `open_for_voters` if needed).
- `UPDATE … default_locale = 'fi'`, wait 65 s: `/` shows `defaultLocale:"fi"`, `/en/` contains `Kokeiluvaali FI` and not `Provval SV`; no new disagreement line.
- `UPDATE … default_locale = 'sv'`, wait 65 s: `/` shows `defaultLocale:"sv"`, `/en/` contains `Provval SV` and not `Kokeiluvaali FI`; a new line naming `"sv"` and `"fi"`.
- If not a plain HTML substring, read `/__data.json` and `/en/__data.json`.
