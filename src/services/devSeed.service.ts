import { apiSend } from '@/services/api.service';

/**
 * Wipes and reseeds the local emulator database with the fictional sample data; the API refuses it anywhere else.
 */
export const seedSampleData = async (): Promise<void> => {
  await apiSend('POST', '/dev/seed');
};
