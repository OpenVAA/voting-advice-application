/**
 * `ActAsBanner`, mounted for real against a fake contestant context whose route builder is the real `buildRoute`, so the Exit link's `href` is the Admin App's own route.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { buildRoute } from '#lib/routes/index.ts';
import type { ActAsState } from '#lib/auth/index.ts';
import type { RouteOptions } from '#lib/routes/index.ts';

const ENTITY_ID = '11111111-1111-4111-8111-111111111111';

const { context, box } = fakeContestantContext(
  {
    actAs: undefined as ActAsState | undefined,
    selectedEntity: undefined,
    dataRoot: undefined
  },
  () => ({
    t: (key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key),
    getRoute: { current: (options: RouteOptions) => buildRoute(options, { params: {} }) }
  })
);

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { ActAsBanner } = await import('.');

const LOCK = '[data-testid="contestant-act-as-lock"]';
const EXIT = '[data-testid="contestant-act-as-exit"]';

/** A data root whose candidate-name formatter joins the first and last name. */
const DATA_ROOT = {
  formatCandidateName: ({ object }: { object: { firstName: string; lastName: string } }) =>
    `${object.firstName} ${object.lastName}`
};

const ADA = { type: 'candidate', id: ENTITY_ID, firstName: 'Ada', lastName: 'Lovelace', confirmed: true };

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Set the act-as state and the selected entity, `null` for none, mount the banner and return its root element. */
function render(
  contestantLock: ActAsState['contestantLock'],
  props: Record<string, unknown> = {},
  entity: unknown = ADA,
  adminApp?: ActAsState['adminApp']
): HTMLElement {
  box.set({
    actAs: { entityType: 'candidate', entityId: ENTITY_ID, contestantLock, adminApp },
    selectedEntity: (entity ?? undefined) as never,
    dataRoot: DATA_ROOT as never
  });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(ActAsBanner, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target.firstElementChild as HTMLElement;
}

describe('ActAsBanner', () => {
  it('is a section labelled by its heading, which names the contestant, and is no alert', () => {
    const root = render('open');

    expect(root.tagName).toBe('SECTION');
    expect(root.getAttribute('data-testid')).toBe('contestant-act-as-banner');
    expect(root.getAttribute('role')).toBeNull();
    expect(root.querySelector('[role="alert"]')).toBeNull();
    const labelledBy = root.getAttribute('aria-labelledby');
    expect(labelledBy).toBeTruthy();
    const heading = document.getElementById(labelledBy!);
    expect(heading).not.toBeNull();
    expect(root.contains(heading)).toBe(true);
    expect(heading!.textContent).toContain('contestantApp.actAs.title');
    expect(heading!.textContent).toContain('Ada Lovelace');
  });

  it('leads to the host of the Admin App, and says that the session stays, when that is another host', () => {
    const project = '00000000-0000-4000-8000-00000000000a';
    const root = render('open', {}, ADA, { origin: 'https://admin.zone.example', project });

    expect(root.querySelector(EXIT)?.getAttribute('href')).toBe(
      `https://admin.zone.example/admin/${project}/contestants/candidate/${ENTITY_ID}`
    );
    expect(root.textContent).toContain('contestantApp.actAs.staysSignedIn');
  });

  it('says nothing of a session that stays when one host serves both apps', () => {
    expect(render('open').textContent).not.toContain('contestantApp.actAs.staysSignedIn');
  });

  it('states no lock when none holds for the contestant', () => {
    const root = render('open');

    expect(root.querySelector(LOCK)).toBeNull();
  });

  it.each([
    ['closed', 'contestantApp.actAs.lock.closed'],
    ['locked', 'contestantApp.actAs.lock.locked'],
    ['nominationsLocked', 'contestantApp.actAs.lock.nominationsLocked']
  ] as const)('states the lock that holds for the contestant (%s)', (lock, key) => {
    const root = render(lock);

    const line = root.querySelector(LOCK);
    expect(line).not.toBeNull();
    expect(line!.getAttribute('data-lock')).toBe(lock);
    expect(line!.textContent?.trim()).toBe(key);
  });

  it('says where names and confirmation are edited', () => {
    const root = render('open');

    expect(root.textContent).toContain('contestantApp.actAs.names');
  });

  it("offers Exit as a link to the contestant's page in the Admin App", () => {
    const root = render('locked');

    const exit = root.querySelector<HTMLAnchorElement>(EXIT);
    expect(exit).not.toBeNull();
    expect(exit!.tagName).toBe('A');
    expect(exit!.getAttribute('href')).toBe(
      buildRoute({ route: 'AdminAppContestant', entityType: 'candidate', entityId: ENTITY_ID }, { params: {} })
    );
    expect(exit!.getAttribute('href')).toContain(`/admin/contestants/candidate/${ENTITY_ID}`);
    expect(exit!.textContent).toContain('contestantApp.actAs.exit');
  });

  it('names the entity by its type while the entity could not be read', () => {
    const root = render('open', {}, null);

    const heading = document.getElementById(root.getAttribute('aria-labelledby')!);
    expect(heading!.textContent).toContain('common.candidate.singular');
    expect(root.querySelector(EXIT)).not.toBeNull();
  });

  it('merges the caller’s class into its root and spreads the other attributes', () => {
    const root = render('open', { class: 'mb-lg', 'data-extra': 'x' });

    expect(root.classList).toContain('mb-lg');
    expect(root.classList).toContain('bg-base-300');
    expect(root.getAttribute('data-extra')).toBe('x');
  });
});
