import { copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const lib = here('../../../apps/frontend/src/lib');
const stub = (name) => here(`./src/stubs/${name}.ts`);

/** Puts the script and the styles in the page, so that it is one file. */
const singleFile = {
  name: 'single-file',
  enforce: 'post',
  generateBundle: { order: 'post', handler(_, bundle) {
    const html = bundle['index.html'];
    for (const [name, file] of Object.entries(bundle)) {
      if (name === 'index.html') continue;
      if (file.type === 'chunk') {
        html.source = html.source.replace(/<script type="module"[^>]*src="[^"]*"><\/script>/, '').replace('</body>', () => `<script type="module">${file.code.replaceAll('</script', '<\\/script').replaceAll('\uFFFD', '\\uFFFD')}</script>\n</body>`);
      } else if (name.endsWith('.css')) {
        html.source = html.source.replace(/<link rel="stylesheet"[^>]*href="\/?(\.\/)?assets[^>]*>/, () => `<style>${file.source}</style>`);
      }
      delete bundle[name];
    }
  } }
};

/** The plus icon that spike 051's build puts in the place of the list with a tick. */
const plusIcon = {
  name: 'plus-icon',
  enforce: 'pre',
  load: (id) => id.endsWith('/playlist_add_check.ts') ? `export default '<path d="M18 13h-5v5c0 .55-.45 1-1 1s-1-.45-1-1v-5H6c-.55 0-1-.45-1-1s.45-1 1-1h5V6c0-.55.45-1 1-1s1 .45 1 1v5h5c.55 0 1 .45 1 1s-.45 1-1 1z"/>';` : null
};

export default defineConfig({
  root: here('.'),
  plugins: [plusIcon, tailwindcss(), svelte({ configFile: false, compilerOptions: { runes: true } }), singleFile],
  resolve: {
    alias: [
      { find: '#lib/contexts/component/index.ts', replacement: stub('contexts') },
      { find: '#lib/contexts/app/index.ts', replacement: stub('contexts') },
      { find: '#lib/contexts/admin/index.ts', replacement: stub('contexts') },
      { find: /^#lib\//, replacement: `${lib}/` },
      { find: '@sveltejs/kit', replacement: stub('kit') },
      { find: /^\$app\/.*/, replacement: stub('kit') }
    ]
  },
  build: { assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { codeSplitting: false } } }
});
