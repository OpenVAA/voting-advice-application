/**
 * The located layout, mounted for real against a fake voter context: its content waits for the visit to be let in, and a project that takes no more visits shows its own page in place of the content, with one event and no missing-nominations modal.
 */

import { DataRoot } from '@openvaa/data';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { ComponentProps } from 'svelte';

const mocks = vi.hoisted(() => ({ admitVoterSession: vi.fn<() => Promise<boolean>>(), track: vi.fn() }));

/** A project with one election, so that nothing is left to choose. */
const dataRoot = new DataRoot();
dataRoot.provideElectionData([{ id: 'election', name: 'Election', constituencyGroupIds: [] }]);

const context = {
  t: (key: string) => key,
  locale: 'en',
  darkMode: false,
  appType: { current: 'voter' },
  getRoute: { current: (route: string) => `/route/${route}` },
  track: mocks.track,
  openSupportModal: { current: undefined },
  appCustomization: { current: {} },
  dataRoot,
  selectedElections: [],
  selectedConstituencies: [],
  nominationsAvailable: {}
};

vi.mock('$app/env', async (importOriginal) => ({ ...(await importOriginal<object>()), browser: true }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), beforeNavigate: () => undefined }));
vi.mock('$app/state', () => ({
  page: {
    route: { id: '/(voters)/(located)/questions' },
    params: {},
    data: {},
    url: new URL('http://localhost/questions')
  }
}));
vi.mock('#lib/utils/voterSession.ts', () => ({ admitVoterSession: mocks.admitVoterSession }));
vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ video: { hasContent: false }, setRouteTitle: () => undefined })
}));

const { withFlow } = await import('#lib/voterFlow/voterFlow.testUtils.svelte.ts');
withFlow(context);

const Layout = (await import('./+layout.svelte')).default;

const restoreDialogs = polyfillDialogs();
let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
  vi.clearAllMocks();
});
afterAll(() => restoreDialogs());

/** Mount the layout, and answer its visit when the returned function is called. */
function render(): (admitted: boolean) => void {
  const { promise, resolve } = Promise.withResolvers<boolean>();
  mocks.admitVoterSession.mockReturnValue(promise);
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Layout, {
    target,
    props: {
      data: {
        questionData: Promise.resolve({ categories: [], questions: [] }),
        nominationData: Promise.resolve({ entities: [], nominations: [] })
      },
      children: createRawSnippet(() => ({ render: () => '<p data-testid="content"></p>' }))
    } as unknown as ComponentProps<typeof Layout>
  });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return resolve;
}

function shown(testId: string): Element | null {
  return document.querySelector(`[data-testid="${testId}"]`);
}

it('shows the content only once the visit is let in', async () => {
  const answer = render();
  // Longer than the layout waits for the nominations to settle, so that only the visit is pending.
  await new Promise((resolve) => setTimeout(resolve, 300));
  expect(shown('content')).toBeNull();

  answer(true);
  await vi.waitFor(() => expect(shown('content')).not.toBeNull());
  expect(mocks.track).not.toHaveBeenCalled();
});

it('says that the project is full in place of the content', async () => {
  const answer = render();
  answer(false);
  await vi.waitFor(() => expect(document.querySelector('h1')?.textContent).toBe('dynamic.voterAppFull.title'));
  // Longer than the layout waits for the nominations to settle, after which it opens the modal.
  await new Promise((resolve) => setTimeout(resolve, 300));

  expect(shown('voter-app-full')?.textContent?.trim()).toBe('dynamic.voterAppFull.content');
  expect(document.querySelector('main')).toBeNull();
  expect(shown('content')).toBeNull();
  expect(shown('voter-missing-nominations-modal')).toBeNull();
  expect(mocks.track).toHaveBeenCalledExactlyOnceWith('maintenance_shown', { reason: 'full' });
});
