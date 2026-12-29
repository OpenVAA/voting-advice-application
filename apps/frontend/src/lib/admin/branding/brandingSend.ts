/**
 * How the forms of the branding page call the Commands: each form builds the payload of its Command from its props and its fields, and the page sends it.
 */

import type { BRANDING_COMMANDS } from '#lib/commands/admin/branding.ts';
import type { CommandFormOptions, CommandPayload, CommandResult } from '#lib/commands/index.ts';
import type { BrandingActionFailure, BrandingActionSuccess } from './brandingAction.type';

/** The Commands on the branding, by which the page tells its forms apart. */
export type BrandingCommand = keyof typeof BRANDING_COMMANDS;

type BrandingPayloads = { [K in BrandingCommand]: CommandPayload<(typeof BRANDING_COMMANDS)[K]> };

/** What a Command on the branding is given. */
export type BrandingPayload<TCommand extends BrandingCommand = BrandingCommand> = BrandingPayloads[TCommand];

/** What `commandForm` is given for a form of the branding page. */
export type BrandingFormOptions = CommandFormOptions<BrandingActionSuccess, BrandingActionFailure>;

/**
 * Give a form of the branding page its Command, and what makes the Command's payload of the form's fields when it is sent: `undefined` for colours that make no theme.
 */
export type BrandingSend = <TCommand extends BrandingCommand>(
  command: TCommand,
  payloadOf: (fields: FormData) => BrandingPayload<TCommand> | undefined
) => BrandingFormOptions;

/**
 * Call a Command on the branding.
 * @param commands - The Admin App's Commands.
 * @param command - The Command.
 * @param payload - The payload a form built, or `undefined` for fields that make none, which are refused as `invalid` without a call.
 */
export async function sendBranding<TCommand extends BrandingCommand>(
  commands: {
    readonly [K in BrandingCommand]: (
      payload: BrandingPayloads[K]
    ) => Promise<CommandResult<BrandingActionSuccess, BrandingActionFailure>>;
  },
  command: TCommand,
  payload: BrandingPayload<TCommand> | undefined
): Promise<CommandResult<BrandingActionSuccess, BrandingActionFailure>> {
  return payload ? commands[command](payload) : { type: 'failure', status: 400, data: { type: 'invalid' } };
}

/** The text fields of a form by name, without its files. */
export function textFieldsOf(form: FormData): Record<string, string> {
  return Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

/** The files chosen in a form by the names of their inputs. An input without a file posts an empty one, which is left out. */
export function filesOf(form: FormData): Record<string, File> {
  return Object.fromEntries(
    [...form].filter((entry): entry is [string, File] => entry[1] instanceof File && entry[1].size > 0)
  );
}

/** The alt texts of a form by locale, from the fields `alt.<code>`. */
export function altOf(form: FormData): Record<string, string> {
  return Object.fromEntries(
    Object.entries(textFieldsOf(form))
      .filter(([name]) => name.startsWith('alt.'))
      .map(([name, text]) => [name.slice('alt.'.length), text])
  );
}
