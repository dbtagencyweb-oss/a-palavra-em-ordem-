import type { Config } from 'tailwindcss'

// Tokens from docs/02-design-som-midia.md
export default {
  content: ['./index.html', './lp/index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: { DEFAULT: '#f6eee6', 2: '#eee0d5' },
        card: '#fffaf6',
        // ink-3 darkened from #8A8D98 for AA contrast (Sprint 5 review).
        ink: { DEFAULT: '#222231', 2: '#4A4F5E', 3: '#6A6D75' },
        // `*-ink`: text shades of the accents that pass AA on paper/card (4.5:1).
        ember: { DEFAULT: '#C4572E', soft: '#F3DCCF', ink: '#A34826', button: '#C0552D' },
        // Bronze brand accent, exposed under the existing utility names.
        gold: { DEFAULT: '#a96845', soft: '#f1dace', ink: '#854a31' },
        olive: { DEFAULT: '#5D6B3B', soft: '#E1E6D2' },
        line: '#e4d4c8',
      },
      fontFamily: {
        display: ['var(--font-literary)'],
        serif: ['var(--font-literary)'],
        sans: ['var(--font-interface)'],
      },
      borderRadius: { card: '18px', btn: '14px' },
      boxShadow: {
        card: '0 1px 0 rgba(34,34,49,.04), 0 8px 24px -12px rgba(34,34,49,.18)',
        pill: '0 2px 0 #e4d4c8',
      },
    },
  },
  plugins: [],
} satisfies Config
