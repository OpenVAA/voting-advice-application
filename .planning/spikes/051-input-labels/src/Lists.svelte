<script lang="ts">
  import { Input } from '#lib/components/input/index.ts';
  import { OpinionQuestionInput } from '#lib/components/questions/index.ts';
  import { bed } from './bed.svelte';
  import Case from './Case.svelte';
  import { PORTRAIT, question } from './data';

  const options = ['Finnish', 'Swedish', 'English', 'Northern Sámi', 'Estonian'].map((label, i) => ({ id: `c${i}`, label }));
  const themes = [{ en: 'Public transport', fi: 'Joukkoliikenne' }, { en: 'Schools', fi: 'Koulut' }, { en: 'Affordable housing', fi: 'Kohtuuhintainen asuminen' }];
</script>

<Case title="Opinion question: rank them all" note={bed.knobs.clear === 'none' ? 'Without the ✕ a page needs its own way to delete the answer. The candidate page has none today.' : undefined}>
  {#snippet children()}
    <OpinionQuestionInput question={question('order')} answer={{ value: ['c1', 'c0'] }} onShadedBg />
  {/snippet}
</Case>
<Case title="Opinion question: rank up to three">
  {#snippet children()}
    <OpinionQuestionInput question={question('top')} answer={{ value: ['c1', 'c4'] }} onShadedBg />
  {/snippet}
</Case>
<Case title="Choose several">
  {#snippet children()}
    <div class="gap-lg flex flex-col">
      <Input type="select-multiple" label="Languages, best first" {options} ordered value={['c0', 'c2', 'c3']} onShadedBg />
      <Input type="select-multiple" label="Languages, in no order" {options} value={['c0', 'c2']} onShadedBg />
      <Input type="select-multiple" label="Languages, nothing chosen" {options} required onShadedBg />
      <Input type="select-multiple" label="Languages, best first, nothing chosen" {options} ordered required onShadedBg />
      <Input type="select-multiple" label="Languages, all chosen" options={options.slice(0, 3)} ordered value={['c2', 'c0', 'c1']} onShadedBg />
      <Input type="select-multiple" label="Languages, at most two" {options} ordered maxItems={2} value={['c0', 'c2']} onShadedBg />
      <Input type="select-multiple" label="Languages, locked" {options} ordered value={['c0', 'c2']} locked onShadedBg />
    </div>
  {/snippet}
</Case>
<Case title="Several short texts" note="Press a text to edit it: its buttons make room for it.">
  {#snippet children()}
    <div class="gap-lg flex flex-col">
      <Input type="multiple-text" label="Main themes" value={themes.map((x) => x.en)} onShadedBg />
      <Input type="multiple-text" label="Main themes, empty and required" required onShadedBg />
      <Input type="multiple-text" label="Main themes, locked" value={['Schools', 'Parks']} locked onShadedBg />
    </div>
  {/snippet}
</Case>
<Case title="Several short texts in many languages" note="While the translations are shown the rows have no buttons.">
  {#snippet children()}
    <Input type="multiple-text-multilingual" label="Main themes" value={themes} onShadedBg />
  {/snippet}
</Case>
<Case title="Pictures and yes or no">
  {#snippet children()}
    <div class="gap-lg flex flex-col">
      <Input type="image" label="Portrait, none yet" required onShadedBg />
      <Input type="image" label="Portrait, locked" value={{ url: PORTRAIT }} locked onShadedBg />
      <Input type="boolean" label="I am standing for the first time" value={true} onShadedBg />
      <Input type="boolean" label="I am a member of the council" value={false} onShadedBg />
      <Input type="boolean" label="Locked" value={true} locked onShadedBg />
    </div>
  {/snippet}
</Case>
