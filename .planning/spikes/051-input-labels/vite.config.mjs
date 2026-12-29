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

export default defineConfig({
  root: here('.'),
  plugins: [tailwindcss(), svelte({ configFile: false, compilerOptions: { runes: true } }), singleFile],
  resolve: {
    alias: [
      { find: /^#lib\/contexts\/(component|app|admin|contestant|voter)\/index\.ts$/, replacement: stub('contexts') },
      // The app's own components take the switch, which renders today's field or the new one by the pane it stands in.
      { find: '#lib/components/input/index.ts', replacement: here('./src/switch/index.ts') },
      { find: '#lib/components/ranking/index.ts', replacement: here('./src/switch/ranking/index.ts') },
      { find: '#lib/components/passwordSetter/index.ts', replacement: here('./src/switch/passwordSetter/index.ts') },
      { find: /^#lib\//, replacement: `${lib}/` },
      { find: /^#contestant\//, replacement: `${lib}/contestant/` },
      { find: '@sveltejs/kit', replacement: stub('kit') },
      { find: /^\$app\/.*/, replacement: stub('kit') }
    ]
  },
  build: { assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, rollupOptions: { output: { codeSplitting: false } } }
});
