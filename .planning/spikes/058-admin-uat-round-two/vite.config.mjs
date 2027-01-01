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

/** Material's `business`, which the app's icons do not have yet: for the organisation that owns projects. */
const ACCOUNT_ICON = '<path d="M12 7V5c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2h-8zM6 19H4v-2h2v2zm0-4H4v-2h2v2zm0-4H4V9h2v2zm0-4H4V5h2v2zm4 12H8v-2h2v2zm0-4H8v-2h2v2zm0-4H8V9h2v2zm0-4H8V5h2v2zm9 12h-7v-2h2v-2h-2v-2h2v-2h-2V9h7c.55 0 1 .45 1 1v8c0 .55-.45 1-1 1zm-1-8h-2v2h2v-2zm0 4h-2v2h2v-2z"/>';

/** What the round needs of the app's components, without changing the app: the upload icon for choosing another picture, a place at the end of a chosen option's row, and one more icon. */
const CHANGES = [
  ['/ImagePart.svelte', "url ? 'sync'", "url ? 'upload'"],
  ['/SelectMultiplePart.svelte', "import { tick } from 'svelte';", "import { getContext, tick } from 'svelte';\n  const optionAction = getContext('option-action');"],
  ['/SelectMultiplePart.svelte', '{#if !disabled}\n              <RowButtons', '{#if optionAction}{@render optionAction(option)}{/if}\n            {#if !disabled}\n              <RowButtons'],
  ['/Icon.svelte', "    // Validate name and split path", `    if (name === 'account') return void (svgElement.innerHTML = '${ACCOUNT_ICON}');\n    // Validate name and split path`]
];
const changedComponents = {
  name: 'changed-components',
  enforce: 'pre',
  transform(code, id) {
    let next = code;
    for (const [, from, to] of CHANGES.filter(([file]) => id.endsWith(file))) {
      if (!next.includes(from)) this.error(`Not found: ${from}`);
      next = next.replace(from, to);
    }
    return next === code ? undefined : next;
  }
};

export default defineConfig({
  root: here('.'),
  plugins: [changedComponents, tailwindcss(), svelte({ configFile: false, compilerOptions: { runes: true } }), singleFile],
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
