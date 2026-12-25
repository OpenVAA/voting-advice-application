/**
 * The notice of a new support ticket to the project's opted-in administrators and its explicit contact, in every mail locale, with the link to the ticket in the Admin App. A project cannot override its sentences.
 *
 * Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest.
 */

import { escapeHtml } from '../_shared/escapeHtml.ts';
import { isMailLocale, resolveMailLocale } from '../_shared/mailTemplates.ts';
import type { MailLocale, RenderedMail } from '../_shared/mailTemplates.ts';

/** A ticket as the notice states it, the fields of the claim's `ticket` the function passes on. Each enters the mail as text. */
export interface SupportTicketNoticeTicket {
  /** The reference the sender was shown, made by the database. */
  reference: string;
  /** The category; one the notice does not know is named as `other`. */
  category: string;
  /** The message as the sender wrote it. */
  message: string;
  /** The address the sender typed, or null. */
  reply_email: string | null;
  /** Whether the address is the sender's own confirmed account address. */
  reply_verified: boolean;
  /** The app the ticket was filed from, or null; the notice names no app it does not know. */
  app: string | null;
  /** The route id of the page it was filed from, or null. */
  route_id: string | null;
  /** The locale of the page it was filed from, or null. */
  locale: string | null;
  /** The build it was filed from, or null. */
  build: string | null;
  /** The type of the entity the sender edits, or null; the notice names no entity of a type it does not know. */
  entity_type: string | null;
  /** The id of that entity, or null. */
  entity_id: string | null;
}

/**
 * Render the notice of a new support ticket to one of the project's recipients.
 *
 * The subject is the locale's subject with the app name and the reference, which the database makes, so no value the sender wrote reaches it. The body lists the ticket's details, each line only when the ticket has its value, the reply address as verified or not or that there is none, the message, how many earlier tickets wait without a notification when there are some, and the link to the ticket in the Admin App. Every placeholder is replaced in one pass through a replacer function, so a value holding a placeholder or a replacement pattern is inserted as written. The text part holds every value as written; the html part holds it HTML-escaped, the details as a list, the message's line breaks as `<br>`, and the message marked with the locale of the page it was filed from when that is a mail locale other than the notice's.
 *
 * @param input - `locale`, the locale to render, a value outside the set rendering the default; `appName`, the project's app name for that locale; `ticket`, the claimed ticket; `waiting`, the earlier tickets without a notification; `link`, the ticket's address in the Admin App
 * @returns The locale, the subject, the text part and the html part
 */
export function renderSupportTicketNotice({
  locale,
  appName,
  ticket,
  waiting,
  link
}: {
  locale: MailLocale;
  appName: string;
  ticket: SupportTicketNoticeTicket;
  waiting: number;
  link: string;
}): RenderedMail {
  const resolved = resolveMailLocale(locale);
  const sentences = SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES[resolved];
  const category = isMailCategory(ticket.category) ? ticket.category : 'other';
  const entity =
    isMailEntityType(ticket.entity_type) && ticket.entity_id !== null
      ? `${sentences.entityTypes[ticket.entity_type]} (${ticket.entity_id})`
      : null;
  const values: Readonly<Record<string, string | null>> = {
    appName,
    reference: ticket.reference,
    category: sentences.categories[category],
    app: isMailApp(ticket.app) ? sentences.apps[ticket.app] : null,
    route: ticket.route_id,
    locale: ticket.locale,
    build: ticket.build,
    entity,
    email: ticket.reply_email,
    count: String(waiting)
  };
  function fill(text: string): string {
    return text.replace(/\{([a-zA-Z]+)\}/g, (placeholder, name: string) =>
      Object.hasOwn(values, name) ? (values[name] ?? '') : placeholder
    );
  }
  const details = (['reference', 'category', 'app', 'route', 'locale', 'build', 'entity'] as const)
    .filter((part) => values[part] !== null && values[part] !== '')
    .map((part) => fill(sentences[part]));
  const reply =
    ticket.reply_email === null || ticket.reply_email === ''
      ? sentences.noReply
      : fill(ticket.reply_verified ? sentences.replyVerified : sentences.replyUnverified);
  const intro = fill(sentences.intro);
  const waitingLine = waiting > 0 ? fill(sentences.waiting) : null;
  const linkLabel = sentences.linkLabel;
  const messageLang = isMailLocale(ticket.locale) && ticket.locale !== resolved ? ` lang="${ticket.locale}"` : '';
  const text = [
    intro,
    details.join('\n'),
    reply,
    `${sentences.message}\n${ticket.message}`,
    ...(waitingLine === null ? [] : [waitingLine]),
    `${linkLabel}\n${link}`
  ].join('\n\n');
  const html =
    `<div lang="${resolved}"><p>${escapeHtml(intro)}</p>` +
    `<ul>${details.map((detail) => `<li>${escapeHtml(detail)}</li>`).join('')}</ul>` +
    `<p>${escapeHtml(reply)}</p>` +
    `<p>${escapeHtml(sentences.message)}</p>` +
    `<p${messageLang}>${escapeHtml(ticket.message).replace(/\r?\n/g, '<br>')}</p>` +
    (waitingLine === null ? '' : `<p>${escapeHtml(waitingLine)}</p>`) +
    `<p><a href="${escapeHtml(link)}">${escapeHtml(linkLabel)}</a></p></div>`;
  return {
    locale: resolved,
    subject: sentences.subject.replace(/\{(appName|reference)\}/g, (_, name: string) =>
      name === 'appName' ? appName : ticket.reference
    ),
    text: `${text}\n`,
    html
  };
}

