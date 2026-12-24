/**
 * Unit tests for the origin of a tenant label. The run and central origins are tested in `mailedLink.test.ts`.
 *
 * Run: yarn vitest run --config tests/vitest.config.ts runOrigin
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tenantOrigin } from './runOrigin';

describe('tenantOrigin', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("names the label's host under localhost, on the run's port", () => {
    vi.stubEnv('PLAYWRIGHT_FRONTEND_HOST_MODE', '1');
    vi.stubEnv('FRONTEND_PORT', '5173');
    expect(tenantOrigin('some-tenant')).toBe('http://some-tenant.localhost:5173');
  });
});
