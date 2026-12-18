# Phase 268: deferred items

Found while writing plan 268-12, which changes only documentation. These are code comments, which plan 268-12 does not edit. Each one still describes the routing that was in place before Phase 268.

| File | Line | Stale statement | Correct statement |
| ---- | ---- | --------------- | ----------------- |
| `infra/scripts/bootstrap.sql` | 37 | `BOOTSTRAP_DEFAULT_LOCALE` "must equal the instance's default locale … a frontend server whose project names another locale refuses to start" | It can be any locale the project offers and can be changed at run time. The server no longer refuses to start. |
| `infra/scripts/bootstrap-project.sql` | 24 | Same sentence as above | Same correction |
| `apps/frontend/scripts/i18n/instanceMessages.ts` | 19, 36 | The static default is "the locale served without a prefix", and "Paraglide's `url` strategy serves the base locale without a prefix" | The static default is the base locale: the messages' fallback. Each project's own default is served unprefixed, decided by the `custom-project` strategy. |
| `apps/supabase/supabase/config.toml` | 193 | "the base locale, which Paraglide serves unprefixed" | The project's default locale is served unprefixed. The two allowlist forms (unprefixed and `/*/auth/confirm`) still cover every case. |

None of these scripts refuses a default other than the build's base locale. They only describe it wrongly, so nothing blocks this plan. A follow-up comment-only commit, made by plan 268-13 or a later quick task, should correct them.

## Status

**Done (plan 268-13, Step 0).** All four comments were checked against the code and corrected, comments only: `effectiveProjectLocales` serves any offered stored default and falls back to the static default or the first offered locale, nothing refuses to start, `set_project_locales` changes the default at run time, and the `custom-project` strategy serves each project's default unprefixed. Commit: `fix(268-13): stale locale-routing comments follow per-project defaults`.
