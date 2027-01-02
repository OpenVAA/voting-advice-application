# Phase 372, plan 02: the session, the account and the door for a program

Built after PR 1048 (`sign-in-protection`) reached `akita-ship-wip`.

## Built

- `lib/commands/contestant/account.ts`: `signIn`, `signInWithCode`, `checkCode`, `askForLink`, `askForLinkAgain`, `setPassword`, `saveAccountDetails`, `setUpSecondFactor`, `giveSecondFactor`, `logOut`, `deleteAccount`. The browser carries them out (`lib/contestantFlow/accountHandlers.ts`), and the context's methods call them (`accountMethods.ts`), so the pages ask the context as before.
- The two sign-in screens call `signIn` and `signInWithCode`; the forms still post by themselves with no script.
- `describe()` holds the entity on the screen: tasks, nominations, the elections it can be nominated in, every question with its saved answer, and the version a write gives back. `listNominationParents` finds the parties. The question's description is shared with the Voter App (`lib/flow/describeQuestion.ts`).
- `port.commands` carries out every Command of the app and reads the page again after the server stored something. It replaces `port.moves`.
- The guard: no screen uses the auth context or the data writer; only the registration screen, for the identity provider's redirect, uses `use:enhance`.

## Found by the browser test

- On the questions' introduction the next step was the introduction itself, so a program stood still there. Inside the questions the step is now the first unanswered one.
- `userData.current` was typed with the entity's `version` and did not carry it.

## Choices made for the operator, to overrule

- A program is not given `setUpSecondFactor` and `deleteAccount`: the user does them in person.
- The second factor's form is shared with the Admin App and keeps calling the auth context; the Command runs the same function.
- The preferred locale is still stored by the server as it loads a page, not by a Command.

## Evidence

- Browser: `contestant-commands` (new), 3 of 3: sign in, terms, nomination under a party, profile, every question, preview, log out, without a click.
- The other projects of the Contestant App: see 381.
