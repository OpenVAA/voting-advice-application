/**
 * The mail that tells an account's owner that its password, its sign-in address or its two-step sign-in changed, in every mail locale, and the flow that sends it. The mail holds no link, and a project cannot override its sentences.
 *
 * Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest.
 *
 * The flow, in order: the caller must present a service-role key, compared in constant time, before the body is read; the body names one notice; the claim decides whether a mail goes out, to which address, and names the one project of the account when it has one. The mail is sent as that project when the function serves it, with the project's app name, display name and contact, and as the deployment otherwise. A mail the transport refuses hands the claim back, so that the database asks again.
 */

import { escapeHtml } from '../_shared/escapeHtml.ts';
import { bindLog, describeFailure, say, sendLogged } from '../_shared/failureDetail.ts';
import { isPlainObject, isUuid } from '../_shared/guards.ts';
import { mailSettingsOrEmpty } from '../_shared/mailSettings.ts';
import { appNameOf, EMPTY_MAIL_SETTINGS, resolveMailLocale } from '../_shared/mailTemplates.ts';
import { platformRequestId } from '../_shared/platformCaller.ts';
import type { NoticeAnswer, NoticeAnswerStatus } from '../_shared/claimedNotice.ts';
import type { CountMail, Log } from '../_shared/failureDetail.ts';
import type { OutgoingMail } from '../_shared/mailer.ts';
import type { MailLocale, MailSettings, RenderedMail } from '../_shared/mailTemplates.ts';
import type { MailSender } from '../_shared/mailTransport.ts';
import type { ServedProjectDecision } from '../_shared/servedProject.ts';

/** The changes an account's owner is told of, as `private.account_notices.kind` names them. */
export const ACCOUNT_NOTICE_KINDS = [
  'password_changed',
  'email_changed',
  'mfa_factor_enrolled',
  'mfa_factor_unenrolled'
] as const;

export type AccountNoticeKind = (typeof ACCOUNT_NOTICE_KINDS)[number];

/** One locale's sentences: a subject and a body for each change, and what to do about a change the reader did not make. */
export type AccountNoticeSentences = Readonly<{
  changes: Readonly<Record<AccountNoticeKind, Readonly<{ subject: string; body: string }>>>;
  /** For a reader who still signs in with the address the mail went to. */
  unexpected: string;
  /** For a reader whose sign-in address is no longer the one the mail went to. */
  unexpectedAddress: string;
}>;

/** The effects one request of the flow uses. */
export interface AccountNoticeDeps {
  /** The values the request presented as keys. */
  presentedKeys: Array<string>;
  /** The service-role keys the platform injects; it may throw on a deployment whose key is not configured. */
  serviceRoleKeys: () => Array<string>;
  /** The database's claim of the notice. */
  claim: (id: string) => Promise<unknown>;
  /** Hand the claim back, unsent. */
  release: (id: string) => Promise<void>;
  /** Record that the mail was accepted. */
  markSent: (id: string) => Promise<void>;
  /** Whether the function serves the project. */
  served: (projectId: string) => Promise<ServedProjectDecision>;
  /** The project's mail settings. */
  mailSettings: (projectId: string) => Promise<MailSettings>;
  /** Hand one mail to the transport, sent as the given sender. */
  send: (mail: OutgoingMail, sender: MailSender) => Promise<void>;
  /** The counter of one project's mails, or of the deployment's for null. */
  countMail: (projectId: string | null) => CountMail;
  /** The function's logger. */
  log: Log;
}

/**
 * Render the notice of one change.
 *
 * @param kind - What changed
 * @param at - The locale and the app's name
 * @returns The locale, the subject, the text part and the html part, every sentence HTML-escaped in the html part
 */
export function renderAccountNotice(
  kind: AccountNoticeKind,
  { locale, appName }: { locale: MailLocale; appName: string }
): RenderedMail {
  const { changes, unexpected, unexpectedAddress } = ACCOUNT_NOTICE_MAIL_TEMPLATES[locale];
  const [subject, body] = [changes[kind].subject, changes[kind].body].map((sentence) =>
    sentence.replace(/\{appName\}/g, () => appName)
  );
  const advice = kind === 'email_changed' ? unexpectedAddress : unexpected;
  return {
    locale,
    subject,
    text: `${body}\n\n${advice}\n`,
    html: `<div lang="${locale}"><p>${escapeHtml(body)}</p><p>${escapeHtml(advice)}</p></div>`
  };
}

