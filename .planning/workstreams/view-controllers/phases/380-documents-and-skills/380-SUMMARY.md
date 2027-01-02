# Phase 380: Documents and Skills

**Built 2027-01-02.** Requirements DOCS-01 to DOCS-04.

- **Developers' guide**: new pages _View controllers_, _Commands_ (with the port) and _Short ids in addresses_ under Frontend. The routing and intro pages say what an address holds now. The route map, the component pages and the navigation are regenerated.
- **READMEs** of the route trees: what an address shows is decided by the controller; loads and pages decide nothing by themselves.
- **CLAUDE.md**: the rules for view controllers, Commands and short ids, in the routing section and the directory list.
- **Skills**: a section in `components`, the stable and reactive members of `flow`, `commands` and `port` in `context-reactivity.md`, two criteria in the review lens for routes, and the present form of the `(located)` load in the results-redraw reference. The `database` skill was done with phase 378.
- **Code review checklist**: a section _View Controllers_.

## Evidence

- `validate-links` of the docs site: no findings. Its unit tests (52) and `svelte-check` pass.
- While writing, the guard of phase 370 was found red on phase 377's load, which redirected by itself. The redirect is now `readAgainWithOnlyChoice` in `follow.ts`, and the two screens left the guard's list of pages that move the user.
