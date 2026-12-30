/**
 * # The Admin App's start page: the load, the action that creates an account's first project and the one that checks its subdomain
 *
 * The page belongs to requests that name no project, as on the central host. Its reader administers an account, or the deployment, and reaches no project yet. The protected layout sends them here.
 */

import { log } from '@openvaa/app-shared';
import { error, fail, redirect } from '@sveltejs/kit';
import { createAccountAdminWriter, listCallerProjects } from '#lib/api/adminWriter.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { ADMIN_GRANTS } from '#lib/auth/index.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { administersAccounts } from '#lib/server/admin/administersAccounts.ts';
import { acceptedProjects } from '#lib/server/project/acceptedProjects.ts';
import type { AccountsPage } from '@openvaa/app-shared';
import type { RequestEvent } from '@sveltejs/kit';
import type { CreateProjectOutcome } from '#lib/api/adminWriter.ts';

/** Why a project was not created, as the page explains it. */
export type StartRefusal =
  | 'blank-name'
  | Exclude<
      CreateProjectOutcome['type'],
      'success' | 'failure' | 'invalid' | 'invalid-locales' | 'not-found' | 'no-tenant-zone'
    >;

/** An account the caller may create a project in now. */
export type StartAccount = { id: string; name: string };

/** Why the caller can create no project: there is no account, one with room is suspended, or none has room. */
export type StartBlock = 'no-account' | 'suspended' | 'no-room';

/**
 * Answer the accounts with room for a project, why there is none, and the zone subdomains lie under. A caller with no session is sent to the login page, and one who reaches a project, whose request names one or who administers no account, to the Admin home, which refuses the last. A caller whose session owes a second factor is sent to the Admin home too, which asks for it: until it is given the database counts none of the caller's accounts.
 */
export async function load({ fetch, locals }: RequestEvent): Promise<{
  accounts: Array<StartAccount>;
  blocked: StartBlock | null;
  tenantZone: string | null;
}> {
  const locale = getLocale();
  const { session } = await locals.safeGetSession();
  if (!session) redirect(307, buildRoute({ route: 'AdminAppLogin', locale }));
  if (locals.projectId !== undefined) redirect(303, buildRoute({ route: 'AdminAppHome', locale }));
  const secondFactor = await createDataWriter({ fetch, locals, projectId: null })
    .getSecondFactor()
    .catch((e) => {
      log.error('[Admin App start page] The second factor could not be read.', { err: e });
      return undefined;
    });
  if (!secondFactor) error(503, t('error.default'));
  if (secondFactor.owed) redirect(303, buildRoute({ route: 'AdminAppHome', locale }));
  const [projects, accounts] = await Promise.all([
    listCallerProjects({ fetch, locals }),
    createAccountAdminWriter({ fetch, locals }).listAccounts({ page: 1 })
  ]);
  if (projects.type !== 'success' || accounts.type !== 'success') error(503, t('error.default'));
  if (!administersAccounts(accounts.page) || acceptedProjects(projects.projects, ADMIN_GRANTS).length > 0)
    redirect(303, buildRoute({ route: 'AdminAppHome', locale }));
  const offered = accounts.page.rows.filter(
    ({ max_projects: limit, suspensions }) => limit !== 0 && suspensions.length === 0
  );
  return {
    accounts: offered.map(({ id, name }) => ({ id, name })),
    blocked: offered.length > 0 ? null : blockOf(accounts.page),
    tenantZone: accounts.page.tenant_zone
  };
}

/** Why no account of the page can take a project. */
function blockOf({ rows, total }: AccountsPage): StartBlock {
  if (total === 0) return 'no-account';
  return rows.some(({ max_projects: limit, suspensions }) => limit !== 0 && suspensions.length > 0)
    ? 'suspended'
    : 'no-room';
}

export const actions = {
  /** Answers whether the posted `subdomain` is free for a project of the posted `account`. */
  checkSubdomain: async ({ fetch, locals, request }: RequestEvent) => {
    const { session } = await locals.safeGetSession();
    if (!session) return fail(401);
    const form = await request.formData();
    const [accountId, subdomain] = ['account', 'subdomain'].map((field) => String(form.get(field) ?? '').trim());
    const outcome = await createAccountAdminWriter({ fetch, locals }).getSubdomainAvailability(accountId, subdomain);
    if (outcome.type === 'success') return { availability: outcome.availability };
    return fail(outcome.type === 'forbidden' ? 403 : 500);
  },

  /** Creates a project, closed to voters, in the posted `account` from the posted `name`, `subdomain` and `defaultLocale`, and opens it. When the account has reached its limit, a caller who reaches a project by now is sent to the Admin home, which opens it, and any other is refused. */
  create: async ({ fetch, locals, request }: RequestEvent) => {
    const { session } = await locals.safeGetSession();
    const locale = getLocale();
    if (!session) redirect(303, buildRoute({ route: 'AdminAppLogin', locale }));
    const form = await request.formData();
    const [accountId, name, subdomain, defaultLocale] = ['account', 'name', 'subdomain', 'defaultLocale'].map((field) =>
      String(form.get(field) ?? '').trim()
    );
    const values = { accountId, name, subdomain, defaultLocale };
    if (!name) return refused('blank-name', values);
    const outcome = await createAccountAdminWriter({ fetch, locals }).createProject({
      accountId,
      name,
      defaultLocale,
      ...(form.has('subdomain') ? { subdomain: subdomain.toLowerCase() } : {})
    });
    if (outcome.type === 'success')
      redirect(303, buildRoute({ route: 'AdminAppHome', project: outcome.projectId, locale }));
    if (outcome.type === 'project-limit') {
      const projects = await listCallerProjects({ fetch, locals });
      if (projects.type === 'success' && acceptedProjects(projects.projects, ADMIN_GRANTS).length > 0)
        redirect(303, buildRoute({ route: 'AdminAppHome', locale }));
      return refused(outcome.type, values);
    }
    switch (outcome.type) {
      case 'invalid-label':
      case 'reserved-label':
      case 'host-taken':
      case 'forbidden':
        return refused(outcome.type, values);
      case 'not-found':
        return refused('forbidden', values);
      default:
        log.error('[Admin App start page] The project was not created.', { call: outcome.type });
        return fail(500, { reason: undefined, values });
    }
  }
};

/** What was typed, given back with every refusal so that the form keeps it. */
type StartValues = Record<'accountId' | 'name' | 'subdomain' | 'defaultLocale', string>;

/** The answer of a refused creation. */
function refused(reason: StartRefusal, values: StartValues) {
  return fail(reason === 'forbidden' ? 403 : 400, { reason, values });
}
