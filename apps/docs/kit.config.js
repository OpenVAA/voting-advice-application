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
      layout: {
        _: './src/lib/layouts/MdLayout.svelte'
      }
    })
  ],
  alias: {
    // Needed for mdsvex imports to work both on the server and client
    './src/lib/*': './src/lib/*'
  },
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