/**
 * Answer one request.
 *
 * @param readBody - Reads the request's body as JSON; called only after the caller presented a service-role key
 * @param deps - The request's effects
 * @returns The answer: 401 `unauthorized` for a caller without a service-role key; 400 `bad-request` for a body that names no notice; 500 `internal` when the keys cannot be read or the claim fails or answers out of shape; otherwise 200 with `done` when there is nothing to send, `sent`, or `failed` when the transport refused the mail
 */
export async function handleAccountNotice(
  readBody: () => Promise<unknown>,
  deps: AccountNoticeDeps
): Promise<NoticeAnswer> {
  let log = deps.log;
  function answer(status: number, word: NoticeAnswerStatus): NoticeAnswer {
    say({ log }, 'call', { event: 'call', operation: word, status });
    return { status, body: { status: word } };
  }

  const { presentedKeys, serviceRoleKeys } = deps;
  const request = await platformRequestId({ readBody, presentedKeys, serviceRoleKeys, key: 'notice_id', log });
  if ('refused' in request) return answer(request.status, request.refused);
  const { id } = request;

  let claimed: unknown;
  try {
    claimed = await deps.claim(id);
  } catch (error) {
    say({ log }, 'the claim failed', describeFailure(error));
    return answer(500, 'internal');
  }
  const notice = readClaim(claimed);
  if (notice === 'done') return answer(200, 'done');
  if (notice === null) {
    say({ log }, 'the claim answered out of shape');
    if (isPlainObject(claimed) && claimed.state === 'send') await release(id, deps, log);
    return answer(500, 'internal');
  }

  const projectId = notice.projectId === null ? null : await servedProjectId(notice.projectId, deps);
  log = bindLog(deps.log, projectId === null ? { scope: 'deployment' } : { project: projectId });
  const settings =
    projectId === null ? EMPTY_MAIL_SETTINGS : await mailSettingsOrEmpty({ log }, () => deps.mailSettings(projectId));
  const locale = resolveMailLocale(notice.locale, settings);
  const mail = renderAccountNotice(notice.kind, { locale, appName: appNameOf(settings, locale) });

  try {
    await sendLogged({ log, countMail: deps.countMail(projectId) }, { mail: 'accountNotice', locale }, () =>
      deps.send({ ...mail, to: notice.recipient }, settings)
    );
  } catch {
    // Its `mail` line names the failure.
    await release(id, deps, log);
    return answer(200, 'failed');
  }
  try {
    await deps.markSent(id);
  } catch (error) {
    say({ log }, 'the sent mark could not be written', describeFailure(error));
  }
  return answer(200, 'sent');
}

/** What a claim hands out: nothing to send, a notice, or null for an answer out of shape. */
function readClaim(
  claimed: unknown
): 'done' | { kind: AccountNoticeKind; recipient: string; locale: unknown; projectId: string | null } | null {
  if (!isPlainObject(claimed)) return null;
  if (claimed.state === 'done') return 'done';
  const { kind, recipient, locale, project_id: projectId } = claimed;
  const known = ACCOUNT_NOTICE_KINDS.find((name) => name === kind);
  if (claimed.state !== 'send' || !known || typeof recipient !== 'string' || recipient === '') return null;
  if (projectId !== null && !isUuid(projectId)) return null;
  return { kind: known, recipient, locale, projectId };
}

/** The project when the function serves it, else null: the mail is then sent as the deployment. */
async function servedProjectId(projectId: string, deps: AccountNoticeDeps): Promise<string | null> {
  try {
    return (await deps.served(projectId)).served ? projectId : null;
  } catch (error) {
    say(deps, 'the served project could not be decided; the mail is sent as the deployment', describeFailure(error));
    return null;
  }
}

/** Hand the claim back; a failure is logged, never thrown. */
async function release(id: string, deps: AccountNoticeDeps, log: Log): Promise<void> {
  try {
    await deps.release(id);
  } catch (error) {
    say({ log }, 'the claim could not be released', describeFailure(error));
  }
}

