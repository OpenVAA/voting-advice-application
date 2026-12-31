<!--@component The image `Input` with tools for the picture in it. A quarter turn is one press in the field; cropping and taking the background away are in a dialog. `tools` says which of them the field has. -->
<script lang="ts">
  import { untrack } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import PictureEditor from './PictureEditor.svelte';
  import { load, render, turnCrop, UNTOUCHED } from './picture';
  import type { Edits } from './picture';

  let { id, label, hint, tools, value = $bindable() }: { id: string; label: string; hint?: string; tools: Array<'rotate' | 'crop' | 'background'>; /** The picture's address. */ value: string } = $props();
  /** The chosen file, from which every edit is drawn, and what is done to it. */
  let source = $state.raw(untrack(() => value));
  let edits = $state.raw<Edits>(UNTOUCHED);
  let drawn = untrack(() => value);
  let editor: PictureEditor | undefined = $state();
  let mounted = $state(0);
  const worked = $derived(tools.includes('crop') || tools.includes('background'));

  // A value from outside, such as after Cancel, is a new picture.
  $effect(() => {
    if (value === drawn) return;
    [source, edits, drawn] = [value, UNTOUCHED, value];
    mounted++;
  });
  async function apply(next: Edits) {
    edits = next;
    value = drawn = next === UNTOUCHED ? source : render(await load(source), next);
  }
  function choose(image: unknown) {
    const { url } = (image ?? {}) as { url?: string };
    if (!url || url === value) return;
    [source, edits, drawn, value] = [url, UNTOUCHED, url, url];
  }
  function remove() {
    [source, edits, drawn, value] = ['', UNTOUCHED, '', ''];
    mounted++;
  }
</script>

{#snippet actions()}
  {#if value}
    {#if tools.includes('rotate')}<button type="button" class="more picture-tool" aria-label="Turn the picture to the right" title="Turn to the right" onclick={() => apply({ ...edits, turns: (edits.turns + 1) % 4, crop: turnCrop(edits.crop) })}><svg viewBox="0 0 24 24" width="24" aria-hidden="true"><path d="M4.64 19.37c3.03 3.03 7.67 3.44 11.15 1.25l-1.46-1.46c-2.66 1.43-6.04 1.03-8.28-1.21-2.73-2.73-2.73-7.17 0-9.9C7.42 6.69 9.21 6.03 11 6.03V9l4-4-4-4v3.01c-2.3 0-4.61.87-6.36 2.63-3.52 3.51-3.52 9.21 0 12.73zM11 13l6 6 6-6-6-6-6 6zm6 3.17L13.83 13 17 9.83 20.17 13 17 16.17z" /></svg></button>{/if}
    {#if worked}<button type="button" class="more picture-tool" aria-label="Edit the picture" title={tools.includes('background') ? 'Crop or remove the background' : 'Crop'} onclick={() => editor?.open()}><svg viewBox="0 0 24 24" width="24" aria-hidden="true"><path d="M17 15h2V7c0-1.1-.9-2-2-2H9v2h8v8zM7 17V1H5v4H1v2h4v10c0 1.1.9 2 2 2h10v4h2v-4h4v-2H7z" /></svg></button>{/if}
    <Button type="button" icon="trash" variant="icon" color="warning" tight text="Remove: {label}" onclick={remove} />
  {/if}
{/snippet}

{#key mounted}<Input type="image" {id} {label} info={hint} accept="image/jpeg, image/png, image/webp" fit="contain" value={value ? { url: value } : null} onChange={choose} imageAction={actions} />{/key}
{#if worked && value}<PictureEditor bind:this={editor} {source} {edits} background={tools.includes('background')} onDone={apply} />{/if}
