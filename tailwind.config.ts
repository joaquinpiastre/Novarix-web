import type { Config } from "tailwindcss";

// Colores de Novarix: fondo lila, secciones en violeta profundo y acentos en
// magenta. Colores planos, sin brillos ni efectos de "plantilla de IA".
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Colores del logo de Novarix: violeta profundo y magenta electrico.
        paper: "#F3EDFC",
        card: "#FFFFFF",
        ink: { DEFAULT: "#1A0B2E", 2: "#3D3152" },
        muted: "#6A5F80",
        line: "#E2D8F2",
        brand: {
          DEFAULT: "#7A22E3",
          dark: "#5A12B3",
          soft: "#EFE4FE",
          ink: "#2A0A4E",
          magenta: "#C226F4",
          pink: "#E879F9",
          lilac: "#DCC9FB",
        },
        night: { DEFAULT: "#1C0638", 2: "#2A0B4F", line: "#3E1A6B" },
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
        card: "0 1px 2px rgba(42,10,78,0.04), 0 8px 24px -12px rgba(42,10,78,0.12)",
        lift: "0 2px 4px rgba(42,10,78,0.05), 0 24px 48px -20px rgba(42,10,78,0.25)",
      },
    },
  },
  plugins: [],
};

export default config;
