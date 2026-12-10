// Datos de contacto y configuracion general del sitio. Todo lo que hay que
// tocar para cambiar un link, un telefono o la agenda esta aca.

export const SITE_URL = "https://novarix.agency";

export const CONTACT_EMAIL = "contacto@novarix.agency";

/** WhatsApp en formato internacional, sin "+". */
export const WHATSAPP_E164 = "5492604092433";
export const WHATSAPP_DISPLAY = "+54 9 260 409-2433";

export function whatsappUrl(text = "Hola Novarix, quiero hacer una consulta."): string {
  return `https://wa.me/${WHATSAPP_E164}?text=${encodeURIComponent(text)}`;
}

export const ADDRESS = {
  street: "Alsina 2095",
  city: "San Rafael",
  region: "Mendoza",
  country: "Argentina",
  full: "Alsina 2095, San Rafael, Mendoza, Argentina",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Alsina+2095+San+Rafael+Mendoza",
  embedUrl: "https://www.google.com/maps?q=Alsina+2095,+San+Rafael,+Mendoza&output=embed",
};

/**
 * Agenda de citas de Google Calendar (Calendar > Crear > Agenda de citas >
 * Compartir > Sitio web > copiar el link del "src" del iframe). Con esto las
 * reuniones caen en el calendario, se crea el Meet y Gmail manda la
 * confirmacion y los recordatorios. Vacio = la pagina /agendar ofrece
 * WhatsApp mientras tanto.
 */
export const BOOKING_EMBED_URL = "";

/** Formulario de contacto: lo recibe el Panel Novarix (seccion "Consultas web"). */
export const CONTACT_ENDPOINT = "https://panel.novarix.agency/api/public/contact";

/** Redes de Novarix. Las vacias no se muestran. */
export const SOCIALS: { name: "Instagram" | "Facebook" | "LinkedIn" | "TikTok"; href: string }[] = [
  { name: "Instagram", href: "" },
  { name: "Facebook", href: "" },
  { name: "LinkedIn", href: "" },
  { name: "TikTok", href: "" },
].filter((s) => s.href) as { name: "Instagram" | "Facebook" | "LinkedIn" | "TikTok"; href: string }[];

export const NAV = [
  { href: "/servicios/", label: "Servicios" },
  { href: "/trabajo/", label: "Trabajos" },
  { href: "/productos/", label: "Productos" },
  { href: "/nosotros/", label: "Nosotros" },
  { href: "/contacto/", label: "Contacto" },
];
