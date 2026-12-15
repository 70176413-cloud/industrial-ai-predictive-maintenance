/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F6F8FC", navy: { 900: "#101B35", 700: "#172B4D", 600: "#223B66" }, brand: "#3678F6", cyan: "#32C5E9",
        ink: "#18243A", muted: "#5B6A80", ok: "#16A36A", warn: "#B9770E", bad: "#E14B55",
      },
      boxShadow: { card: "0 1px 2px rgba(16,27,53,.06), 0 8px 24px -12px rgba(16,27,53,.14)" },
      fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"] },
    },
  },
  plugins: [],
};
