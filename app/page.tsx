import Link from "next/link";
import { Bullets, CtaBand, Faq, ProjectCard, SectionTitle } from "@/components/Blocks";
import { ArrowRight, Calendar, WhatsApp } from "@/components/Icons";
import { Screen } from "@/components/Screens";
import { CLIENT_NAMES, PROJECTS } from "@/lib/projects";
import { PRODUCTS } from "@/lib/products";
import { SERVICES } from "@/lib/services";
import { whatsappUrl } from "@/lib/site";
import { HOME_FAQ, TESTIMONIALS } from "@/lib/content";

const PROBLEMS = [
  {
    pain: "Tus repartidores salen y no sabés qué está pasando",
    fix: "App de reparto con ruta del día, GPS y comprobante de entrega con foto y firma.",
    href: "/trabajo/del-centro-pinturerias/",
  },
  {
    pain: "No sabés quién te debe ni cuánto se cobró esta semana",
    fix: "Cuentas corrientes, recibos en PDF y objetivos de cobranza por persona.",
    href: "/trabajo/el-mana/",
  },
  {
    pain: "Tu sistema tiene los datos pero no te muestra nada útil",
    fix: "Tableros de ventas, IVA y stock conectados a Flexxus, GURU o tus planillas.",
    href: "/trabajo/full-advance/",
  },
  {
    pain: "Comparar precios de proveedores te lleva horas",
    fix: "Un buscador con todas las listas de precios, en cualquier formato, al día.",
    href: "/trabajo/punto-gardenia/",
  },
  {
    pain: "Te escriben por WhatsApp más de lo que podés responder",
    fix: "Asistente que responde con tu información y te pasa los clientes listos para cerrar.",
    href: "/productos/#novarix-ia",
  },
  {
    pain: "Tus clientes te llaman para cosas que podrían resolver solos",
    fix: "Una app o un portal donde ven su cuenta, sus turnos o sus reservas.",
    href: "/trabajo/hospital-espanol/",
  },
];

const STEPS = [
  { n: "01", title: "Reunión", text: "30 minutos para entender tu negocio y qué querés resolver. Sin costo." },
  { n: "02", title: "Propuesta", text: "Te pasamos por escrito qué vamos a hacer, cuánto cuesta y en cuánto tiempo." },
  { n: "03", title: "Desarrollo", text: "Te mostramos avances cada semana. Lo vas usando y ajustando mientras se construye." },
  { n: "04", title: "Puesta en marcha", text: "Capacitamos a tu equipo, cargamos tus datos y te acompañamos con soporte." },
];

