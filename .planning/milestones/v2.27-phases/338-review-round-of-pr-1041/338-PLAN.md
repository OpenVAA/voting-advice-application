# Phase 338: plan

R10 to R22 of `REQUIREMENTS.md`, one plan, one commit per group. The operator ruled on 2026-12-30 that the work does not wait for his verdict on spike 055, so R22 is built last, as its own commit, with the test bed's defaults.

## Decisions

- **D-01 (R11)** As spike 053's "For the build". `iconPos` takes `start`, `end` and `top`; `bottom` has no user and goes.
- **D-02 (R10)** `Modal` takes `icon`, drawn as `Icon` above the title where the emoji was, and its `emoji`, which only this dialog used, goes. A new icon `checkCircle` serves the dialog and the "Save answers" buttons.
- **D-03 (R12)** The results' padding follows the width of the page's own column (a container query), not that of the window.
- **D-04 (R13)** The card of the open entity links to the list without it, so that a press closes the panel. Focus stays on the card.
- **D-05 (R14)** Yes, and simple: the list's background is a `border-image` with an outset of the window's width, which the layout's clip cuts at the edges of the screen. The panel stands over it.
- **D-06 (R15)** Where `answerEditing.inResults` is on, the results' button opens the editor and is there without answers too. "Clear all" stands in the editor's header and asks through `ClearAnswersModal`, which offers to clear the bookmarks as well.
- **D-07 (R16)** A drawer's payload may say that its content has a header of its own (`hasHeader`). The column then draws only its close button, over that header.
- **D-08 (R17)** The checkbox and the search field scroll with the questions, below the header, so that the header stays low on a phone. The search is a `TextPropertyFilter` in a `TextEntityFilter`, as in the results. "Unanswered only" still lists the questions that had no answer when it was ticked.
- **D-09 (R18)** As spike 054's "For the build".
- **D-10 (R19)** The comparison is 56 rem wide as before, or as wide as its entities need at 10 rem each beside the questions, up to the screen.
- **D-11 (R20)** From the width at which the questions stand beside the answers.
- **D-12 (R21)** The radio buttons of a question shared one `name` wherever the question was shown, so an entity's opinions opened beside the comparison took the check from it. The name is of the component's own instance.
- **D-13 (R22)** As spike 055's "For the build": `rollNumber` in the utilities, wheel, straight to the new digit, 450 ms with the cards (operator, 2026-12-30, after the build, which had 700 ms through the digits between).

## Order

1. Buttons (R11), dialog icon (R10)
2. Results (R12 to R18)
3. Comparison (R19 to R21)
4. Rotating scores (R22)
5. Component docs, the downstream contract page, browser tests, pictures, pull request

## Proof

Unit tests with each; targeted browser tests of the projects whose pages change; one complete run at the end, because the button is in every app.
