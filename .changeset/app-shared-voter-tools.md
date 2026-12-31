---
'@openvaa/app-shared': minor
---

Add the settings for what the voter can do with their results: `answerEditing` says where the voter can change answers after the question pages (`inResults`, `showResultsPreview`, `inEntityDetails`, `inComparison`), `bookmarks` whether they can bookmark entities and compare them (`enabled`, `comparison`), and `questions.allowPinning` whether they can pin questions. All are on by default. `resolveVoterTools` reads them, with a tool that needs another one off while that one is.
