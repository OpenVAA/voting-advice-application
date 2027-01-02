/**
 * The live side of the Contestant App's view controller in the browser: reads the facts from the page's data and the contestant context, and offers the controller's decisions to the layout, the menu and a program that drives the app.
 *
 * The server's loads ask the same controller with what they read and answer every condition the server can know. This side follows only the one the browser alone knows: what the entry flow holds.
 */

import { REGISTRATION_MODE } from '@openvaa/app-shared';
import { z } from 'zod';
import { listedRegistrationModes } from '#contestant/utils/registrationOffer.ts';
import { CONTESTANT_ACCOUNT_COMMANDS } from '#lib/commands/contestant/account.ts';
import { CONTESTANT_MOVE_COMMANDS } from '#lib/commands/contestant/moves.ts';
import { commandError, createCommandCallers } from '#lib/commands/index.ts';
import { browser, dev } from '$app/env';
import { goto, refreshAll } from '$app/navigation';
import { page } from '$app/state';
import { factsOfData, intentOfRoute } from './address';
import { availability, explain, resolve, suggest } from './controller';
import { addressOf } from './follow';
import { moveTransport } from './moveHandlers';
import { ENTITY_VIEWS } from './views';
import type { ContestantAccountCommands } from '#lib/commands/contestant/account.ts';
import type { ContestantAppCommands } from '#lib/commands/contestant/contestantAppCommands.type.ts';
import type { ContestantMoveCommands } from '#lib/commands/contestant/moves.ts';
import type { CommandDefinition, CommandRegistry, CommandTransport } from '#lib/commands/index.ts';
import type { ContestantContext } from '#lib/contexts/contestant/index.ts';
import type { FlowData } from './address';
import type { Resolution } from './controller';
import type { ContestantFacts } from './facts';
import type { ConditionId, ContestantView, EntityRef, EntityView, Intent } from './views';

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

/** What carries out the Commands that do not move the user: those on the session and the account, and those the server stores with. */
type FlowTransports = { account: CommandTransport; stored: CommandTransport };

/** Every Command of the app, as a program calls it. */
type PortCommands = ContestantMoveCommands & ContestantAccountCommands & ContestantAppCommands;

export class ContestantFlow {
  #ctx: FlowContext;
  #transports: FlowTransports;

  constructor(ctx: FlowContext, transports: FlowTransports) {
    this.#ctx = ctx;
    this.#transports = transports;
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

  /** The Commands that move the user, which go through the controller. */
  #moveTransport = moveTransport(() => this);
  moves = createCommandCallers<ContestantMoveCommands>(this.#moveTransport);

  /** Carries a program's Command to where it runs. What the server stored is then read again, as the page on the screen does not know of it. */
  #portTransport: CommandTransport = async (name, payload) => {
    if (Object.hasOwn(CONTESTANT_MOVE_COMMANDS, name)) return this.#moveTransport(name, payload);
    if (Object.hasOwn(CONTESTANT_ACCOUNT_COMMANDS, name))
      return isTool(CONTESTANT_ACCOUNT_COMMANDS[name as keyof typeof CONTESTANT_ACCOUNT_COMMANDS])
        ? this.#transports.account(name, payload)
        : commandError(404);
    const result = await this.#transports.stored(name, payload);
    if (result.type === 'success') await refreshAll();
    return result;
  };

  /** The door for a program that reads and drives the app: a chat assistant, a test, a guided tour. It can reach nothing the signed-in user cannot. */
  port = {
    describe: () => this.describe(),
    /** The Commands a program can call: the moves, those on the session and the account, and those that store what the user edits. */
    tools: async () => {
      const { CONTESTANT_APP_COMMANDS } = await import('#lib/commands/contestant/index.ts');
      const registry: CommandRegistry = {
        ...CONTESTANT_MOVE_COMMANDS,
        ...CONTESTANT_ACCOUNT_COMMANDS,
        ...CONTESTANT_APP_COMMANDS
      };
      return Object.entries(registry)
        .filter(([, command]) => isTool(command))
        .map(([name, { description, effect, payload }]) => ({
          name,
          description,
          effect,
          payload: z.toJSONSchema(payload, { io: 'input' })
        }));
    },
    commands: createCommandCallers<PortCommands>(this.#portTransport)
  };
}

function isTool({ programUse }: CommandDefinition): boolean {
  return programUse?.tool !== false;
}
