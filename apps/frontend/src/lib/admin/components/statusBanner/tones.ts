import type { IconName } from '#lib/components/icon/index.ts';
import type { StatusBannerTone } from './StatusBanner.type';

/** How each tone of a message looks: the colour of a box's border, the colour of a line of text, and the icon. */
export const TONES: Record<StatusBannerTone, { border: string; text: string; icon: IconName }> = {
  info: { border: 'border-info', text: 'text-info', icon: 'info' },
  success: { border: 'border-success', text: 'text-success', icon: 'check' },
  warning: { border: 'border-warning', text: 'text-warning', icon: 'warning' },
  error: { border: 'border-error', text: 'text-error', icon: 'important' }
};
