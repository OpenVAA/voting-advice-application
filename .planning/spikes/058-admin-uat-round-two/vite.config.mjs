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

/** The app's image input with the upload icon for choosing another picture, as asked, without changing the app. */
const uploadIcon = {
  name: 'upload-icon',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/ImagePart.svelte')) return;
    if (!code.includes("url ? 'sync'")) this.error('The icon of ImagePart has changed.');
    return code.replace("url ? 'sync'", "url ? 'upload'");
  }
};

export default defineConfig({
  root: here('.'),
  plugins: [uploadIcon, tailwindcss(), svelte({ configFile: false, compilerOptions: { runes: true } }), singleFile],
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
