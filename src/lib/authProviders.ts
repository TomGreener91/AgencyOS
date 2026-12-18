/** Supported sign-in providers that can be enabled per deployment via VITE_AUTH_PROVIDERS. */
export const AUTH_PROVIDERS = ['google', 'email'] as const;

export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

const DEFAULT_AUTH_PROVIDERS: readonly AuthProvider[] = ['google', 'email'];

const isAuthProvider = (value: string): value is AuthProvider =>
  (AUTH_PROVIDERS as readonly string[]).includes(value);

/**
 * Parses VITE_AUTH_PROVIDERS (comma-separated) into the enabled sign-in providers for this build.
 * Defaults to all providers when unset or blank so base deployments need no extra configuration.
 */
export function readAuthProviders(raw: string | undefined): Set<AuthProvider> {
  const trimmed = raw?.trim() ?? '';
  if (!trimmed) {
    return new Set(DEFAULT_AUTH_PROVIDERS);
  }

  const tokens = trimmed
    .split(',')
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);

  if (!tokens.length) {
    return new Set(DEFAULT_AUTH_PROVIDERS);
  }

  const invalid = tokens.filter((token) => !isAuthProvider(token));
  if (invalid.length) {
    throw new Error(
      `Unknown VITE_AUTH_PROVIDERS entry: ${invalid.join(', ')}. Supported: ${AUTH_PROVIDERS.join(', ')}.`,
    );
  }

  return new Set(tokens.filter(isAuthProvider));
}
