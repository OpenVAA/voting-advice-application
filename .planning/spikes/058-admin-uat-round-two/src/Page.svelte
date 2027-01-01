<!--@component The frame of every page. The page takes the whole width; its title, introduction and buttons are centred below each other, and its content stands in a centred column of the reading width, except what is marked `wide`, such as a table. `tools` are icon buttons after the page's `actions`, or buttons with their text where `worded`; on a narrow screen they are in a “…” menu. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import Adaptive from './Adaptive.svelte';
  import More from './More.svelte';
  import type { Snippet } from 'svelte';
  import type { Item } from './types';

  let { back, title, intro, actions, tools, bar, children }: { back?: { label: string; run: () => void }; title: string; intro?: string; actions?: Snippet; tools?: Array<Item & { icon: NonNullable<Item['icon']>; worded?: boolean }>; bar?: Snippet; children: Snippet } = $props();
</script>

<div class="frame">
  <div class="page">
    <div class="page-head wide">
      {#if back}<button class="back" onclick={back.run}><Icon name="previous" size="sm" />{back.label}</button>{/if}<h1 tabindex="-1">{title}</h1>{#if intro}<p>{intro}</p>{/if}
      {#if actions}<div class="page-actions adapts">{@render actions()}
        {#if tools}
          <span class="tools">{#each tools as tool (tool.label)}
            {#if tool.worded}<Adaptive mode="full" icon={tool.icon} text={tool.label} tone="primary" onclick={tool.run} />{:else}<button class="more" aria-label={tool.label} title={tool.label} onclick={tool.run}><Icon name={tool.icon} /></button>{/if}
          {/each}</span>
          <span class="tools-menu"><More label="More actions" items={tools} /></span>
        {/if}
      </div>{/if}
    </div>
    {@render children()}
  </div>
  {@render bar?.()}
</div>
