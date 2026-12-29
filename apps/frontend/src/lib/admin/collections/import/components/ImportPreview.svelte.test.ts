/**
 * `ImportPreview.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters, over plans the planner builds from the app-shared fixture: the file line with the file's notices once under it, the summary band, the focusable scroll region named by its label, the sections in their order under `h4` headings with each row in exactly one of them in file order, the Unchanged expander, closed, with compact rows, the confirmation only when a row needs it, and no axe violation in any state.
 */

import { parseImportJson, QUESTION_FORMAT } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  addQuestion,
  ANSWERED_QUESTION,
  editedDocument,
  IMPORT_LOCALES,
  importFixture,
  NEW_SHORT_NAME,
  relabelAnswered,
  unknownElection
} from '#lib/admin/questions/import/fixtures/importFiles.ts';
import { planQuestionImport } from '#lib/admin/questions/import/planQuestionImport.ts';
import { QUESTION_TRANSFER } from '#lib/admin/questions/import/questionTransfer.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import type { EditableDocument } from '#lib/admin/questions/import/fixtures/importFiles.ts';
import type { AnswerTotal } from '#lib/api/adminWriter.ts';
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
const FILE = { fileName: 'questions.json', fileFormat: 'json' as const, version: 1, rows: 13 };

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
  const parsed = parseImportJson(QUESTION_FORMAT, editedDocument(fixture.exported, edit), { locales: IMPORT_LOCALES });
  if (!parsed.success) throw new Error(JSON.stringify(parsed.issues));
  return planQuestionImport({
    patch: parsed.patch,
    stored: fixture.snapshot,
    counts,
    locales: IMPORT_LOCALES,
    defaultLocale: 'en'
  });
}

/** Change the short name of the third question, an update needing no confirmation. */
function shortenThird(doc: EditableDocument): void {
  doc.questions[2].short_name = NEW_SHORT_NAME;
}

function everySection(doc: EditableDocument): void {
  unknownElection(doc);
  relabelAnswered(doc);
  shortenThird(doc);
  addQuestion(doc);
}

const ANSWERED = { [ANSWERED_QUESTION]: { candidates: 3, organizations: 1 } };

