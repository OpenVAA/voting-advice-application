/**
 * The dispatcher of a downstream's Admin pages, its page half, over a stand-in registry: the registered component is rendered with the load's `ext` as `data`, the action's answer as `form` and the path after the page as `rest`; a name that is not an own key of the registry renders nothing.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({ params: {} as Record<string, string | undefined> }));

vi.mock('$app/state', () => ({
  page: {
    get params() {
      return fake.params;
    }
  }
}));

vi.mock('virtual:openvaa/admin-extension', async () => ({
  pages: Object.freeze(
    Object.assign(Object.create(null), { overview: (await import('./__tests__/PagePropsProbe.svelte')).default })
  )
}));

const { default: Page } = await import('./+page.svelte');

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

/** Mounts the dispatcher page for `extPage` and `extRest` and answers the probe's props, or `null` when nothing was rendered. */
function render(extPage: string, extRest: string | undefined, props: { data: { ext: unknown }; form: unknown }) {
  fake.params = { extPage, extRest };
  component = mount(Page, { target: document.body, props: props as never });
  flushSync();
  const probe = document.querySelector('[data-testid="probe"]');
  return probe ? JSON.parse(probe.textContent ?? '') : null;
}

describe('the dispatcher page', () => {
  it("renders the registered page with the load's data, the action's answer and the rest of the path", () => {
    expect(render('overview', 'a/b', { data: { ext: { n: 1 } }, form: { done: true } })).toEqual({
      data: { n: 1 },
      form: { done: true },
      rest: ['a', 'b']
    });
  });

  it('gives an empty rest for the page itself, and empty data and no form when the load and action gave none', () => {
    expect(render('overview', '', { data: { ext: null }, form: null })).toEqual({ data: {}, form: null, rest: [] });
    unmount(component!);
    component = undefined;
    expect(render('overview', undefined, { data: { ext: null }, form: undefined })).toEqual({
      data: {},
      form: null,
      rest: []
    });
  });

  it.each(['constructor', 'missing'])('renders nothing for %s', (name) => {
    expect(render(name, '', { data: { ext: null }, form: null })).toBeNull();
    expect(document.body.textContent?.trim()).toBe('');
  });
});
