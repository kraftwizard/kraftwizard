// The library's `kwf-*` tokens, from their one definition. The demo compiles
// the library's source stylesheet with this config, so a hand-copied list here
// breaks the build whenever the library adds a token.
const { themed, kwfTheme } = require('../components/tailwind.tokens.cjs');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    '../components/src/**/*.{js,ts,jsx,tsx}',
    '../builder/src/**/*.{js,ts,jsx,tsx}',
  ],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        // Site tokens — the marketing site and docs.
        bg: themed('--bg', '#faf9f7'),
        'surface-1': themed('--surface-1', '#ffffff'),
        'surface-2': themed('--surface-2', '#f4f2ef'),
        'surface-hover': themed('--surface-hover', '#ece9e4'),
        line: themed('--border', '#e8e5e0'),
        'line-strong': themed('--border-strong', '#d6d2cb'),
        'ink-1': themed('--text-1', '#1c1917'),
        'ink-2': themed('--text-2', '#57534e'),
        'ink-3': themed('--text-3', '#a8a29e'),
        accent: themed('--accent', '#6844e6'),
        'accent-hover': themed('--accent-hover', '#5634bf'),
        'accent-soft': themed('--accent-soft', '#efeaff'),

        // Form-theme tokens — the library's public contract.
        ...kwfTheme.colors,
      },
      spacing: kwfTheme.spacing,
      fontSize: kwfTheme.fontSize,
      fontFamily: {
        ...kwfTheme.fontFamily,
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: kwfTheme.borderRadius,
      boxShadow: {
        ...kwfTheme.boxShadow,
        card: 'var(--shadow-card)',
        'card-hover': 'var(--shadow-card-hover)',
        glow: '0 0 40px -12px rgba(124, 90, 255, 0.45)',
      },
      backgroundImage: {
        'accent-gradient': 'linear-gradient(135deg, var(--gradient-from), var(--gradient-to))',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.4s cubic-bezier(0.2, 0.8, 0.2, 1) both',
      },
    },
  },
  plugins: [],
};

