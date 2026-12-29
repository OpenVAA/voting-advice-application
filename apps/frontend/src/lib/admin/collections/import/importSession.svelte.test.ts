/**
 * `createImportSession`: the import dialog's steps without the DOM — a refused file stays on the first step, a file with parse errors is previewed at once with the server check pending, a clean file is checked by the server and planned over its snapshot, a failed check can be run again, the reason the commit is disabled in its order, the confirmation reset on every rebuild, and the commit's one request with each reply's outcome.
 */

import { describe, expect, it, vi } from 'vitest';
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
  storedRowsOf,
  unknownElection,
  unknownType
} from '#lib/admin/questions/import/fixtures/importFiles.ts';
import { QUESTION_TRANSFER } from '#lib/admin/questions/import/questionTransfer.ts';
import { fakeAdminCommands, UNANSWERED } from '#lib/testing/fakeCommands.testUtils.ts';
import { createImportSession, MAX_PAYLOAD_BYTES } from './importSession.svelte';
import type { CommandResult } from '#lib/commands/index.ts';
import type { FakeCommandRun } from '#lib/testing/fakeCommands.testUtils.ts';

type Reply = CommandResult;

/** Commands answering each call with the next reply, the last one repeated. */
function fakePost(...replies: Array<Reply>) {
  let index = 0;
  return vi.fn<FakeCommandRun>(async () => replies[Math.min(index++, replies.length - 1)]);
}

function session(post: ReturnType<typeof fakePost>, onImported = vi.fn()) {
  return createImportSession({
    description: QUESTION_TRANSFER,
    commands: fakeAdminCommands(post),
    locales: IMPORT_LOCALES,
    defaultLocale: 'en',
    onImported
  });
}

function payloadOf(post: ReturnType<typeof fakePost>, call: number): Record<string, unknown> {
  return post.mock.calls[call][1] as Record<string, unknown>;
}

const ANSWERED = { [ANSWERED_QUESTION]: { candidates: 3, organizations: 1 } };

