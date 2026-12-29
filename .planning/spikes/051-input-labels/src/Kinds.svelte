<script lang="ts">
  import { Input } from '#lib/components/input/index.ts';
  import Case from './Case.svelte';
  import { PORTRAIT } from './data';

  const options = ['Red', 'Blue', 'Green'].map((label, i) => ({ id: `o${i}`, label }));
  const LONG = 'The full official name of the municipality or the wellbeing services county where you are standing';
  const KINDS: Array<[string, Record<string, unknown>]> = [
    ['text', { value: 'Some text' }],
    ['email', { placeholder: 'name@example.org' }],
    ['url', { value: 'https://example.org' }],
    ['password', { value: 'secret' }],
    ['number', { value: 12, min: 0, max: 60 }],
    ['date', { value: '2027-04-18' }],
    ['boolean', { value: true }],
    ['color', { value: '#2546a8' }],
    ['image', { value: { url: PORTRAIT } }],
    ['image', { label: 'image, empty' }],
    ['select', { options, value: 'o1' }],
    ['select-multiple', { options, value: ['o2'], ordered: true }],
    ['ranking', { options, value: ['o0'] }],
    ['textarea', { value: 'Several lines of text.' }],
    ['textarea-multilingual', { value: { en: 'Several lines of text.' } }],
    ['text-multilingual', { value: { en: 'Some text', fi: 'Tekstiä' } }],
    ['multiple-text', { value: ['One', 'Two'] }],
    ['multiple-text-multilingual', { value: [{ en: 'One', fi: 'Yksi' }] }]
  ];
  const STATES: Array<[string, Record<string, unknown>]> = [
    ['Empty and required', { type: 'text', required: true }],
    ['Locked', { type: 'text', value: 'Cannot be changed', locked: true }],
    ['In error', { type: 'text', value: '???', error: 'Write the name without symbols.' }],
    ['With a help text', { type: 'text', info: 'Shown below the field.' }],
    [LONG, { type: 'text', value: 'Tampere' }],
    [LONG, { type: 'number', required: true }],
    [LONG, { type: 'boolean', value: false }]
  ];
</script>

<Case title="States and a long label">
  {#snippet children()}
    <div class="gap-md flex flex-col">
      {#each STATES as [label, props], i (i)}<Input {label} onShadedBg {...props as any} />{/each}
    </div>
  {/snippet}
</Case>
<Case title="Every kind of field">
  {#snippet children()}
    <div class="gap-md flex flex-col">
      {#each KINDS as [type, props], i (i)}<Input {type} label={type} onShadedBg {...props as any} />{/each}
    </div>
  {/snippet}
</Case>
