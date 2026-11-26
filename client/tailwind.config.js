/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx}',
  ],
  theme: {
    extend: {
      // ── ZipCrib design tokens (Solarized light + sage green) ──────────────
      colors: {
        // Backgrounds
        bg:           '#FDF6E3',   // page background
        'surface-alt':'#EEE8D5',  // alt sections, card borders, hairlines

        // Text
        heading:      '#073642',   // headings and key numbers
        body:         '#586E75',   // paragraphs and labels

        // Primary (deep sage)
        primary: {
          DEFAULT:    '#4F6F4B',
          hover:      '#3F5B3A',
        },

        // Sage fills
        'sage-fill':  '#9CAF88',   // chips, selected cards
        'sage-tint':  '#E3EAD9',   // dot-matrix field, hover bg

        // Accents
        highlight:    '#CB4B16',   // "available now" pins, seasonal badges, warnings
        error:        '#DC322F',   // validation errors, rejected states
      },

      // ── Typography ────────────────────────────────────────────────────────
      fontFamily: {
        // Newsreader is used for display headings (the ZipCrib wordmark, hero h1)
        display: ['Newsreader', 'Georgia', 'serif'],
        // Inter is the default UI / body font
        sans:    ['Inter', 'system-ui', 'sans-serif'],
        // Noto Sans Bengali for Bangla text in AI outputs and the search box
        bangla:  ['"Noto Sans Bengali"', 'sans-serif'],
      },

      // ── Shape ─────────────────────────────────────────────────────────────
      borderRadius: {
        card: '16px',   // all listing cards
      },

      // ── Elevation ─────────────────────────────────────────────────────────
      boxShadow: {
        // Soft card shadow inspired by the Sentinel design reference
        card: '0 1px 2px rgba(0,0,0,0.04), 0 4px 16px rgba(0,0,0,0.07)',
      },

      // ── Spacing rhythm ────────────────────────────────────────────────────
      // All spacing steps from the 4px base are already in Tailwind's
      // default scale (1 = 4px, 2 = 8px …). No overrides needed.

      // ── Motion ────────────────────────────────────────────────────────────
      transitionDuration: {
        DEFAULT: '150ms',
      },
    },
  },
  plugins: [],
};
