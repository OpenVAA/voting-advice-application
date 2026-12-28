/**
 * The mail that warns the admins of a project and of its account that limits of the project are nearly or fully used, in every mail locale, with the link to the project in the Admin App. A project cannot override its sentences.
 *
 * Pure functions and constants with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Function and vitest.
 */

import { escapeHtml } from '../_shared/escapeHtml.ts';
import { isPlainObject } from '../_shared/guards.ts';
import type { NoticeKind } from '../_shared/claimedNotice.ts';
import type { MailLocale } from '../_shared/mailTemplates.ts';

/** The limits the database warns of, as `private.limit_notices_due` names them. */
export const NOTICED_LIMITS = ['contestants', 'voter_sessions', 'voter_days', 'contestant_days'] as const;

type NoticedLimit = (typeof NOTICED_LIMITS)[number];

/** One limit the mail names. */
export interface LimitUse {
  key: NoticedLimit;
  max: number;
  used: number;
  percent: number;
  /** When the days of an app run out; null for a limit that is a number. */
  closes_at: string | null;
}

/** One locale's sentences. A limit has one line while some of it is left and another once it is used up. `{used}` and `{max}` are numbers, `{date}` the day the time runs out. */
export type LimitNoticeSentences = Readonly<{
  subject: string;
  intro: string;
  limits: Readonly<Record<NoticedLimit, Readonly<{ near: string; full: string }>>>;
  more: string;
  linkLabel: string;
}>;

/** The notice, as the flow of `_shared/claimedNotice.ts` sends it. */
export const LIMIT_NOTICE: NoticeKind<ReadonlyArray<LimitUse>> = {
  key: 'project_id',
  mail: 'limitNotice',
  read: ({ limits }) => (Array.isArray(limits) && limits.length > 0 && limits.every(isLimitUse) ? limits : null),
  render: (limits, { locale, appName, projectUrl }) => {
    const { subject, intro, limits: lines, more, linkLabel } = LIMIT_NOTICE_MAIL_TEMPLATES[locale];
    const opening = fill(intro, { appName });
    const uses = limits.map(({ key, max, used, percent, closes_at }) =>
      fill(lines[key][percent >= 100 ? 'full' : 'near'], {
        max: max.toLocaleString(locale),
        used: used.toLocaleString(locale),
        date: closes_at === null ? '' : dayOf(closes_at, locale)
      })
    );
    return {
      locale,
      subject: fill(subject, { appName }),
      text: `${[opening, uses.map((use) => `- ${use}`).join('\n'), more, `${linkLabel}\n${projectUrl}`].join('\n\n')}\n`,
      html:
        `<div lang="${locale}"><p>${escapeHtml(opening)}</p>` +
        `<ul>${uses.map((use) => `<li>${escapeHtml(use)}</li>`).join('')}</ul>` +
        `<p>${escapeHtml(more)}</p>` +
        `<p><a href="${escapeHtml(projectUrl)}">${escapeHtml(linkLabel)}</a></p></div>`
    };
  }
};

/** Replace each `{name}` by its value, in one pass, so that a value that holds a placeholder is inserted as written. */
function fill(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(values, name) ? values[name] : placeholder
  );
}

/** The day of a time, written out. */
function dayOf(time: string, locale: MailLocale): string {
  return new Date(time).toLocaleDateString(locale, { dateStyle: 'long', timeZone: 'UTC' });
}

function isLimitUse(value: unknown): value is LimitUse {
  return (
    isPlainObject(value) &&
    NOTICED_LIMITS.some((key) => key === value.key) &&
    [value.max, value.used, value.percent].every((number) => typeof number === 'number') &&
    (value.closes_at === null || (typeof value.closes_at === 'string' && !Number.isNaN(Date.parse(value.closes_at))))
  );
}

