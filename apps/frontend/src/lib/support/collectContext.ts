/**
 * The closed context of a support request: what the page knows about where and in what state the form was opened, reduced to the vocabulary `public.file_support_ticket` admits.
 *
 * It is built from the values a caller hands over, never from the page's address, so no query, fragment or token can reach it. Each value passes its rule of `SupportTicketContextSchema` or is left out, and the client error reports are the reporter's own, already scrubbed, without its `forward` flag. The result always fits the database's cap with a margin: the oldest reports are dropped while it is over, and no other key is dropped for size.
 */
import {
  SUPPORT_CONTEXT_MAX_BYTES,
  SUPPORT_CONTEXT_MAX_ITEMS,
  supportContextBytes,
  SupportTicketContextSchema
} from '@openvaa/app-shared';
import { safeBuild, safeRouteId } from '#lib/clientErrors/scrub.ts';
import type { SupportClientError, SupportTicketContext, SupportTicketFailure } from '@openvaa/app-shared';
import type { WireReport } from '#lib/clientErrors/clientErrorReport.ts';

/** What the opener of the form says about the failure the user asks about. */
export interface SupportContextInput {
  /** The status of the error page the form was opened on. */
  errorStatus?: number;
  /** The failing screen the form was opened from. */
  failure?: SupportTicketFailure;
}

/** What the page knows, handed over by the form. */
export interface SupportContextSources {
  appType: SupportTicketContext['app'];
  routeId: string | null;
  locale: string | undefined;
  build: string;
  appVersion: string | undefined;
  viewport: { width: number; height: number } | undefined;
  now: Date;
  electionIds: Array<string>;
  constituencyIds: Array<string>;
  signedIn: boolean | undefined;
  hasPassword: boolean | undefined;
  clientErrors: ReadonlyArray<WireReport>;
}

/**
 * Build the closed context of the current page.
 * @param input - What the opener says about the failure.
 * @param sources - What the page knows.
 * @returns A context every value of which passes `SupportTicketContextSchema`, within {@link SUPPORT_CONTEXT_MAX_BYTES} less {@link SUPPORT_CONTEXT_MARGIN_BYTES}.
 */
export function collectSupportContext(
  input: SupportContextInput,
  sources: SupportContextSources
): SupportTicketContext {
  const context: SupportTicketContext = {};
  const viewport = sources.viewport
    ? `${Math.round(sources.viewport.width)}x${Math.round(sources.viewport.height)}`
    : undefined;
  keep(context, 'app', sources.appType);
  keep(context, 'route_id', safeRouteId(sources.routeId) ?? undefined);
  keep(context, 'locale', sources.locale);
  keep(context, 'build', safeBuild(sources.build) ?? undefined);
  keep(context, 'app_version', sources.appVersion);
  keep(context, 'viewport', viewport);
  keep(context, 'client_time', sources.now.toISOString());
  keep(context, 'election_ids', ids(sources.electionIds));
  keep(context, 'constituency_ids', ids(sources.constituencyIds));
  keep(context, 'error_status', input.errorStatus);
  keep(context, 'failure', input.failure);
  keep(context, 'signed_in', sources.signedIn);
  keep(context, 'has_password', sources.hasPassword);
  const reports = sources.clientErrors.slice(-SUPPORT_CONTEXT_MAX_ITEMS).map(clientError).filter(isDefined);
  while (
    reports.length &&
    supportContextBytes({ ...context, client_errors: reports }) >
      SUPPORT_CONTEXT_MAX_BYTES - SUPPORT_CONTEXT_MARGIN_BYTES
  )
    reports.shift();
  if (reports.length) context.client_errors = reports;
  return context;
}

/** The margin kept under the database's cap, so that a rounding of the two measures never refuses a context. */
export const SUPPORT_CONTEXT_MARGIN_BYTES = 64;

/**
 * Set a key of the context when its value passes the key's rule.
 * @param context - The context to set it in.
 * @param key - The key.
 * @param value - The value, left out when `undefined` or failing its rule.
 */
function keep<TKey extends keyof SupportTicketContext>(context: SupportTicketContext, key: TKey, value: unknown): void {
  if (value === undefined) return;
  const parsed = SHAPE[key].safeParse(value);
  if (parsed.success && parsed.data !== undefined) context[key] = parsed.data as SupportTicketContext[TKey];
}

const SHAPE = SupportTicketContextSchema.shape;

/**
 * The uuids of a list, at most {@link SUPPORT_CONTEXT_MAX_ITEMS}; an entry that is not one is dropped.
 * @param values - The ids.
 */
function ids(values: Array<string>): Array<string> | undefined {
  const kept = values
    .filter((value) => SHAPE.election_ids.safeParse([value]).success)
    .slice(0, SUPPORT_CONTEXT_MAX_ITEMS);
  return kept.length ? kept : undefined;
}

/**
 * A reporter's report as a context may hold it: without its `forward` flag, or `undefined` when it does not pass the rule.
 * @param report - The report as it was sent.
 */
function clientError(report: WireReport): SupportClientError | undefined {
  const { forward: _forward, ...rest } = report;
  const parsed = SHAPE.client_errors.safeParse([rest]);
  return parsed.success ? parsed.data?.[0] : undefined;
}

/**
 * Whether a value is defined.
 * @param value - Any value.
 */
function isDefined<TValue>(value: TValue | undefined): value is TValue {
  return value !== undefined;
}
