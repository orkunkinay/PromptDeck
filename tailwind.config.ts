import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx,html}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter Variable", "Inter", "ui-sans-serif", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"]
      },
      colors: {
        ink: "#111827",
        mist: "#f7f8fb",
        focus: "#2563eb",
        line: "#d8dee9",
        accent: "var(--pd-accent)"
      },
      boxShadow: {
        palette: "0 18px 60px rgba(15, 23, 42, 0.22)"
      }
    }
  },
  plugins: []
} satisfies Config;
