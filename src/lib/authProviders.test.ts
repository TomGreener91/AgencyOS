import { describe, expect, it } from 'vitest';
import { readAuthProviders } from '@/lib/authProviders';

describe('readAuthProviders', () => {
  it('defaults to google and email when unset or blank', () => {
    expect(readAuthProviders(undefined)).toEqual(new Set(['google', 'email']));
    expect(readAuthProviders('')).toEqual(new Set(['google', 'email']));
    expect(readAuthProviders('   ')).toEqual(new Set(['google', 'email']));
  });

  it('parses a single provider', () => {
    expect(readAuthProviders('email')).toEqual(new Set(['email']));
    expect(readAuthProviders('google')).toEqual(new Set(['google']));
  });

  it('normalizes whitespace and casing for comma-separated providers', () => {
    expect(readAuthProviders(' Google , EMAIL ')).toEqual(new Set(['google', 'email']));
  });

  it('throws on unknown provider names', () => {
    expect(() => readAuthProviders('email,github')).toThrow(
      /Unknown VITE_AUTH_PROVIDERS entry: github/,
    );
  });
});
