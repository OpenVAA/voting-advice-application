/**
 * Decide, on the server, whether a signed-in user is let into the Admin App's protected pages and which gate they must pass first. Five decisions, in this order:
 *
 * 1. **Session.** A request without a session is redirected to the login page, with no error.
 * 2. **No project.** A request that names no project, as on the central host when the user's grants reach none, is answered the admitted shape, with no gate, no user-level data and nothing of a project, for the user's own settings, and is redirected to the start page, which creates an account's first project, for any other page, when the token holds a grant that may create one and the database confirms that the user administers an account or the deployment, and is refused otherwise. The database confirms neither while the session owes a second factor, so the second factor of such a token is read first, and a session that owes one is answered the same admitted shape with the gate `secondFactor`. A read of it that fails is answered as a failed read of the user-level data is.
 * 3. **Admission.** The grants that reach this project are matched against `ADMIN_GRANTS`: a project grant on it, an account grant on its account or a global grant. They are read from the database through the writer's `getProjectGrants`, and only for a session whose token holds an admin grant somewhere, because the token lists the user's grants in every project. A user none of whose grants here opens the Admin App, an admin of another project only among them, is refused before any user-level data is read, and no gate is decided for them. One whose grants here open the Contestant App, as `isContestantOnly` reads them, is answered `{ admitted: false, home: 'contestant' }`, and the universal load sends them there; for a token with no admin grant those grants are read through `isContestantOnlyInProject`, which asks for them only when the token holds a contestant grant, and a read of them that fails is logged and answered as a refusal. Anyone else refused is answered `{ admitted: false }`, and the universal load signs them out. A user who also edits an entity is admitted on their admin grant. A read of the grants that fails for a token with an admin grant is answered as a failed read of the user-level data is.
 * 4. **User-level data.** `getBasicUserData()`, which carries whether the account has a password and the state of its address. A read that answers nothing, or that does not say as a boolean whether the account has a password, signs nobody out: the request's client is asked whether a session is left, and none redirects to the login page with `loginFailed`, while one left ends on the error page, because the gate sends a live session straight back from the login page. When the request's locale is one of the supported locales and differs from the preferred locale stored with the account, it is stored as the account's preferred locale, the locale the account's mail is sent in, through `storePreferredLocale`, as the Contestant App's protected load does; nothing is stored while the project's locales are not known, because the request's locale is then a guess; a failed store is logged and changes nothing else.
 * 5. **Gate.** The state of the account's second factor is read, and `firstNeededGate` over `ADMIN_GATES` decides whether the user must pass a gate before any protected page is shown. A read that fails is answered as a failed read of the user-level data is.
 *
 * The load returns `{ admitted: false }`, `{ admitted: false, home: 'contestant' }` or `{ admitted: true, gate, user, secondFactor, disabledFeatures, withheldFeatures, permissions, projectStatus, connectedProgramsEnabled, setupPending, projectChoices }`, where `gate` is the id of the first needed gate or `null`, `user` is `null` only in the answer of a request that names no project, and `disabledFeatures` holds the feature keywords known to be disabled for the project, whose pages the Admin App does not link to. A keyword whose state cannot be read is not among them. `withheldFeatures` holds the features the project's plan leaves out, none when they cannot be read. `permissions` holds the caller's permissions on the project, whose lack hides a page's link, or `null` when they cannot be read, which is logged and hides nothing. `projectStatus` holds the project's status, or `null` when that same read fails. None of the answers holds any part of the session.
 *
 * `connectedProgramsEnabled` says whether `CONNECTED_PROGRAMS` is on; the menu then links to the page of the programs that may act for the user.
 *
 * `setupPending` says whether the project's setup waits for the user, which keeps every page but those of `beforeSetup` closed in the menu and on the home page. It is `false` when it cannot be read, which is logged.
 *
 * `projectChoices` holds what the menu's project chooser, or a downstream's project selection, offers: the caller's projects whose role is an Admin App grant shape and which this deployment serves, the request's project alone in `single` mode and every one in `host` mode, each `{ id, name, status, current }`, ordered by name then id. They come from the same read as `permissions`, and are `null` when it fails.
 *
 * It reads `params.project` first and no `url` or other param, and `route` only on a request with no project. So a client-side change of project reruns it, deciding the admission, the gate and the choices again, and so does a navigation from the user's own settings with no project, while a navigation between one project's pages does not; a rerun of every load, as after a password is saved, does.
 *
 * Every authenticated call runs on `event.locals.supabase`, the server client built over this request's session cookies.
 */

