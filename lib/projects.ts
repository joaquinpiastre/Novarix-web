// Trabajos de Novarix. Los textos salen de los sistemas reales (lo que hace
// cada uno), sin datos de clientes ni de personas.

export type Category = "software" | "app" | "web" | "ecommerce" | "marketing" | "ia";

export const CATEGORY_LABELS: Record<Category, string> = {
  software: "Sistemas de gestión",
  app: "Apps móviles",
  web: "Webs",
  ecommerce: "Tiendas online",
  marketing: "Marketing",
  ia: "IA y automatización",
};

export type ScreenKind =
  | "delivery"
  | "dashboard"
  | "search"
  | "member"
  | "catalog"
  | "booking"
  | "chat"
  | "records"
  | "stock"
  | "schedule";

export interface Deliverable {
  name: string;
  /** Lo que hace, en una linea. */
  detail: string;
}

export interface Project {
  id: string;
  client: string;
  sector: string;
  location: string;
  categories: Category[];
  screen: ScreenKind;
  /** Frase vendedora: el problema resuelto en una linea. */
  headline: string;
  summary: string;
  problem: string;
  deliverables: Deliverable[];
  features: string[];
  /** Hechos verificables (no inventamos porcentajes). */
  highlights: string[];
  integrations: string[];
  featured?: boolean;
  link?: { href: string; label: string };
}

