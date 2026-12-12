# 201-04 evidence: browser reaches of the editor's component-only states

## Tests (`tests/tests/specs/perm/perm-contestant-nominations/states.spec.ts`, 7 new, all `@nomination-definition`)

1. `states: a save the server cannot complete says so, keeps the draft, and a second press stores it` (todo item 1, `failed`): `failNextSave` answers the write with a 500 that names no refusal, then `liftRequestStubs`.
2. `states: one party waiting for confirmation more than the limit refuses the save and keeps the draft` (item 1, `tooManyPending`): `setOriginatedPendingParents(NEW_CANDIDATE_EDITOR, 10)` writes ten unconfirmed parties of their own under the prefix, each nominated in the open election, and names the editor's user as `created_by`. The card then names Long, which is not nominated at LIST/South.
3. `states: parent options that cannot be read show the error in place of the cards and no main button` (item 3): `failParentOptions` before the details step loads.
4. `states: an election the entity stands in several times is listed as kept on the constituency step` (item 2): a second LIST nomination (South, typed party), and the open election also held over `cg-regions` (state step `setElectionHeldInGroup`, undone in `finally`) so the step has a picker to show beside the kept section. LIST is the dataset's only several-constituency election, so without the link the step forwards straight to details.
5. `states: a card unchecked on the election step and a card removed with its button each say how it was removed` (item 4): the unconfirmed open card unchecked reads `This nomination will be removed when you continue.`; the confirmed list card removed with its button reads the confirmed line. The page's two lines differ by the nomination's confirmation, so the test covers both lines and both ways to remove. No existing test asserted the line texts (`expectNotes` asserts presence only).
6. `states: start from the constituency with nominations starts the cards from the stored nominations` (item 4): `chooseConstituencyFirst(cg-regions)`, then the details address of the seeded selection.
7. `states: a refused save whose re-read leads to another step tells the user what happened` (item 5): `setNominationShape(LIST, 'organization_only')` while the details step is open, then press. The write is refused OV003, and the re-read's details load drops LIST and redirects to the editor's entry, the election step, which shows the `changed` text in its status region.