import { FEATURE_KEYWORDS, log, withheldFeatures } from '@openvaa/app-shared';
import { error, redirect } from '@sveltejs/kit';
import { ADMIN_GATES, SECOND_FACTOR_GATE } from '#lib/admin/gates/adminGates.ts';
import { createAccountAdminWriter, createAdminWriter, listCallerProjects } from '#lib/api/adminWriter.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { createSessionWriter } from '#lib/api/sessionWriter.ts';
import { firstNeededGate } from '#lib/auth/gates/index.ts';
import {
  ADMIN_GRANTS,
  hasAnyGrant,
  isContestantOnly,
  isContestantOnlyInProject,
  PROJECT_CREATOR_GRANTS,
  readSessionGrants
} from '#lib/auth/index.ts';
import { passwordNeedsSecondFactor } from '#lib/auth/passwordSecondFactor.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute, ROUTE } from '#lib/routes/index.ts';
import { administersAccounts } from '#lib/server/admin/administersAccounts.ts';
import { programsSwitchedOn } from '#lib/server/admin/programsSwitchedOn.ts';
import { setupPending } from '#lib/server/admin/projectSetup.ts';
import { featureEnabled } from '#lib/server/admin/requireFeature.ts';
import { setupOptions } from '#lib/server/admin/setupOptions.ts';
import { storePreferredLocale } from '#lib/server/auth/storePreferredLocale.ts';
import { acceptedProjects } from '#lib/server/project/acceptedProjects.ts';
import { projectResolution } from '#lib/server/project/resolution.ts';
import type { FeatureKeyword, GrantPermission, PlanFeature, UserProject } from '@openvaa/app-shared';
import type { DataWriter, SecondFactorState } from '#lib/api/base/dataWriter.type.ts';
import type { ProjectChoice } from '#lib/extension/types.ts';

/** The prefix of every record this load logs. */
const LOG_PREFIX = '[Admin App protected layout]';

