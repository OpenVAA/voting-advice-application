/**
 * `ImportDialog.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters and fake Commands: the first step's file field and its errors, the checking status rendered before the check, a failed check retried by Check file and a refused one with no retry, the preview with its disabled commit, the reason in the actions, Import changes, Choose another file and Cancel to press, the stale and refusal banners with Check the file again, the result step and its `adminQuestions_imported` event, the focus each step takes, nothing posted when the dialog closes before the commit, and no axe violation in any state.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs, pressEscape } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands, UNANSWERED } from '#lib/testing/fakeCommands.testUtils.ts';
import { installResizeObserver } from '#lib/testing/resizeObserver.ts';
import {
  addQuestion,
  ANSWERED_QUESTION,
  checkedReply,
  editedDocument,
  failureReply,
  IMPORT_LOCALES,
  importedReply,
  importFixture,
  jsonFile,
  relabelAnswered,
  shortenFirst,
  unknownElection
} from '../fixtures/importFiles';
import type { CommandResult } from '#lib/commands/index.ts';
import type { FakeCommandRun } from '#lib/testing/fakeCommands.testUtils.ts';
import type { EditableDocument } from '../fixtures/importFiles';
import type { ImportDialogProps } from './ImportDialog.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

installResizeObserver();

const { track } = vi.hoisted(() => ({ track: vi.fn() }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    track,
    get locale() {
      return 'en';
    }
  })
}));

const runCommand = vi.fn<FakeCommandRun>();
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ t, locale: 'en', commands: fakeAdminCommands(runCommand) })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

const { default: ImportDialog } = await import('./ImportDialog.svelte');

const I = 'adminApp.import';
const ANSWERED = { [ANSWERED_QUESTION]: { candidates: 3, organizations: 1 } };

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  track.mockClear();
});

type Reply = CommandResult;

type Rendered = {
  target: HTMLElement;
  opener: HTMLButtonElement;
  post: ReturnType<typeof vi.fn<FakeCommandRun>>;
  onImported: ReturnType<typeof vi.fn>;
  component: { openModal: () => void };
};

/** Mount the dialog beside its opener, open it and let its first focus land. Each post answers the next reply, the last one repeated; a function reply is called. */
async function open(...replies: Array<Reply | (() => Promise<Reply>)>): Promise<Rendered> {
  const target = document.body.appendChild(document.createElement('div'));
  const opener = target.appendChild(document.createElement('button'));
  opener.textContent = 'Import';
  let index = 0;
  const post = runCommand.mockReset().mockImplementation(async () => {
    const reply = replies[Math.min(index++, replies.length - 1)];
    return typeof reply === 'function' ? reply() : reply;
  });
  const onImported = vi.fn();
  const props: ImportDialogProps = {
    locales: IMPORT_LOCALES,
    defaultLocale: 'en',
    onImported,
    'data-testid': 'admin-import-dialog'
  };
  const component = mount(ImportDialog, { target, props }) as unknown as Rendered['component'];
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  opener.focus();
  component.openModal();
  flushSync();
  await vi.waitFor(() => expect(document.activeElement).toBe(byTestId(target, 'admin-import-file')));
  return { target, opener, post, onImported, component };
}

function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, testId: string): TElement | null {
  return target.querySelector<TElement>(`[data-testid="${testId}"]`);
}

function dialogOf(target: HTMLElement): HTMLDialogElement {
  return byTestId<HTMLDialogElement>(target, 'admin-import-dialog')!;
}

function stepHeading(target: HTMLElement): HTMLElement {
  return dialogOf(target).querySelector<HTMLElement>('h3[tabindex="-1"]')!;
}

