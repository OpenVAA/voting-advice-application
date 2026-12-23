import { USER_AGENT_MAX_LENGTH } from '@openvaa/app-shared';
import { browser } from '$app/env';

/**
 * The browser's user agent, cut to the most characters the database stores, or NULL outside the browser.
 * @returns The user agent or null.
 */
export function userAgent(): string | null {
  if (!browser) return null;
  const agent = typeof navigator === 'undefined' ? undefined : navigator.userAgent;
  if (!agent) return null;
  return Array.from(agent).slice(0, USER_AGENT_MAX_LENGTH).join('');
}
