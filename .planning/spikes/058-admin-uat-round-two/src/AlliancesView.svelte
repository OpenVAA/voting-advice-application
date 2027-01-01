<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import DataTable from './DataTable.svelte';
  import Page from './Page.svelte';
  import type { Go } from './guard.svelte';
  import type { Column } from './types';

  type Alliance = { id: string; name: string; parties: string; district: string };
  let { go }: { go: Go } = $props();
  const columns: Array<Column<Alliance>> = [
    { id: 'name', header: 'Name', cell: text, value: (a) => a.name, main: true },
    { id: 'parties', header: 'Parties', cell: text, value: (a) => a.parties, hideBelow: 'sm' },
    { id: 'district', header: 'Constituency', cell: text, value: (a) => a.district, hideBelow: 'sm' },
    { id: 'confirmed', header: 'Confirmed', cell: text, value: () => '' }
  ];
</script>

{#snippet text(a: Alliance)}{a.name}{/snippet}
{#snippet empty()}No alliances yet. <button class="text-button">Add the first one</button>{/snippet}

<Page view="alliances" back={{ label: 'Home', run: () => go('home') }} title="Alliances" intro="Parties that stand together in a constituency.">
  {#snippet actions()}<Button variant="main" class="w-auto" icon="add" iconPos="left" text="Add alliance" />{/snippet}
  <div class="wide flow"><DataTable label="Alliances" noun={['alliance', 'alliances']} rows={[] as Array<Alliance>} rowId={(a) => a.id} rowName={(a) => a.name} {columns} actions={() => []} {empty} /></div>
</Page>