/** Put a file in the file input as a browser does when one is picked. */
function pick(target: HTMLElement, file: File): void {
  const input = byTestId<HTMLInputElement>(target, 'admin-import-file')!;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

async function settle(): Promise<void> {
  for (let i = 0; i < 10; i += 1) await tick();
  flushSync();
}

/** Wait until the step heading says `step` and has focus. */
async function reachStep(target: HTMLElement, step: string): Promise<void> {
  await vi.waitFor(() => {
    flushSync();
    expect(stepHeading(target).textContent).toBe(`${I}.import.steps.${step}`);
    expect(document.activeElement).toBe(stepHeading(target));
  });
}

/** Pick a file, press Check file and wait for the preview. */
async function preview(target: HTMLElement, file: File): Promise<void> {
  pick(target, file);
  byTestId(target, 'admin-import-check')!.click();
  await reachStep(target, 'preview');
}

function fileOf(edit: (doc: EditableDocument) => void = () => undefined): File {
  return jsonFile(editedDocument(importFixture().exported, edit));
}

function commitButton(target: HTMLElement): HTMLButtonElement {
  return byTestId<HTMLButtonElement>(target, 'admin-import-commit')!;
}

describe('ImportDialog: choosing a file', () => {
  it('opens on the first step, wide, with the file field focused', async () => {
    const { target } = await open(UNANSWERED);
    const dialog = dialogOf(target);
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('h2')?.textContent).toBe(`${I}.import.title`);
    expect(dialog.querySelector('.modal-box')?.classList).toContain('sm:max-w-5xl');
    expect(stepHeading(target).textContent).toBe(`${I}.import.steps.choose`);
    expect(dialog.textContent).toContain(`${I}.import.intro`);
    const input = byTestId<HTMLInputElement>(target, 'admin-import-file')!;
    expect(input.type).toBe('file');
    expect(input.accept).toBe(
      '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.csv,text/csv,.json,application/json'
    );
    expect(input.required).toBe(true);
    expect(dialog.textContent).toContain(`${I}.import.file.hint${JSON.stringify({ maxMb: 5, maxRows: 5000 })}`);
    expect(byTestId(target, 'admin-import-check')?.textContent).toContain(`${I}.import.check`);
  });

  it('asks for a file when Check file is pressed without one, focusing the field', async () => {
    const { target, post } = await open(UNANSWERED);
    byTestId<HTMLButtonElement>(target, 'admin-import-check')!.focus();
    byTestId(target, 'admin-import-check')!.click();
    const input = byTestId<HTMLInputElement>(target, 'admin-import-file')!;
    await vi.waitFor(() => {
      flushSync();
      expect(input.getAttribute('aria-invalid')).toBe('true');
    });
    expect(dialogOf(target).textContent).toContain(`${I}.file.missing`);
    await vi.waitFor(() => expect(document.activeElement).toBe(input));
    expect(post).not.toHaveBeenCalled();
    await expectNoAxeViolations(target);
  });

  it('shows a refused file as the field error', async () => {
    const { target, post } = await open(UNANSWERED);
    pick(target, new File(['x'], 'notes.txt', { type: 'text/plain' }));
    byTestId(target, 'admin-import-check')!.click();
    await vi.waitFor(() => {
      flushSync();
      expect(dialogOf(target).textContent).toContain(`${I}.file.wrongType`);
    });
    expect(post).not.toHaveBeenCalled();
  });
});

