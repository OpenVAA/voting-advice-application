import { expect } from '@playwright/test';
import type { Locator } from '@playwright/test';

/**
 * Assert that a form control shows its label inside the field, as its placeholder: the label names the control, the placeholder is the label's text, and the whole of it fits the room the control leaves for text.
 *
 * @param control - The form control, which has at least one label.
 */
export async function expectLabelInField(control: Locator): Promise<void> {
  await expect(control).toBeVisible();
  const { label, placeholder, textWidth, room } = await control.evaluate((element) => {
    const input = element as HTMLInputElement;
    const style = getComputedStyle(input);
    const canvas = document.createElement('canvas').getContext('2d')!;
    canvas.font = style.font;
    return {
      label: input.labels?.[0]?.textContent?.trim(),
      placeholder: input.placeholder,
      textWidth: canvas.measureText(input.placeholder).width,
      room: input.clientWidth - parseFloat(style.paddingInlineStart) - parseFloat(style.paddingInlineEnd)
    };
  });

  expect(label, 'the control has a label with a text').toBeTruthy();
  await expect(control).toHaveAccessibleName(label!);
  expect(placeholder, "the control's placeholder is its label").toBe(label);
  expect(textWidth, `the label "${label}" fits the field`).toBeLessThanOrEqual(room);
}
