/**
 * The bot check as the function's environment configures it: on while `BOT_CHECK_SECRET` is set.
 */

import { botCheckOf } from './botCheck.ts';
import type { BotCheck } from './botCheck.ts';
import type { Log } from './failureDetail.ts';

/**
 * The deployment's bot check, or nothing while it is off.
 * @param log - The function's logger, which a check that could not be made writes to.
 */
export function botCheck(log: Log): BotCheck | undefined {
  return botCheckOf(Deno.env.get('BOT_CHECK_SECRET'), log);
}