describe('createImportSession: choosing a file', () => {
  it('starts on the first step with nothing read', () => {
    const s = session(fakePost(UNANSWERED));
    expect(s.step).toBe('choose');
    expect(s.fileError).toBeNull();
    expect(s.plan).toBeNull();
    expect(s.pending).toBe(false);
  });

  it('keeps a refused file on the first step with its key, posting nothing', async () => {
    const post = fakePost(UNANSWERED);
    const s = session(post);
    await s.choose(undefined);
    expect(s.step).toBe('choose');
    expect(s.fileError).toEqual({ type: 'refused', key: 'adminApp.import.file.missing' });
    await s.choose(new File(['x'], 'notes.txt', { type: 'text/plain' }));
    expect(s.fileError).toEqual({ type: 'refused', key: 'adminApp.import.file.wrongType' });
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps a file that cannot be read item by item on the first step with its issues', async () => {
    const post = fakePost(UNANSWERED);
    const s = session(post);
    await s.choose(jsonFile({ format: 'something else' }));
    expect(s.step).toBe('choose');
    expect(s.fileError).toMatchObject({ type: 'fileIssues', issues: [{ code: 'unsupported_format' }] });
    expect(post).not.toHaveBeenCalled();
  });

  it('refuses a file whose check would be larger than the server takes', async () => {
    const fixture = importFixture();
    const post = fakePost(checkedReply(fixture));
    const description = {
      ...QUESTION_TRANSFER,
      limits: { maxBytes: 2 * MAX_PAYLOAD_BYTES, maxRows: 5000 }
    };
    const s = createImportSession({
      description,
      commands: fakeAdminCommands(post),
      locales: IMPORT_LOCALES,
      defaultLocale: 'en'
    });
    await s.choose(
      jsonFile(
        editedDocument(fixture.exported, (doc) => {
          doc.questions[0].info = { en: 'x'.repeat(MAX_PAYLOAD_BYTES) };
        })
      )
    );
    expect(s.step).toBe('choose');
    expect(s.fileError).toEqual({ type: 'refused', key: 'adminApp.import.file.tooLargeToSend' });
    expect(post).not.toHaveBeenCalled();
  });

  it('previews parse errors at once, with the server check pending and no check posted', async () => {
    const fixture = importFixture();
    const post = fakePost(checkedReply(fixture));
    const s = session(post);
    await s.choose(jsonFile(editedDocument(fixture.exported, unknownType)));
    expect(post).not.toHaveBeenCalled();
    expect(s.step).toBe('preview');
    expect(s.serverCheckPending).toBe(true);
    expect(s.read?.fileName).toBe('questions.json');
    expect(s.plan?.summary.errors).toBe(1);
    const [row] = s.plan!.rows;
    expect(row).toMatchObject({ kind: 'question', outcome: 'error', source: { position: 1 } });
    expect(row.issues.map(({ code }) => code)).toContain('invalid_value');
    expect(s.plan?.commit).toBeNull();
    expect(s.commitReason).toEqual({ kind: 'errors', count: 1 });
  });

  it('checks a clean file with the server at once and plans over its snapshot', async () => {
    const fixture = importFixture();
    const check: { resolve?: (reply: Reply) => void } = {};
    const post = vi.fn<FakeCommandRun>(
      () =>
        new Promise((resolve) => {
          check.resolve = resolve;
        })
    );
    const s = session(post as unknown as ReturnType<typeof fakePost>);
    const chosen = s.choose(jsonFile(editedDocument(fixture.exported, shortenFirst)));
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(s.step).toBe('checking');
    expect(s.pending).toBe(true);
    expect(s.commitReason).toEqual({ kind: 'checking' });
    expect(post.mock.calls[0][0]).toBe('checkImport');
    const payload = post.mock.calls[0][1] as { patch: { questions: Array<unknown> } };
    expect(payload).toEqual({ transfer: 'questions', patch: expect.anything() });
    expect(payload.patch.questions).toHaveLength(fixture.exported.questions.length);
    check.resolve?.(checkedReply(fixture));
    await chosen;
    expect(s.step).toBe('preview');
    expect(s.pending).toBe(false);
    expect(s.serverCheckPending).toBe(false);
    expect(s.checked).toEqual({ stored: storedRowsOf(fixture) });
    expect(s.plan?.summary).toMatchObject({ update: 1, errors: 0 });
    expect(
      s.plan?.rows.find(({ externalId }) => externalId === fixture.exported.questions[0].external_id)?.outcome
    ).toBe('update');
    expect(s.commitReason).toBeNull();
  });

  it('stays on the checking step when the check fails, and checks the same file again when it is chosen again', async () => {
    const fixture = importFixture();
    const post = fakePost(UNANSWERED, checkedReply(fixture));
    const s = session(post);
    const file = jsonFile(editedDocument(fixture.exported, shortenFirst));
    await s.choose(file);
    expect(s.step).toBe('checking');
    expect(s.checkRefusal).toEqual({ kind: 'failed' });
    expect(s.pending).toBe(false);
    await s.choose(file);
    expect(s.checkRefusal).toBeNull();
    expect(s.step).toBe('preview');
    expect(post).toHaveBeenCalledTimes(2);
    expect(payloadOf(post, 1)).toEqual(payloadOf(post, 0));
  });

  it.each([
    [failureReply(500, { type: 'failed' }), { kind: 'failed' }],
    [failureReply(400, { type: 'invalid' }), { kind: 'failed' }],
    [failureReply(403, { type: 'error' }), { kind: 'forbidden' }],
    [
      failureReply(422, { type: 'refusedRows', items: [{ kind: 'question', id: 'q', code: 'missing_external_id' }] }),
      { kind: 'refusedRows', items: [{ kind: 'question', id: 'q', code: 'missing_external_id' }] }
    ]
  ] as Array<[Reply, unknown]>)('names why a check answered no snapshot (%#)', async (reply, refusal) => {
    const fixture = importFixture();
    const s = session(fakePost(reply));
    await s.choose(jsonFile(editedDocument(fixture.exported, shortenFirst)));
    expect(s.step).toBe('checking');
    expect(s.checkRefusal).toEqual(refusal);
  });
});

describe('createImportSession: the commit reason', () => {
  it('names the errors the server plan finds', async () => {
    const fixture = importFixture();
    const s = session(fakePost(checkedReply(fixture)));
    await s.choose(jsonFile(editedDocument(fixture.exported, unknownElection)));
    expect(s.step).toBe('preview');
    expect(s.serverCheckPending).toBe(false);
    expect(s.commitReason).toEqual({ kind: 'errors', count: 1 });
  });

  it('says there is nothing to import for an unchanged file', async () => {
    const fixture = importFixture();
    const s = session(fakePost(checkedReply(fixture)));
    await s.choose(jsonFile(fixture.exported));
    expect(s.plan?.summary).toMatchObject({ create: 0, update: 0, errors: 0 });
    expect(s.commitReason).toEqual({ kind: 'nothing' });
  });

  it('asks for the confirmation until it is ticked, and resets it on every rebuild', async () => {
    const fixture = importFixture();
    const post = fakePost(checkedReply(fixture, ANSWERED));
    const s = session(post);
    const file = jsonFile(editedDocument(fixture.exported, relabelAnswered));
    await s.choose(file);
    expect(s.plan?.confirmSet).toEqual([ANSWERED_QUESTION]);
    expect(s.confirmed).toBe(false);
    expect(s.commitReason).toEqual({ kind: 'confirm' });
    s.setConfirmed(true);
    expect(s.commitReason).toBeNull();
    await s.recheck();
    expect(s.step).toBe('preview');
    expect(s.confirmed).toBe(false);
    expect(s.commitReason).toEqual({ kind: 'confirm' });
    s.setConfirmed(true);
    await s.choose(file);
    expect(s.confirmed).toBe(false);
  });
});

