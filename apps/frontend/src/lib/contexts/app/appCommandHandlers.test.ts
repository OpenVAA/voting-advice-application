import { beforeEach, expect, it, vi } from 'vitest';
import { createAppCommands } from './appCommandHandlers';

const { postFeedback, fileTicket } = vi.hoisted(() => ({ postFeedback: vi.fn(), fileTicket: vi.fn() }));
vi.mock('#lib/api/feedbackWriter.ts', () => ({ createFeedbackWriter: () => ({ postFeedback }) }));
vi.mock('#lib/api/supportWriter.ts', () => ({ createSupportWriter: () => ({ fileTicket }) }));
vi.mock('../utils/pageProject', () => ({ requirePageProjectId: () => 'project' }));

const TICKET = {
  projectId: '00000000-0000-0000-0000-000000000001',
  clientToken: 'token',
  category: 'other',
  message: 'Help',
  context: {},
  trap: '',
  fillMs: 5000,
  timeoutMs: 1000
} as never;

beforeEach(() => vi.resetAllMocks());

it('sends feedback that says something', async () => {
  postFeedback.mockResolvedValue({ type: 'success' });
  const { sendFeedback } = createAppCommands();
  expect(await sendFeedback({ rating: 4 })).toMatchObject({ type: 'success' });
  expect(postFeedback).toHaveBeenCalledExactlyOnceWith({ rating: 4 });
  expect(await sendFeedback({})).toMatchObject({ type: 'failure', status: 400 });
  expect(postFeedback).toHaveBeenCalledOnce();
});

it('says when the feedback was not stored', async () => {
  postFeedback.mockResolvedValue({ type: 'failure' });
  expect(await createAppCommands().sendFeedback({ description: 'Good' })).toMatchObject({
    type: 'failure',
    data: { type: 'notSent' }
  });
});

it('files a support ticket, and answers the outcome of one not filed', async () => {
  const { fileSupportTicket } = createAppCommands();
  fileTicket.mockResolvedValue({ type: 'filed', id: 't' });
  expect(await fileSupportTicket(TICKET)).toMatchObject({ type: 'success', data: { type: 'filed' } });
  fileTicket.mockResolvedValue({ type: 'failure' });
  expect(await fileSupportTicket(TICKET)).toMatchObject({ type: 'failure', data: { type: 'failure' } });
});
