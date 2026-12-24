/**
 * Answer a document request for the "email sent" page with a redirect to the login page, which sends a signed-in user on to the home. A client-side navigation to the page is left to the page. See `emailSentLoad`.
 */

import { emailSentLoad } from '#lib/auth/entryFlow/emailSentLoad.ts';
import { browser } from '$app/env';

export const load = emailSentLoad({ loginRoute: 'AdminAppLogin', inBrowser: () => browser });
