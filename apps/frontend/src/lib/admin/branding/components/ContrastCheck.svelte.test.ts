/**
 * `ContrastCheck.svelte`: the summary of the failing pairs, the debounced count in a polite live region, and a table per scheme of every pair, all from one evaluation made by app-shared `evaluateTheme`.
 *
 * The context's `t` returns its key followed by its parameters, so the assertions read which message was shown with which values.
 */

import { evaluateTheme, staticSettings, THEME_CONTRAST_PAIRS } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import type { ThemeEvaluation, ThemeInput } from '@openvaa/app-shared';
import type { ContrastCheckProps } from './ContrastCheck.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const { ContrastCheck } = await import('./index');

installResizeObserver();

const SUMMARY_ID = 'test-contrast-summary';
const KEY = 'adminApp.branding.contrast';

/** The default palette, which passes every pair. */
const PASSING: ThemeInput = { light: staticSettings.colors.light, dark: staticSettings.colors.dark };

/** A light `primary-content` pinned to `primary`, and a custom dark `base-300` pinned to the dark `warning`. */
const FAILING: ThemeInput = {
  light: { ...staticSettings.colors.light, overrides: { 'primary-content': staticSettings.colors.light.primary } },
  dark: { ...staticSettings.colors.dark!, overrides: { 'base-300': staticSettings.colors.dark!.warning } }
};

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  vi.useRealTimers();
});

/** Mounts the check with props held in state, so a test can change the evaluation as the form would. */
function render(evaluation: ThemeEvaluation | undefined) {
  target = document.body.appendChild(document.createElement('div'));
  const props: ContrastCheckProps = $state({ evaluation, summaryId: SUMMARY_ID });
  component = mount(ContrastCheck, { target, props });
  flushSync();
  return props;
}

function summary(): HTMLElement {
  const element = target.querySelector<HTMLElement>(`#${SUMMARY_ID}`);
  if (!element) throw new Error('The summary is not rendered');
  return element;
}

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function liveRegion(): HTMLElement {
  const element = target.querySelector<HTMLElement>('[role="status"][aria-live="polite"]');
  if (!element) throw new Error('The live region is not rendered');
  return element;
}

/** Opens every collapsed table and returns the tables. */
function openTables(): Array<HTMLTableElement> {
  for (const button of target.querySelectorAll<HTMLButtonElement>('button[aria-expanded="false"]')) button.click();
  flushSync();
  return [...target.querySelectorAll('table')];
}

describe('the summary', () => {
  it('says that every pair passes, with the number of pairs, and lists nothing', () => {
    render(evaluateTheme(PASSING));
    expect(textOf(summary())).toBe(`${KEY}.allPass${JSON.stringify({ count: THEME_CONTRAST_PAIRS.length })}`);
    expect(summary().querySelector('ul')).toBeNull();
    expect(summary().getAttribute('tabindex')).toBe('-1');
  });

  it('lists every failing pair in table order, by scheme, key names, ratio and minimum, naming an override', () => {
    const evaluation = evaluateTheme(FAILING);
    render(evaluation);
    const items = [...summary().querySelectorAll('li')].map(textOf);
    expect(items).toHaveLength(evaluation.failures.length);
    expect(textOf(summary())).toContain(`${KEY}.failing${JSON.stringify({ count: evaluation.failures.length })}`);

    const light = evaluation.failures.findIndex((f) => f.scheme === 'light' && f.foreground === 'primary-content');
    const dark = evaluation.failures.findIndex(
      (f) => f.scheme === 'dark' && f.foreground === 'warning' && f.background === 'base-300'
    );
    expect(light).toBeGreaterThanOrEqual(0);
    expect(dark).toBeGreaterThan(light);
    const lightFailure = evaluation.failures[light];
    expect(items[light]).toContain(
      `${KEY}.failingPair${JSON.stringify({
        scheme: `${KEY}.schemes.light`,
        foreground: 'primary-content',
        background: 'primary',
        ratio: lightFailure.ratio.toFixed(2),
        minimum: '4.5'
      })}`
    );
    expect(items[light]).toContain(`${KEY}.overridden${JSON.stringify({ key: 'primary-content' })}`);
    expect(items[dark]).toContain(`"scheme":"${KEY}.schemes.dark"`);
    expect(items[dark]).toContain(`"ratio":"${evaluation.failures[dark].ratio.toFixed(2)}"`);
    expect(items[dark]).toContain(`${KEY}.overridden${JSON.stringify({ key: 'base-300' })}`);
  });

  it('shows the waiting text while a field is in error, and the tables keep the last evaluation', () => {
    const evaluation = evaluateTheme(FAILING);
    const props = render(evaluation);
    const before = openTables().map((table) => textOf(table.querySelector('caption')));
    props.evaluation = undefined;
    flushSync();
    expect(textOf(summary())).toBe(`${KEY}.waiting`);
    expect(summary().querySelector('ul')).toBeNull();
    expect([...target.querySelectorAll('table')].map((table) => textOf(table.querySelector('caption')))).toEqual(
      before
    );
  });
});