export const PROJECTS: Project[] = [
  {
    id: "del-centro-pinturerias",
    client: "Del Centro Pinturerías",
    sector: "Pinturería",
    location: "San Rafael, Mendoza",
    categories: ["app", "software", "ecommerce", "marketing"],
    screen: "delivery",
    featured: true,
    headline: "El reparto con GPS, foto y firma de cada entrega",
    summary:
      "App para los repartidores, panel web para la oficina, tablero con los números del negocio y catálogo online que vende por WhatsApp.",
    problem:
      "Los pedidos salían en papel, no se sabía dónde estaba cada repartidor y cuando un cliente reclamaba no había forma de probar la entrega.",
    deliverables: [
      { name: "App de reparto (Android)", detail: "Ruta del día, GPS y comprobante de entrega con foto y firma del cliente." },
      { name: "Panel de gestión", detail: "Ventas, facturación, IVA, caja, cuentas corrientes y stock, leídos del sistema Flexxus del comercio." },
      { name: "Catálogo online", detail: "Toda la lista de precios con buscador y carrito que termina en un pedido por WhatsApp." },
    ],
    features: [
      "Rutas armadas con los pedidos asignados a cada repartidor",
      "Seguimiento en el mapa durante el reparto",
      "Toma de pedidos en la calle con el catálogo cargado",
      "Historial por cliente y por taller",
      "Informe mensual en PDF y asistente con IA para consultar los números",
      "Edición de precios y fotos del catálogo sin depender de nadie",
    ],
    highlights: ["Mejorado sin parar durante todo 2026", "Conectado a Flexxus sin tocar el sistema del comercio"],
    integrations: ["Flexxus", "Google Maps", "WhatsApp", "IA (Claude)"],
  },
  {
    id: "punto-gardenia",
    client: "Punto Gardenia",
    sector: "Corralón y ferretería",
    location: "San Rafael, Mendoza",
    categories: ["software", "ia", "marketing", "ecommerce"],
    screen: "search",
    featured: true,
    headline: "201.000 productos de 195 proveedores en un solo buscador",
    summary:
      "Plataforma interna con comparador de precios, tablero conectado al sistema de gestión, envíos masivos por WhatsApp, Mercado Libre y atención con IA.",
    problem:
      "Cada proveedor manda su lista en un formato distinto (Excel, PDF, escaneada). Encontrar quién tiene el mejor precio llevaba horas, y el equipo se comunicaba por mil canales.",
    deliverables: [
      { name: "Gardenia Gestión", detail: "Comparador de precios, equipo, tareas, avisos, pedidos internos y chat con IA sobre los datos de la empresa." },
      { name: "Panel de datos", detail: "Estadísticas y contabilidad que se actualizan solas cada día desde el sistema Flexxus." },
      { name: "WhatsApp masivo", detail: "Campañas a listas de clientes con mensajes personalizados y seguimiento de cada envío." },
      { name: "Atención con IA y redes", detail: "Asistente que responde consultas y manejo de redes y marketing." },
    ],
    features: [
      "Carga de listas de proveedores en cualquier formato, con historial y dólar del día",
      "Búsqueda en lenguaje natural: “codo de 1/2 termofusión”",
      "Armado de pedidos a proveedores desde el comparador",
      "Usuarios por empleado con permisos y registro de actividad",
      "Mensajería interna, archivos compartidos, calendario y pedidos de vacaciones",
      "Panel de Mercado Libre integrado",
    ],
    highlights: ["195 proveedores y 201.028 productos cargados", "Instalador propio para enviar WhatsApp desde la PC"],
    integrations: ["Flexxus", "Mercado Libre", "WhatsApp Business", "IA (Claude)"],
  },
  {
    id: "hospital-espanol",
    client: "Hospital Español del Sur Mendocino",
    sector: "Salud",
    location: "San Rafael, Mendoza",
    categories: ["app", "web", "software"],
    screen: "member",
    featured: true,
    headline: "La credencial, la cartilla y los turnos en el celular de cada socio",
    summary:
      "App para socios publicada en Google Play y web institucional conectada a la base del hospital, con resultados de laboratorio y convenios con farmacias.",
    problem:
      "Los socios tenían que llamar o acercarse para cosas simples: saber qué médico atiende, pedir un turno o mostrar que están al día.",
    deliverables: [
      { name: "App para socios", detail: "Credencial digital, cartilla de profesionales, turnos, guardias y avisos por notificación." },
      { name: "Web institucional", detail: "Especialidades, profesionales, servicios y área de socios." },
      { name: "Sistemas para el hospital", detail: "Resultados de laboratorio online, consulta de socios para farmacias y panel de profesionales." },
    ],
    features: [
      "Ingreso con DNI y número de socio",
      "Credencial digital siempre a mano",
      "Notificaciones push a los socios",
      "Farmacias con convenio validan al socio en el momento",
      "Resultados de laboratorio con DNI y número de protocolo",
      "Contenido de la web editable por el hospital",
    ],
    highlights: ["App publicada en Google Play", "Conectada en vivo al sistema de gestión del hospital"],
    integrations: ["Sistema del hospital", "Firebase (notificaciones)", "Google Play"],
  },
  {
    id: "full-advance",
    client: "Full Advance",
    sector: "Distribuidora de alimentos",
    location: "San Rafael, Mendoza",
    categories: ["app", "software", "web"],
    screen: "dashboard",
    featured: true,
    headline: "Preventistas, repartidores y supervisores en la misma app",
    summary:
      "App de preventa y reparto con mapa en vivo, panel de ventas e IVA conectado al sistema GURU y catálogo web de las marcas que distribuyen.",
    problem:
      "La distribuidora necesitaba saber qué vende cada preventista, por dónde anda el reparto y cuánto se cobró en el día, sin armar planillas a mano.",
    deliverables: [
      { name: "App de calle", detail: "Roles de preventista, repartidor y supervisor, con rutas, ventas, cobranzas y jornada laboral." },
      { name: "Panel de gestión", detail: "Ventas, facturación, IVA, cobranzas, compras, clientes y stock desde GURU." },
      { name: "Catálogo web", detail: "Las marcas y productos que distribuyen, siempre actualizados." },
    ],
    features: [
      "Mapa con el recorrido en vivo",
      "Control de jornada de cada persona",
      "Ventas y cobros cargados desde la calle",
      "Noticias internas y alertas",
      "Estadísticas por vendedor y por zona",
      "Asistente con IA que responde preguntas sobre las ventas",
    ],
    highlights: ["Datos del negocio desde junio de 2026", "Una sola app Android para todo el equipo de calle"],
    integrations: ["GURU", "Google Maps", "IA (Claude)"],
  },
  {
    id: "el-mana",
    client: "El Maná Distribuidora",
    sector: "Ferretería mayorista",
    location: "Mendoza",
    categories: ["software", "app", "ecommerce"],
    screen: "records",
    featured: true,
    headline: "Reparto, cuentas corrientes y cobranzas con objetivos semanales",
    summary:
      "Sistema de gestión con pedidos en la calle, rutas, cuentas corrientes, cobranzas con metas por repartidor, pagos a proveedores con ECHEQ y tienda online.",
    problem:
      "Mucha venta en cuenta corriente y cobranzas que se perdían entre papeles: no estaba claro quién debía, cuánto y quién tenía que cobrarlo.",
    deliverables: [
      { name: "Sistema de gestión", detail: "Pedidos, rutas, stock con precios, presupuestos y auditoría de actividad." },
      { name: "Cobranzas", detail: "Clientes morosos, recibos en PDF y objetivo semanal de cobro por repartidor." },
      { name: "Tienda online", detail: "Catálogo público para que los clientes vean productos y pidan." },
    ],
    features: [
      "Ingreso por PIN para el equipo de calle",
      "Planificación semanal de rutas y mapa en vivo",
      "Cuentas corrientes y saldos al día",
      "Deudas con proveedores y pagos con ECHEQ",
      "Recibos imprimibles o en PDF",
      "Asistente con IA con tope de gasto configurable",
    ],
    highlights: ["En desarrollo continuo desde agosto de 2026"],
    integrations: ["Google Maps", "IA (Claude)"],
  },
  {
    id: "don-ramon",
    client: "Frigorífico Don Ramón",
    sector: "Frigorífico y distribución",
    location: "Mendoza",
    categories: ["app", "software"],
    screen: "stock",
    featured: true,
    headline: "Cada media res identificada, de la cámara al cliente",
    summary:
      "App de gestión con stock de medias reses y tropas por código de barras, pedidos, carga, reparto y la flota en el mapa con rastreadores GPS.",
    problem:
      "En un frigorífico el stock se mueve por pieza. Llevarlo en papel hacía imposible saber qué había en cámara y qué salió en cada camión.",
    deliverables: [
      { name: "App de gestión", detail: "Stock por tropa y por media res con lector de código de barras, ventas y clientes." },
      { name: "Pedidos y reparto", detail: "Toma de pedidos, carga del camión, recepción de mercadería y remitos para compartir." },
      { name: "Flota en el mapa", detail: "Los camiones en vivo, conectados a sus rastreadores GPS." },
    ],
    features: [
      "Roles de administración, operario y repartidor",
      "Escaneo con la cámara del celular",
      "Historial y estadísticas de ventas",
      "Funciona en la web y en Android",
    ],
    highlights: ["Integración directa con rastreadores GPS de los camiones"],
    integrations: ["Rastreadores GPS", "Lectores de código de barras"],
  },
  {
    id: "bertona-seguros",
    client: "Bertona Seguros",
    sector: "Productor de seguros",
    location: "San Rafael, Mendoza",
    categories: ["software", "web"],
    screen: "records",
    headline: "Pólizas, cuotas, siniestros y renovaciones en un solo sistema",
    summary:
      "Web pública, sistema interno y portal para que cada asegurado vea sus pólizas y comprobantes.",
    problem:
      "Las cuotas, los vencimientos y los siniestros se seguían en planillas y carpetas, y era fácil que se pasara una renovación.",
    deliverables: [
      { name: "Sistema de gestión", detail: "Clientes, pólizas, cuotas y cobranzas, recibos y certificados en PDF." },
      { name: "Portal de asegurados", detail: "Cada cliente entra y ve sus pólizas, cuotas y documentos." },
      { name: "Web", detail: "Sitio institucional para conseguir nuevos clientes." },
    ],
    features: [
      "Alertas de renovación",
      "Seguimiento de siniestros",
      "Documentos de cada cliente ordenados",
      "Chat interno del equipo y copias de seguridad",
    ],
    highlights: ["Lo usa todo el equipo de la oficina"],
    integrations: ["PDF", "Correo"],
  },
  {
    id: "ceramicasa",
    client: "Ceramicasa",
    sector: "Cerámicos, iluminación y deco",
    location: "San Rafael, Mendoza",
    categories: ["ecommerce", "marketing", "web"],
    screen: "catalog",
    headline: "Catálogo online, Mercado Libre y redes manejados por nosotros",
    summary:
      "Tienda con catálogo por ambientes y panel para cargar productos, gestión de su cuenta de Mercado Libre y marketing en redes.",
    problem:
      "El negocio necesitaba mostrar su catálogo en internet y vender en Mercado Libre sin sumarle trabajo al equipo del local.",
    deliverables: [
      { name: "Tienda y catálogo", detail: "Categorías, galería por producto, carrito y consulta por WhatsApp." },
      { name: "Mercado Libre", detail: "Publicaciones, fotos, precios y ventas gestionados por Novarix." },
      { name: "Marketing", detail: "Contenido y publicaciones para redes." },
    ],
    features: ["Panel para cargar productos y fotos", "Catálogo por ambientes", "Botón de WhatsApp en cada producto"],
    highlights: ["Más de 100 productos preparados para Mercado Libre"],
    integrations: ["Mercado Libre", "WhatsApp", "Instagram y Facebook"],
    link: { href: "https://www.ceramicasasanrafael.com", label: "ceramicasasanrafael.com" },
  },
  {
    id: "tirua",
    client: "Tirúa",
    sector: "Espacio de arte y naturaleza para chicos",
    location: "San Rafael, Mendoza",
    categories: ["software", "web"],
    screen: "schedule",
    headline: "Talleres, asistencia y pagos de cada alumno, ordenados",
    summary:
      "Web con reserva de visitas escolares y sistema para manejar clases, profes, asistencia y pagos.",
    problem:
      "Muchos talleres por semana, alumnos que pagan distinto y escuelas que piden visitas: todo se llevaba a mano.",
    deliverables: [
      { name: "Web", detail: "Talleres, propuesta para escuelas y reserva de visitas por WhatsApp." },
      { name: "Sistema de gestión", detail: "Clases, profes, horarios, asistencia, pagos, visitas escolares e informes." },
      { name: "Vista para profes", detail: "Cada profe ve sus alumnos y toma asistencia." },
    ],
    features: ["Inscripción y acceso de alumnos", "Cuadro de horarios semanal", "Control de pagos"],
    highlights: [],
    integrations: ["WhatsApp"],
  },
  {
    id: "viento-andino",
    client: "Viento Andino",
    sector: "Complejo de cabañas",
    location: "San Rafael, Mendoza",
    categories: ["web", "software"],
    screen: "booking",
    headline: "Reservas online con seña y el calendario sincronizado con Airbnb y Booking",
    summary:
      "Web con reservas propias y un panel para manejar todo el complejo: huéspedes, tarifas, gastos y mantenimiento.",
    problem:
      "Las reservas llegaban por varios canales y había que cruzar calendarios a mano para no vender dos veces la misma cabaña.",
    deliverables: [
      { name: "Reservas online", detail: "Disponibilidad en vivo, seña, “Mi reserva” y pre check-in." },
      { name: "Panel del complejo", detail: "Calendario, huéspedes, contabilidad por cabaña, tarifas y promociones." },
      { name: "Sincronización", detail: "Calendarios de Airbnb y Booking conectados para evitar reservas cruzadas." },
    ],
    features: ["Mantenimiento e informes", "Se instala en el celular como app"],
    highlights: [],
    integrations: ["Airbnb", "Booking", "iCal"],
  },
  {
    id: "pena-boca-chos-malal",
    client: "Peña Chosma Corazón Bostero",
    sector: "Peña de Boca Juniors",
    location: "Chos Malal, Neuquén",
    categories: ["software", "app"],
    screen: "member",
    headline: "Carnet con QR y cuota por Mercado Pago para cada socio",
    summary: "Plataforma de socios con alta online, carnet digital verificable, cuotas, tienda, noticias y partidos en vivo.",
    problem: "La peña manejaba a sus socios y las cuotas con planillas sueltas.",
    deliverables: [
      { name: "Plataforma de socios", detail: "Alta con aprobación, carnet digital con QR y beneficios." },
      { name: "Cuotas y tienda", detail: "Pagos con Mercado Pago y pedidos de merchandising." },
      { name: "Partidos de Boca", detail: "Fixture, tabla y resultados en vivo." },
    ],
    features: ["Se instala en el celular como app", "Paneles para la comisión"],
    highlights: [],
    integrations: ["Mercado Pago", "API de fútbol"],
  },
  {
    id: "colectividad-espanola",
    client: "Club Español, Centro Andaluz y Sociedad Española",
    sector: "Instituciones",
    location: "San Rafael, Mendoza",
    categories: ["web"],
    screen: "catalog",
    headline: "Webs institucionales que la comisión actualiza sola",
    summary:
      "Sitios con panel para publicar noticias, actividades y calendario, y recibir pedidos de asociación.",
    problem: "Las instituciones tenían webs viejas (una todavía en Flash) que nadie podía actualizar.",
    deliverables: [
      { name: "Webs institucionales", detail: "Historia, actividades, calendario y contacto." },
      { name: "Panel de la comisión", detail: "Noticias, actividades y solicitudes de socios, con aviso por correo." },
    ],
    features: ["Formulario para hacerse socio", "Sección del apart hotel de la Sociedad"],
    highlights: [],
    integrations: ["Correo"],
  },
  {
    id: "pyv-automotores",
    client: "P&V Automotores",
    sector: "Concesionaria de usados",
    location: "San Rafael, Mendoza",
    categories: ["software", "web"],
    screen: "stock",
    headline: "Stock de autos, ventas y comisiones en la PC del local",
    summary: "Programa de escritorio con stock y fotos de cada auto, ventas, señas, gastos y comisiones, más la web de la agencia.",
    problem: "Gastos por auto, señas y comisiones de los vendedores se calculaban a mano.",
    deliverables: [
      { name: "Programa de gestión", detail: "Stock con fotos, ventas, reservas, gastos por vehículo, comisiones e informes." },
      { name: "Web", detail: "Vidriera de la agencia con ubicación." },
    ],
    features: ["Copias de seguridad automáticas", "Recordatorios", "Se instala con un solo archivo"],
    highlights: [],
    integrations: [],
  },
  {
    id: "olivia-cafe",
    client: "Olivia Pastelería y Café",
    sector: "Gastronomía",
    location: "Mendoza",
    categories: ["web"],
    screen: "booking",
    headline: "Reservas de mesa y consultas de eventos desde la web",
    summary: "Web con carta, reservas de mesa con disponibilidad, consultas para eventos y panel para el local.",
    problem: "Las reservas y consultas de eventos llegaban desordenadas por mensaje.",
    deliverables: [
      { name: "Web con reservas", detail: "Disponibilidad de mesas, consultas de eventos y carta." },
      { name: "Panel del local", detail: "Reservas y consultas en una lista, con exportación." },
    ],
    features: ["Carta con imágenes y PDF", "WhatsApp directo"],
    highlights: [],
    integrations: ["WhatsApp"],
  },
  {
    id: "afloo",
    client: "Afloo",
    sector: "Indumentaria urbana",
    location: "Argentina",
    categories: ["ecommerce"],
    screen: "catalog",
    headline: "Tienda online propia, con talles, cuentas y panel de ventas",
    summary: "Ecommerce completo: catálogo con variantes, carrito, pedidos, cuentas de clientes con Google y panel con gráficos.",
    problem: "La marca necesitaba vender online sin depender de una plataforma de terceros.",
    deliverables: [
      { name: "Tienda online", detail: "Catálogo con talles y colores, carrito y pedidos." },
      { name: "Panel de la marca", detail: "Productos, pedidos, confirmación de pagos y estadísticas." },
    ],
    features: ["Ingreso con Google", "Pago por transferencia o efectivo con confirmación"],
    highlights: [],
    integrations: ["Google"],
  },
  {
    id: "mercado-creativo",
    client: "Mercado Creativo",
    sector: "Feria de emprendedores",
    location: "San Rafael, Mendoza",
    categories: ["web", "software"],
    screen: "schedule",
    headline: "Los puestos de la feria se reservan online",
    summary: "Los emprendedores eligen categoría y reservan su puesto; la organización aprueba desde un panel.",
    problem: "Las inscripciones se manejaban por mensaje y con cupos difíciles de controlar.",
    deliverables: [{ name: "Reserva de puestos", detail: "Categorías con precio y cupo, aprobación y panel de control." }],
    features: [],
    highlights: [],
    integrations: [],
  },
];