describe('ImportDialog: the server check', () => {
  it('shows the checking step while the check runs, holding the dialog', async () => {
    const fixture = importFixture();
    const check: { resolve?: (reply: Reply) => void } = {};
    const { target } = await open(
      () =>
        new Promise<Reply>((resolve) => {
          check.resolve = resolve;
        })
    );
    pick(target, fileOf(shortenFirst));
    const checkButton = byTestId<HTMLButtonElement>(target, 'admin-import-check')!;
    checkButton.focus();
    checkButton.click();
    const banner = byTestId(target, 'admin-import-checking')!;
    await vi.waitFor(() => {
      flushSync();
      expect(banner.textContent).toContain('adminApp.collections.transfer.checking');
    });
    expect(byTestId(target, 'admin-import-checking')).toBe(banner);
    expect(stepHeading(target).textContent).toBe(`${I}.import.steps.checking`);
    expect(byTestId(target, 'admin-import-check')).toBe(checkButton);
    expect(byTestId<HTMLButtonElement>(target, 'admin-import-cancel')!.disabled).toBe(true);
    pressEscape();
    expect(dialogOf(target).open).toBe(true);
    await expectNoAxeViolations(target);
    check.resolve?.(checkedReply(fixture));
    await reachStep(target, 'preview');
  });

  it('renders the checking status, empty, before Check file is pressed', async () => {
    const { target } = await open(UNANSWERED);
    const status = byTestId(target, 'admin-import-checking')!;
    expect(status.getAttribute('role')).toBe('status');
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.textContent?.trim()).toBe('');
  });

  it('says a failed check failed, and Check file checks again', async () => {
    const fixture = importFixture();
    const { target, post } = await open(UNANSWERED, checkedReply(fixture));
    pick(target, fileOf(shortenFirst));
    byTestId(target, 'admin-import-check')!.click();
    await vi.waitFor(() => {
      flushSync();
      expect(byTestId(target, 'admin-import-check-refused')?.textContent).toContain(
        'adminApp.collections.transfer.checkFailed'
      );
    });
    expect(byTestId(target, 'admin-import-check-refused')!.getAttribute('role')).toBe('alert');
    expect(byTestId(target, 'admin-import-checking')!.textContent?.trim()).toBe('');
    expect(dialogOf(target).querySelectorAll('[data-testid="admin-import-check"]')).toHaveLength(1);
    await expectNoAxeViolations(target);
    byTestId(target, 'admin-import-check')!.click();
    await reachStep(target, 'preview');
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1]).toEqual(post.mock.calls[0]);
  });

  it.each([
    [
      'rows the format cannot carry',
      failureReply(422, { type: 'refusedRows', items: [{ kind: 'question', id: 'q', code: 'missing_external_id' }] }),
      `${I}.export.refusedRows`
    ],
    ['a missing permission', failureReply(403, { type: 'error' }), 'adminApp.collections.transfer.refusedForbidden']
  ])('explains a check refused for %s and offers no retry', async (_why, reply, text) => {
    const { target } = await open(reply);
    pick(target, fileOf(shortenFirst));
    byTestId(target, 'admin-import-check')!.click();
    await vi.waitFor(() => {
      flushSync();
      expect(byTestId(target, 'admin-import-check-refused')?.textContent).toContain(text);
    });
    expect(byTestId(target, 'admin-import-check')).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(stepHeading(target)));
    await expectNoAxeViolations(target);
  });
});

