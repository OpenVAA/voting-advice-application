/**
 * The live side of the Contestant App's view controller in the browser: reads the facts from the page's data and the contestant context, and offers the controller's decisions to the layout, the menu and a program that drives the app.
 *
 * The server's loads ask the same controller with what they read and answer every condition the server can know. This side follows only the one the browser alone knows: what the entry flow holds.
 */

import { REGISTRATION_MODE } from '@openvaa/app-shared';
import { listedRegistrationModes } from '#contestant/utils/registrationOffer.ts';
import { CONTESTANT_APP_COMMANDS } from '#lib/commands/contestant/index.ts';
import { browser, dev } from '$app/env';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import { factsOfData, intentOfRoute } from './address';
import { availability, explain, resolve, suggest } from './controller';
import { addressOf } from './follow';
import { ENTITY_VIEWS, VIEW_ROUTES } from './views';
import type { ContestantContext } from '#lib/contexts/contestant/index.ts';
import type { FlowData } from './address';
import type { Resolution } from './controller';
import type { ContestantFacts } from './facts';
import type { AskableView, ConditionId, ContestantView, EntityRef, EntityView, Intent } from './views';

/** The app as a program reads it: where it is, why, what is open and what comes next. */
export type ContestantFlowDescription = {
  wanted?: Intent;
  shown?: ContestantView;
  gate?: string;
  blockedBy?: ConditionId;
  reason?: string;
  /** The entity's views, with the condition that closes each closed one. */
  views: Array<{ view: EntityView; available: boolean; unmet?: ConditionId }>;
  /** The next logical step of the entity. */
  next?: Intent;
};

/** What the flow reads of the contestant context. */
type FlowContext = Pick<ContestantContext, 'appSettings' | 'entryFlow' | 'taskState'>;

export class ContestantFlow {
  #ctx: FlowContext;

  constructor(ctx: FlowContext) {
    this.#ctx = ctx;
    if (browser && dev) Object.assign(window, { __contestantFlow: this.port });
  }

  /** What the address asks for. */
  intent = $derived.by(() => intentOfRoute(page.route.id, page.params));

  facts = $derived.by((): ContestantFacts => {
    const data = page.data as FlowData & { session?: unknown };
    const { appSettings, entryFlow, taskState } = this.#ctx;
    const modes = listedRegistrationModes(appSettings);
    const visitor = {
      registration: { any: modes.length > 0, code: modes.includes(REGISTRATION_MODE.Code) },
      entry: { code: entryFlow?.code?.status ?? 'none', linkRequest: !!entryFlow?.request }
    } as const;
    if (!data.session) return { signedIn: false, ...visitor };
    return {
      ...factsOfData(data, this.intent?.entity, taskState.known ? taskState.previewOpen : undefined),
      ...visitor
    };
  });

  /** What the controller shows for the address. */
  resolution = $derived.by((): Resolution | undefined => this.intent && resolve(this.facts, this.intent));

  /** Where the browser must go by itself: the first hop of a forward only the browser can decide. */
  forward = $derived.by(() => (this.resolution?.unmet === 'entryHeld' ? this.resolution.via : undefined));

  /** The next logical step of the entity on the screen. */
  next = $derived.by(() => {
    const entity = this.intent?.entity;
    return entity && suggest(this.#ctx.taskState, entity);
  });

  /** Which views of an entity are open. */
  open(entity: EntityRef) {
    return availability(this.facts, entity, ENTITY_VIEWS);
  }

  href(intent: Intent): string {
    return addressOf(intent);
  }

  go(intent: Intent, options?: { replace?: boolean }): Promise<void> {
    return goto(this.href(intent), { replace: options?.replace });
  }

  describe(): ContestantFlowDescription {
    const { intent, resolution } = this;
    return {
      wanted: intent,
      shown: resolution?.view,
      gate: resolution?.gate,
      blockedBy: resolution?.unmet,
      reason: resolution && explain(resolution),
      views: intent?.entity ? this.open(intent.entity) : [],
      next: this.next
    };
  }

  /** The door for a program that reads and drives the app: a chat assistant, a test, a guided tour. It can reach nothing the signed-in user cannot. */
  port = {
    describe: () => this.describe(),
    /** The views a program can ask for, and the Commands that store what the user edits. */
    tools: () => ({
      views: Object.keys(VIEW_ROUTES) as Array<AskableView>,
      commands: Object.entries(CONTESTANT_APP_COMMANDS).map(([name, { description, effect }]) => ({
        name,
        description,
        effect
      }))
    }),
    /** Asks for a view and answers what the controller shows for it, before the page has changed. */
    goTo: async (to: Intent) => {
      const resolution = resolve(this.facts, to);
      if (!resolution.leaves) await this.go(to);
      return { ...resolution, reason: explain(resolution) };
    },
    /** Takes the next logical step, when there is one. */
    takeStep: async () => {
      const next = this.next;
      if (next) await this.go(next);
      return next;
    }
  };
}
