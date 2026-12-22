# 243-01 A1: two concurrent saves with the same read version

**Verdict: A1 holds.** Of two sessions saving the same question with the same read version `V`, the first commits and the second, which waited on the row lock while the first held it, is refused with `OV007` after the first commits. PostgreSQL re-evaluates the waiting UPDATE against the committed row, so the BEFORE trigger `enforce_row_version` sees the first session's `updated_at` as OLD. No row-lock re-check is needed in the guard.

## Hold

One `flock -o /tmp/claude-0/openvaa-stack.lock` hold from `/home/user/wt-243`, local database only: `yarn db:reset`, the applied-version gate, then the script below (`a1.sh`, run from the session scratchpad).

```
2026-12-13T09:06:00Z f51a321c1 a1 last:00028 applied=00001,…,00028 files=00001,…,00028 verdict=ok
```

## Setup (as postgres)

A throwaway category `a1a1a1a1-0000-0000-0000-000000000001` and number question `a1a1a1a1-0000-0000-0000-000000000002` in the default project `00000000-0000-0000-0000-000000000001` (the default project has no category of its own after a reset). Read version:

```
V=2026-12-13 09:06:00.351083+00
```

## Statements

Session 1 (background `psql`):

```sql
BEGIN;
UPDATE public.questions SET name = name || '{"fi":"session 1"}'::jsonb, updated_at = '2026-12-13 09:06:00.351083+00' WHERE id = 'a1a1a1a1-0000-0000-0000-000000000002';
SELECT now() AS session1_updated, pg_sleep(5);
COMMIT;
SELECT 'session 1 committed at ' || clock_timestamp();
```

Session 2, started 1.5 s later while session 1 held the row (`pg_stat_activity` showed session 1 `active`, sleeping):

```sql
SELECT 'session 2 starts at ' || clock_timestamp();
UPDATE public.questions SET name = name || '{"sv":"session 2"}'::jsonb, updated_at = '2026-12-13 09:06:00.351083+00' WHERE id = 'a1a1a1a1-0000-0000-0000-000000000002';
```

## Outputs

Session 1 (exit 0):

```
BEGIN
UPDATE 1
       session1_updated        | pg_sleep
 2026-12-13 09:06:00.419562+00 |
COMMIT
 session 1 committed at 2026-12-13 09:06:05.42469+00
```

Session 2 (exit 1):

```
 session 2 starts at 2026-12-13 09:06:01.950018+00
ERROR:  OV007: questions: the row has changed since it was read
CONTEXT:  PL/pgSQL function public.enforce_row_version() line 8 at RAISE
```

Session 2 started at 09:06:01.95, while session 1 held the row uncommitted (commit at 09:06:05.42). Its UPDATE therefore blocked on the row lock; the stored version it would have read before session 1's commit was `V` itself, which it names, so the OV007 it received can only come from re-evaluating against session 1's committed row (`updated_at = 09:06:00.419562`).

Stored row afterwards: `{"en": "A1", "fi": "session 1"}`, `updated_at = 2026-12-13 09:06:00.419562+00` — session 1's write only. The throwaway question and category were deleted at the end of the hold.
