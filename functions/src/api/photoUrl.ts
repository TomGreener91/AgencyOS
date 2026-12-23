// Staff photos load in other people's browsers, so a saved address may only point at this project's
// own Storage, or anyone allowed to set their photo could see who views it.
import { ApiError } from './access';

const DOWNLOAD_HOST = 'https://firebasestorage.googleapis.com';
const FOLDER = 'profile_pictures%2F';

const parse = (value: string): URL | undefined => {
  try {
    return new URL(value);
  } catch {
    return undefined;
  }
};

/** Whether the address is a download URL for a file directly under `profile_pictures/`. */
const isStoragePhoto = (value: string): boolean => {
  const url = parse(value);
  if (!url || url.username || url.password) return false;

  // The emulator's bucket is a local stand-in, so only its host is checked.
  const emulator = process.env.FIREBASE_STORAGE_EMULATOR_HOST;
  const bucket = emulator ? '[^/]+' : process.env.STORAGE_BUCKET?.replaceAll('.', '\\.');
  if (!bucket || url.origin !== (emulator ? `http://${emulator}` : DOWNLOAD_HOST)) return false;

  return new RegExp(`^/v0/b/${bucket}/o/${FOLDER}(?:(?!%2F)[^/])+$`, 'i').test(url.pathname);
};

/** Refuses a photo address that is not one of this project's own uploads. */
export const assertStoragePhoto = (value: string): void => {
  if (!isStoragePhoto(value))
    throw new ApiError(400, 'The photo must be one uploaded to this app.');
};
