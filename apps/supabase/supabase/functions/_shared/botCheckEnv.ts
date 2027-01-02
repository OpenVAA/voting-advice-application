/**
 * The bot check as the function's environment configures it: on while `CAPTCHA_SECRET` is set.
 */

import { botCheckOf } from './botCheck.ts';
import type { BotCheck } from './botCheck.ts';

/** The deployment's bot check, or nothing while it is off. */
export function botCheck(): BotCheck | undefined {
  return botCheckOf(Deno.env.get('CAPTCHA_SECRET'));
}
