import '../../src/lib/testing/downstreamSetup';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, test } from 'vitest';
import Page from '../../../../tests/downstream-fixture/instance/admin/pages/overview/Page.svelte';

let mounted: Record<string, unknown> | undefined;

afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = undefined;
});

describe("the set-up file of a downstream's unit tests", () => {
  test("lets the fixture's page mount, each text shown as its key", () => {
    mounted = mount(Page, {
      target: document.body,
      props: {
        data: {
          projects: { type: 'ok', rows: [{ id: 'p1', name: 'Vote', status: 'active' }] },
          queue: { type: 'failure' }
        },
        form: null,
        rest: []
      }
    });
    flushSync();
    expect(document.querySelector('[data-testid="fixture-project-name"]')?.textContent).toBe('Vote');
    expect(document.querySelector('[data-testid="fixture-failure"]')?.textContent).toContain('ext.fixture.failure');
  });

  test('gives jsdom a matchMedia that no query matches', () => {
    expect(window.matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(false);
  });
});
