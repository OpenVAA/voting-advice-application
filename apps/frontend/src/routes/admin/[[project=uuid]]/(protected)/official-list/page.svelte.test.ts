/**
 * The election select of the official list's page: it shows the election of the list on the page, also after a navigation the page held.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OfficialListPageData } from '#lib/server/admin/officialListPages.ts';
import type { PageData } from './$types';

function t(key: string): string {
  return key;
}

const mocks = vi.hoisted(() => ({ goto: vi.fn(async () => undefined) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => ({ t, locale: 'en' }) }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t }) }));
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t, getRoute: { current: (route: string) => `/route/${route}` } })
}));
vi.mock('#lib/contexts/utils/pageProject.ts', () => ({ requirePageProjectId: () => 'project' }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ setRouteTitle: () => undefined })
}));
vi.mock('#lib/admin/nominations/officialList/components/index.ts', () => ({ OfficialList: () => ({}) }));
vi.mock('$app/navigation', () => ({ goto: mocks.goto }));

const Page = (await import('./+page.svelte')).default;

/** The page's data with the list of one of two elections. */
function dataOf(id: string): PageData {
  const data: OfficialListPageData = {
    mayConfirm: true,
    list: {
      elections: ['first', 'second'].map((election) => ({ id: election, name: { en: election } })),
      election: { id, round: 1, parent_required: false },
      constituencies: [],
      organizations: [],
      candidates: [],
      nominations: []
    }
  };
  return data as PageData;
}

let component: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.goto.mockReset();
});

describe('the election select', () => {
  it('goes back to the election on the page when the navigation is held, and follows one that is made', async () => {
    const props = $state({ data: dataOf('first') });
    component = mount(Page, { target: document.body, props });
    flushSync();
    const select = document.querySelector<HTMLSelectElement>('[data-testid="admin-list-election"]')!;
    expect(select.value).toBe('first');

    // A held navigation resolves with the page as it was.
    select.value = 'second';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(mocks.goto).toHaveBeenCalledWith('?election=second', { reset: false });
    await new Promise((resolve) => setTimeout(resolve));
    await tick();
    expect(select.value).toBe('first');

    // The administrator chose to leave after all.
    props.data = dataOf('second');
    flushSync();
    expect(select.value).toBe('second');
  });
});
