/**
 * `ImportPreview.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters, over plans the planner builds from the app-shared fixture: the file line with the file's notices once under it, the summary band, the focusable scroll region with its hidden heading, the sections in their order with each row in exactly one of them in file order, the closed Unchanged section with compact rows, the acknowledgement only when a row needs it, and no axe violation in any state.
 */

import { parseQuestionImportJson } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import {
  addQuestion,
  ANSWERED_QUESTION,
  editedDocument,
  IMPORT_LOCALES,
  importFixture,
  relabelAnswered,
  unknownElection
} from '../fixtures/importFiles';
import { planQuestionImport } from '../planQuestionImport';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';
import type { EditableDocument } from '../fixtures/importFiles';
import type { ImportPlan } from '../importPlan.type';
import type { ImportPreviewProps } from './ImportPreview.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

installResizeObserver();

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

const { default: ImportPreview } = await import('./ImportPreview.svelte');

const I = 'adminApp.import';
const FILE = { fileName: 'questions.json', format: 'json' as const, version: 1, rows: 13 };

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** A plan of the fixture export with edits, as the server check's reply lets the browser plan it. */
function planOf(
  edit: (doc: EditableDocument) => void = () => undefined,
  counts: Record<string, AnswerTotal | null> = {}
): ImportPlan {
  const fixture = importFixture();
  const parsed = parseQuestionImportJson(editedDocument(fixture.exported, edit), { locales: IMPORT_LOCALES });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.issues));
  return planQuestionImport({
    patch: parsed.patch,
    stored: fixture.snapshot,
    counts,
    locales: IMPORT_LOCALES,
    defaultLocale: 'en'
  });
}

/** Rename the third question, an update needing no acknowledgement. */
function renameThird(doc: EditableDocument): void {
  doc.questions[2].name = { ...doc.questions[2].name, en: 'Renamed third' };
}

function everySection(doc: EditableDocument): void {
  unknownElection(doc);
  relabelAnswered(doc);
  renameThird(doc);
  addQuestion(doc);
}

const ANSWERED = { [ANSWERED_QUESTION]: { candidates: 3, organizations: 1 } };

