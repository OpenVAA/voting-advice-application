import { fileURLToPath } from 'node:url';
import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { mdsvex } from 'mdsvex';
import { mdsvexOptions } from './mdsvex.config.js';

/**
 * The options of the `sveltekit()` Vite plugin.
 * @type {import('@sveltejs/kit/vite').Config}
 */
const config = {
  preprocess: [
    vitePreprocess(),
    mdsvex({
      ...mdsvexOptions,
      // mdsvex reads the layout from the file system and writes the same path into every page's import, so the path is absolute: a relative one would resolve against each page, and a subpath import is not a file mdsvex can read.
      layout: {
        _: fileURLToPath(new URL('./src/lib/layouts/MdLayout.svelte', import.meta.url))
      }
    })
  ],
  adapter: adapter({
    pages: 'build',
    assets: 'build',
    fallback: '404.html',
    precompress: false,
    strict: true
  }),
  extensions: ['.svelte', '.svx', '.md']
};

export default config;
