import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { WhatsAppFloat } from "@/components/Blocks";
import { ADDRESS, CONTACT_EMAIL, SITE_URL, SOCIALS, WHATSAPP_E164 } from "@/lib/site";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" });

const DESCRIPTION =
  "Sistemas de gestión, apps, webs y marketing para negocios de Mendoza y de todo el país. Reparto con GPS, cobranzas, stock, reservas, tiendas online y redes. Equipo de San Rafael.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Novarix · Sistemas, apps, webs y marketing para tu negocio",
    template: "%s · Novarix",
  },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  icons: { icon: "/icon.png", apple: "/apple-icon.png" },
  openGraph: {
    type: "website",
    locale: "es_AR",
    siteName: "Novarix",
    title: "Novarix · Sistemas, apps, webs y marketing para tu negocio",
    description: DESCRIPTION,
    url: SITE_URL,
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Novarix: software y marketing para negocios" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: "#F6F4EF" };

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "ProfessionalService",
  name: "Novarix",
  url: SITE_URL,
  logo: `${SITE_URL}/brand/logo-full.png`,
  image: `${SITE_URL}/og.png`,
  description: DESCRIPTION,
  email: CONTACT_EMAIL,
  telephone: `+${WHATSAPP_E164}`,
  address: {
    "@type": "PostalAddress",
    streetAddress: ADDRESS.street,
    addressLocality: ADDRESS.city,
    addressRegion: ADDRESS.region,
    addressCountry: "AR",
  },
  areaServed: ["San Rafael", "Mendoza", "Neuquén", "Argentina"],
  sameAs: SOCIALS.map((s) => s.href),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${display.variable} ${body.variable}`}>
      <body className="min-h-screen">
        <a href="#contenido" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">
          Saltar al contenido
        </a>
        <Header />
        <main id="contenido">{children}</main>
        <Footer />
        <WhatsAppFloat />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      </body>
    </html>
  );
}
