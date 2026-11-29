import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/ui/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#F5FBEA',
          100: '#EAF6D3',
          200: '#D7EDAA',
          300: '#BBDF75',
          400: '#9BD045',
          500: '#84C82B',
          600: '#68A620',
          700: '#4D7F1C',
          800: '#3F651E',
          900: '#36551E',
          950: '#1A2F0C',
          DEFAULT: '#84C82B',
          ink: '#17320B',
        },
        brand: {
          ink: '#00382F',
        },
        canvas: '#F7F8F4',
        line: '#E2E7DE',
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
        lift: '0 16px 36px -28px rgb(0 56 47 / 0.38)',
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
