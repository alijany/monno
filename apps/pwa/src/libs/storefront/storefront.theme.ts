import type { CSSProperties } from 'react';

/**
 * Shared by the storefront (`app/[locale]/s`), which applies a theme, and the
 * partner dashboard, which previews them for choosing. The names are the
 * API's closed set (`storefront.page.manifest.json` `themes`): the presets,
 * then `custom`, which derives a theme from the page's `brandColor`.
 */
export const STOREFRONT_PRESET_IDS = [
  'meadow',
  'forest',
  'turquoise',
  'sky',
  'harbor',
  'ocean',
  'indigo',
  'lavender',
  'plum',
  'night',
  'sunflower',
  'saffron',
  'sand',
  'clay',
] as const;
export type StorefrontPreset = (typeof STOREFRONT_PRESET_IDS)[number];

export const STOREFRONT_THEME_IDS = [...STOREFRONT_PRESET_IDS, 'custom'] as const;
export type StorefrontTheme = (typeof STOREFRONT_THEME_IDS)[number];

/** What the API accepts as a brand color: `#rrggbb`. */
export const BRAND_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/**
 * Storefront themes (E10-6): CSS-variable values the storefront shell applies
 * and the `storefront-*` Tailwind colors read (`tailwind.config.ts`). A
 * partner picks a preset or gives one brand color; they never set a text
 * color, which is what keeps every storefront inside the contrast rules of
 * `DESIGN_LANGUAGE.md` §Storefront theme presets.
 *
 * Every text pairing measures at least 4.5:1 — `ink` and `accent` on white,
 * canvas and `tint`; white on `accent`; `hero-ink` and `hero-muted` on `hero`;
 * and slate-700 body text on `tint`. The hand-tuned presets were measured;
 * `deriveTheme()` enforces the same pairings for any color.
 */
export interface ThemeValues {
  /** Display headings on white or canvas. */
  ink: string;
  /** Accent text and links on white or canvas; decorative rules. */
  accent: string;
  /** The hero band's background, its heading and its subtitle. */
  hero: string;
  heroInk: string;
  heroMuted: string;
  /** Quiet panel fill (FAQ, profile). */
  tint: string;
}

// --- color math -------------------------------------------------------------

const WHITE = '#FFFFFF';
const CANVAS = '#FAF9F9';
const MIN_CONTRAST = 4.5;

type Hsl = { h: number; s: number; l: number };

