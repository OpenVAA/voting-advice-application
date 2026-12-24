/**
 * The Edge file `tests/scripts/e2e-run.sh` writes for the functions it serves, as a list of lines.
 *
 * Pure: the wrapper's generator reads the template and the test keys and writes the joined lines; nothing here touches a file or the environment.
 */

/** What the Edge file is built from. */
export interface EdgeEnvInput {
  /** The lines of the tracked `apps/supabase/supabase/functions/.env.example`. */
  template: ReadonlyArray<string>;
  /** The project the suite seeds, which the functions serve in single mode. */
  projectId: string;
  /** The dev server's origin. */
  siteUrl: string;
  /** The browser-facing origin of the Supabase API, which a mailed logo is fetched from. */
  assetsUrl: string;
  /** Where the edge runtime fetches the identity provider's signing keys. */
  jwksUri: string;
  /** The secret the frontend server proves itself to `identity-callback` with. */
  serverSecret: string;
  /** The mock identity provider's constants. */
  provider: { decryptionJwks: unknown; clientId: string; issuer: string };
  /** Given when the functions run in host mode (`PLAYWRIGHT_EDGE_HOST_MODE`): the Admin App's origin. */
  hostMode?: { adminOrigin: string };
}

/**
 * The lines of the generated Edge file, in order: the identity provider's entries, `PUBLIC_PROJECT_ID`, `SITE_URL`, `ASSETS_URL`, then `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `FUNCTIONS_SECRET_KEY_NAME` and `FUNCTIONS_PUBLISHABLE_KEY_NAME` from the template. In host mode the same list is followed by `PROJECT_RESOLUTION=host`, `ADMIN_ORIGIN` and the template's `MAIL_REPLY_TO` line.
 *
 * @param input - What the file is built from
 * @returns The lines, without line ends
 * @throws Error when the template lacks a line the list copies
 */
export function edgeEnvLines(input: EdgeEnvInput): Array<string> {
  const { template, provider, hostMode } = input;
  const lines = [
    'IDENTITY_PROVIDER_TYPE=idura-ftn',
    `IDENTITY_PROVIDER_DECRYPTION_JWKS=${JSON.stringify(provider.decryptionJwks)}`,
    `IDENTITY_PROVIDER_JWKS_URI=${input.jwksUri}`,
    `IDENTITY_PROVIDER_CLIENT_ID=${provider.clientId}`,
    `IDENTITY_PROVIDER_ISSUER=${provider.issuer}`,
    `IDENTITY_CALLBACK_SERVER_SECRET=${input.serverSecret}`,
    `PUBLIC_PROJECT_ID=${input.projectId}`,
    `SITE_URL=${input.siteUrl}`,
    `ASSETS_URL=${input.assetsUrl}`,
    fromTemplate(template, 'SMTP_HOST'),
    fromTemplate(template, 'SMTP_PORT'),
    fromTemplate(template, 'SMTP_FROM'),
    fromTemplate(template, 'FUNCTIONS_SECRET_KEY_NAME'),
    fromTemplate(template, 'FUNCTIONS_PUBLISHABLE_KEY_NAME')
  ];
  if (!hostMode) return lines;
  return [
    ...lines,
    'PROJECT_RESOLUTION=host',
    `ADMIN_ORIGIN=${hostMode.adminOrigin}`,
    fromTemplate(template, 'MAIL_REPLY_TO')
  ];
}

/**
 * The template's own line for a name, trimmed.
 *
 * @param template - The template's lines
 * @param name - The variable's name
 * @returns The line, `<name>=<value>`
 * @throws Error when the template sets no value for the name
 */
export function fromTemplate(template: ReadonlyArray<string>, name: string): string {
  const line = template.find((l) => l.startsWith(`${name}=`));
  if (!line || line.trim().length === name.length + 1) {
    throw new Error(`the tracked functions template sets no ${name}`);
  }
  return line.trim();
}
