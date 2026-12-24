/**
 * The Admin App's home page, mounted against a fake app context and a fake `page`: it links to every feature page of the project, in groups with headings, and leaves out those of a feature the protected load answers as disabled or that need a permission the admin lacks.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_FEATURE_PAGES } from '#lib/admin/features.ts';

const fake = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));

vi.mock('$app/state', () => ({ page: fake }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t: (key: string) => key, getRoute: { current: (route: string) => `/${route}` } })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));

const { default: Page } = await import('./+page.svelte');

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

/**
 * Mount the page and read its links.
 * @param data - The page data.
 * @returns The `href` of each link, in order.
 */
function linksWith(data: Record<string, unknown>): Array<string | null> {
  fake.data = data;
  component = mount(Page, { target: document.body });
  flushSync();
  return [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
}

describe('the Admin App home page', () => {
  it.each([{}, { disabledFeatures: [] }, { permissions: null }])(
    'links to every feature page with the data %j',
    (data) => {
      expect(linksWith(data)).toEqual(ADMIN_FEATURE_PAGES.map(({ route }) => `/${route}`));
    }
  );

  it('leaves out the pages of a disabled feature', () => {
    expect(linksWith({ disabledFeatures: ['llm'] })).toEqual([
      '/AdminAppContestants',
      '/AdminAppAlliances',
      '/AdminAppFactions',
      '/AdminAppMailings',
      '/AdminAppOfficialList',
      '/AdminAppPendingTasks',
      '/AdminAppSupport',
      '/AdminAppElections',
      '/AdminAppConstituencyGroups',
      '/AdminAppConstituencies',
      '/AdminAppQuestions',
      '/AdminAppTexts',
      '/AdminAppBranding',
      '/AdminAppSettings',
      '/AdminAppProjectFile',
      '/AdminAppJobs'
    ]);
  });

  it("lists a project editor's pages in their groups, without those that need another permission", () => {
    expect(linksWith({ permissions: ['project.edit_questions', 'project.edit_entities'] })).toEqual([
      '/AdminAppContestants',
      '/AdminAppAlliances',
      '/AdminAppFactions',
      '/AdminAppMailings',
      '/AdminAppPendingTasks',
      '/AdminAppQuestions',
      '/AdminAppJobs',
      '/AdminAppQuestionInfoGeneration',
      '/AdminAppArgumentCondensation'
    ]);
    expect([...document.querySelectorAll('h2')].map((h2) => h2.textContent)).toEqual([
      'adminApp.common.groups.people',
      'adminApp.common.groups.content',
      'adminApp.common.groups.tools'
    ]);
  });
});
