/**
 * The results entity-tab layout, mounted for real against a fake voter context, with the real `Tabs` and `Warning` below it.
 *
 * What this file holds: the few-nominations warning above the list of the tab in view, shown when the setting shows it in the results, the tab's entity type has a threshold and the election has more than none and fewer than that many entities of the type; it is a sibling before the list inside the tab panel, carries no view transition name, and its appearing and disappearing never remount the list. Without an election in the address, the only selected election with nominations is the active one.
 *
 * The fake context's members are getters over one `$state` box, as the real accessors are. Messages are their keys.
 */

import { dynamicSettings } from '@openvaa/app-shared';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { withFlow } from '#lib/voterFlow/voterFlow.testUtils.svelte.ts';
import type { FewNominationsWarningSettings } from '@openvaa/app-shared';
import type { VoterFlow } from '#lib/voterFlow/voterFlow.svelte.ts';

type FakeElection = { id: string; name: string };

const E1: FakeElection = { id: 'e1', name: 'Election 1' };
const E2: FakeElection = { id: 'e2', name: 'Election 2' };

const WARNING_ON: FewNominationsWarningSettings = { thresholds: { candidate: 6 }, showIn: ['results'] };

function initial() {
  return {
    electionTab: 'e1' as string | undefined,
    entityType: 'candidate' as 'candidate' | 'organization',
    selectedElections: [E1] as Array<FakeElection>,
    electionsWithNominations: [E1] as Array<FakeElection>,
    counts: { e1: { candidate: 2, organization: 2 } } as Record<string, Partial<Record<string, number>>>,
    warning: WARNING_ON
  };
}

const box = $state(initial());

/** The flow of the fake context, set once the context is built. */
const placed: { flow?: VoterFlow } = {};

const context = withFlow({
  t: (key: string) => key,
  track: () => undefined,
  get appSettings() {
    return { ...dynamicSettings, elections: { ...dynamicSettings.elections, fewNominationsWarning: box.warning } };
  },
  get selectedElections() {
    return box.selectedElections;
  },
  get electionsWithNominations() {
    return box.electionsWithNominations;
  },
  get currentResultsElection() {
    const electionId = placed.flow?.resultsPlace.electionId;
    return box.selectedElections.find((e) => e.id === electionId);
  },
  get nominationCounts() {
    return box.counts;
  },
  get matches() {
    return Object.fromEntries(box.electionsWithNominations.map((e) => [e.id, { candidate: [], organization: [] }]));
  },
  get currentResultsEntityType() {
    return box.entityType;
  }
});
placed.flow = context.flow;

vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ locale: 'en', t: context.t, darkMode: false })
}));
vi.mock('$app/state', () => ({
  page: {
    route: { id: '/(voters)/(located)/results/[[electionTab]]/[[entityTab=etPl]]/[[entity=etSg]]/[[id]]' },
    params: {
      get electionTab() {
        return box.electionTab;
      }
    },
    url: new URL('http://localhost/results')
  }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));

const Layout = (await import('./ResultsListsFrame.svelte')).default;

const WARNING = '[data-testid="voter-results-few-nominations-warning"]';
const CHILDREN = '[data-testid="results-children"]';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  Object.assign(box, initial());
});

function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const children = createRawSnippet(() => ({ render: () => '<p data-testid="results-children">list</p>' }));
  const component = mount(Layout, { target, props: { children } });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

describe('the few-nominations warning in the results', () => {
  it('is shown before the list inside the tab panel for an election with few candidates', () => {
    const root = render();
    const warnings = root.querySelectorAll<HTMLElement>(WARNING);
    expect(warnings).toHaveLength(1);
    const warning = warnings[0];
    expect(warning.textContent?.trim()).toBe('results.fewNominations.candidate');
    const panel = warning.parentElement!;
    expect(panel.getAttribute('role')).toBe('tabpanel');
    expect(panel.firstElementChild).toBe(warning);
    expect(warning.nextElementSibling).toBe(root.querySelector(CHILDREN));
    expect(warning.hasAttribute('role')).toBe(false);
    expect(warning.hasAttribute('aria-live')).toBe(false);
  });

  it.each([
    ['no nominations', () => (box.counts = { e1: { candidate: 0 } })],
    ['as many as the threshold', () => (box.counts = { e1: { candidate: 6 } })],
    ['no count for the type', () => (box.counts = { e1: {} })],
    ['no threshold', () => (box.warning = { thresholds: {}, showIn: ['results'] })],
    ['the warning shown only on the picker', () => (box.warning = { ...WARNING_ON, showIn: ['picker'] })],
    ['the parties tab without a party threshold', () => (box.entityType = 'organization')]
  ])('is not shown with %s', (_, arrange) => {
    arrange();
    const root = render();
    expect(root.querySelector(WARNING)).toBeNull();
    expect(root.querySelector(CHILDREN)).not.toBeNull();
  });

  it('is shown for the parties tab with a party threshold', () => {
    box.entityType = 'organization';
    box.warning = { thresholds: { organization: 3 }, showIn: ['results', 'picker'] };
    const warning = render().querySelector(WARNING);
    expect(warning?.textContent?.trim()).toBe('results.fewNominations.organization');
  });

  it('follows the only selected election with nominations when the address names no election', () => {
    box.electionTab = undefined;
    box.selectedElections = [E1, E2];
    box.electionsWithNominations = [E1];
    const root = render();
    expect(root.querySelector(WARNING)).not.toBeNull();
    expect(root.querySelector(CHILDREN)).not.toBeNull();
  });

  it('carries no view transition name on itself or any ancestor', () => {
    const root = render();
    let element: HTMLElement | null = root.querySelector<HTMLElement>(WARNING);
    expect(element).not.toBeNull();
    while (element && element !== root) {
      expect(element.getAttribute('style') ?? '').not.toContain('view-transition-name');
      element = element.parentElement;
    }
  });

  it('never remounts the list when it appears or disappears', () => {
    box.counts = { e1: { candidate: 8 } };
    const root = render();
    const list = root.querySelector(CHILDREN);
    expect(list).not.toBeNull();
    expect(root.querySelector(WARNING)).toBeNull();
    box.counts = { e1: { candidate: 2 } };
    flushSync();
    expect(root.querySelector(WARNING)).not.toBeNull();
    expect(root.querySelector(CHILDREN)).toBe(list);
    box.counts = { e1: { candidate: 8 } };
    flushSync();
    expect(root.querySelector(WARNING)).toBeNull();
    expect(root.querySelector(CHILDREN)).toBe(list);
  });

  it('passes axe while shown', async () => {
    const root = render();
    expect(root.querySelector(WARNING)).not.toBeNull();
    await expectNoAxeViolations(root);
  });
});
