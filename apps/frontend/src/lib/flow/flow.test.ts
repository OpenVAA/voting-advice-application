import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createCommandCallers } from '#lib/commands/index.ts';
import { availabilityOf, followForwards, localTransport, refuse, showsAsked } from './index';
import type { CommandCallers, CommandDefinition } from '#lib/commands/index.ts';
import type { FlowIntent, FlowResolution, StagedFacts } from './index';

type View = 'a' | 'b' | 'gate';
type Intent = FlowIntent<'a' | 'b'>;
type Facts = StagedFacts<{ open: boolean; passed: boolean }>;
type Resolution = FlowResolution<View, Intent, 'open' | 'passed', Facts>;

/** A controller in the kernel's form: `b` needs `open`, and both need `passed`. */
function resolve(facts: Facts, intent: Intent, via?: Intent): Resolution {
  const shown = { view: intent.view as View, forwarded: !!via, via };
  if (facts.passed === undefined) return { ...shown, pending: 'passed' };
  if (!facts.passed) return { ...shown, view: 'gate', unmet: 'passed' };
  if (intent.view === 'b') {
    if (facts.open === undefined) return { ...shown, pending: 'open' };
    if (!facts.open) return { ...resolve(facts, { view: 'a' }, via ?? { view: 'a' }), unmet: 'open' };
  }
  return shown;
}

describe('a resolution', () => {
  it('shows the asked view only when it is decided and is of the asked intent', () => {
    expect(showsAsked(resolve({ passed: true }, { view: 'a' }), { view: 'a' })).toBe(true);
    expect(showsAsked(resolve({}, { view: 'a' }), { view: 'a' })).toBe(false);
    expect(showsAsked(resolve({ passed: false }, { view: 'a' }), { view: 'a' })).toBe(false);
    expect(showsAsked(resolve({ passed: true, open: false }, { view: 'b' }), { view: 'b' })).toBe(false);
    expect(showsAsked({ view: 'a', forwarded: false, leaves: 'elsewhere' }, { view: 'a' })).toBe(false);
  });

  it('gives what is open and the condition that closes the rest', () => {
    const facts = { passed: true, open: false };
    expect(availabilityOf((intent: Intent) => resolve(facts, intent), [{ view: 'a' }, { view: 'b' }])).toEqual([
      { view: 'a', available: true },
      { view: 'b', available: false, unmet: 'open' }
    ]);
  });

  it('is followed to the end of its forwards', () => {
    const facts = { passed: true, open: false };
    expect(followForwards((intent: Intent) => resolve(facts, intent), { view: 'b' })).toEqual([
      { view: 'b' },
      { view: 'a' }
    ]);
  });

  it('is found to loop', () => {
    function loop(intent: Intent): { via: Intent } {
      return { via: { view: intent.view === 'a' ? 'b' : 'a' } };
    }
    expect(() => followForwards(loop, { view: 'a' })).toThrow(/loop/);
  });
});

describe('the local transport', () => {
  const COMMANDS = {
    add: { description: 'Add a number.', payload: z.object({ n: z.number().int() }), effect: 'change' },
    fail: { description: 'Throw.', payload: z.object({}), effect: 'read' }
  } as const satisfies Record<string, CommandDefinition>;
  const state = { sum: 0 };
  const transport = localTransport(
    COMMANDS,
    {
      add: (context, { n }) => {
        if (n < 0) return refuse({ type: 'negative' });
        context.sum += n;
        return { sum: context.sum };
      },
      fail: () => {
        throw new Error('no');
      }
    },
    () => state
  );
  const commands = createCommandCallers<CommandCallers<typeof COMMANDS>>(transport);

  it('runs a Command and answers its data', async () => {
    expect(await commands.add({ n: 2 })).toEqual({ type: 'success', status: 200, data: { sum: 2 } });
  });

  it("answers the handler's refusal as a failure", async () => {
    expect(await commands.add({ n: -1 })).toEqual({ type: 'failure', status: 409, data: { type: 'negative' } });
  });

  it('refuses a payload the schema does not take, as the server does', async () => {
    expect(await transport('add', { n: 'x' })).toMatchObject({
      type: 'failure',
      status: 400,
      data: { type: 'error', error: 'Invalid input', issues: [{ path: 'n' }] }
    });
  });

  it('answers an unknown Command and a thrown handler as errors', async () => {
    expect(await transport('toString', {})).toMatchObject({ type: 'error', status: 404 });
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await commands.fail({})).toMatchObject({ type: 'error', status: 500 });
    logged.mockRestore();
  });
});
