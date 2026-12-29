---
'@openvaa/app-shared': minor
---

Add the `answerSaving` settings, which say whether the voter is asked to save their answers on the device and when saved answers are removed: `prompt`, `saveByDefault`, `expireFrom` and `expireAfterDays`, with the values of the first and third in `ANSWER_SAVING_PROMPT_MODES` and `ANSWER_EXPIRY_STARTS`. `answerExpiry`, `answerExpiryTime` and `isAnswerExpired` tell from the settings, the election dates and the voter's last change when saved answers expire.
