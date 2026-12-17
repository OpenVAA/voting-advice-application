/**
 * The window, in minutes, of the backend's sign-in rate limit, which a sign-in refused with 429 asks the user to wait out. It mirrors the "5 minute interval" of `sign_in_sign_ups` in the `[auth.rate_limit]` section of `apps/supabase/supabase/config.toml`, and changes with it.
 */
export const AUTH_RATE_LIMIT_MINUTES = 5;
