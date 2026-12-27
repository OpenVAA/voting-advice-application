import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { UserProject } from '@openvaa/app-shared';

type ProjectStatus = UserProject['status'] | null;

const { page, context } = vi.hoisted(() => ({
  page: { data: {} as { projectStatus?: ProjectStatus } },
  context: { t: (key: string) => key }
}));
vi.mock('$app/state', () => ({ page }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));

const SuspendedNotice = (await import('./SuspendedNotice.svelte')).default;

let teardown: (() => void) | undefined;
afterEach(() => teardown?.());

function render(projectStatus?: ProjectStatus): HTMLElement {
  page.data = { projectStatus };
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(SuspendedNotice, { target });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return target;
}

describe('SuspendedNotice', () => {
  it('says that a suspended project is, with an address to write to, and announces nothing', async () => {
    const target = render('suspended');
    expect(target.textContent).toContain('adminApp.common.suspended.message');
    expect(target.querySelector('a')?.getAttribute('href')).toMatch(/^mailto:.+@/);
    expect(target.querySelector('[role="alert"], [role="status"], [aria-live]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it.each(['active', 'archived', null, undefined] as const)(
    'shows nothing for a project whose status is %s',
    (status) => {
      expect(render(status).textContent?.trim()).toBe('');
    }
  );
});
