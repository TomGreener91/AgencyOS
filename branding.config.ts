import { scale, type Options, type Shade, type Target } from '@greener-games/vite-branding';

/** AgencyOS's own raw palette, limited to the shades `main.css` defines. */
const own = (hue: string, shades: Shade[]): Target[] => scale(`brand-${hue}`, shades);

/** AgencyOS's own wording, and the theme variables each brand colour replaces. */
export const brandingOptions: Options = {
  defaults: {
    name: 'AgencyOS',
    title: '{name}',
    tagline: 'Sign in to manage your agency',
    description: 'The {name} workspace.',
  },
  targets: {
    primary: [
      ['color-primary-hover', 700],
      ...scale('blue'),
      ...own('blue', [50, 100, 400, 500, 600, 700, 900]),
    ],
    accent: [...scale('purple'), ...scale('indigo'), ...own('purple', [100, 400, 500, 600])],
    success: [...scale('emerald'), ...scale('green'), ...own('green', [100, 400, 500, 600])],
    warning: [...scale('amber'), ...own('amber', [100, 500, 600])],
    danger: [...scale('red'), ...scale('rose'), ...own('red', [50, 100, 400, 500, 600])],
    neutral: [...scale('slate'), ...own('slate', [50, 100, 200, 400, 600, 800, 900, 950])],
  },
  // The dark theme has its own primary.
  darkRoles: ['primary'],
};
