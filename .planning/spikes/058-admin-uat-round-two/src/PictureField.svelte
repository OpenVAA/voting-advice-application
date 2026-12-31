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
    {#if tools.includes('rotate')}<button type="button" class="more picture-tool" aria-label="Turn the picture to the right" title="Turn to the right" onclick={() => apply({ ...edits, turns: (edits.turns + 1) % 4, crop: turnCrop(edits.crop) })}><svg viewBox="0 -960 960 960" width="24" fill="currentColor" aria-hidden="true"><path d="M604-160H310q-28.87 0-49.44-20.56Q240-201.13 240-230v-344q0-13.5 9.5-21.75t20.65-8.25q11.85 0 20.85 8.78 9 8.78 9 21.22v354h304l-62-62q-5-5-7-10.5t-2-11q0-5.5 2-10.5t6.55-10q5.45-5 10.77-7 5.33-2 11-2 5.68 0 10.68 2t10 7l114 113q5 5 7 10.09t2 10.91q0 5-2 10.5t-7 10.5L584-56q-5 5-10 7t-10.68 2q-5.67 0-11-2Q547-51 542-56t-7-10.5q-2-5.5-2-11t2-10.5q2-5 7-10l62-62Zm116-570v344q0 13.5-9.5 21.75T689.85-356Q678-356 669-364.78q-9-8.78-9-21.22v-354H355l62 62q9 9 9 21.16t-8.61 21Q408-627 395.9-627q-12.1 0-20.9-9L261-749q-5-5-7-10.5t-2-11q0-5.5 2-10.5t7-10l114-113q9-8 21-8.5t21.39 8.5q8.61 9 8.61 21t-9 21l-62 62h295q28.88 0 49.44 20.56T720-730Z" /></svg></button>{/if}
    {#if worked}<button type="button" class="more picture-tool" aria-label="Edit the picture" title={tools.includes('background') ? 'Crop or remove the background' : 'Crop'} onclick={() => editor?.open()}><svg viewBox="0 0 24 24" width="24" aria-hidden="true"><path d="M17 15h2V7c0-1.1-.9-2-2-2H9v2h8v8zM7 17V1H5v4H1v2h4v10c0 1.1.9 2 2 2h10v4h2v-4h4v-2H7z" /></svg></button>{/if}
    <Button type="button" icon="trash" variant="icon" color="warning" tight text="Remove: {label}" onclick={remove} />
  {/if}
{/snippet}

{#key mounted}<Input type="image" {id} {label} info={hint} accept="image/jpeg, image/png, image/webp" fit="contain" value={value ? { url: value } : null} onChange={choose} imageAction={actions} />{/key}
{#if worked && value}<PictureEditor bind:this={editor} {source} {edits} background={tools.includes('background')} onDone={apply} />{/if}
