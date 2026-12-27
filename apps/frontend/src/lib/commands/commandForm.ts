import { applyAction } from '$app/forms';
import { refreshAll } from '$app/navigation';
import type { ActionResult } from '$app/forms';
import type { CommandResult } from './command.type';

/** What a form gets back when it is sent: a Command's result, or a redirect the page made of it. */
export type CommandFormResult<TSuccess = unknown, TFailure = unknown> =
  CommandResult<TSuccess, TFailure> | { type: 'redirect'; status: number; location: string };

/** What happens around a submission, before the Command is called and once it has answered. */
export type CommandFormSubmit<TSuccess = unknown, TFailure = unknown> = (input: {
  formData: FormData;
  formElement: HTMLFormElement;
  submitter: HTMLElement | null;
  /** Do not call the Command. */
  cancel: () => void;
}) =>
  | void
  | ((answer: {
      result: CommandFormResult<TSuccess, TFailure>;
      /** The default: reset the form and read the page's data again after a success, then give the page the reply as its `form`. */
      update: (options?: { reset?: boolean; refreshAll?: boolean }) => Promise<void>;
    }) => void | Promise<void>);

/** How a form calls a Command. `run` decides what `submit` is told of the Command's reply. */
export type CommandFormOptions<TSuccess = unknown, TFailure = unknown> = {
  /** Read the form's fields into the payload and call the Command. */
  run: (formData: FormData) => Promise<CommandFormResult<TSuccess, TFailure>>;
  submit?: CommandFormSubmit<TSuccess, TFailure>;
};

/**
 * A Svelte action that sends a form as a Command, in the way `enhance` posts one to a form action.
 * @param form - The form.
 * @param initial - See {@link CommandFormOptions}.
 */
export function commandForm<TSuccess = unknown, TFailure = unknown>(
  form: HTMLFormElement,
  initial: CommandFormOptions<TSuccess, TFailure>
) {
  let options = initial;

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    const formData = new FormData(form, event.submitter);
    const sentFrom = location.pathname;
    let cancelled = false;
    const answer = options.submit?.({
      formData,
      formElement: form,
      submitter: event.submitter,
      cancel: () => (cancelled = true)
    });
    if (cancelled) return;
    const result = await options.run(formData);

    async function update({ reset = true, refreshAll: refresh = true } = {}): Promise<void> {
      if (result.type === 'success') {
        // The form may have a field named `reset`.
        if (reset) HTMLFormElement.prototype.reset.call(form);
        if (refresh) await refreshAll();
      }
      // A reply that comes after the user has left belongs to no page.
      if (result.type === 'redirect' || location.pathname === sentFrom) await applyCommandResult(result);
    }
    await (answer ? answer({ result, update }) : update());
  }

  form.addEventListener('submit', handleSubmit);
  return {
    update: (next: CommandFormOptions<TSuccess, TFailure>) => {
      options = next;
    },
    destroy: () => form.removeEventListener('submit', handleSubmit)
  };
}

/**
 * Go to another page once a Command has succeeded, such as that of a row it created.
 * @param result - The Command's result.
 * @param hrefOf - The page, from what the Command answered.
 * @returns A redirect for a success, and any other result as it is.
 */
export function redirectOnSuccess<TSuccess>(
  result: CommandResult<TSuccess, unknown>,
  hrefOf: (data: TSuccess) => string
): CommandFormResult {
  return result.type === 'success' ? { type: 'redirect', status: 303, location: hrefOf(result.data) } : result;
}

/**
 * Give the page a Command's reply as its `form`, or follow a redirect, or show the error page.
 * @param result - The result.
 */
function applyCommandResult(result: CommandFormResult): Promise<void> {
  return applyAction({ location: location.pathname + location.search, ...result } as ActionResult);
}
