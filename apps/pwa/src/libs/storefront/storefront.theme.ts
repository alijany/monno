import type { CSSProperties } from 'react';

/**
 * Shared by the storefront (`app/[locale]/s`), which applies a preset, and the
 * partner dashboard, which previews them for choosing. The names are the
 * API's closed set (`storefront.page.manifest.json` `themes`).
 */
export const STOREFRONT_THEME_IDS = ['meadow', 'harbor', 'clay'] as const;
export type StorefrontTheme = (typeof STOREFRONT_THEME_IDS)[number];

/**
 * Storefront theme presets (E10-6): a closed set of CSS-variable values the
 * storefront shell applies and the `storefront-*` Tailwind colors read
 * (`tailwind.config.ts`). Partners pick a preset; they never supply a color,
 * which is what keeps every storefront inside the contrast rules of
 * `DESIGN_LANGUAGE.md` §Storefront theme presets.
 *
 * Every text pairing below measures at least 4.5:1 — `ink` and `accent` on
 * white and canvas, `hero-ink` and `hero-muted` on `hero`, and slate-700 body
 * text on `tint`. Re-measure when changing a value.
 */
interface ThemeValues {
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

export const STOREFRONT_THEMES: Record<StorefrontTheme, ThemeValues> = {
  // Keep the partner's chosen green preset independent of monno's brand palette.
  meadow: {
    ink: '#00382F',
    accent: '#4D7F1C',
    hero: '#F5FBEA',
    heroInk: '#00382F',
    heroMuted: '#3F651E',
    tint: '#F5FBEA',
  },
  harbor: {
    ink: '#0B3B5C',
    accent: '#1D5F8A',
    hero: '#0B3B5C',
    heroInk: '#FFFFFF',
    heroMuted: '#D3E4F0',
    tint: '#EEF5FA',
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

/** The style that puts one preset's variables on the storefront's root. */
export function storefrontThemeStyle(theme: StorefrontTheme): CSSProperties {
  // An unknown name cannot reach here through the API; fall back anyway
  // rather than render a page with no colors.
  const values = STOREFRONT_THEMES[theme] ?? STOREFRONT_THEMES.meadow;
  return {
    '--sf-ink': values.ink,
    '--sf-accent': values.accent,
    '--sf-hero': values.hero,
    '--sf-hero-ink': values.heroInk,
    '--sf-hero-muted': values.heroMuted,
    '--sf-tint': values.tint,
  } as CSSProperties;
}
