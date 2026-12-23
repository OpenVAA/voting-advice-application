/**
 * The origin the run serves the application on: the one the Playwright configuration's `use.baseURL` names.
 *
 * In a run that serves the frontend in host mode ({@link frontendHostMode}), the application is served on the suite project's tenant host, `e2e.localhost`; otherwise on `localhost`.
 *
 * @returns `http://<host>:<FRONTEND_PORT>` when `FRONTEND_PORT` is set and non-empty; otherwise `http://<host>:<5173 + 10 × N>`, where N is the checkout's stack slot from `OPENVAA_STACK_SLOT` (0 when unset or empty), the port the frontend dev server takes in that slot.
 */
export function runOriginFromEnv(): string {
  return `http://${frontendHostMode() ? 'e2e.localhost' : 'localhost'}:${frontendPort()}`;
}

/**
 * The origin of the deployment's central host, which serves the Admin App and the identity provider's callback in host mode and no project's voter pages.
 *
 * @returns `http://admin.localhost:<port>` in a run that serves the frontend in host mode, on the port {@link runOriginFromEnv} uses; otherwise the run origin itself, which serves every route in single mode.
 */
export function centralOriginFromEnv(): string {
  return frontendHostMode() ? `http://admin.localhost:${frontendPort()}` : runOriginFromEnv();
}

/**
 * The origin of a tenant host under the run's tenant zone, `localhost`.
 *
 * @param label - The tenant label.
 * @returns `http://<label>.localhost:<port>`, on the port {@link runOriginFromEnv} uses.
 */
export function tenantOrigin(label: string): string {
  return `http://${label}.localhost:${frontendPort()}`;
}

/**
 * Whether the run serves the frontend in host mode: `PLAYWRIGHT_FRONTEND_HOST_MODE` is set to a non-empty value, as `tests/scripts/e2e-run.sh` reads it.
 */
export function frontendHostMode(): boolean {
  return !!process.env.PLAYWRIGHT_FRONTEND_HOST_MODE;
}

function frontendPort(): string {
  return process.env.FRONTEND_PORT || String(5173 + 10 * Number(process.env.OPENVAA_STACK_SLOT || 0));
}
