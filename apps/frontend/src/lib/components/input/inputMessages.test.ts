/**
 * The messages of `Input` and its parts, where a rule binds a message to its parameters.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** `apps/frontend`. */
const FRONTEND_ROOT = join(__dirname, '..', '..', '..', '..');

/** `apps/frontend/messages`. */
const MESSAGES_ROOT = join(FRONTEND_ROOT, 'messages');

const BASE_LOCALE = (
  JSON.parse(readFileSync(join(FRONTEND_ROOT, 'project.inlang', 'settings.json'), 'utf8')) as { baseLocale: string }
).baseLocale;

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
  // `translations.test.ts` holds every other locale to the base locale's placeholders.
  it('use every parameter of the position, limit and announcement messages in the base locale', () => {
    const { input, multipleTextInput } = messagesOf(BASE_LOCALE);
    const expected: Array<[string | undefined, Array<string>]> = [
      [input.itemPosition, ['position', 'count']],
      [input.optionAdded, ['option', 'selection']],
      [input.optionRemoved, ['option', 'selection']],
      [input.optionMoved, ['option', 'position', 'count']],
      [input.selectedOptions, ['options']],
      [input.noneSelected, []],
      [input.numberRange, ['min', 'max']],
      [input.numberMin, ['min']],
      [input.numberMax, ['max']],
      [input.selectAtMost, ['max']],
      [input.selectionLimitReached, ['max']],
      [multipleTextInput.itemMoved, ['position', 'count']],
      [multipleTextInput.itemRemoved, ['position']],
      [multipleTextInput.namedItemMoved, ['text', 'position', 'count']],
      [multipleTextInput.namedItemRemoved, ['text']]
    ];
    for (const [message, parameters] of expected) {
      expect(message, `a message of ${BASE_LOCALE} is missing`).toBeTruthy();
      for (const parameter of parameters) expect(message).toContain(`{${parameter}}`);
    }
  });
});
