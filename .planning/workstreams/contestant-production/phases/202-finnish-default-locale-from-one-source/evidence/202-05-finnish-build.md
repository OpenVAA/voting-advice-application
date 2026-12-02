# 202-05 Task 1 — the Finnish-default build

**Status: build half done; the browser half (`voter-locale-prefix` against the `fi` overlay) DEFERRED** under the wave-B execution rules (no E2E, no served app in this worktree). The orchestrator makes it on the merged wave tree.

## Preconditions

- HEAD `a18a406b6` (branch `gsd/v2.18-phase-202-exec`, worktree `/home/user/vaa-wt/p202`).
- `git status --porcelain` empty before the shell; `test ! -e instance/staticSettings.json` held ("no overlay present").
- No open red window in any phase (sibling phases finished; this is the only executor). Plans 202-02, 202-03, 202-04 summarised.

## Locked shell (build check, no served app)

```
cd /home/user/vaa-wt/p202 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash <scratchpad>/fi-build.sh
```

The script sets `trap restore EXIT` before writing the overlay. Its steps: write the overlay, `yarn build --filter=@openvaa/app-shared`, print the built `staticSettings.supportedLocales`, `yarn workspace @openvaa/frontend paraglide:compile` (which loads `paraglide.options.ts` → `instanceMessagesProject`, the same path the Vite plugin uses), print the generated `.instance/project.inlang/settings.json` and the compiled runtime's `baseLocale`, and run the three phase-202 server i18n unit files against the `fi` runtime. The trap restores.

Overlay written 2026-12-02T00:47:06Z, removed 2026-12-02T00:47:44Z.

### Overlay

```json
{ "supportedLocales": [ { "code": "fi", "name": "Suomi", "isDefault": true }, { "code": "sv", "name": "Svenska" }, { "code": "en", "name": "English" } ] }
```

### Build check

```
app-shared build rc=0
built supportedLocales [{"code":"fi","name":"Suomi","isDefault":true},{"code":"sv","name":"Svenska"},{"code":"en","name":"English"}]
paraglide:compile rc=0
```

### Generated `apps/frontend/.instance/project.inlang/settings.json` (head)

```json
{
  "baseLocale": "fi",
  "locales": ["en", "fi", "sv", "da", "et", "fr", "lb"],
  ...
}
```

Compiled `apps/frontend/src/lib/paraglide/runtime.js`: `baseLocale = "fi"`.

### Unit files against the `fi` runtime

`basePrefixRedirect.test.ts`, `projectDefaultLocale.test.ts`, `projectDefaultLocale.follow.test.ts`: `Tests 31 passed (31)`.

### Restore (trap)

```
overlay removed 2026-12-02T00:47:44Z
app-shared rebuild rc=0
paraglide:compile rc=0
runtime baseLocale en count: 1
restored supportedLocales [{"code":"en","name":"English","isDefault":true},{"code":"fi","name":"Suomi"},{"code":"sv","name":"Svenska"}]
git status --porcelain:
(end)
```

`apps/frontend/.instance` removed; `git status --porcelain` empty.

## Deferred (orchestrator, merged wave tree)

In ONE locked shell with the plan's restore discipline (trap first; no `set -e` around the wrapper):

1. Write the overlay above; `yarn build --filter=@openvaa/app-shared`; compare applied vs tree migrations.
2. `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/202-05-fi --no-db-reset --no-watch --project voter-locale-prefix & WRAPPER=$!`; poll (≤ 300 s) for `apps/frontend/.instance/project.inlang/settings.json` and copy it (expect `"baseLocale": "fi"`); `wait $WRAPPER; RC=$?`.
3. Expect RC 0, 3 passed / 0 failed / 0 did-not-run, no void marker (titles `locale routing › …`, pinned in `evidence/202-02-e2e.md`).
4. Grep the run's dev-server log for `but this build's base locale is`: expect ≥ 1 line naming `"en"` (the suite project's column) and `"fi"` (the build). Count NULL warnings (`project_default_locale answered no value`) separately.
5. Trap: copy settings.json, remove overlay, rebuild app-shared, `rm -rf apps/frontend/.instance`, `paraglide:compile`, `grep -c 'baseLocale = "en"'` non-zero, `git status --porcelain` empty outside `.planning/`.

Count delta: 0 (configuration run, not part of the full-suite count).
