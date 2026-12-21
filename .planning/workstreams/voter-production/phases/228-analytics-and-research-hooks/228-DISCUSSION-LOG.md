# Phase 228: Analytics and Research Hooks - Discussion Log

**Date:** 2026-12-21. Human reference only; agents read 228-CONTEXT.md.

| Area | Question | Options | Kalle's answer |
|---|---|---|---|
| Scope | Which areas to discuss | live-results events; test conditions; trackingId and survey; privacy review | All four |
| Live results | Which preview actions become events | strip open/close; first shown; entity opened; list changed | Open/close, first shown, entity opened |
| Live results | What entity open carries | rank and type; same as results events; nothing | Same as results events (corrected: that is `{entityType, score}`) → confirmed entityType + score, overriding "no scores" |
| Live results | Sensitivity | all; only entity open | Only entity open |
| Conditions | Defined in | DB app settings; instance file | DB app settings |
| Conditions | Overridable | any app setting; allowlist | Any app setting |
| Conditions | Lifetime | tab session, unknown = default; random if missing; URL only | Tab session, unknown = default |
| Conditions | Recording | every batch; one event | Every batch |
| trackingId | Kept for | tab sessionStorage; memory | Tab sessionStorage |
| trackingId | Format | short token; any capped | Short token |
| trackingId | Recording | every batch under event rules; one event | Every batch |
| Survey | {vaaSessionId} | alias; rename | Neither: keep {sessionId}, drop {vaaSessionId} |
| Review | How | written sign-off; lens only; inline | Approve inline |
| Review | Privacy notice | conditional line; no | Yes, conditionally |
| Review | Approve event list | as written; trackingId on all events; change | trackingId on all events |
| Follow-up | Variant reach | pages only; everywhere | Pages only |
| Follow-up | Unknown name, condition stored | keep; reset | Keep the stored one |
| Follow-up | trackingId with visit ids off | yes, documented; no | Yes, documented |
| Follow-up | When "first shown" fires | first render; first has results | When it first has results |

Deferred: random assignment, list-changed event, Admin UI for conditions.
