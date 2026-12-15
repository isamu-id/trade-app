/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      height: {
        104: "26rem",
      },
      colors: {
        ink: "#1a1a1a",
        subtle: "#6b7280",
        hairline: "#e5e7eb",
        gold: "rgb(var(--color-gold) / <alpha-value>)",
        "gold-soft": "rgb(var(--color-gold-soft) / <alpha-value>)",
        "gold-ink": "rgb(var(--color-gold-ink) / <alpha-value>)",
        "on-gold": "rgb(var(--color-on-gold) / <alpha-value>)",
      },
      fontFamily: {
        display: ["system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