export default function HomePage() {
  const featured = PROJECTS.filter((p) => p.featured).slice(0, 4);
  return (
    <>
      {/* ===== Portada ===== */}
      <section className="relative overflow-hidden bg-night text-white">
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -right-24 -top-10 size-[560px] text-brand-magenta/[0.13]" aria-hidden>
          <path d="M20 180 100 20l80 160" fill="none" stroke="currentColor" strokeWidth="22" strokeLinejoin="round" />
        </svg>
        <svg viewBox="0 0 200 200" className="pointer-events-none absolute -bottom-40 -left-32 size-[420px] text-brand/[0.22]" aria-hidden>
          <path d="M20 180 100 20l80 160" fill="none" stroke="currentColor" strokeWidth="22" strokeLinejoin="round" />
        </svg>
        <div className="container-site relative grid items-center gap-12 pb-20 pt-14 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:pb-28">
          <div>
            <h1 className="font-display text-[44px] font-semibold leading-[0.98] tracking-[-0.035em] sm:text-[64px] lg:text-[72px]">
              El sistema, la app y el marketing que tu negocio <span className="text-brand-pink">necesita.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/75 sm:text-xl">
              Hacemos el software que usás todos los días (reparto, stock, cobranzas, turnos, reservas) y el marketing que te trae
              clientes. A medida, con soporte y con gente que podés llamar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/agendar/" className="btn bg-brand-magenta text-white hover:bg-[#A915D9]">
                <Calendar size={18} /> Agendá una reunión sin costo
              </Link>
              <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer" className="btn border border-white/25 text-white hover:border-white/60">
                <WhatsApp size={18} className="text-whatsapp" /> Escribinos por WhatsApp
              </a>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-white/15 pt-6">
              {[
                ["+35", "proyectos entregados"],
                ["+30", "negocios e instituciones"],
                ["24 h", "para responderte"],
              ].map(([n, l]) => (
                <div key={l}>
                  <dt className="font-display text-3xl font-semibold tracking-tight">{n}</dt>
                  <dd className="mt-1 text-sm leading-snug text-white/60">{l}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="relative mx-auto w-full max-w-[600px] pb-10 sm:pl-24 lg:pb-0">
            <Screen kind="erp" className="w-full" />
            <Screen kind="assistant" className="absolute -bottom-20 left-0 hidden origin-bottom-left scale-[0.7] sm:block" />
          </div>
        </div>
      </section>

      {/* ===== Clientes ===== */}
      <section className="border-b border-line bg-white">
        <div className="container-site py-8">
          <p className="text-center text-sm text-muted">Trabajamos con comercios, distribuidoras, instituciones y empresas como</p>
          <ul className="mt-5 flex flex-wrap justify-center gap-x-8 gap-y-3">
            {CLIENT_NAMES.map((n) => (
              <li key={n} className="font-display text-[17px] font-semibold tracking-tight text-ink/70">
                {n}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ===== Problemas ===== */}
      <section className="container-site py-20 sm:py-28">
        <SectionTitle
          eyebrow="Lo que resolvemos"
          title="Si alguna de estas te suena, podemos ayudarte"
          intro="No vendemos tecnología por la tecnología. Arrancamos por el problema del día a día y lo resolvemos con lo que haga falta."
        />
        <div className="mt-12 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {PROBLEMS.map((p) => (
            <Link key={p.pain} href={p.href} className="reveal group flex flex-col rounded-2xl border border-line bg-card p-6 transition-shadow hover:shadow-lift">
              <p className="font-display text-xl font-semibold leading-snug tracking-tight text-ink">“{p.pain}”</p>
              <p className="mt-4 text-[15px] leading-relaxed text-ink-2">{p.fix}</p>
              <span className="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-semibold text-brand">
                Ver cómo lo hicimos <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ===== Casos destacados ===== */}
      <section className="bg-white/60 py-20 sm:py-28">
        <div className="container-site">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <SectionTitle eyebrow="Trabajos" title="Sistemas que se usan todos los días" intro="Algunos de los proyectos que hicimos para negocios de Mendoza y Neuquén." />
            <Link href="/trabajo/" className="link-arrow shrink-0">
              Ver todos los trabajos <ArrowRight size={16} />
            </Link>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {featured.map((p) => (
              <ProjectCard key={p.id} project={p} large />
            ))}
          </div>
        </div>
      </section>

      {/* ===== Servicios ===== */}
      <section className="container-site py-20 sm:py-28">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SectionTitle
              eyebrow="Servicios"
              title="Todo lo digital de tu negocio, con un solo equipo"
              intro="Desarrollo y marketing trabajan juntos: la web que hacemos es la que después alimentan las campañas, y el sistema que usás es el que nos dice qué funciona."
            />
            <Link href="/servicios/" className="link-arrow mt-8">
              Ver los servicios en detalle <ArrowRight size={16} />
            </Link>
          </div>
          <ol className="divide-y divide-line border-y border-line">
            {SERVICES.map((s, i) => (
              <li key={s.id}>
                <Link href={`/servicios/#${s.id}`} className="group grid grid-cols-[48px_1fr_auto] items-start gap-4 py-6">
                  <span className="pt-1 font-display text-sm font-semibold text-muted">0{i + 1}</span>
                  <span>
                    <span className="block font-display text-2xl font-semibold tracking-tight text-ink group-hover:text-brand">{s.title}</span>
                    <span className="mt-1.5 block text-[15px] leading-relaxed text-ink-2">{s.short}</span>
                  </span>
                  <ArrowRight size={20} className="mt-2 text-muted transition-transform group-hover:translate-x-1 group-hover:text-brand" />
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ===== Como trabajamos ===== */}
      <section className="bg-night py-20 text-white sm:py-28">
        <div className="container-site">
          <p className="eyebrow text-[#B9A3F5]">Cómo trabajamos</p>
          <h2 className="mt-3 max-w-2xl font-display text-[32px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-[44px]">
            Sabés qué vas a recibir, cuánto cuesta y cuándo está
          </h2>
          <ol className="mt-14 grid gap-px overflow-hidden rounded-2xl bg-night-line sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <li key={s.n} className="bg-night-2 p-7">
                <span className="font-display text-sm font-semibold text-[#B9A3F5]">{s.n}</span>
                <p className="mt-6 font-display text-2xl font-semibold tracking-tight">{s.title}</p>
                <p className="mt-3 text-[15px] leading-relaxed text-white/65">{s.text}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 grid gap-6 text-[15px] text-white/75 sm:grid-cols-3">
            <p><strong className="text-white">Soporte de verdad.</strong> Tickets con seguimiento y un equipo que conoce tu sistema.</p>
            <p><strong className="text-white">Se conecta con lo que ya usás.</strong> Flexxus, GURU, Mercado Libre, Mercado Pago, WhatsApp, Excel.</p>
            <p><strong className="text-white">Crece con vos.</strong> Arrancamos por lo que más duele y sumamos módulos cuando los necesitás.</p>
          </div>
        </div>
      </section>

      {/* ===== Productos ===== */}
      <section className="container-site py-20 sm:py-28">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <SectionTitle eyebrow="Productos Novarix" title="Herramientas listas para usar" intro="Además de desarrollar a medida, tenemos productos propios que se implementan en días." />
          <Link href="/productos/" className="link-arrow shrink-0">
            Conocé los productos <ArrowRight size={16} />
          </Link>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          {PRODUCTS.map((p) => (
            <Link key={p.id} href={`/productos/#${p.id}`} className="flex flex-col rounded-2xl border border-line bg-card p-6 transition-shadow hover:shadow-lift">
              <span
                className={`self-start rounded-full px-2.5 py-1 text-xs font-semibold ${
                  p.status === "disponible" ? "bg-[#E7F5EC] text-ok" : "bg-[#FDF1E2] text-warn"
                }`}
              >
                {p.status === "disponible" ? "Disponible" : "Próximamente"}
              </span>
              <p className="mt-5 font-display text-xl font-semibold tracking-tight">{p.name}</p>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{p.tagline}</p>
              <p className="mt-auto pt-5 text-sm text-muted">Para: {p.forWho}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ===== Testimonios ===== */}
      <section className="border-y border-line bg-white/60 py-20 sm:py-28">
        <div className="container-site">
          <SectionTitle eyebrow="Clientes" title="Lo que dicen los que ya trabajan con nosotros" />
          <div className="mt-12 grid gap-5 lg:grid-cols-3">
            {TESTIMONIALS.map((t) => (
              <figure key={t.name} className="flex flex-col rounded-2xl border border-line bg-card p-7">
                <blockquote className="text-[17px] leading-relaxed text-ink">“{t.quote}”</blockquote>
                <figcaption className="mt-auto pt-6">
                  <p className="font-semibold text-ink">{t.name}</p>
                  <p className="text-sm text-muted">{t.role}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ===== Preguntas ===== */}
      <section className="container-site grid gap-12 py-20 sm:py-28 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <SectionTitle eyebrow="Preguntas frecuentes" title="Lo que todos preguntan antes de arrancar" />
          <Bullets
            className="mt-8"
            items={["Presupuesto sin costo después de la primera reunión", "Trabajamos en todo el país, presencial en el sur de Mendoza", "Soporte y mejoras después de la entrega"]}
          />
        </div>
        <Faq items={HOME_FAQ} />
      </section>

      <CtaBand />
    </>
  );
}
