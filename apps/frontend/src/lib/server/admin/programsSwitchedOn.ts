import { isSwitchedOn } from '#lib/server/envSwitch.ts';
import { env } from '#lib/server/privateEnv.ts';

/** Whether this deployment lets an administrator allow other programs to act for them. */
export function programsSwitchedOn(): boolean {
  return isSwitchedOn(env.CONNECTED_PROGRAMS);
}
