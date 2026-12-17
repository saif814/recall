/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0e1012",
        surface: "#14171a",
        raised: "#1a1e22",
        line: "#262b31",
        linestrong: "#3a4048",
        fg: "#e8eaed",
        muted: "#9097a2",
        faint: "#666d78",
        mark: "#f0d36b",
        danger: "#e5625e",
        ok: "#5fb98a",
      },
      fontFamily: {
        sans: ['"Inter"', "ui-sans-serif", "system-ui", "-apple-system", '"Segoe UI"', "Roboto", "sans-serif"],
        serif: ['"Newsreader"', "ui-serif", "Georgia", "Cambria", '"Times New Roman"', "serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      keyframes: {
        pop: { "0%": { opacity: "0", transform: "translateY(4px) scale(0.98)" }, "100%": { opacity: "1", transform: "none" } },
        fade: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        caret: { "0%, 49%": { opacity: "1" }, "50%, 100%": { opacity: "0" } },
      },
      animation: {
        pop: "pop 160ms ease-out",
        fade: "fade 140ms ease-out",
        caret: "caret 1.1s steps(1) infinite",
      },
    },
  },
  plugins: [],
};
