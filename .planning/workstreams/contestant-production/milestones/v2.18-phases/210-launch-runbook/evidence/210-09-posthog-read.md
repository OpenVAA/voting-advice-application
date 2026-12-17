# 210-09: the PostHog read of the rehearsal's client error

The `$exception` count of the 2026-12-11 rehearsal's client error (`probe-210-xmdoiypmuatv`) in staging's PostHog, read at top level by the orchestrator with the sitting script's part `exception-count` (step 12), unattended from the secrets file, which was not opened.

PH_OUTCOME=read
PH_OUTCOME_DATE=2026-12-11
PH_READ_BY=orchestrator
PH_RECORD_FILE=~/210-ph-read-record.txt

## The read

- `--secrets-check`: `SECRETS_FROM_FILE=3`, `SECRETS_DERIVED=none`, `SECRETS_MISSING=none`, exit 0.
- Attempt 1, 2026-12-11T15:11:20Z: `PH_EXCEPTION_EVENTS=not-read reason=ph_query_status=403`, `GATE_FAIL step=12 reason=posthog-read-failed`, exit 3. The key lacked the query permission.
- Attempt 2, 2026-12-11T15:17:37Z (`--from 12`, after the operator changed the key): the same 403, exit 3.
- Attempt 3, 2026-12-11T15:23:09Z (`--from 12`, after the operator fixed the key):

```
PH_PROBE=probe-210-xmdoiypmuatv
PH_SINCE=2026-12-11T06:48:40Z
PH_UNTIL=2026-12-11T07:49:40Z
posthog_read_exit=0
PH_EXCEPTION_EVENTS=1
step12_done=yes
part=exception-count done=2026-12-11T15:23:10Z
```

`read_exit=0`, read on its own line. The copy keeps all three blocks; its last `part=exception-count done=` block is attempt 3's. No key pattern in the copy: the 210-06 record checks plus the personal-key name followed by a value give 0 matches.
