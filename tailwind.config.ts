import type { Config } from "tailwindcss";

// Estetica sobria: papel claro, tinta oscura y el violeta de la marca usado
// con medida. Sin brillos ni degradados de "plantilla de IA".
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F6F4EF",
        card: "#FFFFFF",
        ink: { DEFAULT: "#15121C", 2: "#3A3546" },
        muted: "#6B6577",
        line: "#E3DFD6",
        brand: { DEFAULT: "#6D28D9", dark: "#4C1D95", soft: "#EEE8FB", ink: "#2E1065" },
        night: { DEFAULT: "#120F19", 2: "#1C1826", line: "#2C2738" },
        ok: "#15803D",
        warn: "#B45309",
        whatsapp: "#1FAF5A",
      },
      fontFamily: {
        sans: ["var(--font-body)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
      },
      maxWidth: { site: "1200px" },
      boxShadow: {
        card: "0 1px 2px rgba(21,18,28,0.04), 0 8px 24px -12px rgba(21,18,28,0.12)",
        lift: "0 2px 4px rgba(21,18,28,0.05), 0 24px 48px -20px rgba(21,18,28,0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
