# 248-17 gates and the full-run expectation

## Expectation (committed before the run)

Expected: 1169
Projects: 144

Generated from `tests/e2e-runs/248-full/summary.json` (1152 tests, 143 projects, HEAD `aa305de4a`) per project, plus:

| Source | Project | Delta |
| --- | --- | --- |
| 248-08 | `admin-access` | +2 |
| 248-11, 248-13, 248-15, 248-16 | `admin-questions` | +8 (+1, +3, +2, +2) |
| 248-14 | `admin-contestants` | +1 |
| 248-14 | `admin-nomination-review` | +1 |
| akita-ship-wip `42560169a..77965c408` (`2daf22ee3`, `978b66ef3`) | `cold-entry-dataroot` | +2 |
| akita-ship-wip (`028549bd6`, `daa0d80b3`) | `invitation-landing` | +3 |
| akita-ship-wip (`a60efe543`, `50a3f926f`): the identity-provider matrix describes run as their own project | `contestant-identity-provider` | -14 (48 -> 34) |
| same | `contestant-identity-provider-matrix` (new project) | +14 |

The gap plans' recorded deltas sum to +12 (1164 over 143 projects, as planned). The merge of akita-ship-wip `77965c408` (`983f3c0e4`) adds +5 tests and one project, and moves 14 titles between projects without changing them: 1169 over 144 projects.

Derivation of akita's part: `playwright test -c ./tests/playwright.config.ts ./tests --grep-invert @probe --list --reporter=json` at `bdb076175` lists 1169 tests over 144 projects; its `[project] file › title` set compared with `248-full`'s `results.json` gives 31 titles present only in the tree and 14 only in `248-full`. The 14 are the `contestant-identity-provider` titles listed again, unchanged, under `contestant-identity-provider-matrix`; the other 17 added are the 12 gap-plan titles (each as its `248-1x-e2e.md` records it) and akita's 5. Every project's listed count equals `248-gaps-expected.json`.

Titles in the tree and not in `248-full` (31):

```text
[admin-access] specs/admin/admin-access.spec.ts › the Admin App's layout › layout: the content column spans the page and only the title and the ingress keep a reading width
[admin-access] specs/admin/admin-access.spec.ts › the Admin App's layout › layout: the header and the page fill the window on the home, the questions list and the question info page, on a desktop and a phone
[admin-contestants] specs/admin/admin-contestants.spec.ts › the contestant page › contestant page: the fields' Save stays in view while the form is on screen, and its saved message above Save can be dismissed
[admin-nomination-review] specs/admin/admin-nomination-review.spec.ts › the Admin App's Pending tasks queue › pending tasks: the result report of an applied action can be dismissed, and focus moves to the queue
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › category: Save category waits for a change, and Cancel returns to the list without saving
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: Cancel returns to the questions list without asking and writes nothing
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: Save question waits for a change and says why, and a change enables it, on the editor and the new-question page
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: language names are in the interface's language: Finnish and Swedish in English, suomi and ruotsi in Finnish
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › editor: the save row stays in view while the form is on screen, and the saved message above Save question can be dismissed
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › import and export › import: a long preview keeps Commit and Cancel in view and the dialog no taller than its content, on a desktop and a phone
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › import and export › import: the preview offers only Commit and Cancel, and Needs confirmation is marked with an icon and the error colour
[admin-questions] specs/admin/admin-questions.spec.ts › the Admin App's question list › reorder: the Save order row stays in view below a long list, and a refused save shows above Save order
[cold-entry-dataroot] specs/voter/cold-entry-dataroot.spec.ts › cold-entry-dataroot › a data request carrying an expired session leaves the server answering
[cold-entry-dataroot] specs/voter/cold-entry-dataroot.spec.ts › cold-entry-dataroot › the intro step list is shown once, with the same steps on a client-side entry as on a document load
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 320px wide › phone 320: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 390px wide › phone 390: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › a party is chosen, identified, named in the default locale and given an address, and waits unconfirmed for an administrator @registration-identity-provider @organization-registration
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › an identity that registered a candidate and gave an address comes back choosing a party, names it, and meets the profile selection with both @registration-identity-provider
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in fi: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in sv: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a mode switched off while the registration screen shows it is refused on Continue, in the class trying again cannot cure, with Return and no Try again @registration-identity-provider
[contestant-identity-provider-matrix] specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a type forged in the type cookie while the browser is at the provider is refused, and nothing is written for the identity @registration-identity-provider
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use (dark)
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid (dark)
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization
[contestant-identity-provider-matrix] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization (dark)
[invitation-landing] specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › a press of Continue before the page has hydrated posts nothing, and a press once it has signs in
[invitation-landing] specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › in a browser without JavaScript › the page shows one Continue, and pressing it signs in
[invitation-landing] specs/contestant/invitation-landing.spec.ts › a mailed link on the confirm page › when the page scripts fail to load, Continue posts the form itself and signs in
```

Titles in `248-full` and not in the tree (14, all moved to `contestant-identity-provider-matrix`):

```text
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 320px wide › phone 320: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › 390px wide › phone 390: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › a party is chosen, identified, named in the default locale and given an address, and waits unconfirmed for an administrator @registration-identity-provider @organization-registration
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › an identity that registered a candidate and gave an address comes back choosing a party, names it, and meets the profile selection with both @registration-identity-provider
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in fi: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › both entity types registered with the provider › the identity provider's views in Finnish and Swedish, 320px wide › phone 320 in sv: the view a new party arrives at, with every locale of its names shown, does not overflow
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a mode switched off while the registration screen shows it is refused on Continue, in the class trying again cannot cure, with Return and no Try again @registration-identity-provider
[contestant-identity-provider] specs/contestant/contestant-identity-provider.spec.ts › what the type cookie and the matrix refuse › a type forged in the type cookie while the browser is at the provider is refused, and nothing is written for the identity @registration-identity-provider
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-email-in-use (dark)
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-invalid (dark)
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization
[contestant-identity-provider] utils/themedAxeScans.ts › both entity types registered with the provider › accessibility scans › axe accessibility scan — identity-provider-gate-new-organization (dark)
```
