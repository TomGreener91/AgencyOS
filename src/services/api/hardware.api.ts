import { apiGet, apiSend } from '@/services/api.service';
import type { HardwareItem } from '@/types';

const address = (id: string): string => `/hardware/${encodeURIComponent(id)}`;

/** Lists hardware, archived included, for one assignee or for everything when no id is given. */
export const getHardware = async (staffId?: string): Promise<HardwareItem[]> =>
  (await apiGet<{ hardware: HardwareItem[] }>('/hardware', { staffId })).hardware;

/** Creates a hardware item and returns the stored record. */
export const addHardware = async (item: HardwareItem): Promise<HardwareItem> =>
  (await apiSend<{ item: HardwareItem }>('POST', '/hardware', { item })).item;

/** Saves a hardware item (check-out and check-in included) and returns the stored record. */
export const saveHardware = async (item: HardwareItem): Promise<HardwareItem> =>
  (await apiSend<{ item: HardwareItem }>('PUT', address(item.id), { item })).item;

/** Archives a hardware item. */
export const archiveHardware = async (id: string): Promise<void> => {
  await apiSend<void>('DELETE', address(id));
};
