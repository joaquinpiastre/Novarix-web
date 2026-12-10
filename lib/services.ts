import type { Category } from "./projects";

export interface Service {
  id: string;
  title: string;
  short: string;
  pitch: string;
  /** Para quien es: situaciones concretas. */
  forWho: string[];
  includes: string[];
  examples: { projectId: string; label: string }[];
  category: Category;
}

export const SERVICES: Service[] = [
  {
    id: "sistemas",
    title: "Sistemas de gestión a medida",
    short: "Stock, ventas, reparto, cobranzas y todo lo que hoy llevás en planillas.",
    pitch:
      "Hacemos el sistema que tu negocio usa todos los días, pensado para tu forma de trabajar. Si ya tenés un sistema (Flexxus, GURU u otro), lo leemos y armamos encima los tableros y herramientas que te faltan, sin tocar lo que funciona.",
    forWho: [
      "Llevás el negocio con Excel, papel y WhatsApp",
      "Tu sistema actual no te muestra lo que necesitás ver",
      "Tenés reparto, cuentas corrientes o cobranzas que se te escapan",
    ],
    includes: [
      "Relevamiento de cómo trabajan hoy",
      "Usuarios con permisos por persona",
      "Tableros con los números del negocio",
      "Conexión con tu sistema actual o tus planillas",
      "Asistente con IA para preguntarle al sistema",
      "Capacitación y soporte después de la entrega",
    ],
    examples: [
      { projectId: "el-mana", label: "Cobranzas y reparto de El Maná" },
      { projectId: "punto-gardenia", label: "Comparador de precios de Punto Gardenia" },
      { projectId: "bertona-seguros", label: "Pólizas y cuotas de Bertona Seguros" },
    ],
    category: "software",
  },
  {
    id: "apps",
    title: "Apps móviles",
    short: "Apps para tu equipo de calle o para tus clientes, en Android y iPhone.",
    pitch:
      "Apps que se usan en la calle: repartidores con GPS y comprobante de entrega, preventistas que cargan pedidos, socios que muestran su credencial. Las publicamos en las tiendas o las instalamos directo en los equipos de tu empresa.",
    forWho: [
      "Tenés gente en la calle y no sabés qué está pasando",
      "Tus clientes o socios te llaman para cosas que podrían resolver solos",
      "Querés que tu marca esté en el celular de tus clientes",
    ],
    includes: [
      "Android y iPhone con el mismo desarrollo",
      "GPS, cámara, firma y lector de códigos",
      "Notificaciones push",
      "Publicación en Google Play y App Store",
      "Panel web para administrar",
    ],
    examples: [
      { projectId: "del-centro-pinturerias", label: "App de reparto de Del Centro" },
      { projectId: "hospital-espanol", label: "App de socios del Hospital Español" },
      { projectId: "full-advance", label: "App de preventa de Full Advance" },
    ],
    category: "app",
  },
  {
    id: "webs",
    title: "Webs y tiendas online",
    short: "Webs que traen consultas, con reservas, catálogo o venta online.",
    pitch:
      "No hacemos webs para que estén lindas y nada más: cada una tiene un objetivo (que te escriban, que reserven, que compren) y un panel para que la actualices vos. Cobramos con Mercado Pago y conectamos con Mercado Libre si vendés ahí.",
    forWho: [
      "Tu web está desactualizada o no te trae clientes",
      "Querés tomar reservas o turnos online",
      "Querés vender online o mostrar tu catálogo con precios",
    ],
    includes: [
      "Diseño propio, rápido y pensado para el celular",
      "Panel para editar textos, fotos y productos",
      "Reservas, turnos o carrito con Mercado Pago",
      "Botón y pedidos por WhatsApp",
      "Posicionamiento en Google desde el primer día",
      "Dominio, hosting y correo configurados",
    ],
    examples: [
      { projectId: "viento-andino", label: "Reservas de Viento Andino" },
      { projectId: "ceramicasa", label: "Catálogo de Ceramicasa" },
      { projectId: "afloo", label: "Tienda de Afloo" },
    ],
    category: "web",
  },
  {
    id: "marketing",
    title: "Marketing digital y redes",
    short: "Contenido, redes y publicidad en Meta y Google, medidos todos los meses.",
    pitch:
      "Nos ocupamos de tus redes y tu publicidad con un plan mensual: qué se publica, cuándo y para qué. Las campañas se miden con métricas reales y cada mes te mostramos qué funcionó y qué cambiamos. Vos aprobás el contenido desde tu portal de cliente.",
    forWho: [
      "Publicás cuando podés y no ves resultados",
      "Pagaste publicidad y no sabés si sirvió",
      "Querés más consultas por WhatsApp",
    ],
    includes: [
      "Calendario de contenido mensual",
      "Guiones, copys, fotos y videos",
      "Campañas en Meta (Instagram y Facebook) y Google",
      "Informe mensual con métricas",
      "Portal para aprobar contenido y ver resultados",
    ],
    examples: [
      { projectId: "ceramicasa", label: "Redes y Mercado Libre de Ceramicasa" },
      { projectId: "punto-gardenia", label: "Redes de Punto Gardenia" },
    ],
    category: "marketing",
  },
  {
    id: "automatizacion",
    title: "WhatsApp, IA y automatización",
    short: "Atención por WhatsApp a toda hora, envíos masivos y tareas que se hacen solas.",
    pitch:
      "Conectamos WhatsApp Business con un asistente que responde con la información de tu negocio, ordena las conversaciones en un CRM y le pasa el chat a una persona cuando hace falta. También armamos envíos masivos y automatizamos las tareas repetitivas.",
    forWho: [
      "Te escriben más de lo que podés responder",
      "Perdés ventas por contestar tarde",
      "Tu equipo hace todos los días las mismas tareas a mano",
    ],
    includes: [
      "Asistente entrenado con tu información",
      "CRM con etapas y seguimientos automáticos",
      "Envíos masivos con plantillas aprobadas",
      "Derivación a una persona",
      "Informes de conversaciones",
    ],
    examples: [
      { projectId: "punto-gardenia", label: "IA y WhatsApp masivo de Punto Gardenia" },
    ],
    category: "ia",
  },
];
