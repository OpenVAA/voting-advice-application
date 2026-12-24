// @vitest-environment node

import { describe, expect, it, vi } from 'vitest';
import { ignoreUnchangedGenerated } from './vite.ignoreUnchangedGenerated';
import type { EnvironmentModuleNode, HotUpdateOptions, Plugin } from 'vite';

const generatedDir = '/app/.svelte-kit/generated';
const appJs = `${generatedDir}/dev/client/app.js`;
const source = '/app/src/lib/module.ts';

function moduleOf(file: string): EnvironmentModuleNode {
  return { file } as EnvironmentModuleNode;
}

/** Run the plugin's `transform` hook as Vite would after reading `id` from disk. */
function transform(plugin: Plugin, code: string, id: string): void {
  const hook = plugin.transform;
  if (!hook) throw new Error('the plugin has no transform hook');
  const handler = typeof hook === 'function' ? hook : hook.handler;
  void handler.call({} as never, code, id);
}

/** Run the plugin's `hotUpdate` hook for a watcher event on `file` whose content on disk is now `content`; with no `content` the file is gone and reading it fails. */
async function hotUpdate(
  plugin: Plugin,
  {
    type = 'update',
    file,
    content,
    modules = [moduleOf(file)]
  }: { type?: HotUpdateOptions['type']; file: string; content?: string; modules?: Array<EnvironmentModuleNode> }
): Promise<Array<EnvironmentModuleNode> | void> {
  const hook = plugin.hotUpdate;
  if (!hook) throw new Error('the plugin has no hotUpdate hook');
  const handler = typeof hook === 'function' ? hook : hook.handler;
  const read = vi.fn(() =>
    content === undefined
      ? Promise.reject(Object.assign(new Error(`ENOENT: ${file}`), { code: 'ENOENT' }))
      : Promise.resolve(content)
  );
  const options = { type, file, modules, read, timestamp: 0, server: {} } as unknown as HotUpdateOptions;
  return handler.call({} as never, options);
}

describe('ignoreUnchangedGenerated', () => {
  it('is a dev-server-only plugin that runs before the others', () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    expect(plugin.name).toBe('openvaa:ignore-unchanged-generated');
    expect(plugin.apply).toBe('serve');
    expect(plugin.enforce).toBe('pre');
  });

  it('drops the update of a generated file whose content is the served content', async () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    transform(plugin, 'export const a = 1;', appJs);
    await expect(hotUpdate(plugin, { file: appJs, content: 'export const a = 1;' })).resolves.toEqual([]);
  });

  it('passes the update of a generated file whose content differs from the served content', async () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    transform(plugin, 'export const a = 1;', appJs);
    await expect(hotUpdate(plugin, { file: appJs, content: 'export const a = 2;' })).resolves.toBeUndefined();
  });

  it('compares with the content served last', async () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    transform(plugin, 'export const a = 1;', appJs);
    transform(plugin, 'export const a = 2;', appJs);
    await expect(hotUpdate(plugin, { file: appJs, content: 'export const a = 2;' })).resolves.toEqual([]);
    await expect(hotUpdate(plugin, { file: appJs, content: 'export const a = 1;' })).resolves.toBeUndefined();
  });

  it('records the content of an id served with a query', async () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    transform(plugin, 'export const a = 1;', `${appJs}?v=1234`);
    await expect(hotUpdate(plugin, { file: appJs, content: 'export const a = 1;' })).resolves.toEqual([]);
  });

  it('passes a generated file that was never served', async () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    await expect(hotUpdate(plugin, { file: appJs, content: 'export const a = 1;' })).resolves.toBeUndefined();
  });

  it('passes an unchanged file outside the generated directory', async () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    transform(plugin, 'export const a = 1;', source);
    await expect(hotUpdate(plugin, { file: source, content: 'export const a = 1;' })).resolves.toBeUndefined();
  });

  it('passes the deletion of a generated file without reading it', async () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    transform(plugin, 'export const a = 1;', appJs);
    await expect(hotUpdate(plugin, { type: 'delete', file: appJs })).resolves.toBeUndefined();
  });

  it('on an unchanged creation keeps the modules of other files that Vite re-resolves', async () => {
    const plugin = ignoreUnchangedGenerated(generatedDir);
    transform(plugin, 'export const a = 1;', appJs);
    const importer = moduleOf(source);
    await expect(
      hotUpdate(plugin, {
        type: 'create',
        file: appJs,
        content: 'export const a = 1;',
        modules: [moduleOf(appJs), importer]
      })
    ).resolves.toEqual([importer]);
  });
});
