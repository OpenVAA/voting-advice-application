<!-- One place of the app, drawn with today's button and with the new one, and what differs between the two, measured. -->
<script lang="ts">
  import { bed } from './bed.svelte';
  import Side from './Side.svelte';
  import type { Snippet } from 'svelte';

  let { app, title, where, note, wide, children }: { app: string; title: string; where: string; note?: string; wide?: boolean; children: Snippet<['today' | 'new']> } = $props();

  let row = $state<HTMLElement>();
  let diff = $state('');
  const sides = $derived(bed.knobs.show === 'both' ? (['today', 'new'] as const) : ([bed.knobs.show] as Array<'today' | 'new'>));

  type Seen = { x: number; w: number; icon: string; h: number };
  function look(side: string): Array<Seen> {
    const pane = row?.querySelector(`[data-side=${side}]`);
    const origin = pane?.getBoundingClientRect().left ?? 0;
    return [...(pane?.querySelectorAll<HTMLElement>('.btn') ?? [])].map((e) => {
      const r = e.getBoundingClientRect();
      const icon = e.querySelector('svg')?.getBoundingClientRect();
      const label = e.querySelector('.uc-first')?.getBoundingClientRect();
      return { x: Math.round(r.left - origin), w: Math.round(r.width), h: Math.round(r.height), icon: !icon || !label ? '-' : icon.bottom <= label.top + 2 ? 'above' : icon.left < label.left ? 'before' : 'after' };
    });
  }

  $effect(() => {
    JSON.stringify(bed.knobs);
    if (sides.length < 2) return void (diff = '');
    const timer = setTimeout(() => {
      const [a, b] = [look('today'), look('new')];
      const count = (f: (x: Seen, y: Seen) => boolean) => a.filter((x, i) => b[i] && f(x, b[i])).length;
      const parts = [
        [count((x, y) => x.icon !== y.icon), 'icon changes side'],
        [count((x, y) => y.w < x.w - 2), 'narrower'],
        [count((x, y) => Math.abs(x.h - y.h) > 2), 'other height']
      ].filter(([n]) => n);
      diff = `${a.length} button${a.length > 1 ? 's' : ''}: ${parts.map(([n, s]) => `${n} ${s}`).join(', ') || 'no difference'}`;
    }, 80);
    return () => clearTimeout(timer);
  });
</script>

{#if bed.knobs.app === 'all' || bed.knobs.app === app}
  <section class="mb-xl" data-case={title}>
    <h2 class="m-0 text-start text-lg">{title}</h2>
    <p class="text-secondary m-0 text-sm">{where}{#if diff}<span data-diff> · {diff}</span>{/if}</p>
    {#if note}<p class="m-0 max-w-xl text-sm">{note}</p>{/if}
    <div bind:this={row} class="mt-sm gap-lg flex flex-wrap items-start">
      {#each sides as side (side)}
        <div class="min-w-0">
          <p class="text-secondary m-0 text-xs font-bold">{side === 'today' ? 'Today' : 'New'}</p>
          <div
            data-side={side}
            dir={bed.knobs.dir}
            class={['pane bg-base-100 p-md max-w-full rounded-lg', bed.knobs.area === 'on' && 'show-area', bed.knobs.edits === 'edited' && side === 'new' && 'edited']}
            style:width="{Math.max(Number(bed.knobs.width), wide ? 560 : 0)}px">
            <Side {side}>{@render children(side)}</Side>
          </div>
        </div>
      {/each}
    </div>
  </section>
{/if}
