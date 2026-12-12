# Scratch edit for the 201-05 red run: each new phone state's own element is given a width a phone cannot hold. Run from the repository root.
P = 'tests/tests/specs/perm/perm-contestant-nominations/phone.spec.ts'
WIDEN = "\n          await {0}.evaluate((element) => {{ (element as HTMLElement).style.minWidth = '400px'; }});"
EDITS = [
    ("            const button = await contestantNominationEditor.mainButtonBox();", 'button'),
    ("          const moved = await contestantNominationEditor.boxesOf(listCard);", 'moved.card'),
    ("            const unlisted = await contestantNominationEditor.boxesOf(listCard);", 'unlisted.card'),
    ("          const named = await contestantNominationEditor.boxesOf(openCard);", 'named.card'),
]
text = open(P).read()
for anchor, target in EDITS:
    assert text.count(anchor) == 1, anchor
    text = text.replace(anchor, anchor + WIDEN.format(target))
open(P, 'w').write(text)
