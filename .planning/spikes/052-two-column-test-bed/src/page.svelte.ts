import type { View } from './knobs';

export const page = $state<{ view: View }>({ view: 'results' });
