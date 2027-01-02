# LinkedEntityNotice

Tells a voter who opened a link to a candidate or party that their selection does not hold where it is nominated, and offers that selection. At a selection step on the way to the results, it offers the link's constituency as the choice.

Nothing is shown until where the candidate or party is nominated has been read, and nothing for one whose notice the voter closed earlier on the visit.

### Properties

- `entity`: The candidate or party that the address names.
- `at`: Where the voter is: at the `results`, where its details did not open, or at a selection `step` on the way to them.
- `onLeave`: Called when the voter closes the notice without taking one.

## Source

- Component: [apps/frontend/src/lib/dynamic-components/linkedEntity/LinkedEntityNotice.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/linkedEntity/LinkedEntityNotice.svelte)