/** Whether a value is one of the support ticket categories. */
function isMailCategory(value: unknown): value is SupportTicketMailCategory {
  return typeof value === 'string' && (SUPPORT_TICKET_MAIL_CATEGORIES as ReadonlyArray<string>).includes(value);
}

/**
 * The categories a support ticket is filed under, restated from `@openvaa/app-shared`'s `SUPPORT_TICKET_CATEGORIES`, which an Edge Function cannot import. `ticketNotice.test.ts` holds the list equal to that one and each locale's label equal to the support form's.
 */
export const SUPPORT_TICKET_MAIL_CATEGORIES = [
  'sign-in',
  'registration',
  'profile',
  'nominations',
  'results',
  'technical-error',
  'accessibility',
  'other'
] as const;

/** A category of a support ticket. */
export type SupportTicketMailCategory = (typeof SUPPORT_TICKET_MAIL_CATEGORIES)[number];

/** Whether a value is one of the entity types the notice has a label for. */
function isMailEntityType(value: unknown): value is SupportTicketMailEntityType {
  return typeof value === 'string' && (SUPPORT_TICKET_MAIL_ENTITY_TYPES as ReadonlyArray<string>).includes(value);
}

/** The types of the entity a ticket's sender edits, as the database names them. `ticketNotice.test.ts` holds each locale's label equal to the frontend's. */
export const SUPPORT_TICKET_MAIL_ENTITY_TYPES = ['candidate', 'organization', 'faction', 'alliance'] as const;

/** The type of the entity a ticket's sender edits. */
export type SupportTicketMailEntityType = (typeof SUPPORT_TICKET_MAIL_ENTITY_TYPES)[number];

/** Whether a value is one of the apps the notice has a label for. */
function isMailApp(value: unknown): value is SupportTicketMailApp {
  return typeof value === 'string' && (SUPPORT_TICKET_MAIL_APPS as ReadonlyArray<string>).includes(value);
}

/** The apps a ticket can be filed from, restated from `@openvaa/app-shared`'s `SUPPORT_TICKET_APPS`, which an Edge Function cannot import. `ticketNotice.test.ts` holds the list equal to that one. */
export const SUPPORT_TICKET_MAIL_APPS = ['voter', 'contestant', 'admin'] as const;

/** An app a ticket can be filed from. */
export type SupportTicketMailApp = (typeof SUPPORT_TICKET_MAIL_APPS)[number];

/** The parts of the support ticket notice: the subject, the opening sentence, one labelled line per detail, the reply-address sentences, the message's heading, the waiting sentence and the link's label. */
export const SUPPORT_TICKET_NOTICE_PARTS = [
  'subject',
  'intro',
  'reference',
  'category',
  'app',
  'route',
  'locale',
  'build',
  'entity',
  'replyVerified',
  'replyUnverified',
  'noReply',
  'message',
  'waiting',
  'linkLabel'
] as const;

