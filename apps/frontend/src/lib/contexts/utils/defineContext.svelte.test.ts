import { flushSync, mount, unmount } from 'svelte';
import { describe, expect, it } from 'vitest';
import DefineContextHarness from './__tests__/DefineContextHarness.svelte';

describe('defineContext', () => {
  it('refuses a second init before building its value, naming the context', () => {
    let result: { builds: number; error: unknown } | undefined;
    const target = document.body.appendChild(document.createElement('div'));
    const component = mount(DefineContextHarness, { target, props: { onDone: (r) => (result = r) } });
    flushSync();
    unmount(component);
    target.remove();
    expect(result?.builds).toBe(1);
    const error = result?.error as { status?: number; body?: { message?: string } };
    expect(error.body?.message).toBe('initProbeContext() called for a second time');
    expect(error.status).toBe(500);
  });
});
