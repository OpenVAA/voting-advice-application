# Phase 224 deferred items

Out-of-scope findings logged during execution, not fixed in this phase.

- **Info page renders an empty paragraph for an election without info text** (found in 224-10, throwaway run 224-throwaway-2). `apps/frontend/src/routes/(voters)/info/+page.svelte` writes `<p>{info}</p>` for every election, so an election whose `info` is empty leaves an empty `<p>` in `voter-info-election-list`; with `info.showElectionDate: false` and one such election the list has no visible text. Harmless to assistive technology, but the paragraph could be rendered only when `info` is non-empty. Predates this phase.
