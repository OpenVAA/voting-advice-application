import { deserialize } from '$app/forms';
import type { ActionResult } from '$app/forms';

/**
 * Post a form action of the page shown, without a form.
 * @param action - The action's name.
 * @param fields - The fields to post.
 * @returns What the action answered, or null when the request itself failed.
 */
export async function postAction(action: string, fields: Record<string, string | Blob>): Promise<ActionResult | null> {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, value);
  try {
    const response = await fetch(`?/${action}`, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
    return deserialize(await response.text());
  } catch {
    return null;
  }
}