export async function load({ fetch, locals, params, route }) {
  // Tracked, so that SvelteKit reruns this load when the URL names another project.
  void params.project;

  const lang = getLocale();

  // The session.
  const { session, user: account } = await locals.safeGetSession();
  if (!session) return redirect(307, buildRoute({ route: 'AdminAppLogin', locale: lang }));

  // A caller on the central host for whom no admin project was found to land on: one who may create a project is served their own settings or led to where the first one is made, and the universal load signs anyone else out with `userNotAuthorized`.
  if (locals.projectId === undefined) {
    if (!hasAnyGrant(readSessionGrants(session), PROJECT_CREATOR_GRANTS)) return refused(false);
    // While a second factor is owed the database counts none of the caller's account or global grants, so the gate is decided before it is asked about them.
    const secondFactor = await readSecondFactor(createDataWriter({ fetch, locals, projectId: null }));
    if (!secondFactor) return await readFailed();
    const withoutProject = {
      admitted: true as const,
      gate: null,
      user: null,
      secondFactor,
      disabledFeatures: [],
      withheldFeatures: [],
      permissions: null,
      projectStatus: null,
      connectedProgramsEnabled: false,
      setupPending: false
    };
    if (secondFactor.owed) return { ...withoutProject, gate: SECOND_FACTOR_GATE.id };
    if (!(await callerAdministersAccounts())) return refused(false);
    // Tracked, so that this load runs again, and redirects, when the caller leaves their settings for another page.
    if (route.id === ROUTE.AdminAppUserSettings) return withoutProject;
    redirect(303, buildRoute({ route: 'AdminAppStart', locale: lang }));
  }

  // A writer this request alone holds, over the cookie-bearing client `hooks.server.ts` built for this request.
  const dataWriter = createDataWriter({ fetch, locals });

  // The admission, before any user-level data is read: an admin grant that reaches this project.
  if (!hasAnyGrant(readSessionGrants(session), ADMIN_GRANTS))
    return refused(
      await isContestantOnlyInProject(session, () => dataWriter.getProjectGrants(), '[Admin App protected layout]')
    );
  const grants = await dataWriter.getProjectGrants().catch((e) => {
    log.error(`Error reading the grants that reach this project: ${e?.message ?? 'No error message'}`, { err: e });
    return undefined;
  });
  if (!grants) return await readFailed();
  if (!hasAnyGrant(grants, ADMIN_GRANTS)) return refused(isContestantOnly(grants));

  // The user-level data, which the gate is decided on.
  const user = await dataWriter.getBasicUserData().catch((e) => {
    log.error(`Error fetching basic user data: ${e?.message ?? 'No error message'}`, { err: e });
    return undefined;
  });
  if (!user || typeof user.passwordSet !== 'boolean') {
    if (user) log.error('The user-level data does not say whether the account has a password.');
    return await readFailed();
  }

  // Awaited, because the write rewrites the session cookie and a cookie cannot be set once the response has started.
  if (locals.localesKnown) await storePreferredLocale(dataWriter, user, lang);

  // The second factor, which the gate is decided on with the user-level data.
  const secondFactor = await readSecondFactor(dataWriter);
  if (!secondFactor) return await readFailed();

  // The gate.
  const gate = firstNeededGate(
    { user, passwordNeedsSecondFactor: passwordNeedsSecondFactor({ session, user: account }), secondFactor },
    ADMIN_GATES
  );
  const { projectId } = locals;
  const caller = callerProjectsOf({ fetch, locals }).then((projects) => {
    const project = projects?.find((project) => project.project_id === projectId);
    return { projects, permissions: project?.permissions ?? null, status: project?.status ?? null };
  });
  const [disabledFeatures, withheldFeatures, { projects, permissions, status }, pending] = await Promise.all([
    disabledFeaturesOf({ fetch, locals }),
    withheldFeaturesOf({ fetch, locals }),
    caller,
    caller.then(({ permissions }) => setupPendingFor({ fetch, locals }, permissions))
  ]);
  return {
    admitted: true as const,
    gate,
    user,
    secondFactor,
    disabledFeatures,
    withheldFeatures,
    permissions,
    projectStatus: status,
    connectedProgramsEnabled: programsSwitchedOn(),
    setupPending: pending,
    projectChoices: projects && projectChoicesOf(projects, projectId)
  };

  /**
   * The state of the caller's second factor, or nothing when it could not be read, which is logged.
   */
  function readSecondFactor(writer: DataWriter): Promise<SecondFactorState | undefined> {
    return writer.getSecondFactor().catch((e) => {
      log.error(`${LOG_PREFIX} Error reading the second factor: ${e?.message ?? 'No error message'}`, { err: e });
      return undefined;
    });
  }

  /**
   * Whether the caller administers an account, or the deployment, now: the token of someone removed as an admin still says so until it expires.
   */
  async function callerAdministersAccounts(): Promise<boolean> {
    const accounts = await createAccountAdminWriter({ fetch, locals }).listAccounts({ page: 1 });
    if (accounts.type !== 'success') error(503, t('error.default'));
    return administersAccounts(accounts.page);
  }

  /**
   * Answer a user the Admin App does not admit: one at home in the Contestant App alone is sent there by the universal load, and anyone else is signed out by it.
   */
  function refused(contestantOnly: boolean) {
    return contestantOnly ? { admitted: false as const, home: 'contestant' as const } : { admitted: false as const };
  }

  /**
   * Answer a read that failed: the login page with `loginFailed` when the request's client holds no session, and otherwise the error page, because the gate sends a live session straight back from the login page. Nobody is signed out.
   */
  async function readFailed(): Promise<never> {
    if (await createSessionWriter({ locals }).isSignedOut())
      redirect(307, buildRoute({ route: 'AdminAppLogin', locale: lang, errorMessage: 'loginFailed' }));
    error(503, t('error.default'));
  }
}

