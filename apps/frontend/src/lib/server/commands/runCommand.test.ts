/** @vitest-environment node */
import { fail } from '@sveltejs/kit';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { runCommand } from './runCommand';
import type * as AppShared from '@openvaa/app-shared';
import type { CommandDefinition } from '#lib/commands/index.ts';

const { logError } = vi.hoisted(() => ({ logError: vi.fn() }));
vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return { ...original, log: { ...original.log, error: logError } };
});

const definition: CommandDefinition = {
  description: 'Rename something.',
  payload: z.strictObject({ name: z.string().trim().min(1), draft: z.boolean().default(true) }),
  effect: 'change',
  programUse: { tool: true }
};
const CONTEXT = { project: 'a' };

function run(handler: (context: typeof CONTEXT, payload: unknown) => Promise<unknown>, payload: unknown) {
  return runCommand({ name: 'rename', definition, handler }, CONTEXT, payload);
}

describe('runCommand', () => {
  it('gives the handler the payload as its schema reads it, and answers its data', async () => {
    const handler = vi.fn(async () => ({ type: 'saved' }));
    expect(await run(handler, { name: ' New ' })).toEqual({ type: 'success', status: 200, data: { type: 'saved' } });
    expect(handler).toHaveBeenCalledExactlyOnceWith(CONTEXT, { name: 'New', draft: true });
  });

  it('refuses a malformed payload, naming what is wrong and not calling the handler', async () => {
    const handler = vi.fn();
    for (const payload of [undefined, { name: '' }, { name: 'New', project_id: 'b' }])
      expect(await run(handler, payload)).toMatchObject({ type: 'failure', status: 400, data: { type: 'error' } });
    expect(await run(handler, { name: 1 })).toMatchObject({ data: { issues: [{ path: 'name' }] } });
    expect(handler).not.toHaveBeenCalled();
  });

  it('answers a refusal of the handler with its status and data', async () => {
    const refused = await run(async () => fail(409, { type: 'changed' }), { name: 'New' });
    expect(refused).toEqual({ type: 'failure', status: 409, data: { type: 'changed' } });
  });

  it('answers a bare 500 when the handler throws, and logs it by name', async () => {
    const err = new Error('secret');
    const result = await run(() => Promise.reject(err), { name: 'New' });
    expect(result).toEqual({ type: 'error', status: 500, error: { status: 500, message: '500' } });
    expect(logError).toHaveBeenCalledWith(expect.any(String), { command: 'rename', err });
  });
});
