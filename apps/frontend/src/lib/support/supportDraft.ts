/**
 * The support form's draft: the category, the message, the reply address and the client token of the ticket it will file, kept per project in the tab's `sessionStorage` until a ticket is filed.
 *
 * Every storage access is guarded, so a browser that refuses storage keeps the form working in memory alone.
 */
import { SUPPORT_TICKET_CATEGORIES } from '@openvaa/app-shared';
import type { SupportTicketCategory } from '@openvaa/app-shared';

/** What the support form keeps of an unfiled request. */
export interface SupportDraft {
  /** The chosen category. */
  category?: SupportTicketCategory;
  /** The message typed so far. */
  message: string;
  /** The reply address typed so far. */
  replyEmail: string;
  /** The token every filing of this draft carries, so a retried filing files one ticket. */
  clientToken: string;
}

/**
 * The storage key of a project's draft.
 * @param projectId - The project.
 */
export function supportDraftKey(projectId: string): string {
  return `openvaa:support-draft:${projectId}`;
}

/**
 * Read a project's draft.
 * @param projectId - The project.
 * @returns The stored draft, or an empty one with a new client token when none is stored, it is malformed or storage is refused.
 */
export function readSupportDraft(projectId: string): SupportDraft {
  const stored = parse(getItem(supportDraftKey(projectId)));
  return stored ?? { message: '', replyEmail: '', clientToken: crypto.randomUUID() };
}

/**
 * Store a project's draft; a refused storage stores nothing.
 * @param projectId - The project.
 * @param draft - The draft.
 */
export function writeSupportDraft(projectId: string, draft: SupportDraft): void {
  try {
    sessionStorage.setItem(supportDraftKey(projectId), JSON.stringify(draft));
  } catch {
    // The draft stays in the form's memory.
  }
}

/**
 * Remove a project's draft; a refused storage removes nothing.
 * @param projectId - The project.
 */
export function clearSupportDraft(projectId: string): void {
  try {
    sessionStorage.removeItem(supportDraftKey(projectId));
  } catch {
    // Nothing was stored that could be removed.
  }
}

/**
 * Read one storage item.
 * @param key - The key.
 * @returns The value, or `null` when absent or storage is refused.
 */
function getItem(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * A stored draft, checked field by field.
 * @param text - The stored JSON.
 * @returns The draft, or `undefined` when the text is not one.
 */
function parse(text: string | null): SupportDraft | undefined {
  if (!text) return undefined;
  try {
    const value = JSON.parse(text) as Record<string, unknown>;
    if (typeof value !== 'object' || value === null) return undefined;
    const { category, message, replyEmail, clientToken } = value;
    if (typeof message !== 'string' || typeof replyEmail !== 'string' || typeof clientToken !== 'string')
      return undefined;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clientToken)) return undefined;
    const draft: SupportDraft = { message, replyEmail, clientToken };
    if (SUPPORT_TICKET_CATEGORIES.includes(category as SupportTicketCategory))
      draft.category = category as SupportTicketCategory;
    return draft;
  } catch {
    return undefined;
  }
}