describe('the tables', () => {
  it('have a caption per scheme, a row per pair in table order with its ratio, minimum and result word', async () => {
    const evaluation = evaluateTheme(FAILING);
    render(evaluation);
    const toggles = [...target.querySelectorAll('button[aria-expanded]')].map(textOf);
    expect(toggles).toEqual([`${KEY}.showLight`, `${KEY}.showDark`]);
    const tables = openTables();
    expect(tables).toHaveLength(2);

    for (const [index, scheme] of (['light', 'dark'] as const).entries()) {
      const table = tables[index];
      const results = evaluation.contrast[scheme].results;
      const failing = results.filter((result) => !result.passes).length;
      expect(textOf(table.querySelector('caption'))).toBe(
        `${KEY}.caption${JSON.stringify({ failing, scheme: `${KEY}.schemes.${scheme}`, total: results.length })}`
      );
      const rows = [...table.querySelectorAll('tbody tr')];
      expect(rows).toHaveLength(THEME_CONTRAST_PAIRS.length);
      rows.forEach((row, i) => {
        const result = results[i];
        const header = row.querySelector('th[scope="row"]');
        expect(textOf(header)).toBe(
          `${KEY}.pairName${JSON.stringify({ foreground: result.foreground, background: result.background })}`
        );
        const cells = [...row.querySelectorAll('td')];
        expect(cells).toHaveLength(4);
        expect(cells[0].firstElementChild?.getAttribute('aria-hidden')).toBe('true');
        expect(textOf(cells[1])).toBe(`${result.ratio.toFixed(2)}:1`);
        expect(textOf(cells[2])).toBe(`${result.minimum}:1`);
        expect(textOf(cells[3])).toBe(result.passes ? `${KEY}.pass` : `${KEY}.fail`);
        expect(cells[3].querySelector('.font-bold') !== null).toBe(!result.passes);
      });
    }
    await expectNoAxeViolations(target);
  });

  it('names the dark table as derived when the dark scheme is derived, with a passing caption', () => {
    const evaluation = evaluateTheme({ light: staticSettings.colors.light });
    render(evaluation);
    const toggles = [...target.querySelectorAll('button[aria-expanded]')].map(textOf);
    expect(toggles).toEqual([`${KEY}.showLight`, `${KEY}.showDarkDerived`]);
    const [, dark] = openTables();
    expect(textOf(dark.querySelector('caption'))).toBe(
      `${KEY}.captionPass${JSON.stringify({ scheme: `${KEY}.schemes.darkDerived`, total: THEME_CONTRAST_PAIRS.length })}`
    );
    expect(dark.closest('[role="region"]')?.getAttribute('aria-label')).toBe(
      `${KEY}.region${JSON.stringify({ scheme: `${KEY}.schemes.darkDerived` })}`
    );
  });
});

describe('the live region', () => {
  it('announces nothing on mount and the new failing count only after 500 ms without change', () => {
    vi.useFakeTimers();
    const passing = evaluateTheme(PASSING);
    const failing = evaluateTheme(FAILING);
    const props = render(passing);
    vi.advanceTimersByTime(1000);
    expect(textOf(liveRegion())).toBe('');

    props.evaluation = failing;
    flushSync();
    vi.advanceTimersByTime(499);
    expect(textOf(liveRegion())).toBe('');
    vi.advanceTimersByTime(1);
    flushSync();
    expect(textOf(liveRegion())).toBe(`${KEY}.announceFailing${JSON.stringify({ count: failing.failures.length })}`);

    props.evaluation = passing;
    flushSync();
    vi.advanceTimersByTime(300);
    props.evaluation = failing;
    flushSync();
    vi.advanceTimersByTime(500);
    flushSync();
    expect(textOf(liveRegion())).toBe(`${KEY}.announceFailing${JSON.stringify({ count: failing.failures.length })}`);

    props.evaluation = passing;
    flushSync();
    vi.advanceTimersByTime(500);
    flushSync();
    expect(textOf(liveRegion())).toBe(`${KEY}.announcePass`);
  });
});