/** The sentences of the notice, per locale. */
export const LIMIT_NOTICE_MAIL_TEMPLATES: Readonly<Record<MailLocale, LimitNoticeSentences>> = {
  da: {
    subject: '{appName}: En grænse er snart nået',
    intro: 'Så meget har {appName} brugt af sine grænser:',
    limits: {
      contestants: {
        near: 'Kandidater og partier: {used} af {max}.',
        full: 'Kandidater og partier: {used} af {max}. Der kan ikke tilføjes flere.'
      },
      voter_sessions: {
        near: 'Vælgerbesøg: {used} af {max}.',
        full: 'Vælgerbesøg: {used} af {max}. Flere besøg lukkes ind, indtil valget er overstået.'
      },
      voter_days: { near: 'Vælgermodulet lukker: {date}.', full: 'Vælgermodulets tid er udløbet: {date}.' },
      contestant_days: {
        near: 'Kandidat- og partimodulet lukker: {date}.',
        full: 'Kandidat- og partimodulets tid er udløbet: {date}.'
      }
    },
    more: 'Har du brug for mere, så kontakt dem, der driver tjenesten.',
    linkLabel: 'Åbn projektet i administrationsappen'
  },
  en: {
    subject: '{appName}: A limit is about to be reached',
    intro: 'This is how much {appName} has used of its limits:',
    limits: {
      contestants: {
        near: 'Candidates and parties: {used} of {max}.',
        full: 'Candidates and parties: {used} of {max}. No more can be added.'
      },
      voter_sessions: {
        near: 'Voter visits: {used} of {max}.',
        full: 'Voter visits: {used} of {max}. More visits are let in until the election is over.'
      },
      voter_days: { near: 'The voter app closes: {date}.', full: 'The time of the voter app has run out: {date}.' },
      contestant_days: {
        near: 'The candidate and party app closes: {date}.',
        full: 'The time of the candidate and party app has run out: {date}.'
      }
    },
    more: 'If you need more, contact whoever runs the service.',
    linkLabel: 'Open the project in the Admin App'
  },
  et: {
    subject: '{appName}: Piirang on peagi täis',
    intro: 'Rakendus {appName} on oma piirangutest kasutanud:',
    limits: {
      contestants: {
        near: 'Kandidaadid ja erakonnad: {used}/{max}.',
        full: 'Kandidaadid ja erakonnad: {used}/{max}. Rohkem ei saa lisada.'
      },
      voter_sessions: {
        near: 'Valijate külastused: {used}/{max}.',
        full: 'Valijate külastused: {used}/{max}. Külastusi lubatakse edasi kuni valimiste lõpuni.'
      },
      voter_days: { near: 'Valijate rakendus suletakse: {date}.', full: 'Valijate rakenduse aeg on läbi: {date}.' },
      contestant_days: {
        near: 'Kandidaatide ja erakondade rakendus suletakse: {date}.',
        full: 'Kandidaatide ja erakondade rakenduse aeg on läbi: {date}.'
      }
    },
    more: 'Kui vajate rohkem, võtke ühendust teenuse haldajaga.',
    linkLabel: 'Ava projekt haldusrakenduses'
  },
  fi: {
    subject: '{appName}: Raja on pian täynnä',
    intro: 'Palvelu {appName} on käyttänyt rajoistaan näin paljon:',
    limits: {
      contestants: {
        near: 'Ehdokkaat ja puolueet: {used}/{max}.',
        full: 'Ehdokkaat ja puolueet: {used}/{max}. Lisää ei voi lisätä.'
      },
      voter_sessions: {
        near: 'Äänestäjien käynnit: {used}/{max}.',
        full: 'Äänestäjien käynnit: {used}/{max}. Käyntejä päästetään silti sisään, kunnes vaalit ovat ohi.'
      },
      voter_days: {
        near: 'Äänestäjien sovellus sulkeutuu: {date}.',
        full: 'Äänestäjien sovelluksen aika on päättynyt: {date}.'
      },
      contestant_days: {
        near: 'Ehdokkaiden ja puolueiden sovellus sulkeutuu: {date}.',
        full: 'Ehdokkaiden ja puolueiden sovelluksen aika on päättynyt: {date}.'
      }
    },
    more: 'Jos tarvitset lisää, ota yhteyttä palvelun ylläpitäjään.',
    linkLabel: 'Avaa projekti ylläpitosovelluksessa'
  },
  fr: {
    subject: '{appName} : Une limite est bientôt atteinte',
    intro: 'Voici ce que {appName} a utilisé de ses limites :',
    limits: {
      contestants: {
        near: 'Candidats et partis : {used} sur {max}.',
        full: 'Candidats et partis : {used} sur {max}. Il n’est plus possible d’en ajouter.'
      },
      voter_sessions: {
        near: 'Visites d’électeurs : {used} sur {max}.',
        full: 'Visites d’électeurs : {used} sur {max}. Les visites restent admises jusqu’à la fin de l’élection.'
      },
      voter_days: {
        near: 'Fermeture de l’application des électeurs : {date}.',
        full: 'La période de l’application des électeurs est terminée : {date}.'
      },
      contestant_days: {
        near: 'Fermeture de l’application des candidats et partis : {date}.',
        full: 'La période de l’application des candidats et partis est terminée : {date}.'
      }
    },
    more: 'S’il vous en faut plus, contactez le responsable du service.',
    linkLabel: 'Ouvrir le projet dans l’application d’administration'
  },
  lb: {
    subject: '{appName}: Eng Limitt ass geschwënn erreecht',
    intro: 'Sou vill huet {appName} vu senge Limitte gebraucht:',
    limits: {
      contestants: {
        near: 'Kandidaten a Parteien: {used} vun {max}.',
        full: 'Kandidaten a Parteien: {used} vun {max}. Et kënne keng méi derbäikommen.'
      },
      voter_sessions: {
        near: 'Visitte vu Wieler: {used} vun {max}.',
        full: 'Visitte vu Wieler: {used} vun {max}. Weider Visitte ginn eragelooss, bis d’Wal eriwwer ass.'
      },
      voter_days: {
        near: 'D’Wieler-Applikatioun geet zou: {date}.',
        full: 'D’Zäit vun der Wieler-Applikatioun ass ofgelaf: {date}.'
      },
      contestant_days: {
        near: 'D’Kandidaten- a Parteien-Applikatioun geet zou: {date}.',
        full: 'D’Zäit vun der Kandidaten- a Parteien-Applikatioun ass ofgelaf: {date}.'
      }
    },
    more: 'Wann Dir méi braucht, kontaktéiert w.e.g. de Bedreiwer vum Service.',
    linkLabel: 'De Projet an der Administratiounsapp opmaachen'
  },
  sv: {
    subject: '{appName}: En gräns är snart nådd',
    intro: 'Så mycket har {appName} använt av sina gränser:',
    limits: {
      contestants: {
        near: 'Kandidater och partier: {used} av {max}.',
        full: 'Kandidater och partier: {used} av {max}. Fler kan inte läggas till.'
      },
      voter_sessions: {
        near: 'Väljarbesök: {used} av {max}.',
        full: 'Väljarbesök: {used} av {max}. Fler besök släpps in tills valet är över.'
      },
      voter_days: { near: 'Väljarappen stängs: {date}.', full: 'Väljarappens tid har gått ut: {date}.' },
      contestant_days: {
        near: 'Kandidat- och partiappen stängs: {date}.',
        full: 'Kandidat- och partiappens tid har gått ut: {date}.'
      }
    },
    more: 'Kontakta den som driver tjänsten om du behöver mer.',
    linkLabel: 'Öppna projektet i administrationsapplikationen'
  }
};
