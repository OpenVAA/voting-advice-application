import { createFeedbackWriter } from '#lib/api/feedbackWriter.ts';
import { createSupportWriter } from '#lib/api/supportWriter.ts';
import { APP_COMMANDS } from '#lib/commands/app/index.ts';
import { createCommandCallers } from '#lib/commands/index.ts';
import { localTransport, refuse } from '#lib/flow/index.ts';
import { requirePageProjectId } from '../utils/pageProject';
import type { FeedbackData } from '#lib/api/base/feedbackWriter.type.ts';
import type { AppCommands } from '#lib/commands/app/index.ts';
import type { LocalCommandHandlers } from '#lib/flow/index.ts';

// The client is the tab's own; each writer exists for one submission.
const HANDLERS: LocalCommandHandlers<typeof APP_COMMANDS, undefined> = {
  sendFeedback: async (_, feedback) => {
    const writer = createFeedbackWriter({ fetch, browser: true, projectId: requirePageProjectId() });
    const { type } = await writer.postFeedback(feedback as FeedbackData);
    return type === 'success' ? {} : refuse({ type: 'notSent' }, 502);
  },
  fileSupportTicket: async (_, { projectId, ...ticket }) => {
    const outcome = await createSupportWriter({ fetch, browser: true, projectId }).fileTicket(ticket);
    return outcome.type === 'filed' ? outcome : refuse(outcome);
  }
};

/** The callers of the Commands every app has. */
export function createAppCommands(): AppCommands {
  return createCommandCallers<AppCommands>(localTransport(APP_COMMANDS, HANDLERS, () => undefined));
}
