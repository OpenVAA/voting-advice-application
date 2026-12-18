# 243-01 preflight: stored data before the guards

Taken in one `flock -o /tmp/claude-0/openvaa-stack.lock` hold from `/home/user/wt-243`, before any schema change: `yarn db:reset`, then the applied-version gate, then the aggregates (read-only), then `yarn db:seed --template default` (exit 0), then the aggregates again.

Gate line of the hold:

```
2026-12-13T09:00:58Z 358d72aab preflight last:00027 applied=00001,…,00027 files=00001,…,00027 verdict=ok
```

## (a) Cross-project question-category pairs

```sql
SELECT count(*) FROM public.questions q JOIN public.question_categories c ON c.id = q.category_id WHERE c.project_id <> q.project_id;
```

| Database state | Count |
|---|---|
| fresh reset (seed.sql only) | 0 |
| after `db:seed --template default` | 0 |

Expected 0: the tenancy trigger does not re-check stored rows, and none would fail it.

## (b) Out-of-bounds multiple-choice answers in the default project

Effective bounds as the data model computes them (`min = LEAST(GREATEST(COALESCE(mn,1),1), n)`, `max = LEAST(COALESCE(mx,n), n)`, bounds read only when numeric); an answer is out of bounds when it is a non-empty array whose distinct count lies outside them. Source: candidates and organizations of project `00000000-0000-0000-0000-000000000001`.

| Database state | Question | Bounds | Stored answers | Out of bounds |
|---|---|---|---|---|
| fresh reset | (no multiple-choice question) | — | — | — |
| after `db:seed --template default` | `seed_q_025` | min 2, max 3 (4 choices) | 327 | 16 |

Matches the research figure (16 / 327). This is why the bound guard refuses only an edit that newly breaks an answer (fits the old effective bounds, not the new ones), and why `validate_answer_value` is left without a multiple-choice count check.
