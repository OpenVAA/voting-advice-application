# Deferred items — phase 208

## From 208-05

- `apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.integration.test.ts`, run locally against the cloud box's stack with `CONTESTANT_WRITER_INTEGRATION_REQUIRED=1`: 4 failures in the invitation-code contract (`answers used for the code of a claimed invitation`, the two `code-sign-in` cases, `claims nothing for that session…`). `account-access check-code` / `code-sign-in` answer non-2xx from the local edge runtime, and the claim then has no session. None of these touches the code 208-05 changed (upsert_answers, update_entity_properties, get_entity_user_data, the writer's answer/property paths), and every version case of the file passed. Not diagnosed here; CI's `dev-seed-integration` job is the authority. Check it on the next push.
