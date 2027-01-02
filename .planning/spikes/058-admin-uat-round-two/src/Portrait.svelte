<!--@component A drawn portrait, a party's coloured initials, or the initials of who has neither. -->
<script lang="ts">
  let { name, color, initials, src }: { /** A chosen picture, in place of the drawn one. */ src?: string; name: string; color?: string; initials?: string } = $props();
  const letters = $derived(initials ?? name.split(', ').reverse().map((w) => w[0]).join(''));
</script>

{#if src}<img class="portrait" class:logo={initials} {src} alt="" />
{:else if initials || !color}<span class="portrait" class:plain={!color} style:background={color} aria-hidden="true">{letters}</span>
{:else}<svg class="portrait" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" fill="color-mix(in oklab, {color} 25%, white)" /><circle cx="20" cy="16" r="7.5" fill={color} /><path d="M5 42c0-11 7-16 15-16s15 5 15 16z" fill={color} /></svg>{/if}
