/**
 * @file hostMode fixture.
 *
 * What the specs of the frontend in host mode (`tests/tests/specs/host-mode/`) share.
 *
 * Surface:
 *  - expectHostModeRun()                       — the run names its tenant and central hosts, and the central host serves no voter page.
 *  - theOneCentralLink(email, subject, shape)  — the one link of the one mail an address holds, on the central origin.
 *  - mapSubdomain(projectId, label)            — give a project a verified subdomain host; answers the host.
 *  - setAdminSecondFactor(value)               — set who the deployment asks for a second factor; answers the value it replaced.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`. No link or token is logged.
 */

import { createServiceRoleClient } from '@openvaa/dev-seed';
import { expect } from '@playwright/test';
import { assertSignInLinkShape } from '../../utils/mailedLink';
import { centralOriginFromEnv, runOriginFromEnv } from '../../utils/runOrigin';
import { supabaseSecretKey } from '../../utils/supabaseSecretKey';
import { supabaseUrl } from '../../utils/supabaseUrl';
import { createEmailBucket } from '../shared/emailBucket.fixture';

/**
 * Assert that the run serves the frontend in host mode: the runner names the suite project's tenant host and the central host, and the central host's `/` answers 404 itself, with no redirect followed.
 */
export async function expectHostModeRun(): Promise<void> {
  expect(
    new URL(runOriginFromEnv()).hostname,
    'the runner names no tenant host: PLAYWRIGHT_FRONTEND_HOST_MODE is unset, so the frontend is not served in host mode'
  ).toBe('e2e.localhost');
  const centralOrigin = centralOriginFromEnv();
  expect(new URL(centralOrigin).hostname, 'the runner names no central host').toBe('admin.localhost');

  const centralRoot = await fetch(`${centralOrigin}/`, { redirect: 'manual' });
  expect(
    centralRoot.status,
    'the central host admin.localhost serves a voter page: the frontend runs in single mode, not host mode'
  ).toBe(404);
}

/**
 * The one link of an address's one mail: asserted to be the only mail the address holds, its one link a confirm-page link of the shape asked for, on the central origin. Returned exactly as received.
 *
 * @param email - The recipient.
 * @param subject - The mail's subject.
 * @param shape - The locale, type and `next` the link must carry, as {@link assertSignInLinkShape} takes them.
 * @returns The link, which holds a token and goes to `openMailedLink` alone.
 */
export async function theOneCentralLink(
  email: string,
  subject: string,
  shape: Parameters<typeof assertSignInLinkShape>[1]
): Promise<string> {
  const mailbox = createEmailBucket(null, email);
  const links = await mailbox.getLinksInEmail(subject);
  expect(await mailbox.listSubjects(), 'the mails the address holds').toEqual([subject]);
  expect(links, 'the mail holds exactly one link').toHaveLength(1);
  assertSignInLinkShape(links[0], shape);
  expect(new URL(links[0]).origin, 'the origin of the mailed link').toBe(centralOriginFromEnv());
  return links[0];
}

/**
 * Map a label under the run's `tenant_zone` to a project, as its verified subdomain host, its primary one when it has none yet. The wrapper installs the database function this calls for a host-mode run alone.
 *
 * @param projectId - The project.
 * @param label - The label.
 * @returns The host the database wrote, for the caller to compare with the one it expects.
 */
export async function mapSubdomain(projectId: string, label: string): Promise<string> {
  const { data: host, error } = await createServiceRoleClient(supabaseUrl(), supabaseSecretKey()).rpc(
    'test_project_subdomain_set',
    { p_project_id: projectId, p_label: label }
  );
  if (error) throw new Error(`mapSubdomain: test_project_subdomain_set failed for ${label}: ${error.message}`);
  return String(host);
}

/** Who the deployment asks for a second factor: the holders of a global grant alone, or every administrator. */
export type AdminSecondFactor = 'global' | 'all';

/**
 * Set who the deployment asks for a second factor. The wrapper installs the database function this calls for a host-mode run alone, and puts the value the run began with back at its end; a test that changes the value puts the answered one back itself, so that the tests after it meet the value they were written for.
 *
 * @param value - The value of `private.deployment_settings.admin_second_factor`.
 * @returns The value it replaced.
 */
export async function setAdminSecondFactor(value: AdminSecondFactor): Promise<AdminSecondFactor> {
  const { data: replaced, error } = await createServiceRoleClient(supabaseUrl(), supabaseSecretKey()).rpc(
    'test_admin_second_factor_set',
    { p_value: value }
  );
  if (error)
    throw new Error(`setAdminSecondFactor: test_admin_second_factor_set failed for ${value}: ${error.message}`);
  if (replaced !== 'global' && replaced !== 'all')
    throw new Error(`setAdminSecondFactor: test_admin_second_factor_set answered ${String(replaced)}`);
  return replaced;
}
