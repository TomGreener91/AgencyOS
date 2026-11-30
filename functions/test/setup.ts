const TEST_PROJECT_ID = 'demo-agencyos-test';

/** Returns the test emulator's host, or throws so a test can never reach dev data or a live project. */
function requireTestEmulator(): string {
  if (process.env.GCLOUD_PROJECT !== TEST_PROJECT_ID) {
    throw new Error(
      `Functions tests must run against the ${TEST_PROJECT_ID} emulator. Use npm run test:functions.`,
    );
  }
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  if (!host) {
    throw new Error('FIRESTORE_EMULATOR_HOST is not set. Use npm run test:functions.');
  }
  return host;
}

/** Deletes every document in the test emulator's database so each test starts from empty. */
export async function clearFirestore(): Promise<void> {
  const host = requireTestEmulator();
  const response = await fetch(
    `http://${host}/emulator/v1/projects/${TEST_PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  if (!response.ok) {
    throw new Error(
      `Clearing the Firestore emulator failed: ${response.status} ${await response.text()}`,
    );
  }
}

// Registered in setupFiles, so this runs before any test file can import the Admin SDK and write.
requireTestEmulator();
