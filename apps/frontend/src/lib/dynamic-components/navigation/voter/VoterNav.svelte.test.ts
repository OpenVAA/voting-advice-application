/**
 * `VoterNav`, mounted for real against a fake voter context: its Contact support item opens the support form and closes the menu as the other items do, and its switch sets where the answers are saved and leaves the menu open.
 *
 * The language selection reads contexts of its own and is replaced by an empty component.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { answerSaving, openSupportModal, closeNavigation } = vi.hoisted(() => ({
  answerSaving: { savesToDevice: true, choose: vi.fn() },
  openSupportModal: { fn: undefined as ((input?: unknown) => void) | undefined },
  closeNavigation: vi.fn()
}));

vi.mock('$app/state', () => ({ page: { route: { id: '/(voters)' }, params: {}, url: new URL('http://localhost/') } }));
vi.mock('#lib/contexts/voter/index.ts', async () => {
  const { withFlow } = await import('#lib/voterFlow/voterFlow.testUtils.svelte.ts');
  const { DataRoot } = await import('@openvaa/data');
  const context = withFlow({
    t: (key: string) => key,
    getRoute: { current: (route: string) => `/route/${route}` },
    openFeedbackModal: { current: undefined },
    openSupportModal: {
      get current() {
        return openSupportModal.fn;
      }
    },
    voterTools: { bookmarks: true },
    surveyLink: { current: '' },
    answerSaving,
    appSettings: {
      elections: {},
      entities: { showAllNominations: false }
    },
    selectedElections: [],
    selectedConstituencies: [],
    electionsSelectable: false,
    constituenciesSelectable: false,
    resultsAvailable: false,
    dataRoot: new DataRoot()
  });
  return { getVoterContext: () => context };
});

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ navigation: { close: closeNavigation } })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('../languages', () => ({ LanguageSelection: () => undefined }));

const { VoterNav } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  openSupportModal.fn = undefined;
  closeNavigation.mockReset();
  answerSaving.choose.mockReset();
});

function render(): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(VoterNav, { target, props: { onClearAnswers: () => undefined } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** The menu item whose text is the given key. */
function item(target: HTMLElement, text: string): HTMLElement | undefined {
  return [...target.querySelectorAll<HTMLElement>('a, button')].find((element) => element.textContent?.trim() === text);
}

describe('VoterNav', () => {
  it('offers Contact support, which opens the support form once and closes the menu', () => {
    const open = vi.fn();
    openSupportModal.fn = open;
    const target = render();

    const support = item(target, 'support.contactSupport');
    expect(support).toBeDefined();
    expect(support!.tagName).toBe('BUTTON');
    expect(support!.hasAttribute('href')).toBe(false);
    support!.click();
    expect(open).toHaveBeenCalledOnce();
    expect(closeNavigation).toHaveBeenCalled();
  });

  it('offers no Contact support where no support dialog is mounted', () => {
    const target = render();

    expect(item(target, 'support.contactSupport')).toBeUndefined();
  });

  it.each([
    [true, 'session'],
    [false, 'device']
  ])('has a switch that is on when answers are saved (%s) and chooses %s when pressed', (savesToDevice, choice) => {
    answerSaving.savesToDevice = savesToDevice;
    const control = render().querySelector<HTMLElement>('[data-testid="voter-nav-answer-saving"]')!;
    expect(control.getAttribute('role')).toBe('switch');
    expect(control.getAttribute('aria-checked')).toBe(String(savesToDevice));
    control.click();
    expect(answerSaving.choose).toHaveBeenCalledExactlyOnceWith(choice, 'menu');
    expect(closeNavigation).not.toHaveBeenCalled();
  });
});
