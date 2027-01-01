/** The address the two-step sign-in's page had redirects to its section of the user's own settings, inside the project the address names. */

import { describe, expect, it, vi } from 'vitest';

vi.mock('#lib/paraglide/runtime.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getLocale: () => 'en'
}));

const { load } = await import('./+page.server');

const PROJECT = '11111111-1111-4111-8111-111111111111';

function redirectOf(params: { project?: string }): { status: number; location: string } {
  try {
    (load as (event: { params: { project?: string } }) => void)({ params });
  } catch (thrown) {
    return thrown as { status: number; location: string };
  }
  throw new Error('the load did not redirect');
}

describe("the load of the two-step sign-in's former address", () => {
  it.each([
    [{}, '/admin/your-settings#two-step'],
    [{ project: PROJECT }, `/admin/${PROJECT}/your-settings#two-step`]
  ])('redirects %j to %s', (params, location) => {
    expect(redirectOf(params)).toMatchObject({ status: 307, location });
  });
});
