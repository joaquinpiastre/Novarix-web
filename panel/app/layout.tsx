import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Sora } from "next/font/google";
import "./globals.css";

// Mismas tipografías que Novarix Seller Hub.
const sora = Sora({ subsets: ["latin"], variable: "--font-sora", display: "swap" });
const plexSans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-sans", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-plex-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Panel Novarix", template: "%s · Panel Novarix" },
  description: "Panel interno de administración de Novarix",
  robots: { index: false, follow: false },
  icons: { icon: "/icon.png", apple: "/apple-icon.png" },
  // iPad/iPhone: "Agregar a inicio" abre el panel como app, a pantalla completa.
  appleWebApp: { capable: true, title: "Novarix", statusBarStyle: "black" },
  // Que Safari no convierta montos o CUITs en links de llamada.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b0f1c" };

// Aplica el tema guardado antes de pintar, para evitar el parpadeo. Por defecto, oscuro.
const themeScript = `try{var t=localStorage.getItem('nx-theme')||'dark';document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme='dark'}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="es-AR"
      data-theme="dark"
      suppressHydrationWarning
      className={`${sora.variable} ${plexSans.variable} ${plexMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
