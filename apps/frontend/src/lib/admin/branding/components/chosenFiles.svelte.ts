import { tick } from 'svelte';

/**
 * Whether a save form holds a chosen file. A file input keeps what is chosen outside Svelte's state, so the form is read again on `check` and for every new version.
 * @param form - The save form.
 * @param version - The version of the stored branding the form saves over.
 */
export function createChosenFiles(
  form: () => HTMLFormElement | undefined,
  version: () => unknown
): { readonly any: boolean; check: () => Promise<void> } {
  let any = $state(false);

  async function check(): Promise<void> {
    await tick();
    any = [...(form()?.elements ?? [])].some(
      (element) => element instanceof HTMLInputElement && element.type === 'file' && !!element.files?.length
    );
  }

  $effect(() => {
    version();
    void check();
  });

  return {
    get any() {
      return any;
    },
    check
  };
}
