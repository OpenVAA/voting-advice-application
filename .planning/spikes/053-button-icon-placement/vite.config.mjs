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
        html.source = html.source.replace(/<script type="module"[^>]*src="[^"]*"><\/script>/, '').replace('</body>', () => `<script type="module">${file.code.replaceAll('</script', '<\\/script')}</script>\n</body>`);
      } else if (name.endsWith('.css')) {
        html.source = html.source.replace(/<link rel="stylesheet"[^>]*href="\/?(\.\/)?assets[^>]*>/, () => `<style>${file.source}</style>`);
      }
      delete bundle[name];
    }
  } }
};

/** Every use of the app's Button, also inside its other components, goes through the switch in `src/ButtonSwitch.svelte`. */
const switchButton = {
  name: 'switch-button',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!/Button\.svelte$/.test(source) || importer?.includes('053-button-icon-placement')) return;
    const found = await this.resolve(source, importer, { ...options, skipSelf: true });
    if (found?.id.endsWith('/components/button/Button.svelte')) return here('./src/ButtonSwitch.svelte');
  }
};

export default defineConfig({
  root: here('.'),
  plugins: [switchButton, tailwindcss(), svelte({ configFile: false, compilerOptions: { runes: true } }), singleFile],
  resolve: {
    alias: [
      { find: '#lib/contexts/component/index.ts', replacement: stub('contexts') },
      { find: '#lib/contexts/app/index.ts', replacement: stub('contexts') },
      { find: '#lib/contexts/voter/index.ts', replacement: stub('contexts') },
      { find: /^#lib\//, replacement: `${lib}/` },
      { find: '@sveltejs/kit', replacement: here('../048-answer-table-test-bed/src/stubs/kit.ts') },
      { find: /^\$app\/.*/, replacement: here('../048-answer-table-test-bed/src/stubs/kit.ts') }
    ]
  },
  build: { assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { codeSplitting: false } } }
});
