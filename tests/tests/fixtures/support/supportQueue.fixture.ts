/**
 * @file supportQueue fixture.
 *
 * The support specs' access to the tickets they file and to the Admin App's Support page.
 *
 * Surface:
 *  - rpcAs(name, args, accessToken?)          — one PostgREST RPC with the publishable key, as the user whose token is given or as anon.
 *  - SupportTicketRow / ticketsByMarker(...)  — the suite project's tickets whose message carries a marker, read through the service role, which may only read the table.
 *  - ticketByReference(...)                   — one ticket by its reference.
 *  - deleteTicketsAs(...)                     — delete tickets through `admin_delete_support_tickets` as an admin of the project, the only way a ticket is deleted.
 *  - setContactOptIn(...)                     — `set_admin_contact_opt_in` as the admin themselves.
 *  - createSupportPage(page)                  — drive the Admin App's Support page.
 *
 * No helper here logs or throws an address, a token or a password. An error names the operation, the status and the database's error code.
 *
 * **Rigidity contract**: NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { buildRoute } from '../../utils/buildRoute';
import { fillMessage, messageOf } from '../../utils/messages';
import { supabasePublishableKey } from '../../utils/supabasePublishableKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { testIds } from '../../utils/testIds';
import type { Locator, Page } from '@playwright/test';
import type { SupabaseClient } from '@supabase/supabase-js';

/** The answer of a PostgREST call: its status and its JSON body, as received. */
export interface RpcAnswer {
  status: number;
  body: unknown;
}

/**
 * Call one RPC with the publishable key, as the user whose access token is given, or as anon without one.
 *
 * @param name - The function's name in the `public` schema.
 * @param args - Its named arguments.
 * @param accessToken - A user's access token. The token is a credential: it goes into no log, title or assertion.
 * @param headers - Further request headers, e.g. a `cf-connecting-ip` that gives a filing its own bucket.
 */
