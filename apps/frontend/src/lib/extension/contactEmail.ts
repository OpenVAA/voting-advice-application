import { staticSettings } from '@openvaa/app-shared';

/** The deployment's contact address: `admin.email` of the static settings, with the overlay's `staticSettings.json` merged in. */
export const contactEmail: string = staticSettings.admin.email;
