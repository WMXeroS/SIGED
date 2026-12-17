/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#002060',
          deep: '#0A2540',
          soft: '#EEF2F9',
        },
        semgreen: {
          chart: '#92D050',
          text: '#4D8B1F',
        },
        semyellow: {
          chart: '#FACC15',
          text: '#A16207',
        },
        semred: {
          chart: '#EF1D23',
          text: '#DC2626',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
