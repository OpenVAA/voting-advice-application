<!--@component The joined language fields of the updated `Input` (its `MultilingualTextPart`), with a variant for it: `row` puts the languages side by side where the fields have room, by a container query, and one below the other where not. `headed`: a header row names the languages while they are side by side, so the fields need not. -->
<script lang="ts">
  type Locale = { code: string; name: string };
  let { id, label, locales, value, multiline = false, row = false, headed = false, readonly = false, required, describedBy, invalid = false, placeholder, onWrite, onKey, onPaste, onclick }: {
    id: string;
    label: string;
    locales: Array<Locale>;
    value: Record<string, string>;
    multiline?: boolean;
    row?: boolean;
    headed?: boolean;
    readonly?: boolean;
    /** The language that must be filled. */
    required?: string;
    describedBy?: string;
    invalid?: boolean;
    placeholder?: string;
    onWrite?: (code: string, text: string) => void;
    onKey?: (e: KeyboardEvent, code: string) => void;
    onPaste?: (e: ClipboardEvent, column: number) => void;
    onclick?: () => void;
  } = $props();
</script>

<div class="joined">
  <div class="joined-fields n{locales.length}" class:beside={row} class:headed class:many={locales.length > 1}>
    {#each locales as l, i (l.code)}
      {@const shared = { id: `${id}-${l.code}`, lang: l.code, readonly, placeholder, onclick, value: value[l.code] ?? '', 'aria-label': locales.length > 1 ? `${label}, ${l.name}` : label, 'aria-describedby': describedBy, 'aria-invalid': invalid || undefined, 'aria-required': l.code === required || undefined }}
      <div class="joined-field" class:empty={placeholder && !value[l.code]?.trim()}>
        <span class="small-label" aria-hidden="true">{l.name}</span>
        {#if multiline}
          <textarea {...shared} class="vaa-control-edge" rows="3" oninput={(e) => onWrite?.(l.code, e.currentTarget.value)}></textarea>
        {:else}
          <input {...shared} class="vaa-control-edge" oninput={(e) => onWrite?.(l.code, e.currentTarget.value)} onkeydown={(e) => onKey?.(e, l.code)} onpaste={(e) => onPaste?.(e, i)} />
        {/if}
      </div>
    {/each}
  </div>
</div>
