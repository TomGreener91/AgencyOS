import { readonly, ref } from 'vue';
import { DEFAULT_CRM_SETTINGS } from '@/config/defaults';

const crm = readonly(ref(DEFAULT_CRM_SETTINGS));

/**
 * Exposes the CRM behaviour settings (fixed defaults for now), so a settings source can be reintroduced in one place.
 */
export const useCrmSettings = () => ({ crm });
