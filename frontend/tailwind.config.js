/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: '#13111c',
        surface: '#1c1929',
        line: '#302b45',
        paper: '#f3f1fa',
        muted: '#a7a1bd',
        violet: { DEFAULT: '#6d5ae6', hover: '#7d6cf0', soft: '#a99cff' },
      },
      fontFamily: {
        sans: ['"Figtree Variable"', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque Variable"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
