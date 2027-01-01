import { redirect } from '@sveltejs/kit';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';

/** The two-step sign-in is a section of the user's own settings: the address it had leads there. */
export function load({ params }) {
  redirect(
    307,
    `${buildRoute({ route: 'AdminAppUserSettings', locale: getLocale(), project: params.project })}#two-step`
  );
}
