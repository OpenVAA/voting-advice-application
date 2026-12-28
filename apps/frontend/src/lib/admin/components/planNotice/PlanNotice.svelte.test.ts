import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlanFeature } from '@openvaa/app-shared';

const { page, context } = vi.hoisted(() => ({
  page: { data: {} as { withheldFeatures?: Array<string> } },
  context: { t: (key: string) => key }
}));
vi.mock('$app/state', () => ({ page }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));

const PlanNotice = (await import('./PlanNotice.svelte')).default;

let teardown: (() => void) | undefined;
afterEach(() => teardown?.());

function render(features: Array<PlanFeature>): string {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(PlanNotice, { target, props: { features } });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return target.textContent ?? '';
}

describe('PlanNotice', () => {
  it('names each of its features that the plan leaves out, and no other', () => {
    page.data = { withheldFeatures: ['branding', 'llm'] };
    const text = render(['branding', 'identity_provider']);
    expect(text).toContain('adminApp.common.notInPlan.branding');
    expect(text).not.toContain('identity_provider');
    expect(text).not.toContain('llm');
  });

  it.each([{}, { withheldFeatures: [] }])('shows nothing for %j', (data) => {
    page.data = data;
    expect(render(['branding']).trim()).toBe('');
  });
});
