<!--
  Fixture INPUT for `node scripts/assert-admin-literals.mjs --self-test`.

  NOT compiled, NOT imported, NOT linted, NOT formatted (see .prettierignore). Its sibling
  `assert-admin-literals.expected.svelte.violations` is the exact list of findings the guard must report against this file.

  A line `<!-- @as <path> -->` makes the guard treat the lines after it, up to the next such line, as a file at that
  path. These lines sit at the fixture's own path, which is outside the guard's scope, so nothing here is reported:
  <p>Hello</p>
-->

<!-- @as apps/frontend/src/routes/admin/(protected)/fixture/+page.svelte -->
<script lang="ts">
  import { error } from '@sveltejs/kit';
  if (missing) error(404, 'Not found');
  if (broken) error(500, `Internal server error`);
  // error(404, 'A commented-out call');
  if (other) error(404, t('error.404'));
  if (templated) error(500, `${prefix}`);
  if (bare) error(404);
  if (redirecting) redirect(303, 'Somewhere');
  const label = 'Plain text in a script is not markup';
</script>

<!-- POSITIVE: each line below is reported once, with the rule it breaks -->
<p>Save changes</p>
<Button text="Jobs Monitoring" icon="list" />
<input placeholder="Search" />
<img alt="Portrait" src="/x.png" />
<span aria-label="Close dialog">×</span>
<Field label="Name {suffix}" />
{#if open}
  <span>Open</span>
{:else}
  {#each items as item}{item} items{/each}
{/if}
{#snippet row()}<span>Row</span>{/snippet}
<StatusBanner message="Saved" />
<FormActions submitLabel="Save" />
<ConfirmDialog confirmLabel="Delete" />
<CheckboxGroup legend="Questions" />

<!-- NEGATIVE: nothing below is reported -->
<Button text={t('adminApp.jobs.title')} icon="list" />
<StatusBanner message={t('adminApp.common.saved')} />
<p>{t('adminApp.common.save')}</p>
<p>   </p>
<p>— · : ( ) 1 / 2 %</p>
<p>{count} ×</p>
<Icon name="list" variant="secondary" />
<div class="flex gap-md" data-testid="admin-fixture" id="fixture" role="status"></div>
<a href="/admin/questions" rel="noopener">{t('adminApp.questions.title')}</a>
<p>A</p>
<!-- <p>A commented-out paragraph</p> -->
<style>
  .label::after {
    content: 'Styled text';
  }
</style>

<!-- @as apps/frontend/src/routes/admin/(protected)/fixture/+page.server.ts -->
import { error } from '@sveltejs/kit';
export function load() {
  if (missing) error(404, 'Not found');
  if (broken)
    error(
      500,
      "Internal server error"
    );
  /* error(500, 'In a block comment'); */
  if (fine) error(404, t('error.404'));
  console.error(500, 'Not a kit error call');
  log.error(500, 'Not a kit error call');
  const url = 'https://example.org'; error(503, t('error.default'));
}

<!-- @as apps/frontend/src/lib/admin/components/dialog/FixtureDialog.svelte -->
<p>Kit text is scanned too</p>

<!-- @as apps/frontend/src/routes/admin/(protected)/fixture/page.server.test.ts -->
error(404, 'Tests are not scanned');

<!-- @as apps/frontend/src/routes/(voters)/fixture/+page.svelte -->
<p>Outside the scope</p>
