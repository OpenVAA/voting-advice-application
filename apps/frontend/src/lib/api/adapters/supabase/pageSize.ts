/**
 * Rows requested per page by the Supabase data provider's and admin writer's paged reads.
 *
 * Must equal PostgREST `max_rows`: `[api] max_rows` in `apps/supabase/supabase/config.toml` for the local stack and `api.max_rows` in `infra/modules/supabase/hosted-settings.json` for a hosted project. `pageSize.parity.test.ts` and `yarn assert:hosted-settings-parity` hold the three equal. A server cap below this value is caught by `fetchAllRows`'s short-page guard.
 */
export const SUPABASE_PAGE_SIZE = 50000;
