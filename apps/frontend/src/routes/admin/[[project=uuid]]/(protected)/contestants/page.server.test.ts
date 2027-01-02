/**
 * The address of the contestant lists without a type in its path: it sends to the list its `entityType`, or the `tab` of an older address, names, with the rest of the query.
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

describe('the address of the contestant lists without a type', () => {
  it.each([
    ['', '/admin/contestants/candidate'],
    ['?entityType=organization', '/admin/contestants/organization'],
    ['?entityType=organization&q=a&page=2', '/admin/contestants/organization?q=a&page=2'],
    ['?tab=organization&q=a', '/admin/contestants/organization?q=a'],
    ['?tab=bogus', '/admin/contestants/candidate'],
    ['?q=a', '/admin/contestants/candidate?q=a']
  ])('sends %s to %s', (search, location) => {
    expect(locationOf(search)).toBe(location);
  });

  it('keeps the project of the address', () => {
    expect(locationOf('?entityType=organization', 'p')).toBe('/admin/p/contestants/organization');
  });
});
