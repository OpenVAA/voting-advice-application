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
keywords: [sveltekit-3, kit-config, subpath-imports, lib-alias, skills, svelte-config]
---

## Problem

Phase 190.1 plan 13 moved both apps to SvelteKit 3: the config is in the `sveltekit()` plugin options
(`apps/frontend/kit.config.js`), `$lib` and the `$types` / `$contestant` / `$layouts` aliases became package.json
subpath imports (`#lib/...`, `#types/...`, `#contestant/...`, `#layouts/...`, with file extensions), and env variables
are declared in `apps/frontend/src/env.ts`. It updated the code and CLAUDE.md, not the agent skills.

Counted on 2026-12-01 (`grep -rcE 'svelte\.config\.js|\$lib' .claude/skills`, the operator's `openvaa-review` skill
excluded): `components/SKILL.md` names `svelte.config.js` once and `$lib` four times; `components/context-reactivity.md`,
`database/SKILL.md` and three spike-findings references name `$lib`. The spike `sources/` files are historical spike
code and are not instructions; leave them.

Phase 190.1 plan 14 could not fix them: its closing gates and full E2E run are judged on a tree that must not change
outside `.planning` after they run.

## Solution

Rewrite the instructional mentions to the Kit 3 forms (`kit.config.js`, `#lib/...` with the extension, `src/env.ts`),
re-read each skill's examples against the current code, and run the skill-drift gate if one covers these files.
