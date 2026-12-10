// Productos propios de Novarix (se ofrecen listos, con implementacion).

export interface Product {
  id: string;
  name: string;
  tagline: string;
  description: string;
  features: string[];
  status: "disponible" | "proximamente";
  forWho: string;
}

export const PRODUCTS: Product[] = [
  {
    id: "seller-hub",
    name: "Novarix Seller Hub",
    tagline: "Cuánto ganás de verdad con cada publicación de Mercado Libre",
    description:
      "Se conecta a tu cuenta de Mercado Libre y a tus costos, y te muestra el margen real de cada publicación después de comisiones, envíos y publicidad. Te propone acciones concretas y redacta las respuestas a las preguntas.",
    features: [
      "Margen real por publicación",
      "Sincroniza publicaciones, ventas y envíos",
      "Acciones sugeridas que confirmás con un clic (y se pueden deshacer)",
      "Respuestas a preguntas redactadas con IA",
      "Análisis mensual y alertas por WhatsApp o correo",
    ],
    status: "disponible",
    forWho: "Vendedores de Mercado Libre",
  },
  {
    id: "novarix-ia",
    name: "Novarix IA para WhatsApp",
    tagline: "Un asistente que responde tu WhatsApp con la información de tu negocio",
    description:
      "Conectás tu WhatsApp Business, cargás la información de tu negocio y el asistente responde consultas, ordena los contactos en un CRM y hace los seguimientos. Cuando hace falta una persona, le pasa la conversación a tu equipo.",
    features: [
      "Agentes por área (ventas, envíos, administración)",
      "Base de conocimiento con tus precios, horarios y políticas",
      "CRM con etapas y seguimientos automáticos",
      "Bandeja con WhatsApp, Instagram y Messenger",
      "Estadísticas de conversaciones",
    ],
    status: "disponible",
    forWho: "Comercios que reciben muchas consultas",
  },
  {
    id: "portal-clientes",
    name: "Portal de clientes Novarix",
    tagline: "Todo lo que hacemos por tu marca, en un solo lugar",
    description:
      "Cada cliente de marketing tiene su portal: aprueba el contenido antes de que se publique, ve las métricas de sus redes y campañas, descarga informes y abre tickets de soporte.",
    features: [
      "Aprobación de contenido",
      "Métricas de Instagram, Facebook y campañas",
      "Informes mensuales",
      "Tickets de soporte con seguimiento",
      "Archivos y facturación",
    ],
    status: "disponible",
    forWho: "Clientes de marketing y desarrollo",
  },
  {
    id: "erp",
    name: "Novarix ERP",
    tagline: "Gestión completa con facturación electrónica de ARCA",
    description:
      "Sistema de gestión para pymes argentinas: artículos, precios, stock, ventas, compras, cuentas corrientes, caja, punto de venta, preventa y reparto, y portales para clientes y proveedores.",
    features: [
      "Facturación electrónica ARCA (incluye factura de crédito)",
      "Punto de venta con impresión",
      "Preventa y reparto",
      "Portal B2B para tus clientes",
      "Varias empresas y sucursales",
    ],
    status: "proximamente",
    forWho: "Pymes, distribuidoras y comercios",
  },
];
