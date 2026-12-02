import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/ui/**/*.{js,ts,jsx,tsx,mdx}",
    // Shared tone maps live here (`libs/format/format.tour.ts`).
    "./src/libs/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#FFF1F3',
          100: '#FFE2E6',
          200: '#FFC5CD',
          300: '#FF96A5',
          400: '#FF6378',
          500: '#FF3853',
          600: '#E51D3B',
          700: '#B5122D',
          800: '#94152B',
          900: '#79182A',
          950: '#450815',
          DEFAULT: '#FF3853',
          ink: '#FFFFFF',
        },
        brand: {
          ink: '#201C1D',
        },
        canvas: '#FAF9F9',
        // Light tile for repeated items on white public pages (tour cards).
        surface: {
          soft: '#F5F2F2',
        },
        line: '#E9E4E5',
        // Partner storefront theme presets (E10-6). Set per storefront by
        // `storefront.theme.ts`; legal only inside the storefront shell.
        storefront: {
          ink: 'var(--sf-ink)',
          accent: 'var(--sf-accent)',
          hero: 'var(--sf-hero)',
          'hero-ink': 'var(--sf-hero-ink)',
          'hero-muted': 'var(--sf-hero-muted)',
          tint: 'var(--sf-tint)',
        },
      },
      boxShadow: {
        lift: '0 16px 36px -28px rgb(32 28 29 / 0.38)',
      },
      keyframes: {
        // Tab panels referenced `animate-fadeIn` without it ever being defined,
        // so switching tabs swapped content with no transition at all.
        fadeIn: {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
      },
      animation: {
        fadeIn: 'fadeIn 200ms ease-out',
      },
      fontFamily: {
        yekan: ['var(--font-yekan)'],
        inter: [
          'var(--font-inter)',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
