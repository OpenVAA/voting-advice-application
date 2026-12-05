---
created: 2026-12-01T00:00:00.000Z
title: Project skills still name svelte.config.js and $lib after the SvelteKit 3 migration
area: docs / agent skills
severity: minor
milestone: current
source: phase 190.1 plan 14 (found at the phase close; plan 13 migrated the code and CLAUDE.md, not the skills)
files:
  - .claude/skills/components/SKILL.md
  - .claude/skills/components/context-reactivity.md
  - .claude/skills/database/SKILL.md
  - .claude/skills/spike-findings-voting-advice-application-gsd/references/reactive-contexts.md
  - .claude/skills/spike-findings-voting-advice-application-gsd/references/persistent-rune-stores.md
  - .claude/skills/spike-findings-voting-advice-application-gsd/references/page-navigation-and-transitions.md
tags: [docs, skills, frontend]
completed: 2026-12-02
status: completed
keywords: [sveltekit-3, kit-config, subpath-imports, lib-alias, skills, svelte-config]
---

## Problem

Phase 190.1 plan 13 moved both apps to SvelteKit 3: the config is in the `sveltekit()` plugin options
(`apps/frontend/kit.config.js`), `$lib` and the `$types` / `$contestant` / `$layouts` aliases became package.json
subpath imports (`#lib/...`, `#types/...`, `#contestant/...`, `#layouts/...`, with file extensions), and env variables
are declared in `apps/frontend/src/env.ts`. It updated the code and CLAUDE.md, not the agent skills.

Counted on 2026-12-01 (`grep -rcE 'svelte\.config\.js|\$lib' .claude/skills`, the operator's `openvaa-review` skill
excluded): `components/SKILL.md` names `svelte.config.js` once and `$lib` four times; `components/context-reactivity.md`,
`database/SKILL.md` and three spike-findings references name `$lib`. The spike-findings `SKILL.md` and its
`results-redraw.md` and `page-navigation-and-transitions.md` references also give `goto(..., { noScroll: true })`, which
Kit 3 replaced with `{ reset: false }`; its `data-sveltekit-noscroll` link attribute is now `data-sveltekit-reset="false"`
(plan 14 fixed the one use in the code, `EntityCard.svelte`, in bb519e955). The spike `sources/` files are historical
spike code and are not instructions; leave them.

Phase 190.1 plan 14 could not fix them: its closing gates and full E2E run are judged on a tree that must not change
outside `.planning` after they run.

One residue in the code as well: `apps/docs/kit.config.js` keeps `alias: { './src/lib/*': './src/lib/*' }` (for
mdsvex imports), and every `svelte-kit sync` of the docs site prints `config_option_deprecated_alias` ("The
`config.alias` option is deprecated … Use subpath imports instead"). It does not fail `check` (0 errors, 0 warnings on
2026-12-01), but the option will be removed in a later Kit.

## Solution

Move the docs site's mdsvex import path to a subpath import as the frontend did, and drop `alias`; prove it with the
docs `check`, build and link check.


Rewrite the instructional mentions to the Kit 3 forms (`kit.config.js`, `#lib/...` with the extension, `src/env.ts`),
re-read each skill's examples against the current code, and run the skill-drift gate if one covers these files.

## Resolution (2026-12-02, phase 190.1.1, workstream deployment)

Closed by plan 190.1.1-04; the measurements are in the phase's `evidence/190.1.1-04-skills-kit3.md`.

- **Skills.** Kit 2 forms (`svelte.config.js`, `$lib`, `$contestant`, `noScroll`, `data-sveltekit-noscroll`,
  `$app/environment`) outside the spike `sources/`: components 7 -> 0, database 1 -> 0, spike-findings 8 -> 0
  (plus `$app/environment` and a `logDebugError` import from a `$lib/utils/logger` that no longer exists, both in
  the persistent-rune-stores example), openvaa-review 4 -> 0 (its three files were clean in the working tree).
  Each form was taken from the code: `apps/frontend/kit.config.js`, `#lib/components/<dir>/index.ts`,
  `vi.mock('#lib/contexts/contestant/index.ts', ...)`, `#lib/routes/index.ts`, `#lib/server/constants.ts`,
  `goto(..., { reset: false })` (Kit 3.4.0's `reset` option) and `data-sveltekit-reset="false"` (as in
  `EntityCard.svelte`). The spike `sources/` files are left as historical spike code.
- **Link guard.** `.claude/scripts/audit-skill-links.sh` reads `apps/frontend/package.json`'s `imports` map at run
  time and checks a `#lib/`, `#types/`, `#contestant/` or `#layouts/` citation against the file it names. CLAUDE.md's
  dangling count fell from 10 to 5 (the five subpath citations, all real files, no longer reported); a wrong
  specifier is reported with its resolved path. No skill's dangling count rose (components 2 -> 1, database 49,
  spike-findings 176 -> 175, openvaa-review 3).
- **Docs site.** `apps/docs/kit.config.js` no longer sets `alias`. mdsvex reads the layout file with `readFileSync`
  and writes the same string into each page's import, so a subpath import cannot work (measured: `ENOENT` in
  mdsvex, and a docs build that hangs with no CPU use); the layout is an absolute path built from
  `import.meta.url`. `svelte-kit sync` prints no `config_option_deprecated_alias`; the docs `check` (0 errors,
  0 warnings), `yarn build --filter=@openvaa/docs`, `validate:links` (0 findings) and unit tests pass, and the
  built server renders `/developers-guide/deployment` with the layout's `id="prose-content"`.
