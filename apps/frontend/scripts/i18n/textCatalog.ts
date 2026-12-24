import fs from 'node:fs';
import path from 'node:path';
import { icuTemplateOf } from './icuTemplate.ts';
import { readLocaleCatalog } from './messageCatalog.ts';
import {
  ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
  ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
  ADMIN_RECOVERY_MAIL_TEMPLATES,
  ADMIN_SIGN_IN_MAIL_TEMPLATES,
  ANNOUNCEMENT_MAIL_TEMPLATES,
  APP_NAME_KEY,
  MAX_APP_NAME_LENGTH,
  MAX_SENTENCE_LENGTH,
  MAX_SUBJECT_LENGTH,
  RECOVERY_MAIL_TEMPLATES,
  REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES,
  SIGN_IN_MAIL_TEMPLATES
} from '../../../supabase/supabase/functions/_shared/mailTemplates.ts';
import type { CatalogText, TextCatalog } from '../../src/lib/admin/texts/catalog.type.ts';

/** The shipped sentences of each account mail, by the name its overrides carry. */
const MAIL_TEMPLATES: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, string>>>>>> = {
  signIn: SIGN_IN_MAIL_TEMPLATES,
  recovery: RECOVERY_MAIL_TEMPLATES,
  addressConfirmation: ADDRESS_CONFIRMATION_MAIL_TEMPLATES,
  adminSignIn: ADMIN_SIGN_IN_MAIL_TEMPLATES,
  adminRecovery: ADMIN_RECOVERY_MAIL_TEMPLATES,
  announcement: ANNOUNCEMENT_MAIL_TEMPLATES,
  addressChangeNotice: ADDRESS_CHANGE_NOTICE_MAIL_TEMPLATES,
  requestOutcomeNotice: REQUEST_OUTCOME_NOTICE_MAIL_TEMPLATES
};

/**
 * Reads every text of the applications that a project can reword: the messages of the compiled inlang project, a deployment's own rewordings and additions included, and the sentences of the account mails.
 * @param frontendDir - The absolute path of `apps/frontend`.
 * @param project - The inlang project that is compiled, relative to `frontendDir`.
 * @returns The texts, in the order of the catalogue files, the mails last.
 */
export function readTextCatalog(frontendDir: string, project: string): TextCatalog {
  const projectDir = path.resolve(frontendDir, project);
  const settings = JSON.parse(fs.readFileSync(path.join(projectDir, 'settings.json'), 'utf8'));
  const locales: Array<string> = settings.locales;
  const catalog: TextCatalog = {};
  function add(key: string, locale: string, text: string, rest: Omit<CatalogText, 'shipped'> = {}): void {
    catalog[key] ??= { shipped: {}, ...rest };
    catalog[key].shipped[locale] = text;
  }

  for (const locale of locales) {
    const messages = readLocaleCatalog({
      frontendDir: path.dirname(projectDir),
      locale,
      pathPatterns: settings['plugin.inlang.messageFormat'].pathPattern
    });
    for (const [key, message] of Object.entries(messages)) add(key, locale, icuTemplateOf(message));
  }
  // The app name is also the start of every account mail's subject.
  Object.assign(catalog[APP_NAME_KEY] ?? {}, { maxLength: MAX_APP_NAME_LENGTH, singleLine: true });

  for (const [mail, byLocale] of Object.entries(MAIL_TEMPLATES))
    for (const locale of locales)
      for (const [part, text] of Object.entries(byLocale[locale] ?? {}))
        add(`accountAccess.${mail}.${part}`, locale, text, {
          plain: true,
          ...(part === 'subject'
            ? { maxLength: MAX_SUBJECT_LENGTH, singleLine: true }
            : { maxLength: MAX_SENTENCE_LENGTH })
        });
  return catalog;
}

/**
 * The files {@link readTextCatalog} reads from the frontend.
 * @param frontendDir - The absolute path of `apps/frontend`.
 * @param project - The inlang project that is compiled, relative to `frontendDir`.
 */
export function textCatalogFiles(frontendDir: string, project: string): Array<string> {
  const projectDir = path.resolve(frontendDir, project);
  const settings = JSON.parse(fs.readFileSync(path.join(projectDir, 'settings.json'), 'utf8'));
  return (settings['plugin.inlang.messageFormat'].pathPattern as Array<string>).flatMap((pattern) =>
    (settings.locales as Array<string>).map((locale) =>
      path.resolve(path.dirname(projectDir), pattern.replaceAll('{locale}', locale))
    )
  );
}
