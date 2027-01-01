/**
 * `RankingCompare` showing an entity's ranking beside the voter's as a captioned table: a row per rank, the other side's choice left and the voter's right, a rank both sides gave the same choice as one cell spanning both sides, and a last row with each side's unranked choices; the range labels given are one-cell rows first and before the unranked row. A message is its key followed by its parameters as JSON.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import { choices, msg } from './__tests__/rankingTestHarness.svelte';
import { entityStub } from '../questions/__tests__/entityStub';
import type { Id } from '@openvaa/core';
import type { RankingCompareProps } from './RankingCompare.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: msg })
}));

installResizeObserver();

const { default: RankingCompare } = await import('./RankingCompare.svelte');

const OPTIONS = choices(4);
const YOU = msg('questions.answers.yourAnswer');
const SHARED_PREFIX = `${msg('components.ranking.sharedCell', { both: msg('questions.answers.yourAndOtherAnswer', { other: 'TP' }) })} `;
const ENTITY = 'TP';
const CAPTION = 'Question';

let cleanups: Array<() => void> = [];

afterEach(() => {
  cleanups.forEach((cleanup) => cleanup());
  cleanups = [];
});

/** Mount the table with choices A–D, the other side ranking the choices of `otherIds` and the voter those of `ids`, and return its target. */
function render(otherIds: Array<Id>, ids: Array<Id>, props: Partial<RankingCompareProps> = {}): HTMLElement {
  return renderAll(
    [{ answerer: { entity: entityStub(ENTITY) }, ranked: pick(otherIds) }, { ranked: pick(ids) }],
    props
  );
}

/** Mount the table with the voter's ranking first and then those of others, by their names. */
function renderSeveral(ids: Array<Id>, others: Record<string, Array<Id>>): HTMLElement {
  return renderAll([
    { ranked: pick(ids) },
    ...Object.entries(others).map(([name, otherIds]) => ({
      answerer: { entity: entityStub(name, name[0]) },
      ranked: pick(otherIds)
    }))
  ]);
}

