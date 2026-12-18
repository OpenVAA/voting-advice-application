<!--
  Fixture INPUT for `node scripts/assert-admin-kit-markup.mjs --self-test`.

  NOT compiled, NOT imported, NOT linted, NOT formatted (see .prettierignore). Its sibling
  `assert-admin-kit-markup.expected.svelte.violations` is the exact list of findings the guard must report against this file.

  A line `<!-- @as <path> -->` makes the guard treat the lines after it, up to the next such line, as a file at that
  path. These lines sit at the fixture's own path, which is outside the guard's scope, so nothing here is reported:
  <button>
-->

<!-- @as apps/frontend/src/routes/admin/(protected)/fixture/+page.svelte -->
<script lang="ts">
  function save() {
    alert('Saved');
  }
  const markupInScript = '<button>';
</script>

<!-- POSITIVE: each tag below is reported once, with the rule it breaks -->
<button type="button" onclick={save}>Save</button>
<a class="btn btn-primary" href="/admin">Back</a>
<Button class="btn-sm" text="Small" />
<div class:btn-ghost={ghost}>Ghost</div>
<select name="election"></select>
<textarea name="reason"></textarea>
<input type="text" name="first" />
<input
  name="consent"
  type="checkbox" />
<input type="text" class="hidden" aria-hidden="true" data-hidden />
<dialog open>Dialog</dialog>
<Modal title="Edit">Body</Modal>
<ModalContainer>Body</ModalContainer>
<p class="bg-red-500">Palette</p>
<p class="text-[#ff0000]">Arbitrary</p>
<p style="color: #a82525">Hex</p>
<p class="text-white">White</p>
<a class={'btn'} href="/admin">Expression btn</a>
<p class={x ? 'text-red-500' : ''}>Expression palette</p>
<p style={`color: #f00`}>Template hex</p>

<!-- NEGATIVE: nothing below is reported -->
<input
  name="id"
  type="hidden"
  value={id} />
<input type="hidden" {name} {value} />
<Input type="text" label="Name" />
<Select options={[]} label="Party" />
<Button type="submit" text="Save" />
<input data-size={a > b} type="hidden" name="size" />
<!-- <button>commented out</button> -->
<a href="#add">Add</a>
<div class="bg-base-200 text-error border-primary bg-neutral" role="alert">Semantic</div>
<p class="alert alert-error">Alert classes are not an alert call</p>
<p class={x ? 'text-error' : 'bg-base-200'} title={'btn bg-red-500'}>Semantic expression; title is not a class</p>

<!-- @as apps/frontend/src/routes/admin/login/+page.svelte -->
<input hidden name="redirectTo" value={redirectTo} />
<input
  name="redirectTo"
  hidden
  value={redirectTo} />

<!-- @as apps/frontend/src/lib/admin/components/dialog/X.svelte -->
<Modal title="Kit">Body</Modal>
<button type="button">Kit button</button>

<!-- @as apps/frontend/src/lib/admin/components/jobs/shared.ts -->
export function abort() {
  window.alert('Failed');
}
