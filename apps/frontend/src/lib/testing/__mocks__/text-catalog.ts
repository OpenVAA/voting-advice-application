import type { TextCatalog } from '#lib/admin/texts/catalog.type.ts';

/** The unit-test stand-in of `virtual:openvaa/text-catalog`: one text of each kind. */
export const TEXT_CATALOG: TextCatalog = {
  'common.next': { shipped: { en: 'Next', fi: 'Seuraava', sv: 'Nästa' } },
  'common.greeting': { shipped: { en: "It''s {name}, <b>hello</b>", fi: 'Hei {name}', sv: 'Hej {name}' } },
  'results.count': {
    shipped: {
      en: '{count, plural, =1 {1 result} other {{count} results}}',
      fi: '{count, plural, =1 {1 tulos} other {{count} tulosta}}',
      sv: '{count} resultat'
    }
  },
  'privacy.date': {
    shipped: { en: 'Given {day, date, ::yMMd}.', fi: 'Annettu {day, date, ::yMMd}.', sv: 'Gavs {day, date, ::yMMd}.' }
  },
  'dynamic.appName': { shipped: { en: 'Election Compass', fi: 'Vaalikone', sv: 'Valkompassen' } },
  'contestantApp.start': { shipped: { en: 'Start', fi: 'Aloita', sv: 'Börja' } },
  'accountAccess.signIn.subject': {
    shipped: { en: "{appName}: here's your link", fi: '{appName}: linkkisi', sv: '{appName}: din länk' },
    plain: true,
    maxLength: 40,
    singleLine: true
  }
};
