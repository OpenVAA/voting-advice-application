/**
 * The messages of `Input` and its parts in every locale, where a rule binds one message to another or to its parameters.
 *
 * A control whose name differs from its visible text must hold that text (WCAG 2.5.3, Label in Name): a speech-input user says what they see. The translations toggle shows a bare "Hide" while the translations are shown and is then named by `hideTranslationsLabel`.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** `apps/frontend/messages`. */
const MESSAGES_ROOT = join(__dirname, '..', '..', '..', '..', 'messages');

const LOCALES = readdirSync(MESSAGES_ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

type ComponentMessages = {
  components: {
    input: Record<string, string>;
    multipleTextInput: Record<string, string>;
  };
};

function messagesOf(locale: string): ComponentMessages['components'] {
  return (JSON.parse(readFileSync(join(MESSAGES_ROOT, locale, 'components.json'), 'utf8')) as ComponentMessages)
    .components;
}

describe('the messages of Input', () => {
  it('are read for the seven locales', () => {
    expect(LOCALES.sort()).toEqual(['da', 'en', 'et', 'fi', 'fr', 'lb', 'sv']);
  });

  it.each(LOCALES)('name the shown translations toggle by a label that holds its visible text in %s', (locale) => {
    const { input } = messagesOf(locale);

    expect(input.hideTranslationsLabel.toLocaleLowerCase(locale)).toContain(
      input.hideTranslations.toLocaleLowerCase(locale)
    );
  });

  it.each(LOCALES)('use every parameter of the position and announcement messages in %s', (locale) => {
    const { input, multipleTextInput } = messagesOf(locale);
    const expected: Array<[string | undefined, Array<string>]> = [
      [input.itemPosition, ['position', 'count']],
      [input.addOption, ['option']],
      [input.optionAdded, ['option', 'selection']],
      [input.optionRemoved, ['option', 'selection']],
      [input.optionMoved, ['option', 'position', 'count']],
      [input.selectedOptions, ['options']],
      [input.noneSelected, []],
      [multipleTextInput.itemMoved, ['position', 'count']],
      [multipleTextInput.itemRemoved, ['position']],
      [multipleTextInput.namedItemMoved, ['text', 'position', 'count']],
      [multipleTextInput.namedItemRemoved, ['text']]
    ];
    for (const [message, parameters] of expected) {
      expect(message, `a message of ${locale} is missing`).toBeTruthy();
      for (const parameter of parameters) expect(message).toContain(`{${parameter}}`);
    }
    expect(input.selectMultipleHint).toBeTruthy();
  });
});