describe('createImportSession: the commit', () => {
  it('posts the patch, the versions and the confirmed set once, then shows the result', async () => {
    const fixture = importFixture();
    const onImported = vi.fn();
    const post = fakePost(checkedReply(fixture, ANSWERED), importedReply({ updated: 1 }));
    const s = session(post, onImported);
    await s.choose(jsonFile(editedDocument(fixture.exported, relabelAnswered)));
    s.setConfirmed(true);
    const plan = s.plan!;
    await s.commit();
    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][0]).toBe('commitImport');
    expect(payloadOf(post, 1)).toEqual({
      transfer: 'questions',
      patch: payloadOf(post, 0).patch,
      versions: plan.commit!.versions,
      confirmed: [ANSWERED_QUESTION]
    });
    expect(s.step).toBe('result');
    expect(s.result).toEqual({ created: 0, updated: 1, autoCategories: 0, drafts: 0 });
    expect(onImported).toHaveBeenCalledWith(s.result);
  });

  it('posts nothing while a reason disables the commit', async () => {
    const fixture = importFixture();
    const post = fakePost(checkedReply(fixture, ANSWERED));
    const s = session(post);
    await s.choose(jsonFile(editedDocument(fixture.exported, relabelAnswered)));
    await s.commit();
    expect(post).toHaveBeenCalledTimes(1);
    expect(s.step).toBe('preview');
  });

  it('shows the stale banner with its count, and rebuilds from the same file on recheck', async () => {
    const fixture = importFixture();
    const post = fakePost(checkedReply(fixture), failureReply(409, { type: 'stale', count: 2 }), checkedReply(fixture));
    const s = session(post);
    await s.choose(jsonFile(editedDocument(fixture.exported, addQuestion)));
    expect(s.plan?.summary.create).toBe(1);
    await s.commit();
    expect(s.step).toBe('preview');
    expect(s.banner).toEqual({ kind: 'stale', count: 2 });
    await s.recheck();
    expect(post).toHaveBeenCalledTimes(3);
    expect(post.mock.calls[2][0]).toBe('checkImport');
    expect(payloadOf(post, 2)).toEqual(payloadOf(post, 0));
    expect(s.banner).toBeNull();
    expect(s.step).toBe('preview');
  });

  it.each([
    [failureReply(422, { type: 'refusedAnswers' }), 'refusedAnswers'],
    [failureReply(422, { type: 'refusedInvalid' }), 'refusedInvalid'],
    [failureReply(422, { type: 'invalid', rows: 1 }), 'refusedInvalid'],
    [failureReply(403, { type: 'error' }), 'forbidden'],
    [failureReply(500, { type: 'failed' }), 'failed'],
    [UNANSWERED, 'failed']
  ] as Array<[Reply, string]>)('maps a refused commit to its banner (%#)', async (reply, kind) => {
    const fixture = importFixture();
    const onImported = vi.fn();
    const s = session(fakePost(checkedReply(fixture), reply), onImported);
    await s.choose(jsonFile(editedDocument(fixture.exported, shortenFirst)));
    await s.commit();
    expect(s.step).toBe('preview');
    expect(s.banner).toEqual({ kind });
    expect(s.pending).toBe(false);
    expect(onImported).not.toHaveBeenCalled();
  });

  it('returns to the first step on reset, from a check that answers late and from the preview', async () => {
    const fixture = importFixture();
    const check: { resolve?: (reply: Reply) => void } = {};
    const post = vi.fn<FakeCommandRun>(
      () =>
        new Promise((resolve) => {
          check.resolve = resolve;
        })
    );
    const s = session(post as unknown as ReturnType<typeof fakePost>);
    const chosen = s.choose(jsonFile(editedDocument(fixture.exported, shortenFirst)));
    await vi.waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    s.reset();
    check.resolve?.(checkedReply(fixture));
    await chosen;
    expect(s.step).toBe('choose');
    expect(s.plan).toBeNull();
    expect(s.pending).toBe(false);

    const again = session(fakePost(checkedReply(fixture)));
    await again.choose(jsonFile(editedDocument(fixture.exported, shortenFirst)));
    again.reset();
    expect(again.step).toBe('choose');
    expect(again.read).toBeNull();
    expect(again.plan).toBeNull();
  });
});