/** The sentences of the notice, per locale. */
export const ACCOUNT_NOTICE_MAIL_TEMPLATES: Readonly<Record<MailLocale, AccountNoticeSentences>> = {
  da: {
    changes: {
      password_changed: {
        subject: '{appName}: Din adgangskode er ændret',
        body: 'Adgangskoden til din konto i {appName} er blevet ændret.'
      },
      email_changed: {
        subject: '{appName}: Din loginadresse er ændret',
        body: 'Den e-mailadresse, du logger ind i {appName} med, er blevet ændret. Denne besked er sendt til den adresse, du brugte før.'
      },
      mfa_factor_enrolled: {
        subject: '{appName}: Totrinslogin er slået til',
        body: 'Totrinslogin er slået til for din konto i {appName}. Når du logger ind, bliver du nu også bedt om en kode fra din godkendelsesapp.'
      },
      mfa_factor_unenrolled: {
        subject: '{appName}: Totrinslogin er slået fra',
        body: 'Totrinslogin er slået fra for din konto i {appName}.'
      }
    },
    unexpected: 'Hvis det ikke var dig, skal du straks ændre din adgangskode og kontakte dem, der driver tjenesten.',
    unexpectedAddress: 'Hvis det ikke var dig, skal du straks kontakte dem, der driver tjenesten.'
  },
  en: {
    changes: {
      password_changed: {
        subject: '{appName}: Your password was changed',
        body: 'The password of your account in {appName} was changed.'
      },
      email_changed: {
        subject: '{appName}: Your sign-in address was changed',
        body: 'The email address you sign in to {appName} with was changed. This message goes to the address you used before.'
      },
      mfa_factor_enrolled: {
        subject: '{appName}: Two-step sign-in was turned on',
        body: 'Two-step sign-in was turned on for your account in {appName}. Signing in now also asks for a code from your authenticator app.'
      },
      mfa_factor_unenrolled: {
        subject: '{appName}: Two-step sign-in was turned off',
        body: 'Two-step sign-in was turned off for your account in {appName}.'
      }
    },
    unexpected: 'If you did not do this, change your password at once and contact whoever runs the service.',
    unexpectedAddress: 'If you did not do this, contact whoever runs the service at once.'
  },
  et: {
    changes: {
      password_changed: {
        subject: '{appName}: Sinu parool on muudetud',
        body: 'Sinu konto parool rakenduses {appName} on muudetud.'
      },
      email_changed: {
        subject: '{appName}: Sinu sisselogimisaadress on muudetud',
        body: 'E-posti aadress, millega sa rakendusse {appName} sisse logid, on muudetud. See teade on saadetud aadressile, mida sa varem kasutasid.'
      },
      mfa_factor_enrolled: {
        subject: '{appName}: Kaheastmeline sisselogimine on sisse lülitatud',
        body: 'Sinu kontol rakenduses {appName} on kaheastmeline sisselogimine sisse lülitatud. Sisselogimisel küsitakse nüüd ka autentimisrakenduse koodi.'
      },
      mfa_factor_unenrolled: {
        subject: '{appName}: Kaheastmeline sisselogimine on välja lülitatud',
        body: 'Sinu kontol rakenduses {appName} on kaheastmeline sisselogimine välja lülitatud.'
      }
    },
    unexpected: 'Kui see ei olnud sina, muuda kohe oma parool ja võta ühendust teenuse haldajaga.',
    unexpectedAddress: 'Kui see ei olnud sina, võta kohe ühendust teenuse haldajaga.'
  },
  fi: {
    changes: {
      password_changed: {
        subject: '{appName}: Salasanasi on vaihdettu',
        body: 'Tilisi salasana palvelussa {appName} on vaihdettu.'
      },
      email_changed: {
        subject: '{appName}: Kirjautumisosoitteesi on vaihdettu',
        body: 'Sähköpostiosoite, jolla kirjaudut palveluun {appName}, on vaihdettu. Tämä viesti on lähetetty aiemmin käyttämääsi osoitteeseen.'
      },
      mfa_factor_enrolled: {
        subject: '{appName}: Kaksivaiheinen kirjautuminen on otettu käyttöön',
        body: 'Kaksivaiheinen kirjautuminen on otettu käyttöön tililläsi palvelussa {appName}. Kirjautuessasi sinulta kysytään nyt myös todennussovelluksen koodi.'
      },
      mfa_factor_unenrolled: {
        subject: '{appName}: Kaksivaiheinen kirjautuminen on poistettu käytöstä',
        body: 'Kaksivaiheinen kirjautuminen on poistettu käytöstä tililtäsi palvelussa {appName}.'
      }
    },
    unexpected: 'Jos et tehnyt tätä itse, vaihda salasanasi heti ja ota yhteyttä palvelun ylläpitäjään.',
    unexpectedAddress: 'Jos et tehnyt tätä itse, ota heti yhteyttä palvelun ylläpitäjään.'
  },
  fr: {
    changes: {
      password_changed: {
        subject: '{appName} : Votre mot de passe a été modifié',
        body: 'Le mot de passe de votre compte dans {appName} a été modifié.'
      },
      email_changed: {
        subject: '{appName} : Votre adresse de connexion a été modifiée',
        body: 'L’adresse e-mail avec laquelle vous vous connectez à {appName} a été modifiée. Ce message est envoyé à l’adresse que vous utilisiez auparavant.'
      },
      mfa_factor_enrolled: {
        subject: '{appName} : La connexion en deux étapes a été activée',
        body: 'La connexion en deux étapes a été activée pour votre compte dans {appName}. La connexion demande désormais aussi un code de votre application d’authentification.'
      },
      mfa_factor_unenrolled: {
        subject: '{appName} : La connexion en deux étapes a été désactivée',
        body: 'La connexion en deux étapes a été désactivée pour votre compte dans {appName}.'
      }
    },
    unexpected:
      'Si vous n’êtes pas à l’origine de ce changement, modifiez votre mot de passe sans attendre et contactez le responsable du service.',
    unexpectedAddress:
      'Si vous n’êtes pas à l’origine de ce changement, contactez sans attendre le responsable du service.'
  },
  lb: {
    changes: {
      password_changed: {
        subject: '{appName}: Äert Passwuert gouf geännert',
        body: 'D’Passwuert vun Ärem Kont bei {appName} gouf geännert.'
      },
      email_changed: {
        subject: '{appName}: Är Umelladress gouf geännert',
        body: 'D’E-Mail-Adress, mat där Dir Iech bei {appName} umellt, gouf geännert. Dëse Message gouf un d’Adress geschéckt, déi Dir virdru benotzt hutt.'
      },
      mfa_factor_enrolled: {
        subject: '{appName}: D’Umeldung an zwee Schrëtt gouf ageschalt',
        body: 'D’Umeldung an zwee Schrëtt gouf fir Äre Kont bei {appName} ageschalt. Beim Umelle gëtt elo och e Code aus Ärer Authentifizéierungsapp gefrot.'
      },
      mfa_factor_unenrolled: {
        subject: '{appName}: D’Umeldung an zwee Schrëtt gouf ausgeschalt',
        body: 'D’Umeldung an zwee Schrëtt gouf fir Äre Kont bei {appName} ausgeschalt.'
      }
    },
    unexpected: 'Wann Dir dat net waart, ännert direkt Äert Passwuert a kontaktéiert de Bedreiwer vum Service.',
    unexpectedAddress: 'Wann Dir dat net waart, kontaktéiert direkt de Bedreiwer vum Service.'
  },
  sv: {
    changes: {
      password_changed: {
        subject: '{appName}: Ditt lösenord har ändrats',
        body: 'Lösenordet till ditt konto i {appName} har ändrats.'
      },
      email_changed: {
        subject: '{appName}: Din inloggningsadress har ändrats',
        body: 'E-postadressen som du loggar in i {appName} med har ändrats. Det här meddelandet skickas till adressen du använde tidigare.'
      },
      mfa_factor_enrolled: {
        subject: '{appName}: Tvåstegsinloggning har slagits på',
        body: 'Tvåstegsinloggning har slagits på för ditt konto i {appName}. Vid inloggning efterfrågas nu också en kod från din autentiseringsapp.'
      },
      mfa_factor_unenrolled: {
        subject: '{appName}: Tvåstegsinloggning har stängts av',
        body: 'Tvåstegsinloggning har stängts av för ditt konto i {appName}.'
      }
    },
    unexpected: 'Om det inte var du, byt ditt lösenord genast och kontakta den som driver tjänsten.',
    unexpectedAddress: 'Om det inte var du, kontakta genast den som driver tjänsten.'
  }
};
