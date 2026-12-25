/**
 * The customization members `get_public_app_settings` answers for a closed project: the branding, the posters, the share image and the partner logos a caller who can read no settings row of it still sees.
 */
export const PUBLIC_CUSTOMIZATION_KEYS = [
  'theme',
  'font',
  'favicon',
  'publisherLogo',
  'publisherName',
  'poster',
  'contestantPoster',
  'adminPoster',
  'shareImage',
  'partnerLogos'
] as const;
