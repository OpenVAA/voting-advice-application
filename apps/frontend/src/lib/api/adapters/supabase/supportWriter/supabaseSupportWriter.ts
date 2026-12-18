import { FileSupportTicketReplySchema, log, SUPPORT_USER_AGENT_MAX } from '@openvaa/app-shared';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { browser } from '$app/env';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { isRefusal } from '../utils/refusalCodes';
import type { SupportTicketCategory, SupportTicketContext } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { Json } from '@openvaa/supabase-types';
import type { z } from 'zod';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

/**
 * What filing a ticket resolves to: `filed` with the reference the reporter is shown; `throttled` when the caller or the project is past its limit (OV107); `closed` when the project takes no tickets (OV105); `invalid` for an argument or context the database refused (22023); `timeout` when the call was aborted at its deadline; `failure` otherwise.
 */
export type FileTicketOutcome =
  | { type: 'filed'; reference: string }
  | { type: 'throttled' }
  | { type: 'closed' }
  | { type: 'invalid' }
  | { type: 'timeout' }
  | { type: 'failure' };

/** One ticket as the support form files it. */
export interface FileTicketInput {
  /** The draft's own token: a retry of one draft files at most one ticket. */
  clientToken: string;
  category: SupportTicketCategory;
  message: string;
  /** The address the reporter typed for a reply; absent for none. */
  replyEmail?: string;
  /** The entity the ticket is about; the database keeps it only for its own editor. */
  entity?: { type: EntityType; id: string };
  context: SupportTicketContext;
  /** The value of the form's hidden trap field. */
  trap: string;
  /** The milliseconds since the form was shown. */
  fillMs: number;
  /** The milliseconds after which the call is aborted. */
  timeoutMs: number;
}

/** The event name of a filing that did not answer a reference. A constant, so a sink keys on it; the code goes in the attributes and nothing the reporter typed does. */
const FILE_FAILURE_MESSAGE = 'A support ticket was not filed.';

/**
 * The browser's writer of support tickets, for the project of the page it was built for.
 *
 * It calls `public.file_support_ticket`, the one writer of `public.support_tickets` an API role can reach, as whoever is signed in or as anon. It never throws: every outcome is a {@link FileTicketOutcome}, and nothing the reporter typed is logged.
 */
export class SupabaseSupportWriter extends supabaseAdapterMixin(UniversalAdapter) {
  /**
   * @param config - This request's own client, its `fetch` and the project it files in.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: SupabaseAdapterConfig) {
    super(config);
  }

  /**
   * File one ticket in the adapter's project. A context refused with 22023 that carried `client_errors` is sent once more without them, with the same client token: the refused call wrote nothing, so the token is still free.
   * @param input - The ticket.
   * @returns The outcome; never throws.
   */
  async fileTicket(input: FileTicketInput): Promise<FileTicketOutcome> {
    const outcome = await this.#file(input, input.context);
    if (outcome.type !== 'invalid' || input.context.client_errors === undefined) return outcome;
    const { client_errors: _dropped, ...withoutClientErrors } = input.context;
    return this.#file(input, withoutClientErrors);
  }

  /**
   * One call of `file_support_ticket`, aborted at the input's deadline.
   * @param input - The ticket.
   * @param context - The context sent.
   * @returns The outcome; never throws.
   */
  async #file(input: FileTicketInput, context: SupportTicketContext): Promise<FileTicketOutcome> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, input.timeoutMs);
    try {
      const { data, error } = await this.supabase
        .rpc('file_support_ticket', {
          p_project_id: this.projectId,
          p_client_token: input.clientToken,
          p_category: input.category,
          p_message: input.message,
          // reason: the generator types every argument non-null, and NULL is how the function is told there is no reply address.
          p_reply_email: (input.replyEmail ?? null) as string,
          // reason: as above, NULL being how the function is told the ticket names no entity.
          p_entity_type: (input.entity?.type ?? null) as EntityType,
          // reason: as above.
          p_entity_id: (input.entity?.id ?? null) as string,
          // reason: as above, NULL outside the browser.
          p_user_agent: userAgent() as string,
          p_context: context as Json,
          p_trap: input.trap,
          p_fill_ms: Math.round(input.fillMs)
        })
        .abortSignal(controller.signal);
      if (timedOut) return failed('timeout', 'timeout');
      if (error) {
        if (isRefusal(error, 'supportThrottled')) return failed('throttled', error.code);
        if (isRefusal(error, 'projectArchived')) return failed('closed', error.code);
        if (isRefusal(error, 'invalid')) return failed('invalid', error.code);
        return failed('failure', error.code);
      }
      const reply = FileSupportTicketReplySchema.safeParse(data);
      if (!reply.success) return replyFailure(reply.error);
      return { type: 'filed', reference: reply.data.reference };
    } catch {
      return timedOut ? failed('timeout', 'timeout') : failed('failure', 'transport');
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * Record a filing that answered no reference, by its outcome and code alone, and answer the outcome.
 * @param type - The outcome.
 * @param code - The SQLSTATE, or a word naming the failure.
 * @returns The outcome.
 */
function failed<TType extends Exclude<FileTicketOutcome['type'], 'filed'>>(
  type: TType,
  code: string | undefined
): { type: TType } {
  log.warn(FILE_FAILURE_MESSAGE, { outcome: type, code });
  return { type };
}

/**
 * Record a reply out of shape by the paths zod refused, never their values, and answer the failure.
 * @param error - The zod error.
 * @returns The failure.
 */
function replyFailure(error: z.ZodError): { type: 'failure' } {
  log.warn(FILE_FAILURE_MESSAGE, {
    outcome: 'failure',
    code: 'reply',
    paths: error.issues.map((issue) => issue.path.join('.'))
  });
  return { type: 'failure' };
}

/**
 * The browser's user agent, cut to the most characters the database stores, or NULL outside the browser.
 * @returns The user agent or null.
 */
function userAgent(): string | null {
  if (!browser) return null;
  const agent = typeof navigator === 'undefined' ? undefined : navigator.userAgent;
  if (!agent) return null;
  return Array.from(agent).slice(0, SUPPORT_USER_AGENT_MAX).join('');
}
