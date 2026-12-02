/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app/**/*.{js,jsx}",
    "./components/**/*.{js,jsx}",
    "./lib/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        "tn-bg": "#F5F6F3",
        "tn-surface": "#FFFFFF",
        "tn-ink": "#10131A",
        "tn-muted": "#5B6472",
        "tn-faint": "#93989F",
        "tn-border": "#E4E6E1",
        "tn-blue": "#0554FB",
        "tn-blue-deep": "#0D2660",
        "tn-blue-tint": "#E7ECFF",
        "tn-blue-tint-2": "#CFDBFF",
        "tn-green": "#1E9E5A",
        "tn-green-deep": "#157C46",
        "tn-green-tint": "#E3F5EA",
        "tn-green-tint-2": "#C9EBD7",
        "tn-amber": "#B4761F",
        "tn-amber-tint": "#FBF0DE",
        "tn-red": "#C0392B",
        "tn-red-tint": "#FBE7E4",
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      boxShadow: {
        soft: "0 1px 2px rgba(16,19,26,0.06)",
        card: "0 8px 24px rgba(13,38,96,0.10)",
        deep: "0 20px 48px rgba(13,38,96,0.14)",
      },
      borderRadius: {
        sm: "8px",
        md: "14px",
        lg: "22px",
      },
    },
  },
  plugins: [],
};

