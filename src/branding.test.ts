import { readFileSync } from 'node:fs';
import { brandCss, parseBrand } from '@greener-games/vite-branding';
import { describe, expect, it } from 'vitest';
import { brandingOptions } from '../branding.config';

const ROLES = [
  'primary',
  'secondary',
  'accent',
  'success',
  'warning',
  'danger',
  'info',
  'neutral',
  'background',
  'surface',
  'text',
  'textMuted',
];

describe('instance branding', () => {
  const theme = readFileSync('src/assets/main.css', 'utf8').replace(/\r\n/g, '\n');
  const colors = Object.fromEntries(ROLES.map((role) => [role, '#123456']));
  const out = brandCss(
    parseBrand(JSON.stringify({ colors }), null, null, brandingOptions.defaults),
    brandingOptions.targets,
    brandingOptions.darkRoles,
  );

  it('never puts a light setting over a dark value', () => {
    const dark = /\n\.dark \{([\s\S]*?)\n\}/.exec(theme)![1];
    const everyMode = /(^|\n):root \{([^}]*)\}/.exec(out)?.[2] ?? '';
    const tokens = [...dark.matchAll(/(--[\w-]+):/g)].map((match) => match[1]);
    expect(tokens.length).toBeGreaterThan(5);
    expect(tokens.filter((token) => everyMode.includes(`${token}:`))).toEqual([]);
  });

  it('only overrides theme variables that exist', () => {
    const own = Object.values(brandingOptions.targets ?? {})
      .flat()
      .filter(([name]) => /^color-(brand|primary)-/.test(name));
    expect(own.filter(([name]) => !theme.includes(`--${name}:`))).toEqual([]);
  });
});