describe('ImportDialog: the preview', () => {
  it('previews errors with Import changes disabled and its reason', async () => {
    const fixture = importFixture();
    const { target } = await open(checkedReply(fixture));
    await preview(
      target,
      fileOf((doc) => {
        unknownElection(doc);
        doc.questions = doc.questions.slice(0, 1);
        doc.question_categories = [];
      })
    );
    expect(byTestId(target, 'admin-import-section-errors')).not.toBeNull();
    const commit = commitButton(target);
    expect(commit.getAttribute('aria-disabled')).toBe('true');
    const reason = dialogOf(target).querySelector<HTMLElement>('[id$="-commit-reason"]')!;
    expect(reason.textContent).toBe(`${I}.commit.reasonErrors${JSON.stringify({ count: 1 })}`);
    expect(commit.getAttribute('aria-describedby')).toContain(reason.id);
    const actions = dialogOf(target).querySelector('.modal-action')!;
    expect(actions.contains(reason)).toBe(true);
    expect(byTestId(target, 'admin-dialog-body')!.contains(reason)).toBe(false);
    expect(reason.compareDocumentPosition(commit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(byTestId(target, 'admin-dialog-body')!.contains(byTestId(target, 'admin-import-preview'))).toBe(true);
    await expectNoAxeViolations(target);
  });

  it('previews every section with the confirmation', async () => {
    const fixture = importFixture();
    const { target } = await open(checkedReply(fixture, ANSWERED));
    await preview(
      target,
      fileOf((doc) => {
        unknownElection(doc);
        relabelAnswered(doc);
        addQuestion(doc);
      })
    );
    for (const key of ['errors', 'confirm', 'create', 'unchanged'])
      expect(byTestId(target, `admin-import-section-${key}`), key).not.toBeNull();
    expect(byTestId(target, 'admin-import-confirm')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('enables Import changes once the confirmation is ticked, and saves in one request', async () => {
    const fixture = importFixture();
    const { target, post, onImported } = await open(
      checkedReply(fixture, ANSWERED),
      importedReply({ created: 1, updated: 2 })
    );
    await preview(
      target,
      fileOf((doc) => {
        relabelAnswered(doc);
        addQuestion(doc);
      })
    );
    const reason = dialogOf(target).querySelector('[id$="-commit-reason"]')!;
    expect(reason.textContent).toBe(`${I}.commit.reasonConfirm`);
    const confirm = byTestId<HTMLInputElement>(target, 'admin-import-confirm')!;
    expect(confirm.checked).toBe(false);
    await expectNoAxeViolations(target);
    confirm.click();
    flushSync();
    expect(commitButton(target).getAttribute('aria-disabled')).toBeNull();
    expect(dialogOf(target).querySelector('[id$="-commit-reason"]')).toBeNull();
    commitButton(target).click();
    await reachStep(target, 'done');
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][0]).toBe('commitImport');
    expect(post.mock.calls[1][1]).toMatchObject({ confirmed: [ANSWERED_QUESTION] });
    expect(onImported).toHaveBeenCalledWith({ created: 1, updated: 2, autoCategories: 0, drafts: 1 });
    expect(track.mock.calls).toEqual([['adminQuestions_imported', { created: 1, updated: 2 }]]);
    expect(byTestId(target, 'admin-import-result')!.textContent).toContain(
      `${I}.result.drafts${JSON.stringify({ count: 1 })}`
    );
  });

  it('says there is nothing to import for an unchanged file', async () => {
    const fixture = importFixture();
    const { target } = await open(checkedReply(fixture));
    await preview(target, fileOf());
    expect(byTestId(target, 'admin-import-no-changes')).not.toBeNull();
    expect(commitButton(target).getAttribute('aria-disabled')).toBe('true');
    expect(dialogOf(target).querySelector('[id$="-commit-reason"]')?.textContent).toBe(
      'adminApp.collections.transfer.reasonNothing'
    );
    await expectNoAxeViolations(target);
  });

  it('offers Import changes, Choose another file and Cancel in the preview step', async () => {
    const fixture = importFixture();
    const { target } = await open(checkedReply(fixture));
    await preview(target, fileOf(shortenFirst));
    const actions = dialogOf(target).querySelector('.modal-action')!;
    expect([...actions.querySelectorAll('button')].map((button) => button.dataset.testid)).toEqual([
      'admin-import-commit',
      'admin-import-choose-another',
      'admin-import-cancel'
    ]);
    const unchangedToggle = byTestId(target, 'admin-import-section-unchanged')!.querySelector('button');
    expect(
      [...byTestId(target, 'admin-dialog-body')!.querySelectorAll('button')].filter(
        (button) => button !== unchangedToggle
      )
    ).toEqual([]);
  });

  it('goes back from a preview with errors to the first step on Choose another file', async () => {
    const fixture = importFixture();
    const { target, post } = await open(checkedReply(fixture));
    pick(target, jsonFile({ ...importFixture().exported, questions: [{ external_id: '' }] }));
    byTestId(target, 'admin-import-check')!.click();
    await reachStep(target, 'preview');
    expect(byTestId(target, 'admin-import-section-errors')).not.toBeNull();
    expect(post).not.toHaveBeenCalled();
    byTestId(target, 'admin-import-choose-another')!.click();
    flushSync();
    expect(stepHeading(target).textContent).toBe(`${I}.import.steps.choose`);
    await vi.waitFor(() => expect(document.activeElement).toBe(byTestId(target, 'admin-import-file')));
    byTestId(target, 'admin-import-check')!.click();
    await vi.waitFor(() => {
      flushSync();
      expect(dialogOf(target).textContent).toContain(`${I}.file.missing`);
    });
  });

  it('posts nothing more when the dialog is closed before the commit', async () => {
    const fixture = importFixture();
    const { target, post, opener } = await open(checkedReply(fixture));
    await preview(target, fileOf(shortenFirst));
    byTestId(target, 'admin-import-cancel')!.click();
    flushSync();
    expect(dialogOf(target).open).toBe(false);
    await settle();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0]).toBe('checkImport');
    expect(document.activeElement).toBe(opener);
  });
});

describe('ImportDialog: the commit', () => {
  it('shows the stale banner, keeps focus on Import changes, and rebuilds on Check the file again', async () => {
    const fixture = importFixture();
    const { target, post } = await open(
      checkedReply(fixture),
      failureReply(409, { type: 'stale', count: 2 }),
      checkedReply(fixture)
    );
    await preview(target, fileOf(shortenFirst));
    const commit = commitButton(target);
    commit.focus();
    commit.click();
    await vi.waitFor(() => {
      flushSync();
      expect(byTestId(target, 'admin-import-stale')).not.toBeNull();
    });
    const stale = byTestId(target, 'admin-import-stale')!;
    expect(stale.getAttribute('role')).toBe('alert');
    expect(stale.textContent).toContain(`adminApp.collections.transfer.stale${JSON.stringify({ count: 2 })}`);
    expect(document.activeElement).toBe(commitButton(target));
    await expectNoAxeViolations(target);
    byTestId(target, 'admin-import-recheck')!.click();
    await reachStep(target, 'preview');
    expect(byTestId(target, 'admin-import-stale')).toBeNull();
    expect(post).toHaveBeenCalledTimes(3);
    expect(post.mock.calls[2][0]).toBe('checkImport');
  });

  it('maps a refusal to its banner, with Check the file again except when forbidden', async () => {
    const fixture = importFixture();
    const answers = await open(checkedReply(fixture), failureReply(422, { type: 'refusedAnswers' }));
    await preview(answers.target, fileOf(shortenFirst));
    commitButton(answers.target).click();
    await vi.waitFor(() => {
      flushSync();
      expect(byTestId(answers.target, 'admin-import-refused')).not.toBeNull();
    });
    const refused = byTestId(answers.target, 'admin-import-refused')!;
    expect(refused.getAttribute('role')).toBe('alert');
    expect(refused.textContent).toContain(`${I}.commit.refusedAnswers`);
    expect(byTestId(answers.target, 'admin-import-recheck')).not.toBeNull();

    const forbidden = await open(checkedReply(fixture), failureReply(403, { type: 'error' }));
    await preview(forbidden.target, fileOf(shortenFirst));
    commitButton(forbidden.target).click();
    await vi.waitFor(() => {
      flushSync();
      expect(byTestId(forbidden.target, 'admin-import-refused')?.textContent).toContain(
        'adminApp.collections.transfer.refusedForbidden'
      );
    });
    expect(byTestId(forbidden.target, 'admin-import-recheck')).toBeNull();
  });

  it('shows the result step with its counts and a single Close', async () => {
    const fixture = importFixture();
    const { target, opener } = await open(checkedReply(fixture), importedReply({ created: 0, updated: 1 }));
    await preview(target, fileOf(shortenFirst));
    commitButton(target).click();
    await reachStep(target, 'done');
    const result = byTestId(target, 'admin-import-result')!;
    expect(result.getAttribute('aria-live')).toBe('polite');
    expect(result.textContent).toContain(`${I}.result.done`);
    const lines = [...result.querySelectorAll('li')].map((line) => line.textContent);
    expect(lines).toEqual([`${I}.result.updated${JSON.stringify({ count: 1 })}`]);
    expect(byTestId(target, 'admin-import-commit')).toBeNull();
    expect(byTestId(target, 'admin-import-cancel')).toBeNull();
    await expectNoAxeViolations(target);
    byTestId(target, 'admin-import-close')!.click();
    flushSync();
    expect(dialogOf(target).open).toBe(false);
    expect(document.activeElement).toBe(opener);
  });
});
