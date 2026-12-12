# Scratch edits for the 201-06 red run. Run from the repository root; restore every file named here afterwards.
D = 'apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/nominations/(edit)/details/+page.svelte'
L = 'tests/tests/specs/perm/perm-contestant-nominations/locales.spec.ts'
EDITS = {
    # Every `locales:` test: no text of the page may wrap, from the first page each test loads.
    L: [
        ("async ({ contestantNominationEditor, contestantNominationsPage, pageGeometry }) => {",
         "async ({ contestantNominationEditor, contestantNominationsPage, pageGeometry, page }) => {"),
        ("        await contestantNominationEditor.expectStep('elections');\n",
         "        await contestantNominationEditor.expectStep('elections');\n        await page.addStyleTag({ content: 'main * { white-space: nowrap !important; }' });\n"),
    ],
    # Both `keys:` attribute tests: the cards are no list, and Keep is described by nothing.
    D: [
        ('      role="list"\n      bind:this={cardList}\n      data-testid="contestant-nomination-details-list">',
         '      bind:this={cardList}\n      data-testid="contestant-nomination-details-list">'),
        ('aria-describedby={removedNoteId}', ''),
    ],
}
for path, pairs in EDITS.items():
    text = open(path).read()
    for old, new in pairs:
        assert text.count(old) == 1, (path, old[:60])
        text = text.replace(old, new)
    open(path, 'w').write(text)
