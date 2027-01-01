/**
 * The old address of the contestant lists: it sends to the list its `tab` names, with the rest of the query.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { load } from './+page.server';

vi.mock('#lib/paraglide/runtime.js', () => ({ getLocale: () => 'en' }));
vi.mock('#lib/routes/index.ts', () => ({
  buildRoute: ({ entityType, project }: { entityType: string; project?: string }) =>
    `/admin${project ? `/${project}` : ''}/contestants/${entityType}`
}));

function locationOf(search: string, project?: string): string | undefined {
  try {
    load({ params: { project }, url: new URL(`http://x/admin/contestants${search}`) } as never);
  } catch (redirect) {
    return (redirect as { status: number; location: string }).location;
  }
}

describe('the old address of the contestant lists', () => {
  it.each([
    ['', '/admin/contestants/candidate'],
    ['?tab=organization', '/admin/contestants/organization'],
    ['?tab=organization&q=a&page=2', '/admin/contestants/organization?q=a&page=2'],
    ['?q=a', '/admin/contestants/candidate?q=a']
  ])('sends %s to %s', (search, location) => {
    expect(locationOf(search)).toBe(location);
  });

  it('keeps the project of the address', () => {
    expect(locationOf('?tab=organization', 'p')).toBe('/admin/p/contestants/organization');
  });
});
