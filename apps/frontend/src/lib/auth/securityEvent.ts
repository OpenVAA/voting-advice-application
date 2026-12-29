import { log } from '@openvaa/app-shared';

/**
 * The message of every security event line, which a log alarm counts.
 */
export const SECURITY_EVENT_MESSAGE = 'security-event';

/**
 * The security events the server sees and records.
 */
export type SecurityEvent =
  | 'sign-in-failed'
  | 'sign-in-throttled'
  | 'sign-in-not-allowed'
  | 'code-sign-in-failed'
  | 'second-factor-failed'
  | 'second-factor-throttled';

/**
 * Record a security event as one warning line. The line names the entry point and never an address, a password or a code; the log sink adds the project.
 * @param event - What happened.
 * @param entry - The entry point's log label.
 */
export function logSecurityEvent(event: SecurityEvent, entry: string): void {
  log.warn(SECURITY_EVENT_MESSAGE, { event, entry });
}