function rgb(hex: string): [number, number, number] {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((part) => Math.round(part).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((part) => {
    const c = part / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two colors. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function toHsl(hex: string): Hsl {
  const [r, g, b] = rgb(hex).map((part) => part / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}

function fromHsl({ h, s, l }: Hsl): string {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return toHex([f(0) * 255, f(8) * 255, f(4) * 255]);
}

/**
 * `hsl` darkened step by step until it reaches `MIN_CONTRAST` against every
 * background. Black always gets there, so this always returns a passing color.
 */
function darkenUntil(hsl: Hsl, backgrounds: string[]): string {
  for (let l = hsl.l; l > 0; l -= 0.01) {
    const candidate = fromHsl({ ...hsl, l });
    if (backgrounds.every((bg) => contrast(candidate, bg) >= MIN_CONTRAST)) {
      return candidate;
    }
  }
  return '#000000';
}

/** `from` moved `amount` of the way toward `to`, in RGB. */
function mix(from: string, to: string, amount: number): string {
  const a = rgb(from);
  const b = rgb(to);
  return toHex([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as [number, number, number]);
}

/**
 * A full theme from one brand color. The hero band is the color itself — what
 * a brand wants to see — and everything that carries text is chosen or
 * corrected so every pairing in the rules above passes, whatever the color.
 */
export function deriveTheme(brandColor: string): ThemeValues {
  const hero = BRAND_COLOR_PATTERN.test(brandColor) ? brandColor.toUpperCase() : '#4D7F1C';
  const base = toHsl(hero);
  // Grays stay gray rather than picking up a stray hue.
  const s = Math.min(base.s, 0.65);

  // Light enough that slate-700 body text always reads on it.
  const tint = fromHsl({ h: base.h, s: Math.min(s, 0.5), l: 0.965 });
  const surfaces = [WHITE, CANVAS, tint];
  const ink = darkenUntil({ h: base.h, s: Math.min(s, 0.6), l: 0.2 }, surfaces);
  // The brand color itself when it is dark enough to read, else a deeper shade.
  const accent = surfaces.every((bg) => contrast(hero, bg) >= MIN_CONTRAST)
    ? hero
    : darkenUntil({ ...base, s }, surfaces);

  // White text when it reads on the band; otherwise the darkest ink there is.
  const heroInk =
    contrast(WHITE, hero) >= MIN_CONTRAST ? WHITE : darkenUntil({ h: base.h, s, l: 0.15 }, [hero]);
  // A softer subtitle, pulled back toward the heading color until it passes.
  let heroMuted = heroInk;
  for (let amount = 0.25; amount > 0; amount -= 0.025) {
    const candidate = mix(heroInk, hero, amount);
    if (contrast(candidate, hero) >= MIN_CONTRAST) {
      heroMuted = candidate;
      break;
    }
  }

  return { ink, accent, hero, heroInk, heroMuted, tint };
}

// --- presets ----------------------------------------------------------------

/** The hand-tuned presets; each value was measured against the rules above. */
const TUNED: Record<
  Exclude<StorefrontPreset, 'forest' | 'sky' | 'ocean' | 'lavender' | 'plum' | 'sunflower'>,
  ThemeValues
> = {
  // Keep the partner's chosen green preset independent of monno's brand palette.
  meadow: {
    ink: '#00382F',
    accent: '#4D7F1C',
    hero: '#F5FBEA',
    heroInk: '#00382F',
    heroMuted: '#3F651E',
    tint: '#F5FBEA',
  },
  turquoise: {
    ink: '#003F3D',
    accent: '#006E6A',
    hero: '#E3F5F3',
    heroInk: '#003F3D',
    heroMuted: '#0A5652',
    tint: '#E8F6F4',
  },
  harbor: {
    ink: '#0B3B5C',
    accent: '#1D5F8A',
    hero: '#0B3B5C',
    heroInk: '#FFFFFF',
    heroMuted: '#D3E4F0',
    tint: '#EEF5FA',
  },
  indigo: {
    ink: '#28245F',
    accent: '#4A43A6',
    hero: '#28245F',
    heroInk: '#FFFFFF',
    heroMuted: '#D8D6F4',
    tint: '#F0EFFA',
  },
  night: {
    ink: '#1F2933',
    accent: '#3E4C59',
    hero: '#1F2933',
    heroInk: '#FFFFFF',
    heroMuted: '#D3D9DF',
    tint: '#F1F3F5',
  },
  saffron: {
    ink: '#4A3300',
    accent: '#875700',
    hero: '#FFF4D6',
    heroInk: '#4A3300',
    heroMuted: '#6B4A00',
    tint: '#FFF6DE',
  },
  sand: {
    ink: '#45372A',
    accent: '#76593A',
    hero: '#F1E9DB',
    heroInk: '#45372A',
    heroMuted: '#665038',
    tint: '#F5EFE5',
  },
  clay: {
    ink: '#5A2814',
    accent: '#9A3F1C',
    hero: '#FBF0E8',
    heroInk: '#5A2814',
    heroMuted: '#7A3A20',
    tint: '#FBF0E8',
  },
};

/**
 * The bolder and lighter presets, derived from one color each by the same
 * rules a partner's brand color goes through. None is coral or red: coral is
 * monno's action color.
 */
export const STOREFRONT_THEMES: Record<StorefrontPreset, ThemeValues> = {
  ...TUNED,
  forest: deriveTheme('#1F5C3A'),
  sky: deriveTheme('#DCEEFB'),
  ocean: deriveTheme('#0B5FC6'),
  lavender: deriveTheme('#ECE6FB'),
  plum: deriveTheme('#5B2A82'),
  sunflower: deriveTheme('#F6C744'),
};

/** The values one page's theme resolves to. */
export function themeColors(theme: StorefrontTheme, brandColor?: string): ThemeValues {
  if (theme === 'custom') return deriveTheme(brandColor ?? '');
  // An unknown name cannot reach here through the API; fall back anyway
  // rather than render a page with no colors.
  return STOREFRONT_THEMES[theme] ?? STOREFRONT_THEMES.meadow;
}

/** The style that puts one page's theme variables on the storefront's root. */
export function storefrontThemeStyle(
  theme: StorefrontTheme,
  brandColor?: string,
): CSSProperties {
  const values = themeColors(theme, brandColor);
  return {
    '--sf-ink': values.ink,
    '--sf-accent': values.accent,
    '--sf-hero': values.hero,
    '--sf-hero-ink': values.heroInk,
    '--sf-hero-muted': values.heroMuted,
    '--sf-tint': values.tint,
  } as CSSProperties;
}

