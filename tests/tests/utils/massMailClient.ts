/**
 * A mass mail to named candidates, written, previewed and sent as a signed-in admin does it: the draft through the admin's own RPCs, and its preview and start through the `contestant-admin` Edge Function, which hands it to `mass-mail`.
 *
 * Nothing here logs or throws a token or a key. An error names the call and the status.
 */

import { rpcAs } from './authApi';
import { supabasePublishableKey } from './supabasePublishableKey';
import { supabaseUrl } from './supabaseUrl';
import type { MailingPreview, MailingTemplates } from '@openvaa/app-shared';
import type { RpcAnswer } from './authApi';

/** A draft of a project, and the access token of the admin who works on it. */
export interface MassMailDraft {
  accessToken: string;
  projectId: string;
  mailingId: string;
}

/**
 * One `contestant-admin` operation, answered with no interpretation, so a test can assert a refusal as well as a success.
 *
 * @param accessToken - The admin's own access token.
 * @param body - The operation, the project and what the operation takes.
 * @throws Error naming the status when the body is not JSON.
 */
export async function contestantAdminAs(accessToken: string, body: Record<string, unknown>): Promise<RpcAnswer> {
  const response = await fetch(`${supabaseUrl()}/functions/v1/contestant-admin`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      apikey: supabasePublishableKey()
    },
    body: JSON.stringify(body)
  });
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    throw new Error(`contestant-admin: status ${response.status} with a body that is not JSON`);
  }
}

/**
 * Create a draft to the named candidates and store its texts.
 *
 * @param params.accessToken - The admin's own access token.
 * @param params.projectId - The project.
 * @param params.candidateIds - The candidates whose editors are mailed.
 * @param params.templates - The subject and the body by locale, in locales the project offers.
 */
export async function draftMassMail({
  accessToken,
  projectId,
  candidateIds,
  templates
}: {
  accessToken: string;
  projectId: string;
  candidateIds: ReadonlyArray<string>;
  templates: MailingTemplates;
}): Promise<MassMailDraft> {
  const call = async (name: string, args: Record<string, unknown>): Promise<unknown> => {
    const { status, body } = await rpcAs(name, { p_project_id: projectId, ...args }, accessToken);
    if (status !== 200) throw new Error(`${name}: status ${status}`);
    return body;
  };
  const mailingId = (await call('admin_create_mailing', {
    p_entity_type: 'candidate',
    p_ids: candidateIds,
    p_query: null,
    p_filters: null
  })) as string;
  const { updated_at: version } = (await call('admin_get_mailing', { p_mailing_id: mailingId })) as {
    updated_at: string;
  };
  await call('admin_save_mailing', { p_mailing_id: mailingId, p_templates: templates, p_expected_version: version });
  return { accessToken, projectId, mailingId };
}

/** Whom a draft goes to now, and the first recipient's copy. */
export async function previewMassMail({ accessToken, projectId, mailingId }: MassMailDraft): Promise<MailingPreview> {
  return resultOf<MailingPreview>(accessToken, {
    operation: 'mailing-preview',
    project_id: projectId,
    mailing_id: mailingId
  });
}

/**
 * Start a draft as its preview counts it now. The mails are sent after the answer.
 *
 * @returns How many people it is being sent to.
 */
export async function startMassMail(draft: MassMailDraft): Promise<number> {
  const { digest, updated_at: updatedAt, recipients: counted } = await previewMassMail(draft);
  const { recipients } = await resultOf<{ recipients: number }>(draft.accessToken, {
    operation: 'mailing-start',
    project_id: draft.projectId,
    mailing_id: draft.mailingId,
    digest,
    updated_at: updatedAt,
    recipients: counted
  });
  return recipients;
}

/** The result of an operation that must succeed. */
async function resultOf<TResult>(
  accessToken: string,
  request: { operation: string } & Record<string, unknown>
): Promise<TResult> {
  const { status, body } = await contestantAdminAs(accessToken, request);
  const answer = body as { ok?: boolean; result?: TResult; refused?: string };
  if (status !== 200 || !answer.ok) {
    throw new Error(`${request.operation}: status ${status}, ${answer.refused ?? 'no result'}`);
  }
  return answer.result as TResult;
}
