import { redirect } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { factsOfData, routeOfIntent } from './address';
import { resolve } from './controller';
import type { FlowData } from './address';
import type { Resolution } from './controller';
import type { ContestantFacts } from './facts';
import type { Intent } from './views';

/** The address of an intent, in the request's locale. */
export function addressOf(intent: Intent): string {
  return buildRoute({ ...routeOfIntent(intent), locale: getLocale() } as Parameters<typeof buildRoute>[0]);
}

/** Leaves for the address of an intent, for a request that names no view of its own. */
export function leaveFor(intent: Intent): never {
  redirect(307, addressOf(intent));
}

/**
 * Asks the controller what the caller of an address is shown and leaves for another address when it says so. A load that guards its routes is one call of this.
 * @returns The resolution, when the caller stays: the asked view, a view in its place, or the Admin App, which the caller handles.
 */
export function follow(facts: ContestantFacts, intent: Intent | undefined): Resolution | undefined {
  if (!intent) return undefined;
  const resolution = resolve(facts, intent);
  if (resolution.via) redirect(307, addressOf(resolution.via));
  return resolution;
}

/** `follow` for a load below the protected layout, over the data the loads above it returned. */
export function followData(intent: Intent, data: FlowData, previewOpen?: boolean): Resolution | undefined {
  return follow(factsOfData(data, intent.entity, previewOpen), intent);
}