function renderAll(rankings: RankingCompareProps['rankings'], props: Partial<RankingCompareProps> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(RankingCompare, {
    target,
    props: {
      options: OPTIONS,
      rankings,
      caption: CAPTION,
      ...props
    }
  });
  flushSync();
  cleanups.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** The choices of `ids`, in that order. */
function pick(ids: Array<Id>): RankingCompareProps['options'] {
  return ids.map((id) => OPTIONS.find((option) => option.id === id)!);
}

function table(target: HTMLElement): HTMLTableElement {
  return target.querySelector<HTMLTableElement>('[data-testid="ranking-compare"]')!;
}

function rankRows(target: HTMLElement): Array<HTMLTableRowElement> {
  return [...target.querySelectorAll<HTMLTableRowElement>('[data-testid="ranking-compare-row"]')];
}

/** Each rank row's data cells as their visible text, a shared cell as one entry. */
function cellTexts(target: HTMLElement): Array<Array<string>> {
  return rankRows(target).map((row) =>
    [...row.querySelectorAll('td')].map(
      (td) =>
        td
          .querySelector('[data-testid="ranking-compare-item"] [data-testid="ranking-compare-label"]')
          ?.textContent?.trim() ?? ''
    )
  );
}

describe('RankingCompare', () => {
  it('captions the table and heads its columns with the rank, the entity and the voter', () => {
    const target = render(['a', 'b'], ['a', 'b']);
    const t = table(target);
    expect(t.tagName).toBe('TABLE');
    expect(t.caption?.textContent?.trim()).toBe(CAPTION);
    expect(t.caption?.classList.contains('sr-only')).toBe(true);
    const headers = [...t.querySelectorAll('thead th')];
    expect(headers.map((th) => th.textContent?.trim())).toEqual([msg('components.ranking.rankHeader'), ENTITY, YOU]);
    expect(headers[0].querySelector('.sr-only')).not.toBeNull();
    expect(headers.slice(1).map((th) => th.getAttribute('scope'))).toEqual(['col', 'col']);
  });

  it('shows a rank both sides gave the same choice as one cell spanning both sides and named by both', () => {
    const target = render(['a', 'b'], ['a', 'b']);
    const rows = rankRows(target);
    expect(rows).toHaveLength(2);
    const shared = [...target.querySelectorAll<HTMLTableCellElement>('[data-testid="ranking-compare-shared"]')];
    expect(shared).toHaveLength(2);
    shared.forEach((cell, index) => {
      expect(cell.tagName).toBe('TD');
      expect(cell.colSpan).toBe(2);
      const ids = cell.getAttribute('headers')!.split(' ');
      expect(ids).toHaveLength(3);
      for (const id of ids) expect(table(target).querySelector(`[id="${id}"]`)).not.toBeNull();
      expect(ids[0]).toBe(rows[index].querySelector('th[scope="row"]')!.id);
      expect(cell.querySelector('.sr-only')?.textContent).toBe(SHARED_PREFIX);
      expect(cell.textContent?.trim()).toBe(`${SHARED_PREFIX}${['A', 'B'][index]}`);
    });
    rows.forEach((row, index) => {
      const th = row.querySelector('th[scope="row"]')!;
      expect(th.querySelector('.sr-only')?.textContent).toBe(String(index + 1));
      expect(th.querySelector('[aria-hidden="true"] > span')?.textContent).toBe(String(index + 1));
    });
  });

  it('shows different choices at a rank in two cells and leaves a side empty past its last rank', () => {
    const target = render(['a', 'c'], ['a', 'b', 'd']);
    expect(cellTexts(target)).toEqual([['A'], ['C', 'B'], ['', 'D']]);
  });

  it('marks the answer of a side that ranks nothing as missing', () => {
    const target = render([], ['a', 'b']);
    expect(cellTexts(target)).toEqual([
      ['', 'A'],
      ['', 'B']
    ]);
    expect(target.querySelectorAll('[data-testid="ranking-compare-item"]')).toHaveLength(2);
    expect(rankRows(target)[0].querySelector('td')?.textContent?.trim()).toBe(msg('common.missingAnswer'));
  });

  it('keeps hidden headings for assistive technology', () => {
    const headings = [...table(render(['a'], ['b'], { hideHeadings: true })).querySelectorAll('thead th > *')];
    expect(headings.map((heading) => heading.className)).toEqual(['sr-only', 'sr-only', 'sr-only']);
  });

  it('gives two tables in one document no id in common', () => {
    const first = render(['a', 'b'], ['a', 'b']);
    const second = render(['a', 'b'], ['a', 'b']);
    function ids(target: HTMLElement): Array<string> {
      return [...target.querySelectorAll('[id]')].map((element) => element.id);
    }
    expect(ids(first).length).toBeGreaterThan(0);
    expect(ids(first).filter((id) => ids(second).includes(id))).toEqual([]);
  });

  it('passes other attributes to the table', () => {
    const target = render(['a'], ['a'], { class: 'custom-class' });
    expect(table(target).classList.contains('custom-class')).toBe(true);
  });

  it('has no WCAG 2.1 A or AA violation', async () => {
    await expectNoAxeViolations(render(['a', 'b'], ['a', 'b']));
    await expectNoAxeViolations(render(['a', 'c'], ['a', 'b', 'd']));
    await expectNoAxeViolations(render([], ['a', 'b']));
    await expectNoAxeViolations(render(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd']));
  });

  describe('several others', () => {
    const others = { Ada: ['a', 'c', 'b'], Bo: ['a', 'c', 'b'], Cy: ['c', 'a', 'd'] };

    it('heads each column with the name for assistive technology, the voter first', () => {
      const headers = [...table(renderSeveral(['a', 'b'], others)).querySelectorAll('thead th')].slice(1);
      expect(headers.map((th) => th.querySelector('span:not([aria-hidden])')?.textContent?.trim())).toEqual([
        YOU,
        'Ada',
        'Bo',
        'Cy'
      ]);
    });

    it('joins only neighbouring rankings with the same choice, and names them all', () => {
      const target = renderSeveral(['a', 'b'], others);
      expect(cellTexts(target)).toEqual([
        ['A', 'C'],
        ['B', 'C', 'A'],
        ['', 'B', 'D']
      ]);
      const [first, second] = target.querySelectorAll<HTMLTableCellElement>('[data-testid="ranking-compare-shared"]');
      expect(first.colSpan).toBe(3);
      const all = msg('questions.answers.yourAndOtherAnswer', { other: 'Ada, Bo' });
      expect(first.querySelector('.sr-only')?.textContent).toBe(
        `${msg('components.ranking.sharedCell', { both: all })} `
      );
      expect(second.colSpan).toBe(2);
      expect(second.querySelector('.sr-only')?.textContent).toBe(
        `${msg('components.ranking.sharedCell', { both: 'Ada, Bo' })} `
      );
    });

    it('marks the choices in the voter’s place', () => {
      const target = renderSeveral(['a', 'b'], others);
      const marked = [...target.querySelectorAll('[data-testid="ranking-compare-item"].text-primary')];
      expect(marked.map((item) => item.querySelector('[data-testid="ranking-compare-label"]')?.textContent)).toEqual([
        'A',
        'B'
      ]);
    });

    it('has no WCAG 2.1 A or AA violation', async () => {
      await expectNoAxeViolations(renderSeveral(['a', 'b'], others));
    });
  });

  describe('range labels', () => {
    const RANGE = { top: 'Most important', bottom: 'Least important' };

    function rangeRow(target: HTMLElement, end: 'top' | 'bottom'): HTMLTableRowElement | null {
      return target.querySelector<HTMLTableRowElement>(`[data-testid="ranking-compare-range-${end}"]`);
    }

    it('makes the top label the first body row and the bottom one the last, each one cell over all columns', () => {
      const target = render(['a', 'c'], ['a', 'b'], { rangeLabels: RANGE });
      const body = [...table(target).tBodies[0].rows];
      const top = rangeRow(target, 'top')!;
      const bottom = rangeRow(target, 'bottom')!;
      expect(body[0]).toBe(top);
      expect(body[body.length - 1]).toBe(bottom);
      for (const [row, text] of [
        [top, RANGE.top],
        [bottom, RANGE.bottom]
      ] as const) {
        expect(row.cells).toHaveLength(1);
        expect(row.cells[0].tagName).toBe('TD');
        expect(row.cells[0].colSpan).toBe(3);
        expect(row.cells[0].classList.contains('small-label')).toBe(true);
        expect(row.textContent?.trim()).toBe(text);
      }
    });

    it('shows only the labels given and non-blank', () => {
      const onlyTop = render(['a'], ['a'], { rangeLabels: { top: RANGE.top } });
      expect(rangeRow(onlyTop, 'top')).not.toBeNull();
      expect(rangeRow(onlyTop, 'bottom')).toBeNull();
      const blankTop = render(['a'], ['a'], { rangeLabels: { top: '  ', bottom: RANGE.bottom } });
      expect(rangeRow(blankTop, 'top')).toBeNull();
      expect(rangeRow(blankTop, 'bottom')).not.toBeNull();
    });

    it('renders the same markup with no label as with none given', () => {
      /** The markup without the per-table ids, which differ between two mounted tables. */
      function withoutIds(html: string): string {
        return html.replace(/\b(id|headers)="[^"]*"/g, '');
      }
      const without = render(['a', 'c'], ['a', 'b']).innerHTML;
      const blank = render(['a', 'c'], ['a', 'b'], { rangeLabels: { top: '', bottom: ' ' } }).innerHTML;
      expect(withoutIds(blank)).toBe(withoutIds(without));
    });

    it('renders a label as text, never as markup', () => {
      const target = render(['a'], ['a'], { rangeLabels: { top: '<b>x</b>' } });
      expect(rangeRow(target, 'top')?.textContent?.trim()).toBe('<b>x</b>');
      expect(rangeRow(target, 'top')?.querySelector('b')).toBeNull();
    });

    it('has no WCAG 2.1 A or AA violation with labels', async () => {
      await expectNoAxeViolations(render(['a', 'c'], ['a', 'b', 'd'], { rangeLabels: RANGE }));
      await expectNoAxeViolations(render(['a', 'b', 'c', 'd'], ['a', 'b', 'c', 'd'], { rangeLabels: RANGE }));
    });
  });
});