/**
 * The feature keywords the request's project has disabled.
 * @param source - The request's `fetch` and `locals`.
 * @returns The keywords answered `disabled`; one whose state cannot be read is left out.
 */
async function disabledFeaturesOf(source: Parameters<typeof featureEnabled>[0]): Promise<Array<FeatureKeyword>> {
  const verdicts = await Promise.all(FEATURE_KEYWORDS.map((keyword) => featureEnabled(source, keyword)));
  return FEATURE_KEYWORDS.filter((_, i) => verdicts[i] === 'disabled');
}

/**
 * The features the plan of the request's project leaves out.
 * @param source - The request's `fetch` and `locals`.
 * @returns The features; none when they cannot be read, which the writer logs.
 */
async function withheldFeaturesOf(source: Parameters<typeof featureEnabled>[0]): Promise<Array<PlanFeature>> {
  const allowed = await createAdminWriter(source).getAllowedFeatures();
  return allowed.type === 'success' ? withheldFeatures(allowed.features) : [];
}

/**
 * Whether the setup of the request's project waits for the caller.
 * @param source - The request's `fetch` and `locals`.
 * @param permissions - The caller's permissions on the project, or `null` when they could not be read.
 * @returns Whether it waits; `false` when that could not be read, which is logged.
 */
function setupPendingFor(
  source: Parameters<typeof createAdminWriter>[0],
  permissions: ReadonlyArray<GrantPermission> | null
): Promise<boolean> {
  return setupPending(createAdminWriter(source), { admitted: true, permissions }, setupOptions()).catch((e) => {
    log.error(`${LOG_PREFIX} Reading the project's setup threw: ${e?.message ?? 'No error message'}`, { err: e });
    return false;
  });
}

/**
 * The projects the caller's grants reach, with the caller's permissions in each.
 * @param source - The request's `fetch` and `locals`.
 * @returns The projects, or `null` when they could not be read, which is logged.
 */
async function callerProjectsOf(
  source: Parameters<typeof listCallerProjects>[0]
): Promise<ReadonlyArray<UserProject> | null> {
  const outcome = await listCallerProjects(source).catch((e) => {
    log.error(`${LOG_PREFIX} Reading the caller's projects threw: ${e?.message ?? 'No error message'}`, { err: e });
    return null;
  });
  if (!outcome) return null;
  if (outcome.type !== 'success') {
    log.error(`${LOG_PREFIX} The caller's projects could not be read.`);
    return null;
  }
  return outcome.projects;
}

/**
 * The projects the menu's project chooser offers: those whose role is an Admin App grant shape and which this deployment serves, ordered by name then id, the request's project marked `current`.
 * @param projects - The caller's projects.
 * @param current - The request's project.
 * @returns The choices.
 */
function projectChoicesOf(projects: ReadonlyArray<UserProject>, current: string): Array<ProjectChoice> {
  const servesEvery = projectResolution().mode === 'host';
  return acceptedProjects(projects, ADMIN_GRANTS)
    .filter((project) => servesEvery || project.project_id === current)
    .map((project) => ({
      id: project.project_id,
      name: project.name,
      status: project.status,
      current: project.project_id === current
    }));
}