export async function rpcAs(
  name: string,
  args: Record<string, unknown>,
  accessToken?: string,
  headers: Record<string, string> = {}
): Promise<RpcAnswer> {
  const key = supabasePublishableKey();
  const response = await fetch(`${supabaseUrl()}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: `Bearer ${accessToken ?? key}`,
      ...headers
    },
    body: JSON.stringify(args)
  });
  const text = await response.text();
  let body: unknown = null;
  if (text !== '') body = JSON.parse(text);
  return { status: response.status, body };
}

/** The columns of a ticket the specs read. */
export interface SupportTicketRow {
  id: string;
  project_id: string;
  reference: string;
  status: string;
  category: string;
  message: string | null;
  reply_email: string | null;
  reply_verified: boolean;
  reporter_user_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  context: Record<string, unknown>;
  notify_state: string | null;
  notify_claimed_at: string | null;
  updated_at: string;
}

const TICKET_COLUMNS =
  'id, project_id, reference, status, category, message, reply_email, reply_verified, reporter_user_id, entity_type, entity_id, context, notify_state, notify_claimed_at, updated_at';

/**
 * The tickets of a project whose message holds a marker, oldest first, read through the service role.
 *
 * @param service - A service-role client.
 * @param projectId - The project.
 * @param marker - Text every message of the spec's tickets holds.
 */
export async function ticketsByMarker(
  service: SupabaseClient,
  projectId: string,
  marker: string
): Promise<Array<SupportTicketRow>> {
  const { data, error } = await service
    .from('support_tickets')
    .select(TICKET_COLUMNS)
    .eq('project_id', projectId)
    .like('message', `%${marker}%`)
    .order('created_at');
  if (error) throw new Error(`ticketsByMarker: ${error.code ?? 'unknown'}`);
  return (data ?? []) as Array<SupportTicketRow>;
}

/**
 * One ticket of a project by its reference, read through the service role.
 *
 * @param service - A service-role client.
 * @param projectId - The project.
 * @param reference - The eight-character reference the reporter was shown.
 */
export async function ticketByReference(
  service: SupabaseClient,
  projectId: string,
  reference: string
): Promise<SupportTicketRow> {
  const { data, error } = await service
    .from('support_tickets')
    .select(TICKET_COLUMNS)
    .eq('project_id', projectId)
    .eq('reference', reference);
  if (error) throw new Error(`ticketByReference: ${error.code ?? 'unknown'}`);
  expect(data ?? [], `one ticket holds the reference ${reference}`).toHaveLength(1);
  return (data as Array<SupportTicketRow>)[0];
}

/**
 * Delete tickets of a project through `admin_delete_support_tickets`, as an admin of the project, fifty at a time.
 *
 * @param accessToken - The admin's access token.
 * @param projectId - The project.
 * @param ids - The tickets' ids.
 * @returns How many were deleted.
 */
export async function deleteTicketsAs(
  accessToken: string,
  projectId: string,
  ids: ReadonlyArray<string>
): Promise<number> {
  let deleted = 0;
  for (let start = 0; start < ids.length; start += 50) {
    const answer = await rpcAs(
      'admin_delete_support_tickets',
      { p_project_id: projectId, p_ids: ids.slice(start, start + 50) },
      accessToken
    );
    if (answer.status !== 200) throw new Error(`deleteTicketsAs: status ${answer.status}`);
    deleted += answer.body as number;
  }
  return deleted;
}

/**
 * Opt an admin in to, or out of, the project's ticket notifications, as the admin themselves.
 *
 * @param accessToken - The admin's access token.
 * @param projectId - The project.
 * @param optIn - Whether to opt in.
 */
export async function setContactOptIn(accessToken: string, projectId: string, optIn: boolean): Promise<void> {
  const answer = await rpcAs('set_admin_contact_opt_in', { p_project_id: projectId, p_opt_in: optIn }, accessToken);
  if (answer.status !== 204 && answer.status !== 200) {
    throw new Error(`setContactOptIn(${optIn}): status ${answer.status}`);
  }
}

/**
 * Create a fixture for the Admin App's Support page. The admin is signed in by the caller.
 *
 * @param page - A page with an admin's session.
 */
export function createSupportPage(page: Page) {
  const ids = testIds.admin.support;

  /** The row of a ticket, found by its reference in the row-header cell. */
  function row(reference: string): Locator {
    return page.getByTestId(ids.row).filter({ has: page.getByRole('rowheader', { name: reference, exact: true }) });
  }

  return {
    row,

    /**
     * Open the page with a query, and wait for its total.
     * @param search - The query string, without `?`, or nothing.
     */
    async open(search = ''): Promise<void> {
      const address = buildRoute({ route: 'AdminAppSupport', locale: 'en' });
      await page.goto(search ? `${address}?${search}` : address, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId(ids.total)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /**
     * Search the queue through its form and wait until the address carries the search.
     * @param query - The text searched for.
     */
    async search(query: string): Promise<void> {
      await page.getByTestId(ids.search).fill(query);
      await page.getByTestId(ids.apply).click();
      await expect(page).toHaveURL((url) => url.searchParams.get('q') === query, { timeout: TIMEOUTS.slowPage });
    },

    /**
     * Assert the total the page shows.
     * @param total - The number of tickets that pass the filters.
     */
    async expectTotal(total: number): Promise<void> {
      await expect(page.getByTestId(ids.total)).toHaveText(
        fillMessage(messageOf('adminApp.support', 'total'), { total })
      );
    },

    /**
     * Open a ticket's details and answer its disclosure.
     * @param reference - The ticket's reference.
     */
    async openDetails(reference: string): Promise<Locator> {
      const details = row(reference).getByTestId(ids.details);
      // A closed disclosure shows only its summary, so a press on the disclosure lands on the summary.
      await details.click();
      await expect(details).toHaveAttribute('open', '');
      return details;
    },

    /**
     * Select a ticket's row with its checkbox.
     * @param reference - The ticket's reference.
     */
    async select(reference: string): Promise<void> {
      await page
        .getByRole('checkbox', {
          name: fillMessage(messageOf('adminApp.support', 'select.row'), { reference }),
          exact: true
        })
        .check();
    },

    /**
     * Press the bulk bar's Resolve and wait for the action's report.
     * @param count - How many tickets the report says were updated.
     */
    async resolveSelected(count: number): Promise<void> {
      await page.getByTestId(ids.bulkResolve).click();
      await expect(page.getByTestId(ids.status)).toContainText(
        fillMessage(messageOf('adminApp.support', 'result.done'), { count }),
        { timeout: TIMEOUTS.slowPage }
      );
    }
  };
}

export type SupportPageFixture = ReturnType<typeof createSupportPage>;