function render(props: Partial<ImportPreviewProps> & Pick<ImportPreviewProps, 'plan'>): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(ImportPreview, {
    target,
    props: { read: FILE, defaultLocale: 'en', idPrefix: 'p', ...props }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, testId: string): TElement | null {
  return target.querySelector<TElement>(`[data-testid="${testId}"]`);
}

function sectionIds(target: HTMLElement): Array<string> {
  return [...target.querySelectorAll('[data-testid^="admin-import-section-"]')].map((section) =>
    section.getAttribute('data-testid')!
  );
}

function rowIds(section: Element): Array<string> {
  return [...section.querySelectorAll('[data-testid="admin-import-row"]')].map((row) =>
    row.getAttribute('data-external-id')!
  );
}

describe('ImportPreview', () => {
  it('shows the file line, the summary and the errors only, without the acknowledgement', async () => {
    const plan = planOf((doc) => {
      unknownElection(doc);
      doc.questions = doc.questions.slice(0, 1);
      doc.question_categories = [];
    });
    const target = render({ plan });
    expect(byTestId(target, 'admin-import-file-line')?.textContent).toBe(
      `${I}.file.readJson${JSON.stringify({ fileName: 'questions.json', version: 1 })}`
    );
    expect(byTestId(target, 'admin-import-summary')).not.toBeNull();
    const region = byTestId(target, 'admin-import-preview')!;
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.classList).toContain('min-h-[min(10rem,var(--import-rows-height))]');
    expect(region.classList).toContain('shrink');
    expect([...region.classList].some((name) => name.startsWith('max-h-'))).toBe(false);
    expect(target.firstElementChild?.classList).toContain('min-h-0');
    expect(region.classList).toContain('overflow-y-auto');
    const heading = target.querySelector('#p-preview-heading')!;
    expect(heading.tagName).toBe('H3');
    expect(heading.classList).toContain('sr-only');
    expect(region.getAttribute('aria-labelledby')).toBe('p-preview-heading');
    expect(sectionIds(target)).toEqual(['admin-import-section-errors']);
    const errors = byTestId(target, 'admin-import-section-errors')!;
    expect(errors.textContent).toContain(`${I}.sections.errors${JSON.stringify({ count: 1 })}`);
    expect(errors.textContent).toContain(`${I}.sections.errorsIntro`);
    expect(byTestId(target, 'admin-import-acknowledge')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('puts every row in exactly one section, in order and in file order, with the acknowledgement', async () => {
    const plan = planOf(everySection, ANSWERED);
    const onAcknowledge = vi.fn();
    const target = render({ plan, onAcknowledge });
    expect(sectionIds(target)).toEqual([
      'admin-import-section-errors',
      'admin-import-section-acknowledge',
      'admin-import-section-create',
      'admin-import-section-update',
      'admin-import-section-unchanged'
    ]);
    const fixture = importFixture();
    const ids = fixture.exported.questions.map(({ external_id }) => external_id);
    expect(rowIds(byTestId(target, 'admin-import-section-errors')!)).toEqual([ids[0]]);
    expect(rowIds(byTestId(target, 'admin-import-section-acknowledge')!)).toEqual([ANSWERED_QUESTION]);
    expect(rowIds(byTestId(target, 'admin-import-section-create')!)).toEqual(['fx-q-new']);
    expect(rowIds(byTestId(target, 'admin-import-section-update')!)).toEqual([ids[2]]);
    const unchanged = byTestId<HTMLDetailsElement>(target, 'admin-import-section-unchanged')!;
    expect(unchanged.tagName).toBe('DETAILS');
    expect(unchanged.open).toBe(false);
    const summary = unchanged.querySelector('summary')!;
    expect(summary.classList).toContain('min-h-touch');
    const unchangedIds = rowIds(unchanged);
    const expectedUnchanged = [
      ...fixture.exported.question_categories.map(({ external_id }) => external_id),
      ...ids.filter((id) => ![ids[0], ids[2], ANSWERED_QUESTION].includes(id))
    ];
    expect(unchangedIds).toEqual(expectedUnchanged);
    const all = [...target.querySelectorAll('[data-testid="admin-import-row"]')].map((row) =>
      row.getAttribute('data-external-id')
    );
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(plan.rows.length);

    const acknowledge = byTestId<HTMLInputElement>(target, 'admin-import-acknowledge')!;
    expect(acknowledge.type).toBe('checkbox');
    expect(acknowledge.checked).toBe(false);
    expect(target.textContent).toContain(`${I}.acknowledge.label${JSON.stringify({ count: 1 })}`);
    expect(target.textContent).toContain(`${I}.acknowledge.hint`);
    acknowledge.click();
    flushSync();
    expect(onAcknowledge).toHaveBeenCalledWith(true);
    await expectNoAxeViolations(target);
  });

  it('marks the Needs confirmation heading with a hidden warning icon and the error colour, and no other heading', () => {
    const target = render({ plan: planOf(everySection, ANSWERED) });
    const heading = target.querySelector<HTMLElement>('#p-section-acknowledge')!;
    expect(heading.classList).toContain('text-error');
    const icon = heading.querySelector('svg')!;
    expect(icon).not.toBeNull();
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(heading.textContent?.trim()).toBe(`${I}.sections.acknowledge${JSON.stringify({ count: 1 })}`);
    for (const key of ['errors', 'create', 'update']) {
      const other = target.querySelector<HTMLElement>(`#p-section-${key}`)!;
      expect(other.classList).not.toContain('text-error');
      expect(other.querySelector('svg')).toBeNull();
    }
  });

  it('shows the acknowledgement as ticked from its prop', () => {
    const target = render({ plan: planOf(relabelAnswered, ANSWERED), acknowledged: true });
    expect(byTestId<HTMLInputElement>(target, 'admin-import-acknowledge')!.checked).toBe(true);
  });

  it('gives every element its own id, so the acknowledgement is named by its own label', () => {
    const target = render({ plan: planOf(everySection, ANSWERED) });
    const ids = [...target.querySelectorAll('[id]')].map((element) => element.id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    const acknowledge = byTestId<HTMLInputElement>(target, 'admin-import-acknowledge')!;
    expect(acknowledge.labels?.[0]?.textContent).toContain(`${I}.acknowledge.label${JSON.stringify({ count: 1 })}`);
  });

  it('shows only the Unchanged section for an unchanged file, its rows compact', async () => {
    const target = render({ plan: planOf() });
    expect(sectionIds(target)).toEqual(['admin-import-section-unchanged']);
    expect(byTestId(target, 'admin-import-no-changes')).not.toBeNull();
    const rows = byTestId(target, 'admin-import-section-unchanged')!.querySelectorAll(
      '[data-testid="admin-import-row"]'
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.classList).not.toContain('rounded-box');
    await expectNoAxeViolations(target);
  });

  it('passes the accessibility check with the Unchanged section opened', async () => {
    const target = render({ plan: planOf(everySection, ANSWERED) });
    const unchanged = byTestId<HTMLDetailsElement>(target, 'admin-import-section-unchanged')!;
    unchanged.open = true;
    await expectNoAxeViolations(target);
  });

  it('shows a file-level notice once, under the file line', () => {
    const plan = planOf();
    const withNotice: ImportPlan = {
      ...plan,
      fileNotices: [{ code: 'unservedLocales', params: { languages: ['da'] } }]
    };
    const target = render({ plan: withNotice });
    const notices = target.querySelectorAll('[data-testid="admin-import-file-notice"]');
    expect(notices).toHaveLength(1);
    expect(notices[0].textContent).toContain(`${I}.notices.unservedLocales`);
    const fileLine = byTestId(target, 'admin-import-file-line')!;
    expect(fileLine.compareDocumentPosition(notices[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      notices[0].compareDocumentPosition(byTestId(target, 'admin-import-summary')!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('states the pending server check and names an updated question category', () => {
    const plan = planOf(renameThird);
    const target = render({
      plan,
      serverCheckPending: true,
      categoryNames: { [plan.rows.find(({ outcome }) => outcome === 'update')!.categoryExternalId!]: 'Economy' }
    });
    expect(target.textContent).toContain(`${I}.summary.serverCheckPending`);
    expect(byTestId(target, 'admin-import-section-update')!.textContent).toContain(
      `${I}.row.inCategory${JSON.stringify({ category: 'Economy' })}`
    );
  });
});