function render(props: Partial<ImportPreviewProps> & Pick<ImportPreviewProps, 'plan'>): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(ImportPreview, {
    target,
    props: { read: FILE, description: QUESTION_TRANSFER, ...props }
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

/** The heading of a listed section. */
function sectionHeading(target: HTMLElement, key: string): HTMLElement {
  return byTestId(target, `admin-import-section-${key}`)!.querySelector<HTMLElement>('h4')!;
}

/** Open the Unchanged expander and return its wrapper. */
function openUnchanged(target: HTMLElement): HTMLElement {
  const unchanged = byTestId(target, 'admin-import-section-unchanged')!;
  unchanged.querySelector('button')!.click();
  flushSync();
  return unchanged;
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
  it('shows the file line, the summary and the errors only, without the confirmation', async () => {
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
    expect(region.getAttribute('aria-label')).toBe(`${I}.import.previewRegion`);
    expect(region.querySelector('h3')).toBeNull();
    expect(sectionIds(target)).toEqual(['admin-import-section-errors']);
    expect(sectionHeading(target, 'errors').textContent?.trim()).toBe(
      `${I}.sections.errors${JSON.stringify({ count: 1 })}`
    );
    const errors = byTestId(target, 'admin-import-section-errors')!;
    expect(errors.textContent).toContain(`${I}.sections.errors${JSON.stringify({ count: 1 })}`);
    expect(errors.textContent).toContain(`${I}.sections.errorsIntro`);
    expect(byTestId(target, 'admin-import-confirm')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('puts every row in exactly one section, in order and in file order, with the confirmation', async () => {
    const plan = planOf(everySection, ANSWERED);
    const onConfirm = vi.fn();
    const target = render({ plan, onConfirm });
    expect(sectionIds(target)).toEqual([
      'admin-import-section-errors',
      'admin-import-section-confirm',
      'admin-import-section-create',
      'admin-import-section-update',
      'admin-import-section-unchanged'
    ]);
    const fixture = importFixture();
    const ids = fixture.exported.questions.map(({ external_id }) => external_id);
    expect(rowIds(byTestId(target, 'admin-import-section-errors')!)).toEqual([ids[0]]);
    expect(rowIds(byTestId(target, 'admin-import-section-confirm')!)).toEqual([ANSWERED_QUESTION]);
    expect(rowIds(byTestId(target, 'admin-import-section-create')!)).toEqual(['fx-q-new']);
    expect(rowIds(byTestId(target, 'admin-import-section-update')!)).toEqual([ids[2]]);
    const toggle = byTestId(target, 'admin-import-section-unchanged')!.querySelector('button')!;
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain(`${I}.sections.unchanged`);
    expect(rowIds(byTestId(target, 'admin-import-section-unchanged')!)).toEqual([]);
    const unchangedIds = rowIds(openUnchanged(target));
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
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

    const confirm = byTestId<HTMLInputElement>(target, 'admin-import-confirm')!;
    expect(confirm.type).toBe('checkbox');
    expect(confirm.checked).toBe(false);
    expect(target.textContent).toContain(`${I}.confirm.label${JSON.stringify({ count: 1 })}`);
    expect(target.textContent).toContain(`${I}.confirm.hint`);
    confirm.click();
    flushSync();
    expect(onConfirm).toHaveBeenCalledWith(true);
    await expectNoAxeViolations(target);
  });

  it('marks the Needs confirmation heading with a hidden warning icon and the error colour, and no other heading', () => {
    const target = render({ plan: planOf(everySection, ANSWERED) });
    const heading = sectionHeading(target, 'confirm');
    expect(heading.classList).toContain('text-error');
    const icon = heading.querySelector('svg')!;
    expect(icon).not.toBeNull();
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(heading.textContent?.trim()).toBe(`${I}.sections.confirm${JSON.stringify({ count: 1 })}`);
    for (const key of ['errors', 'create', 'update']) {
      const other = sectionHeading(target, key);
      expect(other.classList).not.toContain('text-error');
      expect(other.querySelector('svg')).toBeNull();
    }
  });

  it('shows the confirmation as ticked from its prop', () => {
    const target = render({ plan: planOf(relabelAnswered, ANSWERED), confirmed: true });
    expect(byTestId<HTMLInputElement>(target, 'admin-import-confirm')!.checked).toBe(true);
  });

  it('gives every element its own id, so the confirmation is named by its own label', () => {
    const target = render({ plan: planOf(everySection, ANSWERED) });
    const ids = [...target.querySelectorAll('[id]')].map((element) => element.id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    const confirm = byTestId<HTMLInputElement>(target, 'admin-import-confirm')!;
    expect(confirm.labels?.[0]?.textContent).toContain(`${I}.confirm.label${JSON.stringify({ count: 1 })}`);
  });

  it('shows only the Unchanged section for an unchanged file, its rows compact', async () => {
    const target = render({ plan: planOf() });
    expect(sectionIds(target)).toEqual(['admin-import-section-unchanged']);
    expect(byTestId(target, 'admin-import-no-changes')).not.toBeNull();
    const rows = openUnchanged(target).querySelectorAll('[data-testid="admin-import-row"]');
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row.classList).not.toContain('rounded-box');
    await expectNoAxeViolations(target);
  });

  it('passes the accessibility check with the Unchanged section opened', async () => {
    const target = render({ plan: planOf(everySection, ANSWERED) });
    openUnchanged(target);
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
    const plan = planOf(shortenThird);
    const target = render({
      plan,
      serverCheckPending: true,
      referenceNames: { [plan.rows.find(({ outcome }) => outcome === 'update')!.reference!]: 'Economy' }
    });
    expect(target.textContent).toContain('adminApp.collections.transfer.serverCheckPending');
    expect(byTestId(target, 'admin-import-section-update')!.textContent).toContain(
      `${I}.row.inCategory${JSON.stringify({ category: 'Economy' })}`
    );
  });
});
