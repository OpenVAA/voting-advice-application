/**
 * The support form's draft: the category, the message, the reply address, the client token, when it was begun and what was last sent, kept per project in the tab's `sessionStorage` until a ticket is filed.
 *
 * Every storage access is guarded, so a browser that refuses storage keeps the form working in memory alone.
 */
import { SUPPORT_TICKET_CATEGORIES } from '@openvaa/app-shared';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { SupportTicketCategory } from '@openvaa/app-shared';

/** What the support form keeps of an unfiled request. */
export interface SupportDraft {
  /** The chosen category. */
  category?: SupportTicketCategory;
  /** The message typed so far. */
  message: string;
  /** The reply address as the user left it, empty when they removed it. Absent while the field holds the address it was prefilled with. */
  replyEmail?: string;
  /** The token of what was last sent. An unchanged retry carries it again, so it files one ticket; anything else sent gets a new one. */
  clientToken: string;
  /** When the draft was begun, in milliseconds since the epoch. The fill time of a filing counts from it. */
  startedAt: number;
  /** What was last sent with `clientToken`, the reply address included even where it was prefilled. Absent when nothing was. */
  attempted?: { category: SupportTicketCategory; message: string; replyEmail: string };
}

/**
 * Read a project's draft.
 * @param projectId - The project.
 * @returns The stored draft, begun now if its message is blank or its start is not a past time, or a new one when none is stored, it is malformed or storage is refused.
 */
export function readSupportDraft(projectId: string): SupportDraft {
  return parse(getItem(supportDraftKey(projectId))) ?? newSupportDraft();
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
 * The storage key of a project's draft.
 * @param projectId - The project.
 */
export function supportDraftKey(projectId: string): string {
  return `openvaa:support-draft:${projectId}`;
}

/**
 * An empty draft begun now, with a new client token.
 */
export function newSupportDraft(): SupportDraft {
  return { message: '', clientToken: crypto.randomUUID(), startedAt: Date.now() };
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
    const { category, message, replyEmail, clientToken, startedAt, attempted } = value;
    if (typeof message !== 'string' || !isCanonicalUuid(clientToken)) return undefined;
    if (replyEmail !== undefined && typeof replyEmail !== 'string') return undefined;
    const now = Date.now();
    const keepsStart = message.trim() !== '' && Number.isFinite(startedAt) && (startedAt as number) <= now;
    const draft: SupportDraft = {
      message,
      clientToken,
      startedAt: keepsStart ? (startedAt as number) : now
    };
    if (isCategory(category)) draft.category = category;
    if (typeof replyEmail === 'string') draft.replyEmail = replyEmail;
    const sent = parseAttempted(attempted);
    if (sent) draft.attempted = sent;
    return draft;
  } catch {
    return undefined;
  }
}

/**
 * What a stored draft says was last sent, checked field by field.
 * @param value - The stored `attempted` member.
 * @returns The fields, or `undefined` when the value does not hold all of them.
 */
function parseAttempted(value: unknown): SupportDraft['attempted'] {
  if (typeof value !== 'object' || value === null) return undefined;
  const { category, message, replyEmail } = value as Record<string, unknown>;
  if (!isCategory(category) || typeof message !== 'string' || typeof replyEmail !== 'string') return undefined;
  return { category, message, replyEmail };
}

/**
 * Whether a stored value is a ticket category.
 * @param value - The value.
 */
function isCategory(value: unknown): value is SupportTicketCategory {
  return SUPPORT_TICKET_CATEGORIES.includes(value as SupportTicketCategory);
}