Item 6 (the view's seventh state) is unreachable, a stated limit (D-201-11).

New fixture steps:
- `contestantNominationEditor.fixture.ts`: `failNextSave`, `failParentOptions`, `liftRequestStubs`, `expectOptionsError`, `expectNoSubmit`, `expectRemovalLine`, `expectForwardedMessage`. The stubs use `routeUntilEnded`, because the suite's lint forbids `unroute`, and fulfil with a 500, never `continue()`.
- `perm-contestant-nominations.ts`: `setOriginatedPendingParents`, `clearOriginatedPendingParents`, `setElectionHeldInGroup`, `chooseConstituencyFirst`, `restoreConstituencyFirst`.
- `supabaseAdminClient.ts`: `setElectionConstituencyGroup`.
- `testIds.ts`: `nominationEditor.forwardedMessage`.

`yarn typecheck:tests` exits 0; eslint and prettier are clean; `grep -cE "page\.route|page\.locator\(|waitForTimeout" states.spec.ts` prints 0; `yarn assert:a11y-scan-wiring` passes.

## BRANCH=a (landing step: the election step)

Decided from the load code rather than a browser run (E2E deferred). `details/+page.ts` drops an id that is no longer admissible, and with no election left it redirects, in one step, to the editor's entry (the election step). That step showed no message. Built:
- `apps/frontend/src/lib/contestant/nominations/forwardedOutcome.ts` (holder; a plain module `Map` rather than `$state`, because it is read once in `onMount` and needs no reactivity) with `forwardedOutcome.hold` / `forwardedOutcome.take`, TSDoc on the browser-only rule, and 3 unit cases (another entity's key included).
- `details/+page.svelte`: `forwardedOutcome.hold(entity, 'changed')` before `await rereadPageData(`, for any outcome but `saved` and the two lock refusals. After the re-read it calls `take` when the page is still shown or the route left the editor.
- Election and constituency steps: an always-rendered `role="status"` region (`contestant-nomination-forwarded-message`) shows `contestantApp.nominations.error.changed` once. No new translation key.
- Component cases: constituency step (message shown once in a status region; empty for another entity's held outcome); details (held before the re-read starts; nothing left held when the page shows the outcome; nothing held for a lock refusal). Red: with the three pages' diff reverse-applied, 3 failed (`says once, in a status region…`, `holds an empty status region…`, `holds what a forwarded step is to say before the page data is read again`). The other two are guards that pass either way. Commit `a356084fc`.

## Red run 201-04-red: DEFERRED (wave-B rules)

Planted breaks, one per test (scratch script, outside the tree; dry-run against the tree: applies):

```python
# Scratch edits for the 201-04 red run: one planted break per `states:` test, each of exactly the state the test names. Run from the repository root.
D = 'apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)'
EDITS = {
    f'{D}/details/+page.svelte': [
        # tests 1 and 2: a failed save and the pending-parent limit are shown as another outcome
        ("saveMessage = { outcome, text: t(NOMINATION_REFUSAL_MESSAGE[outcome]) };",
         "saveMessage = { outcome: outcome === 'failed' || outcome === 'tooManyPending' ? 'hasCandidates' : outcome, text: t(NOMINATION_REFUSAL_MESSAGE[outcome]) };"),
        # test 3: the options error is not rendered
        ("{#if editorState === 'error'}\n    <ErrorMessage inline class=\"mt-lg\" />", "{#if false}\n    <ErrorMessage inline class=\"mt-lg\" />"),
        # test 5: the two removal lines swapped
        ("? 'contestantApp.nominations.details.removedConfirmedNote'\n                    : 'contestantApp.nominations.details.removedNote'",
         "? 'contestantApp.nominations.details.removedNote'\n                    : 'contestantApp.nominations.details.removedConfirmedNote'"),
        # test 6: in start-from-constituency mode the stored nominations are ignored
        ("    const nominations = managedNominationsOf(stored, facts);\n    builtOn = nominations;",
         "    const nominations = contestantCtx.appSettings.elections?.startFromConstituencyGroup ? [] : managedNominationsOf(stored, facts);\n    builtOn = nominations;"),
        # test 7: nothing is held for the step the re-read forwards to
        ("if (entity && result?.type !== 'saved' && !lockRefusal) forwardedOutcome.hold(entity, 'changed');",
         "void lockRefusal;"),
    ],
    f'{D}/constituencies/+page.svelte': [
        # test 4: the kept section is not rendered
        ("{#each kept as election (election.id)}", "{#each kept.slice(0, 0) as election (election.id)}"),
    ],
}
for path, pairs in EDITS.items():
    text = open(path).read()
    for old, new in pairs:
        assert text.count(old) == 1, (path, old[:60])
        text = text.replace(old, new)
    open(path, 'w').write(text)
```

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'S=<scratchpad>/201-04; D="apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)"; cp "$D/details/+page.svelte" "$S/d.svelte"; cp "$D/constituencies/+page.svelte" "$S/c.svelte"; trap "cp \"$S/d.svelte\" \"$D/details/+page.svelte\"; cp \"$S/c.svelte\" \"$D/constituencies/+page.svelte\"" EXIT; python3 "$S/planted-breaks.py"; tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/201-04-red --no-db-reset --no-watch --project perm-contestant-nominations --grep "states:"'
```

Expected: all 7 `states:` tests red. Tests 1 and 2 fail on the `data-outcome`, 3 on the error message count, 4 on `expectKept`, 5 on the removal line text, 6 on `expectCards`, 7 on `expectForwardedMessage`. After the shell, `diff` of both copies is empty.

DEFERRED_GREEN=201-05-perm-contestant-nominations
Hand-over commit (this plan's last code commit): `780a7567d` (app source last changed at `a356084fc`). Delta from this plan: +7 tests. Expected perm-contestant-nominations count in 201-05's run, from this plan's side: 106 + 3 (201-03) + 7 (201-04) = 116, plus 201-05's own tests.
Titles that run must show green: the seven `states:` titles listed above.