/** Webs institucionales y comerciales (sin sistema detrás o con uno chico). */
export const WEBSITES: { name: string; sector: string }[] = [
  { name: "Farmacia Crisol", sector: "Farmacia" },
  { name: "Farmacia El Salto", sector: "Farmacia" },
  { name: "Laboratorio GP Servicios", sector: "Laboratorio clínico" },
  { name: "Estudio Parellada y Asociados", sector: "Estudio jurídico" },
  { name: "Autódromo San Rafael", sector: "Deporte motor" },
  { name: "Circuito de Motocross Don Balbus", sector: "Deporte motor" },
  { name: "MQ Importadores", sector: "Grifería y sanitarios" },
  { name: "Aceros Defer", sector: "Metalurgia" },
  { name: "Romina Mustillo", sector: "Despachante de aduana" },
  { name: "Concejo Deliberante de Chos Malal", sector: "Institución pública" },
  { name: "Nova Mobile", sector: "Venta de iPhone" },
  { name: "Minando MDZ", sector: "Equipos de minería" },
];

export function projectById(id: string): Project | undefined {
  return PROJECTS.find((p) => p.id === id);
}

/** Nombres de clientes para la franja de "Trabajamos con". */
export const CLIENT_NAMES = [
  "Hospital Español del Sur Mendocino",
  "Punto Gardenia",
  "Del Centro Pinturerías",
  "Full Advance",
  "Frigorífico Don Ramón",
  "El Maná Distribuidora",
  "Bertona Seguros",
  "Ceramicasa",
  "Tirúa",
  "Viento Andino",
  "Club Español",
  "Centro Andaluz",
];