/** One of the parts of the support ticket notice. */
export type SupportTicketNoticePart = (typeof SUPPORT_TICKET_NOTICE_PARTS)[number];

/**
 * One locale's sentences of the support ticket notice, its category labels, its app labels and its entity type labels. The subject holds `{appName}` and `{reference}` and no other placeholder, so nothing the sender wrote reaches a header. The detail lines hold `{reference}`, `{category}`, `{app}`, `{route}`, `{locale}`, `{build}` and `{entity}`; the reply sentences `{email}`; the waiting sentence `{count}`.
 */
export type SupportTicketNoticeSentences = Readonly<
  Record<SupportTicketNoticePart, string> & {
    categories: Readonly<Record<SupportTicketMailCategory, string>>;
    entityTypes: Readonly<Record<SupportTicketMailEntityType, string>>;
    apps: Readonly<Record<SupportTicketMailApp, string>>;
  }
>;

/**
 * The sentences of the notice mailed to a project's opted-in administrators and its explicit contact about its new support tickets, per locale. It goes to each of them alone, carries the ticket's details and its message as text, and links to the ticket in the Admin App.
 */
export const SUPPORT_TICKET_NOTICE_MAIL_TEMPLATES: Readonly<Record<MailLocale, SupportTicketNoticeSentences>> =
  Object.freeze({
    da: Object.freeze({
      subject: '{appName}: Supporthenvendelse {reference}',
      intro: 'En ny supporthenvendelse er sendt til {appName}.',
      reference: 'Referencenummer: {reference}',
      category: 'Kategori: {category}',
      app: 'Applikation: {app}',
      route: 'Side: {route}',
      locale: 'Sprog: {locale}',
      build: 'Build-version: {build}',
      entity: 'Kandidat eller parti: {entity}',
      replyVerified: 'Svaradresse (bekræftet, afsenderens egen kontoadresse): {email}',
      replyUnverified: 'Svaradresse (ikke bekræftet, afsenderen ejer den måske ikke): {email}',
      noReply: 'Afsenderen angav ingen svaradresse.',
      message: 'Besked:',
      waiting: 'Tidligere henvendelser, der venter uden besked pr. e-mail: {count}.',
      linkLabel: 'Åbn henvendelsen i administrationsappen',
      categories: Object.freeze({
        'sign-in': 'Log ind',
        registration: 'Registrering',
        profile: 'Min profil',
        nominations: 'Opstillinger',
        results: 'Resultater',
        'technical-error': 'En teknisk fejl',
        accessibility: 'Tilgængelighed',
        other: 'Noget andet'
      }),
      entityTypes: Object.freeze({
        candidate: 'kandidat',
        organization: 'parti',
        faction: 'fraktion',
        alliance: 'alliance'
      }),
      apps: Object.freeze({
        voter: 'Vælgermodul',
        contestant: 'Kandidat- og partimodul',
        admin: 'Admin-app'
      })
    }),
    en: Object.freeze({
      subject: '{appName}: Support request {reference}',
      intro: 'A new support request was sent to {appName}.',
      reference: 'Reference: {reference}',
      category: 'Category: {category}',
      app: 'App: {app}',
      route: 'Page: {route}',
      locale: 'Language: {locale}',
      build: 'Build: {build}',
      entity: 'Contestant: {entity}',
      replyVerified: "Reply address (verified, the sender's own account address): {email}",
      replyUnverified: 'Reply address (not verified, the sender may not own it): {email}',
      noReply: 'The sender left no reply address.',
      message: 'Message:',
      waiting: 'Earlier support requests waiting without an email notification: {count}.',
      linkLabel: 'Open the request in the Admin App',
      categories: Object.freeze({
        'sign-in': 'Signing in',
        registration: 'Registering',
        profile: 'My profile',
        nominations: 'Nominations',
        results: 'Results',
        'technical-error': 'A technical error',
        accessibility: 'Accessibility',
        other: 'Something else'
      }),
      entityTypes: Object.freeze({
        candidate: 'candidate',
        organization: 'party',
        faction: 'faction',
        alliance: 'alliance'
      }),
      apps: Object.freeze({
        voter: 'Voter app',
        contestant: 'Candidate and party app',
        admin: 'Admin app'
      })
    }),
    et: Object.freeze({
      subject: '{appName}: Tugipöördumine {reference}',
      intro: 'Rakendusse {appName} saadeti uus tugipöördumine.',
      reference: 'Viide: {reference}',
      category: 'Kategooria: {category}',
      app: 'Rakendus: {app}',
      route: 'Leht: {route}',
      locale: 'Keel: {locale}',
      build: 'Järk: {build}',
      entity: 'Kandidaat või erakond: {entity}',
      replyVerified: 'Vastamise aadress (kinnitatud, saatja enda konto aadress): {email}',
      replyUnverified: 'Vastamise aadress (kinnitamata, see ei pruugi kuuluda saatjale): {email}',
      noReply: 'Saatja ei jätnud vastamise aadressi.',
      message: 'Sõnum:',
      waiting: 'Varasemaid pöördumisi ilma e-posti teavituseta: {count}.',
      linkLabel: 'Ava pöördumine haldusrakenduses',
      categories: Object.freeze({
        'sign-in': 'Sisselogimine',
        registration: 'Registreerumine',
        profile: 'Minu profiil',
        nominations: 'Kandideerimised',
        results: 'Tulemused',
        'technical-error': 'Tehniline viga',
        accessibility: 'Ligipääsetavus',
        other: 'Midagi muud'
      }),
      entityTypes: Object.freeze({
        candidate: 'kandidaat',
        organization: 'erakond',
        faction: 'rühmitus',
        alliance: 'valimisliit'
      }),
      apps: Object.freeze({
        voter: 'Valijate rakendus',
        contestant: 'Kandidaatide ja erakondade rakendus',
        admin: 'Haldusrakendus'
      })
    }),
    fi: Object.freeze({
      subject: '{appName}: Tukipyyntö {reference}',
      intro: 'Palveluun {appName} on lähetetty uusi tukipyyntö.',
      reference: 'Viite: {reference}',
      category: 'Luokka: {category}',
      app: 'Sovellus: {app}',
      route: 'Sivu: {route}',
      locale: 'Kieli: {locale}',
      build: 'Koontiversio: {build}',
      entity: 'Ehdokas tai puolue: {entity}',
      replyVerified: 'Vastausosoite (vahvistettu, lähettäjän oman tilin osoite): {email}',
      replyUnverified: 'Vastausosoite (vahvistamaton, se ei välttämättä ole lähettäjän): {email}',
      noReply: 'Lähettäjä ei antanut vastausosoitetta.',
      message: 'Viesti:',
      waiting: 'Aiempia tukipyyntöjä ilman sähköposti-ilmoitusta: {count}.',
      linkLabel: 'Avaa pyyntö ylläpitosovelluksessa',
      categories: Object.freeze({
        'sign-in': 'Kirjautuminen',
        registration: 'Rekisteröityminen',
        profile: 'Oma profiili',
        nominations: 'Ehdokkuudet',
        results: 'Tulokset',
        'technical-error': 'Tekninen virhe',
        accessibility: 'Saavutettavuus',
        other: 'Jokin muu'
      }),
      entityTypes: Object.freeze({
        candidate: 'ehdokas',
        organization: 'puolue',
        faction: 'ryhmittymä',
        alliance: 'vaaliliitto'
      }),
      apps: Object.freeze({
        voter: 'Äänestäjien sovellus',
        contestant: 'Ehdokkaiden ja puolueiden sovellus',
        admin: 'Ylläpitosovellus'
      })
    }),
    fr: Object.freeze({
      subject: "{appName} : Demande d'assistance {reference}",
      intro: "Une nouvelle demande d'assistance a été envoyée à {appName}.",
      reference: 'Référence : {reference}',
      category: 'Catégorie : {category}',
      app: 'Application : {app}',
      route: 'Page affichée : {route}',
      locale: 'Langue : {locale}',
      build: 'Version de build : {build}',
      entity: 'Candidat ou parti : {entity}',
      replyVerified: "Adresse de réponse (vérifiée, l'adresse du compte de l'expéditeur) : {email}",
      replyUnverified: "Adresse de réponse (non vérifiée, elle n'appartient peut-être pas à l'expéditeur) : {email}",
      noReply: "L'expéditeur n'a laissé aucune adresse de réponse.",
      message: 'Message :',
      waiting: 'Demandes antérieures en attente sans notification par e-mail : {count}.',
      linkLabel: "Ouvrir la demande dans l'application d'administration",
      categories: Object.freeze({
        'sign-in': 'Connexion',
        registration: 'Inscription',
        profile: 'Mon profil',
        nominations: 'Candidatures',
        results: 'Résultats',
        'technical-error': 'Une erreur technique',
        accessibility: 'Accessibilité',
        other: 'Autre chose'
      }),
      entityTypes: Object.freeze({
        candidate: 'candidat·e',
        organization: 'parti',
        faction: 'faction',
        alliance: 'alliance'
      }),
      apps: Object.freeze({
        voter: 'Application des électeur·ices',
        contestant: 'Application candidat·es et partis',
        admin: "Application d'administration"
      })
    }),
    lb: Object.freeze({
      subject: '{appName}: Supportufro {reference}',
      intro: 'Eng nei Supportufro gouf un {appName} geschéckt.',
      reference: 'Referenz: {reference}',
      category: 'Kategorie: {category}',
      app: 'Applikatioun: {app}',
      route: 'Säit: {route}',
      locale: 'Sprooch: {locale}',
      build: 'Build-Versioun: {build}',
      entity: 'Kandidat oder Partei: {entity}',
      replyVerified: 'Äntwertadress (confirméiert, déi eege Kontadress vum Sender): {email}',
      replyUnverified: 'Äntwertadress (net confirméiert, si gehéiert vläicht net dem Sender): {email}',
      noReply: 'De Sender huet keng Äntwertadress uginn.',
      message: 'Message:',
      waiting: 'Méi fréi Ufroen, déi ouni Benoriichtegung per E-Mail waarden: {count}.',
      linkLabel: "D'Ufro an der Administratiounsapp opmaachen",
      categories: Object.freeze({
        'sign-in': 'Aloggen',
        registration: 'Registréieren',
        profile: 'Mäi Profil',
        nominations: 'Nominatiounen',
        results: 'Resultater',
        'technical-error': 'En technesche Feeler',
        accessibility: 'Accessibilitéit',
        other: 'Eppes anescht'
      }),
      entityTypes: Object.freeze({
        candidate: 'Kandidat*in',
        organization: 'Partei',
        faction: 'Fraktioun',
        alliance: 'Allianz'
      }),
      apps: Object.freeze({
        voter: 'Wieler-Applikatioun',
        contestant: 'Kandidat*innen- a Parteien-Applikatioun',
        admin: 'Administratiouns-Applikatioun'
      })
    }),
    sv: Object.freeze({
      subject: '{appName}: Supportärende {reference}',
      intro: 'Ett nytt supportärende har skickats till {appName}.',
      reference: 'Referens: {reference}',
      category: 'Kategori: {category}',
      app: 'Applikation: {app}',
      route: 'Sida: {route}',
      locale: 'Språk: {locale}',
      build: 'Version (build): {build}',
      entity: 'Kandidat eller parti: {entity}',
      replyVerified: 'Svarsadress (bekräftad, avsändarens egen kontoadress): {email}',
      replyUnverified: 'Svarsadress (inte bekräftad, den tillhör kanske inte avsändaren): {email}',
      noReply: 'Avsändaren lämnade ingen svarsadress.',
      message: 'Meddelande:',
      waiting: 'Tidigare ärenden som väntar utan avisering per e-post: {count}.',
      linkLabel: 'Öppna ärendet i administrationsapplikationen',
      categories: Object.freeze({
        'sign-in': 'Inloggning',
        registration: 'Registrering',
        profile: 'Min profil',
        nominations: 'Nomineringar',
        results: 'Resultat',
        'technical-error': 'Ett tekniskt fel',
        accessibility: 'Tillgänglighet',
        other: 'Något annat'
      }),
      entityTypes: Object.freeze({
        candidate: 'kandidat',
        organization: 'parti',
        faction: 'fraktion',
        alliance: 'valallians'
      }),
      apps: Object.freeze({
        voter: 'Väljarappen',
        contestant: 'Kandidat- och partiappen',
        admin: 'Administrationsapplikationen'
      })
    })
  });
