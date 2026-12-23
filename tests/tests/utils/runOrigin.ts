/**
 * The origin the run serves the application on: the one the Playwright configuration's `use.baseURL` names.
 *
 * @returns `http://localhost:<FRONTEND_PORT>` when `FRONTEND_PORT` is set and non-empty; otherwise `http://localhost:<5173 + 10 × N>`, where N is the checkout's stack slot from `OPENVAA_STACK_SLOT` (0 when unset or empty), the port the frontend dev server takes in that slot.
 */
export function runOriginFromEnv(): string {
  if (process.env.FRONTEND_PORT) return `http://localhost:${process.env.FRONTEND_PORT}`;
  return `http://localhost:${5173 + 10 * Number(process.env.OPENVAA_STACK_SLOT || 0)}`;
}
