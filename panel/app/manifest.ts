import type { MetadataRoute } from "next";

// App instalable (PWA) del panel y del portal de clientes: en tablet,
// celular o compu se agrega a la pantalla de inicio y abre a pantalla
// completa, sin la barra del navegador. Arranca en "/", que lleva a cada uno
// a lo suyo: el equipo al panel y los clientes al portal (o al login).
// Logo de marca: app/icon.png (512x512), el mismo de Novarix Seller Hub.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Novarix",
    short_name: "Novarix",
    description: "Panel de Novarix: clientes, marketing, tareas y portal de clientes.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0b0f1c",
    theme_color: "#0b0f1c",
    lang: "es-AR",
    icons: [
      { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
  };
}
