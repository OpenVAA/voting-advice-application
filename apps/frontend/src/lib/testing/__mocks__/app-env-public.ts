/**
 * Test stub for $app/env/public.
 *
 * `PUBLIC_PROJECT_ID` is seeded for the project resolution module, which reads it in `single` mode. An adapter is given its project instead, and a unit test names `TEST_PROJECT_ID` from `#lib/testing/testProject.ts`.
 *
 * `PUBLIC_SUPABASE_PUBLISHABLE_KEY` is seeded because every client factory resolves it when a client is created and throws when it is absent.
 */
export const PUBLIC_PROJECT_ID = '00000000-0000-0000-0000-000000000001';
export const PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-publishable-key';
