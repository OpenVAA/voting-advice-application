import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';

const { context, postAction } = vi.hoisted(() => ({
  context: { t: (key: string, values?: Record<string, string>) => [key, ...Object.values(values ?? {})].join(' ') },
  postAction: vi.fn()
}));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => context }));
vi.mock('#lib/admin/utils/postAction.ts', () => ({ postAction }));

const SubdomainField = (await import('./SubdomainField.svelte')).default;

let teardown: (() => void) | undefined;

/** Makes the check answer `host-taken` for these subdomains and `available` for the others. */
function taken(...labels: Array<string>): void {
  postAction.mockImplementation(async (_action: string, { subdomain }: { subdomain: string }) => ({
    type: 'success',
    data: { availability: labels.includes(subdomain) ? 'host-taken' : 'available' }
  }));
}

function render(over: Record<string, unknown> = {}) {
  const target = document.body.appendChild(document.createElement('div'));
  const props = $state({
    zone: 'example.org' as string | null,
    checkAction: 'check',
    suggestFrom: '',
    error: undefined as string | undefined,
    refusedValue: undefined as string | undefined,
    ...over
  });
  const component = mount(SubdomainField, { target, props });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  const input = target.querySelector('input')!;
  return {
    target,
    props,
    input,
    status(): string | undefined {
      return target.querySelector('[role="status"]')?.textContent?.trim();
    },
    type(value: string) {
      input.value = value;
      input.dispatchEvent(new InputEvent('input', { bubbles: true }));
      flushSync();
    }
  };
}

async function pause(): Promise<void> {
  await vi.advanceTimersByTimeAsync(500);
  flushSync();
}

beforeEach(() => {
  vi.useFakeTimers();
  postAction.mockReset();
  taken();
});
afterEach(() => {
  teardown?.();
  vi.useRealTimers();
});

describe('SubdomainField', () => {
  it('checks once typing pauses, with the further fields, and says whether the host is free', async () => {
    taken('foo');
    const field = render({ checkFields: { account: 'a' } });
    field.type('fo');
    field.type('Foo');
    expect(postAction).not.toHaveBeenCalled();
    await pause();
    expect(postAction.mock.calls).toEqual([['check', { account: 'a', subdomain: 'foo' }]]);
    expect(field.status()).toBe('adminApp.common.subdomain.host-taken foo.example.org');
    field.type('bar');
    expect(field.status()).toBe('');
    await pause();
    expect(field.status()).toBe('adminApp.common.subdomain.available bar.example.org');
    vi.useRealTimers();
    await expectNoAxeViolations(field.target);
  });

  it('ignores the answer about a subdomain that is no longer typed', async () => {
    const first = Promise.withResolvers<unknown>();
    postAction.mockReturnValueOnce(first.promise);
    const field = render();
    field.type('first');
    await pause();
    field.type('second');
    first.resolve({ type: 'success', data: { availability: 'host-taken' } });
    await pause();
    expect(field.status()).toBe('adminApp.common.subdomain.available second.example.org');
  });

  it('follows the name until a subdomain is typed, and again once it is cleared', async () => {
    const field = render();
    field.props.suggestFrom = 'Kävely 2027';
    flushSync();
    expect(field.input.value).toBe('kavely-2027');
    field.type('own');
    field.props.suggestFrom = 'Other';
    flushSync();
    expect(field.input.value).toBe('own');
    field.type('');
    field.props.suggestFrom = 'Third';
    flushSync();
    expect(field.input.value).toBe('third');
  });

  it('numbers a suggestion that is not free, and never what the reader typed', async () => {
    taken('vote', 'vote-2');
    const field = render({ suggestFrom: 'Vote' });
    await pause();
    expect(field.input.value).toBe('vote-3');
    expect(field.status()).toBe('adminApp.common.subdomain.available vote-3.example.org');
    field.type('vote');
    await pause();
    expect(field.input.value).toBe('vote');
  });

  it('shows the refusal of the form until something else is typed', () => {
    const field = render({ value: 'foo', error: 'Refused' });
    expect(field.target.textContent).toContain('Refused');
    field.type('fool');
    expect(field.target.textContent).not.toContain('Refused');
  });

  it('shows a refusal with the same text for another subdomain, given the one it is about', () => {
    const field = render({ value: 'a_b', error: 'Refused', refusedValue: 'a_b' });
    expect(field.input.getAttribute('aria-invalid')).toBe('true');
    field.type('c_d');
    expect(field.input.getAttribute('aria-invalid')).not.toBe('true');
    field.props.refusedValue = 'c_d';
    flushSync();
    expect(field.input.getAttribute('aria-invalid')).toBe('true');
    expect(field.target.textContent).toContain('Refused');
  });

  it('keeps the refusal of a subdomain typed in other letter case or with spaces around it', () => {
    const field = render({ value: 'foo', error: 'Refused', refusedValue: 'foo' });
    field.type('Foo ');
    expect(field.target.textContent).toContain('Refused');
  });

  it('drops the refusal when a new suggestion replaces the refused subdomain, and shows the status in its place', async () => {
    const field = render({ suggestFrom: 'Foo' });
    await pause();
    field.props.error = 'Refused';
    flushSync();
    expect(field.target.textContent).toContain('Refused');
    expect(field.status()).toBe('');
    field.props.suggestFrom = 'Bar';
    flushSync();
    expect(field.input.value).toBe('bar');
    expect(field.target.textContent).not.toContain('Refused');
    await pause();
    expect(field.status()).toBe('adminApp.common.subdomain.available bar.example.org');
  });

  it('checks nothing without a zone, and says nothing when the check fails', async () => {
    const field = render({ zone: null });
    field.type('foo');
    await pause();
    expect(postAction).not.toHaveBeenCalled();
    teardown?.();
    postAction.mockResolvedValue(null);
    const failing = render();
    failing.type('foo');
    await pause();
    expect(failing.status()).toBe('');
  });
});
